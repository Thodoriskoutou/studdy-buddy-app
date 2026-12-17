import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isDemo } from './demo/mode';
import { onDemoChange } from './demo/store';
import { supabase } from './supabase';

export type LiveSource = { table: string; filter?: string };

let channelCount = 0;

/**
 * Loads data and loads it again whenever one of `sources` changes (Supabase
 * Realtime, which applies the same row level security as a normal read) or
 * the app comes back to the foreground. `load` returning undefined keeps the
 * previous value. Pass `enabled: false` to wait (e.g. until signed in).
 */
export function useLive<T>(
  sources: LiveSource[],
  load: () => Promise<T | undefined>,
  deps: unknown[],
  initial: T,
  enabled = true,
  /** Also reload this often (for data Realtime can't send, e.g. the request count). */
  pollMs = 0,
): { value: T; loading: boolean; error: boolean } {
  const [state, setState] = useState<{ value: T; loading: boolean; error: boolean }>({ value: initial, loading: enabled, error: false });
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let running: Promise<void> | null = null;
    let again = false;

    const refresh = () => {
      if (running) {
        again = true;
        return;
      }
      running = loadRef
        .current()
        .then((v) => {
          if (alive && v !== undefined) setState({ value: v, loading: false, error: false });
          else if (alive) setState((p) => ({ ...p, loading: false }));
        })
        .catch(() => {
          if (alive) setState((p) => ({ ...p, loading: false, error: true }));
        })
        .finally(() => {
          running = null;
          if (again && alive) {
            again = false;
            refresh();
          }
        });
    };

    refresh();
    let channel: RealtimeChannel | null = null;
    let stopDemo: (() => void) | null = null;
    if (isDemo()) {
      // The demo's pretend server says when a table changed.
      const tables = new Set(sources.map((s) => s.table));
      stopDemo = onDemoChange((table) => tables.has(table) && refresh());
    } else {
      channel = supabase.channel(`live-${++channelCount}`);
      for (const s of sources) {
        channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: s.table, filter: s.filter }, refresh);
      }
      channel.subscribe();
    }
    const appState = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    const timer = pollMs > 0 ? setInterval(() => AppState.currentState === 'active' && refresh(), pollMs) : null;
    return () => {
      alive = false;
      appState.remove();
      if (timer) clearInterval(timer);
      if (channel) supabase.removeChannel(channel);
      stopDemo?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return state;
}
