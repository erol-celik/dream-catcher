import { addDays, dayOf } from '../utils/date';
import { DreamStore } from '../services/DreamStore';

const STATE_LABELS = { dream: 'rüya kaydedildi', focus: 'odak kaydedildi', empty: 'kayıt yok' };

function weekdayNames(day) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    long: date.toLocaleDateString('tr-TR', { weekday: 'long' }),
    short: date.toLocaleDateString('tr-TR', { weekday: 'short' }),
  };
}

/** The last seven days: filled dot = dream, ring = focus entry, faint = nothing. */
const WeekStrip = ({ records, today }) => {
  const stateByDay = new Map();
  records.forEach((record) => {
    const day = dayOf(record.date);
    if (DreamStore.isDream(record)) stateByDay.set(day, 'dream');
    else if (!stateByDay.has(day)) stateByDay.set(day, 'focus');
  });

  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));

  return (
    <ol className="week-strip" aria-label="Son 7 gün">
      {days.map((day) => {
        const state = stateByDay.get(day) ?? 'empty';
        const names = weekdayNames(day);
        return (
          <li
            key={day}
            className="week-strip__day"
            data-state={state}
            aria-current={day === today ? 'date' : undefined}
            aria-label={`${names.long}: ${STATE_LABELS[state]}`}
          >
            <span className="week-strip__dot" aria-hidden="true" />
            <span aria-hidden="true">{names.short}</span>
          </li>
        );
      })}
    </ol>
  );
};

export default WeekStrip;
