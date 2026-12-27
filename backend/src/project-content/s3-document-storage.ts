import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { DocumentStorage } from './document-storage';

interface StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
}

// Lazy configuration: existing deployments can still list projects and stories
// before managed storage is configured. File operations fail closed with 503.
export function readStorageConfig(env: NodeJS.ProcessEnv): StorageConfig {
  const {
    STORAGE_PROVIDER,
    STORAGE_BUCKET,
    STORAGE_REGION,
    STORAGE_ENDPOINT,
    STORAGE_FORCE_PATH_STYLE,
    STORAGE_ACCESS_KEY,
    STORAGE_SECRET_KEY,
  } = env;
  if (
    !['r2', 'supabase'].includes(STORAGE_PROVIDER ?? '') ||
    !STORAGE_BUCKET?.trim() ||
    !STORAGE_REGION?.trim() ||
    !STORAGE_ENDPOINT?.trim() ||
    !STORAGE_ACCESS_KEY?.trim() ||
    !STORAGE_SECRET_KEY?.trim() ||
    STORAGE_ACCESS_KEY.startsWith('replace-with-') ||
    STORAGE_SECRET_KEY.startsWith('replace-with-')
  ) {
    throw new ServiceUnavailableException(
      'Private document storage is not configured',
    );
  }
  if (
    (STORAGE_FORCE_PATH_STYLE !== undefined &&
      !['true', 'false'].includes(STORAGE_FORCE_PATH_STYLE)) ||
    (STORAGE_PROVIDER === 'supabase' && STORAGE_FORCE_PATH_STYLE === 'false') ||
    (STORAGE_PROVIDER === 'r2' && STORAGE_REGION !== 'auto') ||
    (STORAGE_PROVIDER === 'supabase' &&
      !/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(STORAGE_REGION))
  ) {
    throw new ServiceUnavailableException(
      'Private document storage is not configured',
    );
  }
  let endpoint: string | undefined;
  if (STORAGE_ENDPOINT?.trim()) {
    try {
      const url = new URL(STORAGE_ENDPOINT);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        url.port
      ) {
        throw new Error('Invalid storage endpoint');
      }

      // Only accept the selected provider's official HTTPS endpoints.
      if (STORAGE_PROVIDER === 'r2') {
        if (
          url.pathname !== '/' ||
          !/^[0-9a-f]{32}(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com$/i.test(
            url.hostname,
          )
        ) {
          throw new Error('Invalid R2 endpoint');
        }
        endpoint = url.toString();
      } else {
        if (
          !/^[a-z0-9]{20}(?:\.storage)?\.supabase\.co$/.test(url.hostname) ||
          !['/storage/v1/s3', '/storage/v1/s3/'].includes(url.pathname)
        ) {
          throw new Error('Invalid Supabase S3 endpoint');
        }
        endpoint = url.origin + '/storage/v1/s3';
      }
    } catch {
      throw new ServiceUnavailableException(
        'Private document storage is not configured',
      );
    }
  }
  return {
    bucket: STORAGE_BUCKET.trim(),
    region: STORAGE_REGION.trim(),
    endpoint,
    forcePathStyle: STORAGE_FORCE_PATH_STYLE !== 'false',
    accessKeyId: STORAGE_ACCESS_KEY,
    secretAccessKey: STORAGE_SECRET_KEY,
  };
}

@Injectable()
export class S3DocumentStorage
  extends DocumentStorage
  implements OnModuleDestroy
{
  private readonly logger = new Logger(S3DocumentStorage.name);
  private client?: S3Client;
  private bucket?: string;

  private connection() {
    if (!this.client || !this.bucket) {
      const config = readStorageConfig(process.env);
      this.client = new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: config.forcePathStyle,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        maxAttempts: 2,
        // Other S3-compatible providers may not implement AWS's optional
        // automatic checksum headers. Application-level SHA-256 is verified.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
      this.bucket = config.bucket;
    }
    return { client: this.client, bucket: this.bucket };
  }

  private objectKey(id: string) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      throw new ServiceUnavailableException('Document is unavailable');
    }
    return `project-documents/${id}`;
  }

  async put(key: string, bytes: Buffer, mediaType: string) {
    const { client, bucket } = this.connection();
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: this.objectKey(key),
          Body: bytes,
          ContentType: mediaType,
          ContentLength: bytes.length,
          ContentDisposition: 'attachment',
          CacheControl: 'private, no-store',
        }),
        { abortSignal: AbortSignal.timeout(30000) },
      );
    } catch {
      // Never expose provider URLs, request signatures or credentials.
      this.logger.warn('Private object upload failed');
      throw new ServiceUnavailableException('Document storage is unavailable');
    }
  }

  async get(key: string, expectedBytes: number) {
    const { client, bucket } = this.connection();
    let body: Readable | undefined;
    try {
      const result = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: this.objectKey(key) }),
        { abortSignal: AbortSignal.timeout(30000) },
      );
      if (!(result.Body instanceof Readable))
        throw new Error('Missing response stream');
      body = result.Body;
      if (result.ContentLength !== expectedBytes)
        throw new Error('Unexpected object size');
      const chunks: Buffer[] = [];
      let received = 0;
      for await (const chunk of body as AsyncIterable<
        Buffer | Uint8Array | string
      >) {
        const bytes = Buffer.from(chunk);
        received += bytes.length;
        if (received > expectedBytes) throw new Error('Unexpected object size');
        chunks.push(bytes);
      }
      if (received !== expectedBytes) throw new Error('Unexpected object size');
      return Buffer.concat(chunks, received);
    } catch {
      body?.destroy();
      this.logger.warn('Private object download failed');
      throw new ServiceUnavailableException('Document is unavailable');
    }
  }

  async remove(key: string) {
    const { client, bucket } = this.connection();
    await client.send(
      new DeleteObjectCommand({ Bucket: bucket, Key: this.objectKey(key) }),
      { abortSignal: AbortSignal.timeout(30000) },
    );
  }

  onModuleDestroy() {
    this.client?.destroy();
  }
}
