import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
export function useFocusSession() {
  const { personalFocusSession } = useSpaceRepositories();
  const { data: session, error } = useLiveData(
    () => personalFocusSession.get(),
    [personalFocusSession],
    'Focus mode could not be loaded. Use Retry storage.',
  );
  return { session, error };
}
