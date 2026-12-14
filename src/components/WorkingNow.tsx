import { spotHeading } from '@/lib/format';
import { DevBadge } from '@/components/DevBadge';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { FriendSpotLink } from '@/components/FriendSpotLink';
import { Glass } from '@/components/Glass';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { useColors, radius } from '@/constants/theme';
import { getFriendsStudying } from '@/lib/api';
import { useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import Ionicons from '@/components/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, ScrollView, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { CountingMinutes } from '@/components/CountingMinutes';

const SHOWN = 6; // rows you see when it's open; more scroll (half of the next row peeks out to show it)
const ROW = 36;
const ROW_GAP = 10;
const LIST_MAX = SHOWN * (ROW + ROW_GAP) + ROW / 2;
const EASE = { duration: 260, easing: Easing.out(Easing.cubic) };

type Props = {
  onCamera?: boolean; // over the full-screen camera: white text on darker glass
  onOpenProfile?: () => void;
};

// "Shaurya and 3 others are working": your friends studying right now, in a pill of liquid glass,
// shown while you're locked in. Tap it and it grows to list them: where, and for how long.
// Updates live as friends start and stop. Shows nothing when no friends are studying.
export function WorkingNow({ onCamera = false, onOpenProfile }: Props) {
  const colors = useColors();
  const friends = useApi(() => getFriendsStudying());
  const reload = friends.reload;
  useLiveSessions(reload);
  const [open, setOpen] = useState(false);
  // The list only counts toward the pill's width while it's open (or closing): closed, it's taken out
  // of the layout, so "Tiffany is working" isn't padded out to the width of the list under it.
  const [listed, setListed] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(closing.current), []);

  // opening: the list's height animates from 0 to its real height (measured once it's laid out)
  const listHeight = useSharedValue(0);
  const shown = useSharedValue(0); // 0 = closed, 1 = open
  const listStyle = useAnimatedStyle(() => ({ height: listHeight.get() * shown.get(), opacity: shown.get() }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${shown.get() * 180}deg` }] }));

  const list = friends.data ?? [];
  if (list.length === 0) return null;

  function toggle() {
    clearTimeout(closing.current);
    if (open) closing.current = setTimeout(() => setListed(false), EASE.duration);
    else setListed(true);
    setOpen(!open);
    shown.set(withTiming(open ? 0 : 1, EASE));
  }

  const first = (name: string) => name.split(' ')[0] || 'A friend';
  const others = list.length - 1;
  const summary =
    list.length === 1
      ? `${first(list[0].name)} is working`
      : list.length === 2
        ? `${first(list[0].name)} and ${first(list[1].name)} are working`
        : `${first(list[0].name)} and ${others} others are working`;

  const text = onCamera ? colors.white : colors.forest;
  const soft = onCamera ? 'rgba(255,255,255,0.75)' : colors.mutedStrong;

  return (
    <View style={{ alignSelf: 'center', maxWidth: '100%' }}>
      <Glass style={{ borderRadius: radius.sheet, backgroundColor: onCamera ? 'rgba(0,0,0,0.25)' : undefined }}>
        {/* the pill: up to 3 faces, the summary, a chevron */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 7, paddingRight: 12 }}>
          <View style={{ flexDirection: 'row' }}>
            {list.slice(0, 3).map((f) => (
              <PersonAvatar key={f.id} id={f.id} username={f.username} source={f.avatar} name={f.name} size={26} plain onOpen={onOpenProfile} />
            ))}
          </View>
          <Squishy
            onPress={toggle}
            squish={0.96}
            accessibilityRole="button"
            aria-expanded={open}
            accessibilityLabel={`${summary}. ${open ? 'Hide' : 'Show'} who.`}
            style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 8, paddingVertical: 9 }}
          >
            <AppText weight="semibold" size={14} color={text} numberOfLines={1} style={{ flexShrink: 1 }}>{summary}</AppText>
            <Reanimated.View style={chevronStyle}>
              <Ionicons name="chevron-down" size={16} color={soft} />
            </Reanimated.View>
          </Squishy>
        </View>

        {/* who: grows open under the pill */}
        <Reanimated.View style={[{ overflow: 'hidden' }, !listed && { position: 'absolute', left: 0, right: 0, top: '100%' }, listStyle]} pointerEvents={open ? 'auto' : 'none'} aria-hidden={!open}>
          <View onLayout={(e: LayoutChangeEvent) => listHeight.set(e.nativeEvent.layout.height)} style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
            <View style={{ height: 1, backgroundColor: onCamera ? 'rgba(255,255,255,0.2)' : colors.line }} />
            <ScrollView
              style={{ maxHeight: LIST_MAX, flexGrow: 0 }}
              contentContainerStyle={{ gap: ROW_GAP }}
              showsVerticalScrollIndicator={list.length > SHOWN}
              scrollEnabled={list.length > SHOWN}
              nestedScrollEnabled
            >
            {list.map((f) => (
              <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {open ? (
                  <PersonAvatar id={f.id} username={f.username} source={f.avatar} name={f.name} size={36} onOpen={onOpenProfile} plain={onCamera} />
                ) : (
                  <Avatar source={f.avatar} size={36} name={f.name} id={f.id} />
                )}
                <View style={{ flex: 1 }}>
                  {open ? (
                    <PersonName person={f} onOpen={onOpenProfile} weight="semibold" size={15} color={text} numberOfLines={1} />
                  ) : (
                    <AppText weight="semibold" size={15} color={text} numberOfLines={1}>{f.name}<DevBadge id={f.id} size={14} /></AppText>
                  )}
                  {open ? (
                    <FriendSpotLink friend={f} onOpen={onOpenProfile} size={13} color={soft} numberOfLines={1} />
                  ) : (
                    <AppText size={13} color={soft} numberOfLines={1}>{spotHeading(f.studyingAt ?? '')}</AppText>
                  )}
                </View>
                <AppText weight="bold" size={14} color={onCamera ? colors.white : colors.sage} style={{ fontVariant: ['tabular-nums'] }}>
                  <CountingMinutes minutes={f.studyingForMin ?? 0} />
                </AppText>
              </View>
            ))}
            </ScrollView>
          </View>
        </Reanimated.View>
      </Glass>
    </View>
  );
}
