import { useEffect, useState } from 'react';

import { callables, type SignedPhoto } from '@/lib/firebase';

/**
 * Short-lived links for your own photos. Refetches whenever the list changes
 * and a minute before the links expire.
 */
export function usePhotoUrls(ids: string[] | undefined): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = (ids ?? []).join(',');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    callables
      .photoUrls()({})
      .then(({ data }) => {
        if (!alive) return;
        setUrls(Object.fromEntries(data.photos.map((p: SignedPhoto) => [p.id, p.url])));
        timer = setTimeout(() => setTick((t) => t + 1), Math.max(30_000, data.expiresAt - Date.now() - 60_000));
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [key, tick]);

  return key ? urls : {};
}
