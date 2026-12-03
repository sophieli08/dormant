import { AppText } from '@/components/AppText';
import { desktopLayout, useDesktopLayout } from '@/constants/theme';
import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<typeof AppText>, 'size' | 'weight'> & {
  level?: 1 | 2;
  mobileSize: number;
};

export function Heading({ level = 1, mobileSize, ...props }: Props) {
  const desktop = useDesktopLayout();
  return (
    <AppText
      {...props}
      accessibilityRole="header"
      aria-level={level}
      size={desktop ? (level === 1 ? desktopLayout.heading : desktopLayout.sectionHeading) : mobileSize}
      weight="bold"
    />
  );
}
