import { useState } from 'react';
import BottomSheet from './ui/BottomSheet';
import { useToast } from './ui/Toast';
import { NotificationService } from '../services/NotificationService';

const pad = (n) => String(n).padStart(2, '0');

/** Lets the user turn the daily morning reminder on or off and pick its time. */
const ReminderSheet = ({ open, onClose }) => {
  const toast = useToast();
  const supported = NotificationService.isSupported();
  const [reminder, setReminder] = useState(() => NotificationService.getReminder());

  const apply = async (next) => {
    setReminder(next);
    if (!next.enabled) {
      await NotificationService.disableMorningReminder();
      return;
    }
    const scheduled = await NotificationService.enableMorningReminder(next);
    if (!scheduled) {
      setReminder({ ...next, enabled: false });
      toast.show('Bildirim izni verilmedi', { type: 'error' });
    }
  };

  const handleTime = (event) => {
    const [hour, minute] = event.target.value.split(':').map(Number);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return;
    apply({ ...reminder, hour, minute });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Sabah hatırlatması">
      <p className="muted small">
        Rüyalar uyandıktan dakikalar sonra silinir. Her sabah küçük bir hatırlatma, yazmayı alışkanlığa çevirir.
      </p>

      {supported ? (
        <>
          <div className="switch-row">
            <span id="reminder-switch-label">Her sabah hatırlat</span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={reminder.enabled}
              aria-labelledby="reminder-switch-label"
              onClick={() => apply({ ...reminder, enabled: !reminder.enabled })}
            />
          </div>
          <div className="switch-row">
            <label htmlFor="reminder-time">Saat</label>
            <input
              id="reminder-time"
              type="time"
              className="time-input"
              value={`${pad(reminder.hour)}:${pad(reminder.minute)}`}
              onChange={handleTime}
            />
          </div>
        </>
      ) : (
        <p className="notice" style={{ backgroundColor: 'var(--background)' }}>
          Hatırlatmalar mobil uygulamada kullanılabilir.
        </p>
      )}

      <button type="button" className="btn btn--primary btn--block" onClick={onClose}>Tamam</button>
    </BottomSheet>
  );
};

export default ReminderSheet;
