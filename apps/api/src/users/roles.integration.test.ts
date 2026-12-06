import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { User } from '../database/entities/user.entity';
import type { Role } from '../database/entities/role.entity';
import type { Permission } from '../database/entities/permission.entity';

const integrationSuite = process.env.RUN_DATABASE_INTEGRATION_TESTS === '1' ? describe : describe.skip;

integrationSuite('POST /users/roles PostgreSQL integration', () => {
  let app: INestApplication | undefined;
  let dataSource: DataSource | undefined;
  let apiUrl: string;
  let UserEntity: typeof User;
  let RoleEntity: typeof Role;
  let PermissionEntity: typeof Permission;
  let testUserEmail: string;
  let testAdminRoleKey: string;
  let testRoleKey: string;
  let createdPermission = false;
  let password: string;

  beforeAll(async () => {
    const { config } = await import('dotenv');
    const { randomUUID } = await import('node:crypto');
    const { resolve } = await import('node:path');

    config({ path: resolve(process.cwd(), '.env') });
    config({ path: resolve(process.cwd(), '../../.env'), override: false });

    const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error('Configura DATABASE_URL o TEST_DATABASE_URL para la prueba de integración.');

    const databaseHost = new URL(databaseUrl).hostname;
    if (!['localhost', '127.0.0.1', '::1'].includes(databaseHost)) {
      throw new Error('La prueba de integración solo se ejecuta contra una base PostgreSQL local.');
    }
    process.env.DATABASE_URL = databaseUrl;
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('replace-with-')) {
      process.env.JWT_SECRET = randomUUID() + randomUUID();
    }

    await import('reflect-metadata');
    const [{ NestFactory }, { ValidationPipe }, { DataSource: DataSourceToken }, { AppModule }, userEntity, roleEntity, permissionEntity, { hash }] =
      await Promise.all([
        import('@nestjs/core'),
        import('@nestjs/common'),
        import('typeorm'),
        import('../../dist/app.module.js'),
        import('../../dist/database/entities/user.entity.js'),
        import('../../dist/database/entities/role.entity.js'),
        import('../../dist/database/entities/permission.entity.js'),
        import('bcryptjs'),
      ]);

    UserEntity = userEntity.User;
    RoleEntity = roleEntity.Role;
    PermissionEntity = permissionEntity.Permission;
    app = await NestFactory.create(AppModule, { logger: false });
    dataSource = app.get(DataSourceToken);
    await dataSource.runMigrations();

    const identity = randomUUID().replaceAll('-', '');
    testUserEmail = `integration-${identity}@example.invalid`;
    testAdminRoleKey = `integration-admin-${identity}`;
    testRoleKey = `integration-role-${identity}`;
    password = `test-password-${identity}`;

    const permissionRepository = dataSource.getRepository(PermissionEntity);
    let manageUsers = await permissionRepository.findOneBy({ key: 'users:manage' });
    if (!manageUsers) {
      manageUsers = await permissionRepository.save(
        permissionRepository.create({ key: 'users:manage', description: 'Administrar usuarios y roles' }),
      );
      createdPermission = true;
    }

    const adminRole = await dataSource.getRepository(RoleEntity).save(
      dataSource.getRepository(RoleEntity).create({
        key: testAdminRoleKey,
        label: 'Administrador de integración',
        permissions: [manageUsers],
      }),
    );
    await dataSource.getRepository(UserEntity).save(
      dataSource.getRepository(UserEntity).create({
        email: testUserEmail,
        passwordHash: await hash(password, 4),
        isActive: true,
        emailNotificationsEnabled: true,
        roles: [adminRole],
      }),
    );

    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    apiUrl = await app.getUrl();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (testRoleKey) await dataSource.getRepository(RoleEntity).delete({ key: testRoleKey });
      if (testUserEmail) await dataSource.getRepository(UserEntity).delete({ email: testUserEmail });
      if (testAdminRoleKey) await dataSource.getRepository(RoleEntity).delete({ key: testAdminRoleKey });
      if (createdPermission) await dataSource.getRepository(PermissionEntity).delete({ key: 'users:manage' });
    }
    await app?.close();
  });

  it('authenticates, creates a role, persists it, and rejects duplicate keys over HTTP', async () => {
    const denied = await fetch(`${apiUrl}/users/roles`);
    expect(denied.status).toBe(401);

    const login = await fetch(`${apiUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUserEmail, password }),
    });
    expect(login.status).toBe(201);
    const session = await login.json() as { accessToken: string };
    const headers = {
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
    };
    const rolePayload = {
      key: testRoleKey,
      label: ' Rol de integración ',
      permissions: ['users:manage'],
    };

    const created = await fetch(`${apiUrl}/users/roles`, {
      method: 'POST',
      headers,
      body: JSON.stringify(rolePayload),
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({
      key: testRoleKey,
      label: 'Rol de integración',
      permissions: ['users:manage'],
    });

    const rolesResponse = await fetch(`${apiUrl}/users/roles`, { headers });
    expect(rolesResponse.status).toBe(200);
    const roles = await rolesResponse.json() as Array<{ key: string; label: string; permissions: string[] }>;
    expect(roles).toContainEqual({
      key: testRoleKey,
      label: 'Rol de integración',
      permissions: ['users:manage'],
    });

    const duplicate = await fetch(`${apiUrl}/users/roles`, {
      method: 'POST',
      headers,
      body: JSON.stringify(rolePayload),
    });
    expect(duplicate.status).toBe(409);
  });
});