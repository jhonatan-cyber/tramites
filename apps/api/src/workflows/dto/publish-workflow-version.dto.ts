import { Type } from 'class-transformer';
import { IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { WorkflowConfigurationDto } from './workflow-configuration.dto';

export class PublishWorkflowVersionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label!: string;

  @ValidateNested()
  @Type(() => WorkflowConfigurationDto)
  configuration!: WorkflowConfigurationDto;
}