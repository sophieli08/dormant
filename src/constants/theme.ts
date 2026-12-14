import { createContext, useContext } from 'react';
import { useSettings } from '@/lib/settings';
import { StyleSheet, TextStyle, useColorScheme, useWindowDimensions, ViewStyle } from 'react-native';

// Two palettes with the same names. The app follows the phone's Light/Dark setting
// and switches instantly (see useColors and makeStyles at the bottom).
// Dark = the same greens as light mode on a near-black green background (no amber).
const light = {
  cream: '#E8ECE3',   // app background: "sage mist", a muted light green (was cream #F3EFE5 until December 5, 2026)
  forest: '#183C30',  // main text, headings, icons
  sage: '#536F40',    // accents (not text): icons, "online" dots, chart bars
  white: '#FFFFFF',   // text on dark/colored areas
  gray: '#D9D9D9',
  line: 'rgba(24,60,48,0.1)', // dividers and the few borders we keep
  flame: '#C0392B',   // streak icon, "happening now", invites: the same red as errors and Delete account
  error: '#C0392B',   // error messages
  sageLight: '#A3B899', // success check circle, leaderboard bars
  pine: '#2C5B45',    // Weekly Recap / leaderboard card
  sageTint: '#DCE6D5', // tinted surfaces: a step greener than the background

  primary: '#183C30',   // buttons, selected chips, highlighted bar
  onPrimary: '#FFFFFF', // text and icons on primary
  surface: '#FFFFFF',   // cards
  muted: '#425B4C',       // second lines of text: the same as mutedStrong, so secondary text is one color
  mutedStrong: '#425B4C',
  placeholder: 'rgba(24,60,48,0.42)', // hint text in empty text boxes: faded ink, not the green accent
  field: 'rgba(255,255,255,0.6)', // search bar: lighter than the green background
  notes: 'rgba(0,0,0,0.07)',         // session notes box
  barPale: '#CFD8C6',                // week bars that aren't highlighted
  heat0: 'rgba(24,60,48,0.05)', heat0Text: 'rgba(24,60,48,0.4)', // calendar: no studying
  heat1: '#E3E8DC', heat2: '#C5D0B9', heat3: '#6C874F', heat4: '#183C30', // calendar: more hours = stronger
  heatTextSoft: '#183C30', heatTextStrong: '#FFFFFF', // numbers on light / strong calendar days
  spot3: '#A9B99A', spot4: '#C6D6AE', // 3rd and 4th spot colors in "where the time went"
  downBg: 'rgba(192,57,43,0.12)', downText: '#C0392B', // "↓ 13%"
  upBg: 'rgba(160,188,154,0.5)', upText: '#183C30',     // "↑ 8%"
  breakBg: '#DAE4D0', breakRing: '#7BAE5C', breakText: '#4F6B3A', breakPill: 'rgba(255,255,255,0.7)',
  pauseBg: 'rgba(108,135,79,0.5)',
  glassBorder: 'rgba(255,255,255,0.4)',
  glassFill: 'rgba(255,255,255,0.28)',
  glassHighlight: 'rgba(24,60,48,0.12)',
  photoDim: 0, // dark layer over photos (0 = none)
};

