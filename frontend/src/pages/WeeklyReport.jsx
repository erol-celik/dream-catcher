import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CloudOff, Moon, Sparkles } from 'lucide-react';
import IconButton from '../components/ui/IconButton';
import EmptyState from '../components/ui/EmptyState';
import { ReportService } from '../services/ReportService';
import { formatDate } from '../utils/date';

const PLACEHOLDERS = {
  PENDING: {
    title: 'Özetin hazırlanıyor',
    description: 'Birkaç dakika içinde burada olacak.',
  },
  PROCESSING: {
    title: 'Özetin hazırlanıyor',
    description: 'Birkaç dakika içinde burada olacak.',
  },
  FAILED: {
    title: 'Bu haftanın özeti hazırlanamadı',
    description: 'Rüyaların güvende. Gelecek hafta yeniden deneyeceğiz.',
  },
  INSUFFICIENT_DATA: {
    title: 'Geçen hafta özet için yeterli rüya yoktu',
    description: 'Haftalık özet için en az 3 rüya gerekiyor.',
  },
};

const WeeklyReport = () => {
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading', report: null });

  useEffect(() => {
    let active = true;
    ReportService.getLatest()
      .then((report) => {
        if (!active) return;
        if (report?.status === 'COMPLETED') ReportService.markSeen(report);
        setState({ status: 'ready', report });
      })
      .catch(() => active && setState({ status: 'error', report: null }));
    return () => {
      active = false;
    };
  }, []);

  const { status, report } = state;

  let body;
  if (status === 'loading') {
    body = <div className="page-center"><div className="spinner" /></div>;
  } else if (status === 'error') {
    body = (
      <EmptyState
        icon={<CloudOff size={44} aria-hidden="true" />}
        title="Özet yüklenemedi"
        description="İnternet bağlantını kontrol edip tekrar dene."
      />
    );
  } else if (!report) {
    body = (
      <EmptyState
        icon={<Moon size={44} aria-hidden="true" />}
        title="Henüz haftalık özetin yok"
        description="Bir hafta içinde en az 3 rüya yazdığında, sonraki hafta özetin hazırlanır."
      />
    );
  } else if (report.status !== 'COMPLETED') {
    body = <EmptyState icon={<Moon size={44} aria-hidden="true" />} {...PLACEHOLDERS[report.status]} />;
  } else {
    body = (
      <>
        <div className="report__hero">
          <Sparkles size={40} color="var(--primary-text)" aria-hidden="true" />
          <h2>{report.title}</h2>
          <p className="muted small">
            {formatDate(report.weekStart)} – {formatDate(report.weekEnd)} · {report.dreamCount} rüya
          </p>
        </div>

        <p className="report__summary">{report.summary}</p>

        {report.recurringThemes?.length > 0 && (
          <section className="card">
            <h3 className="card__title">Tekrar eden temalar</h3>
            <div className="chip-row">
              {report.recurringThemes.map((theme) => (
                <span key={theme} className="chip">#{theme}</span>
              ))}
            </div>
          </section>
        )}
      </>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <IconButton label="Geri" onClick={() => navigate('/')}>
          <ArrowLeft size={24} />
        </IconButton>
        <h1>Haftalık Özet</h1>
      </header>
      {body}
    </div>
  );
};

export default WeeklyReport;
