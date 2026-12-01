import { Platform, ViewStyle } from 'react-native';

export const colors = {
  cream: '#F3EFE5',   // app background
  forest: '#183C30',  // buttons, active tab, big headings
  sage: '#6C874F',    // subtitles, "online" dots, chart bars
  brown: '#856849',   // spot names on cards
  white: '#FFFFFF',
  gray: '#D9D9D9',
  border: '#173B30',
  line: 'rgba(24,60,48,0.1)', // 10% forest: dividers and the few borders we keep
  flame: '#E8622C',   // streak icon
  error: '#C0392B',   // error messages, "-13%"
  peach: '#DF997A',     // "Forgot password?" link
  sageLight: '#A3B899', // success check circle, "Open now"
  pine: '#2C5B45',      // Weekly Recap card
  sageTint: 'rgba(160,188,154,0.5)', // see-through green: spot pill + project card on the timer
};

export const fonts = {
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
  bold: 'Outfit_700Bold',
};

// All text is drawn at 90% of the sizes written in the code, to fit phone screens better.
// Change this one number to make every screen's text bigger or smaller.
export const TEXT_SCALE = 0.9;
export function textSize(n: number) {
  return Math.max(11, Math.round(n * TEXT_SCALE));
}

export const size = {
  logo: 34,   // "dormant"
  h1: 30,     // "Good afternoon, Spark", "Lock in", "16.5h"
  h2: 25,     // "Your campus", "Friends studying now"
  title: 20,  // spot name on a card
  body: 18,
  small: 14,
  tab: 12,    // tab bar labels
};

export const radius = {
  input: 12, // text fields, buttons, small boxes
  card: 16,  // cards and photos
  round: 999, // pills and circles
};

// Apple-style "squircle" corners: the curve eases into the straight edge instead of meeting it with a kink.
// iPhone: borderCurve 'continuous' (what iOS uses). Browser: CSS corner-shape: squircle, which needs a
// bigger radius to look the same. Android: normal round corners (it has no squircle option).
export function squircle(r: number): ViewStyle {
  if (Platform.OS === 'web') return { borderRadius: Math.round(r * 1.6), cornerShape: 'squircle' } as ViewStyle;
  return { borderRadius: r, borderCurve: 'continuous' };
}

// Nested corners: a rounded box inside a rounded box should use
//   inner radius = outer radius − the gap between them
// so the two curves stay the same distance apart all the way around the corner.
export function concentric(outerRadius: number, gap: number) {
  return Math.max(outerRadius - gap, 0);
}
export const screenPadding = 27;