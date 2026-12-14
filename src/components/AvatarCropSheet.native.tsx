// The iOS app's version of AvatarCropSheet.tsx, with the same props and the same crop (avatarCrop.ts):
// drag to move, pinch or the − / + buttons to zoom, and "Use photo" saves the circle's square at
// 400 × 400 (iOS's image tools instead of a canvas). Returns the saved JPEG file (it works as a
// Blob: uploads read its bytes).
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { useColors, radius } from '@/constants/theme';
import { avatarCropRect, CENTERED_CROP, MAX_AVATAR_ZOOM, transformAvatarCrop } from '@/lib/avatarCrop';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Image, Pressable, useWindowDimensions, View } from 'react-native';

type Point = { x: number; y: number };

function gesture(touches: readonly { pageX: number; pageY: number }[]) {
  const [a, b = a] = touches;
  return { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2, distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) };
}

export function AvatarCropSheet({ uri, onClose, onSave }: { uri: string; onClose: () => void; onSave: (file: Blob) => void }) {
  const colors = useColors();
  const { height } = useWindowDimensions();
  const size = Math.min(320, Math.round(height * 0.42));
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [crop, setCrop] = useState(CENTERED_CROP);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const last = useRef<{ x: number; y: number; distance: number; count: number } | null>(null);
  const rect = dimensions && avatarCropRect(dimensions.width, dimensions.height, crop);

  useEffect(() => {
    Image.getSize(uri, (width, h) => setDimensions({ width, height: h }), () => setError(new Error('Couldn’t open this photo. Choose a different image.')));
  }, [uri]);

  function zoom(value: number) {
    if (!dimensions) return;
    setCrop((old) => transformAvatarCrop(dimensions.width, dimensions.height, old, value));
  }

  // Dragging and pinching: the point under your fingers stays under them (like the website's)
  function move(event: GestureResponderEvent) {
    if (!dimensions) return;
    const touches = event.nativeEvent.touches;
    if (!touches.length) return;
    const now = gesture(touches);
    const before = last.current;
    last.current = { ...now, count: touches.length };
    if (!before || before.count !== touches.length) return; // a finger came or went: start again from here
    const from: Point = { x: 0.5, y: 0.5 };
    const to: Point = { x: 0.5 + (now.x - before.x) / size, y: 0.5 + (now.y - before.y) / size };
    const scale = before.distance > 0 && now.distance > 0 ? now.distance / before.distance : 1;
    setCrop((old) => transformAvatarCrop(dimensions.width, dimensions.height, old, old.zoom * scale, from, to));
  }

  async function save() {
    if (!rect || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      const image = await ImageManipulator.manipulate(uri)
        .crop({ originX: Math.round(rect.x), originY: Math.round(rect.y), width: Math.round(rect.side), height: Math.round(rect.side) })
        .resize({ width: 400, height: 400 })
        .renderAsync();
      const saved = await image.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
      onSave(new File(saved.uri) as unknown as Blob);
    } catch {
      setError(new Error('Couldn’t save the crop. Try another image.'));
      setSaving(false);
    }
  }

  const step = (direction: number) => zoom(Math.min(MAX_AVATAR_ZOOM, Math.max(1, crop.zoom * (direction > 0 ? 1.25 : 0.8))));

  return (
    <BottomSheet visible title="Crop profile photo" onClose={() => { if (!saving) onClose(); }}>
      <View style={{ gap: 12 }}>
        <AppText color={colors.mutedStrong} size={15}>Drag to move. Pinch or use − and + to zoom.</AppText>
        <View
          accessible
          accessibilityLabel="Circular photo preview"
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => { last.current = null; move(e); }}
          onResponderMove={move}
          onResponderRelease={() => { last.current = null; }}
          style={{ width: size, height: size, alignSelf: 'center', overflow: 'hidden', borderRadius: radius.card, backgroundColor: colors.ink(0.08) }}
        >
          {rect && dimensions && (
            <Image
              source={{ uri }}
              style={{
                position: 'absolute',
                left: (-rect.x / rect.side) * size,
                top: (-rect.y / rect.side) * size,
                width: (dimensions.width / rect.side) * size,
                height: (dimensions.height / rect.side) * size,
              }}
            />
          )}
          <View pointerEvents="none" style={{
            position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: size / 2,
            borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)', boxShadow: '0 0 0 360px rgba(0,0,0,0.55)',
          }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <Pressable onPress={() => step(-1)} disabled={!dimensions || crop.zoom <= 1} hitSlop={8} accessibilityRole="button" accessibilityLabel="Zoom out">
            <Ionicons name="remove-circle-outline" size={32} color={crop.zoom <= 1 ? colors.mutedStrong : colors.forest} />
          </Pressable>
          <AppText size={15} weight="semibold">Zoom</AppText>
          <Pressable onPress={() => step(1)} disabled={!dimensions || crop.zoom >= MAX_AVATAR_ZOOM} hitSlop={8} accessibilityRole="button" accessibilityLabel="Zoom in">
            <Ionicons name="add-circle-outline" size={32} color={crop.zoom >= MAX_AVATAR_ZOOM ? colors.mutedStrong : colors.forest} />
          </Pressable>
        </View>
        <ErrorMessage error={error} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button outline height={48} title="Cancel" onPress={onClose} disabled={saving} /></View>
          <View style={{ flex: 1 }}><Button height={48} title="Use photo" onPress={save} disabled={!dimensions} loading={saving} /></View>
        </View>
      </View>
    </BottomSheet>
  );
}
