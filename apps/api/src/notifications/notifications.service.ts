import { Cron, CronExpression } from '@nestjs/schedule';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import { CaseEvent } from '../cases/case-event.entity';
import { CaseFile } from '../cases/case-file.entity';
import { Notification } from './notification.entity';
import {
  createDeadlineDedupeKey,
  emailRetryDelayMs,
  getDeadlineCategory,
} from './notification-policy';
import { EmailSenderService } from './email-sender.service';

const maxEmailAttempts = 6;
const outboxBatchSize = 25;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    private readonly emailSender: EmailSenderService,
  ) {}

  async recordCaseEvent(manager: EntityManager, record: CaseFile, event: CaseEvent): Promise<void> {
    const recipients = event.actorUserId === record.applicantUserId
      ? record.assignedUserId ? [record.assignedUserId] : await this.staffIds(manager)
      : [record.applicantUserId, ...(record.assignedUserId ? [record.assignedUserId] : [])];
    const title = this.eventTitle(event.eventType);
    const body = event.note?.trim() || `${record.caseNumber}: ${title.toLowerCase()}.`;
    const entries = recipients
      .filter((recipientId) => recipientId !== event.actorUserId)
      .map((recipientUserId) => ({
        recipientUserId,
        caseFileId: record.id,
        eventType: event.eventType,
        title,
        body,
        dedupeKey: `event:${event.id}:${recipientUserId}`,
      }));
    await this.insertNotifications(manager, entries);
  }

  async listForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.notifications.find({
        where: { recipientUserId: userId },
        select: {
          id: true,
          caseFileId: true,
          eventType: true,
          title: true,
          body: true,
          readAt: true,
          createdAt: true,
        },
        order: { createdAt: 'DESC' },
        take: 100,
      }),
      this.notifications.count({ where: { recipientUserId: userId, readAt: IsNull() } }),
    ]);
    return { items, unreadCount };
  }

  async unreadCount(userId: string): Promise<{ unreadCount: number }> {
    return { unreadCount: await this.notifications.count({ where: { recipientUserId: userId, readAt: IsNull() } }) };
  }

  async getPreferences(userId: string): Promise<{ emailNotificationsEnabled: boolean }> {
    const user = await this.users.findOne({
      where: { id: userId },
      select: { id: true, emailNotificationsEnabled: true },
    });
    if (!user) throw new NotFoundException('No se encontró el usuario.');
    return { emailNotificationsEnabled: user.emailNotificationsEnabled };
  }

  async updatePreferences(userId: string, emailNotificationsEnabled: boolean): Promise<{ emailNotificationsEnabled: boolean }> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('No se encontró el usuario.');
    user.emailNotificationsEnabled = emailNotificationsEnabled;
    await this.users.save(user);
    return { emailNotificationsEnabled: user.emailNotificationsEnabled };
  }

  async markRead(id: string, userId: string): Promise<{ id: string; readAt: Date }> {
    const notification = await this.notifications.findOneBy({ id, recipientUserId: userId });
    if (!notification) throw new NotFoundException('No se encontró la notificación.');
    if (!notification.readAt) {
      notification.readAt = new Date();
      await this.notifications.save(notification);
    }
    return { id: notification.id, readAt: notification.readAt! };
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.notifications.update(
      { recipientUserId: userId, readAt: IsNull() },
      { readAt: new Date() },
    );
    return { updated: result.affected ?? 0 };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async createDeadlineNotifications(): Promise<void> {
    const now = new Date();
    const windowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const records = await this.cases.createQueryBuilder('caseFile')
      .where('caseFile.status <> :closed', { closed: 'closed' })
      .andWhere('caseFile.dueAt IS NOT NULL')
      .andWhere('caseFile.dueAt <= :windowEnd', { windowEnd })
      .getMany();

    for (const record of records) {
      if (!record.dueAt) continue;
      const category = getDeadlineCategory(record.dueAt, now);
      if (!category) continue;
      await this.dataSource.transaction(async (manager) => {
        const current = await manager.getRepository(CaseFile).findOne({
          where: { id: record.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!current || current.status === 'closed' || current.dueAt?.getTime() !== record.dueAt?.getTime()) return;

        const recipients = new Set([current.applicantUserId]);
        if (current.assignedUserId) recipients.add(current.assignedUserId);
        else for (const staffId of await this.staffIds(manager)) recipients.add(staffId);

        const title = category === 'overdue' ? 'Plazo vencido' : 'Plazo próximo';
        const body = `${current.caseNumber}: el plazo vence el ${current.dueAt!.toLocaleDateString('es')}.`;
        const entries = [...recipients].map((recipientUserId) => ({
          recipientUserId,
          caseFileId: current.id,
          eventType: `deadline_${category}`,
          title,
          body,
          dedupeKey: createDeadlineDedupeKey(current.id, current.dueAt!, category, recipientUserId),
        }));
        await this.insertNotifications(manager, entries);
      });
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async sendPendingEmails(): Promise<void> {
    if (!this.emailSender.isConfigured()) return;
    await this.notifications.createQueryBuilder()
      .update(Notification)
      .set({ emailStatus: 'pending', emailNextAttemptAt: new Date() })
      .where('email_status = :sending', { sending: 'sending' })
      .andWhere('updated_at < :staleAt', { staleAt: new Date(Date.now() - 10 * 60 * 1000) })
      .execute();

    const claimed = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Notification);
      const batch = await repository.createQueryBuilder('notification')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .where('notification.emailStatus = :pending', { pending: 'pending' })
        .andWhere('(notification.emailNextAttemptAt IS NULL OR notification.emailNextAttemptAt <= :now)', { now: new Date() })
        .orderBy('notification.createdAt', 'ASC')
        .take(outboxBatchSize)
        .getMany();

      for (const notification of batch) {
        notification.emailStatus = 'sending';
        notification.emailAttempts++;
        await repository.save(notification);
      }
      return batch;
    });

    for (const notification of claimed) await this.deliverEmail(notification);
  }

  private async deliverEmail(notification: Notification): Promise<void> {
    try {
      const recipient = await this.users.findOne({
        where: { id: notification.recipientUserId, isActive: true },
        select: { id: true, email: true, emailNotificationsEnabled: true },
      });
      if (!recipient) throw new Error('La cuenta destinataria no está activa.');
      if (!recipient.emailNotificationsEnabled) {
        await this.notifications.update(notification.id, {
          emailStatus: 'suppressed',
          emailNextAttemptAt: null,
          emailLastError: null,
        });
        return;
      }
      await this.emailSender.send(recipient.email, notification.title, notification.body);
      await this.notifications.update(notification.id, {
        emailStatus: 'sent',
        emailSentAt: new Date(),
        emailNextAttemptAt: null,
        emailLastError: null,
      });
    } catch (error) {
      const lastError = error instanceof Error ? error.message.slice(0, 1000) : 'Error de entrega desconocido.';
      const failed = notification.emailAttempts >= maxEmailAttempts;
      await this.notifications.update(notification.id, {
        emailStatus: failed ? 'failed' : 'pending',
        emailNextAttemptAt: failed ? null : new Date(Date.now() + emailRetryDelayMs(notification.emailAttempts)),
        emailLastError: lastError,
      });
      this.logger.warn(`Fallo de correo para la notificación ${notification.id}: ${lastError}`);
    }
  }

  private async staffIds(manager: EntityManager): Promise<string[]> {
    const rows = await manager.getRepository(User).createQueryBuilder('user')
      .innerJoin('user.roles', 'role')
      .innerJoin('role.permissions', 'permission', 'permission.key = :permission', { permission: 'cases:manage' })
      .where('user.isActive = :active', { active: true })
      .select('user.id', 'id')
      .distinct(true)
      .getRawMany<{ id: string }>();
    return rows.map(({ id }) => id);
  }

  private async insertNotifications(manager: EntityManager, entries: Array<Partial<Notification>>): Promise<void> {
    if (entries.length === 0) return;
    await manager.getRepository(Notification).createQueryBuilder()
      .insert()
      .values(entries)
      .orIgnore()
      .execute();
  }

  private eventTitle(eventType: string): string {
    const titles: Record<string, string> = {
      case_created: 'Nueva solicitud recibida',
      assignment_changed: 'Responsable asignado',
      stage_changed: 'Etapa actualizada',
      information_requested: 'Se requiere información',
      information_provided: 'Respuesta recibida',
      observation_added: 'Nueva observación',
      attachment_added: 'Nuevo documento adjunto',
      case_closed: 'Expediente cerrado',
    };
    return titles[eventType] ?? 'Actualización del expediente';
  }
}