import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { MAX_PHOTOS } from '@/features/onboarding/data';
import { callables } from '@/lib/firebase';
import { REJECTION_TEXT, uploadPhoto } from '@/lib/photos';
import { fonts, palette, type as typeScale, useTheme } from '@/theme';

import { usePhotoUrls } from './usePhotoUrls';

/**
 * Your photos: tap one to make it the main photo, × to remove, + to add.
 * New photos only appear once the server has cleaned and checked them.
 */
export function PhotoManager({ ids }: { ids: string[] }) {
  const { colors } = useTheme();
  const urls = usePhotoUrls(ids);
  const [busy, setBusy] = useState<'upload' | 'order' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function add() {
    if (busy || ids.length >= MAX_PHOTOS) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.85,
      exif: false,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (res.canceled || !res.assets[0]) return;
    setBusy('upload');
    setMessage(null);
    try {
      const r = await uploadPhoto(res.assets[0].uri);
      if (r.status === 'rejected') setMessage(REJECTION_TEXT[r.reason]);
    } catch {
      setMessage('Upload failed. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  }

  async function setOrder(order: string[]) {
    setBusy('order');
    setMessage(null);
    try {
      await callables.setPhotos()({ order });
    } catch {
      setMessage('Couldn’t update your photos. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const slots = Array.from({ length: MAX_PHOTOS }, (_, i) => ids[i] ?? null);

  return (
    <View style={styles.wrap}>
      <View style={styles.grid}>
        {slots.map((id, i) => {
          if (id) {
            const label = i === 0 ? 'Main photo' : `Photo ${i + 1}`;
            return (
              <View key={id} style={[styles.slot, { backgroundColor: colors.fill }]}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={i === 0 ? label : `${label}. Make it your main photo`}
                  disabled={i === 0 || busy !== null}
                  onPress={() => setOrder([id, ...ids.filter((x) => x !== id)])}
                  style={StyleSheet.absoluteFill}>
                  {urls[id] ? <Image source={{ uri: urls[id] }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </PressableScale>
                {i === 0 ? (
                  <View style={[styles.main, { backgroundColor: palette.petroleumInk }]}>
                    <Text style={[typeScale.overline, { color: palette.firedCopper }]}>Main</Text>
                  </View>
                ) : null}
                {ids.length > 1 ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${label.toLowerCase()}`}
                    disabled={busy !== null}
                    hitSlop={8}
                    onPress={() => setOrder(ids.filter((x) => x !== id))}
                    style={[styles.remove, { backgroundColor: colors.sheet }]}>
                    <Icon name="close" size={14} color={colors.onSheet} />
                  </PressableScale>
                ) : null}
              </View>
            );
          }
          const isNext = i === ids.length;
          return (
            <PressableScale
              key={`empty-${i}`}
              accessibilityRole="button"
              accessibilityLabel="Add a photo"
              disabled={!isNext || busy !== null}
              onPress={add}
              style={[styles.slot, styles.empty, { borderColor: isNext ? colors.text : colors.border }]}>
              {isNext && busy === 'upload' ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Icon name="plus" size={22} color={isNext ? colors.text : colors.border} />
              )}
            </PressableScale>
          );
        })}
      </View>
      <Text style={[typeScale.caption, { color: message ? colors.danger : colors.textSecondary, fontFamily: fonts.body }]}>
        {message ?? (busy === 'upload' ? 'Checking your photo…' : 'Tap a photo to make it your main one.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '31%', aspectRatio: 4 / 5, borderRadius: 16, overflow: 'hidden' },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  main: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
