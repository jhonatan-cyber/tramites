import { BadRequestException } from '@nestjs/common';

export interface ReportCase {
  status: 'processing' | 'needs_information' | 'closed';
  currentStageKey: string;
  dueAt: Date | null;
  createdAt: Date;
  closedAt: Date | null;
}

export function parseReportDateRange(from?: string, to?: string): { from?: Date; toExclusive?: Date } {
  const parseDate = (value: string): Date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Las fechas deben usar el formato AAAA-MM-DD.');
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException('La fecha indicada no es válida.');
    }
    return date;
  };

  const fromDate = from ? parseDate(from) : undefined;
  const toDate = to ? parseDate(to) : undefined;
  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw new BadRequestException('La fecha inicial debe ser anterior a la fecha final.');
  }
  const toExclusive = toDate ? new Date(toDate.getTime() + 24 * 60 * 60 * 1000) : undefined;
  return { from: fromDate, toExclusive };
}

export function summarizeCases(records: ReportCase[], now: Date) {
  const statusCounts = { processing: 0, needs_information: 0, closed: 0 };
  const stageCounts = Object.create(null) as Record<string, number>;
  let dueSoonCount = 0;
  let overdueCount = 0;
  const resolutionTimes: number[] = [];

  for (const record of records) {
    statusCounts[record.status]++;
    stageCounts[record.currentStageKey] = (stageCounts[record.currentStageKey] ?? 0) + 1;
    if (record.dueAt && record.status !== 'closed') {
      if (record.dueAt.getTime() <= now.getTime()) overdueCount++;
      else if (record.dueAt.getTime() <= now.getTime() + 24 * 60 * 60 * 1000) dueSoonCount++;
    }
    if (record.closedAt) resolutionTimes.push(record.closedAt.getTime() - record.createdAt.getTime());
  }

  const averageResolutionHours = resolutionTimes.length
    ? Math.round(resolutionTimes.reduce((sum, duration) => sum + duration, 0) / resolutionTimes.length / 360000) / 10
    : null;

  return {
    total: records.length,
    statusCounts,
    stageCounts,
    dueSoonCount,
    overdueCount,
    completedCount: resolutionTimes.length,
    averageResolutionHours,
  };
}