const dark: typeof light = {
  cream: '#0F1A16',   // app background: near-black with a little green
  forest: '#E8EDE6',  // main text, headings, icons
  sage: '#9DBB80',    // accents (not text): icons, "online" dots, chart bars (light mode's sage, brightened)
  white: '#F2F5EF',   // text on dark/colored areas
  gray: '#2A3832',
  line: 'rgba(232,237,230,0.1)',
  flame: '#E5675A', // = error
  error: '#E5675A',
  sageLight: '#7E9C66', // success check circle, leaderboard bars
  pine: '#1F3D31',    // leaderboard card, locked-in card
  sageTint: 'rgba(157,187,128,0.16)',

  primary: '#3C7A5E',   // buttons: light mode's forest green, lifted so it shows on a dark background
  onPrimary: '#FFFFFF',
  surface: '#17241F',   // cards
  muted: 'rgba(232,237,230,0.72)', // the same as mutedStrong: one secondary text color
  mutedStrong: 'rgba(232,237,230,0.72)',
  placeholder: 'rgba(232,237,230,0.4)',
  field: 'rgba(157,187,128,0.16)',
  notes: 'rgba(232,237,230,0.06)',
  barPale: 'rgba(157,187,128,0.22)',
  heat0: 'rgba(232,237,230,0.06)', heat0Text: 'rgba(232,237,230,0.4)',
  heat1: 'rgba(157,187,128,0.18)', heat2: 'rgba(157,187,128,0.32)', heat3: '#6E9A5C', heat4: '#A3C48A', // brighter = more hours
  heatTextSoft: '#E8EDE6', heatTextStrong: '#0F1A16',
  spot3: '#5E7A54', spot4: '#7D7466',
  downBg: 'rgba(229,103,90,0.18)', downText: '#E5675A',
  upBg: 'rgba(157,187,128,0.18)', upText: '#B5CF9A',
  breakBg: '#142219', breakRing: '#9DBB7F', breakText: '#B5CF9A', breakPill: 'rgba(232,237,230,0.08)',
  pauseBg: 'rgba(157,187,128,0.22)',
  glassBorder: 'rgba(255,255,255,0.08)',
  glassFill: 'rgba(32,46,40,0.45)',
  glassHighlight: 'rgba(232,237,230,0.12)', // the raised segment in the segmented control
  photoDim: 0.18, // photos are dimmed a little so they don't glare at night
};

export type Palette = typeof light & {
  dark: boolean;                    // true in dark mode
  ink: (alpha: number) => string;   // see-through text color: ink(0.06) = faint tint, ink(0.6) = muted text
};

const lightPalette: Palette = { ...light, dark: false, ink: (a) => `rgba(24,60,48,${a})` };
const darkPalette: Palette = { ...dark, dark: true, ink: (a) => `rgba(232,237,230,${a})` };

// Bryan’s account keeps access even if he changes his username.
export const BRYAN_ACCOUNT_ID = '5190c06b-9989-4a3b-9460-ad929d54e80c';

// Override neutral surfaces and text. Brand accents come from each mode's original palette.
const monochromeLight: Palette = {
  ...lightPalette,
  cream: '#F1F1EE', surface: '#FFFFFF', forest: '#232623', gray: '#DDDFDA',
  muted: '#585E58', mutedStrong: '#474C47', field: '#E9EAE6', placeholder: '#666C65',
  sageTint: '#E7ECE3', barPale: '#D9DFD5',
  line: 'rgba(35,38,35,0.10)', glassHighlight: 'rgba(35,38,35,0.08)',
  glassFill: 'rgba(255,255,255,0.66)',
  ink: (a) => `rgba(35,38,35,${a})`,
};
const monochromeDark: Palette = {
  ...darkPalette,
  cream: '#141615', surface: '#202321', forest: '#EFF0EB', gray: '#353935',
  muted: '#AFB4AD', mutedStrong: '#C3C8C0', field: '#2A2E2B', placeholder: '#A0A69E',
  sageTint: '#2D372E', barPale: '#39443A',
  line: 'rgba(239,240,235,0.10)', glassHighlight: 'rgba(239,240,235,0.09)',
  glassFill: 'rgba(36,39,37,0.72)',
  ink: (a) => `rgba(239,240,235,${a})`,
};

export const PaletteContext = createContext(lightPalette);

export function useAccountPalette(userId?: string): Palette {
  const system = useColorScheme();
  const { appearance, bryanPaletteLight, bryanPaletteDark } = useSettings();
  const scheme = appearance === 'system' ? system : appearance;
  if (scheme === 'dark') return userId === BRYAN_ACCOUNT_ID && bryanPaletteDark ? monochromeDark : darkPalette;
  return userId === BRYAN_ACCOUNT_ID && bryanPaletteLight ? monochromeLight : lightPalette;
}

export function useColors(): Palette {
  return useContext(PaletteContext);
}

