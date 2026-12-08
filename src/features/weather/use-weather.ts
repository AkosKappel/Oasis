import { useSpaceRepositories } from '@/features/spaces/space-context';
import { useLiveData } from '@/features/storage/use-live-data';
export function useWeather() {
  const { personalWeather } = useSpaceRepositories();
  const { data: settings, error } = useLiveData(
    () => personalWeather.get(),
    [personalWeather],
    'Weather settings could not be loaded. Use Retry storage.',
  );
  return { settings, error };
}
