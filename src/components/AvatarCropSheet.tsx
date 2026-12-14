import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useColors, radius } from '@/constants/theme';
import { avatarCropRect, CENTERED_CROP, exportAvatarCrop, MAX_AVATAR_ZOOM, transformAvatarCrop } from '@/lib/avatarCrop';
import { useRef, useState, type PointerEvent } from 'react';
import { useWindowDimensions, View } from 'react-native';

type Point = { x: number; y: number };

function gesture(points: Map<number, Point>) {
  const [a, b = a] = [...points.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}

export function AvatarCropSheet({ uri, onClose, onSave }: { uri: string; onClose: () => void; onSave: (file: Blob) => void }) {
  const colors = useColors();
  const { height } = useWindowDimensions();
  const image = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [crop, setCrop] = useState(CENTERED_CROP);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const rect = dimensions && avatarCropRect(dimensions.width, dimensions.height, crop);

  function zoom(value: number) {
    if (!dimensions) return;
    setCrop((old) => transformAvatarCrop(dimensions.width, dimensions.height, old, value));
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || pointers.current.size >= 2) return;
    event.currentTarget.focus({ preventScroll: true });
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!dimensions || !pointers.current.has(event.pointerId)) return;
    const before = gesture(pointers.current);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture(pointers.current);
    const bounds = event.currentTarget.getBoundingClientRect();
    const relative = (p: Point) => ({ x: (p.x - bounds.left) / bounds.width, y: (p.y - bounds.top) / bounds.height });
    const from = relative(before);
    const to = relative(after);
    const scale = before.distance > 0 ? after.distance / before.distance : 1;
    setCrop((old) => transformAvatarCrop(dimensions.width, dimensions.height, old, old.zoom * scale, from, to));
  }

  async function save() {
    if (!image.current || !dimensions || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      onSave(await exportAvatarCrop(image.current, crop));
    } catch (err) {
      setError(err as Error);
      setSaving(false);
    }
  }

  return (
    <BottomSheet visible title="Crop profile photo" onClose={() => { if (!saving) onClose(); }}>
      <View style={{ gap: 12 }}>
        <AppText color={colors.mutedStrong} size={15}>Drag to move. Pinch or use the slider to zoom.</AppText>
        <div
          tabIndex={0}
          aria-label="Circular photo preview. Use the arrow keys to move the photo."
          onPointerDown={start}
          onPointerMove={move}
          onLostPointerCapture={(event) => pointers.current.delete(event.pointerId)}
          onKeyDown={(event) => {
            if (!dimensions) return;
            const dx = event.key === 'ArrowLeft' ? -0.03 : event.key === 'ArrowRight' ? 0.03 : 0;
            const dy = event.key === 'ArrowUp' ? -0.03 : event.key === 'ArrowDown' ? 0.03 : 0;
            if (!dx && !dy) return;
            event.preventDefault();
            setCrop((old) => transformAvatarCrop(dimensions.width, dimensions.height, old, old.zoom, CENTERED_CROP, { x: 0.5 + dx, y: 0.5 + dy }));
          }}
          style={{
            width: Math.min(320, height * 0.42), maxWidth: '100%', aspectRatio: 1, alignSelf: 'center',
            position: 'relative', overflow: 'hidden', borderRadius: radius.card, background: colors.ink(0.08),
            touchAction: 'none', cursor: 'grab', userSelect: 'none',
          }}
        >
          <img
            ref={image}
            src={uri}
            alt=""
            draggable={false}
            onLoad={({ currentTarget }) => setDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
            onError={() => setError(new Error('Couldn’t open this photo. Choose a different image.'))}
            style={rect && dimensions ? {
              position: 'absolute', left: `${-rect.x / rect.side * 100}%`, top: `${-rect.y / rect.side * 100}%`,
              width: `${dimensions.width / rect.side * 100}%`, height: `${dimensions.height / rect.side * 100}%`,
              maxWidth: 'none', pointerEvents: 'none',
            } : { visibility: 'hidden' }}
          />
          <div aria-hidden style={{
            position: 'absolute', inset: 0, border: '2px solid rgba(255,255,255,0.9)', borderRadius: '50%',
            boxSizing: 'border-box', boxShadow: '0 0 0 360px rgba(0,0,0,0.55)', pointerEvents: 'none',
          }} />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <AppText size={15} weight="semibold">Zoom</AppText>
          <input type="range" min={1} max={MAX_AVATAR_ZOOM} step={0.01} value={crop.zoom}
            onChange={(event) => zoom(event.currentTarget.valueAsNumber)} disabled={!dimensions || saving}
            style={{ flex: 1, width: 0, accentColor: colors.primary, height: 28 }}
          />
        </label>
        <ErrorMessage error={error} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button outline height={48} title="Cancel" onPress={onClose} disabled={saving} /></View>
          <View style={{ flex: 1 }}><Button height={48} title="Use photo" onPress={save} disabled={!dimensions} loading={saving} /></View>
        </View>
      </View>
    </BottomSheet>
  );
}
