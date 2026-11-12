import { addDays, dayOf } from './date';

/**
 * Counts consecutive days with an entry, ending today or yesterday.
 * @param {string[]} dates stored record dates
 * @param {string} today YYYY-MM-DD
 */
export function computeStreak(dates, today) {
  const days = new Set(dates.map(dayOf));
  const activeToday = days.has(today);

  let cursor = activeToday ? today : addDays(today, -1);
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }

  return { current, activeToday };
}
