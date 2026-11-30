// A STAND-IN FOR @portrayal/kit/proposal's lintProposal, until the kit lands
// (Portrayal #1948). Same call, same result shape (the kit <-> page contract):
//   lintProposal([{box, path, text}], options) ->
//     {problems: [{box, path, line, severity, rule, meaning, hint}],
//      skipped: [{rule, reason}], library: {date, commit}, maturity}
// It runs NO lint. It says so, as a warning on every file it is given, so a
// page wired to it can never be read as a clean check. Delete this file when
// site/add/kit.js points at the vendored kit.

const LIBRARY = {date: '2026-11-16', commit: 'stand-in'};   // assets/dist/stats.json "generated"

const SKIPPED = [
  {rule: 'L53', reason: 'the lock check compares the whole library with its lock file'},
  {rule: 'L55', reason: 'reads the whole library'},
];

export async function lintProposal(files, options = {}) {
  void options;
  const problems = [];
  for (const f of files ?? []) {
    const at = {box: f.box, path: f.path, line: 1};
    if (!String(f.text ?? '').trim()) {
      problems.push({...at, severity: 'error', rule: 'STUB', meaning: `the ${f.box} box is empty`,
                     hint: `paste the file the assistant wrote into the ${f.box} box`});
    } else {
      problems.push({...at, severity: 'warning', rule: 'STUB',
                     meaning: "checked by the page's stand-in, not by the library's lint",
                     hint: 'nothing to fix: the real check arrives with @portrayal/kit/proposal'});
    }
  }
  return {problems, skipped: SKIPPED.map(s => ({...s})), library: {...LIBRARY}, maturity: 'modelled'};
}
