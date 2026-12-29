// Colours, type and sizes for the whole app. The academy's own colours go here later.
import { useWindowDimensions } from 'react-native';

export const C = {
  blue: '#1D37B8',
  night: '#11206B',
  ink: '#10163A',
  soft: '#535A7D',
  line: '#DFE2EE',
  white: '#FFFFFF',
  sun: '#FFC233',
} as const;

// One loaded font file per weight, so phones and browsers draw the same thing.
export const F = { text: 'Schibsted400', medium: 'Schibsted500', bold: 'Schibsted700', heavy: 'Schibsted800' };

export const MAX = 1120;

/** Room for the top menu and two columns, or a phone with tabs at the bottom. */
export function useWide() {
  return useWindowDimensions().width >= 760;
}
