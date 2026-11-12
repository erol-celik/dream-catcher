import { useState } from 'react';
import { Bell, Moon } from 'lucide-react';
import IconButton from './ui/IconButton';
import ReminderSheet from './ReminderSheet';

function greeting(hour) {
  if (hour >= 5 && hour < 12) return 'Günaydın';
  if (hour >= 12 && hour < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

const Header = () => {
  const [reminderOpen, setReminderOpen] = useState(false);

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <Moon size={32} color="var(--primary-text)" aria-hidden="true" />
        <div>
          <p className="app-header__greeting">{greeting(new Date().getHours())}</p>
          <h1>DreamCatcher</h1>
        </div>
      </div>
      <IconButton label="Sabah hatırlatması" onClick={() => setReminderOpen(true)}>
        <Bell size={22} />
      </IconButton>
      <ReminderSheet open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </header>
  );
};

export default Header;
