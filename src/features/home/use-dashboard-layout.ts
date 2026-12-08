import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
export function useDashboardLayout() {
  const { dashboardLayout } = useSpaceRepositories();
  const { data: layout, error } = useLiveData(
    () => dashboardLayout.get(),
    [dashboardLayout],
    'Home layout could not be loaded. Use Retry storage.',
  );
  return { layout, error };
}
