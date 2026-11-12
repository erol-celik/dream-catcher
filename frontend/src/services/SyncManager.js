import { db } from '../db/db';
import { liveQuery } from 'dexie';
import api from '../api/axios';
import { AuthSession } from './AuthSession';
import { dayOf } from '../utils/date';

const log = (...args) => {
  if (import.meta.env.DEV && import.meta.env.MODE !== 'test') console.log('[SyncManager]', ...args);
};

/** Maps local records to the POST /sync contract. */
export function buildSyncPayload(records) {
  const dreams = [];
  const activities = [];
  const deletedDreamClientIds = [];

  records.forEach((record) => {
    if (record.deleted === 1) {
      deletedDreamClientIds.push(record.clientId);
    } else if (record.type === 'DUMMY_FOCUS') {
      activities.push({
        clientId: record.clientId,
        activityType: 'GOAL',
        goalText: record.text,
        activityDate: dayOf(record.date),
      });
    } else {
      dreams.push({
        clientId: record.clientId,
        content: record.text,
        sentiment: record.sentiment,
        dreamDate: dayOf(record.date),
      });
    }
  });

  return { dreams, activities, deletedDreamClientIds };
}

const fingerprint = (record) =>
  [record.text, record.sentiment, record.updated_at, record.deleted].join('\u0000');

class SyncManagerService {
  constructor() {
    this._syncing = false;
    this._debounceTimer = null;
    this._subscription = null;
    this._bootTimer = null;
    this._analysisListeners = new Set();
    this._onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) this._debouncedSync();
    };
    this._onOnline = () => this.syncUnsyncedDreams();
  }

  /** @returns {() => void} unsubscribe */
  onAnalysisTriggered(callback) {
    this._analysisListeners.add(callback);
    return () => this._analysisListeners.delete(callback);
  }

  async syncUnsyncedDreams() {
    if (this._syncing) return;
    this._syncing = true;

    try {
      const pending = await db.local_dreams.where('is_synced').equals(0).toArray();
      if (pending.length === 0) return;

      if (!(await AuthSession.ensure())) {
        log('No session yet, sync postponed.');
        return;
      }

      // Remember what was sent so edits made during the request are not marked as synced.
      const sent = new Map(pending.map((record) => [record.clientId, fingerprint(record)]));

      const { data } = await api.post('/sync', buildSyncPayload(pending));

      const dreamResults = data.syncedDreams || [];
      const results = [...dreamResults, ...(data.syncedActivities || [])];
      const dreamClientIds = new Set(dreamResults.map((r) => r.clientId));
      const deleted = new Set(data.deletedClientIds || []);

      await db.transaction('rw', db.local_dreams, async () => {
        for (const result of results) {
          const current = await db.local_dreams.where('clientId').equals(result.clientId).first();
          if (!current) continue;

          if (!result.success) {
            const message = result.errorMessage || 'Sync failed';
            // Only write when it changes, otherwise the live query would retrigger a sync forever.
            if (current.sync_error !== message) {
              await db.local_dreams.update(current.id, { sync_error: message });
            }
            continue;
          }

          if (fingerprint(current) !== sent.get(result.clientId)) {
            log(`Record ${result.clientId} changed during sync, keeping it pending.`);
            continue;
          }

          const changes = { is_synced: 1, sync_error: null };
          if (dreamClientIds.has(result.clientId)) changes.serverId = result.serverId;
          await db.local_dreams.update(current.id, changes);
        }

        for (const clientId of deleted) {
          await db.local_dreams
            .where('clientId')
            .equals(clientId)
            .and((record) => record.deleted === 1)
            .delete();
        }
      });

      log(`Synced ${results.filter((r) => r.success).length} record(s).`);

      if (data.newAnalysisTriggered) {
        this._analysisListeners.forEach((callback) => callback());
      }
    } catch (error) {
      if (import.meta.env.MODE !== 'test') console.error('[SyncManager] Sync error:', error);
    } finally {
      this._syncing = false;
    }
  }

  /** Debounced trigger: several quick writes cause one sync. */
  _debouncedSync() {
    if (this._debounceTimer) clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(() => {
      if (navigator.onLine) this.syncUnsyncedDreams();
    }, 1500);
  }

  initBackgroundSync() {
    if (this._subscription) return;

    this._subscription = liveQuery(() => db.local_dreams.where('is_synced').equals(0).count()).subscribe({
      next: (count) => {
        if (count > 0) this._debouncedSync();
      },
      error: (err) => console.error('[SyncManager] liveQuery error:', err),
    });

    document.addEventListener('visibilitychange', this._onVisibility);
    window.addEventListener('online', this._onOnline);

    if (navigator.onLine) {
      this._bootTimer = setTimeout(() => this.syncUnsyncedDreams(), 2000);
    }
  }

  destroy() {
    if (this._subscription) {
      this._subscription.unsubscribe();
      this._subscription = null;
    }
    clearTimeout(this._debounceTimer);
    clearTimeout(this._bootTimer);
    document.removeEventListener('visibilitychange', this._onVisibility);
    window.removeEventListener('online', this._onOnline);
  }
}

export const SyncManager = new SyncManagerService();
