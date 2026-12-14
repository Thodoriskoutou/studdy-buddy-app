import * as Location from 'expo-location';

import { callables } from './firebase';

export type LocationState = 'granted' | 'denied' | 'undetermined';

export async function locationPermission(): Promise<LocationState> {
  const { status } = await Location.getForegroundPermissionsAsync();
  return status as LocationState;
}

/**
 * Asks for location while the app is open (never in the background), takes a
 * low-accuracy reading and sends it to the server, which keeps only a ~1 km
 * cell. Returns false when the person said no; Discover still works without it.
 */
export async function shareApproximateLocation(ask: boolean): Promise<boolean> {
  let { status } = await Location.getForegroundPermissionsAsync();
  if (status !== 'granted' && ask) ({ status } = await Location.requestForegroundPermissionsAsync());
  if (status !== 'granted') return false;
  try {
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    // Round before it leaves the phone; the server rounds again to its grid.
    const round = (n: number) => Math.round(n * 100) / 100;
    await callables.updateLocation()({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) });
    return true;
  } catch {
    return false;
  }
}
