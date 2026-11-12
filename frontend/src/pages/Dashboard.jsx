import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import Header from '../components/Header';
import StreakWidget from '../components/StreakWidget';
import WeekStrip from '../components/WeekStrip';
import SyncStatusBadge from '../components/SyncStatusBadge';
import DailyActionCTA from '../components/DailyActionCTA';
import ReportCard from '../components/ReportCard';
import AnalysisWaitingState from '../components/AnalysisWaitingState';
import { useToast } from '../components/ui/Toast';
import { useJournal } from '../hooks/useJournal';
import { useTodayEntry } from '../hooks/useTodayEntry';
import { SyncManager } from '../services/SyncManager';
import { ReportService } from '../services/ReportService';
import { DreamStore } from '../services/DreamStore';
import { localDateString } from '../utils/date';

const Dashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { records } = useJournal();
  const { entry, isDream, isFocus, isLoading } = useTodayEntry();

  const [report, setReport] = useState(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isReportReady, setIsReportReady] = useState(false);

  useEffect(() => {
    let active = true;

    ReportService.getLatest()
      .then((latest) => active && setReport(latest))
      .catch(() => {}); // offline: the card simply does not show

    const unsubscribe = SyncManager.onAnalysisTriggered(async () => {
      setIsGeneratingReport(true);
      setIsReportReady(false);

      const settled = await ReportService.waitUntilSettled();
      if (!active) return;

      if (settled?.status === 'COMPLETED') {
        setReport(settled);
        setIsReportReady(true);
      } else {
        setIsGeneratingReport(false);
        toast.show('Rapor şu an hazırlanamadı', { type: 'error' });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [toast]);

  if (isGeneratingReport) {
    return (
      <div className="page page--full">
        <AnalysisWaitingState
          isReportReady={isReportReady}
          onReveal={() => navigate('/report')}
          onDismiss={() => setIsGeneratingReport(false)}
        />
      </div>
    );
  }

  const today = localDateString();
  const dreamCount = records.filter(DreamStore.isDream).length;

  return (
    <div className="page dashboard">
      <Header />
      <SyncStatusBadge />

      <StreakWidget dates={records.map((record) => record.date)} today={today}>
        <WeekStrip records={records} today={today} />
      </StreakWidget>

      {ReportService.isUnseen(report) && <ReportCard report={report} onOpen={() => navigate('/report')} />}

      {isDream && (
        <button type="button" className="card card--accent" onClick={() => navigate(`/entry/${entry.id}`)}>
          <span className="card__title" style={{ display: 'block' }}>Bugünün Rüyası</span>
          <span className="clamp-2 muted">{entry.text}</span>
        </button>
      )}

      {isFocus && (
        <section className="card">
          <h2 className="card__title">Bugünün Odağı</h2>
          <p className="muted">{entry.text}</p>
          <button type="button" className="inline-link" onClick={() => navigate('/entry')}>
            Rüyanı hatırladın mı? Ekle
          </button>
        </section>
      )}

      {!isLoading && !entry && <DailyActionCTA />}

      <button type="button" className="card link-card" onClick={() => navigate('/log')}>
        <span>Rüya Günlüğü</span>
        <span className="link-card__count">
          {dreamCount > 0 ? `${dreamCount} rüya` : 'Henüz boş'}
          <ChevronRight size={18} style={{ verticalAlign: 'middle', marginLeft: 4 }} aria-hidden="true" />
        </span>
      </button>

      <button
        type="button"
        className="fab"
        aria-label={isDream ? 'Bugünün rüyasını düzenle' : 'Rüya ekle'}
        onClick={() => navigate(isDream ? `/entry/${entry.id}` : '/entry')}
      >
        <Plus size={28} strokeWidth={2.5} aria-hidden="true" />
      </button>
    </div>
  );
};

export default Dashboard;
