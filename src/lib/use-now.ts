import { useEffect, useState } from 'react';

/** The current time, refreshed every second while `enabled`. Only components that show seconds should call it. */
export function useNow(enabled = true) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return now;
}
