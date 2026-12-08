import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
import type { HomeWidget } from '@/database/home-widgets';
const NO_WIDGETS: HomeWidget[] = [];
export function useHomeWidgets() {
  const { personalHomeWidgets } = useSpaceRepositories();
  const { data: widgets = NO_WIDGETS, error } = useLiveData(
    () => personalHomeWidgets.list(),
    [personalHomeWidgets],
    'Widgets could not be loaded. Use Retry storage.',
  );
  return { widgets, error };
}
