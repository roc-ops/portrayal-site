// THE STAGED ADD A DEVICE SESSION (Portrayal #1989, spec #1984): one proposal
// being built in build stages, as the page holds it. It is what an agent
// connection attaches to and what the page draws from. The stages, their tools,
// their checks and the rule for when a stage review opens are the kit's
// (createStagedBuild); this adds what a page needs round them. Pure: no DOM,
// no storage of its own and no model, so tests/add/ holds it under Node.
//
//   const s = await createSession({stages, lint, store});
//   await s.start({vendor, name, manufacturer, model});
//
// FOR AN AGENT CONNECTION
//   s.tools({chat})       [{name, description, inputSchema}], as they stand now.
//                         They change with the stage and its review, so ask
//                         again after every call and every event.
//   await s.call(name, a) {ok: true, result} or {ok: false, refused: '<why>'},
//                         plain JSON. Never throws on agent input.
//   await s.next({timeoutMs})
//                         the next thing from the person, or null when the
//                         time runs out: {type: 'message', text}, or
//                         {type: 'verdict', stage, approved: true, next} or
//                         {type: 'verdict', stage, approved: false, notes}
//   s.say(text)           the agent's words, onto the page's chat
//   s.note(text)          the connection's own words onto the chat, not the
//                         agent's: a provider error, in plain words
//   s.tools({all: true})  every tool the session can ever offer, for a
//                         connection that has to declare its tools once
//
// A connection that has a chat of its own to carry (an API loop: the person's
// words go in as user turns, the model's text comes out through say) uses next
// and say. One that has only tools (a desktop AI through the relay) asks for
// tools({chat: true}), which adds wait_for_person and say as tools over the
// same two.
//
// FOR THE PAGE
//   s.on(fn)              fn(view) after every change; returns the unsubscribe
//   s.view()              {notice, device, stage, review, actions, files, chat, underlay}. `review` is
//                         the kit's open stage review or null, and is the only
//                         thing the page shows a review from.
//   s.person(text)        what the person typed in the chat box
//   s.verdict({approved: true}) or s.verdict({notes})
//                         the person's answer to the open review; the kit's
//                         answer comes back, and the agent is given the verdict
//
// THE SOURCE UNDERLAY. The page opens a file and renders a page of it
// (source-load.js), then tells the session with s.figure({name, page, width,
// height, dpi}). From then on the agent has the underlay's calls as tools,
// underlay_set_scale to underlay_status, and view().underlay is {figure,
// status, placement}: placement is null until a scale is set. These tools are
// the page's, not a stage's: they are not in the action record, and they stay
// available during a review, so a figure can be nudged while the person looks.
// The sources stage (#1992) is where they will belong. The session keeps the
// underlay's numbers; the page keeps the file.
//
// SAVED AFTER EVERY STEP. `store` is {load() -> doc | null, save(doc)}, both
// async. The doc is plain JSON: {format: 1, record, chat, inbox, underlay}, where record
// is the kit's action record. createSession reads it and replays the record
// (no lint and no model runs), so a reload returns to the same stage, the same
// pending review, the same chat, and whatever the agent had not been given
// yet. `await s.saved()` resolves once everything so far is stored. A saved
// work the kit can no longer replay is left in the store untouched, the
// session opens empty, and view().notice says why.
//
// THE PAGE, NOT THE AGENT, DECIDES WHEN A REVIEW OPENS. The agent has one way
// to ask, submit_stage_for_review, and the kit opens the review only when the
// stage's checks pass or its attempt limit is reached. The tool answers at
// once and never waits for the person: the verdict arrives like a typed
// message, through next (or wait_for_person).
import {createStagedBuild, replayRecord} from './kit.js';
import {createUnderlay, callUnderlay, CALLS as UNDERLAY_CALLS} from './underlay.js';
import {capitalise} from './words.js';
import {stageActions} from './staged-actions.js';

export const SUBMIT = 'submit_stage_for_review';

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
    name: 'wait_for_person',
    description: 'Wait for the next thing from the person on the page: a message they typed, or their verdict on a '
      + 'stage review. If nothing has come yet the answer says so: call it again straight away. The person reads only '
      + 'the page, never your own chat.',
    inputSchema: {type: 'object', additionalProperties: false, properties: {}},
  },
  {
    name: 'say',
    description: 'Write to the chat on the page, where the person reads it. Use it for every answer and every question.',
    inputSchema: {type: 'object', additionalProperties: false, required: ['text'],
                  properties: {text: {type: 'string', minLength: 1, description: 'What to say, in plain words.'}}},
  },
];
const snake = name => name.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
// underlay_set_scale -> setScale, and so on, from the underlay's own call table
const UNDERLAY = new Map(Object.keys(UNDERLAY_CALLS).map(call => [`underlay_${snake(call)}`, call]));
const UNDERLAY_TOOLS = [...UNDERLAY].map(([name, call]) => ({
  name,
  description: `The source underlay: ${UNDERLAY_CALLS[call]} Points are in figure pixels, x right and y down from the `
    + 'figure\'s top-left; answers are in millimetres.',
  inputSchema: {type: 'object'},
}));
const NOTHING_YET = {type: 'nothing-yet', say: 'Nobody has typed yet. Call wait_for_person again straight away.'};

