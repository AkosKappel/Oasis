import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
export function useContentFeedback() {
  const { contentFeedback } = useSpaceRepositories();
  const { data: feedback, error } = useLiveData(
    () => contentFeedback.list(),
    [contentFeedback],
    'Content preferences could not be loaded. Use Retry storage.',
  );
  return { feedback, error };
}
