export type DeadlineCategory = 'upcoming' | 'overdue';

export function getDeadlineCategory(dueAt: Date, now: Date): DeadlineCategory | null {
  if (dueAt.getTime() <= now.getTime()) return 'overdue';
  if (dueAt.getTime() <= now.getTime() + 24 * 60 * 60 * 1000) return 'upcoming';
  return null;
}

export function createDeadlineDedupeKey(
  caseId: string,
  dueAt: Date,
  category: DeadlineCategory,
  recipientId: string,
): string {
  return `deadline:${caseId}:${dueAt.toISOString()}:${category}:${recipientId}`;
}

export function emailRetryDelayMs(attempt: number): number {
  return Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.max(0, attempt - 1));
}