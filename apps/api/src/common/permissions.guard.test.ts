import { describe, expect, it } from 'bun:test';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from './guards/permissions.guard';

function makeGuard(permissions: string[]) {
  const reflector = { getAllAndOverride: () => ['cases:manage'] };
  const guard = new PermissionsGuard(reflector as never);
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user: { permissions } }),
    }),
  };
  return { guard, context: context as never };
}

describe('PermissionsGuard', () => {
  it('permite una operación cuando el usuario tiene el permiso exigido', () => {
    const { guard, context } = makeGuard(['cases:manage']);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('deniega una operación cuando el permiso no está asignado al rol', () => {
    const { guard, context } = makeGuard([]);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});