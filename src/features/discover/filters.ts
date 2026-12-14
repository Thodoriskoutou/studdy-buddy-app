import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Filters } from '@/lib/firebase';

export const DEFAULT_FILTERS: Filters = { maxKm: 25, includeOnline: true, schoolTypes: [], learn: null, course: null, levels: [] };
const KEY = 'studybuddy.discover.filters';

export async function loadFilters(): Promise<Filters> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT_FILTERS, ...(JSON.parse(raw) as Partial<Filters>), learn: null } : DEFAULT_FILTERS;
  } catch {
    return DEFAULT_FILTERS;
  }
}

/** The learn chip is per visit; everything else is remembered. */
export async function saveFilters(f: Filters) {
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...f, learn: null }));
}

/** Number of filters that differ from the defaults, for the badge on the Filters button. */
export function activeFilterCount(f: Filters): number {
  let n = 0;
  if (f.maxKm !== DEFAULT_FILTERS.maxKm) n++;
  if (f.includeOnline !== DEFAULT_FILTERS.includeOnline) n++;
  if (f.schoolTypes.length > 0) n++;
  if (f.course) n++;
  if (f.levels && f.levels.length > 0) n++;
  return n;
}
