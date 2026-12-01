import { colors } from '@/constants/theme';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Props = {
  bars: { label: string; hours: number }[];
  height?: number; // height of the bar area in pixels
};

// A simple bar chart made of Views — no chart library needed.
export function BarChart({ bars, height = 170 }: Props) {
  // Pick a "nice" top value so the axis reads 0h, 1h, 2h, 3h, 4h (or 0h, 5h, 10h, ...)
  const max = Math.max(...bars.map((b) => b.hours), 1);
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => s * 4 >= max) ?? Math.ceil(max / 4);
  const top = step * 4;
  const ticks = [4, 3, 2, 1, 0].map((i) => i * step); // top to bottom

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {/* Y axis labels */}
      <View style={{ height, justifyContent: 'space-between' }}>
        {ticks.map((t) => (
          <AppText key={t} weight="bold" size={12} style={styles.tick}>
            {t}h
          </AppText>
        ))}
      </View>

      <View style={{ flex: 1 }}>
        {/* Bars, with faint grid lines behind them */}
        <View style={{ height }}>
          {ticks.map((t) => (
            <View key={t} style={[styles.grid, { top: height - (t / top) * height }]} />
          ))}
          <View style={styles.bars}>
            {bars.map((b) => (
              <View key={b.label} style={styles.column}>
                <View style={[styles.bar, { height: (b.hours / top) * height }]} />
              </View>
            ))}
          </View>
        </View>

        {/* X axis labels */}
        <View style={styles.bars}>
          {bars.map((b) => (
            <AppText key={b.label} weight="bold" size={16} style={[styles.column, { textAlign: 'center' }]} numberOfLines={1}>
              {b.label}
            </AppText>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tick: { lineHeight: 14, marginVertical: -7 }, // center each label on its grid line
  grid: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.gray },
  bars: { flexDirection: 'row', gap: 8, flex: 1, alignItems: 'flex-end' },
  column: { flex: 1, alignItems: 'stretch' },
  bar: { backgroundColor: colors.sage, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});