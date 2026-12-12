import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { getSchools, getSpotSchool } from '@/lib/api';
import { findAddress } from '@/lib/geocode';
import { milesBetween, type LatLng } from '@/lib/spots';
import { useMyLocation } from '@/lib/useMyLocation';
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';

// A spot's Address and Location, for the team (reviewing a pitch, or editing a spot on everyone's
// list). Typing the address puts the spot there on the map (a moment after you stop), so you don't
// have to be standing at it; "Use where I am now" puts it where you are instead.
// savedAs: what the location it started with is ("Where Kevin added it"). lookUpFirst: it came with
// an address but no location, so look that address up as soon as this shows.
export function AddressAndLocation({ spotId, address, onAddress, where, onWhere, savedAs, lookUpFirst = false }: {
  spotId: string; // addresses are looked up around the spot's school
  address: string;
  onAddress: (address: string) => void;
  where: LatLng | null;
  onWhere: (where: LatLng | null) => void;
  savedAs: string;
  lookUpFirst?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const here = useMyLocation();
  const [from, setFrom] = useState<'saved' | 'here' | 'address'>('saved');
  const [lookFor, setLookFor] = useState(lookUpFirst ? address.trim() || null : null);
  const [lookup, setLookup] = useState<{ term: string; status: 'looking' | 'notFound' | Error }>();

  useEffect(() => {
    if (!lookFor) return;
    const term = lookFor;
    const controller = new AbortController();
    const wait = setTimeout(() => {
      setLookup({ term, status: 'looking' });
      getSpotSchool(spotId)
        .then(async (schoolId) => (await getSchools()).get(schoolId)!)
        .then((school) => findAddress(term, school, controller.signal))
        .then((found) => {
          if (!found) return setLookup({ term, status: 'notFound' });
          onWhere(found);
          setFrom('address');
          setLookup(undefined);
        })
        .catch((e) => {
          if ((e as Error).name !== 'AbortError') setLookup({ term, status: e as Error });
        });
    }, 700);
    return () => {
      clearTimeout(wait);
      controller.abort();
    };
  }, [lookFor, onWhere, spotId]);

  const away = where && here ? milesBetween(here, where) : null;
  const awayText = away != null ? ` · ${Math.max(0.1, Math.round(away * 10) / 10)} mi from you` : '';
  const status = lookup && lookup.term === lookFor ? lookup.status : undefined;
  const line = status === 'looking'
    ? 'Finding the address on the map…'
    : status === 'notFound'
      ? `Couldn’t find “${lookFor}” on the map: check the address, or use where you are`
      : status instanceof Error
        ? status.message
        : !where
          ? 'No location yet: type its address above, or use where you are'
          : from === 'here'
            ? 'Where you are now'
            : from === 'address'
              ? `At its address${awayText}`
              : `${savedAs}${awayText}`;

  return (
    <>
      <View style={styles.field}>
        <AppText weight="bold" size={13} color={colors.mutedStrong}>
          Address
        </AppText>
        <TextInput
          value={address}
          onChangeText={(text) => {
            onAddress(text);
            setLookFor(text.trim() || null);
          }}
          maxLength={120}
          placeholder="3606 Chestnut Street"
          placeholderTextColor={colors.placeholder}
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <AppText weight="bold" size={13} color={colors.mutedStrong}>
          Location
        </AppText>
        <AppText size={14} color={colors.mutedStrong}>
          {line}
        </AppText>
        {here && (
          <Squishy
            onPress={() => {
              onWhere(here);
              setFrom('here');
              setLookFor(null); // the address stays as typed; the spot goes where you are
            }}
            squish={0.95}
            accessibilityRole="button"
            style={styles.button}
          >
            <Ionicons name="navigate-outline" size={16} color={colors.forest} />
            <AppText weight="semibold" size={14}>
              Use where I am now
            </AppText>
          </Squishy>
        )}
      </View>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  field: { gap: 8 },
  input: {
    minHeight: 44, paddingHorizontal: 12, fontFamily: fonts.regular, fontSize: textSize(16), color: colors.forest,
    backgroundColor: colors.field, ...squircle(radius.input),
  },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.field, borderRadius: 999 },
}));
