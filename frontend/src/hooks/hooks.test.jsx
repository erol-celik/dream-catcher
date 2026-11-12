import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { db } from '../db/db';
import { useDreamLog } from './useDreamLog';
import { useTodayEntry } from './useTodayEntry';
import { useOnlineStatus } from './useOnlineStatus';

const record = (over = {}) => ({
  clientId: crypto.randomUUID(), text: 'bir rüya', sentiment: 'NEUTRAL', is_synced: 1,
  date: '2026-11-10T08:00:00', type: 'DREAM', ...over,
});

afterEach(() => vi.useRealTimers());

describe('useDreamLog', () => {
  it('lists dreams newest first without focus entries or deleted dreams', async () => {
    await db.local_dreams.bulkAdd([
      record({ text: 'eski', date: '2026-11-01T08:00:00' }),
      record({ text: 'yeni', date: '2026-11-12T08:00:00' }),
      record({ text: 'odak', type: 'DUMMY_FOCUS', date: '2026-11-11T08:00:00' }),
      record({ text: 'silinmiş', deleted: 1, date: '2026-11-13T08:00:00' }),
    ]);

    const { result } = renderHook(() => useDreamLog({ query: '', sentiment: null }));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.dreams.map((d) => d.text)).toEqual(['yeni', 'eski']);
    expect(result.current.totalCount).toBe(2);
  });

  it('shows a newly saved dream without reloading', async () => {
    const { result } = renderHook(() => useDreamLog({ query: '', sentiment: null }));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(() => db.local_dreams.add(record({ text: 'taze' })));

    await waitFor(() => expect(result.current.dreams.map((d) => d.text)).toEqual(['taze']));
  });

  it('searches without regard to case, including Turkish letters', async () => {
    await db.local_dreams.bulkAdd([
      record({ text: 'Karanlıkta bir IŞIK gördüm' }),
      record({ text: 'Denizde yüzdüm' }),
    ]);

    const { result } = renderHook(() => useDreamLog({ query: 'ışık', sentiment: null }));

    await waitFor(() => expect(result.current.dreams).toHaveLength(1));
    expect(result.current.dreams[0].text).toBe('Karanlıkta bir IŞIK gördüm');
    expect(result.current.totalCount).toBe(2);
  });

  it('filters by sentiment', async () => {
    await db.local_dreams.bulkAdd([record({ sentiment: 'NIGHTMARE', text: 'kabus' }), record({ sentiment: 'GREAT' })]);

    const { result } = renderHook(() => useDreamLog({ query: '', sentiment: 'NIGHTMARE' }));

    await waitFor(() => expect(result.current.dreams.map((d) => d.text)).toEqual(['kabus']));
  });

  it('loads one more page on demand', async () => {
    await db.local_dreams.bulkAdd(
      Array.from({ length: 40 }, (_, i) => record({ date: `2026-10-${String(i % 28 + 1).padStart(2, '0')}T08:00:${String(i).padStart(2, '0')}` }))
    );

    const { result } = renderHook(() => useDreamLog({ query: '', sentiment: null, pageSize: 15 }));
    await waitFor(() => expect(result.current.dreams).toHaveLength(15));
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.dreams).toHaveLength(30));

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.dreams).toHaveLength(40));
    expect(result.current.hasMore).toBe(false);
  });

  it('keeps only the result of the latest query', async () => {
    await db.local_dreams.bulkAdd([record({ text: 'deniz kenarı' }), record({ text: 'orman yolu' })]);

    const { result, rerender } = renderHook(({ query }) => useDreamLog({ query, sentiment: null }), {
      initialProps: { query: 'orman' },
    });
    rerender({ query: 'o' });
    rerender({ query: 'deniz' });

    await waitFor(() => expect(result.current.dreams.map((d) => d.text)).toEqual(['deniz kenarı']));
  });
});

describe('useTodayEntry', () => {
  it('prefers the dream over the focus entry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-14T09:00:00+03:00'));
    await db.local_dreams.bulkAdd([
      record({ type: 'DUMMY_FOCUS', text: 'odak', date: '2026-11-14T07:00:00' }),
      record({ text: 'bugünkü rüya', date: '2026-11-14T08:00:00' }),
      record({ text: 'dünkü rüya', date: '2026-11-13T08:00:00' }),
    ]);

    const { result } = renderHook(() => useTodayEntry());

    await waitFor(() => expect(result.current.entry?.text).toBe('bugünkü rüya'));
    expect(result.current).toMatchObject({ isDream: true, isFocus: false });
  });

  it('finds the entry written just after midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-13T21:30:00Z')); // 00:30 on 14 Nov in Istanbul
    await db.local_dreams.add(record({ type: 'DUMMY_FOCUS', text: 'gece odağı', date: '2026-11-14T00:10:00' }));

    const { result } = renderHook(() => useTodayEntry());

    await waitFor(() => expect(result.current.entry?.text).toBe('gece odağı'));
    expect(result.current).toMatchObject({ isDream: false, isFocus: true });
  });

  it('reports no entry for an empty day', async () => {
    const { result } = renderHook(() => useTodayEntry());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({ entry: null, isDream: false, isFocus: false });
  });
});

describe('useOnlineStatus', () => {
  it('follows the browser online and offline events', () => {
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);

    act(() => window.dispatchEvent(new Event('offline')));
    expect(result.current).toBe(false);

    act(() => window.dispatchEvent(new Event('online')));
    expect(result.current).toBe(true);
  });
});
