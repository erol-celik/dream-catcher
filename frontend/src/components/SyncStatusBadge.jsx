import { CloudOff, RefreshCw } from 'lucide-react';
import { db } from '../db/db';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

/** Tells the user when they are offline or when records still wait for the server. */
const SyncStatusBadge = () => {
  const online = useOnlineStatus();
  const [pending] = useLiveQuery(() => db.local_dreams.where('is_synced').equals(0).count(), [], 0);

  if (!online) {
    return (
      <p className="sync-badge sync-badge--offline" role="status">
        <CloudOff size={16} aria-hidden="true" />
        Çevrimdışı — kayıtların cihazında güvende
      </p>
    );
  }

  if (pending > 0) {
    return (
      <p className="sync-badge" role="status">
        <RefreshCw size={16} aria-hidden="true" />
        {pending} kayıt senkron bekliyor
      </p>
    );
  }

  return null;
};

export default SyncStatusBadge;
