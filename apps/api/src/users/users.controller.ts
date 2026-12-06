import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { RequirePermissions } from '../common/permissions.decorator';
import { AuthenticatedUser } from '../common/authenticated-user';
import { UsersService } from './users.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';
import { UserStatusDto } from './dto/user-status.dto';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  getCurrentUser(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @Get('assignees')
  @RequirePermissions('cases:manage')
  listAssignees() {
    return this.users.listAssignees();
  }

  @Get('roles')
  @RequirePermissions('users:manage')
  listRoles() {
    return this.users.listRoles();
  }

  @Post('roles')
  @RequirePermissions('users:manage')
  createRole(@Body() body: CreateRoleDto) {
    return this.users.createRole(body.key, body.label, body.permissions);
  }

  @Get('permissions')
  @RequirePermissions('users:manage')
  listPermissions() {
    return this.users.listPermissions();
  }

  @Post()
  @RequirePermissions('users:manage')
  create(@Body() body: CreateUserDto) {
    return this.users.createManagedUser(body.email, body.password, body.roles);
  }

  @Patch(':id/roles')
  @RequirePermissions('users:manage')
  updateRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserRolesDto,
  ) {
    return this.users.updateRoles(id, body.roles);
  }

  @Patch(':id/status')
  @RequirePermissions('users:manage')
  setActive(@Param('id', ParseUUIDPipe) id: string, @Body() body: UserStatusDto) {
    return this.users.setActive(id, body.isActive);
  }

  @Patch('roles/:key/permissions')
  @RequirePermissions('users:manage')
  updateRolePermissions(@Param('key') key: string, @Body() body: UpdateRolePermissionsDto) {
    return this.users.updateRolePermissions(key, body.permissions);
  }

  @Get()
  @RequirePermissions('users:read')
  list() {
    return this.users.list();
  }
}