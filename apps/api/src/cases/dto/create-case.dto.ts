import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateCaseDto {
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  workflowKey!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(10000)
  description!: string;
}