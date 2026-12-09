// THE STAGED ADD A DEVICE SESSION (Portrayal #1989, spec #1984): one proposal
// being built in build stages, as the page holds it. It is what an agent
// connection attaches to and what the page draws from. The stages, their tools,
// their checks and the rule for when a stage review opens are the kit's
// (createStagedBuild); this adds what a page needs round them. Pure: no DOM,
// no storage of its own and no model, so tests/add/ holds it under Node.
//
//   const s = await createSession({stages, lint, store, host});
//
// THERE IS NO START FORM (Portrayal #1992). The work opens on the first build
// stage, the sources and the facts, and the agent names the device with that
// stage's set_device tool. view().device is null until it has.
//
// FOR AN AGENT CONNECTION
//   s.tools({chat})       [{name, description, inputSchema}], as they stand now.
//                         They change with the stage and its review, so ask
//                         again after every call and every event.
//   await s.call(name, a) {ok: true, result} or {ok: false, refused: '<why>'},
//                         plain JSON. Never throws on agent input. The result
//                         of look_at_page holds `image: {mediaType, data}`,
//                         base64, for the connection to hand the model as a
//                         picture.
//   await s.next({timeoutMs})
//                         the next thing from the person, or null when the
//                         time runs out: {type: 'message', text, pointed?}, or
//                         {type: 'verdict', stage, approved: true, next} or
//                         {type: 'verdict', stage, approved: false, notes}
//                         (with `part` for a stage of a side run, and `built`
//                         and `say` when the approval finished the part), or
//                         {type: 'reopened', stage, closed, kept, say}
//   s.say(text)           the agent's words, onto the page's chat
//   s.note(text)          the connection's own words onto the chat, not the
//                         agent's: a provider error, in plain words
//   s.tools({all: true})  every tool the session can ever offer, for a
//                         connection that has to declare its tools once
//   s.rules(stage)        {rules: [{id, says}], rear}: what every connection
//                         tells its AI, from the stage definitions (the kit's
//                         agentRules). `rear` is the sentence a stage that
//                         builds the rear adds, '' for any other. A connection
//                         writes none of these itself (ADR 0004).
//
// A connection that has a chat of its own to carry (an API loop: the person's
// words go in as user turns, the model's text comes out through say) uses next
// and say. One that has only tools (a desktop AI through the relay) asks for
// tools({chat: true}), which adds wait_for_person and say as tools over the
// same two.
//
// FOR THE PAGE
//   s.on(fn)              fn(view) after every change; returns the unsubscribe
//   s.view()              {notice, work, device, stage, stages, runs, part, review, actions, files,
//                         sources, candidates, pointable, pointed, underlay,
//                         told, chat}. `work` is a number
//                         that changes only when the person starts over: a
//                         connection keeps one conversation per work. `device`
//                         is not that: it goes from null to a name in the
//                         middle of a work, and may be corrected. `stages` is
//                         every stage in order, {id, title, state: 'approved'
//                         | 'open' | 'review' | 'waiting' | 'paused'}. `runs` is
//                         the side runs, the kit's build.runs(): each part the
//                         library lacks that is being built or is built, with
//                         its own stages. While one is open, `stage` and
//                         `review` are the run's (each has `part`), the
//                         device's stage that waits for it is `paused`, and
//                         `part` is the part as its tools hold it. `review` is the kit's
//                         open stage review or null, and is the only thing the
//                         page shows a review from. `sources` is the kit's
//                         build.sources(): the facts, the gaps, the figure, the
//                         "Not checked against a drawing" mark, and `stops`,
//                         what the page tells the person before anything is
//                         drawn (the library holds the device; it is a modular
//                         chassis).
//   s.person(text)        what the person typed in the chat box. It carries what
//                         they pointed at: the event gains `pointed`,
//                         [{kind, id, says}], where `says` names the thing as
//                         the tools made it ("the opening p3, 14.5 x 10 mm at
//                         78, 12")
//   s.point(kind, id)     the person clicked a thing on the drawing: it is
//                         pointed at until their next message, or until they
//                         click it again. view().pointable is what can be
//                         clicked, [{kind, id, face, box, says}] with `box` in
//                         the face's millimetres, and view().pointed what is
//   s.verdict({approved: true}) or s.verdict({notes})
//                         the person's answer to the open review; the kit's
//                         answer comes back, and the agent is given the verdict
//   s.reopen(stage, {part})
//                         the same for an approved stage of a built part
//   s.reopen(stage)       the person opens an approved stage again; the kit's
//                         answer comes back, and the agent is given
//                         {type: 'reopened', stage, closed, kept, say}. The
//                         stages after it stay approved. When the reopened
//                         stage is submitted their checks run again
//                         (view().review.later), and an approval sends back
//                         only the failing ones: the agent's verdict event
//                         then has `returned: [{stage, failures}]`.
//   s.tell('provider')    the person has read that the pages their AI reads
//                         are sent to their model provider
//   s.tell('candidate')   the person has read that a shared candidate may be
//                         redrawn after they submit. view().candidates is the
//                         kit's list, [{ref, for, newStandard, marks, built}]
//   await s.startOver()   a new work, on the first stage
//   await s.openWork({record, chat})
//                         a work downloaded on another machine, opened here in
//                         place of this one: {ok: true}, or {ok: false,
//                         refused} when its record does not replay
//
// THE HOST is what the page answers the kit's tools (createStagedBuild's
// `host`): whether the library holds a device (`known`; knownDevice below reads
// the build's devices.json), the documents the person gave (`list`, `text`,
// `look`) and a figure's size in pixels (`figure`). The page keeps the files;
// the session and the record keep none of their content.
//
// THE PAGES A VISITOR'S AI READS GO TO THEIR MODEL PROVIDER, so the person is
// told once, before any page is read: read_page and look_at_page are refused
// until s.tell('provider'). view().told.provider says whether they were, and
// it is kept across a reload and a new device.
//
// THE SOURCE UNDERLAY is the kit's and the stage's (Portrayal #1992): the
// agent chooses the figure with choose_figure and aligns it with the
// underlay_* tools, which are gated by the stage and kept in the action
// record. view().underlay is {figure: {name, page, width, height, dpi}, use,
// status, placement} once a figure is chosen: placement is null until a scale
// is set, and `use` is 'measure', 'count' or 'unsettled'.
//
// THE REAR FACE HAS A FIGURE OF ITS OWN (Portrayal #1996). The rear is built
// by the front's stages again, after the front, and a stage says which face it
// builds. view().face is the face the open stage (or its review) is about,
// 'front' or 'rear', and view().underlay is that face's figure;
// view().underlays is {front, rear}, for a page that lets the person look at
// either. view().ports is the kit's build.ports(), every port by name with the
// source the audit cited it from, and view().finished its build.finished():
// the maturity, what is missing, and whether the proposal is a clean proposal.
//
// SAVED AFTER EVERY STEP. `store` is {load() -> doc | null, save(doc)}, both
// async. The doc is plain JSON: {format: 3, record, chat, inbox, told}, where
// record is the kit's action record. createSession reads it and replays the
// record (no lint, no model and no host runs), so a reload returns to the same
// stage, the same pending review, the same chat, and whatever the agent had
// not been given yet. `await s.saved()` resolves once everything so far is
// stored. A saved work the kit can no longer replay is left in the store
// untouched until the person starts over, the session opens on a new work, and
// view().notice says why.
//
// THE PAGE, NOT THE AGENT, DECIDES WHEN A REVIEW OPENS. The agent has one way
// to ask, submit_stage_for_review, and the kit opens the review only when the
// stage's checks pass or its attempt limit is reached. The tool answers at
// once and never waits for the person: the verdict arrives like a typed
// message, through next (or wait_for_person).
import {agentRules, createStagedBuild, knownDevice, replayRecord, RECORD_FORMAT} from './kit.js';
import {capitalise} from './words.js';
import {stageActions} from './staged-actions.js';

