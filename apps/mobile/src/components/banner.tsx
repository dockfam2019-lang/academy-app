// The event banner: the organizer's own picture, or one drawn from the event's words.
// `Banner` is the big one on the About page. `BannerStrip` is the slim one everywhere else.
import type { EventView } from '@academy/shared';
import { type ReactNode, useState } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Go, T } from '@/components/ui';
import { Torch } from '@/components/torch';
import { C, ui, useWide } from '@/design';
import { dateRange } from '@/components/words';

type Event = EventView['event'];

/** Roughly how wide a line of heavy capitals is, for letters 1 pixel tall. */
const widthOf = (text: string) =>
  [...text].reduce((sum, c) => sum + (c === ' ' ? 0.22 : /[I.,:;'’!|1]/.test(c) ? 0.36 : /[JLFE]/.test(c) ? 0.6 : /[MW]/.test(c) ? 0.94 : 0.7), 0);

/** Splits a title over a number of lines of about the same width. */
function split(title: string, lines: number) {
  const words = title.split(/\s+/);
  const goal = widthOf(title) / lines;
  const out: string[] = [];
  for (const word of words) {
    const last = out.at(-1);
    if (last !== undefined && (widthOf(`${last} ${word}`) <= goal * 1.12 || out.length === lines)) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** The biggest letters that fit in a space, on as few lines as that takes. */
function fit(title: string, width: number, height: number) {
  let best = { size: 0, lines: [title] };
  for (const count of [1, 2, 3, 4, 5, 6, 7]) {
    const lines = split(title, count);
    const size = Math.min(width / Math.max(...lines.map(widthOf)), height / (lines.length * 0.9 + 0.4));
    if (size > best.size * 1.15) best = { size, lines };
  }
  return best;
}

/** Where the torch goes: the I of LIGHT if that word is there, otherwise the first I. */
function torchAt(title: string) {
  const light = title.indexOf('LIGHT');
  return light >= 0 ? light + 1 : title.indexOf('I');
}

/** The title in pale capitals with a torch for one of the letters. */
function Letters({ lines, size }: { lines: string[]; size: number }) {
  let before = 0;
  const at = torchAt(lines.join(' '));
  const letters = (text: string) => <T weight="heavy" color={C.pale} size={size} numberOfLines={1} style={{ lineHeight: Math.round(size), letterSpacing: -size * 0.03 }}>{text}</T>;
  return lines.map((line, i) => {
    const spot = at - before;
    before += line.length + 1;
    const here = at >= 0 && spot >= 0 && spot < line.length;
    return (
      <View key={i} style={[s.row, { height: size * 0.9, zIndex: here ? 1 : 0 }]}>
        {here ? <>{letters(line.slice(0, spot))}<TorchLetter size={size} />{letters(line.slice(spot + 1))}</> : letters(line)}
      </View>
    );
  });
}
const TorchLetter = ({ size }: { size: number }) => (
  <View style={{ width: size * 0.36, height: size }}>
    <View style={{ position: 'absolute', left: -size * 0.035, top: -size * 0.36 }}><Torch height={size * 1.26} /></View>
  </View>
);

const words = (event: Event) => (event.bannerTitle || event.name).toUpperCase();
const spoken = (event: Event) => [event.bannerTitle || event.name, event.bannerScript].filter(Boolean).join('. ');

/** The organizer's picture, or the drawing if there is none or it does not load. */
function Picture({ event, resizeMode, children }: { event: Event; resizeMode: 'cover' | 'contain'; children: ReactNode }) {
  const [broken, setBroken] = useState('');
  if (!event.bannerUrl || broken === event.bannerUrl) return children;
  return <Image source={{ uri: event.bannerUrl }} style={StyleSheet.absoluteFill} resizeMode={resizeMode} onError={() => setBroken(event.bannerUrl)} />;
}

export function Banner({ event }: { event: Event }) {
  const [width, setWidth] = useState(0);
  const height = Math.max(190, Math.min(372, width * 0.32));
  const { size, lines } = fit(words(event), width * 0.9, height * 0.88);
  const script = Math.min(Math.max(size * 0.37, width * 0.045), width * 0.058, (width * 0.8) / Math.max(1, event.bannerScript.length * 0.4));
  return (
    <View accessibilityRole="image" accessibilityLabel={spoken(event)} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[s.box, { height }]}>
      {width > 0 && (
        <Picture event={event} resizeMode="cover">
          <View style={[s.center, { marginTop: size * 0.19 }]}>
            <Letters lines={lines} size={size} />
            {event.bannerScript !== '' && <T {...ui('script')} weight="script" size={script} color={C.black} style={[s.script, { marginTop: -Math.min(script * 0.95, size * 0.34) }]}>{event.bannerScript}</T>}
          </View>
        </Picture>
      )}
    </View>
  );
}

export function BannerStrip({ event }: { event: Event }) {
  const wide = useWide();
  const page = Math.min(useWindowDimensions().width, 1170);
  // On a wide page the title, the script and the dates share one line.
  const room = wide ? page * 0.36 : page * 0.86;
  const { size, lines } = fit(words(event), room, wide ? 70 : 62);
  const tiny = size < 20; // a very long name is easier to read as plain text
  const script = wide ? Math.min(27, (page * 0.38) / Math.max(1, event.bannerScript.length * 0.42)) : Math.min(22, (page * 0.84) / Math.max(1, event.bannerScript.length * 0.42));
  return (
    <Go href="/" look={wide ? 'pictureleft' : undefined} label={`${spoken(event)}. Home`} style={[s.strip, wide ? s.stripWide : s.stripLow]}>
      <Picture event={event} resizeMode="contain">
        <View style={wide ? s.lockup : s.center}>
          {tiny ? <T weight="bold" size={wide ? 20 : 17} numberOfLines={2} style={{ maxWidth: room, lineHeight: 24 }}>{event.name}</T>
            : <View style={{ marginTop: size * 0.26 }}><Letters lines={lines} size={size} /></View>}
          {event.bannerScript !== '' && (
            <T {...ui('script')} weight="script" size={script} numberOfLines={1} color={C.black} style={wide ? s.scriptBeside : [s.script, { marginTop: tiny ? 0 : -script * 0.7 }]}>{event.bannerScript}</T>
          )}
        </View>
      </Picture>
      {wide && (
        <View style={s.facts}>
          <T size={14} weight="semi">{dateRange(event, true)}</T>
          {event.location !== '' && <T size={14} color={C.soft} numberOfLines={1}>{event.location}</T>}
        </View>
      )}
    </Go>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  script: { transform: [{ rotate: '-3deg' }], textAlign: 'center', zIndex: 2 },
  strip: { backgroundColor: C.white, overflow: 'hidden', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  stripWide: { height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 24, paddingHorizontal: 24 },
  stripLow: { height: 92, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 22, flexShrink: 1, minWidth: 0 },
  scriptBeside: { transform: [{ rotate: '-2deg' }], flexShrink: 1 },
  facts: { marginLeft: 'auto', alignItems: 'flex-end', flexShrink: 0, maxWidth: 300 },
});
