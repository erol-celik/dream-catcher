import { describe, it, expect, vi, afterEach } from 'vitest';
import { db } from '../db/db';
import { DreamStore } from './DreamStore';

afterEach(() => vi.useRealTimers());

describe('DreamStore', () => {
  it('creates a pending dream dated in local time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-13T21:30:00Z'));

    const id = await DreamStore.createDream({ text: 'rüya', sentiment: 'GREAT' });

    expect(await db.local_dreams.get(id)).toMatchObject({
      text: 'rüya', sentiment: 'GREAT', is_synced: 0, type: 'DREAM', date: '2026-11-14T00:30:00',
      clientId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('creates a focus entry', async () => {
    const id = await DreamStore.addFocus('  Spor yapmak ');
    expect(await db.local_dreams.get(id)).toMatchObject({ text: 'Spor yapmak', type: 'DUMMY_FOCUS', is_synced: 0 });
  });

  it('marks an edited dream as pending and drops its stale analysis', async () => {
    const id = await db.local_dreams.add({
      clientId: 'c', text: 'eski', sentiment: 'NEUTRAL', is_synced: 1, serverId: 5, type: 'DREAM',
      date: '2026-11-14T08:00:00', analysis: { tags: ['deniz'], sentiment: 'POSITIVE' },
    });

    await DreamStore.updateDream(id, { text: 'yeni', sentiment: 'GREAT' });

    const record = await db.local_dreams.get(id);
    expect(record).toMatchObject({ text: 'yeni', sentiment: 'GREAT', is_synced: 0, serverId: 5 });
    expect(record.analysis).toBeUndefined();
  });

  it('keeps the analysis when only the sentiment changes', async () => {
    const id = await db.local_dreams.add({
      clientId: 'c', text: 'aynı', sentiment: 'NEUTRAL', is_synced: 1, type: 'DREAM',
      date: '2026-11-14T08:00:00', analysis: { tags: ['deniz'], sentiment: 'POSITIVE' },
    });
    await DreamStore.updateDream(id, { text: 'aynı', sentiment: 'GREAT' });
    expect((await db.local_dreams.get(id)).analysis).toEqual({ tags: ['deniz'], sentiment: 'POSITIVE' });
  });

  it('turns a synced dream into a tombstone on delete', async () => {
    const id = await db.local_dreams.add({ clientId: 'c', text: 't', is_synced: 1, serverId: 5, type: 'DREAM', date: '2026-11-14T08:00:00' });
    await DreamStore.deleteDream(id);
    expect(await db.local_dreams.get(id)).toMatchObject({ deleted: 1, is_synced: 0 });
  });

  it('removes a never-synced dream immediately', async () => {
    const id = await db.local_dreams.add({ clientId: 'c', text: 't', is_synced: 0, type: 'DREAM', date: '2026-11-14T08:00:00' });
    await DreamStore.deleteDream(id);
    expect(await db.local_dreams.get(id)).toBeUndefined();
  });
});
