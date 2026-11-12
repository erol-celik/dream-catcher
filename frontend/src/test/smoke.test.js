import { describe, it, expect } from 'vitest';
import { db } from '../db/db';

describe('test environment', () => {
  it('provides a working IndexedDB', async () => {
    await db.local_dreams.add({ clientId: 'c1', text: 'hello', is_synced: 0, date: '2026-11-13T08:00:00' });
    expect(await db.local_dreams.count()).toBe(1);
  });

  it('runs in the Istanbul timezone', () => {
    expect(new Date('2026-11-13T21:30:00Z').getHours()).toBe(0);
  });
});
