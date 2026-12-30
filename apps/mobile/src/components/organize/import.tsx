// Bringing in a spreadsheet: choose a file, look at what will happen, then save.
import { type ComponentRef, createElement, type ReactNode, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { C, useWide } from '@/design';
import { type Kind, KINDS, toCsv } from '@/lib/records';
import { useEvent } from '@/lib/store';

import { exportFile, HELP, type Issue, type Plan, planImport, template } from './import-plan';
import { Btn, Head, Icon, Input, isWeb, Note, Panel, Row, Txt, W } from './kit';
import { explain, useSaver, useWork } from './work';

type ImportKind = Plan['kind'];
type Job = { kind: Kind; id: string; name: string; data: unknown; row?: number };
type Step =
  | { at: 'choose'; problem?: string }
  | { at: 'look'; file: string; plan: Plan }
  | { at: 'save'; jobs: Job[]; done: number }
  | { at: 'stopped'; jobs: Job[]; done: number; problem: string }
  | { at: 'done'; jobs: Job[] };

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([`﻿${content}`], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The words in a file. Older Excel versions do not save as UTF-8. */
async function readFile(file: File): Promise<{ text: string } | { problem: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b; // how .xlsx and .numbers files begin
  if (zipped || /\.(xlsx?|numbers|ods|pdf|docx?)$/i.test(file.name)) {
    return { problem: `"${file.name}" has to be saved in a simpler format first. In Excel choose File, Save As, "CSV UTF-8". In Google Sheets choose File, Download, "Comma Separated Values". Then choose that file here.` };
  }
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }; } catch { return { text: new TextDecoder('windows-1252').decode(bytes) }; }
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const many = (kind: Kind) => (kind === 'person' ? 'people' : `${KINDS[kind].one}s`);
/** "3 venues, 12 people and 130 sessions" */
function describe(jobs: Job[]) {
  const parts = (['type', 'venue', 'person', 'sponsor', 'exhibitor', 'session'] as const).flatMap((k) => { const n = jobs.filter((j) => j.kind === k).length; return n ? [count(n, KINDS[k].one, many(k))] : []; });
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? 'Nothing');
}

