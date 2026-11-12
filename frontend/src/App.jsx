import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Moon } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import DreamEntry from './pages/DreamEntry';
import DreamLog from './pages/DreamLog';
import DreamDetail from './pages/DreamDetail';
import WeeklyReport from './pages/WeeklyReport';
import { ToastProvider } from './components/ui/Toast';
import { AuthSession } from './services/AuthSession';
import { SyncManager } from './services/SyncManager';

function App() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let active = true;

    // The app is usable without a session: entries are stored locally and synced once one exists.
    AuthSession.ensure().finally(() => {
      if (!active) return;
      setIsReady(true);
      SyncManager.initBackgroundSync();
    });

    const retrySession = () => AuthSession.ensure();
    window.addEventListener('online', retrySession);

    return () => {
      active = false;
      window.removeEventListener('online', retrySession);
      SyncManager.destroy();
    };
  }, []);

  if (!isReady) {
    return (
      <div className="boot" role="status">
        <Moon size={56} className="boot__logo" aria-hidden="true" />
        <p>DreamCatcher açılıyor…</p>
      </div>
    );
  }

  return (
    <ToastProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/entry" element={<DreamEntry />} />
          <Route path="/entry/:id" element={<DreamEntry key="edit" />} />
          <Route path="/log" element={<DreamLog />} />
          <Route path="/dream/:id" element={<DreamDetail />} />
          <Route path="/report" element={<WeeklyReport />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </ToastProvider>
  );
}

export default App;
