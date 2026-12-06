import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../database/entities/user.entity';
import { CaseFile } from '../cases/case-file.entity';
import { EmailSenderService } from './email-sender.service';
import { Notification } from './notification.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, User, CaseFile])],
  controllers: [NotificationsController],
  providers: [NotificationsService, EmailSenderService],
  exports: [NotificationsService],
})
export class NotificationsModule {}