import { Type } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { WorkflowConfigurationDto } from './workflow-configuration.dto';

export class CreateWorkflowDto {
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(64)
  key!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label!: string;

  @ValidateNested()
  @Type(() => WorkflowConfigurationDto)
  configuration!: WorkflowConfigurationDto;
}