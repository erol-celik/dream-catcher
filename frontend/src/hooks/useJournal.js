import { db } from '../db/db';
import { DreamStore } from '../services/DreamStore';
import { useLiveQuery } from './useLiveQuery';

const EMPTY = [];

/** All visible local records (dreams and focus entries), live. */
export function useJournal() {
  const [records, isLoading] = useLiveQuery(
    () => db.local_dreams.filter(DreamStore.isVisible).toArray(),
    [],
    EMPTY
  );
  return { records, isLoading };
}
