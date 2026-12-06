import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessPolicyService } from '../common/access-policy.service';
import { UsersModule } from '../users/users.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { DocumentsModule } from '../documents/documents.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CaseAttachment } from './case-attachment.entity';
import { CaseEvent } from './case-event.entity';
import { CaseFile } from './case-file.entity';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CaseFile, CaseEvent, CaseAttachment]),
    UsersModule,
    WorkflowsModule,
    DocumentsModule,
    NotificationsModule,
  ],
  controllers: [CasesController],
  providers: [CasesService, AccessPolicyService],
})
export class CasesModule {}