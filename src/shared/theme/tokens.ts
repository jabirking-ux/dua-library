export const COLORS = {
  light: {
    background: '#F6F7F5',
    surface: '#FFFFFF',
    surfaceElevated: '#F0F2EF',
    surfaceGlass: 'rgba(255, 255, 255, 0.86)',
    textPrimary: '#141A18',
    textSecondary: '#5A6661',
    textTertiary: '#8A9691',
    accent: '#1F6E5C',
    accentSoft: '#E6F2EE',
    border: '#E1E6E3',
    danger: '#C63D3D',
    dangerSoft: '#FCEAEA',
    favorite: '#D49A2A',
  },
  dark: {
    background: '#0B0F0E',
    surface: '#141A18',
    surfaceElevated: '#1C2421',
    surfaceGlass: 'rgba(20, 26, 24, 0.86)',
    textPrimary: '#F2F5F3',
    textSecondary: '#9BA8A3',
    textTertiary: '#6A7772',
    accent: '#4CA892',
    accentSoft: '#162E28',
    border: '#242E2B',
    danger: '#E06060',
    dangerSoft: '#331A1A',
    favorite: '#E5B24C',
  },
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const RADII = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  full: 9999,
} as const;

export const TYPOGRAPHY = {
  largeTitle: { fontSize: 30, fontWeight: '700' as const, letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: '600' as const, letterSpacing: -0.3 },
  headline: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  callout: { fontSize: 14, fontWeight: '500' as const },
  caption: { fontSize: 12, fontWeight: '500' as const, letterSpacing: 0.2 },
} as const;

export type ThemeColors = (typeof COLORS)['light'] | (typeof COLORS)['dark'];
