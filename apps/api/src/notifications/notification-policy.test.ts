import { describe, expect, it } from 'bun:test';
import { createDeadlineDedupeKey, emailRetryDelayMs, getDeadlineCategory } from './notification-policy';

describe('notification policy', () => {
  const now = new Date('2026-12-05T12:00:00.000Z');

  it('clasifica plazos próximos y vencidos, sin anticipar avisos fuera de ventana', () => {
    expect(getDeadlineCategory(new Date('2026-12-05T11:00:00.000Z'), now)).toBe('overdue');
    expect(getDeadlineCategory(new Date('2026-12-06T11:00:00.000Z'), now)).toBe('upcoming');
    expect(getDeadlineCategory(new Date('2026-12-07T12:00:00.000Z'), now)).toBe(null);
  });

  it('genera claves distintas por categoría, vencimiento y destinatario', () => {
    const dueAt = new Date('2026-12-06T11:00:00.000Z');
    expect(createDeadlineDedupeKey('case-1', dueAt, 'upcoming', 'user-1'))
      .not.toBe(createDeadlineDedupeKey('case-1', dueAt, 'overdue', 'user-1'));
    expect(createDeadlineDedupeKey('case-1', dueAt, 'upcoming', 'user-1'))
      .not.toBe(createDeadlineDedupeKey('case-1', dueAt, 'upcoming', 'user-2'));
  });

  it('aplica retroceso exponencial limitado para reintentos de correo', () => {
    expect(emailRetryDelayMs(1)).toBe(60_000);
    expect(emailRetryDelayMs(3)).toBe(240_000);
    expect(emailRetryDelayMs(20)).toBe(60 * 60 * 1000);
  });
});