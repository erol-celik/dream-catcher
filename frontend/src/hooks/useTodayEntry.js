import { db } from '../db/db';
import { DreamStore } from '../services/DreamStore';
import { dayOf, localDateString } from '../utils/date';
import { useLiveQuery } from './useLiveQuery';

/** Today's entry, live. A dream takes priority over a focus entry. */
export function useTodayEntry() {
  const [entry, isLoading] = useLiveQuery(
    async () => {
      const today = localDateString();
      const entries = await db.local_dreams
        .filter((record) => DreamStore.isVisible(record) && dayOf(record.date) === today)
        .toArray();
      return entries.find(DreamStore.isDream) ?? entries[0] ?? null;
    },
    [],
    null
  );

  return {
    entry,
    isLoading,
    isDream: Boolean(entry) && DreamStore.isDream(entry),
    isFocus: Boolean(entry) && !DreamStore.isDream(entry),
  };
}
