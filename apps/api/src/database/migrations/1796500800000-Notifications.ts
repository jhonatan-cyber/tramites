import { MigrationInterface, QueryRunner } from 'typeorm';

export class Notifications1796500800000 implements MigrationInterface {
  name = 'Notifications1796500800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "users" ADD COLUMN "email_notifications_enabled" boolean NOT NULL DEFAULT true');
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "recipient_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "case_file_id" uuid REFERENCES "case_files"("id") ON DELETE SET NULL,
        "event_type" varchar(48) NOT NULL,
        "title" varchar(200) NOT NULL,
        "body" text NOT NULL,
        "dedupe_key" varchar(300) NOT NULL UNIQUE,
        "read_at" timestamptz,
        "email_status" varchar(16) NOT NULL DEFAULT 'pending'
          CHECK ("email_status" IN ('pending', 'sending', 'sent', 'failed', 'suppressed')),
        "email_attempts" integer NOT NULL DEFAULT 0,
        "email_next_attempt_at" timestamptz,
        "email_sent_at" timestamptz,
        "email_last_error" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX "idx_notifications_recipient" ON "notifications" ("recipient_user_id", "created_at" DESC)');
    await queryRunner.query('CREATE INDEX "idx_notifications_email_outbox" ON "notifications" ("email_status", "email_next_attempt_at", "created_at")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "notifications"');
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN "email_notifications_enabled"');
  }
}