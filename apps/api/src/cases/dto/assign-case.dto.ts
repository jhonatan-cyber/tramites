import { IsUUID } from 'class-validator';

export class AssignCaseDto {
  @IsUUID()
  assignedUserId!: string;
}