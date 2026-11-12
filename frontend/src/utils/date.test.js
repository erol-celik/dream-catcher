import { describe, it, expect, vi, afterEach } from 'vitest';
import { localDateString, localDateTimeString, formatLongDate, addDays } from './date';

afterEach(() => vi.useRealTimers());

describe('date utils', () => {
  it('returns the local calendar day just after midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-13T21:30:00Z')); // 00:30 on 14 Nov in Istanbul
    expect(localDateString()).toBe('2026-11-14');
    expect(localDateTimeString()).toBe('2026-11-14T00:30:00');
  });

  it('converts a UTC instant to the local day', () => {
    expect(localDateString(new Date('2026-11-13T22:00:00Z'))).toBe('2026-11-14');
  });

  it('pads single digit months and days', () => {
    expect(localDateString(new Date(2026, 0, 5, 9, 3, 7))).toBe('2026-01-05');
    expect(localDateTimeString(new Date(2026, 0, 5, 9, 3, 7))).toBe('2026-01-05T09:03:07');
  });

  it('adds days across month boundaries', () => {
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('formats a long Turkish date', () => {
    expect(formatLongDate('2026-11-14T00:30:00')).toBe('14 Kasım 2026 Cumartesi');
  });
});
