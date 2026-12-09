// THE API KEY CONNECTION (Portrayal #1990, spec #1984): the visitor's own
// Anthropic key, and the provider called straight from this page. It attaches
// to the session (staged-session.js) and to nothing else: what the person does
// comes from session.next, the model's tool calls go through session.call, and
// its words go to the chat through session.say. Pure: no DOM and no storage of
// its own (fetch and the two storages are handed in), so tests/add/ holds it
// under Node with the provider's replies scripted.
//
//   const c = createApiConnection({session});
//   c.connect(key)       start answering with this key
//   c.disconnect()       stop; the conversation and anything unanswered are kept
//   c.state()            {connected, busy, tokens: {input, output}}
//   aiStatus(state, relay)   the page's one line on whether an AI is there
//   c.on(fn)             fn(state) after every change; returns the unsubscribe
//   c.stop()             end for good (a test's tidy-up)
//
// WHAT THE MODEL IS GIVEN comes from the stage definition, through the
// session: the open stage's title, what it produces, its checks and its
// instructions (the guide's section, whole), and the tools' names,
// descriptions and schemas. The rules every connection gives its AI (where a
// size may come from, that the person reads only the page) are the stage
// definitions' too: session.rules(), which the relay's prompt states word for
// word as well (ADR 0004). This file adds what is THIS connection's own,
// FRAMING: how the page works for a model that answers in text, and that the
// guide's shell commands are done by the page's tools here.
//
// THE MODEL THE PANEL NAMES IS THE ONE THAT ANSWERS. The request carries no
// `fallbacks` and no fallback beta, so the provider never hands a declined
// request to another model. A request its safety check declines ends with
// stop_reason "refusal", and the page says so in the chat.
//
// THE REQUEST NEVER CHANGES BEHIND THE MODEL. The provider ties a model's
// thinking to the system prompt, the tool list and every earlier message, so
// all three only ever grow at the end:
//   - the system prompt is the framing, fixed;
//   - the tools are every tool the session can ever offer, declared once
//     (session.tools({all: true})). The session refuses, in words, a call to
//     one that is not open, and the model is told which are open;
//   - a stage's instructions arrive in a user turn when the stage opens.
// That is also what lets the provider's cache hold the conversation so far.
//
// ONE CONVERSATION PER WORK (Portrayal #1992). A work opens on the sources
// stage with no device: the model names it with set_device, and may correct
// the name. So a work is told apart by session.view().work, which changes
// only when the person starts over, and never by the device.
//
// A PICTURE IS SENT AS A PICTURE. look_at_page answers with `image:
// {mediaType, data}`. The model is given it as an image block inside the tool
// result, with the rest of the answer (the numbers that turn a point on the
// picture into figure pixels) as text beside it.
//
// THE KEY is sent to PROVIDER and nowhere else: this file has no other
// address in it, and the page's Content-Security-Policy allows no other.

import {pictured, stageFacts} from './staged-connection.js';

// EVERY LITERAL THE PROVIDER READS, each with the page of Anthropic's
// documentation it was checked against (2026-12-08). The pages are under
// https://platform.claude.com/docs/en/.
//
// The endpoint: api/messages/create ("Create a Message", POST /v1/messages).
export const PROVIDER = 'https://api.anthropic.com/v1/messages';
// The model id: about-claude/models/overview. Claude Opus 5.5, an id with no
// date suffix. Which model the page uses is the owner's choice, not this file's.
export const MODEL = 'claude-opus-5-5';
// The `anthropic-version` header: api/versioning. 2026-10-21 is the latest
// version; api/migration-2026-10-21 lists what it refuses in a Messages
// request (temperature, top_p, top_k; a text block with citations in a user
// turn; a document block in an assistant turn). This file sends none of them.
const VERSION = '2026-10-21';
// `max_tokens`: api/messages/create. Not streamed, so it stays at the size the
// documentation suggests for a request that must finish inside one response.
const MAX_TOKENS = 16000;
// `output_config.effort`: build-with-claude/effort. It sits inside
// output_config, never at the top level; `medium` is also this model's default.
const EFFORT = 'medium';
// `cache_control` (in post, below): build-with-claude/prompt-caching,
// "Automatic caching". It is a TOP-LEVEL field of the request, not a field of
// a content block: the provider puts the marker on the last block it can cache
// and moves it forward as the conversation grows.
const CACHE = {type: 'ephemeral'};
// The header that lets a page call the API with the visitor's own key. It is
// what the provider's TypeScript SDK sends for `dangerouslyAllowBrowser: true`
// (github.com/anthropics/anthropic-sdk-typescript, src/client.ts); the
// documentation pages above do not list it.
const FROM_A_BROWSER = {'anthropic-dangerous-direct-browser-access': 'true'};
// The error statuses and their types (plainError and RETRIED, below): api/errors.
// One answer from the person may take many tool calls; this many requests
// with no word to the person is a loop, and it is stopped.
const MAX_REQUESTS = 40;
const RETRIES = 2;

