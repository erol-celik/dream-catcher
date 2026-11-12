import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FocusSheet from './FocusSheet';

/** The two choices for a day without an entry: write a dream, or note a focus instead. */
const DailyActionCTA = () => {
  const navigate = useNavigate();
  const [focusOpen, setFocusOpen] = useState(false);

  return (
    <div className="dashboard__actions">
      <button type="button" className="btn btn--primary btn--lg btn--block" onClick={() => navigate('/entry')}>
        Bugün Rüya Gördün Mü?
      </button>
      <button type="button" className="btn btn--outline btn--block" onClick={() => setFocusOpen(true)}>
        Rüya görmedim / Hatırlamıyorum
      </button>
      <FocusSheet open={focusOpen} onClose={() => setFocusOpen(false)} />
    </div>
  );
};

export default DailyActionCTA;
