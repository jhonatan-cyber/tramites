import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn } from 'class-validator';

const permissionKeys = [
  'users:read',
  'users:manage',
  'cases:create',
  'cases:comment',
  'cases:read:any',
  'cases:manage',
  'workflows:read',
  'workflows:manage',
  'reports:read',
];

export class UpdateRolePermissionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(9)
  @IsIn(permissionKeys, { each: true })
  permissions!: string[];
}