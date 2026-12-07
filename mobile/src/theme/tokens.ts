export type ThemeMode = 'dark' | 'light';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryBright: string;
  primarySoft: string;
  success: string;
  warning: string;
  danger: string;
  tabBarBg: string;
  overlay: string;
  white: string;
}

export const darkPalette: ThemePalette = {
  mode: 'dark',
  bg: '#09090B',
  surface: '#121215',
  surfaceElevated: '#18181B',
  surfaceMuted: '#27272A',
  border: '#27272A',
  text: '#FAFAFA',
  textSecondary: '#D4D4D8',
  textMuted: '#A1A1AA',
  primary: '#DC2626',
  primaryBright: '#EF4444',
  primarySoft: 'rgba(220, 38, 38, 0.16)',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  tabBarBg: '#0E0E11',
  overlay: 'rgba(9, 9, 11, 0.82)',
  white: '#FFFFFF',
};

export const lightPalette: ThemePalette = {
  mode: 'light',
  bg: '#FAFAFA',
  surface: '#FFFFFF',
  surfaceElevated: '#F4F4F5',
  surfaceMuted: '#E4E4E7',
  border: '#E4E4E7',
  text: '#09090B',
  textSecondary: '#3F3F46',
  textMuted: '#71717A',
  primary: '#DC2626',
  primaryBright: '#EF4444',
  primarySoft: 'rgba(220, 38, 38, 0.1)',
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
  tabBarBg: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.65)',
  white: '#FFFFFF',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 999,
} as const;