export function Import({ kind, names }: { kind: ImportKind; names: boolean }) {
  const view = useEvent();
  const wide = useWide();
  const { go, setUnsaved } = useWork();
  const { put, reload } = useSaver();
  const [step, setStep] = useState<Step>({ at: 'choose' });
  const [list, setList] = useState('');
  const stop = useRef(false);
  const things = many(kind);
  const rowName = (row: number) => (names ? `Line ${row - 1}` : `Row ${row}`); // in a pasted list there is no row with column names

  function look(file: string, text: string) {
    const plan = planImport(kind, text, view);
    setStep('problem' in plan ? { at: 'choose', problem: plan.problem } : { at: 'look', file, plan });
  }
  async function take(file: File) {
    const read = await readFile(file);
    if ('problem' in read) setStep({ at: 'choose', problem: read.problem });
    else look(file.name, read.text);
  }

  async function run(jobs: Job[], from: number) {
    stop.current = false;
    setUnsaved(true); // leaving now asks first
    for (let done = from; done < jobs.length; done += 1) {
      setStep({ at: 'save', jobs, done });
      const job = jobs[done];
      let result = stop.current ? ({ ok: false, error: 'STOPPED' } as const) : await put(job.kind, job.id, job.data);
      // Saving the same thing twice changes nothing, so one more try is safe.
      if (!result.ok && result.error === 'NO_ANSWER') result = await put(job.kind, job.id, job.data);
      if (!result.ok) {
        setUnsaved(false);
        setStep({ at: 'stopped', jobs, done, problem: result.error === 'STOPPED' ? 'You stopped it.' : `${job.row ? `Row ${job.row}, ` : ''}"${job.name}": ${explain(result)}` });
        return reload();
      }
    }
    setUnsaved(false);
    await reload();
    setStep({ at: 'done', jobs });
  }
  const jobsOf = (plan: Plan): Job[] => [
    ...plan.extras.map((x) => ({ kind: x.kind, id: x.id, name: x.name, data: x.data })),
    ...plan.rows.filter((r) => r.state !== 'same').map((r) => ({ kind, id: r.id, name: r.name, data: r.data, row: r.row })),
  ];

  const again = <Btn title="Choose another file" onPress={() => setStep({ at: 'choose' })} />;
  let body: ReactNode;
  if (step.at === 'choose') {
    body = names ? (
      <View style={s.column}>
        {step.problem && <Note tone="bad">{step.problem}</Note>}
        <Row label={`Names, one on each line`} note={kind === 'person' ? 'A prefix and a class year may go with the name: Mrs. Ann Lee (\'07)' : undefined}>
          <Input label="Names" multiline autoFocus value={list} onChangeText={setList} placeholder={kind === 'person' ? 'Ann Lee\nSam Roe' : 'Library\nGym\nRoom 4'} style={s.names} />
        </Row>
        <View><Btn title="Look at the list first" look="main" disabled={!list.trim()} onPress={() => look('Your list', toCsv([['Name'], ...list.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => [x])]))} /></View>
      </View>
    ) : (
      <View style={s.column}>
        {step.problem && <Note tone="bad">{step.problem}</Note>}
        <DropArea onFile={take} />
        <Panel style={s.help}>
          <View style={[s.helpTop, !wide && s.stack]}>
            <View style={wide && s.grow}><Txt weight="bold" size={15}>Start from the template</Txt><Txt size={13} color={W.soft}>{`A blank sheet with the right column names. Put one ${KINDS[kind].one} on each row.`}</Txt></View>
            <Btn title="Download the blank template" icon="download" onPress={() => download(`${things}-template.csv`, template(kind))} />
          </View>
          {kind === 'session' && HELP.map((c) => <View key={c.key} style={s.helpRow}><Txt size={13} weight="semi" style={s.helpName}>{c.head}</Txt><Txt size={13} color={W.soft} style={s.grow}>{c.help}</Txt></View>)}
        </Panel>
        <Panel style={s.help}>
          <View style={[s.helpTop, !wide && s.stack]}>
            <View style={wide && s.grow}><Txt weight="bold" size={15}>{`Change many ${things} at once`}</Txt><Txt size={13} color={W.soft}>Download what is here now, change it in your spreadsheet, and bring it back. Keep the Id column as it is.</Txt></View>
            <Btn title={`Download all ${things}`} icon="download" onPress={() => download(`${things}.csv`, exportFile(kind, view))} />
          </View>
        </Panel>
      </View>
    );
  } else if (step.at === 'look') {
    const { plan, file } = step;
    const jobs = jobsOf(plan);
    const badRows = new Set(plan.problems.map((p) => p.row)).size;
    const [fresh, changed, same] = (['new', 'changed', 'same'] as const).map((state) => plan.rows.filter((r) => r.state === state).length);
    const save = fresh + changed;
    body = (
      <View style={s.column}>
        <Txt color={W.soft}><Txt weight="semi">{file}</Txt>{'  '}Nothing has been saved yet. This is what will happen.</Txt>
        <Panel style={[s.sums, !wide && s.sumsLow]}>
          <Sum n={fresh} text={`new ${fresh === 1 ? KINDS[kind].one : things}`} />
          <Sum n={changed} text="will be changed" />
          <Sum n={same} text="already the same" />
          <Sum n={badRows} text={badRows === 1 ? 'row to fix' : 'rows to fix'} bad={badRows > 0} />
        </Panel>
        {plan.problems.length > 0 && <Issues title={names ? 'Fix these lines' : `Fix ${count(badRows, 'row')} in your spreadsheet`} tone="bad" rowName={rowName} issues={plan.problems} />}
        {(['venue', 'person'] as const).map((k) => { const made = plan.extras.filter((x) => x.kind === k); return made.length > 0 && kind === 'session' && (
          <View key={k} style={s.block}>
            <Txt weight="bold">{`${count(made.length, `new ${KINDS[k].one}`, `new ${many(k)}`)} will be added`}</Txt>
            <Txt size={13} color={W.soft}>Look for a name that is only spelled differently from one you already have.</Txt>
            <View style={s.chips}>{made.map((x) => <View key={x.id} style={s.chip}><Txt size={13}>{x.name}</Txt></View>)}</View>
          </View>
        ); })}
        {plan.subtypes.length > 0 && <View style={s.block}><Txt weight="bold">{`${count(plan.subtypes.length, 'new subtype')} will be added`}</Txt><View style={s.chips}>{plan.subtypes.map((x) => <View key={x} style={s.chip}><Txt size={13}>{x}</Txt></View>)}</View></View>}
        {plan.warnings.length > 0 && <Issues title="Worth a look" tone="warn" rowName={rowName} issues={plan.warnings} />}
        {save > 0 && (
          <View style={s.block}>
            <Txt weight="bold">{`${count(save, KINDS[kind].one, things)} to save`}</Txt>
            <Panel>
              {plan.rows.filter((r) => r.state !== 'same').slice(0, 300).map((r) => (
                <View key={r.row} style={[s.line, !wide && s.lineLow]}>
                  <Txt size={12} color={W.faint} style={s.rowNo}>{rowName(r.row)}</Txt>
                  <Txt weight="semi" size={13} numberOfLines={1} style={s.grow}>{r.name}</Txt>
                  {r.note !== '' && <Txt size={13} color={W.soft} style={wide && s.lineNote}>{r.note}</Txt>}
                  {wide && <Txt size={13} color={r.state === 'new' ? W.good : W.warn} style={s.lineState}>{r.state === 'new' ? 'New' : 'Changed'}</Txt>}
                </View>
              ))}
            </Panel>
          </View>
        )}
      </View>
    );
    return (
      <Shell kind={kind} names={names} foot={
        <View style={s.buttons}>
          {save > 0 && <Btn title={badRows ? `Import ${count(save, KINDS[kind].one, things)} and leave out ${count(badRows, 'row')}` : `Import ${count(save, KINDS[kind].one, things)}`} look={badRows ? 'quiet' : 'main'} onPress={() => run(jobs, 0)} />}
          {names ? <Btn title="Back to the list" onPress={() => setStep({ at: 'choose' })} /> : badRows ? <Btn title="Choose the fixed file" look="main" onPress={() => setStep({ at: 'choose' })} /> : again}
          {save === 0 && badRows === 0 && <Txt color={W.soft}>Everything in this file is already in the event.</Txt>}
        </View>
      }>{body}</Shell>
    );
  } else if (step.at === 'save') {
    body = (
      <View style={[s.column, s.middle]}>
        <Txt size={18} weight="bold">{`Saving ${step.done + 1} of ${step.jobs.length}`}</Txt>
        <View accessibilityRole="progressbar" aria-valuenow={step.done} aria-valuemax={step.jobs.length} style={s.track}><View style={[s.fill, { width: `${(100 * step.done) / step.jobs.length}%` }]} /></View>
        <Txt color={W.soft} numberOfLines={1}>{step.jobs[step.done].name}</Txt>
        <Txt size={13} color={W.soft}>Keep this page open until it is done.</Txt>
        <Btn title="Stop" onPress={() => { stop.current = true; }} />
      </View>
    );
  } else if (step.at === 'stopped') {
    const left = step.jobs.slice(step.done);
    body = (
      <View style={s.column}>
        <Note tone="bad"><Txt weight="bold" color={W.bad}>The import stopped before the end</Txt><Txt size={13} color={W.bad}>{step.problem}</Txt></Note>
        <Panel style={s.help}>
          <View style={s.told}><Icon name="check" color={W.good} /><Txt style={s.grow}><Txt weight="semi">Saved: </Txt>{step.done ? `${describe(step.jobs.slice(0, step.done))}.` : 'nothing yet.'}</Txt></View>
          <View style={s.told}><Icon name="clock" color={W.warn} /><Txt style={s.grow}><Txt weight="semi">Not saved yet: </Txt>{`${describe(left)}, from ${left[0].row ? `row ${left[0].row}` : `"${left[0].name}"`} on.`}</Txt></View>
        </Panel>
        <View style={s.buttons}><Btn title="Save the rest" look="main" onPress={() => run(step.jobs, step.done)} />{again}</View>
        <Txt size={13} color={W.soft}>It is also safe to choose the same file again later. What is saved already will not be added twice.</Txt>
      </View>
    );
  } else {
    body = (
      <View style={[s.column, s.middle]}>
        <View style={s.doneIcon}><Icon name="check" size={26} color={W.good} /></View>
        <Txt size={20} weight="bold">Import finished</Txt>
        <Txt color={W.soft}>{`Saved: ${describe(step.jobs)}.`}</Txt>
        <View style={s.buttons}><Btn title={`See the ${things}`} look="main" onPress={() => go({ kind })} />{!names && again}</View>
      </View>
    );
  }
  return <Shell kind={kind} names={names}>{body}</Shell>;
}

