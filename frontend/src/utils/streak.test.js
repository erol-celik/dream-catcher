import { describe, it, expect } from 'vitest';
import { computeStreak } from './streak';

const TODAY = '2026-11-14';

describe('computeStreak', () => {
  it('is zero without entries', () => {
    expect(computeStreak([], TODAY)).toEqual({ current: 0, activeToday: false });
  });

  it('counts today', () => {
    expect(computeStreak(['2026-11-14T08:00:00'], TODAY)).toEqual({ current: 1, activeToday: true });
  });

  it('keeps a streak alive when the last entry was yesterday', () => {
    expect(computeStreak(['2026-11-13', '2026-11-12'], TODAY)).toEqual({ current: 2, activeToday: false });
  });

  it('stops at the first gap', () => {
    expect(computeStreak(['2026-11-14', '2026-11-13', '2026-11-11'], TODAY).current).toBe(2);
  });

  it('is zero when the last entry is two days old', () => {
    expect(computeStreak(['2026-11-12'], TODAY)).toEqual({ current: 0, activeToday: false });
  });

  it('counts a day with several entries once', () => {
    expect(computeStreak(['2026-11-14T08:00:00', '2026-11-14T21:00:00', '2026-11-13T07:00:00'], TODAY).current).toBe(2);
  });

  it('crosses month boundaries', () => {
    expect(computeStreak(['2026-11-01', '2026-10-31', '2026-10-30'], '2026-11-01').current).toBe(3);
  });
});
