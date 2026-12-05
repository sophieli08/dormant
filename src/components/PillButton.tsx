import { Squishy } from '@/components/Squishy';
import { makeStyles } from '@/constants/theme';
import { ComponentProps, ReactNode } from 'react';
import { StyleProp, ViewStyle } from 'react-native';

type Props = Omit<ComponentProps<typeof Squishy>, 'glass' | 'style' | 'children'> & {
  tone?: 'primary' | 'plain' | 'danger'; // primary: dark green (white text); danger: red; plain: a light tint
  style?: StyleProp<ViewStyle>; // size and layout: height, padding, flex, flexDirection, gap...
  children: ReactNode;
};

// Every button in the app: a pill of solid color that squishes when you press it, like the
// buttons around it (no glass, no rim).
//   primary: the main action (Lock in, Add friends, New plan, Join, Send): dark green
//   danger:  deleting or ending something: red
//   plain:   everything else (Decline, Show more, Cancel): a light tint
export function PillButton({ tone = 'plain', style, children, squish = 0.94, ...rest }: Props) {
  const styles = useStyles();
  return (
    <Squishy squish={squish} {...rest} style={[styles.pill, styles[tone], style]}>
      {children}
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  // fully round ends, whatever the height (and plain round corners, not squircle ones)
  pill: { borderRadius: 999, cornerShape: 'round', overflow: 'hidden' } as ViewStyle,
  primary: { backgroundColor: colors.primary },
  danger: { backgroundColor: colors.error },
  plain: { backgroundColor: colors.ink(0.07) },
}));
