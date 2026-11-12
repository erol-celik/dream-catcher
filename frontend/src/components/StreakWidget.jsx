import { Flame } from 'lucide-react';
import { computeStreak } from '../utils/streak';

/** Streak computed from the local journal, so it updates instantly and works offline. */
const StreakWidget = ({ dates, today, children }) => {
  const { current, activeToday } = computeStreak(dates, today);

  return (
    <section className={`card streak ${activeToday ? '' : 'streak--idle'}`.trim()} aria-label="Seri">
      <div className="streak__main">
        <Flame size={56} className="streak__flame" aria-hidden="true" />
        <div>
          <p className="streak__count">{current}</p>
          <p className="streak__label">{activeToday ? 'gündür buradasın' : 'Bugün henüz kayıt yok'}</p>
        </div>
      </div>
      {children}
    </section>
  );
};

export default StreakWidget;
