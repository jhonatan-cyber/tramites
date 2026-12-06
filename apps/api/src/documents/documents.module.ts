import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessPolicyService } from '../common/access-policy.service';
import { CaseAttachment } from '../cases/case-attachment.entity';
import { CaseEvent } from '../cases/case-event.entity';
import { CaseFile } from '../cases/case-file.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { DOCUMENT_STORAGE } from './document-storage';
import { DocumentsService } from './documents.service';
import { LocalDocumentStorage } from './local-document-storage';

@Module({
  imports: [TypeOrmModule.forFeature([CaseFile, CaseAttachment, CaseEvent]), NotificationsModule],
  providers: [
    DocumentsService,
    AccessPolicyService,
    { provide: DOCUMENT_STORAGE, useClass: LocalDocumentStorage },
  ],
  exports: [DocumentsService],
})
export class DocumentsModule {}