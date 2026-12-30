// Small line icons for the website, drawn on a 24 by 24 square.
import type { IconName } from '@/components/icon-names';

const LINES: Record<IconName, string> = {
  print: 'M7 8V3h10v5 M7 17H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-3 M7 14h10v7H7z',
  calendar: 'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M3 10h18 M8 2.5V7 M16 2.5V7',
  share: 'M12 15V3 M7.5 7L12 2.5 16.5 7 M5 11v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9',
  qr: 'M3.5 3.5h6v6h-6z M14.5 3.5h6v6h-6z M3.5 14.5h6v6h-6z M14.5 14.5h2v2h-2z M20.5 14.5v2 M14.5 20.5h2 M20.5 20.5h-.01 M18.5 18.5h-.01',
  menu: 'M3.5 6.5h17 M3.5 12h17 M3.5 17.5h17',
  filter: 'M3.5 6h17 M7 12h10 M10.5 18h3',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z M15.5 15.5L21 21',
  close: 'M5.5 5.5l13 13 M18.5 5.5l-13 13',
  down: 'M6 9.5l6 6 6-6',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  pin: 'M12 21.5s7-6.6 7-12a7 7 0 0 0-14 0c0 5.4 7 12 7 12z M12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z M12 7.5V12l3 2',
  person: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M4 21c.5-4 3.5-6 8-6s7.5 2 8 6',
  people: 'M9 5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z M2.5 20c.4-3.5 2.8-5 6.5-5s6.1 1.5 6.5 5 M16 5.3a3.5 3.5 0 0 1 0 6.4 M18 15.3c2 .7 3.2 2.2 3.5 4.7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14 M5 12h14',
  tag: 'M3.5 4.5v7l9 9 8-8-9-9h-7a1 1 0 0 0-1 1z M8 8h-.01',
  expand: 'M14 4h6v6 M10 20H4v-6 M20 4l-7 7 M4 20l7-7',
  link: 'M8 16L18 6 M9 6h9v9',
  lock: 'M6 10.5h12a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8.5a1 1 0 0 1 1-1z M8 10.5V7.5a4 4 0 0 1 8 0v3',
  book: 'M12 6.5C10 5 7 4.5 3.5 4.5v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14C17 4.5 14 5 12 6.5z M12 6.5v14',
};

export const Icon = ({ name, size = 20, color = '#292929' }: { name: IconName; size?: number; color?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, display: 'block' }}>
    <path d={LINES[name]} />
  </svg>
);
