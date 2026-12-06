import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn } from 'class-validator';

const roleKeys = ['requester', 'operator', 'administrator'];

export class UpdateUserRolesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsIn(roleKeys, { each: true })
  roles!: string[];
}