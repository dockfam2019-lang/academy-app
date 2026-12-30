// Small icons for the iPhone app, from Apple's own set. The website draws its
// own: see icons.web.tsx. Both files must know the same names.
import { SymbolView, type SFSymbol } from 'expo-symbols';

import type { IconName } from '@/components/icon-names';

const APPLE: Record<IconName, SFSymbol> = {
  print: 'printer', calendar: 'calendar', share: 'square.and.arrow.up', qr: 'qrcode', menu: 'line.3.horizontal', filter: 'line.3.horizontal.decrease',
  search: 'magnifyingglass', close: 'xmark', down: 'chevron.down', left: 'chevron.left', right: 'chevron.right', pin: 'mappin.and.ellipse', clock: 'clock',
  person: 'person', people: 'person.2', check: 'checkmark', plus: 'plus', tag: 'tag', expand: 'arrow.up.left.and.arrow.down.right', link: 'arrow.up.right', lock: 'lock', book: 'book',
};
export const Icon = ({ name, size = 20, color = '#292929' }: { name: IconName; size?: number; color?: string }) => (
  <SymbolView name={APPLE[name]} size={size} tintColor={color} />
);
