// What the Add a device page does with the assistant's reply, and the words
// for prompt 2's STOP state (Portrayal #1952). Pure, so tests/add/ holds it
// under Node.

// The heading prompt 2 tells the assistant to write before each code block
// (the kit's contract, NOTES #1952): a box lintProposal reads, and the path.
export const HEADING = /^#{1,4}\s*(device|layout|component|skin) box:\s*(\S+)/;

const FENCE = /^(`{3,}|~{3,})/;

// [{box, path, text}] for a pasted reply, one per heading, in order: the text
// is the first fenced code block under the heading (without its fence), or,
// with no fence, everything up to the next heading. null when the text has no
// heading, so a plain device.yaml stays as it is. A heading inside a code
// block is the block's text, not a heading.
export function splitReply(text) {
  const out = [];
  let cur = null;          // {box, path, lines, fenced, done}: the file being read
  let fence = null;        // the open fence's marker while inside a block
  const close = () => {
    if (!cur) return;
    const t = cur.lines.join('\n');
    out.push({box: cur.box, path: cur.path,
              text: cur.fenced ? (cur.lines.length ? `${t}\n` : '') : t.replace(/^\n+/, '').replace(/\n*$/, '\n')});
    cur = null;
  };
  for (const line of String(text ?? '').split('\n')) {
    const bare = line.trim();
    if (fence) {
      // A closing fence: the same character, at least as long, nothing else.
      if (bare[0] === fence[0] && bare.length >= fence.length && /^(`+|~+)$/.test(bare)) {
        fence = null;
        cur.done = true;
      } else {
        cur.lines.push(line);
      }
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      close();
      cur = {box: h[1], path: h[2], lines: [], fenced: false, done: false};
      continue;
    }
    if (!cur || cur.done) continue;
    const f = FENCE.exec(bare);
    if (f && !cur.lines.some(l => l.trim())) {
      fence = f[1];
      cur.fenced = true;
      cur.lines = [];
      continue;
    }
    cur.lines.push(line);
  }
  close();
  return out.length ? out : null;
}

// Prompt 2's state for a parts answer: {stop, note, copy}. A blocked answer
// still gets prompt 2 (it tells the assistant to leave the STOP parts out and
// list them under gaps:), but the page says the device cannot be added until
// those parts are in the library.
export function promptTwoState(answer) {
  const stops = (answer?.lines ?? []).filter(l => l.group === 'new-shared-component');
  if (!answer?.blocked && !stops.length) return {stop: false, note: '', copy: 'Copy prompt 2'};
  return {
    stop: true,
    note: 'STOP: this device needs parts the library does not have yet, each through its own pull request. '
      + 'Prompt 2 asks the assistant to write everything else with those parts left out and listed under gaps:, '
      + 'so the proposal can be checked, but it cannot be added until they are in the library.',
    copy: 'Copy prompt 2 (STOP parts left out)',
  };
}
