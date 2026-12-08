// THE ACTION LIST'S WORDS (Portrayal #1989): one line for each action of a
// staged build's action record, and what a call changed on the drawing, so a
// click on the line can highlight it. Pure, so tests/add/ holds it under Node.
// A tool a later stage adds gets an entry in CALLS; without one it still has a
// line, and highlights nothing.
import {plural} from './words.js';

// By tool name: (args, result) -> {words, detail, change}. `change` is
// {face, box: {x, y, w, h}} in the face's millimetres, or null.
const CALLS = {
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
