import { useEffect, useState, type DependencyList } from 'react';
import { liveQuery } from 'dexie';
import { reportStorageError } from '@/database/storage-health';
import { useStorageHealth } from './use-storage-health';

/** Subscribes to a Dexie live query, and again after Retry storage. `deps` lists what the query reads, as with useMemo. */
export function useLiveData<T>(
  query: () => Promise<T>,
  deps: DependencyList,
  errorMessage: string,
) {
  const { retryVersion } = useStorageHealth();
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next: (value) => {
        setData(value);
        setError(undefined);
      },
      error: (cause) => {
        reportStorageError(cause, true);
        setError(errorMessage);
      },
    });
    return () => subscription.unsubscribe();
    // Callers' deps are checked through additionalHooks in eslint.config.js.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryVersion, errorMessage, ...deps]);
  return { data, error };
}
