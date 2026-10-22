/**
 * Brand colors for The Foodie's Lounge — light theme only.
 */

import '@/global.css';

import { Platform } from 'react-native';

const brand = {
  text: '#2B1A15',
  background: '#FFFCF7',
  backgroundElement: '#F5EDE4',
  backgroundSelected: '#E9DED5',
  textSecondary: '#806D63',
  primary: '#3A2018',
  accent: '#D9A51C',
  success: '#4D8A35',
  alert: '#D9362B',
  card: '#FFFFFF',
  border: '#E9DED5',
} as const;

export const Colors = {
  light: brand,
  /** Mirror light so nothing resolves to a dark UI */
  dark: brand,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
