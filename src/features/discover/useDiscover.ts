import { useCallback, useEffect, useRef, useState } from 'react';

import { callables, type DiscoverCard, type Filters } from '@/lib/firebase';
import { locationPermission, shareApproximateLocation, type LocationState } from '@/lib/location';

import { cardStore } from './cardStore';
import { DEFAULT_FILTERS, loadFilters, saveFilters } from './filters';
import { skip as saveSkip } from './safety';

type Status = 'loading' | 'ready' | 'error';

/** Discover state: filters, location, the card deck and what happens on each swipe. */
export function useDiscover() {
  const [filters, setFiltersState] = useState<Filters>(DEFAULT_FILTERS);
  const [cards, setCards] = useState<DiscoverCard[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [location, setLocation] = useState<LocationState | 'shared'>('undetermined');
  const loadId = useRef(0);

  const load = useCallback(async (f: Filters) => {
    const id = ++loadId.current;
    setStatus('loading');
    try {
      const { data } = await callables.discoverFeed()({ filters: f });
      if (id !== loadId.current) return;
      cardStore.set(data.cards);
      setCards(data.cards);
      setStatus('ready');
    } catch {
      if (id === loadId.current) setStatus('error');
    }
  }, []);

  // First load: saved filters, and a fresh rough location if already allowed.
  useEffect(() => {
    let alive = true;
    (async () => {
      const [saved, perm] = await Promise.all([loadFilters(), locationPermission()]);
      if (!alive) return;
      setFiltersState(saved);
      if (perm === 'granted') {
        const ok = await shareApproximateLocation(false);
        if (!alive) return;
        setLocation(ok ? 'shared' : 'granted');
      } else {
        setLocation(perm);
      }
      await load(saved);
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const setFilters = useCallback(
    (f: Filters) => {
      setFiltersState(f);
      saveFilters(f).catch(() => {});
      load(f);
    },
    [load],
  );

  const askLocation = useCallback(async () => {
    const ok = await shareApproximateLocation(true);
    setLocation(ok ? 'shared' : await locationPermission());
    if (ok) load(filters);
  }, [filters, load]);

  // Cards acted on elsewhere (the full profile screen) leave the deck too.
  useEffect(() => cardStore.onRemove((uid) => setCards((c) => c.filter((x) => x.uid !== uid))), []);

  const removeCard = useCallback((uid: string) => {
    cardStore.remove(uid);
  }, []);

  const skip = useCallback(
    (uid: string) => {
      removeCard(uid);
      saveSkip(uid).catch(() => {});
    },
    [removeCard],
  );

  /** Pro: bring back the last skipped person, on top of the deck. */
  const undo = useCallback(async (): Promise<'restored' | 'none' | 'error'> => {
    try {
      const { data } = await callables.undoSkip()({});
      if (!data.card) return 'none';
      const card = data.card;
      cardStore.set([card]);
      setCards((c) => [card, ...c.filter((x) => x.uid !== card.uid)]);
      return 'restored';
    } catch {
      return 'error';
    }
  }, []);

  return {
    undo,
    filters,
    setFilters,
    cards,
    status,
    location,
    askLocation,
    skip,
    removeCard,
    reload: () => load(filters),
  };
}
