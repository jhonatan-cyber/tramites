import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AccessPolicyService } from '../common/access-policy.service';
import { AuthenticatedUser } from '../common/authenticated-user';
import { UsersService } from '../users/users.service';
import { assertWorkflowTransition, findWorkflowStage } from '../workflows/workflow-policy';
import { WorkflowsService } from '../workflows/workflows.service';
import { pinWorkflowVersion } from '../workflows/workflow-version-reference';
import { NotificationsService } from '../notifications/notifications.service';
import { AssignCaseDto } from './dto/assign-case.dto';
import { CreateCaseDto } from './dto/create-case.dto';
import { CaseNoteDto } from './dto/case-note.dto';
import { TransitionCaseDto } from './dto/transition-case.dto';
import { CaseAttachment } from './case-attachment.entity';
import { CaseEvent } from './case-event.entity';
import { CaseFile } from './case-file.entity';

@Injectable()
export class CasesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseEvent) private readonly events: Repository<CaseEvent>,
    @InjectRepository(CaseAttachment) private readonly attachments: Repository<CaseAttachment>,
    private readonly workflows: WorkflowsService,
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
    private readonly accessPolicy: AccessPolicyService,
  ) {}

  async create(dto: CreateCaseDto, actor: AuthenticatedUser) {
    this.requirePermission(actor, 'cases:create');
    const { workflow, version: activeVersion } = await this.workflows.getActiveVersion(dto.workflowKey);
    const version = pinWorkflowVersion(activeVersion);
    const configuration = version.configuration;
    const initialStage = findWorkflowStage(configuration, configuration.initialStageKey);
    const subject = dto.subject.trim();
    const description = dto.description.trim();
    if (subject.length < 3 || description.length < 10) {
      throw new BadRequestException('El asunto y la descripción deben contener información válida.');
    }
    const id = randomUUID();
    const now = new Date();
    const record = this.cases.create({
      id,
      caseNumber: `TRM-${now.getUTCFullYear()}-${id.slice(0, 12).toUpperCase()}`,
      applicantUserId: actor.id,
      workflowVersionId: version.workflowVersionId,
      currentStageKey: initialStage.key,
      status: 'processing',
      assignedUserId: null,
      subject,
      description,
      dueAt: this.dueDate(initialStage.defaultDueDays),
      closedAt: null,
    });

    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(CaseFile).save(record);
      await this.addEvent(manager, saved, {
        caseFileId: saved.id,
        actorUserId: actor.id,
        eventType: 'case_created',
        fromValue: null,
        toValue: {
          caseNumber: saved.caseNumber,
          stage: saved.currentStageKey,
          workflowKey: workflow.key,
          workflowVersion: version.version,
        },
        note: null,
      });
      return saved;
    });
  }

  async list(actor: AuthenticatedUser): Promise<CaseFile[]> {
    const query = this.cases.createQueryBuilder('caseFile').orderBy('caseFile.createdAt', 'DESC');
    if (!actor.permissions.includes('cases:read:any')) {
      query.where('caseFile.applicantUserId = :applicantUserId', { applicantUserId: actor.id });
    }
    return query.getMany();
  }

  async getById(id: string, actor: AuthenticatedUser) {
    const record = await this.findAccessibleCase(id, actor);
    const [workflowVersion, events, attachments] = await Promise.all([
      this.workflows.getVersion(record.workflowVersionId),
      this.events.find({ where: { caseFileId: id }, order: { createdAt: 'ASC' } }),
      this.attachments.find({ where: { caseFileId: id }, order: { createdAt: 'ASC' } }),
    ]);

    return {
      ...record,
      workflow: { version: workflowVersion.version, configuration: workflowVersion.configuration },
      events,
      attachments: attachments.map(({ id: attachmentId, originalName, contentType, sizeBytes, createdAt }) => ({
        id: attachmentId,
        originalName,
        contentType,
        sizeBytes,
        createdAt,
      })),
    };
  }

  async listAttachments(id: string, actor: AuthenticatedUser) {
    await this.findAccessibleCase(id, actor);
    const attachments = await this.attachments.find({ where: { caseFileId: id }, order: { createdAt: 'ASC' } });
    return attachments.map(({ id: attachmentId, originalName, contentType, sizeBytes, createdAt }) => ({
      id: attachmentId,
      originalName,
      contentType,
      sizeBytes,
      createdAt,
    }));
  }

  async assign(id: string, dto: AssignCaseDto, actor: AuthenticatedUser) {
    this.requirePermission(actor, 'cases:manage');
    const assignee = await this.users.findActiveIdentity(dto.assignedUserId);
    if (!assignee || !assignee.permissions.includes('cases:manage')) {
      throw new BadRequestException('El responsable debe ser un operador o administrador activo.');
    }

    return this.dataSource.transaction(async (manager) => {
      const record = await this.lockCase(manager, id);
      this.assertOpen(record);
      if (record.assignedUserId === assignee.id) return record;

      const previousAssignee = record.assignedUserId;
      record.assignedUserId = assignee.id;
      const saved = await manager.getRepository(CaseFile).save(record);
      await this.addEvent(manager, saved, {
        caseFileId: id,
        actorUserId: actor.id,
        eventType: 'assignment_changed',
        fromValue: { assignedUserId: previousAssignee },
        toValue: { assignedUserId: assignee.id },
        note: null,
      });
      return saved;
    });
  }

  async transition(id: string, dto: TransitionCaseDto, actor: AuthenticatedUser) {
    this.requirePermission(actor, 'cases:manage');
    return this.changeStage(id, dto.toStageKey, dto.note ?? null, actor);
  }

  async close(id: string, actor: AuthenticatedUser) {
    this.requirePermission(actor, 'cases:manage');
    const record = await this.cases.findOneBy({ id });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    const version = await this.workflows.getVersion(record.workflowVersionId);
    return this.changeStage(id, version.configuration.finalStageKey, 'Expediente cerrado.', actor);
  }

  async requestInformation(id: string, dto: CaseNoteDto, actor: AuthenticatedUser) {
    this.requirePermission(actor, 'cases:manage');
    return this.dataSource.transaction(async (manager) => {
      const record = await this.lockCase(manager, id);
      this.assertOpen(record);
      const previousStatus = record.status;
      record.status = 'needs_information';
      const saved = await manager.getRepository(CaseFile).save(record);
      await this.addEvent(manager, saved, {
        caseFileId: id,
        actorUserId: actor.id,
        eventType: 'information_requested',
        fromValue: { status: previousStatus },
        toValue: { status: saved.status },
        note: dto.note.trim(),
      });
      return saved;
    });
  }

  async addObservation(id: string, dto: CaseNoteDto, actor: AuthenticatedUser) {
    const record = await this.cases.findOneBy({ id });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    this.accessPolicy.assertCanReadOwnedRecord(actor, record.applicantUserId, 'cases:manage');
    if (actor.id === record.applicantUserId && !actor.permissions.includes('cases:comment')) {
      throw new ForbiddenException();
    }
    if (actor.id === record.applicantUserId && record.status !== 'needs_information') {
      throw new ForbiddenException('Solo puedes responder cuando el expediente solicita información.');
    }

    return this.dataSource.transaction(async (manager) => {
      const lockedRecord = await this.lockCase(manager, id);
      this.assertOpen(lockedRecord);
      const previousStatus = lockedRecord.status;
      const requesterReply = actor.id === lockedRecord.applicantUserId;
      if (requesterReply && previousStatus !== 'needs_information') {
        throw new ForbiddenException('Solo puedes responder cuando el expediente solicita información.');
      }
      if (requesterReply) lockedRecord.status = 'processing';
      const saved = await manager.getRepository(CaseFile).save(lockedRecord);
      await this.addEvent(manager, saved, {
        caseFileId: id,
        actorUserId: actor.id,
        eventType: requesterReply ? 'information_provided' : 'observation_added',
        fromValue: requesterReply ? { status: previousStatus } : null,
        toValue: requesterReply ? { status: saved.status } : null,
        note: dto.note.trim(),
      });
      return saved;
    });
  }

  private async changeStage(id: string, toStageKey: string, note: string | null, actor: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const record = await this.lockCase(manager, id);
      this.assertOpen(record);
      const version = await this.workflows.getVersion(record.workflowVersionId);
      const configuration = version.configuration;
      assertWorkflowTransition(configuration, record.currentStageKey, toStageKey);
      const target = findWorkflowStage(configuration, toStageKey);
      const previous = { stage: record.currentStageKey, status: record.status, dueAt: record.dueAt };
      const closing = toStageKey === configuration.finalStageKey;
      record.currentStageKey = toStageKey;
      record.status = closing ? 'closed' : 'processing';
      record.dueAt = closing ? null : this.dueDate(target.defaultDueDays);
      record.closedAt = closing ? new Date() : null;

      const saved = await manager.getRepository(CaseFile).save(record);
      await this.addEvent(manager, saved, {
        caseFileId: id,
        actorUserId: actor.id,
        eventType: closing ? 'case_closed' : 'stage_changed',
        fromValue: previous,
        toValue: { stage: saved.currentStageKey, status: saved.status, dueAt: saved.dueAt },
        note,
      });
      return saved;
    });
  }

  private async findAccessibleCase(id: string, actor: AuthenticatedUser): Promise<CaseFile> {
    const record = await this.cases.findOneBy({ id });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    this.accessPolicy.assertCanReadOwnedRecord(actor, record.applicantUserId, 'cases:read:any');
    return record;
  }

  private async lockCase(manager: EntityManager, id: string): Promise<CaseFile> {
    const record = await manager.getRepository(CaseFile).findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!record) throw new NotFoundException('No se encontró el expediente.');
    return record;
  }

  private async addEvent(manager: EntityManager, record: CaseFile, event: Partial<CaseEvent>): Promise<void> {
    const repository = manager.getRepository(CaseEvent);
    const savedEvent = await repository.save(repository.create(event));
    await this.notifications.recordCaseEvent(manager, record, savedEvent);
  }

  private assertOpen(record: CaseFile): void {
    if (record.status === 'closed') throw new BadRequestException('El expediente ya está cerrado.');
  }

  private requirePermission(actor: AuthenticatedUser, permission: string): void {
    if (!actor.permissions.includes(permission)) throw new ForbiddenException();
  }

  private dueDate(days?: number): Date | null {
    return days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;
  }
}