import { useCallback, useEffect, useState } from 'react';
import { db } from '../db/db';
import { DreamStore } from '../services/DreamStore';
import { useLiveQuery } from './useLiveQuery';

const EMPTY = { dreams: [], hasMore: false, totalCount: 0 };
const lower = (text) => (text || '').toLocaleLowerCase('tr');

const isListedDream = (record) => DreamStore.isVisible(record) && DreamStore.isDream(record);

/**
 * Live, paginated dream journal, newest first.
 * totalCount is the number of dreams regardless of the search and filter.
 */
export function useDreamLog({ query = '', sentiment = null, pageSize = 15 }) {
  const [limit, setLimit] = useState(pageSize);
  const needle = lower(query.trim());

  useEffect(() => {
    setLimit(pageSize);
  }, [needle, sentiment, pageSize]);

  const [result, isLoading] = useLiveQuery(
    async () => {
      const matches = (record) =>
        isListedDream(record) &&
        (!sentiment || record.sentiment === sentiment) &&
        (!needle || lower(record.text).includes(needle));

      const [page, totalCount] = await Promise.all([
        db.local_dreams.orderBy('date').reverse().filter(matches).limit(limit + 1).toArray(),
        db.local_dreams.filter(isListedDream).count(),
      ]);

      return { dreams: page.slice(0, limit), hasMore: page.length > limit, totalCount };
    },
    [needle, sentiment, limit],
    EMPTY
  );

  const loadMore = useCallback(() => setLimit((current) => current + pageSize), [pageSize]);

  return { ...result, isLoading, loadMore };
}
