import { Redirect } from 'expo-router';

/** Phase 2 sends signed-in people with a finished profile straight to Discover. */
export default function Index() {
  return <Redirect href="/welcome" />;
}
