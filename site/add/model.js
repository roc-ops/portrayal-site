// The Add a device page's own rules (Portrayal #1948): how it lays out what
// @portrayal/kit/proposal's lintProposal returns. Nothing here checks a file;
// the kit does that, with the library's own lint. Pure, so tests/add/ holds it
// under Node.

// The opening words of the block a visitor pastes back to their assistant.
export const COPY_LEAD = 'Fix these and send each file again as its own block, headed by the box it goes in.';

// box null is a finding on no file of the set (the kit's word for it): last.
const BOX_ORDER = ['device', 'layout', 'component', 'skin'];
const boxRank = b => (b == null ? BOX_ORDER.length + 1 : BOX_ORDER.includes(b) ? BOX_ORDER.indexOf(b) : BOX_ORDER.length);
const sevRank = s => (s === 'error' ? 0 : 1);
const lineOf = x => (Number.isFinite(x.line) ? x.line : 0);

// [{box, path, problems}] in box order (device, layout, component), then path;
// in each, errors before warnings, each by line.
export function groupProblems(problems) {
  const groups = new Map();
  for (const x of problems ?? []) {
    const key = `${x.box}\u0000${x.path}`;
    if (!groups.has(key)) groups.set(key, {box: x.box, path: x.path, problems: []});
    groups.get(key).problems.push(x);
  }
  const out = [...groups.values()].sort((a, b) =>
    boxRank(a.box) - boxRank(b.box) || String(a.path ?? '').localeCompare(String(b.path ?? '')));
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
      const fix = x.hint ? ` Fix: ${sentence(x.hint)}` : '';
      lines.push(`- ${where}: ${x.rule} ${sentence(x.meaning)}${said}${fix}`);
    }
  }
  return lines.length ? `${COPY_LEAD}\n\n${lines.join('\n')}\n` : '';
}

const topKey = (text, key) => {
  const m = new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*$`, 'm').exec(text ?? '');
  return m ? m[1].replace(/^(['"])(.*)\1$/, '$2').trim() : '';
};
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Where the library would keep a pasted device: <vendor>/<name>/device.yaml.
// The vendor is the one vendors.json names for the device's manufacturer (by
// its display name, an aka, or its key), else the manufacturer as a slug, so a
// new vendor still gets a path. 'device.yaml' when the text does not say.
export function devicePath(text, vendorsIndex) {
  const name = topKey(text, 'name');
  const maker = topKey(text, 'manufacturer');
  if (!name || !maker || !vendorsIndex) return 'device.yaml';
  const want = maker.toLowerCase();
  const hit = Object.entries(vendorsIndex.vendors ?? {}).find(([key, v]) =>
    [key, v.display, ...(v.aka ?? [])].some(n => String(n ?? '').toLowerCase() === want));
  return `${hit ? hit[0] : slug(maker)}/${name}/device.yaml`;
}
