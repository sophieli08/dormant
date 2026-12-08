import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { AppText } from './AppText';
import { GlassSwitch } from './GlassSwitch';
import { PillButton } from './PillButton';
import { updateSettings, useSettings } from '@/lib/settings';

export function BryanPalettePicker() {
  const [open, setOpen] = useState(false);
  const { bryanPaletteLight, bryanPaletteDark } = useSettings();
  return (
    <>
      <PillButton accessibilityRole="button" onPress={() => setOpen(true)} style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
        <AppText weight="semibold" size={14}>Color scheme</AppText>
      </PillButton>
      <BottomSheet visible={open} title="Color scheme" onClose={() => setOpen(false)}>
        <View style={{ gap: 16 }}>
          <AppText>Use black and white with green accents in these modes.</AppText>
          {(['light', 'dark'] as const).map((mode) => {
            const light = mode === 'light';
            const label = light ? 'Light mode' : 'Dark mode';
            return (
              <View key={mode} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
                <AppText weight="semibold">{label}</AppText>
                <GlassSwitch value={!!(light ? bryanPaletteLight : bryanPaletteDark)} accessibilityLabel={label}
                  onValueChange={(on) => updateSettings(light ? { bryanPaletteLight: on } : { bryanPaletteDark: on })} />
              </View>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}
