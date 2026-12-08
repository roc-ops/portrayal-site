// THE ACTION LIST'S WORDS (Portrayal #1989): one line for each action of a
// staged build's action record, and what a call changed on the drawing, so a
// click on the line can highlight it. Pure, so tests/add/ holds it under Node.
// A tool a later stage adds gets an entry in CALLS; without one it still has a
// line, and highlights nothing.
import {plural} from './words.js';

// By tool name: (args, result) -> {words, detail, change}. `change` is
// {face, box: {x, y, w, h}} in the face's millimetres, or null.
const cited = a => (a.document ? `${a.document}, page ${a.page}${a.where ? `, ${a.where}` : ''}` : '');
const page = a => `${a.document}, page ${a.page}`;
const CALLS = {
  list_sources: (a, r) => ({words: plural(Array.isArray(r) ? r.length : 0, 'document'), detail: '', change: null}),
  read_page: a => ({words: page(a), detail: '', change: null}),
  look_at_page: a => ({words: `${page(a)}${a.box ? `, the region ${a.box.join(', ')}` : ''}`, detail: '', change: null}),
  set_device(a, r) {
    const d = r.device;
    return {words: `${d.manufacturer} ${d.model}, a ${r.form === 'modular' ? 'modular chassis' : 'fixed device'}, as ${d.vendor}/${d.name}`,
            detail: [cited(a), r.say].filter(Boolean).join('\n'), change: null};
  },
  set_fact: a => ({words: `${a.fact} is ${a.value}`, detail: cited(a), change: null}),
  set_gap: a => ({words: `${a.fact} was not found`, detail: a.note ?? '', change: null}),
  choose_figure(a, r) {
    return {words: [page(a), a.figure, a.view].filter(Boolean).join(', '),
            detail: [`${r.figure.width} x ${r.figure.height} px`, r.say].filter(Boolean).join('\n'), change: null};
  },
  no_figure: (a, r) => ({words: 'there is no face-on figure', detail: r.unchecked ?? '', change: null}),
  underlay_set_scale: (a, r) => ({
    words: `${r.pxPerMm} pixels to the millimetre, ${r.ok ? 'proved' : 'not proved'}`,
    detail: r.ok ? `A known ${r.proof.mm} mm measures ${r.proof.measured} mm.` : r.error ?? '', change: null}),
  underlay_measure: (a, r) => ({words: `${r.mm} mm`, detail: `${r.dx} mm across, ${r.dy} mm down`, change: null}),
  underlay_orthographic: (a, r) => ({words: r.verdict === 'measure' ? 'face-on, it may be measured' : 'not face-on, counting only',
                                     detail: r.message ?? '', change: null}),
  underlay_set_origin: a => ({words: `the face corner is at pixel ${a.x}, ${a.y}`, detail: '', change: null}),
  underlay_shift: a => ({words: `moved ${a.dx ?? 0} mm right, ${a.dy ?? 0} mm down`, detail: '', change: null}),
  underlay_rescale: (a, r) => ({words: `drawn ${a.factor} times its size, ${r.ok ? 'still proved' : 'no longer proved'}`,
                                detail: r.error ?? '', change: null}),
  set_panel(a, r) {
    const c = r.chassis;
    const size = `${c.width} x ${c.height} x ${c.depth} mm`;
    return {
      words: [size, c.ru !== undefined ? `${c.ru} RU` : null, c.mount].filter(Boolean).join(', '),
      detail: a.source ?? '',
      change: {face: 'front', box: {x: 0, y: 0, w: r.front.w, h: r.front.h}},
    };
  },
};

const failure = f => `${f.rule ?? f.check}${f.line ? ` line ${f.line}` : ''}: ${f.message}`;

/** One action of the record as the list shows it: {index, stage, kind, ok,
 *  words, detail, change}. `index` is the action's place in the record, which
 *  is its identity. */
export function actionLine(action, index) {
  const base = {index, stage: action.stage, kind: action.type};
  if (action.type === 'call') {
    if (!action.ok) return {...base, ok: false, words: `${action.tool} was refused`, detail: action.refused, change: null};
    const told = CALLS[action.tool]?.(action.args ?? {}, action.result);
    return {...base, ok: true, words: told ? `${action.tool}: ${told.words}` : action.tool,
            detail: told?.detail ?? '', change: told?.change ?? null};
  }
  if (action.type === 'submit') {
    const fails = action.failures ?? [];
    const words = action.passed ? 'checks passed, review opened'
      : `${plural(fails.length, 'check failure')}, ${action.review ? 'review opened with the failures' : 'no review opened'}`;
    return {...base, ok: action.passed, words: `Submitted for review: ${words}`, detail: fails.map(failure).join('\n'), change: null};
  }
  return {...base, ok: !!action.approved, words: action.approved ? 'Approved' : 'Not approved', detail: action.notes ?? '', change: null};
}

/** The lines of one stage's actions, in the order they happened. */
export const stageActions = (record, stage) =>
  record.actions.map(actionLine).filter(a => a.stage === stage);
