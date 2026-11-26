/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';

/** Brand is light-only — scheme helper always returns light. */
export function useTheme() {
  return Colors.light;
}
