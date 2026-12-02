import { Platform, StyleSheet, useColorScheme, ViewStyle } from 'react-native';

// Two palettes with the same names. The app follows the phone's Light/Dark setting
// and switches instantly (see useColors and makeStyles at the bottom).
// Dark = "lamp light": near-black forest, warm amber accents (see the Design canvas).
const light = {
  cream: '#F3EFE5',   // app background
  forest: '#183C30',  // main text, headings, icons
  sage: '#6C874F',    // accents: subtitles, "online" dots, chart bars
  brown: '#856849',   // spot names on cards
  white: '#FFFFFF',   // text on dark/colored areas
  gray: '#D9D9D9',
  border: '#173B30',
  line: 'rgba(24,60,48,0.1)', // dividers and the few borders we keep
  flame: '#E8622C',   // streak icon
  error: '#C0392B',   // error messages
  peach: '#DF997A',   // "Forgot password?" link
  sageLight: '#A3B899', // success check circle, leaderboard bars
  pine: '#2C5B45',    // Weekly Recap / leaderboard card
  sageTint: 'rgba(160,188,154,0.5)', // see-through accent: pills, icon boxes

  primary: '#183C30',   // buttons, selected chips, highlighted bar
  onPrimary: '#FFFFFF', // text and icons on primary
  surface: '#FFFFFF',   // cards
  muted: 'rgba(24,60,48,0.6)',       // second lines of text
  mutedStrong: 'rgba(24,60,48,0.7)',
  field: 'rgba(0,0,0,0.14)',         // search bar
  notes: 'rgba(0,0,0,0.07)',         // session notes box
  barPale: '#CFD8C6',                // week bars that aren't highlighted
  heat0: 'rgba(24,60,48,0.05)', heat0Text: 'rgba(24,60,48,0.4)', // calendar: no studying
  heat1: '#E3E8DC', heat2: '#C5D0B9', heat3: '#6C874F', heat4: '#183C30', // calendar: more hours = stronger
  heatTextSoft: '#183C30', heatTextStrong: '#FFFFFF', // numbers on light / strong calendar days
  spot3: '#A9B99A', spot4: '#D6C9A8', // 3rd and 4th spot colors in "where the time went"
  downBg: 'rgba(232,98,44,0.12)', downText: '#B9532A', // "↓ 13%"
  upBg: 'rgba(160,188,154,0.5)', upText: '#183C30',     // "↑ 8%"
  breakBg: '#E3EADB', breakRing: '#7BAE5C', breakText: '#4F6B3A', breakPill: 'rgba(255,255,255,0.7)',
  pauseBg: 'rgba(108,135,79,0.5)',
  glassFrost: Platform.OS === 'ios' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.85)',
  glassBorder: 'rgba(255,255,255,0.4)',
  glassShine: 'rgba(255,255,255,0.7)',
  glassHighlight: 'rgba(24,60,48,0.12)',
  photoDim: 0, // dark layer over photos (0 = none)
};

const dark: typeof light = {
  cream: '#0E1714',
  forest: '#ECEFE6',
  sage: '#F2C46D',    // the lamp: warm amber
  brown: '#D9BE96',
  white: '#ECEFE6',
  gray: '#2C3B35',
  border: '#2C3B35',
  line: 'rgba(236,239,230,0.1)',
  flame: '#F0743A',
  error: '#E5675A',
  peach: '#E9A27E',
  sageLight: '#C9994C',
  pine: '#21453A',
  sageTint: 'rgba(242,196,109,0.14)',

  primary: '#F2C46D',
  onPrimary: '#1A1408',
  surface: '#18241F',
  muted: 'rgba(236,239,230,0.6)',
  mutedStrong: 'rgba(236,239,230,0.7)',
  field: 'rgba(236,239,230,0.08)',
  notes: 'rgba(236,239,230,0.06)',
  barPale: 'rgba(242,196,109,0.22)',
  heat0: 'rgba(236,239,230,0.06)', heat0Text: 'rgba(236,239,230,0.4)',
  heat1: 'rgba(242,196,109,0.14)', heat2: 'rgba(242,196,109,0.22)', heat3: '#C9994C', heat4: '#F2C46D',
  heatTextSoft: '#ECEFE6', heatTextStrong: '#1A1408',
  spot3: '#C9994C', spot4: '#6E7A71',
  downBg: 'rgba(240,116,58,0.18)', downText: '#F0A07A',
  upBg: 'rgba(156,187,126,0.18)', upText: '#B5CF9A',
  breakBg: '#142219', breakRing: '#9DBB7F', breakText: '#B5CF9A', breakPill: 'rgba(236,239,230,0.08)',
  pauseBg: 'rgba(242,196,109,0.22)',
  glassFrost: 'rgba(32,46,40,0.75)',
  glassBorder: 'rgba(255,255,255,0.08)',
  glassShine: 'rgba(255,255,255,0.12)',
  glassHighlight: 'rgba(236,239,230,0.12)', // neutral raised color, like the lamp design's selected segment
  photoDim: 0.18, // photos are dimmed a little so they don't glare at night
};

export type Palette = typeof light & {
  dark: boolean;                    // true in dark mode
  ink: (alpha: number) => string;   // see-through text color: ink(0.06) = faint tint, ink(0.6) = muted text
};

const lightPalette: Palette = { ...light, dark: false, ink: (a) => `rgba(24,60,48,${a})` };
const darkPalette: Palette = { ...dark, dark: true, ink: (a) => `rgba(236,239,230,${a})` };

// The colors for the phone's current Light/Dark setting. Screens that call this
// re-draw the moment the setting changes, with no restart.
export function useColors(): Palette {
  return useColorScheme() === 'dark' ? darkPalette : lightPalette;
}

// Builds a file's styles for both themes once, then hands back the right set:
//   const useStyles = makeStyles((colors) => ({ card: { backgroundColor: colors.surface } }));
//   ...inside the component: const styles = useStyles();
type StyleGroup = Parameters<typeof StyleSheet.create>[0]; // what StyleSheet.create accepts

export function makeStyles<S extends StyleGroup>(build: (colors: Palette) => S & StyleGroup) {
  const forLight = StyleSheet.create(build(lightPalette));
  const forDark = StyleSheet.create(build(darkPalette));
  return function useStyles() {
    return useColors().dark ? forDark : forLight;
  };
}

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

// Height of the start buttons (Lock in, Start locking in, Start focus block):
// the same as the Open/Focus switch above them (50 option + 2 × 5 padding + 2 × 1 edge)
export const START_BUTTON_H = 62;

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