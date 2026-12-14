import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { enablePush, pushPromptSeen } from '@/lib/push';
import { type as typeScale, useTheme } from '@/theme';

/**
 * Our own soft prompt before the system one, shown once, at the moment it
 * makes sense (after your first request or match). Push is a separate opt-in.
 */
export function PushPrompt({ trigger, name }: { trigger: number; name?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!trigger) return;
    let alive = true;
    pushPromptSeen().then((seen) => {
      if (alive && !seen) setOpen(true);
    });
    return () => {
      alive = false;
    };
  }, [trigger]);

  return (
    <Sheet
      visible={open}
      onClose={() => setOpen(false)}
      footer={
        <View style={styles.buttons}>
          <Button
            label="Turn on notifications"
            variant="light"
            onPress={async () => {
              setOpen(false);
              await enablePush();
            }}
          />
          <Button label="Not now" variant="outline" onPress={() => setOpen(false)} />
        </View>
      }>
      <View style={[styles.icon, { backgroundColor: colors.teachBg }]}>
        <Icon name="requests" size={24} color={colors.teach} />
      </View>
      <Text style={[typeScale.title, { color: colors.onSheet }]}>
        {name ? `Know when ${name} says yes` : 'Know when someone says yes'}
      </Text>
      <Text style={[typeScale.bodySmall, { color: colors.onSheetSecondary }]}>
        We’ll only tell you about requests, matches and messages. Message text never shows on your lock screen.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  icon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
