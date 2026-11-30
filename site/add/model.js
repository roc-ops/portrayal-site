// The Add a device page's own rules (Portrayal #1948): how it lays out what
// @portrayal/kit/proposal's lintProposal returns. Nothing here checks a file;
// the kit does that, with the library's own lint. Pure, so tests/add/ holds it
// under Node.

import {plural, noun} from './words.js';

// The opening words of the block a visitor pastes back to their assistant.
export const COPY_LEAD = 'Fix these and send each file again as its own block, headed by the box it goes in.';

// box null is a finding on no file of the set (the kit's word for it): last.
const BOX_ORDER = ['device', 'layout', 'component', 'skin'];
const boxRank = b => (b == null ? BOX_ORDER.length + 1 : BOX_ORDER.includes(b) ? BOX_ORDER.indexOf(b) : BOX_ORDER.length);
const sevRank = s => (s === 'error' ? 0 : 1);
const lineOf = x => (Number.isFinite(x.line) ? x.line : 0);

// [{box, path, problems}]: files with errors before files with only warnings,
// whatever their box; then in box order (device, layout, component, skin, no
// file), then by path. In each, errors before warnings, each by line.
export function groupProblems(problems) {
  const groups = new Map();
  for (const x of problems ?? []) {
    const key = `${x.box}\u0000${x.path}`;
    if (!groups.has(key)) groups.set(key, {box: x.box, path: x.path, problems: []});
    groups.get(key).problems.push(x);
  }
  const clean = g => (g.problems.some(x => x.severity === 'error') ? 0 : 1);
  const out = [...groups.values()].sort((a, b) =>
    clean(a) - clean(b) || boxRank(a.box) - boxRank(b.box)
    || String(a.path ?? '').localeCompare(String(b.path ?? '')));
  for (const g of out) {
    g.problems.sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || lineOf(a) - lineOf(b));
  }
  return out;
}

const sentence = s => {
  const t = String(s ?? '').trim();
  return !t || /[.!?]$/.test(t) ? t : `${t}.`;
};

// One plain-text block of every error, by box and line, for the assistant.
// Warnings are left out: the block asks for fixes, and a warning is not one.
// Each error carries the rule's meaning, what lint said about this file, and
// the fix. '' when there is no error.
export function errorsBlock(problems) {
  const lines = [];
  for (const g of groupProblems(problems)) {
    for (const x of g.problems) {
      if (x.severity !== 'error') continue;
      const where = x.box == null ? 'the proposal as a whole'
        : `${x.box} box, ${x.path}${Number.isFinite(x.line) ? `, line ${x.line}` : ''}`;
      const said = x.message ? ` Lint said: ${sentence(x.message)}` : '';
      const became = becameText(x);
      const fix = x.hint ? ` Fix: ${sentence(x.hint)}` : '';
      lines.push(`- ${where}: ${x.rule} ${sentence(x.meaning)}${said}${became}${fix}`);
    }
  }
  return lines.length ? `${COPY_LEAD}\n\n${lines.join('\n')}\n` : '';
}

// Lines as runs: [102, 103, 104, 110] -> '102-104, 110'.
function lineRuns(nums) {
  const out = [];
  for (const n of [...new Set(nums)].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
}

// Where in the expanded device.yaml a finding on a layout was found. A folded
// finding (count > 1, Portrayal cc604c0ef) names its first place and how many
// more there are like it.
function becameText(x) {
  if (!Number.isFinite(x.expanded?.line)) return '';
  const more = (x.expandedAll ?? []).map(e => e.line).filter(n => Number.isFinite(n) && n !== x.expanded.line);
  if ((x.count ?? 1) < 2 || !more.length) return ` In the device.yaml it became: line ${x.expanded.line}.`;
  const n = Math.max(x.count - 1, more.length);
  return ` In the device.yaml it became: line ${x.expanded.line}, and ${plural(n, 'more place')} like it`
    + ` (${noun(more.length, 'line')} ${lineRuns(more)}).`;
}

const topKey = (text, key) => {
  const m = new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*$`, 'm').exec(text ?? '');
  return m ? m[1].replace(/^(['"])(.*)\1$/, '$2').trim() : '';
};
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Where each box's file lives in the library: a device or layout under
// devices/, a component contract or skin under components/. The zip (#1954)
// lays files out by it, and a reply's device file is the one in devices/.
export const BOX_FOLDER = {device: 'devices', layout: 'devices', component: 'components', skin: 'components'};
export const isDeviceBox = box => BOX_FOLDER[box] === 'devices';

// A layout.yaml (Portrayal #1950) says so with its top-level `layout-format`
// key; anything else in the device box is a device.yaml.
export const boxOf = text => (/^layout-format:/m.test(text ?? '') ? 'layout' : 'device');

// The lines of the expanded device.yaml that findings on a layout name (every
// place of a folded one), each
// with the worst severity among them: Map(line -> 'error' | 'warning').
export function expandedMarks(problems) {
  const marks = new Map();
  for (const x of problems ?? []) {
    const lines = [x.expanded?.line, ...(x.expandedAll ?? []).map(e => e.line)];
    for (const n of lines) {
      if (!Number.isFinite(n)) continue;
      if (marks.get(n) !== 'error') marks.set(n, x.severity === 'error' ? 'error' : 'warning');
    }
  }
  return marks;
}

// The vendors.json entry, [key, entry], for a manufacturer as written: by its
// key, its display name or an aka. null when vendors.json has none.
export function vendorOf(maker, vendorsIndex) {
  const want = String(maker ?? '').toLowerCase();
  if (!want) return null;
  return Object.entries(vendorsIndex?.vendors ?? {}).find(([key, v]) =>
    [key, v.display, ...(v.aka ?? [])].some(n => String(n ?? '').toLowerCase() === want)) ?? null;
}

// {vendor, model} for the device-request form (#1954): the vendor by the name
// vendors.json displays for the manufacturer, else the manufacturer as
// written; the model as written, else the device's name.
export function deviceNames(text, vendorsIndex) {
  const maker = topKey(text, 'manufacturer');
  const hit = vendorOf(maker, vendorsIndex);
  return {vendor: hit ? (hit[1].display ?? hit[0]) : maker, model: topKey(text, 'model') || topKey(text, 'name')};
}

// Where the library would keep a pasted device: <vendor>/<name>/device.yaml,
// or <vendor>/<name>/layout.yaml for a layout. The vendor is the vendors.json
// key for the device's manufacturer, else the manufacturer as a slug, so a new
// vendor still gets a path. 'device.yaml' (or 'layout.yaml') when the text
// does not say.
export function devicePath(text, vendorsIndex) {
  const name = topKey(text, 'name');
  const maker = topKey(text, 'manufacturer');
  const file = boxOf(text) === 'layout' ? 'layout.yaml' : 'device.yaml';
  if (!name || !maker || !vendorsIndex) return file;
  const hit = vendorOf(maker, vendorsIndex);
  return `${hit ? hit[0] : slug(maker)}/${name}/${file}`;
}

// Where the device box's file is filed (#1952). A reply's heading names the
// path prompt 2 gave the assistant: `heading` is {path, from}, that path and
// the one the device's own keys gave when the reply came. The heading's path
// holds while the text is still that device (edits included); another device
// is filed by its own keys.
export function filedPath(text, vendorsIndex, heading) {
  const own = devicePath(text, vendorsIndex);
  return heading && heading.from === own ? heading.path : own;
}
