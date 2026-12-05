import { Glass } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import { ComponentProps, ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type Props = Omit<ComponentProps<typeof Squishy>, 'glass' | 'squish' | 'style' | 'children'> & {
  tone?: 'primary' | 'plain' | 'danger'; // primary: dark green glass (white text); danger: red glass; plain: clear glass
  style?: StyleProp<ViewStyle>; // size and layout: height, padding, flex, flexDirection, gap...
  children: ReactNode;
};

// Every button in the app: a pill of liquid glass, like the Open / Focus switch and the tab bar.
// It feels like them too: under your finger it swells, lights up where you touch, leans toward
// wherever you drag, and wobbles back into shape when you let go (Squishy's glass mode).
//   primary: the main action (Lock in, Add friends, New plan, Join, Send): dark green glass
//   plain:   everything else (Decline, Show more, Cancel): clear glass with a soft shadow
export function PillButton({ tone = 'plain', style, children, ...rest }: Props) {
  const colors = useColors();
  const shadow: ViewStyle = {
    boxShadow:
      tone === 'primary'
        ? '0 4px 14px rgba(24,60,48,0.22), 0 1px 3px rgba(0,0,0,0.1)'
        : tone === 'danger'
          ? '0 4px 14px rgba(160,44,33,0.22), 0 1px 3px rgba(0,0,0,0.1)'
        : colors.dark
          ? '0 4px 14px rgba(0,0,0,0.35), 0 1px 3px rgba(0,0,0,0.2)'
          : '0 4px 14px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)',
  } as ViewStyle;
  return (
    <Squishy glass {...rest} style={[shadow, style, PILL]}>
      <Glass tint={tone === 'plain' ? 'clear' : tone} style={[StyleSheet.absoluteFill, PILL]}>
        <View />
      </Glass>
      {children}
    </Squishy>
  );
}

// fully round ends, whatever the height (and plain round corners, not squircle ones)
const PILL = { borderRadius: 999, cornerShape: 'round' } as ViewStyle;
