// src/services/storage/validator.ts

export interface ValidationResult {
  isValid: boolean;
  detectedMime: string;
  detectedType: string;
  error?: string;
}

/**
 * Validates a file's binary content, extension, name, and size.
 * Rejects executables, scripts, SVGs, HTML, and double extensions.
 */
export function validateFileContent(
  buffer: Buffer,
  fileName: string,
  declaredMime: string
): ValidationResult {
  const normalizedName = fileName.toLowerCase();

  // 1. Path Traversal & Null Byte checks
  if (fileName.includes('..') || fileName.includes('/') || fileName.includes('\\') || fileName.includes('\0')) {
    return { isValid: false, detectedMime: 'unknown', detectedType: 'invalid', error: 'Null-bytes or path traversal detected in filename.' };
  }

  // 2. Double Extension Check
  const parts = fileName.split('.');
  if (parts.length > 2) {
    // Reject double extensions like malicious.png.exe
    const lastExt = parts[parts.length - 1].toLowerCase();
    const secondLastExt = parts[parts.length - 2].toLowerCase();
    const suspiciousExts = ['exe', 'sh', 'js', 'ts', 'html', 'htm', 'bat', 'cmd', 'ps1', 'php', 'vbs', 'jar'];
    if (suspiciousExts.includes(lastExt) || suspiciousExts.includes(secondLastExt)) {
      return { isValid: false, detectedMime: 'unknown', detectedType: 'invalid', error: 'Double extensions containing scripts or executables are prohibited.' };
    }
  }

  // 3. Extension Whitelist
  const extension = parts.pop()?.toLowerCase() || '';
  const allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png', 'xlsx', 'csv'];
  if (!allowedExtensions.includes(extension)) {
    return { isValid: false, detectedMime: 'unknown', detectedType: 'invalid', error: `Extension .${extension} is not permitted.` };
  }

  // 4. Parse Magic Bytes
  if (buffer.length < 4) {
    return { isValid: false, detectedMime: 'unknown', detectedType: 'invalid', error: 'File is too small to read headers.' };
  }

  const magicHex = buffer.subarray(0, 4).toString('hex').toUpperCase();

  let detectedMime = 'application/octet-stream';
  let detectedType = 'unknown';

  if (magicHex === '25504446') { // %PDF
    detectedMime = 'application/pdf';
    detectedType = 'PDF';
  } else if (magicHex === '89504E47') { // PNG
    detectedMime = 'image/png';
    detectedType = 'PNG';
  } else if (magicHex.startsWith('FFD8FF')) { // JPEG/JPG
    detectedMime = 'image/jpeg';
    detectedType = 'JPEG';
  } else if (magicHex === '504B0304') { // PK.. (ZIP/XLSX)
    detectedMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    detectedType = 'XLSX';
  } else {
    // Treat as potential text/CSV or fallback
    const hasBinaryChars = buffer.some(byte => byte < 9 || (byte > 13 && byte < 32));
    if (!hasBinaryChars && extension === 'csv') {
      detectedMime = 'text/csv';
      detectedType = 'CSV';
    } else {
      return { isValid: false, detectedMime: 'unknown', detectedType: 'invalid', error: 'File binary signature does not match whitelist / invalid magic bytes.' };
    }
  }

  // 5. Mismatch extension vs binary validation
  if (extension === 'pdf' && detectedType !== 'PDF') {
    return { isValid: false, detectedMime, detectedType, error: 'Mismatched file content: file is not a valid PDF.' };
  }
  if ((extension === 'jpg' || extension === 'jpeg') && detectedType !== 'JPEG') {
    return { isValid: false, detectedMime, detectedType, error: 'Mismatched file content: file is not a valid JPEG.' };
  }
  if (extension === 'png' && detectedType !== 'PNG') {
    return { isValid: false, detectedMime, detectedType, error: 'Mismatched file content: file is not a valid PNG.' };
  }
  if (extension === 'xlsx' && detectedType !== 'XLSX') {
    return { isValid: false, detectedMime, detectedType, error: 'Mismatched file content: file is not a valid Excel package.' };
  }
  if (extension === 'csv' && detectedType !== 'CSV') {
    return { isValid: false, detectedMime, detectedType, error: 'Mismatched file content: file contains binary content and is not a valid CSV.' };
  }

  return { isValid: true, detectedMime, detectedType };
}
