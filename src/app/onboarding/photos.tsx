import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Highlight } from '@/components/AppText';
import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { OnboardingStep } from '@/components/OnboardingStep';
import { MAX_PHOTOS, MIN_PHOTOS } from '@/features/onboarding/data';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { fonts, type as typeScale, useTheme } from '@/theme';

export default function PhotosStep() {
  const { colors } = useTheme();
  const { draft, update } = useOnboarding();
  const [photos, setPhotos] = useState<string[]>(draft.photos);

  async function addPhoto() {
    if (photos.length >= MAX_PHOTOS) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.85,
      // EXIF (including GPS) is dropped here and stripped again on the server.
      exif: false,
      // Hands back a JPEG instead of HEIC where the phone stores HEIC.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!res.canceled && res.assets[0]) setPhotos((p) => [...p, res.assets[0].uri].slice(0, MAX_PHOTOS));
  }

  function removePhoto(uri: string) {
    setPhotos((p) => p.filter((x) => x !== uri));
  }

  const slots = Array.from({ length: MAX_PHOTOS }, (_, i) => photos[i] ?? null);

  return (
    <OnboardingStep
      step={4}
      title={
        <>
          Add your <Highlight>photos</Highlight>
        </>
      }
      subtitle="Add at least 2. A clear face helps your study partner find you at the library."
      canContinue={photos.length >= MIN_PHOTOS}
      continueLabel={photos.length >= MIN_PHOTOS ? 'Continue' : `Add ${MIN_PHOTOS - photos.length} more`}
      onContinue={() => {
        update({ photos });
        router.push('/onboarding/subjects');
      }}>
      <View style={styles.grid}>
        {slots.map((uri, i) => {
          const label = i === 0 ? 'Main photo' : `Photo ${i + 1}`;
          if (uri) {
            return (
              <Animated.View key={uri} entering={ZoomIn.springify().damping(14)} style={styles.slot}>
                <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={label} />
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${label.toLowerCase()}`}
                  onPress={() => removePhoto(uri)}
                  hitSlop={8}
                  style={[styles.remove, { backgroundColor: colors.sheet }]}>
                  <Icon name="close" size={14} color={colors.onSheet} />
                </PressableScale>
              </Animated.View>
            );
          }
          const isNext = i === photos.length;
          return (
            <PressableScale
              key={`empty-${i}`}
              accessibilityRole="button"
              accessibilityLabel={`Add ${label.toLowerCase()}`}
              disabled={!isNext}
              onPress={addPhoto}
              style={[
                styles.slot,
                styles.empty,
                i === 0
                  ? { backgroundColor: colors.learnBg }
                  : { backgroundColor: colors.surface, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderSubtle },
              ]}>
              <Icon name={i === 0 ? 'camera' : 'plus'} size={22} color={i === 0 ? colors.learn : colors.textSecondary} />
              <Text style={[styles.slotLabel, { color: i === 0 ? colors.learn : colors.textSecondary }]}>{label}</Text>
            </PressableScale>
          );
        })}
      </View>
      <View style={styles.privacy}>
        <Icon name="shield" size={16} color={colors.textSecondary} />
        <Text style={[typeScale.caption, styles.flex, { color: colors.textSecondary }]}>
          We check every photo and remove location data before anyone sees it.
        </Text>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '31%', flexGrow: 1, height: 148, borderRadius: 18, overflow: 'hidden' },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  slotLabel: { fontFamily: fonts.overline, fontSize: 12 },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacy: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
