import { IsBoolean } from 'class-validator';

export class NotificationPreferencesDto {
  @IsBoolean()
  emailNotificationsEnabled!: boolean;
}