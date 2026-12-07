import { useAppSelector } from '@/store/hooks';
import { darkPalette, lightPalette, ThemePalette } from './tokens';

export function useTheme(): ThemePalette {
  const mode = useAppSelector((s) => s.ui.theme);
  return mode === 'light' ? lightPalette : darkPalette;
}
