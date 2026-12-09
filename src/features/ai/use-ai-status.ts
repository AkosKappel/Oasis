import { useEffect, useState } from 'react';
import { checkAi, type AiFeature, type AiStatus } from './on-device-ai';

/** The feature's status, checked once when the component mounts; undefined while checking. */
export function useAiStatus(feature: AiFeature) {
  const [status, setStatus] = useState<AiStatus>();
  useEffect(() => {
    let active = true;
    void checkAi(feature).then((value) => {
      if (active) setStatus(value);
    });
    return () => {
      active = false;
    };
  }, [feature]);
  return status;
}
