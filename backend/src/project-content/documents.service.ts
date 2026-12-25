import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID, createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from '../auth/team-scope.service';
import type { SearchContentDto } from './dto/project-content.dto';
import { contentPagination } from './content-pagination';
import { DocumentStorage } from './document-storage';
import {
  MAX_DOCUMENT_FILES,
  MAX_DOCUMENT_BYTES,
  validateDocument,
} from './document-file';
import type { UploadedDocument } from './document-file';

const publicDocumentSelect = {
  id: true,
  projectId: true,
  filename: true,
  mediaType: true,
  sizeBytes: true,
  uploadedBy: true,
  createdAt: true,
  uploader: { select: { id: true, name: true } },
} as const satisfies Prisma.ProjectDocumentSelect;

type DocumentRecord = Prisma.ProjectDocumentGetPayload<{
  select: typeof publicDocumentSelect;
}>;

function documentView(record: DocumentRecord) {
  return { ...record, sizeBytes: Number(record.sizeBytes) };
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
    private readonly storage: DocumentStorage,
  ) {}

  async list(userId: string, projectId: string, query: SearchContentDto) {
    const visibility = await this.scope.projectReadFilter(userId);
    const { page, limit, skip } = contentPagination(query);
    const where: Prisma.ProjectDocumentWhereInput = {
      projectId,
      project: visibility,
      ...(query.search
        ? { filename: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.projectDocument.findMany({
          where,
          select: publicDocumentSelect,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take: limit,
        }),
        this.prisma.projectDocument.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: items.map(documentView), total, page, limit };
  }

  async upload(userId: string, projectId: string, files: UploadedDocument[]) {
    if (
      !Array.isArray(files) ||
      files.length === 0 ||
      files.length > MAX_DOCUMENT_FILES
    ) {
      throw new BadRequestException('Upload between one and five files');
    }
    // Validate the whole batch before any storage or database write.
    const pending = files.map((file) => ({
      ...validateDocument(file),
      id: randomUUID(),
    }));
    const visibility = await this.scope.projectReadFilter(userId);
    const project = await this.prisma.project.findFirst({
      where: { AND: [{ id: projectId }, visibility] },
      select: { archivedAt: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.archivedAt)
      throw new ConflictException('Archived projects cannot receive documents');

    const keys: string[] = [];
    try {
      // External storage is not a database transaction. Store the files
      // first; only publish metadata after the entire batch is stored.
      for (const file of pending) {
        keys.push(file.id);
        await this.storage.put(file.id, file.buffer, file.mediaType);
      }

      return await this.prisma.$transaction(
        async (tx) => {
          // Recheck project and permissions after the external I/O.
          const [locked] = await tx.$queryRaw<{ archivedAt: Date | null }[]>`
          SELECT archived_at AS "archivedAt" FROM projects
          WHERE id = ${projectId}::uuid FOR UPDATE
        `;
          const currentVisibility = await this.scope.projectReadFilter(userId);
          const accessible = await tx.project.findFirst({
            where: { AND: [{ id: projectId }, currentVisibility] },
            select: { id: true },
          });
          if (!locked || !accessible)
            throw new NotFoundException('Project not found');
          if (locked.archivedAt)
            throw new ConflictException(
              'Archived projects cannot receive documents',
            );

          const items = [];
          for (const file of pending) {
            const row = await tx.projectDocument.create({
              data: {
                id: file.id,
                projectId,
                uploadedBy: userId,
                storageKey: file.id,
                filename: file.filename,
                mediaType: file.mediaType,
                sizeBytes: BigInt(file.sizeBytes),
                checksum: file.checksum,
              },
              select: publicDocumentSelect,
            });
            await tx.auditLog.create({
              data: {
                actorId: userId,
                action: 'DOCUMENT_UPLOADED',
                targetType: 'PROJECT_DOCUMENT',
                targetId: row.id,
                metadata: { projectId },
              },
            });
            items.push(documentView(row));
          }
          return { items };
        },
        { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
      );
    } catch (error) {
      // A failed/ambiguous commit must never delete an object that has
      // committed metadata. If the DB is unreachable leave the private
      // object for reconciliation instead of risking data loss.
      for (const key of keys) {
        try {
          const persisted = await this.prisma.projectDocument.findUnique({
            where: { id: key },
            select: { id: true },
          });
          if (!persisted) await this.storage.remove(key);
        } catch {
          this.logger.warn(
            `Private document cleanup requires reconciliation: ${key}`,
          );
        }
      }
      throw error;
    }
  }

  async download(userId: string, projectId: string, documentId: string) {
    const visibility = await this.scope.projectReadFilter(userId);
    const doc = await this.prisma.projectDocument.findFirst({
      where: { id: documentId, projectId, project: visibility },
      select: {
        filename: true,
        mediaType: true,
        storageKey: true,
        sizeBytes: true,
        checksum: true,
      },
    });
    if (!doc) throw new NotFoundException('Document not found');
    const bytes = Number(doc.sizeBytes);
    if (
      !Number.isSafeInteger(bytes) ||
      bytes <= 0 ||
      bytes > MAX_DOCUMENT_BYTES
    )
      throw new ServiceUnavailableException('Document is unavailable');
    const content = await this.storage.get(doc.storageKey, bytes);
    if (
      content.length !== bytes ||
      createHash('sha256').update(content).digest('hex') !== doc.checksum
    ) {
      throw new ServiceUnavailableException('Document is unavailable');
    }
    return { filename: doc.filename, mediaType: doc.mediaType, content };
  }
}
