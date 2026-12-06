import { DataSource } from 'typeorm';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { CaseAttachment } from '../cases/case-attachment.entity';
import { CaseEvent } from '../cases/case-event.entity';
import { CaseFile } from '../cases/case-file.entity';
import { Permission } from './entities/permission.entity';
import { Role } from './entities/role.entity';
import { User } from './entities/user.entity';
import { WorkflowDefinition } from '../workflows/workflow-definition.entity';
import { WorkflowVersion } from '../workflows/workflow-version.entity';
import { Notification } from '../notifications/notification.entity';
import { InitialIdentity1710000000000 } from './migrations/1710000000000-InitialIdentity';
import { WorkflowCases1796428800000 } from './migrations/1796428800000-WorkflowCases';
import { Notifications1796500800000 } from './migrations/1796500800000-Notifications';

config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), '../../.env'), override: false });

export const database = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [User, Role, Permission, WorkflowDefinition, WorkflowVersion, CaseFile, CaseEvent, CaseAttachment, Notification],
  synchronize: false,
  migrationsRun: false,
  migrations: [InitialIdentity1710000000000, WorkflowCases1796428800000, Notifications1796500800000],
});