import { Sparkles } from 'lucide-react';
import Flashcard from './Flashcard';

/** Full-screen wait while the weekly report is generated; shows dream facts meanwhile. */
const AnalysisWaitingState = ({ isReportReady, onReveal, onDismiss }) => (
  <div className={`waiting ${isReportReady ? '' : 'waiting--busy'}`.trim()}>
    <div className="waiting__orb" aria-hidden="true">
      <Sparkles size={44} />
    </div>

    <Flashcard rotate={!isReportReady} />

    {isReportReady ? (
      <button type="button" className="btn btn--primary btn--lg" onClick={onReveal}>
        Haftalık özetin hazır — Göster
      </button>
    ) : (
      <>
        <p className="muted" role="status">Bilinçaltı örüntülerin inceleniyor…</p>
        <button type="button" className="btn btn--ghost" onClick={onDismiss}>
          Arka planda devam et
        </button>
      </>
    )}
  </div>
);

export default AnalysisWaitingState;
