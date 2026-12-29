// Colours, type and sizes, matched to the original convention site.
import { useWindowDimensions } from 'react-native';

export const C = {
  black: '#000000', slate: '#222C35', white: '#FFFFFF', ink: '#141414', nav: '#292929',
  soft: '#5C5C5C', fill: '#E5E5E5', line: '#D9D9D9', edge: '#737373', link: '#0960AB',
  purple: '#583F9A', bad: '#B3261E', pale: '#D5D5D8',
} as const;
export const F = { text: 'Inter400', semi: 'Inter600', bold: 'Inter700', heavy: 'Inter900', script: 'Kaushan400' };
export const MAX = 1170;

/** True when there is room for the menu bar and a sidebar. */
export const useWide = () => useWindowDimensions().width >= 940;
