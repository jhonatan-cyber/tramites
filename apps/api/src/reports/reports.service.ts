import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/authenticated-user';
import { CaseFile } from '../cases/case-file.entity';
import { ReportsFilterDto } from './dto/reports-filter.dto';
import { parseReportDateRange, summarizeCases } from './report-policy';

@Injectable()
export class ReportsService {
  constructor(@InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>) {}

  async summary(user: AuthenticatedUser, filter: ReportsFilterDto) {
    if (!user.permissions.includes('reports:read')) throw new ForbiddenException();
    const range = parseReportDateRange(filter.from, filter.to);
    const query = this.cases.createQueryBuilder('caseFile')
      .select([
        'caseFile.id',
        'caseFile.status',
        'caseFile.currentStageKey',
        'caseFile.dueAt',
        'caseFile.createdAt',
        'caseFile.closedAt',
      ]);

    if (!user.permissions.includes('cases:read:any')) {
      query.andWhere('caseFile.applicantUserId = :applicantUserId', { applicantUserId: user.id });
    }
    if (range.from) query.andWhere('caseFile.createdAt >= :from', { from: range.from });
    if (range.toExclusive) query.andWhere('caseFile.createdAt < :toExclusive', { toExclusive: range.toExclusive });

    const records = await query.getMany();
    return summarizeCases(records, new Date());
  }
}