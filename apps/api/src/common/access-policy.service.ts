import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthenticatedUser } from './authenticated-user';

@Injectable()
export class AccessPolicyService {
  canReadOwnedRecord(user: AuthenticatedUser, ownerId: string, staffPermission: string): boolean {
    return user.id === ownerId || user.permissions.includes(staffPermission);
  }

  assertCanReadOwnedRecord(
    user: AuthenticatedUser | undefined,
    ownerId: string,
    staffPermission: string,
  ): void {
    if (!user) throw new UnauthorizedException();
    if (!this.canReadOwnedRecord(user, ownerId, staffPermission)) throw new ForbiddenException();
  }
}