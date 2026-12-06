import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkflowCases1796428800000 implements MigrationInterface {
  name = 'WorkflowCases1796428800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "workflow_definitions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "key" varchar(64) NOT NULL UNIQUE,
        "label" varchar(120) NOT NULL,
        "current_version" integer NOT NULL DEFAULT 1,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "workflow_versions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "workflow_id" uuid NOT NULL REFERENCES "workflow_definitions"("id") ON DELETE RESTRICT,
        "version" integer NOT NULL,
        "configuration" jsonb NOT NULL,
        "created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE ("workflow_id", "version")
      )
    `);
    await queryRunner.query(`
      CREATE FUNCTION reject_workflow_version_mutation() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'workflow_versions are immutable';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_workflow_versions_immutable"
      BEFORE UPDATE OR DELETE ON "workflow_versions"
      FOR EACH ROW EXECUTE FUNCTION reject_workflow_version_mutation()
    `);
    await queryRunner.query(`
      CREATE TABLE "case_files" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "case_number" varchar(32) NOT NULL UNIQUE,
        "applicant_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "workflow_version_id" uuid NOT NULL REFERENCES "workflow_versions"("id") ON DELETE RESTRICT,
        "current_stage_key" varchar(64) NOT NULL,
        "status" varchar(32) NOT NULL DEFAULT 'processing',
        "assigned_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "subject" varchar(200) NOT NULL,
        "description" text NOT NULL,
        "due_at" timestamptz,
        "closed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "case_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "case_file_id" uuid NOT NULL REFERENCES "case_files"("id") ON DELETE RESTRICT,
        "actor_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "event_type" varchar(48) NOT NULL,
        "from_value" jsonb,
        "to_value" jsonb,
        "note" text,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "case_attachments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "case_file_id" uuid NOT NULL REFERENCES "case_files"("id") ON DELETE RESTRICT,
        "uploaded_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "original_name" varchar(255) NOT NULL,
        "storage_key" varchar(512) NOT NULL,
        "content_type" varchar(160) NOT NULL,
        "size_bytes" bigint NOT NULL CHECK ("size_bytes" > 0),
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX "idx_case_applicant" ON "case_files" ("applicant_user_id", "created_at")');
    await queryRunner.query('CREATE INDEX "idx_case_assignee" ON "case_files" ("assigned_user_id", "status")');
    await queryRunner.query('CREATE INDEX "idx_case_due" ON "case_files" ("due_at") WHERE "status" <> \'closed\'');
    await queryRunner.query('CREATE INDEX "idx_case_events_timeline" ON "case_events" ("case_file_id", "created_at")');
    await queryRunner.query(`
      CREATE FUNCTION reject_case_event_mutation() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'case_events are append-only';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_case_events_immutable"
      BEFORE UPDATE OR DELETE ON "case_events"
      FOR EACH ROW EXECUTE FUNCTION reject_case_event_mutation()
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TRIGGER "trg_case_events_immutable" ON "case_events"');
    await queryRunner.query('DROP FUNCTION reject_case_event_mutation()');
    await queryRunner.query('DROP TRIGGER "trg_workflow_versions_immutable" ON "workflow_versions"');
    await queryRunner.query('DROP FUNCTION reject_workflow_version_mutation()');
    await queryRunner.query('DROP TABLE "case_attachments"');
    await queryRunner.query('DROP TABLE "case_events"');
    await queryRunner.query('DROP TABLE "case_files"');
    await queryRunner.query('DROP TABLE "workflow_versions"');
    await queryRunner.query('DROP TABLE "workflow_definitions"');
  }
}