import { AppText } from '@/components/AppText';
import { RevealWords } from '@/components/Reveal';
import { desktopLayout, useDesktopLayout } from '@/constants/theme';
import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<typeof AppText>, 'size' | 'weight'> & {
  level?: 1 | 2;
  mobileSize: number;
};

export function Heading({ level = 1, mobileSize, ...props }: Props) {
  const desktop = useDesktopLayout();
  const pageSize = mobileSize < 28 ? 27 : 32;
  // it comes in a word at a time (Reveal.tsx)
  return (
    <RevealWords
      {...props}
      accessibilityRole="header"
      aria-level={level}
      size={desktop ? (level === 1 ? desktopLayout.heading : desktopLayout.sectionHeading) : (level === 1 ? pageSize : 24)}
      weight="bold"
    />
  );
}
