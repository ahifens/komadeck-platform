import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { brandName, komaMarkSvg } from '@komadeck/shared/brand';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** Lockup de KomaDeck: isotipo + "Koma" (tinta) + "Deck" (rosa). */
export function Logo({ size = 40, showName = true }: { size?: number; showName?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={brandName.full}
    >
      <SvgXml xml={komaMarkSvg('color')} width={size} height={size} />
      {showName ? (
        <Text style={{ fontFamily: t.fonts.brand, fontSize: size * 0.55, letterSpacing: -0.5 }}>
          {brandName.first}
          <Text
            style={{ fontFamily: t.fonts.brand, fontSize: size * 0.55 }}
            color={t.colors.accentText}
          >
            {brandName.second}
          </Text>
        </Text>
      ) : null}
    </View>
  );
}
