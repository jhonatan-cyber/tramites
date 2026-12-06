import { describe, expect, it } from 'bun:test';
import { BadRequestException } from '@nestjs/common';
import { parseReportDateRange, summarizeCases } from './report-policy';

describe('report policy', () => {
  it('respects inclusive date filters as UTC calendar days', () => {
    const range = parseReportDateRange('2026-12-01', '2026-12-05');
    expect(range.from?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(range.toExclusive?.toISOString()).toBe('2026-12-06T00:00:00.000Z');
  });

  it('rejects invalid or reversed date ranges', () => {
    expect(() => parseReportDateRange('2026-02-30', '2026-03-01')).toThrow(BadRequestException);
    expect(() => parseReportDateRange('2026-12-06', '2026-12-05')).toThrow(BadRequestException);
  });

  it('calculates status, stage, deadline and average resolution metrics', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    const result = summarizeCases([
      {
        status: 'processing', currentStageKey: 'review',
        dueAt: new Date('2026-12-06T11:00:00.000Z'),
        createdAt: new Date('2026-12-04T12:00:00.000Z'), closedAt: null,
      },
      {
        status: 'needs_information', currentStageKey: 'waiting',
        dueAt: new Date('2026-12-05T11:00:00.000Z'),
        createdAt: new Date('2026-12-03T12:00:00.000Z'), closedAt: null,
      },
      {
        status: 'closed', currentStageKey: 'closed', dueAt: null,
        createdAt: new Date('2026-12-03T12:00:00.000Z'), closedAt: new Date('2026-12-05T12:00:00.000Z'),
      },
    ], now);

    expect(result.total).toBe(3);
    expect(result.statusCounts).toEqual({ processing: 1, needs_information: 1, closed: 1 });
    expect(result.dueSoonCount).toBe(1);
    expect(result.overdueCount).toBe(1);
    expect(result.averageResolutionHours).toBe(48);
    expect(result.stageCounts.review).toBe(1);
  });
});