// THE NAMES OF THE TOOLS THE SESSION ADDS TO A STAGE'S, each written once: a
// connection that names one in its own words imports it from here.
export const SUBMIT = 'submit_stage_for_review';
export const WAIT = 'wait_for_person';
export const SAY = 'say';

// The format of the saved work. It IS the format of the kit's action record
// (Portrayal #1998), the kit's own number: a record an earlier version wrote
// would not rebuild the same proposal, so work saved by one is kept aside and
// never replayed.
export const DOC_FORMAT = RECORD_FORMAT;

const SUBMIT_TOOL = {
  name: SUBMIT,
  description: 'Ask for the stage review of the open stage. The page runs the stage\'s checks first. If they fail, the '
    + 'answer lists the failures and no review opens: fix them and submit again. If a review opens, the person '
    + 'answers it on the page.',
  inputSchema: {type: 'object', additionalProperties: false, properties: {}},
};

// How long wait_for_person holds before it answers "nothing yet". A relayed
// tool call that waits much longer than this is cut off by the client; the
// prototype's 50 seconds held through a 130 second silence.
export const WAIT_MS = 50000;

const CHAT_TOOLS = [
  {
    name: WAIT,
    description: 'Wait for the next thing from the person on the page: a message they typed, or their verdict on a '
      + 'stage review. A message may carry `pointed`: what the person clicked on the drawing to say "this one". If nothing '
      + 'has come yet the answer says so: call it again straight away. The person reads only '
      + 'the page, never your own chat.',
    inputSchema: {type: 'object', additionalProperties: false, properties: {}},
  },
  {
    name: SAY,
    description: 'Write to the chat on the page, where the person reads it. Use it for every answer and every question.',
    inputSchema: {type: 'object', additionalProperties: false, required: ['text'],
                  properties: {text: {type: 'string', minLength: 1, description: 'What to say, in plain words.'}}},
  },
];
const UNTOLD = 'the person has not been told yet that the pages you read are sent to their model provider. '
  + 'The page shows them the notice: ask them to press OK on it, then read again';

