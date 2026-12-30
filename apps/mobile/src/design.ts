// Colours, type and sizes, matched to the original convention site.
import { Platform, useWindowDimensions, type ViewStyle } from 'react-native';

export const C = {
  black: '#000000', slate: '#222C35', white: '#FFFFFF', ink: '#141414', nav: '#292929',
  soft: '#5C5C5C', fill: '#E5E5E5', line: '#DEDEE2', edge: '#737373', link: '#0960AB',
  purple: '#583F9A', bad: '#B3261E', pale: '#D5D5D8', wash: '#F6F6F8', gold: '#FFCB45', lilac: '#EFECF7',
} as const;
export const F = { text: 'Inter400', semi: 'Inter600', bold: 'Inter700', heavy: 'Inter900', script: 'Kaushan400' };
export const MAX = 1200;
/** Heights of the parts that stay at the top of the page while it scrolls. */
export const BAR = 56;
export const DAYBAR = 56;

/** True when there is room for the menu bar and a sidebar. */
export const useWide = () => useWindowDimensions().width >= 940;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A colour mixed into white. 0 is white, 1 is the colour itself. */
export const tint = (hex: string, amount: number) => `rgb(${channels(hex).map((c) => Math.round(255 + (c - 255) * amount)).join(',')})`;
/** Black or white, whichever is easier to read on this colour. */
export const inkOn = (hex: string) => {
  const [r, g, b] = channels(hex);
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? C.ink : C.white;
};

/** Keeps something in view while the page scrolls. Web only: other platforms ignore it. */
export const stick = (edge: { top?: number; left?: number; zIndex?: number }) =>
  (Platform.OS === 'web' ? { position: 'sticky', zIndex: 2, ...edge } : {}) as unknown as ViewStyle;

/** Runs a coloured band out to both edges of the window. Web only: phones already fill the screen. */
export const bleed = (color: string) =>
  (Platform.OS === 'web' ? { boxShadow: `0 0 0 100vmax ${color}`, clipPath: 'inset(0 -100vmax)' } : {}) as unknown as ViewStyle;

/** Names a view so the style sheet below can find it. Web only. */
export const ui = (name: string): object => (Platform.OS === 'web' ? { dataSet: { ui: name } } : {});

// Things only a browser has: hover, keyboard focus, printing and reduced motion.
export const SHEET = `
[data-ui~="row"], [data-ui~="lift"], [data-ui~="press"], [data-ui~="add"] { transition: background-color .15s, border-color .15s, box-shadow .15s, filter .15s; }
[data-ui~="row"]:hover { border-color: #8D8D96; box-shadow: 0 2px 8px rgba(20,20,30,.10); }
[data-ui~="row"]:hover [data-ui~="title"], [data-ui~="lift"]:hover [data-ui~="title"], [data-ui~="link"]:hover [data-ui~="title"], [data-ui~="text"]:hover { text-decoration: underline; text-underline-offset: 3px; }
[data-ui~="lift"]:hover { border-color: #8D8D96; box-shadow: 0 4px 16px rgba(20,20,30,.13); }
[data-ui~="press"]:hover { background-color: #EDEDF1; }
[data-ui~="solid"]:hover { filter: brightness(1.14); }
[data-ui~="dark"]:hover { background-color: rgba(255,255,255,.14); }
[data-ui~="add"]:hover { box-shadow: 0 0 0 4px rgba(20,20,20,.14); }
[data-ui~="script"] { text-shadow: 2px 0 #fff, -2px 0 #fff, 0 2px #fff, 0 -2px #fff, 1.5px 1.5px #fff, -1.5px 1.5px #fff, 1.5px -1.5px #fff, -1.5px -1.5px #fff; }
[data-ui~="pictureleft"] [style*="background-image"] { background-position: 24px center; }
[data-ui~="day"] { scroll-margin-top: ${BAR}px; }
[data-ui~="balance"] { text-wrap: balance; }
[data-ui~="thin"] { scrollbar-width: thin; }
[data-ui~="nobar"] { scrollbar-width: none; }
[data-ui~="printonly"] { display: none; }
a:focus-visible, button:focus-visible, [role]:focus-visible, [tabindex="0"]:focus-visible { outline: 3px solid ${C.link}; outline-offset: 2px; }
#topbar :focus-visible, #foot :focus-visible, [data-ui~="onblack"] :focus-visible { outline-color: ${C.gold}; }
input:focus, textarea:focus { outline: 2px solid ${C.link}; outline-offset: 0; }
@media (prefers-reduced-motion: reduce) { * { animation-duration: .01ms !important; transition-duration: .01ms !important; scroll-behavior: auto !important; } }
@media print {
  html, body, #root, #root div:has(#page), #page, #page > div { overflow: visible !important; height: auto !important; max-height: none !important; display: block !important; }
  #topbar, #nav, #side, #foot, #banner, #notice, [data-ui~="add"], [data-ui~="noprint"], [data-ui~="screen"] { display: none !important; }
  [data-ui~="printonly"] { display: block !important; }
  [data-ui~="row"] { break-inside: avoid; box-shadow: none !important; }
  [data-ui~="day"] { break-before: auto; }
  #page [data-ui~="sticky"] { position: static !important; }
  html, body, #root, #root div:has(#page), #page, #page > div { background: #fff !important; }
  #panel { margin-top: 0 !important; }
  * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;
