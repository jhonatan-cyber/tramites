import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { hash } from 'bcryptjs';
import { User } from '../database/entities/user.entity';
import { Role } from '../database/entities/role.entity';
import { Permission } from '../database/entities/permission.entity';
import { AuthenticatedUser } from '../common/authenticated-user';
import { normalizeRoleLabel, uniqueRoleKeys } from './users-policy';

@Injectable()
export class UsersService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
  ) {}

  async createRequester(email: string, passwordHash: string): Promise<User> {
    if (await this.users.findOneBy({ email })) throw new ConflictException('Ya existe una cuenta con ese correo.');
    const role = await this.roles.findOneBy({ key: 'requester' });
    if (!role) throw new InternalServerErrorException('No está configurado el rol de solicitante.');

    const user = this.users.create({ email, passwordHash, isActive: true, roles: [role] });
    try {
      return await this.users.save(user);
    } catch (error) {
      if ((error as { driverError?: { code?: string } }).driverError?.code === '23505') {
        throw new ConflictException('Ya existe una cuenta con ese correo.');
      }
      throw error;
    }
  }

  async createManagedUser(email: string, password: string, roleKeys: string[]) {
    const normalizedEmail = email.trim().toLowerCase();
    if (await this.users.findOneBy({ email: normalizedEmail })) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }
    const roles = await this.getRolesByKey(roleKeys);
    const user = this.users.create({
      email: normalizedEmail,
      passwordHash: await hash(password, 12),
      isActive: true,
      emailNotificationsEnabled: true,
      roles,
    });
    try {
      const saved = await this.users.save(user);
      return {
        id: saved.id,
        email: saved.email,
        isActive: saved.isActive,
        createdAt: saved.createdAt,
        roles: roles.map(({ key, label }) => ({ key, label })),
      };
    } catch (error) {
      if ((error as { driverError?: { code?: string } }).driverError?.code === '23505') {
        throw new ConflictException('Ya existe una cuenta con ese correo.');
      }
      throw error;
    }
  }

  async updateRoles(userId: string, roleKeys: string[]) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockAdminConfiguration(manager);
      const users = manager.getRepository(User);
      const user = await users.findOne({ where: { id: userId }, relations: { roles: true } });
      if (!user) throw new NotFoundException('No se encontró el usuario.');
      const roles = await this.getRolesByKey(roleKeys, manager.getRepository(Role));
      const isAdministrator = user.roles.some((role) => role.key === 'administrator');
      const remainsAdministrator = roles.some((role) => role.key === 'administrator');

      if (isAdministrator && !remainsAdministrator) {
        const administratorCount = await users.createQueryBuilder('user')
          .innerJoin('user.roles', 'role', 'role.key = :key', { key: 'administrator' })
          .getCount();
        if (administratorCount <= 1) {
          throw new ConflictException('No se puede retirar el último administrador del sistema.');
        }
      }

      user.roles = roles;
      await users.save(user);
      return { id: user.id, email: user.email, roles: roles.map(({ key, label }) => ({ key, label })) };
    });
  }

  async setActive(userId: string, isActive: boolean): Promise<{ id: string; isActive: boolean }> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockAdminConfiguration(manager);
      const users = manager.getRepository(User);
      const user = await users.findOne({ where: { id: userId }, relations: { roles: true } });
      if (!user) throw new NotFoundException('No se encontró el usuario.');
      if (user.isActive && !isActive && user.roles.some((role) => role.key === 'administrator')) {
        const activeAdministrators = await users.createQueryBuilder('user')
          .innerJoin('user.roles', 'role', 'role.key = :key', { key: 'administrator' })
          .where('user.isActive = :active', { active: true })
          .getCount();
        if (activeAdministrators <= 1) {
          throw new ConflictException('No se puede desactivar el último administrador del sistema.');
        }
      }
      user.isActive = isActive;
      await users.save(user);
      return { id: user.id, isActive: user.isActive };
    });
  }

  async createRole(key: string, label: string, permissionKeys: string[]) {
    const normalizedLabel = normalizeRoleLabel(label);

    return this.dataSource.transaction(async (manager) => {
      await this.lockAdminConfiguration(manager);
      const roles = manager.getRepository(Role);
      if (await roles.findOneBy({ key })) throw new ConflictException(`Ya existe el rol ${key}.`);

      const permissions = await this.getPermissionsByKey(permissionKeys, manager.getRepository(Permission));
      try {
        const role = await roles.save(roles.create({ key, label: normalizedLabel, permissions }));
        return { key: role.key, label: role.label, permissions: permissions.map(({ key: permissionKey }) => permissionKey) };
      } catch (error) {
        if ((error as { driverError?: { code?: string } }).driverError?.code === '23505') {
          throw new ConflictException(`Ya existe el rol ${key}.`);
        }
        throw error;
      }
    });
  }

  async updateRolePermissions(roleKey: string, permissionKeys: string[]) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockAdminConfiguration(manager);
      const roles = manager.getRepository(Role);
      const role = await roles.findOne({ where: { key: roleKey }, relations: { permissions: true } });
      if (!role) throw new NotFoundException('No se encontró el rol.');
      const permissions = await this.getPermissionsByKey(permissionKeys, manager.getRepository(Permission));
      if (role.key === 'administrator' && !permissions.some((permission) => permission.key === 'users:manage')) {
        throw new BadRequestException('El rol administrador debe conservar el permiso para gestionar usuarios.');
      }
      role.permissions = permissions;
      await roles.save(role);
      return { key: role.key, label: role.label, permissions: permissions.map(({ key }) => key) };
    });
  }

  async listRoles() {
    const roles = await this.roles.find({ relations: { permissions: true }, order: { key: 'ASC' } });
    return roles.map(({ key, label, permissions }) => ({
      key,
      label,
      permissions: permissions.map((permission) => permission.key),
    }));
  }

  async listPermissions() {
    const permissions = await this.permissions.find({ order: { key: 'ASC' } });
    return permissions.map(({ key, description }) => ({ key, description }));
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'permission')
      .where('user.email = :email', { email })
      .getOne();
  }

  async findActiveIdentity(id: string): Promise<AuthenticatedUser | null> {
    const user = await this.users.findOne({
      where: { id, isActive: true },
      relations: { roles: { permissions: true } },
    });
    if (!user) return null;

    return {
      id: user.id,
      email: user.email,
      roles: user.roles.map((role) => role.key),
      permissions: [...new Set(user.roles.flatMap((role) => role.permissions.map(({ key }) => key)))],
    };
  }

  async list() {
    const users = await this.users.find({
      relations: { roles: true },
      select: {
        id: true,
        email: true,
        isActive: true,
        createdAt: true,
        roles: { id: true, key: true, label: true },
      },
      order: { createdAt: 'DESC' },
    });
    return users.map(({ id, email, isActive, createdAt, roles }) => ({
      id,
      email,
      isActive,
      createdAt,
      roles: roles.map(({ key, label }) => ({ key, label })),
    }));
  }

  async listAssignees(): Promise<Array<Pick<User, 'id' | 'email'>>> {
    return this.users
      .createQueryBuilder('user')
      .innerJoin('user.roles', 'role')
      .innerJoin('role.permissions', 'permission', 'permission.key = :permission', { permission: 'cases:manage' })
      .where('user.isActive = :isActive', { isActive: true })
      .select(['user.id', 'user.email'])
      .distinct(true)
      .orderBy('user.email', 'ASC')
      .getMany();
  }

  private async getRolesByKey(roleKeys: string[], repository = this.roles): Promise<Role[]> {
    const uniqueKeys = uniqueRoleKeys(roleKeys);
    const roles = await repository.find({ where: { key: In(uniqueKeys) } });
    if (roles.length !== uniqueKeys.length) throw new BadRequestException('Uno o más roles no existen.');
    return roles;
  }

  private async getPermissionsByKey(permissionKeys: string[], repository = this.permissions): Promise<Permission[]> {
    const uniqueKeys = [...new Set(permissionKeys)];
    if (uniqueKeys.length === 0 || uniqueKeys.length !== permissionKeys.length) {
      throw new BadRequestException('Selecciona uno o más permisos válidos.');
    }
    const permissions = await repository.find({ where: { key: In(uniqueKeys) } });
    if (permissions.length !== uniqueKeys.length) throw new BadRequestException('Uno o más permisos no existen.');
    return permissions;
  }

  private async lockAdminConfiguration(manager: EntityManager): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [61521, 9207]);
  }
}