const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);

export function isAllowedDocument(contentType: string, buffer: Buffer): boolean {
  if (!allowedTypes.has(contentType)) return false;
  if (contentType === 'application/pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (contentType === 'image/png') return buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  return buffer.subarray(0, 3).toString('hex') === 'ffd8ff';
}