import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import {
  brandGradient,
  fontSize,
  nativeFontFamilies,
  palette,
  radius,
  semantic,
  spacing,
  type SemanticColors,
  type ThemeName,
} from '@komadeck/shared/tokens';

export type Theme = {
  name: ThemeName;
  colors: SemanticColors;
  palette: typeof palette;
  gradient: typeof brandGradient;
  fonts: typeof nativeFontFamilies;
  fontSize: typeof fontSize;
  radius: typeof radius;
  spacing: typeof spacing;
};

function buildTheme(name: ThemeName): Theme {
  return {
    name,
    colors: semantic[name],
    palette,
    gradient: brandGradient,
    fonts: nativeFontFamilies,
    fontSize,
    radius,
    spacing,
  };
}

const ThemeContext = createContext<Theme>(buildTheme('light'));

export function ThemeProvider({ children, forced }: { children: ReactNode; forced?: ThemeName }) {
  const scheme = useColorScheme();
  const name: ThemeName = forced ?? (scheme === 'dark' ? 'dark' : 'light');
  const theme = useMemo(() => buildTheme(name), [name]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
