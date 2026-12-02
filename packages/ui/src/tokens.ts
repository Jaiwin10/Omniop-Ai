/**
 * Omniop colour tokens. `tokens.css` holds the same values as CSS variables (`--o-<kebab-name>`);
 * a test keeps both identical and checks WCAG contrast for every text and focus pairing.
 */
export type ThemeTokens = {
  bg: string;
  surface: string;
  surfaceRaised: string;
  /** A selected option in a segmented control: sits above its surfaceRaised track. */
  selected: string;
  line: string;
  lineStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentText: string;
  onAccent: string;
  focus: string;
  success: string;
  successText: string;
  warning: string;
  warningText: string;
  danger: string;
  dangerText: string;
  info: string;
  infoText: string;
};

export type ThemeName = 'dark' | 'light';

export const tokens: Record<ThemeName, ThemeTokens> = {
  dark: {
    bg: '#0A0A0B',
    surface: '#141416',
    surfaceRaised: '#1C1C1F',
    selected: '#2A2A2E',
    line: '#26262A',
    lineStrong: '#646469',
    text: '#EDEDEB',
    textMuted: '#A1A1A6',
    textFaint: '#808086',
    accent: '#3DF2A9',
    accentText: '#3DF2A9',
    onAccent: '#0A0A0B',
    focus: '#3DF2A9',
    success: '#3DF2A9',
    successText: '#3DF2A9',
    warning: '#F5C04A',
    warningText: '#F5C04A',
    danger: '#FF7A70',
    dangerText: '#FF7A70',
    info: '#8AB8FF',
    infoText: '#8AB8FF',
  },
  light: {
    bg: '#F7F7F4',
    surface: '#FFFFFF',
    surfaceRaised: '#EFEFEA',
    selected: '#FFFFFF',
    line: '#E3E3DE',
    lineStrong: '#838389',
    text: '#121214',
    textMuted: '#55555B',
    textFaint: '#6E6E74',
    accent: '#00A66B',
    accentText: '#00764C',
    onAccent: '#0A0A0B',
    focus: '#00764C',
    success: '#00A66B',
    successText: '#00764C',
    warning: '#E5A11A',
    warningText: '#7A5000',
    danger: '#D92D20',
    dangerText: '#B42318',
    info: '#2456D9',
    infoText: '#2456D9',
  },
};
