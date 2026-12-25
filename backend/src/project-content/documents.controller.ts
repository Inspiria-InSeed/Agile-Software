import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
  Header,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';
import { RequirePermission } from '../auth/require-permission.decorator';
import { SearchContentDto } from './dto/project-content.dto';
import { DocumentsService } from './documents.service';
import { MAX_DOCUMENT_BYTES, MAX_DOCUMENT_FILES } from './document-file';
import type { UploadedDocument } from './document-file';

type AuthenticatedRequest = Request & { user: VerifiedAccessIdentity };

@ApiTags('Project documentation')
@ApiBearerAuth('access-token')
@Controller('projects/:projectId/documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequirePermission('document:list', { param: 'projectId' })
  @ApiOperation({ summary: 'List and search project documentation' })
  list(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Query() query: SearchContentDto,
  ) {
    return this.documents.list(req.user.userId, projectId, query);
  }

  @Post()
  @RequirePermission('document:upload', { param: 'projectId' })
  @ApiOperation({
    summary:
      'Upload up to five PDF, DOCX, XLSX, PPTX or TXT files (10 MB each)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: {
        files: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @UseInterceptors(
    FilesInterceptor('files', MAX_DOCUMENT_FILES, {
      limits: {
        fileSize: MAX_DOCUMENT_BYTES,
        files: MAX_DOCUMENT_FILES,
        fields: 0,
        parts: MAX_DOCUMENT_FILES + 1,
      },
    }),
  )
  upload(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @UploadedFiles() files: UploadedDocument[],
  ) {
    return this.documents.upload(req.user.userId, projectId, files);
  }

  @Get(':documentId/download')
  @RequirePermission('document:read', { param: 'projectId' })
  @ApiOperation({ summary: 'Download a private project document' })
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const doc = await this.documents.download(
      req.user.userId,
      projectId,
      documentId,
    );
    // Always a download, never active content rendered in the browser.
    const filename = encodeURIComponent(doc.filename).replace(
      /[!'()*]/g,
      (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="document"; filename*=UTF-8''${filename}`,
    );
    return new StreamableFile(doc.content, {
      type: 'application/octet-stream',
      length: doc.content.length,
    });
  }
}
