import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { AuthenticatedUser } from '../common/authenticated-user';
import { CurrentUser } from '../common/current-user.decorator';
import { RequirePermissions } from '../common/permissions.decorator';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { PublishWorkflowVersionDto } from './dto/publish-workflow-version.dto';
import { WorkflowsService } from './workflows.service';

@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Get()
  @RequirePermissions('workflows:read')
  list() {
    return this.workflows.list();
  }

  @Post()
  @RequirePermissions('workflows:manage')
  create(@Body() body: CreateWorkflowDto, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.create(body, user);
  }

  @Post(':key/versions')
  @RequirePermissions('workflows:manage')
  publishVersion(
    @Param('key') key: string,
    @Body() body: PublishWorkflowVersionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.publishVersion(key, body, user);
  }
}