const HELD = 'This browser holds saved work that could not be reopened, so nothing is built until the person decides. '
  + 'They can start a new device on the page.';

// The library's entry for a device, {ref}, or null: knownDevice(devices,
// device), where `devices` is the build's devices.json list. It is the kit's
// own function, which a checkout answers with too, so the page and a checkout
// stop at the same devices.
export {knownDevice};

/** A library part as the kit's `component` host answers it, {ref, size: {w, h},
 *  opening?}, or null. `components` is the build's components.json list.
 *  `opening` is {at, size}, the opening a part composes off its own centre (a
 *  cage under a lamp band), which the index publishes (Portrayal #1996): the
 *  kit centres THAT in the cutout, as lint's L39 measures it and as a checkout
 *  does from the contracts. */
export function libraryPart(components, ref) {
  const c = components.find(x => `${x.ns}/${x.name}@${String(x.major).replace(/^v/, '')}` === ref);
  if (c?.size?.w === undefined || c.size.h === undefined) return null;
  const o = c.opening;
  return {ref, size: {w: c.size.w, h: c.size.h}, ...(o ? {opening: {at: [...o.at], size: [...o.size]}} : {})};
}

const NOTHING_YET = {type: 'nothing-yet', say: `Nobody has typed yet. Call ${WAIT} again straight away.`};

