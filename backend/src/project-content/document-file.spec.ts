import { describe, expect, it } from '@jest/globals';
import { MAX_DOCUMENT_BYTES, validateDocument } from './document-file';
import { readStorageConfig } from './s3-document-storage';

describe('Sprint 1 document upload policy', () => {
  const file = (originalname: string, buffer: Buffer) => ({
    originalname,
    size: buffer.length,
    mimetype: 'application/octet-stream',
    buffer,
  });

  it('accepts PDF and UTF-8 TXT and computes safe metadata', () => {
    expect(
      validateDocument(file('requirements.PDF', Buffer.from('%PDF-1.7\nTest'))),
    ).toMatchObject({
      filename: 'requirements.PDF',
      mediaType: 'application/pdf',
    });
    expect(
      validateDocument(file('notes.txt', Buffer.from('Hello\nAgile'))),
    ).toMatchObject({ filename: 'notes.txt', mediaType: 'text/plain' });
  });

  it.each([
    [
      'sample.docx',
      'UEsDBBQAAAAIAHG1mF3HHBc8CgAAAAgAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbLMJqSxILda3AwBQSwMEFAAAAAgAcbWYXV9b0UwNAAAACwAAABEAAAB3b3JkL2RvY3VtZW50LnhtbLNJyU8uzU3NK9G3AwBQSwECFAMUAAAACABxtZhdxxwXPAoAAAAIAAAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAIAHG1mF1fW9FMDQAAAAsAAAARAAAAAAAAAAAAAACAATsAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAgACAIAAAAB3AAAAAAA=',
    ],
    [
      'sample.xlsx',
      'UEsDBBQAAAAIAHG1mF3HHBc8CgAAAAgAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbLMJqSxILda3AwBQSwMEFAAAAAgAcbWYXV9b0UwNAAAACwAAAA8AAAB4bC93b3JrYm9vay54bWyzSclPLs1NzSvRtwMAUEsBAhQDFAAAAAgAcbWYXcccFzwKAAAACAAAABMAAAAAAAAAAAAAAIABAAAAAFtDb250ZW50X1R5cGVzXS54bWxQSwECFAMUAAAACABxtZhdX1vRTA0AAAALAAAADwAAAAAAAAAAAAAAgAE7AAAAeGwvd29ya2Jvb2sueG1sUEsFBgAAAAACAAIAfgAAAHUAAAAAAA==',
    ],
    [
      'sample.pptx',
      'UEsDBBQAAAAIAHG1mF3HHBc8CgAAAAgAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbLMJqSxILda3AwBQSwMEFAAAAAgAcbWYXV9b0UwNAAAACwAAABQAAABwcHQvcHJlc2VudGF0aW9uLnhtbLNJyU8uzU3NK9G3AwBQSwECFAMUAAAACABxtZhdxxwXPAoAAAAIAAAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAIAHG1mF1fW9FMDQAAAAsAAAAUAAAAAAAAAAAAAACAATsAAABwcHQvcHJlc2VudGF0aW9uLnhtbFBLBQYAAAAAAgACAIMAAAB6AAAAAAA=',
    ],
  ])('accepts the expected Office package entries in %s', (name, base64) => {
    expect(
      validateDocument(file(name, Buffer.from(base64, 'base64'))),
    ).toMatchObject({ filename: name });
  });

  it('rejects a fake ZIP header even when it contains the expected file names', () => {
    const fake = Buffer.concat([
      Buffer.from([80, 75, 3, 4]),
      Buffer.from('[Content_Types].xmlword/document.xml'),
    ]);
    expect(() => validateDocument(file('fake.docx', fake))).toThrow();
  });

  it.each([
    ['image.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])],
    ['image.jpg', Buffer.from([255, 216, 255])],
    ['macro.docm', Buffer.from('text')],
    ['notes.exe', Buffer.from('text')],
    ['fake.docx', Buffer.from('not a zip')],
    ['control.txt', Buffer.from([0, 1])],
    ['empty.txt', Buffer.alloc(0)],
    ['too-big.txt', Buffer.alloc(MAX_DOCUMENT_BYTES + 1, 65)],
  ])('rejects unsupported or invalid input %s', (name, buffer) => {
    expect(() => validateDocument(file(name, buffer))).toThrow();
  });
});

describe('Private R2 storage configuration', () => {
  const env = {
    STORAGE_PROVIDER: 'r2',
    STORAGE_BUCKET: 'agile-documents',
    STORAGE_REGION: 'auto',
    STORAGE_ENDPOINT:
      'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com',
    STORAGE_ACCESS_KEY: 'test-access-key',
    STORAGE_SECRET_KEY: 'test-secret-key',
  };

  it('accepts a private R2 endpoint with path-style requests', () => {
    expect(readStorageConfig(env)).toMatchObject({
      bucket: 'agile-documents',
      region: 'auto',
      forcePathStyle: true,
      endpoint: env.STORAGE_ENDPOINT + '/',
    });
  });

  it.each([
    { STORAGE_PROVIDER: 'local' },
    {
      STORAGE_ENDPOINT:
        'http://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com',
    },
    { STORAGE_ENDPOINT: 'https://other.example.com' },
    { STORAGE_ENDPOINT: 'https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com' },
    { STORAGE_SECRET_KEY: 'replace-with-storage-secret-key' },
    { STORAGE_REGION: 'us-east-1' },
    { STORAGE_FORCE_PATH_STYLE: 'invalid' },
  ])('rejects an unsafe or missing configuration: %o', (overrides) => {
    expect(() => readStorageConfig({ ...env, ...overrides })).toThrow(
      'Private document storage is not configured',
    );
  });
});

describe('Private Supabase S3 storage configuration', () => {
  const env = {
    STORAGE_PROVIDER: 'supabase',
    STORAGE_BUCKET: 'agile-documents',
    STORAGE_REGION: 'eu-west-2',
    STORAGE_ENDPOINT:
      'https://abcdefghijabcdefghij.storage.supabase.co/storage/v1/s3',
    STORAGE_FORCE_PATH_STYLE: 'true',
    STORAGE_ACCESS_KEY: 'test-access-key',
    STORAGE_SECRET_KEY: 'test-secret-key',
  };

  it('uses the Supabase endpoint, region and path-style addressing', () => {
    expect(readStorageConfig(env)).toMatchObject({
      bucket: 'agile-documents',
      region: 'eu-west-2',
      forcePathStyle: true,
      endpoint: env.STORAGE_ENDPOINT,
    });
  });

  it('accepts the standard project endpoint and normalizes a trailing slash', () => {
    const endpoint = 'https://abcdefghijabcdefghij.supabase.co/storage/v1/s3';
    expect(
      readStorageConfig({ ...env, STORAGE_ENDPOINT: endpoint + '/' }).endpoint,
    ).toBe(endpoint);
  });

  it.each([
    { STORAGE_REGION: 'auto' },
    { STORAGE_REGION: '' },
    { STORAGE_FORCE_PATH_STYLE: 'false' },
    {
      STORAGE_ENDPOINT: 'http://abcdefghijabcdefghij.supabase.co/storage/v1/s3',
    },
    { STORAGE_ENDPOINT: 'https://abcdefghijabcdefghij.supabase.co/storage/v1' },
    {
      STORAGE_ENDPOINT:
        'https://abcdefghijabcdefghij.supabase.co.evil.example/storage/v1/s3',
    },
    { STORAGE_ENDPOINT: 'https://evil.example/storage/v1/s3' },
    {
      STORAGE_ENDPOINT:
        'https://YOUR_PROJECT_REF.storage.supabase.co/storage/v1/s3',
    },
    { STORAGE_ENDPOINT: env.STORAGE_ENDPOINT + '?secret=test' },
    {
      STORAGE_ENDPOINT:
        'https://user@abcdefghijabcdefghij.supabase.co/storage/v1/s3',
    },
    {
      STORAGE_ENDPOINT:
        'https://abcdefghijabcdefghij.supabase.co:8080/storage/v1/s3',
    },
    {
      STORAGE_ENDPOINT:
        'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com',
    },
    { STORAGE_ACCESS_KEY: 'replace-with-storage-access-key' },
    { STORAGE_SECRET_KEY: '' },
  ])('rejects an invalid Supabase configuration: %o', (overrides) => {
    expect(() => readStorageConfig({ ...env, ...overrides })).toThrow(
      'Private document storage is not configured',
    );
  });
});