export async function createSession({stages, lint, lintOptions, store, waitMs = WAIT_MS}) {
  let build = null;
  const listeners = new Set();
  const chat = [];        // [{from: 'person' | 'agent', text}], as the page shows it
  const inbox = [];       // what the person did that the agent has not been given yet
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
    wait_for_person: async () => ({ok: true, result: (await next()) ?? NOTHING_YET}),
    say: async a => {
      if (typeof a?.text !== 'string' || !a.text.trim()) return {ok: false, refused: 'say: `text` is required: what to say, in plain words.'};
      say(a.text);
      return {ok: true, result: 'said'};
    },
  };

  let underlay = null;    // {figure, u}: the open figure and its underlay
  function callFigure(call, args) {
    const got = callUnderlay(underlay.u, call, args);
    changed();
    // an answer that is only a refusal reads as every other refusal does
    return got.ok === false && Object.keys(got).length === 2 ? {ok: false, refused: got.error} : {ok: true, result: got};
  }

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
    }
    return {ok: true, result};
  }

  function verdict(answer) {
    const r = build.verdict(answer);
    if (!r.ok) return r;
    const stage = r.approved ? build.record().actions.at(-1).stage : r.stage;
    const name = `${capitalise(stage)} stage`;
    chat.push({from: 'review', text: r.approved ? `${name} approved.` : `${name}, not approved: ${r.notes}`});
    deliver(r.approved ? {type: 'verdict', stage, approved: true, next: r.next}
      : {type: 'verdict', stage, approved: false, notes: r.notes});
    changed();
    return r;
  }

  // The stage the action list is about: the open one, or the last one worked
  // on once every stage is approved.
  function listed() {
    const record = build.record();
    const stage = build.stage()?.id ?? record.actions.at(-1)?.stage ?? null;
    return stage ? stageActions(record, stage) : [];
  }

  let notice = '';
  let saving = Promise.resolve();
  function save() {
    if (!build) return;
    const doc = {format: 1, record: build.record(), chat: chat.map(c => ({...c})), inbox: inbox.map(e => ({...e})),
                 underlay: underlay ? {figure: {...underlay.figure}, state: underlay.u.state()} : null};
    saving = saving.then(() => store.save(doc)).catch(e => { notice = `This work could not be saved in the browser: ${e.message}`; });
  }

  const saved = await store.load();
  if (saved) {
    try {
      if (saved.format !== 1) throw new Error(`it is in format ${JSON.stringify(saved.format)}, and this page reads format 1`);
      build = await replayRecord(saved.record, {stages, lint, lintOptions});
      chat.push(...(saved.chat ?? []));
      inbox.push(...(saved.inbox ?? []));
      if (saved.underlay) underlay = {figure: saved.underlay.figure, u: createUnderlay(saved.underlay.state)};
    } catch (e) {
      build = null;
      notice = `The work saved in this browser could not be reopened: ${e.message}. It stays saved until you start a new device.`;
    }
  }

  const view = () => ({
    notice,
    device: build ? build.record().device : null,
    stage: build ? build.stage() : null,
    review: build ? build.review() : null,
    actions: build ? listed() : [],
    files: build ? build.files() : [],
    underlay: underlay ? {figure: {...underlay.figure}, status: underlay.u.status(),
                          placement: underlay.u.status().pxPerMm ? underlay.u.placement() : null} : null,
    chat: chat.map(c => ({...c})),
  });
  const changed = () => { save(); const v = view(); for (const fn of listeners) fn(v); };

  return {
    async start(device) {
      build = createStagedBuild({stages, device, lint, lintOptions});
      notice = '';
      chat.length = 0;
      inbox.length = 0;
      underlay = null;
      changed();
    },
    tools({chat: withChat = false, all = false} = {}) {
      // every tool this session can ever offer, whatever is open now: for a
      // connection that must declare its tools once (call still refuses, in
      // words, the ones that are not open)
      if (all) return [...(withChat ? CHAT_TOOLS : []), ...stages.stages.flatMap(s => s.tools), SUBMIT_TOOL, ...UNDERLAY_TOOLS];
      const own = build ? build.tools() : [];
      return [...(withChat ? CHAT_TOOLS : []), ...(own.length ? [...own, SUBMIT_TOOL] : []), ...(underlay ? UNDERLAY_TOOLS : [])];
    },
    async call(name, args) {
      if (Object.hasOwn(CHAT, name)) return CHAT[name](args);
      if (!build) return {ok: false, refused: 'No device is started yet. The person starts one on the page.'};
      if (UNDERLAY.has(name)) {
        return underlay ? callFigure(UNDERLAY.get(name), args)
          : {ok: false, refused: `${name}: no figure is open. The person opens a PDF or an image on the page.`};
      }
      const r = name === SUBMIT ? await submit() : await build.call(name, args);
      changed();
      return r;
    },
    next,
    say,
    note(text) { chat.push({from: 'page', text: String(text)}); changed(); },
    person(text) {
      chat.push({from: 'person', text: String(text)});
      deliver({type: 'message', text: String(text)});
      changed();
    },
    verdict,
    figure({name, page, width, height, dpi}) {
      underlay = {figure: {name, page, width, height, dpi}, u: createUnderlay({width, height})};
      changed();
    },
    saved: () => saving,
    record: () => (build ? build.record() : null),
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    view,
  };
}
