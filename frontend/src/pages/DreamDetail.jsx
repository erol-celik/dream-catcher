import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Sparkles, Trash2 } from 'lucide-react';
import api from '../api/axios';
import { db } from '../db/db';
import IconButton from '../components/ui/IconButton';
import EmptyState from '../components/ui/EmptyState';
import BottomSheet from '../components/ui/BottomSheet';
import SentimentIcon from '../components/SentimentIcon';
import Flashcard from '../components/Flashcard';
import { useToast } from '../components/ui/Toast';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { getSentiment } from '../constants/sentiments';
import { DreamStore } from '../services/DreamStore';
import { formatLongDate } from '../utils/date';
import { goBack } from '../utils/navigation';

function analysisErrorMessage(error) {
  if (!error.response) return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.';
  if (error.response.status === 404) return 'Bu rüya sunucuda bulunamadı. Senkronizasyon tamamlanınca tekrar dene.';
  if (error.response.status === 503) return 'Yapay zeka servisine şu an ulaşılamıyor. Biraz sonra tekrar dene.';
  return 'Analiz sırasında bir hata oluştu. Lütfen daha sonra tekrar dene.';
}

const DreamDetail = () => {
  const { id } = useParams();
  const dreamId = Number(id);
  const navigate = useNavigate();
  const toast = useToast();

  // Live, so the server id appears as soon as a background sync finishes.
  const [dream, isLoading] = useLiveQuery(() => db.local_dreams.get(dreamId), [dreamId], undefined);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const checkedServerId = useRef(null);

  const serverId = dream?.serverId;
  const analysis = dream?.analysis;

  // The server analyzes synced dreams in the background: reuse that result instead of paying for a new one.
  useEffect(() => {
    if (!serverId || analysis || checkedServerId.current === serverId) return;
    checkedServerId.current = serverId;

    api
      .get(`/dreams/${serverId}`)
      .then(({ data }) => {
        if (data?.tags?.length > 0) {
          return db.local_dreams.update(dreamId, { analysis: { tags: data.tags, sentiment: data.sentiment } });
        }
        return undefined;
      })
      .catch(() => {}); // offline or not found: the button stays available
  }, [serverId, analysis, dreamId]);

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const { data } = await api.post(`/dreams/${serverId}/analyze`);
      await db.local_dreams.update(dreamId, { analysis: { tags: data.tags || [], sentiment: data.sentiment } });
    } catch (error) {
      setAnalysisError(analysisErrorMessage(error));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDelete = async () => {
    await DreamStore.deleteDream(dreamId);
    toast.show('Rüya silindi');
    navigate('/log', { replace: true });
  };

  if (isLoading) {
    return <div className="page page--full"><div className="page-center"><div className="spinner" /></div></div>;
  }

  if (!dream || !DreamStore.isVisible(dream)) {
    return (
      <div className="page page--full">
        <EmptyState title="Rüya bulunamadı" description="Silinmiş ya da bu cihazda kayıtlı değil.">
          <button type="button" className="btn btn--outline" onClick={() => navigate('/log', { replace: true })}>
            Günlüğe dön
          </button>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="page">
      {isAnalyzing && (
        <div className="overlay" role="status">
          <div className="spinner" />
          <p>Rüyan analiz ediliyor…</p>
          <Flashcard intervalMs={3500} />
        </div>
      )}

      <header className="page-header">
        <IconButton label="Geri" onClick={() => goBack(navigate, '/log')}>
          <ArrowLeft size={24} />
        </IconButton>
        <span style={{ flex: 1 }} />
        <SentimentIcon sentiment={dream.sentiment} size={24} />
        <div className="detail__actions">
          <IconButton label="Düzenle" onClick={() => navigate(`/entry/${dreamId}`)}>
            <Pencil size={20} />
          </IconButton>
          <IconButton label="Rüyayı sil" danger onClick={() => setConfirmDelete(true)}>
            <Trash2 size={20} />
          </IconButton>
        </div>
      </header>

      <p className="muted small">{formatLongDate(dream.date)}</p>

      <p className="detail__text">{dream.text}</p>

      {analysisError && <p className="notice notice--error" role="alert">{analysisError}</p>}

      {analysis ? (
        <section className="card analysis" aria-label="Analiz sonucu">
          <h2 className="analysis__title">
            <Sparkles size={20} aria-hidden="true" /> Analiz Sonucu
          </h2>
          <p>Baskın duygu: {getSentiment(analysis.sentiment).label}</p>
          {analysis.tags.length > 0 && (
            <div className="chip-row">
              {analysis.tags.map((tag) => (
                <span key={tag} className="chip">#{tag}</span>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          <button
            type="button"
            className="btn btn--accent btn--block shimmer"
            onClick={handleAnalyze}
            disabled={!serverId || isAnalyzing}
          >
            <Sparkles size={20} aria-hidden="true" />
            Yapay Zeka ile Analiz Et
          </button>
          {!serverId && (
            <p className="muted small" style={{ textAlign: 'center' }}>
              Bu rüya henüz senkronize edilmedi. Bağlantı gelince analiz edebilirsin.
            </p>
          )}
        </>
      )}

      <BottomSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Bu rüyayı silmek istediğine emin misin?"
      >
        <p className="muted small">Bu işlem geri alınamaz.</p>
        <div className="sheet__actions">
          <button type="button" className="btn btn--outline" onClick={() => setConfirmDelete(false)}>Vazgeç</button>
          <button type="button" className="btn btn--danger" onClick={handleDelete}>Sil</button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default DreamDetail;
