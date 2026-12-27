import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { basename, extname } from 'node:path';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENT_FILES = 5;

export interface UploadedDocument {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx':
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
};

// Read only the bounded ZIP directory; never extract or inflate user files.
function hasOfficeEntries(buffer: Buffer, requiredEntry: string) {
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) return false;
  let end = buffer.length - 22;
  const minimum = Math.max(0, end - 65535);
  while (end >= minimum) {
    if (
      buffer.readUInt32LE(end) === 0x06054b50 &&
      end + 22 + buffer.readUInt16LE(end + 20) === buffer.length
    )
      break;
    end--;
  }
  if (
    end < minimum ||
    buffer.readUInt16LE(end + 4) !== 0 ||
    buffer.readUInt16LE(end + 6) !== 0
  )
    return false;
  const entries = buffer.readUInt16LE(end + 10);
  const start = buffer.readUInt32LE(end + 16);
  const size = buffer.readUInt32LE(end + 12);
  if (
    entries !== buffer.readUInt16LE(end + 8) ||
    start + size !== end ||
    start > end
  )
    return false;
  let offset = start;
  const names = new Set<string>();
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50)
      return false;
    const nameLength = buffer.readUInt16LE(offset + 28);
    const next =
      offset +
      46 +
      nameLength +
      buffer.readUInt16LE(offset + 30) +
      buffer.readUInt16LE(offset + 32);
    const local = buffer.readUInt32LE(offset + 42);
    if (
      next > end ||
      local + 30 > start ||
      buffer.readUInt32LE(local) !== 0x04034b50 ||
      (buffer.readUInt16LE(offset + 8) & 1) !== 0
    )
      return false;
    const name = buffer
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString('utf8');
    if (
      name.startsWith('/') ||
      name.includes('\\') ||
      name.split('/').includes('..') ||
      /vbaproject\.bin$/i.test(name)
    )
      return false;
    names.add(name);
    offset = next;
  }
  return (
    offset === end &&
    names.has('[Content_Types].xml') &&
    names.has(requiredEntry)
  );
}

function validContent(ext: string, buffer: Buffer) {
  if (ext === '.pdf')
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (ext === '.txt') {
    try {
      const value = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code < 32 && code !== 9 && code !== 10 && code !== 13) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  // OOXML files are ZIP containers. Check the ZIP header and expected
  // package entry names without extracting or executing uploaded content.
  const entry =
    ext === '.docx'
      ? 'word/document.xml'
      : ext === '.xlsx'
        ? 'xl/workbook.xml'
        : 'ppt/presentation.xml';
  return hasOfficeEntries(buffer, entry);
}

export function validateDocument(file: UploadedDocument) {
  const filename = basename(file.originalname.replaceAll('\\', '/')).trim();
  const extension = extname(filename).toLowerCase();
  const mediaType = TYPES[extension];
  if (
    !filename ||
    filename.length > 255 ||
    Array.from(filename).some(
      (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
    )
  ) {
    throw new BadRequestException('Invalid document filename');
  }
  if (
    !Buffer.isBuffer(file.buffer) ||
    file.buffer.length === 0 ||
    file.size !== file.buffer.length ||
    file.size > MAX_DOCUMENT_BYTES
  ) {
    throw new BadRequestException('Document must be between 1 byte and 10 MB');
  }
  if (!mediaType || !validContent(extension, file.buffer)) {
    throw new BadRequestException('Unsupported or invalid document file');
  }
  return {
    filename,
    mediaType,
    sizeBytes: file.size,
    checksum: createHash('sha256').update(file.buffer).digest('hex'),
    buffer: file.buffer,
  };
}
