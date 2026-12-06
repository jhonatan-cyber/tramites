import { resolve } from 'node:path';
import { hash } from 'bcryptjs';
import { config } from 'dotenv';
import { database } from './data-source';
import { Permission } from './entities/permission.entity';
import { Role } from './entities/role.entity';
import { User } from './entities/user.entity';
import { WorkflowDefinition } from '../workflows/workflow-definition.entity';
import { WorkflowVersion } from '../workflows/workflow-version.entity';
import type { WorkflowConfiguration } from '../workflows/workflow-configuration';

config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), '../../.env'), override: false });

const permissionDefinitions = [
  ['users:read', 'Consultar usuarios'],
  ['users:manage', 'Administrar usuarios y roles'],
  ['cases:create', 'Presentar solicitudes de trámite'],
  ['cases:comment', 'Aportar observaciones a un expediente propio'],
  ['cases:read:any', 'Consultar expedientes asignados o visibles al personal'],
  ['cases:manage', 'Gestionar expedientes'],
  ['workflows:read', 'Consultar tipos de trámite publicados'],
  ['workflows:manage', 'Configurar tipos y etapas de trámite'],
  ['reports:read', 'Consultar informes operativos'],
] as const;

async function seed(): Promise<void> {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new Error('Define INITIAL_ADMIN_EMAIL y una INITIAL_ADMIN_PASSWORD de al menos 12 caracteres.');
  }

  await database.initialize();
  const permissionRepository = database.getRepository(Permission);
  const roleRepository = database.getRepository(Role);
  const userRepository = database.getRepository(User);

  const permissions: Permission[] = [];
  for (const [key, description] of permissionDefinitions) {
    let permission = await permissionRepository.findOneBy({ key });
    if (!permission) {
      permission = await permissionRepository.save(permissionRepository.create({ key, description }));
    }
    permissions.push(permission);
  }

  const roleDefinitions = [
    {
      key: 'requester',
      label: 'Solicitante',
      permissionKeys: ['cases:create', 'cases:comment', 'workflows:read'],
    },
    {
      key: 'operator',
      label: 'Operador',
      permissionKeys: ['cases:read:any', 'cases:manage', 'cases:comment', 'workflows:read', 'reports:read'],
    },
    {
      key: 'administrator',
      label: 'Administrador',
      permissionKeys: permissionDefinitions.map(([key]) => key),
    },
  ];

  const roles: Role[] = [];
  for (const definition of roleDefinitions) {
    let role = await roleRepository.findOne({
      where: { key: definition.key },
      relations: { permissions: true },
    });
    if (!role) role = roleRepository.create({ key: definition.key, label: definition.label });
    role.label = definition.label;
    role.permissions = permissions.filter((permission) => definition.permissionKeys.includes(permission.key));
    roles.push(await roleRepository.save(role));
  }

  let admin = await userRepository.findOne({ where: { email }, relations: { roles: true } });
  if (!admin) {
    admin = userRepository.create({
      email,
      passwordHash: await hash(password, 12),
      isActive: true,
      roles: [roles.find((role) => role.key === 'administrator')!],
    });
  } else {
    admin.roles = [roles.find((role) => role.key === 'administrator')!];
  }
  await userRepository.save(admin);

  const workflowRepository = database.getRepository(WorkflowDefinition);
  const workflowVersionRepository = database.getRepository(WorkflowVersion);
  const defaultWorkflow = await workflowRepository.findOneBy({ key: 'general' });
  if (!defaultWorkflow) {
    const configuration: WorkflowConfiguration = {
      initialStageKey: 'received',
      finalStageKey: 'closed',
      stages: [
        { key: 'received', label: 'Recibido', defaultDueDays: 2 },
        { key: 'review', label: 'En revisión', defaultDueDays: 5 },
        { key: 'waiting_for_applicant', label: 'Pendiente del solicitante', defaultDueDays: 10 },
        { key: 'resolved', label: 'Resuelto', defaultDueDays: 2 },
        { key: 'closed', label: 'Cerrado' },
      ],
      transitions: {
        received: ['review'],
        review: ['waiting_for_applicant', 'resolved'],
        waiting_for_applicant: ['review'],
        resolved: ['closed'],
      },
    };
    const workflow = await workflowRepository.save(
      workflowRepository.create({ key: 'general', label: 'Trámite general', currentVersion: 1, createdByUserId: admin.id }),
    );
    await workflowVersionRepository.save(
      workflowVersionRepository.create({
        workflowId: workflow.id,
        version: 1,
        configuration,
        createdByUserId: admin.id,
      }),
    );
  }

  console.info(`Roles, flujo general y permisos listos. Administrador inicial: ${email}.`);
  await database.destroy();
}

void seed().catch(async (error: unknown) => {
  console.error('No se pudo completar la carga inicial.', error);
  if (database.isInitialized) await database.destroy();
  process.exitCode = 1;
});