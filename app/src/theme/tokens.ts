/**
 * Design tokens: the single source of truth for colors, spacing, radii and motion.
 * Values match the Phase 0 design prototype (design/prototype). `applyTheme` writes the
 * active theme to CSS variables, which Tailwind maps to utility classes in index.css.
 */

export type ThemeName = 'light' | 'dark' | 'aurora' | 'amoled';

export interface ThemeColors {
  bg: string;
  surface: string;
  surface2: string;
  sidebar: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentSoft: string;
  btn: string;
  onBtn: string;
  dot: string;
  shadow: string;
  ring: string;
  live: string;
  hl: string;
  hlText: string;
  ink: string;
}

const GRADIENT = 'linear-gradient(135deg, #7C5CFF 0%, #22D3EE 100%)';

export const themes: Record<ThemeName, ThemeColors> = {
  light: {
    bg: '#FAFAF9', surface: '#FFFFFF', surface2: '#F5F5F4', sidebar: '#F3F2EF',
    text: '#1C1917', muted: '#57534E', border: '#E7E5E4',
    accent: '#5B3DF5', accentSoft: 'rgba(107,78,255,.10)', btn: '#6B4EFF', onBtn: '#FFFFFF',
    dot: '#D6D3D1', shadow: '0 1px 2px rgba(28,25,23,.06), 0 8px 24px rgba(28,25,23,.08)',
    ring: '0 0 0 1px #6B4EFF, 0 0 0 4px rgba(107,78,255,.18)', live: '#15803D',
    hl: '#FEF08A', hlText: '#1C1917', ink: '#E11D48',
  },
  dark: {
    bg: '#0F1117', surface: '#171A23', surface2: '#1E2230', sidebar: '#13161F',
    text: '#E7E9EE', muted: '#A3ABBA', border: '#262B38',
    accent: '#A08CFF', accentSoft: 'rgba(160,140,255,.14)', btn: '#6B4EFF', onBtn: '#FFFFFF',
    dot: '#2A3040', shadow: '0 0 0 1px #262B38, 0 8px 24px rgba(0,0,0,.35)',
    ring: '0 0 0 1px #A08CFF, 0 0 0 4px rgba(160,140,255,.22)', live: '#4ADE80',
    hl: 'rgba(250,204,21,.30)', hlText: '#FDF6D8', ink: '#FB7185',
  },
  aurora: {
    bg: '#0A0C14', surface: '#111526', surface2: '#191E33', sidebar: 'rgba(17,21,38,.78)',
    text: '#ECEDF5', muted: '#A7ADC4', border: 'rgba(139,116,255,.22)',
    accent: '#A996FF', accentSoft: 'rgba(124,92,255,.18)', btn: GRADIENT, onBtn: '#05060A',
    dot: '#262C45', shadow: '0 0 0 1px rgba(139,116,255,.20), 0 12px 32px rgba(0,0,0,.45)',
    ring: '0 0 0 1px rgba(34,211,238,.75), 0 0 22px rgba(124,92,255,.45)', live: '#4ADE80',
    hl: 'rgba(34,211,238,.24)', hlText: '#E6FDFF', ink: '#22D3EE',
  },
  amoled: {
    bg: '#000000', surface: '#0B0B0F', surface2: '#141419', sidebar: '#050507',
    text: '#E7E9EE', muted: '#A1A1AA', border: '#1F1F27',
    accent: '#A08CFF', accentSoft: 'rgba(160,140,255,.14)', btn: '#6B4EFF', onBtn: '#FFFFFF',
    dot: '#1C1C24', shadow: '0 0 0 1px #1F1F27',
    ring: '0 0 0 1px #A08CFF, 0 0 0 4px rgba(160,140,255,.22)', live: '#4ADE80',
    hl: 'rgba(250,204,21,.30)', hlText: '#FDF6D8', ink: '#FB7185',
  },
};

export const gradient = GRADIENT;

/** 12 notebook colors that work on both light and dark backgrounds. */
export const notebookPalette = [
  '#7C5CFF', '#3B82F6', '#06B6D4', '#14B8A6', '#10B981', '#84CC16',
  '#F59E0B', '#F97316', '#F43F5E', '#EC4899', '#6366F1', '#64748B',
] as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48 } as const;
export const radius = { input: 6, card: 10, dialog: 16 } as const;
export const motion = { fast: 150, normal: 220 } as const;
export const fontSize = { xs: 12, sm: 14, base: 16, lg: 20, xl: 24, '2xl': 32 } as const;

const cssName = (key: string) => '--pn-' + key.replace(/[A-Z0-9]/g, (m) => '-' + m.toLowerCase());

/** Applies a theme to <html>: sets data-theme and one CSS variable per token. */
export function applyTheme(name: ThemeName, root: HTMLElement = document.documentElement): void {
  const t = themes[name];
  root.dataset.theme = name;
  for (const [key, value] of Object.entries(t)) root.style.setProperty(cssName(key), value);
  root.style.setProperty('--pn-grad', GRADIENT);
  root.style.colorScheme = name === 'light' ? 'light' : 'dark';
}
