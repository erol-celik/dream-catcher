import { ChevronRight, Sparkles } from 'lucide-react';

/** Dashboard teaser for a finished weekly report the user has not opened yet. */
const ReportCard = ({ report, onOpen }) => (
  <button type="button" className="card card--accent report-card" onClick={onOpen}>
    <Sparkles size={28} color="var(--primary-text)" aria-hidden="true" />
    <span className="report-card__text">
      <span className="card__title" style={{ display: 'block' }}>Haftalık bilinçaltı özetin hazır</span>
      <span className="clamp-2">{report.title}</span>
    </span>
    <ChevronRight size={20} color="var(--text-muted)" aria-hidden="true" />
  </button>
);

export default ReportCard;