export async function createSession({stages, lint, lintOptions, store, host = {}, waitMs = WAIT_MS}) {
  const told = {provider: false, candidate: false};
  // no page of a document leaves for the model before the person was told
  const once = read => read && (async a => { if (!told.provider) throw new Error(UNTOLD); return read(a); });
  const options = {stages, lint, lintOptions, host: {...host, text: once(host.text), look: once(host.look)}};
  let build = createStagedBuild(options);
  const listeners = new Set();
  const chat = [];        // [{from: 'person' | 'agent', text}], as the page shows it
  const inbox = [];       // what the person did that the agent has not been given yet
  let pointing = [];      // [{kind, id}]: what the person clicked on the drawing, for their next message
  let waiter = null;      // the one next() that is waiting, if any

  function deliver(event) {
    if (waiter) { const w = waiter; waiter = null; w(event); } else inbox.push(event);
  }
  function next({timeoutMs = waitMs} = {}) {
    if (inbox.length) { const e = inbox.shift(); save(); return Promise.resolve(e); }
    return new Promise(done => {
      // a second wait takes over from the first, which ends with nothing
      waiter?.(null);
      const mine = e => { clearTimeout(timer); done(e); };
      const timer = setTimeout(() => { if (waiter === mine) waiter = null; done(null); }, timeoutMs);
      waiter = mine;
    });
  }
  function say(text) {
    chat.push({from: 'agent', text: String(text)});
    changed();
  }
  const CHAT = {
    [WAIT]: async () => ({ok: true, result: (await next()) ?? NOTHING_YET}),
    [SAY]: async a => {
      if (typeof a?.text !== 'string' || !a.text.trim()) return {ok: false, refused: 'say: `text` is required: what to say, in plain words.'};
      say(a.text);
      return {ok: true, result: 'said'};
    },
  };

  async function submit() {
    const r = await build.submit();
    if (!r.ok) return r;
    const result = {passed: r.passed, failures: r.failures, review: r.review ? 'open' : 'not open'};
    if (!r.review) {
      result.attemptsLeft = r.attemptsLeft;
      result.say = 'The checks failed, so no stage review opened. Fix the failures and submit again.';
    } else {
      result.say = r.passed
        ? 'The stage review is open. The person answers it on the page: wait for their verdict.'
        : 'The checks still fail and the attempts are used up, so the stage review is open with the failures listed. '
          + 'The person says what to do next: wait for their verdict.';
      // a reopened stage: what the approved stages after it answered when checked again
      if (r.review.later) {
        result.later = r.review.later;
        const back = r.review.later.filter(l => !l.passed).map(l => l.stage);
        if (back.length) {
          result.say += ` If the person approves, the ${back.join(' and ')} ${back.length > 1 ? 'stages come' : 'stage comes'} back to review, `
            + `because ${back.length > 1 ? 'their' : 'its'} checks now fail.`;
        }
      }
    }
    return {ok: true, result};
  }

  function verdict(answer) {
    const later = build.review()?.later ?? [];
    const r = build.verdict(answer);
    if (!r.ok) return r;
    const done = build.record().actions.at(-1);
    const stage = r.approved ? done.stage : r.stage;
    // a stage of a side run is named with the part it builds
    const part = done.part ?? null;
    const name = `${capitalise(stage)} stage${part ? ` of ${part}` : ''}`;
    const built = !r.built ? null : {built: r.built,
      say: `The part ${r.built.part} is built, and the ${r.next} stage is open again. Place the part with the tools of that stage.`};
    // the later stages an approval sent back, each with the failures the agent is to fix
    const returned = (r.returned ?? []).map(id => ({stage: id, failures: later.find(l => l.stage === id).failures}));
    const back = !returned.length ? '' : ` The ${r.returned.join(' and ')} ${returned.length > 1 ? 'stages come' : 'stage comes'} back to review: `
      + `${returned.length > 1 ? 'their' : 'its'} checks now fail.`;
    chat.push({from: 'review', text: r.approved ? `${name} approved.${back}${built ? ' The part is built.' : ''}` : `${name}, not approved: ${r.notes}`});
    const of = part ? {part} : {};
    deliver(r.approved ? {type: 'verdict', stage, ...of, approved: true, next: r.next, ...(returned.length ? {returned} : {}), ...built}
      : {type: 'verdict', stage, ...of, approved: false, notes: r.notes});
    changed();
    return r;
  }

  // THE PERSON REOPENS AN APPROVED STAGE (Portrayal #1994). It is theirs to do,
  // as a verdict is: no tool does it. The agent is told through next, like a
  // verdict, and the stages after the reopened one stay approved.
  // A stage of a built part is reopened by its id and the part's ref
  // (Portrayal #1997): that goes back into the part's side run.
  function reopen(stage, {part} = {}) {
    if (held) return {ok: false, refused: HELD};
    const r = build.reopen(stage, part ? {part} : undefined);
    if (!r.ok) return r;
    const of = r.part ? ` of ${r.part}` : '';
    chat.push({from: 'review', text: `${capitalise(r.reopened)} stage${of} reopened.`});
    deliver({type: 'reopened', stage: r.reopened, ...(r.part ? {part: r.part} : {}), closed: r.closed, kept: r.kept,
      say: `The person reopened the ${r.reopened} stage${of}, and its tools work again. Ask what to change if they have not said, `
        + 'make the change, then submit the stage for review.'
        + (r.left ? ` The part ${r.left} was being built: its side run is left as it stands, and build_component goes back into it.` : '')
        + (r.closed ? ` The review of the ${r.closed} stage was closed: submit that stage again when it is open.` : '')
        + (r.kept.length ? ` The ${r.kept.join(' and ')} ${r.kept.length > 1 ? 'stages stay' : 'stage stays'} approved, and `
          + `${r.kept.length > 1 ? 'their' : 'its'} checks run again when you submit.` : '')});
    changed();
    return r;
  }

  // WHAT THE PERSON POINTS AT (spec #1984, story 33). They click a thing on the
  // drawing and their next message carries it, named as the agent knows it:
  // the kit's build.pointable() gives each thing's box and its words. A thing
  // that is gone is not pointed at any more.
  const pointed = () => {
    const there = build.pointable();
    return pointing.map(p => there.find(x => x.kind === p.kind && x.id === p.id)).filter(Boolean).map(({kind, id, says}) => ({kind, id, says}));
  };
  function point(kind, id) {
    if (held) return {ok: false, refused: HELD};
    if (!build.pointable().some(x => x.kind === kind && x.id === id)) return {ok: false, refused: `There is no ${kind} ${id} on the drawing.`};
    const at = pointing.findIndex(p => p.kind === kind && p.id === id);
    if (at < 0) pointing.push({kind, id}); else pointing.splice(at, 1);
    changed();
    return {ok: true, pointed: at < 0};
  }

  // The stage the action list is about: the open one, or the last one worked
  // on once every stage is approved.
  function listed() {
    const record = build.record();
    const open = build.stage();
    const stage = open?.id ?? record.actions.at(-1)?.stage ?? null;
    // a stage of a side run lists the actions made on its own part
    return stage ? stageActions(record, stage, open?.part ?? null) : [];
  }

  let notice = '';
  let held = false;       // the store holds work this page could not reopen
  let work = 1;           // which work this is: it changes only when the person starts over
  let saving = Promise.resolve();
  function save() {
    if (held) return;       // work that could not be reopened stays as it was saved
    const doc = {format: DOC_FORMAT, record: build.record(), chat: chat.map(c => ({...c})), inbox: inbox.map(e => ({...e})), told: {...told}, work,
      pointing: pointing.map(p => ({...p}))};
    saving = saving.then(() => store.save(doc)).catch(e => { notice = `This work could not be saved in the browser: ${e.message}`; });
  }

  const saved = await store.load();
  if (saved) {
    try {
      if (saved.format !== DOC_FORMAT) throw new Error(`it is in format ${JSON.stringify(saved.format)}, and this page reads format ${DOC_FORMAT}`);
      build = await replayRecord(saved.record, options);
      chat.push(...(saved.chat ?? []));
      inbox.push(...(saved.inbox ?? []));
      Object.assign(told, saved.told);
      work = saved.work ?? 1;
      pointing = (saved.pointing ?? []).map(p => ({...p}));
    } catch (e) {
      held = true;
      notice = `The work saved in this browser could not be reopened: ${e.message}. It stays saved until you start a new device.`;
    }
  }

  function view() {
    const sources = build.sources();
    // each built face has a figure of its own, and the page shows the face the open stage builds
    const under = f => (f ? {figure: {name: f.document, page: f.page, width: f.width, height: f.height, dpi: f.dpi ?? null},
                             use: f.use, status: f.status, placement: f.status.placement} : null);
    const underlays = {front: under(sources.faces.front.figure), rear: under(sources.faces.rear.figure)};
    const face = (build.review()?.face ?? build.stage()?.face) === 'rear' ? 'rear' : 'front';
    return {
      notice,
      work,
      device: build.record().device,
      stage: build.stage(),
      stages: build.stages(),
      runs: build.runs(),
      part: build.part(build.review()?.part ?? build.stage()?.part),
      review: build.review(),
      actions: listed(),
      files: build.files(),
      sources,
      candidates: build.candidates(),
      pointable: build.pointable(),
      pointed: pointed(),
      face,
      underlay: underlays[face],
      underlays,
      ports: build.ports(),
      finished: build.finished(),
      told: {...told},
      chat: chat.map(c => ({...c})),
    };
  }
  const changed = () => { save(); const v = view(); for (const fn of listeners) fn(v); };

  // A WORK DOWNLOADED ELSEWHERE IS OPENED HERE (Portrayal #1998). `given` is
  // {record, chat}, as staged-submit.js reads them from a zip. The record is
  // replayed: no lint, no model and no host runs, and no document is needed.
  // It replaces the work in this browser only once it has replayed; a record
  // that does not is refused in words and nothing here changes.
  async function openWork(given) {
    let opened;
    try {
      opened = await replayRecord(given.record, options);
    } catch (e) {
      return {ok: false, refused: `This download could not be reopened: ${String(e.message).replace(/^replayRecord: /, '')}. The work in this browser is unchanged.`};
    }
    build = opened;
    work += 1;
    held = false;
    notice = '';
    chat.length = 0;
    chat.push(...(given.chat ?? []).map(c => ({...c})));
    inbox.length = 0;
    pointing = [];
    changed();
    return {ok: true};
  }

  return {
    openWork,
    async startOver() {
      build = createStagedBuild(options);
      work += 1;
      held = false;
      notice = '';
      chat.length = 0;
      inbox.length = 0;
      pointing = [];
      changed();
    },
    tools({chat: withChat = false, all = false} = {}) {
      // every tool this session can ever offer, whatever is open now: for a
      // connection that must declare its tools once (call still refuses, in
      // words, the ones that are not open). A tool a later stage offers again
      // is listed once.
      if (all) {
        const every = new Map([...stages.stages, ...(stages['side-runs'] ?? []).flatMap(r => r.stages)].flatMap(s => s.tools).map(t => [t.name, t]));
        return [...(withChat ? CHAT_TOOLS : []), ...every.values(), SUBMIT_TOOL];
      }
      const own = held ? [] : build.tools();
      return [...(withChat ? CHAT_TOOLS : []), ...(own.length ? [...own, SUBMIT_TOOL] : [])];
    },
    async call(name, args) {
      if (Object.hasOwn(CHAT, name)) return CHAT[name](args);
      if (held) return {ok: false, refused: HELD};
      const r = name === SUBMIT ? await submit() : await build.call(name, args);
      changed();
      return r;
    },
    next,
    say,
    // What every connection tells its AI, and the rear's sentence for a stage
    // that builds the rear (Portrayal #1996: the rear's stages are the
    // front's again, so the AI is told which face the tools write now).
    rules: (stage = null) => agentRules(stages, stage),
    note(text) { chat.push({from: 'page', text: String(text)}); changed(); },
    person(text) {
      // what they pointed at goes with this message, and is used up by it
      const at = pointed();
      pointing = [];
      chat.push({from: 'person', text: String(text), ...(at.length ? {pointed: at.map(p => p.says)} : {})});
      deliver({type: 'message', text: String(text), ...(at.length ? {pointed: at} : {})});
      changed();
    },
    point,
    verdict,
    reopen,
    tell(what) {
      if (!Object.hasOwn(told, what)) throw new TypeError(`there is nothing named ${what} to tell the person`);
      told[what] = true;
      changed();
    },
    saved: () => saving,
    record: () => build.record(),
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    view,
  };
}