const FRAMING = rules => `You are building a model of a piece of network hardware for Portrayal, an open library of hardware drawings, on Portrayal's "Add a device" web page. You work with one person, usually a network engineer and not a programmer. They watch the device being drawn as you build it.

How the page works:
- The device is built in stages. One stage is open at a time. The first stage reads the person's documents and names the device: nothing about the device is asked of the person on a form. The page gives you each stage's instructions when it opens, inside <stage> tags in a message marked as from the page.
- You change the device only by calling the page's tools. Each stage has its own tools; a tool whose stage is not open is refused with a sentence that says why.
- The stage instructions are a section of Portrayal's modelling guide, which was written for someone working in a checkout of the repository. Where it tells the reader to run shell commands, edit device.yaml, run the linter or build and look at a render, the page does that here: the tools write the file, the page draws it after every call, and the page runs the stage's checks when you submit. Never ask the person to run a command, open a file or install anything. Parts of the guide that need something this page does not give you yet can be left: say so in a sentence if it matters.
- When the stage's work is done, call submit_stage_for_review. The page runs the checks. If they fail it tells you what failed: fix that and submit again. If a stage review opens, the person answers it on the page, and their verdict comes to you as the next message: an approval, or notes saying what is wrong.
- Lines marked "[From the page]" are the page speaking, not the person.

How to work:
${rules.map(r => `- ${r.says}`).join('\n')}
- Everything you write is shown to the person in the page's chat: that is how you answer them. Millimetres unless they use something else.
- The person's documents are read with the page's tools. A look at a page comes back as a picture, with the numbers that turn a point on the picture into pixels of the figure.
- When the person corrects something, make the change with a tool, say what changed, and submit the stage again if it was under review.`;

class ProviderError extends Error {
  constructor({status = 0, type = '', message = ''}) { super(message); this.status = status; this.type = type; }
}

// A provider error, in words for the person. Branches on the status and the
// error type only; the provider's own sentence is quoted where it is the
// useful part, never matched.
export function plainError(e, model = MODEL) {
  const quoted = e.message ? ` Anthropic said: "${e.message}"` : '';
  const kept = ' Your message is kept: type anything to try again.';
  if (!(e instanceof ProviderError)) return `Something went wrong on this page while talking to Anthropic: ${e.message}.${kept}`;
  if (!e.status) return `This page could not reach Anthropic. Check your internet connection.${kept}`;
  if (e.status === 401) return 'Anthropic did not accept the key. Check it and enter it again. Your message is kept and is sent as soon as a key works.';
  if (e.status === 402) return `Anthropic says there is a billing problem on this key's account, such as no credit left.${quoted}${kept}`;
  if (e.status === 403) return `This key is not allowed to do this.${quoted}${kept}`;
  if (e.status === 404) return `This key's account cannot use the model ${model}.${quoted}`;
  if (e.status === 429) return `Anthropic says this key has sent too much for now, or has reached its spending limit. Wait a minute.${kept}`;
  if (e.status === 413) return `The conversation has grown too large for Anthropic to take.${quoted}`;
  if (e.status === 529 || e.status >= 500) return `Anthropic is overloaded or having trouble right now. Wait a moment.${kept}`;
  return `Anthropic could not take the request.${quoted}${kept}`;
}

const RETRIED = new Set([429, 500, 502, 503, 504, 529]);

