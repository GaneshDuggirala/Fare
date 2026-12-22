/**
 * RidePilot design tokens — Swiss / International Typographic Style.
 * 4 pt spacing grid, 20 pt page margins, 12 pt gutters, hairline rules instead of boxes,
 * one accent (electric lime) and strict typographic hierarchy.
 */
export interface Palette {
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  surface2: string;
  line: string;
  lineStrong: string;
  text: string;
  muted: string;
  dim: string;
  accent: string;
  accentInk: string;
  /** accent usable as text colour on this background */
  accentText: string;
  success: string;
  warn: string;
  error: string;
  scrim: string;
}

export const dark: Palette = {
  mode: 'dark',
  bg: '#0B0B0C',
  surface: '#141416',
  surface2: '#1C1C1F',
  line: '#26262A',
  lineStrong: '#3A3A40',
  text: '#F2F2EE',
  muted: '#9A9AA2',
  dim: '#62626A',
  accent: '#C6F432',
  accentInk: '#0B0B0C',
  accentText: '#C6F432',
  success: '#4CC38A',
  warn: '#F5A524',
  error: '#E5534B',
  scrim: 'rgba(0,0,0,0.62)',
};

export const light: Palette = {
  mode: 'light',
  bg: '#F4F4EF',
  surface: '#FFFFFF',
  surface2: '#ECECE6',
  line: '#DEDED6',
  lineStrong: '#BDBDB3',
  text: '#0B0B0C',
  muted: '#5F5F68',
  dim: '#92929A',
  accent: '#B9E21E',
  accentInk: '#0B0B0C',
  accentText: '#4B6A00',
  success: '#1E8E5A',
  warn: '#B86E00',
  error: '#C23B33',
  scrim: 'rgba(11,11,12,0.45)',
};

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export const MARGIN = 20;
export const GUTTER = 12;
export const radius = { none: 0, xs: 2, sm: 6, md: 10, pill: 999 } as const;
export const elevation = {
  none: { elevation: 0 },
  sheet: { elevation: 16, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } },
} as const;

export const font = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  black: 'Inter-ExtraBold',
} as const;

export type TextVariant = 'display' | 'title' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'label' | 'num' | 'numSm';

export const type: Record<TextVariant, { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing: number; textTransform?: 'uppercase' }> = {
  display: { fontFamily: font.black, fontSize: 56, lineHeight: 58, letterSpacing: -2.4 },
  title: { fontFamily: font.bold, fontSize: 40, lineHeight: 42, letterSpacing: -1.6 },
  h1: { fontFamily: font.bold, fontSize: 30, lineHeight: 34, letterSpacing: -1 },
  h2: { fontFamily: font.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.5 },
  h3: { fontFamily: font.semibold, fontSize: 17, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  bodyStrong: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, letterSpacing: 0.05 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  label: { fontFamily: font.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 1.3, textTransform: 'uppercase' },
  num: { fontFamily: font.bold, fontSize: 28, lineHeight: 32, letterSpacing: -1 },
  numSm: { fontFamily: font.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
};

export const motion = { fast: 160, base: 260, slow: 420 } as const;
export const HIT = 48;
