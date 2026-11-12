import { CloudOff, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import SentimentIcon from './SentimentIcon';
import { formatDate } from '../utils/date';

const MAX_TAGS = 3;

const SyncStatusIcon = ({ isSynced }) =>
  isSynced ? (
    <CheckCircle2 size={16} color="var(--success)" role="img" aria-label="Senkronize edildi" />
  ) : (
    <CloudOff size={16} color="var(--text-muted)" role="img" aria-label="Senkron bekliyor" />
  );

const DreamCard = ({ dream }) => {
  const navigate = useNavigate();
  const tags = dream.analysis?.tags?.slice(0, MAX_TAGS) ?? [];

  return (
    <button type="button" className="card dream-card" onClick={() => navigate(`/dream/${dream.id}`)}>
      <span className="dream-card__meta">
        <span>{formatDate(dream.date)}</span>
        <span className="dream-card__icons">
          <SentimentIcon sentiment={dream.sentiment} />
          <SyncStatusIcon isSynced={dream.is_synced === 1} />
        </span>
      </span>
      <span className="clamp-2">{dream.text}</span>
      {tags.length > 0 && (
        <span className="chip-row">
          {tags.map((tag) => (
            <span key={tag} className="chip">#{tag}</span>
          ))}
        </span>
      )}
    </button>
  );
};

export default DreamCard;
