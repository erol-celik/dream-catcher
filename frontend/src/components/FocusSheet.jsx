import { useState } from 'react';
import BottomSheet from './ui/BottomSheet';
import { useToast } from './ui/Toast';
import { DreamStore } from '../services/DreamStore';

const MAX_LENGTH = 500; // goal_text column limit on the server

/** "I didn't dream" flow: the user notes a focus for the day so the streak continues. */
const FocusSheet = ({ open, onClose }) => {
  const [text, setText] = useState('');
  const toast = useToast();

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    try {
      await DreamStore.addFocus(text);
      setText('');
      toast.show('Bugünün odağı kaydedildi', { type: 'success' });
      onClose();
    } catch {
      toast.show('Kaydedilemedi, tekrar dene', { type: 'error' });
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Sorun değil! Bugünkü odağın ne?">
      <form onSubmit={handleSubmit} style={{ display: 'contents' }}>
        <p className="muted small">Bir cümle yeter. Serin bozulmasın.</p>
        <input
          type="text"
          data-autofocus
          value={text}
          maxLength={MAX_LENGTH}
          onChange={(event) => setText(event.target.value)}
          placeholder="Örn. Bugün erken yatacağım"
          aria-label="Bugünkü odağın"
        />
        <div className="sheet__actions">
          <button type="button" className="btn btn--outline" onClick={onClose}>Vazgeç</button>
          <button type="submit" className="btn btn--primary" disabled={!text.trim()}>Kaydet</button>
        </div>
      </form>
    </BottomSheet>
  );
};

export default FocusSheet;
