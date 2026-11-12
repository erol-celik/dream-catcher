import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { db } from '../db/db';
import IconButton from '../components/ui/IconButton';
import EmptyState from '../components/ui/EmptyState';
import SentimentPicker from '../components/SentimentPicker';
import { useToast } from '../components/ui/Toast';
import { DreamStore } from '../services/DreamStore';
import { NotificationService } from '../services/NotificationService';
import { InputValidator, MIN_WORDS, countWords } from '../utils/InputValidator';
import { goBack } from '../utils/navigation';

const DRAFT_KEY = 'dream_draft';
const REMINDER_HINT_KEY = 'dream_reminder_hint_shown';
const MAX_LENGTH = 5000; // server-side limit on dream content

function savedMessage() {
  const hintDue =
    NotificationService.isSupported() &&
    !NotificationService.getReminder().enabled &&
    !localStorage.getItem(REMINDER_HINT_KEY);
  if (!hintDue) return 'Rüyan kaydedildi ✨';
  localStorage.setItem(REMINDER_HINT_KEY, '1');
  return 'Rüyan kaydedildi ✨ Sabah hatırlatması için zil simgesine dokun';
}

const DreamEntry = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const isEdit = editId !== null;

  const [text, setText] = useState(() => (isEdit ? '' : localStorage.getItem(DRAFT_KEY) || ''));
  const [sentiment, setSentiment] = useState('NEUTRAL');
  const [draftRestored, setDraftRestored] = useState(() => !isEdit && Boolean(localStorage.getItem(DRAFT_KEY)));
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(isEdit ? 'loading' : 'ready'); // loading | ready | missing

  useEffect(() => {
    if (!isEdit) return undefined;
    let active = true;
    db.local_dreams.get(editId).then((dream) => {
      if (!active) return;
      if (!dream || !DreamStore.isVisible(dream)) {
        setStatus('missing');
        return;
      }
      setText(dream.text);
      setSentiment(dream.sentiment || 'NEUTRAL');
      setStatus('ready');
    });
    return () => {
      active = false;
    };
  }, [isEdit, editId]);

  const handleChange = (event) => {
    const value = event.target.value;
    setText(value);
    setError(null);
    if (isEdit) return;
    if (value.trim()) {
      localStorage.setItem(DRAFT_KEY, value);
    } else {
      localStorage.removeItem(DRAFT_KEY);
      setDraftRestored(false);
    }
  };

  const clearDraft = () => {
    localStorage.removeItem(DRAFT_KEY);
    setText('');
    setDraftRestored(false);
    setError(null);
  };

  const handleSave = async () => {
    const validation = InputValidator.validateDreamInput(text);
    if (!validation.isValid) {
      setError(validation.message);
      return;
    }

    try {
      if (isEdit) {
        await DreamStore.updateDream(editId, { text, sentiment });
        toast.show('Değişiklikler kaydedildi', { type: 'success' });
        goBack(navigate, '/');
      } else {
        await DreamStore.createDream({ text, sentiment });
        localStorage.removeItem(DRAFT_KEY);
        toast.show(savedMessage(), { type: 'success' });
        navigate('/');
      }
    } catch (err) {
      console.error('Failed to save to local DB:', err);
      toast.show('Kaydedilemedi, tekrar dene', { type: 'error' });
    }
  };

  if (status === 'missing') {
    return (
      <div className="page page--full">
        <EmptyState title="Rüya bulunamadı">
          <button type="button" className="btn btn--outline" onClick={() => navigate('/', { replace: true })}>
            Ana sayfaya dön
          </button>
        </EmptyState>
      </div>
    );
  }

  const wordCount = countWords(text);
  const enoughWords = wordCount >= MIN_WORDS;

  return (
    <div className="page page--full entry">
      <header className="page-header entry__header">
        <IconButton label="Vazgeç" onClick={() => goBack(navigate, '/')}>
          <X size={26} />
        </IconButton>
        <h1>{isEdit ? 'Rüyayı Düzenle' : 'Yeni Rüya'}</h1>
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleSave}
          disabled={!enoughWords || status !== 'ready'}
        >
          Kaydet
        </button>
      </header>

      <div className="entry__body">
        <textarea
          className="entry__textarea"
          value={text}
          onChange={handleChange}
          maxLength={MAX_LENGTH}
          placeholder="Zihninde kalanları buraya dök..."
          aria-label="Rüyan"
          aria-invalid={Boolean(error)}
          autoFocus={!isEdit}
        />

        {error && <p className="notice notice--error" role="alert">{error}</p>}

        <div className="entry__status">
          <span className={enoughWords ? 'entry__counter--ok' : undefined}>
            {enoughWords ? `${wordCount} kelime` : `${wordCount} / ${MIN_WORDS} kelime`}
          </span>
          {draftRestored && (
            <span className="entry__draft">
              Taslak geri yüklendi
              <button type="button" onClick={clearDraft}>Temizle</button>
            </span>
          )}
        </div>
      </div>

      <footer className="entry__footer">
        <p className="muted small">Rüyanın sende bıraktığı his</p>
        <SentimentPicker value={sentiment} onChange={setSentiment} />
      </footer>
    </div>
  );
};

export default DreamEntry;
