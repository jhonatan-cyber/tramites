import { describe, expect, it } from 'bun:test';
import { BadRequestException } from '@nestjs/common';
import { uniqueRoleKeys } from '../users-policy';

describe('role assignment policy', () => {
  it('accepts custom role keys created by administrators', () => {
    expect(uniqueRoleKeys(['gestor-documental'])).toEqual(['gestor-documental']);
  });

  it('rejects empty or repeated role selections', () => {
    expect(() => uniqueRoleKeys([])).toThrow(BadRequestException);
    expect(() => uniqueRoleKeys(['operador', 'operador'])).toThrow(BadRequestException);
  });
});