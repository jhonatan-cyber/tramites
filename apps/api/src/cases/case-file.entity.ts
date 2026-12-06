import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type CaseStatus = 'processing' | 'needs_information' | 'closed';

@Entity({ name: 'case_files' })
export class CaseFile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'case_number', unique: true, length: 32 })
  caseNumber!: string;

  @Column({ name: 'applicant_user_id', type: 'uuid' })
  applicantUserId!: string;

  @Column({ name: 'workflow_version_id', type: 'uuid' })
  workflowVersionId!: string;

  @Column({ name: 'current_stage_key', length: 64 })
  currentStageKey!: string;

  @Column({ type: 'varchar', length: 32, default: 'processing' })
  status!: CaseStatus;

  @Column({ name: 'assigned_user_id', type: 'uuid', nullable: true })
  assignedUserId!: string | null;

  @Column({ length: 200 })
  subject!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ name: 'due_at', type: 'timestamptz', nullable: true })
  dueAt!: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}