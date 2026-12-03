import type { Option } from '@/components/OptionSheet';
import type { AppearanceSetting } from './settings';

// The choices shown in each settings sheet (Profile, and the Friends tab banner)

// Focus & break length, saved as "25/5"
export const FOCUS_OPTIONS: Option<string>[] = [
  { value: '25/5', label: '25 min focus · 5 min break', sub: 'Classic Pomodoro' },
  { value: '50/10', label: '50 min focus · 10 min break', sub: 'Longer stretches' },
  { value: '90/20', label: '90 min focus · 20 min break', sub: 'Deep work' },
  { value: '15/3', label: '15 min focus · 3 min break', sub: 'Short bursts for getting started' },
];

export const VISIBILITY_OPTIONS: Option<boolean>[] = [
  { value: true, label: 'Friends', sub: 'Your friends see where you’re studying right now' },
  { value: false, label: 'Only me', sub: 'Friends still see your finished sessions, not where you are' },
];

export const APPEARANCE_OPTIONS: Option<AppearanceSetting>[] = [
  { value: 'system', label: 'System', sub: 'Match your phone’s Light / Dark setting' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export const TIMELAPSE_OPTIONS: Option<boolean>[] = [
  { value: true, label: 'On', sub: 'Records when you lock in. Leaving dormant pauses your session until you’re back.' },
  { value: false, label: 'Off', sub: 'No timelapse. Your session keeps going if you leave dormant.' },
];

// Which spot Home's Lock in card starts on
export const SUGGEST_OPTIONS: Option<'default' | 'nearest'>[] = [
  { value: 'nearest', label: 'Nearest spot', sub: 'Use your location to pick the spot you’re at' },
  { value: 'default', label: 'Default spot', sub: 'Always start on the spot you set below' },
];

export function labelOf<T>(options: Option<T>[], value: T) {
  return options.find((o) => o.value === value)?.label ?? '';
}
