import { describe, expect, it } from 'bun:test';
import { AccessPolicyService } from './access-policy.service';
import { AuthenticatedUser } from './authenticated-user';

const policy = new AccessPolicyService();
const requester: AuthenticatedUser = {
  id: 'requester-1',
  email: 'requester@example.com',
  roles: ['requester'],
  permissions: [],
};

describe('AccessPolicyService', () => {
  it('permite al solicitante leer un recurso propio', () => {
    expect(policy.canReadOwnedRecord(requester, requester.id, 'cases:read:any')).toBe(true);
  });

  it('deniega al solicitante leer un recurso ajeno', () => {
    expect(policy.canReadOwnedRecord(requester, 'requester-2', 'cases:read:any')).toBe(false);
  });

  it('permite al personal con permiso consultar recursos ajenos', () => {
    const operator = { ...requester, permissions: ['cases:read:any'] };
    expect(policy.canReadOwnedRecord(operator, 'requester-2', 'cases:read:any')).toBe(true);
  });
});