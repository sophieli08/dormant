// TEMPORARY test page (delete before committing)
import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { Plant, PottedG, sessionPlant, streakPlant, useSproutColors, type LeafShape } from '@/components/sprout/Sprout';
import { View } from 'react-native';

export default function TlTest() {
  const c = useSproutColors();
  const row = { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 14, backgroundColor: '#fff', padding: 12, borderRadius: 16 };
  return (
    <Screen scroll style={{ gap: 14 }}>
      <AppText weight="bold">Streak: 0 (asleep), 1, 3, 7, 14, 30</AppText>
      <View style={row}>
        {[0, 1, 3, 7, 14, 30].map((d) => (
          <View key={d} style={{ alignItems: 'center' }}>
            <Plant spec={streakPlant(d)} height={90} />
            <AppText size={12}>{d}</AppText>
          </View>
        ))}
      </View>
      <AppText weight="bold">Session: 5, 30, 60, 100, 130, 190 min</AppText>
      <View style={row}>
        {[5, 30, 60, 100, 130, 190].map((m) => (
          <Plant key={m} spec={sessionPlant(m)} height={90} />
        ))}
      </View>
      <AppText weight="bold">Topic shapes</AppText>
      <View style={row}>
        {(['fern', 'succulent', 'round', 'dandelion'] as LeafShape[]).map((sh, i) => (
          <Plant key={sh} spec={{ stem: 0.6, leaves: 3, top: 'none', shape: sh }} height={80} leafFill={['#183C3022', '#6C874F55', '#4F7CA855', '#C05B7A55'][i]} />
        ))}
      </View>
      <AppText weight="bold">Pots</AppText>
      <View style={row}>
        <svg width={300} height={110} viewBox="0 0 300 110">
          {[0, 1, 2, 3].map((i) => (
            <PottedG key={i} x={10 + i * 70} y={80} w={36} scale={0.8} c={c} dark={i === 2} dashed={i === 3}
              spec={i === 0 ? { stem: 0, leaves: 0, top: 'none', seed: true } : { stem: 0.4 + i * 0.25, leaves: 2 + i, top: i === 2 ? 'bloom' : 'hook' }} />
          ))}
        </svg>
      </View>
    </Screen>
  );
}
