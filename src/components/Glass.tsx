import { makeStyles, useColors } from '@/constants/theme';
import { CSSProperties, ReactNode, useEffect } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

// The app's "liquid glass" material (tab bar, round buttons, the session bar, the glass switch).
// Layers, back to front:
//   1. the page behind is blurred and made more colorful (backdrop-filter, all modern browsers)
//      and, in Chrome/Edge only, bent slightly by an SVG filter, like light through thick glass
//   2. a see-through tint
//   3. bright inner edges, like light catching the rim of the glass
//   4. the children
// `style` sets the shape (padding, borderRadius, flexDirection...).
// tint 'primary': dark green glass for main buttons (PillButton): the same layers, tinted deep
// green from a lighter top to a darker bottom, so white text reads on it and it still catches light.
// tint 'danger': the same in red, for buttons that delete or end something.
export function Glass({ children, style, tint = 'clear' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tint?: 'clear' | 'primary' | 'danger' }) {
  const colors = useColors();
  const styles = useStyles();
  useEffect(addRefractionFilter, []);

  const blur = 'blur(14px) saturate(180%) brightness(1.05)';
  const glass: CSSProperties = {
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    pointerEvents: 'none',
    backdropFilter: refracts() ? `url(#${FILTER_ID}) ${blur}` : blur,
    WebkitBackdropFilter: blur, // Safari reads this one; it can't bend the background
    backgroundColor: colors.dark ? 'rgba(32,46,40,0.45)' : 'rgba(255,255,255,0.28)',
    boxShadow: colors.dark
      ? 'inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -1px 0 rgba(255,255,255,0.05), inset 0 0 12px rgba(255,255,255,0.06)'
      : 'inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(255,255,255,0.35), inset 0 0 12px rgba(255,255,255,0.35)',
  };
  if (tint === 'primary') {
    glass.backgroundColor = undefined;
    glass.backgroundImage = colors.dark
      ? 'linear-gradient(180deg, rgba(88,152,120,0.9) 0%, rgba(60,122,94,0.88) 55%, rgba(48,104,78,0.92) 100%)'
      : 'linear-gradient(180deg, rgba(52,98,78,0.9) 0%, rgba(24,60,48,0.9) 55%, rgba(18,46,36,0.94) 100%)';
  }
  if (tint === 'danger') {
    glass.backgroundColor = undefined;
    glass.backgroundImage = colors.dark
      ? 'linear-gradient(180deg, rgba(232,108,96,0.92) 0%, rgba(204,80,70,0.9) 55%, rgba(176,62,54,0.94) 100%)'
      : 'linear-gradient(180deg, rgba(214,92,78,0.92) 0%, rgba(192,57,43,0.9) 55%, rgba(160,44,33,0.94) 100%)';
  }
  if (tint !== 'clear') {
    glass.boxShadow =
      'inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 0 rgba(255,255,255,0.1), inset 0 0 14px rgba(255,255,255,0.1)';
  }

  return (
    <View style={[styles.base, tint !== 'clear' && styles.primaryRim, style]}>
      <div style={glass} />
      {children}
    </View>
  );
}

// Soft shadow under floating glass. Put it on a wrapper with the same borderRadius.
export const glassShadow: ViewStyle = {
  boxShadow: '0 8px 24px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.08)',
};

const useStyles = makeStyles((colors) => ({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  primaryRim: { borderColor: 'rgba(255,255,255,0.16)' },
}));

// ---- Refraction (Chrome and Edge only) ----
// Only Chromium browsers accept an SVG filter inside backdrop-filter; in Safari and
// Firefox it would cancel the blur too, so they don't get it.
const FILTER_ID = 'liquid-glass-refraction';

function refracts() {
  return typeof navigator !== 'undefined' && 'userAgentData' in navigator;
}

// Adds the SVG filter to the page once. Soft, slow noise pushes the pixels behind the
// glass a few px sideways, so edges behind it wobble the way they do through real glass.
// Raise `scale` for a stronger bend, lower `baseFrequency` for smoother, wider waves.
function addRefractionFilter() {
  if (!refracts() || document.getElementById(FILTER_ID)) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `
    <filter id="${FILTER_ID}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="7" result="noise" />
      <feGaussianBlur in="noise" stdDeviation="3" result="softNoise" />
      <feDisplacementMap in="SourceGraphic" in2="softNoise" scale="18" xChannelSelector="R" yChannelSelector="G" />
    </filter>`;
  document.body.appendChild(svg);
}