export function createApiConnection({session, fetch = globalThis.fetch.bind(globalThis), model = MODEL, waitMs, retryMs = 1000}) {
  let key = null;
  let ended = false;
  let busy = false;
  let owed = false;         // a user turn the model has not answered yet
  let wake = null;          // the loop, asleep until a key is given
  const tokens = {input: 0, output: 0};
  const listeners = new Set();

  // The conversation with the provider. It is this tab's only: after a
  // reload a new one starts, and is told how the page stands.
  let messages = [];
  let tools = null;         // declared at the conversation's first request, then never changed
  // The system prompt: this connection's framing round the stage definitions'
  // rules. Read once, so it is the same bytes in every request of the tab.
  const system = FRAMING(session.rules().rules);
  let about = null;         // the work this conversation is about (session.view().work)
  let briefed = null;       // the stage whose instructions the model was last given
  let given = new Set();    // every stage whose instructions this conversation holds

  const state = () => ({connected: key !== null, busy, tokens: {...tokens}});
  const changed = () => { const s = state(); for (const fn of listeners) fn(s); };

  // ---- what the page tells the model -------------------------------------------
  // What a stage is told of is stageFacts, which the relay's read_stage answers with too.
  function stageBrief(stage) {
    given.add(stage.id);
    const facts = stageFacts(session, stage);
    return [
      `<stage id="${facts.id}" title="${facts.title}">`,
      ...(facts.rear ? [facts.rear] : []),
      `This stage produces: ${facts.produces}`,
      `The page checks, when you submit: ${facts.checks.join(' ')}`,
      `Tools open in this stage: ${facts.tools.join(', ')}`,
      'Instructions, from the modelling guide:',
      facts.instructions,
      '</stage>',
    ].join('\n');
  }

  // How the page stands, for a conversation that is starting: a new work, or
  // one already under way that this tab reloaded.
  function opening(view, event) {
    const d = view.device;
    const lines = [d ? `[From the page] The device is the ${d.manufacturer} ${d.model} (library path ${d.vendor}/${d.name}).`
      : '[From the page] No device is named yet. The first stage names it, from the person\'s documents and what they tell you.'];
    const earlier = view.chat.slice();
    // the event being handed over now is the chat's last line; it is not "earlier"
    if (event.type === 'message' && earlier.at(-1)?.from === 'person' && earlier.at(-1).text === event.text) earlier.pop();
    if ((event.type === 'verdict' || event.type === 'reopened') && earlier.at(-1)?.from === 'review') earlier.pop();
    if (earlier.length || view.files.length) {
      lines.push('This work was already under way when you joined: you have no memory of it, so read how it stands.');
      for (const f of view.files) lines.push(`<file path="${f.path}">\n${f.text}\n</file>`);
      if (earlier.length) {
        lines.push('<chat-so-far>', ...earlier.map(c => `${c.from === 'person' ? 'Person' : c.from === 'agent' ? 'AI' : 'Page'}: ${c.text}`), '</chat-so-far>');
      }
    }
    return lines.join('\n');
  }

  function standing(view) {
    if (view.stage?.state === 'open') { briefed = view.stage.id; return `[From the page] The open stage is "${view.stage.title}".\n${stageBrief(view.stage)}`; }
    if (view.stage) return `[From the page] The "${view.stage.title}" stage is waiting for the person's stage review. Nothing can be changed until they answer it.`;
    return '[From the page] Every stage this page has is approved. There is nothing more to build here yet.';
  }

  function eventWords(event, view) {
    // what the person clicked on the drawing goes with their words, named as the tools made it
    if (event.type === 'message') {
      return !event.pointed?.length ? event.text
        : `${event.text}\n[From the page] The person is pointing at ${event.pointed.map(p => p.says).join('; and at ')}.`;
    }
    // the person reopened an approved stage: the session's own sentence says what follows
    if (event.type === 'reopened') return `[From the page] ${event.say}`;
    // a stage of a side run is named with the part it builds (Portrayal #1997)
    const stage = `the ${event.stage} stage${event.part ? ` of ${event.part}` : ''}`;
    if (!event.approved) return `[From the page] The person did not approve ${stage}, and it is open again. Their notes: ${event.notes}`;
    // a later stage an approval sent back, with the failures to fix
    const back = (event.returned ?? []).map(r => `The ${r.stage} stage came back to review, because its checks now fail: `
      + `${r.failures.map(f => `${f.rule ?? f.check}: ${f.message}`).join(' ')} `).join('');
    // the approval that finished a part: the session's own sentence says where the work is
    if (event.built) return `[From the page] The person approved ${stage}. ${back}${event.say}`;
    return `[From the page] The person approved ${stage}. ${back}`
      + (view.stage ? `The next stage is "${view.stage.title}".` : 'Every stage this page has is now approved: there is nothing more to build here yet. Tell the person so, briefly.');
  }

  function userTurn(event) {
    const view = session.view();
    if (view.work !== about) {         // the person started over: another conversation
      messages = [];
      tools = null;
      briefed = null;
      given = new Set();
      about = view.work;
    }
    const content = [];
    if (!messages.length) {
      content.push({type: 'text', text: opening(view, event)});
      if (!(event.type === 'verdict' && event.approved)) content.push({type: 'text', text: standing(view)});
    }
    content.push({type: 'text', text: eventWords(event, view)});
    // a stage that has just opened brings its instructions with it
    if (view.stage?.state === 'open' && view.stage.id !== briefed) {
      briefed = view.stage.id;
      // The stage a side run came back to was open before the run, and the
      // conversation holds its instructions: only its tools are named again.
      content.push({type: 'text', text: event.built && given.has(view.stage.id)
        ? `[From the page] The open stage is "${view.stage.title}", as before the part was built. Tools open in this stage: ${session.tools().map(t => t.name).join(', ')}`
        : `[From the page]\n${stageBrief(view.stage)}`});
    }
    return {role: 'user', content};
  }

  // ---- the provider ---------------------------------------------------------
  async function post() {
    let got;
    try {
      got = await fetch(PROVIDER, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': VERSION,
          ...FROM_A_BROWSER,
        },
        body: JSON.stringify({
          model,
          max_tokens: MAX_TOKENS,
          output_config: {effort: EFFORT},
          cache_control: CACHE,
          system,
          tools,
          messages,
        }),
      });
    } catch (e) {
      throw new ProviderError({message: e.message});
    }
    if (got.ok) return got.json();
    const body = await got.json().catch(() => null);
    throw new ProviderError({status: got.status, type: body?.error?.type, message: body?.error?.message});
  }

  // The provider asks for these to be tried again; anything else is the person's to see.
  async function ask() {
    for (let tries = 0; ; tries++) {
      try {
        return await post();
      } catch (e) {
        if (!(RETRIED.has(e.status) && tries < RETRIES)) throw e;
        await new Promise(r => setTimeout(r, retryMs * 2 ** tries));
      }
    }
  }

  // `usage` of a response: api/messages/create, "usage". "Total input tokens in
  // a request is the summation of input_tokens, cache_creation_input_tokens,
  // and cache_read_input_tokens"; the two cache counts may be null.
  // output_tokens is the whole output, thinking included.
  function count(usage) {
    const u = usage ?? {};
    tokens.input += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    tokens.output += u.output_tokens ?? 0;
  }

  const answer = (use, value, bad = false) =>
    ({type: 'tool_result', tool_use_id: use.id, content: typeof value === 'string' ? value : JSON.stringify(value), ...(bad ? {is_error: true} : {})});

  // What the session answered a call, for the model. A picture in the answer
  // goes as a picture: as JSON text it would cost many tokens and show nothing.
  // (A tool_result's content may be text and image blocks: api/messages/create,
  // ToolResultBlockParam. An image block's source: build-with-claude/vision.)
  function called(use, r) {
    const got = pictured(r);
    if (!got.image) return answer(use, r);
    return {type: 'tool_result', tool_use_id: use.id, content: [
      {type: 'text', text: JSON.stringify({ok: true, result: got.rest})},
      {type: 'image', source: {type: 'base64', media_type: got.image.mediaType, data: got.image.data}},
    ]};
  }

  // One turn: ask, run what the model calls, ask again, until it has nothing
  // more to do before the person speaks.
  async function turn() {
    owed = false;
    busy = true;
    changed();
    try {
      tools ??= session.tools({all: true}).map(t => ({name: t.name, description: t.description, input_schema: t.inputSchema}));
      for (let n = 0; ; n++) {
        if (n === MAX_REQUESTS) {
          session.note(`The AI made ${MAX_REQUESTS} requests without finishing, so it was stopped. Say what you want it to do next.`);
          break;
        }
        const reply = await ask();
        count(reply.usage);
        changed();
        const content = reply.content ?? [];
        if (reply.stop_reason === 'refusal') {
          session.note('Anthropic\'s safety check declined to answer that. Nothing was changed. Try saying it another way.');
          break;
        }
        if (content.length) messages.push({role: 'assistant', content});
        for (const b of content) if (b.type === 'text' && b.text.trim()) session.say(b.text.trim());
        const uses = content.filter(b => b.type === 'tool_use');
        if (reply.stop_reason === 'max_tokens') {
          // a call that was cut off is not run, and is answered so the conversation can go on
          if (uses.length) messages.push({role: 'user', content: uses.map(u => answer(u, 'Not run: your answer was cut off at the length limit before this call was complete.', true))});
          session.note('The AI\'s answer was cut off at the length limit. Ask it to go on.');
          break;
        }
        if (reply.stop_reason === 'pause_turn') continue;
        if (!uses.length) break;
        const results = [];
        for (const u of uses) results.push(called(u, await session.call(u.name, u.input)));
        // A CALL CAN OPEN ANOTHER STAGE (Portrayal #1997): the one that starts a
        // side run, and the one that drops it. The stage that is open now is
        // briefed with the answers, as a stage a verdict opened is.
        const now = session.view().stage;
        if (now?.state === 'open' && now.id !== briefed) {
          briefed = now.id;
          results.push({type: 'text', text: given.has(now.id)
            ? `[From the page] The open stage is "${now.title}" again. Tools open in this stage: ${session.tools().map(t => t.name).join(', ')}`
            : `[From the page]\n${stageBrief(now)}`});
        }
        messages.push({role: 'user', content: results});
      }
    } catch (e) {
      if (e.status === 401) { key = null; owed = true; }    // the turn waits for a key that works
      session.note(plainError(e, model));
    }
    busy = false;
    changed();
  }

  async function run() {
    while (!ended) {
      if (key === null) { await new Promise(r => { wake = r; }); continue; }
      if (owed) { await turn(); continue; }
      const event = await session.next(waitMs ? {timeoutMs: waitMs} : undefined);
      if (ended) return;
      if (event) { const said = userTurn(event); messages.push(said); owed = true; }   // userTurn may start a new conversation
    }
  }
  run();

  return {
    connect(k) { key = String(k).trim(); wake?.(); wake = null; changed(); },
    disconnect() { key = null; changed(); },
    stop() { ended = true; key = null; wake?.(); },
    state,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

// THE PAGE'S ONE LINE ON WHETHER AN AI IS THERE, whichever connection it came
// by. `relay` is the subscription connection's state (relay-link.js: off,
// looking, relay, connected, refused). Only one of the two is ever on.
export function aiStatus({connected, busy}, relay = 'off') {
  if (connected) return busy ? 'The AI is working…' : 'The AI is waiting for you.';
  if (relay === 'connected') return 'Your Claude is connected through your subscription. Type in the chat box.';
  if (relay !== 'off') return 'No AI is connected yet: this page is waiting for Claude on your computer. What you type waits until it is.';
  return 'No AI is connected. What you type waits until one is.';
}

// WHERE THE KEY IS KEPT. By default in the tab's own storage: a reload of this
// tab still has it, another tab and a later visit do not, and closing the tab
// ends it. Only when the person asks is it kept on the device. One copy, in
// one place. `tab` and `device` are the browser's sessionStorage and
// localStorage; a browser that refuses them still holds the key in memory
// while the page is open.
const KEY_NAME = 'portrayal-add-anthropic-key';

export function keyStore({tab, device}) {
  let held = null;
  const attempt = fn => { try { return fn(); } catch { return null; } };
  return {
    load() {
      const here = attempt(() => tab.getItem(KEY_NAME));
      if (here) return {key: here, remembered: false};
      const kept = attempt(() => device.getItem(KEY_NAME));
      if (kept) return {key: kept, remembered: true};
      return held ? {key: held, remembered: false} : null;
    },
    save(key, {remember = false} = {}) {
      const [to, from] = remember ? [device, tab] : [tab, device];
      attempt(() => from.removeItem(KEY_NAME));
      const stored = attempt(() => { to.setItem(KEY_NAME, key); return true; });
      held = stored ? null : key;
    },
    forget() {
      held = null;
      attempt(() => tab.removeItem(KEY_NAME));
      attempt(() => device.removeItem(KEY_NAME));
    },
  };
}
