import { AppText } from '@/components/AppText';
import { Glass } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import type { Lens } from '@/lib/lenses';

type Props = { options: Lens[]; value: string; onChange: (id: string) => void; size?: number };

// "0.5×  1×  3×" in a pill of liquid glass, like the iPhone camera. The chosen lens is filled in.
export function LensPicker({ options, value, onChange, size = 36 }: Props) {
  const colors = useColors();
  if (options.length === 0) return null;
  return (
    <Glass style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: size / 2 + 4 }}>
      {options.map((lens) => {
        const chosen = lens.id === value;
        return (
          <Squishy
            key={lens.id}
            squish={0.82}
            onPress={() => onChange(lens.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={`${lens.label} lens`}
            style={{ minWidth: size, height: size, paddingHorizontal: 6, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: chosen ? colors.forest : 'transparent' }}
          >
            <AppText weight="bold" size={14} color={chosen ? colors.cream : colors.forest}>
              {lens.label}
            </AppText>
          </Squishy>
        );
      })}
    </Glass>
  );
}