type StyleGroup = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<S extends StyleGroup>(build: (colors: Palette) => S & StyleGroup) {
  const styles = new Map<Palette, S>();
  return function useStyles() {
    const colors = useColors();
    let sheet = styles.get(colors);
    if (!sheet) {
      sheet = StyleSheet.create(build(colors));
      styles.set(colors, sheet);
    }
    return sheet;
  };
}

export const fonts = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
};

/**
 * The one big number on a screen ("7h 55m", the timer), with <AppText weight="bold">: plain bold,
 * normal spacing. Live timers get tabular digits (all the same width), so they don't wiggle as they tick.
 */
export function heroNumber(_size: number, { timer = false } = {}): TextStyle {
  return timer ? { fontVariant: ['tabular-nums'] } : {};
}

// The app's four text sizes. Every size asked for (AppText's size, inputs' textSize) lands on one:
// small for captions, times and badges; body for anything you read or tap; title for headings and
// big numbers on cards; display only for the hero numbers (the timer, the locked-in clock).
export const TYPE = { small: 13, body: 16, title: 24, display: 52 } as const;
export function textSize(n: number) {
  if (n <= 14) return TYPE.small;
  if (n <= 20) return TYPE.body;
  if (n <= 40) return TYPE.title;
  return TYPE.display;
}

export function textLeading(px: number) {
  return Math.round(px * (px >= 24 ? 1.16 : 1.38));
}

export const spacing = { label: 4, related: 8, control: 12, card: 16, section: 16, group: 24 } as const;

export const size = {
  logo: 34,   // "dormant"
  h1: 30,     // "Good afternoon, Spark", "Lock in", "16.5h"
  h2: 25,     // "Your campus", "Friends studying now"
};

// Height of the start buttons (Lock in, Start locking in, Start focus block):
// the same as the Open/Focus switch above them (50 option + 2 × 5 padding + 2 × 1 edge)
export const START_BUTTON_H = 62;

// Corners for anything that isn't a circle or a pill (those are half their height, or 999).
export const radius = {
  small: 8,  // thumbnails and album covers, skeleton bars, the wheel's highlight
  input: 12, // text fields, buttons, small boxes
  card: 16,  // cards and photos
  sheet: 24, // sheets, dialogs and big floating panels
};

// Apple-style "squircle" corners: the curve eases into the straight edge instead of meeting it with a kink.
// Browsers with CSS corner-shape: squircle (Chrome) get those, with a bigger radius so they look the same
// size; the rest (Safari) get plain round corners at the radius itself.
const webSquircle = typeof CSS !== 'undefined' && !!CSS.supports?.('corner-shape', 'squircle');

function corners(r: number): ViewStyle {
  return webSquircle ? ({ borderRadius: Math.round(r * 1.6), cornerShape: 'squircle' } as ViewStyle) : { borderRadius: Math.round(r) };
}

// Plain boxes (cards, buttons, photos, chips) are drawn a bit less rounded than the number written,
// so they read as flat next to the rounder liquid glass. Change this one number to adjust them all.
const FLAT_ROUNDING = 0.75;

/** Corners for plain boxes: `r` is the design radius, drawn FLAT_ROUNDING as round. */
export function squircle(r: number): ViewStyle {
  return corners(r * FLAT_ROUNDING);
}

/** Corners for liquid glass: fully as round as `r`, so glass stands apart from plain boxes. */
export function glassCorners(r: number): ViewStyle {
  return corners(r);
}

// Nested corners: a rounded box inside a rounded box should use
//   inner radius = outer radius − the gap between them
// so the two curves stay the same distance apart all the way around the corner.
// (For use with squircle(): the gap is unscaled on screen, so it's counted before squircle's scaling.)
// Never below 8: with a wide gap the formula gives near-square corners that look like a mistake.
export function concentric(outerRadius: number, gap: number) {
  return Math.max(outerRadius - gap / FLAT_ROUNDING, 8);
}
export const screenPadding = 20; // the screen's left and right edges

export const desktopLayout = {
  breakpoint: 960,
  form: 480,
  detail: 680,
  wide: 1120,
  gap: 24,
  heading: 38,
  sectionHeading: 28,
};

export function useDesktopLayout() {
  return useWindowDimensions().width >= desktopLayout.breakpoint;
}
