import { SwapTicket } from '@/components/SwapTicket';
import { ComingSoon, TabScreen } from '@/components/Placeholder';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';

export default function Discover() {
  const { draft } = useOnboarding();
  const learn = draft.weak[0] ?? 'Mathematics';
  const teach = draft.strong[0] ?? 'Accounting';
  return (
    <TabScreen title="Discover">
      <SwapTicket learn={learn} teach={teach} partner="your match" />
      <ComingSoon text="People whose subjects swap with yours will show up here, ranked by how well you can help each other." />
    </TabScreen>
  );
}
