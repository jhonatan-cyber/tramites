import { Controller, Get, Query } from '@nestjs/common';
import { AuthenticatedUser } from '../common/authenticated-user';
import { CurrentUser } from '../common/current-user.decorator';
import { RequirePermissions } from '../common/permissions.decorator';
import { ReportsFilterDto } from './dto/reports-filter.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @RequirePermissions('reports:read')
  summary(@CurrentUser() user: AuthenticatedUser, @Query() filter: ReportsFilterDto) {
    return this.reports.summary(user, filter);
  }
}