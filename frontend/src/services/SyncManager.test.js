import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../api/axios', () => ({
  default: { post: vi.fn() },
  publicApi: { post: vi.fn() },
  setRefreshHandler: vi.fn(),
}));

import api from '../api/axios';
import { db } from '../db/db';
import { SyncManager, buildSyncPayload } from './SyncManager';

const dream = (over = {}) => ({
  clientId: 'd-1', text: 'on kelimelik bir rüya', sentiment: 'GREAT', is_synced: 0,
  date: '2026-11-14T00:30:00', updated_at: '2026-11-13T21:30:00.000Z', type: 'DREAM', ...over,
});
const focus = (over = {}) => ({
  clientId: 'f-1', text: 'Spor yapmak', sentiment: 'NEUTRAL', is_synced: 0,
  date: '2026-11-13T09:00:00', type: 'DUMMY_FOCUS', ...over,
});
const ok = (clientId, serverId) => ({ clientId, serverId, success: true, errorMessage: null });
const respond = (data) => api.post.mockResolvedValueOnce({
  data: { syncedDreams: [], syncedActivities: [], deletedClientIds: [], newAnalysisTriggered: false, ...data },
});

beforeEach(() => {
  api.post.mockReset();
  localStorage.setItem('dream_token', 'jwt');
});

describe('buildSyncPayload', () => {
  it('maps dreams to the backend contract using the local day', () => {
    expect(buildSyncPayload([dream()]).dreams).toEqual([
      { clientId: 'd-1', content: 'on kelimelik bir rüya', sentiment: 'GREAT', dreamDate: '2026-11-14' },
    ]);
  });

  it('maps focus entries to GOAL activities with their text', () => {
    expect(buildSyncPayload([focus()]).activities).toEqual([
      { clientId: 'f-1', activityType: 'GOAL', goalText: 'Spor yapmak', activityDate: '2026-11-13' },
    ]);
  });

  it('converts legacy UTC dates to the local day', () => {
    expect(buildSyncPayload([dream({ date: '2026-11-13T22:00:00.000Z' })]).dreams[0].dreamDate).toBe('2026-11-14');
  });

  it('sends deleted dreams only as deletions', () => {
    const payload = buildSyncPayload([dream({ deleted: 1 })]);
    expect(payload.dreams).toEqual([]);
    expect(payload.deletedDreamClientIds).toEqual(['d-1']);
  });
});

describe('SyncManager.syncUnsyncedDreams', () => {
  it('does not call the server when nothing is pending', async () => {
    await SyncManager.syncUnsyncedDreams();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('marks synced records and stores the server id', async () => {
    const id = await db.local_dreams.add(dream());
    respond({ syncedDreams: [ok('d-1', 42)] });

    await SyncManager.syncUnsyncedDreams();

    expect(await db.local_dreams.get(id)).toMatchObject({ is_synced: 1, serverId: 42 });
  });

  it('leaves everything pending and does not throw when the batch is rejected', async () => {
    const id = await db.local_dreams.add(dream());
    api.post.mockRejectedValueOnce({ response: { status: 400 } });

    await expect(SyncManager.syncUnsyncedDreams()).resolves.toBeUndefined();

    expect((await db.local_dreams.get(id)).is_synced).toBe(0);
  });

  it('records the error of a failed item and still marks the others', async () => {
    const good = await db.local_dreams.add(dream());
    const bad = await db.local_dreams.add(dream({ clientId: 'd-2' }));
    respond({ syncedDreams: [ok('d-1', 1), { clientId: 'd-2', serverId: null, success: false, errorMessage: 'boom' }] });

    await SyncManager.syncUnsyncedDreams();

    expect((await db.local_dreams.get(good)).is_synced).toBe(1);
    expect(await db.local_dreams.get(bad)).toMatchObject({ is_synced: 0, sync_error: 'boom' });
  });

  it('keeps a record pending when it was edited during the request and sends the new text next time', async () => {
    const id = await db.local_dreams.add(dream());
    api.post.mockImplementationOnce(async () => {
      await db.local_dreams.update(id, { text: 'düzenlenmiş metin', updated_at: '2026-11-13T21:31:00.000Z' });
      return { data: { syncedDreams: [ok('d-1', 42)], syncedActivities: [], deletedClientIds: [], newAnalysisTriggered: false } };
    });

    await SyncManager.syncUnsyncedDreams();
    expect((await db.local_dreams.get(id)).is_synced).toBe(0);

    respond({ syncedDreams: [ok('d-1', 42)] });
    await SyncManager.syncUnsyncedDreams();

    expect(api.post.mock.calls[1][1].dreams[0].content).toBe('düzenlenmiş metin');
    expect((await db.local_dreams.get(id)).is_synced).toBe(1);
  });

  it('removes tombstones once the server confirms the deletion', async () => {
    const id = await db.local_dreams.add(dream({ deleted: 1, serverId: 42 }));
    respond({ deletedClientIds: ['d-1'] });

    await SyncManager.syncUnsyncedDreams();

    expect(api.post.mock.calls[0][1].deletedDreamClientIds).toEqual(['d-1']);
    expect(await db.local_dreams.get(id)).toBeUndefined();
  });

  it('skips syncing without a session', async () => {
    localStorage.clear();
    const { publicApi } = await import('../api/axios');
    publicApi.post.mockRejectedValueOnce(new Error('Network Error'));
    await db.local_dreams.add(dream());

    await SyncManager.syncUnsyncedDreams();

    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('SyncManager.onAnalysisTriggered', () => {
  it('notifies listeners until they unsubscribe', async () => {
    const listener = vi.fn();
    const unsubscribe = SyncManager.onAnalysisTriggered(listener);

    await db.local_dreams.add(dream());
    respond({ syncedDreams: [ok('d-1', 1)], newAnalysisTriggered: true });
    await SyncManager.syncUnsyncedDreams();
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    await db.local_dreams.add(dream({ clientId: 'd-9' }));
    respond({ syncedDreams: [ok('d-9', 2)], newAnalysisTriggered: true });
    await SyncManager.syncUnsyncedDreams();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
