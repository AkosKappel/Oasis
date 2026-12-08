import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
export function useQuotes() {
  const { personalQuotes } = useSpaceRepositories();
  return useLiveData(
    () => personalQuotes.list(),
    [personalQuotes],
    'Quotes could not be loaded. Use Retry storage to try again.',
  );
}
