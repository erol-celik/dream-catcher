const pad = (n) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. */
export function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local wall-clock timestamp as YYYY-MM-DDTHH:mm:ss (no timezone suffix). */
export function localDateTimeString(date = new Date()) {
  return `${localDateString(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Local calendar day of a stored record date. Records store local timestamps
 * without a suffix; legacy ones may be UTC instants ending in "Z".
 */
export function dayOf(stored) {
  if (!stored) return '';
  if (stored.endsWith('Z')) return localDateString(new Date(stored));
  return stored.slice(0, 10);
}

/** Shifts a YYYY-MM-DD day by a number of days. */
export function addDays(day, amount) {
  const [y, m, d] = day.split('-').map(Number);
  return localDateString(new Date(y, m - 1, d + amount));
}

function toDate(stored) {
  if (stored.endsWith('Z')) return new Date(stored);
  const [y, m, d] = stored.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** e.g. "14 Kasım 2026 Cumartesi" */
export function formatLongDate(stored) {
  return toDate(stored).toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric', weekday: 'long',
  });
}

/** e.g. "14 Kasım 2026" */
export function formatDate(stored) {
  return toDate(stored).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** e.g. "Kasım 2026" */
export function formatMonth(stored) {
  return toDate(stored).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
}
