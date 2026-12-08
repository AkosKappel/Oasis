import { useSpace } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
import { getPersonalLibrary } from '@/database/library';

export function useLibrary() {
  const { spaceId } = useSpace();
  const { data: library, error } = useLiveData(
    () => getPersonalLibrary(spaceId),
    [spaceId],
    'Your library could not be loaded. Use Retry storage to try again.',
  );
  return { library, error };
}
