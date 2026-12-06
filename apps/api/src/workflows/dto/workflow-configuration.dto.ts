import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsString, Matches, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { WorkflowStageDto } from './workflow-stage.dto';

export class WorkflowConfigurationDto {
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_-]{1,63}$/)
  initialStageKey!: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_-]{1,63}$/)
  finalStageKey!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => WorkflowStageDto)
  stages!: WorkflowStageDto[];

  @IsObject()
  transitions!: Record<string, string[]>;
}