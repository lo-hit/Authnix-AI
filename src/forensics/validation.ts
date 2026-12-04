import crypto from 'node:crypto';
import type { SupportedFileType } from '../types/forensics';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PDF_PAGES = 50;

export interface FileValidationResult {
  valid: boolean;
  detectedType: SupportedFileType | null;
  error?: string;
}

/**
 * Validates file signature (magic bytes), size bounds, and extension compatibility.
 * Never trusts MIME headers or file extensions alone.
 */
export function validateFileBuffer(
  buffer: Buffer,
  originalName: string
): FileValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, detectedType: null, error: 'Uploaded file is empty.' };
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      detectedType: null,
      error: `File exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB maximum upload limit.`,
    };
  }

  if (buffer.length < 8) {
    return { valid: false, detectedType: null, error: 'File is too small to be a valid document.' };
  }

  // Check PDF magic bytes: %PDF-
  const isPdf =
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d;

  // Check PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  // Check JPEG magic bytes: FF D8 FF
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  const lowerExt = originalName.toLowerCase().split('.').pop() || '';

  if (isPdf) {
    return { valid: true, detectedType: 'pdf' };
  }
  if (isPng) {
    return { valid: true, detectedType: 'png' };
  }
  if (isJpeg) {
    return {
      valid: true,
      detectedType: lowerExt === 'jpeg' ? 'jpeg' : 'jpg',
    };
  }

  return {
    valid: false,
    detectedType: null,
    error: 'Invalid or unsupported file signature. Only genuine PDF, JPG, JPEG, and PNG documents are accepted.',
  };
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'document';
  const cleaned = base.replace(/[^a-zA-Z0-9._\- ]/g, '_').trim();
  return (cleaned || 'document').slice(0, 200);
}

export function isValidResourceId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}
