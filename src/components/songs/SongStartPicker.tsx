import { useState } from 'react';
import { Pressable } from 'react-native';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { useColors } from '@/constants/theme';
import { previewStart } from '@/lib/songs';
import { StartEditor, timestamp } from './SongStartEditor';

type Props = { url: string; disabled: boolean; onOpen: () => void; onSave: (url: string) => void };

export function SongStartPicker({ url, disabled, onOpen, onSave }: Props) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => {
          onOpen();
          setOpen(true);
        }}
        style={{ alignSelf: 'flex-start', paddingVertical: 8 }}
      >
        <AppText size={14} weight="semibold" color={colors.forest}>Choose song start · {timestamp(previewStart(url))}</AppText>
      </Pressable>
      <BottomSheet visible={open} title="Choose song start" onClose={() => setOpen(false)}>
        {open && (
          <StartEditor url={url} onSave={(next) => {
            onSave(next);
            setOpen(false);
          }} />
        )}
      </BottomSheet>
    </>
  );
}