function Shell({ kind, names, children, foot }: { kind: ImportKind; names: boolean; children: ReactNode; foot?: ReactNode }) {
  const wide = useWide();
  const { go } = useWork();
  return (
    <View style={s.grow}>
      <Head title={names ? `Add many ${many(kind)}` : `Import ${many(kind)}`} onBack={() => go({ kind })} back={`Back to ${KINDS[kind].many.toLowerCase()}`} />
      <ScrollView style={s.grow} contentContainerStyle={[s.page, !wide && s.pageLow]}>{children}</ScrollView>
      {foot && <View style={[s.foot, !wide && s.footLow]}>{foot}</View>}
    </View>
  );
}

const Sum = ({ n, text, bad }: { n: number; text: string; bad?: boolean }) => (
  <View style={s.sum}><Txt size={24} weight="bold" color={bad ? W.bad : n ? W.ink : W.faint}>{n}</Txt><Txt size={13} color={bad ? W.bad : W.soft}>{text}</Txt></View>
);
function Issues({ title, tone, issues, rowName }: { title: string; tone: 'bad' | 'warn'; issues: Issue[]; rowName: (row: number) => string }) {
  const [all, setAll] = useState(false);
  const ink = tone === 'bad' ? W.bad : W.warn;
  return (
    <View style={[s.issues, { backgroundColor: tone === 'bad' ? W.badWash : W.warnWash }]}>
      <Txt weight="bold" color={ink}>{title}</Txt>
      {(all ? issues : issues.slice(0, 12)).map((x, i) => <View key={`${x.row}-${i}`} style={s.issue}><Txt size={13} weight="semi" color={ink} style={s.rowNo}>{rowName(x.row)}</Txt><Txt size={13} style={s.grow}>{x.text}</Txt></View>)}
      {!all && issues.length > 12 && <View><Btn title={`Show all ${issues.length}`} look="plain" onPress={() => setAll(true)} /></View>}
    </View>
  );
}

