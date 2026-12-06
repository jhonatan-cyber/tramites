import { describe, expect, it } from 'bun:test';
import { BadRequestException } from '@nestjs/common';
import { normalizeRoleLabel } from './users-policy';

describe('role creation policy', () => {
  it('trims and accepts valid role labels', () => {
    expect(normalizeRoleLabel(' Gestor documental ')).toBe('Gestor documental');
  });

  it('rejects labels outside the supported length', () => {
    expect(() => normalizeRoleLabel(' ')).toThrow(BadRequestException);
    expect(() => normalizeRoleLabel('a'.repeat(101))).toThrow(BadRequestException);
  });
});