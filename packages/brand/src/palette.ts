/** Omniop brand colours (A · Focus). The design tokens in @omniop/ui build on these values. */
export const BRAND = {
  dark: {
    background: '#0A0A0B',
    surface: '#141416',
    foreground: '#EDEDEB',
    accent: '#3DF2A9',
    accentText: '#3DF2A9',
  },
  light: {
    background: '#F7F7F4',
    surface: '#FFFFFF',
    foreground: '#121214',
    accent: '#00A66B',
    accentText: '#00764C',
  },
} as const;

export type BrandTheme = keyof typeof BRAND;