/** Drop a file here, or press the button to choose one. */
function DropArea({ onFile }: { onFile: (file: File) => void }) {
  const area = useRef<ComponentRef<typeof View>>(null);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = useRef(onFile);
  useEffect(() => { take.current = onFile; });
  useEffect(() => {
    if (!isWeb) return;
    const node = area.current as unknown as HTMLElement;
    const drag = (e: DragEvent) => { e.preventDefault(); setOver(e.type === 'dragover'); };
    const drop = (e: DragEvent) => { drag(e); const file = e.dataTransfer?.files[0]; if (file) take.current(file); };
    node.addEventListener('dragover', drag);
    node.addEventListener('dragleave', drag);
    node.addEventListener('drop', drop);
    return () => { node.removeEventListener('dragover', drag); node.removeEventListener('dragleave', drag); node.removeEventListener('drop', drop); };
  }, []);
  if (!isWeb) return <Note tone="calm">Open the workspace in a web browser to import a spreadsheet.</Note>;
  return (
    <View ref={area} style={[s.drop, over && s.dropOver]}>
      <View style={s.dropIcon}><Icon name="upload" size={24} color={W.purple} /></View>
      <Txt size={16} weight="bold">Drop your spreadsheet here</Txt>
      <Txt size={13} color={W.soft} style={s.center}>You will see everything it adds or changes before anything is saved.</Txt>
      <Btn title="Choose a file" look="main" onPress={() => input.current?.click()} />
      {createElement('input', { ref: input, type: 'file', accept: '.csv,.tsv,.txt,text/csv,.xlsx,.xls', 'aria-label': 'Spreadsheet file', style: { display: 'none' }, onChange: (e: { target: HTMLInputElement }) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onFile(file); } })}
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  page: { paddingHorizontal: 24, paddingBottom: 60, paddingTop: 4 },
  pageLow: { paddingHorizontal: 16 },
  column: { gap: 18, width: '100%', maxWidth: 860 },
  middle: { alignItems: 'center', alignSelf: 'center', paddingVertical: 70, gap: 12 },
  stack: { flexDirection: 'column', alignItems: 'flex-start' },
  drop: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: W.edge, borderRadius: 10, alignItems: 'center', gap: 6, paddingVertical: 34, paddingHorizontal: 20, backgroundColor: W.wash },
  dropOver: { borderColor: W.purple, backgroundColor: W.tint },
  dropIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: W.line, marginBottom: 6 },
  center: { textAlign: 'center', marginBottom: 8 },
  help: { padding: 18, gap: 10 },
  helpTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  helpRow: { flexDirection: 'row', gap: 12, borderTopWidth: 1, borderTopColor: W.line, paddingTop: 9 },
  helpName: { width: 90 },
  names: { height: 260 },
  sums: { flexDirection: 'row', paddingVertical: 14 },
  sumsLow: { flexWrap: 'wrap', rowGap: 14 },
  sum: { flexGrow: 1, flexBasis: '22%', minWidth: 130, paddingHorizontal: 18 },
  block: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { borderWidth: 1, borderColor: W.line, borderRadius: 5, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: W.wash },
  issues: { borderRadius: 8, padding: 16, gap: 7 },
  issue: { flexDirection: 'row', gap: 10 },
  rowNo: { width: 62 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: W.line },
  lineLow: { flexWrap: 'wrap', paddingVertical: 8, gap: 4 },
  lineNote: { width: 230 },
  lineState: { width: 64 },
  foot: { borderTopWidth: 1, borderTopColor: W.line, paddingHorizontal: 24, paddingVertical: 13, backgroundColor: C.white },
  footLow: { paddingHorizontal: 14 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  track: { width: 380, maxWidth: '100%', height: 8, borderRadius: 4, backgroundColor: W.line, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: W.purple },
  told: { flexDirection: 'row', gap: 10 },
  doneIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: W.goodWash, alignItems: 'center', justifyContent: 'center' },
});
