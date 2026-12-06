import { IsString, MaxLength, MinLength } from 'class-validator';

export class CaseNoteDto {
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  note!: string;
}