import { AppText } from '@/components/AppText';
import type { TypeSize } from '@/constants/theme';
import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<typeof AppText>, 'size' | 'weight'> & {
  level?: 1 | 2; // 1 = the page title, 2 = a section heading
  size?: Extract<TypeSize, 'display' | 'heading'>; // default: display for level 1, heading for level 2
};

// Page titles and section headings, at the same size on phones and computers (theme.ts type scale).
export function Heading({ level = 1, size, ...props }: Props) {
  return (
    <AppText
      {...props}
      accessibilityRole="header"
      aria-level={level}
      size={size ?? (level === 1 ? 'display' : 'heading')}
      weight="bold"
    />
  );
}
