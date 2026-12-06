import { describe, expect, it } from 'bun:test';
import { isAllowedDocument } from './file-validation';

describe('isAllowedDocument', () => {
  it('acepta una firma PDF con su MIME declarado', () => {
    expect(isAllowedDocument('application/pdf', Buffer.from('%PDF-1.7'))).toBe(true);
  });

  it('rechaza una firma que no coincide con el tipo declarado', () => {
    expect(isAllowedDocument('application/pdf', Buffer.from('<script>'))).toBe(false);
    expect(isAllowedDocument('image/png', Buffer.from('%PDF-1.7'))).toBe(false);
  });

  it('rechaza formatos que no están permitidos', () => {
    expect(isAllowedDocument('application/zip', Buffer.from('PK'))).toBe(false);
  });
});