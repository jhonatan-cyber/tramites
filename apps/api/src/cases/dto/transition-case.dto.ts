import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class TransitionCaseDto {
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_-]{1,63}$/)
  toStageKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string;
}