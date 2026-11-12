import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

/**
 * Subscribes to a Dexie query and re-renders whenever its result changes.
 * @returns {[value: any, isLoading: boolean]}
 */
export function useLiveQuery(querier, deps, initialValue) {
  const [state, setState] = useState({ value: initialValue, isLoading: true });

  useEffect(() => {
    const subscription = liveQuery(querier).subscribe({
      next: (value) => setState({ value, isLoading: false }),
      error: (error) => console.error('[useLiveQuery]', error),
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return [state.value, state.isLoading];
}
