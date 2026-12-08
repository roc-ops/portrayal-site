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
  cite_document: (a, r) => ({words: `${r.document} is ${r.kind === 'datasheet' ? 'the datasheet' : 'a guide'}, ${JSON.stringify(r.title)}`,
                             detail: r.link ?? '', change: null}),
  choose_figure(a, r) {
    return {words: [page(a), a.figure, a.view].filter(Boolean).join(', ') + (r.face === 'rear' ? ', for the rear face' : ''),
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
  set_ears(a, r) {
    const made = {'built-in': 'ears built into the face', separate: 'separate ears', behind: 'ears folded back behind the body', none: 'no ears'}[r.ears] ?? r.ears;
    const shipped = (r.positions ?? []).find(p => p.default);
    return {
      words: [made, r.positions ? plural(r.positions.length, 'position') : null, shipped ? `shipped ${shipped.label ?? shipped.name}` : null].filter(Boolean).join(', '),
      detail: [a.source, r.span ? `${r.span.h ?? 'full height'} mm high, from ${r.span.y ?? 0} mm above the bottom` : null].filter(Boolean).join('\n'),
      change: null,
    };
  },
  add_kit: (a, r) => ({words: [a.ref, a.supply, a.variant].filter(Boolean).join(', '), detail: kits(r), change: null}),
  remove_kit: (a, r) => ({words: a.ref, detail: kits(r), change: null}),
  set_cutout(a, r) {
    const c = r.cutout;
    return {words: `${c.id}, ${c.shape}, ${c.size[0]} x ${c.size[1]} mm at ${c.at[0]}, ${c.at[1]}`, detail: openings(r), change: {face: r.face, box: r.box}};
  },
  add_cutout_row: (a, r) => ({
    words: `${r.ids.length > 1 ? `${r.ids[0]} to ${r.ids.at(-1)}` : r.ids[0]}, ${plural(r.ids.length, 'opening')} of ${a.w} x ${a.h} mm on a ${a.pitch} mm pitch`,
    detail: openings(r), change: {face: r.face, box: r.box}}),
  move_cutouts: (a, r) => ({words: `${r.ids.join(', ')} moved ${a.dx ?? 0} mm right, ${a.dy ?? 0} mm down`, detail: openings(r), change: {face: r.face, box: r.box}}),
  remove_cutouts: (a, r) => ({words: r.ids.join(', '), detail: openings(r), change: null}),
  no_cutouts: (a, r) => ({words: `the ${r.face ?? 'front'} face has no opening`, detail: r.reason ?? '', change: null}),

  set_legend(a, r) {
    const l = r.legend;
    return {words: `${l.id}, ${JSON.stringify(l.text)}, for ${owned(l.for)}`, detail: printing(r), change: outlined(r)};
  },
  add_legend_row: (a, r) => ({
    words: `${span(r.ids)}, ${plural(r.ids.length, 'legend')} for ${span(r.ids.map(id => `${a.owner}${id.slice(a.prefix.length)}`))}`,
    detail: printing(r), change: outlined(r)}),
  set_mark: (a, r) => ({words: `${r.mark.id}, a line or symbol for ${owned(r.mark.for)}`, detail: printing(r), change: null}),
  move_legends: (a, r) => ({words: `${r.ids.join(', ')} moved ${a.dx ?? 0} mm right, ${a.dy ?? 0} mm down`, detail: printing(r), change: outlined(r)}),
  remove_legends: (a, r) => ({words: r.ids.join(', '), detail: printing(r), change: null}),

  check_parts(a, r) {
    const groups = [['in-library', 'in the library'], ['new-vendor-component', 'new vendor component'], ['shared-candidate', 'shared candidate'], ['unsure', 'unsure']];
    const counted = groups.filter(([id]) => r.counts?.[id]).map(([id, words]) => `${r.counts[id]} ${words}${r.counts[id] > 1 && id !== 'in-library' && id !== 'unsure' ? 's' : ''}`);
    return {
      words: `${plural(r.lines.length, 'line')}${counted.length ? `: ${counted.join(', ')}` : ''}`,
      detail: (r.sharedCandidates ?? []).map(c => `Shared candidate ${c.ref}, in place of ${c.for} (${marks(r, c.ref)})`).join('\n'),
      change: null,
    };
  },
  // a part the library lacks, built in a side run (Portrayal #1997). Its boxes
  // are in the part's own millimetres, so nothing is outlined on the face.
  build_component: (a, r) => ({words: `${r.part}, a ${r.for ? `shared candidate in place of ${r.for}` : 'new vendor component'}`,
                               detail: (r.marks ?? []).join(', '), change: null}),
  drop_component: (a, r) => ({words: `${r.dropped} is not built`, detail: a.reason ?? '', change: null}),
  set_part_body(a, r) {
    const b = r.body;
    return {words: `${b.class}, ${b.w} x ${b.h} mm${b.d !== undefined ? `, ${b.d} mm deep` : ''}, ${b.kind === 'module' ? 'seats in a bay' : 'is placed'}`,
            detail: `${b.source} (${b.confidence})`, change: null};
  },
  set_part_element(a, r) {
    const e = r.element;
    return {words: `${e.id}${e.class ? `, ${e.class}` : ''}, ${e.size[0]} x ${e.size[1]} mm at ${e.at[0]}, ${e.at[1]}`, detail: plural(r.elements.length, 'element'), change: null};
  },
  remove_part_elements: (a, r) => ({words: r.ids.join(', '), detail: plural(r.elements.length, 'element'), change: null}),
  draw_part_shape(a, r) {
    const x = r.shape;
    return {words: `${x.id}, ${x.shape === 'path' ? 'a path' : `${x.shape}, ${x.size[0]} x ${x.size[1]} mm`} at ${x.at[0]}, ${x.at[1]}`, detail: drawn(r), change: null};
  },
  print_part_text: (a, r) => ({words: `${r.text.id}, ${JSON.stringify(r.text.text)} at ${r.text.at[0]}, ${r.text.at[1]}`, detail: drawn(r), change: null}),
  move_part_drawing: (a, r) => ({words: `${r.ids.join(', ')} moved ${a.dx ?? 0} mm right, ${a.dy ?? 0} mm down`, detail: drawn(r), change: null}),
  remove_part_drawing: (a, r) => ({words: r.ids.join(', '), detail: drawn(r), change: null}),
  plain_part_face: (a, r) => ({words: 'the face is a plain plate', detail: r.reason ?? '', change: null}),
  set_group(a, r) {
    const g = r.group;
    return {words: `${g.id}, ${g.term}, ${g.role}, numbered from ${g['index-origin']}`, detail: g.description ?? '', change: null};
  },
  place_component(a, r) {
    const c = r.component;
    return {words: `${c.id}, ${c.ref} at ${c.at[0]}, ${c.at[1]}`, detail: placed(r), change: outlined(r)};
  },
  fill_cutouts: (a, r) => ({words: `${r.ref} in ${span(r.ids, ' and ')}`, detail: placed(r), change: outlined(r)}),
  move_components: (a, r) => ({words: `${r.ids.join(', ')} moved ${a.dx ?? 0} mm right, ${a.dy ?? 0} mm down`, detail: placed(r), change: outlined(r)}),
  remove_components: (a, r) => ({words: r.ids.join(', '), detail: placed(r), change: null}),

  // the rear's bays, the other four faces and the audit (Portrayal #1996)
  set_bay(a, r) {
    const b = r.bay;
    return {words: `${b.id}, ${b.size.w} x ${b.size.h} mm at ${b.at[0]}, ${b.at[1]}, ${b.default ? `with ${b.default} in it` : `empty, takes ${b.accepts.join(' or ')}`}`,
            detail: placed(r), change: outlined(r)};
  },
  state_face: (a, r) => ({words: `the ${r.face} face, ${r.size.w} x ${r.size.h} mm, nothing documented on it`, detail: r.empty ?? '', change: null}),
  leave_face_out: (a, r) => ({words: `the ${r.face} face is left out (${r.leftOut.reason})`,
                              detail: `${r.leftOut.note}\nWanted: ${r.leftOut.wanted}`, change: null}),
  cite_ports: (a, r) => ({
    words: `${span(r.ids)} on the ${r.face} face, from ${cited(r.source)}`,
    detail: r.left ? `${plural(r.left, 'port')} still ${r.left === 1 ? 'has' : 'have'} no source named.` : 'Every port is named beside a source.', change: null}),
  finish_proposal: (a, r) => ({
    words: `finished as ${r.maturity}`,
    detail: [r.missing.length ? `Missing: ${r.missing.join(' ')}` : null, ...r.unchecked.map(u => `The ${u.face} face. ${u.says}`)].filter(Boolean).join('\n'),
    change: null}),
};
const owned = v => (Array.isArray(v) ? v : [v]).map(o => (o === 'chassis' ? 'the whole unit' : o)).join(' and ');
// a run of ids, first to last; two are joined as they are
const span = (ids, two = ' to ') => (ids.length > 2 ? `${ids[0]} to ${ids.at(-1)}` : ids.join(two));
const outlined = r => (r.box ? {face: r.face, box: r.box} : null);
const printing = r => `${plural(r.count, 'legend')}${r.count === 1 ? ' or mark' : ' and marks'} on the ${r.face} face`;
const placed = r => `${plural(r.count, 'part')} on the ${r.face} face`;
const drawn = r => `${plural(r.count, 'shape')}${r.count === 1 ? ' or text' : ' and texts'} on the part`;
const marks = (r, ref) => r.lines.find(l => l.ref === ref)?.marks.join(', ') ?? 'shared candidate';
const kits = r => (r.kits.length ? `${plural(r.kits.length, 'kit')} listed` : 'no kit listed');
const openings = r => `${plural(r.count, 'opening')} on the ${r.face} face`;

const failure = f => `${f.rule ?? f.check}${f.line ? ` line ${f.line}` : ''}: ${f.message}`;

/** One action of the record as the list shows it: {index, stage, kind, ok,
 *  words, detail, change}. `index` is the action's place in the record, which
 *  is its identity. */
export function actionLine(action, index) {
  // a reopening is listed with the stage it reopened, not the one that was open
  const base = {index, stage: action.type === 'reopen' ? action.reopened : action.stage, kind: action.type};
  if (action.type === 'reopen') return {...base, ok: true, words: 'Reopened by the person', detail: '', change: null};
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

/** The lines of one stage's actions, in the order they happened. `part` is the
 *  ref of the part a side run builds: its stages list that part's actions. */
export const stageActions = (record, stage, part = null) =>
  record.actions.map(actionLine).filter((a, i) => a.stage === stage && (!part || record.actions[i].part === part));
