import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
export function useAlbums() {
  const { personalAlbums } = useSpaceRepositories();
  return useLiveData(
    () => personalAlbums.list(),
    [personalAlbums],
    'Images could not be loaded. Use Retry storage to try again.',
  );
}
