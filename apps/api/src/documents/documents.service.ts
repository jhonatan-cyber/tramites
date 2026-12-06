import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AccessPolicyService } from '../common/access-policy.service';
import { AuthenticatedUser } from '../common/authenticated-user';
import { CaseAttachment } from '../cases/case-attachment.entity';
import { CaseEvent } from '../cases/case-event.entity';
import { CaseFile } from '../cases/case-file.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { DOCUMENT_STORAGE, DocumentStorage } from './document-storage';
import { isAllowedDocument } from './file-validation';

const maxFileSize = 5 * 1024 * 1024;

@Injectable()
export class DocumentsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseAttachment) private readonly attachments: Repository<CaseAttachment>,
    @Inject(DOCUMENT_STORAGE) private readonly storage: DocumentStorage,
    private readonly accessPolicy: AccessPolicyService,
    private readonly notifications: NotificationsService,
  ) {}

  async upload(caseId: string, file: Express.Multer.File | undefined, actor: AuthenticatedUser) {
    if (!file?.buffer?.length) throw new BadRequestException('Selecciona un documento.');
    if (file.size > maxFileSize || file.buffer.length > maxFileSize) {
      throw new BadRequestException('El documento supera el límite de 5 MB.');
    }
    if (!isAllowedDocument(file.mimetype, file.buffer)) {
      throw new BadRequestException('Solo se aceptan documentos PDF, PNG o JPEG válidos.');
    }

    const record = await this.cases.findOneBy({ id: caseId });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    this.assertCanUpload(record, actor);

    const storageKey = randomUUID();
    const originalName = this.safeFileName(file.originalname);
    await this.storage.save(storageKey, file.buffer);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const lockedRecord = await this.lockCase(manager, caseId);
        this.assertCanUpload(lockedRecord, actor);
        const repository = manager.getRepository(CaseAttachment);
        const attachment = await repository.save(repository.create({
          caseFileId: caseId,
          uploadedByUserId: actor.id,
          originalName,
          storageKey,
          contentType: file.mimetype,
          sizeBytes: String(file.buffer.length),
        }));
        const event = await manager.getRepository(CaseEvent).save({
          caseFileId: caseId,
          actorUserId: actor.id,
          eventType: 'attachment_added',
          fromValue: null,
          toValue: {
            attachmentId: attachment.id,
            originalName,
            contentType: file.mimetype,
            sizeBytes: file.buffer.length,
          },
          note: null,
        });
        await this.notifications.recordCaseEvent(manager, lockedRecord, event);
        return this.publicAttachment(attachment);
      });
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async download(caseId: string, attachmentId: string, actor: AuthenticatedUser) {
    const record = await this.cases.findOneBy({ id: caseId });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    this.accessPolicy.assertCanReadOwnedRecord(actor, record.applicantUserId, 'cases:read:any');

    const attachment = await this.attachments.findOneBy({ id: attachmentId, caseFileId: caseId });
    if (!attachment) throw new NotFoundException('No se encontró el documento.');
    const content = await this.storage.read(attachment.storageKey);
    if (!content) throw new NotFoundException('El archivo no está disponible en el almacenamiento.');

    return { content, attachment: this.publicAttachment(attachment) };
  }

  private async lockCase(manager: EntityManager, caseId: string): Promise<CaseFile> {
    const record = await manager.getRepository(CaseFile).findOne({
      where: { id: caseId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    return record;
  }

  private assertCanUpload(record: CaseFile, actor: AuthenticatedUser): void {
    this.accessPolicy.assertCanReadOwnedRecord(actor, record.applicantUserId, 'cases:manage');
    if (record.status === 'closed') throw new BadRequestException('No se pueden adjuntar documentos a un expediente cerrado.');
    if (actor.id === record.applicantUserId && !actor.permissions.includes('cases:comment')) {
      throw new ForbiddenException();
    }
  }


  private safeFileName(name: string): string {
    const basename = name.split(/[\\/]/).pop() ?? 'documento';
    const safeName = basename.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255);
    return safeName || 'documento';
  }

  private publicAttachment(attachment: CaseAttachment) {
    return {
      id: attachment.id,
      originalName: attachment.originalName,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
      createdAt: attachment.createdAt,
    };
  }
}