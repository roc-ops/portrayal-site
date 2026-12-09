// CONNECT BY SUBSCRIPTION (Portrayal #1991, spec #1984): the visitor's desktop
// Claude reaches the staged Add a device page through the local relay. Driven
// from outside, as a relay drives a page: it takes the page's tools, invokes
// one, and the asserts are on what it is answered and on what the session
// then shows. The relay here is a stand-in that speaks the relay's messages in
// memory; no socket opens and no relay starts. Time is a clock the test moves,
// so a silence of minutes costs nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession, WAIT_MS} from '../../site/add/staged-session.js';
import {readFileSync} from 'node:fs';
import {createRelayLink, claudeCommand, QUIET_MS, WIRE} from '../../site/add/relay-link.js';
import {relayConfig} from '../../site/agent/relay.js';
import {STAGES, SHEET, DEVICE, LOOK, PSU, host, lacking, sourced, toComponents, fronted} from './staged-work.mjs';

const PANEL = {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 2, table 1'};

function memory() {
  let doc = null;
  return {load: async () => doc, save: async d => { doc = structuredClone(d); }};
}
const session = (over = {}) => createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(), host: host(), ...over});

// A clock the test moves.
function clock() {
  let now = 0, ids = 0;
  const due = new Map();
  return {
    now: () => now,
    set: (fn, ms) => { due.set(++ids, {at: now + ms, fn}); return ids; },
    clear: id => { due.delete(id); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...due].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        due.delete(next[0]);
        next[1].fn();
      }
      now = end;
    },
  };
}

// THE RELAY, as a page meets it: a socket on the visitor's own machine that
// says server-hello, takes the page's hello and its tools, and invokes them
// for the agent behind it. This one is in memory. A socket the page asks for
// connects, or fails, a moment later on the test's clock, as a real one does.
function standIn(time) {
  const calls = new Map();
  let ids = 0;
  const r = {
    listening: false,
    refuses: false,       // a relay started with another page's --widget-origin
    dials: [],            // every socket the page asked for: [url, protocols]
    hello: null,          // what the page said of itself
    held: null,           // the tools the relay holds for this page now
    changed: [],          // each tools/changed the page sent
    pongs: 0,
    live: null,           // the page's socket, while one is connected
    socket(url, protocols) {
      r.dials.push([url, protocols]);
      const ws = {
        send(text) { assert.equal(r.live, ws, 'the page sends only on a connected socket'); r.hear(JSON.parse(text)); },
        close() { if (r.live === ws) { r.live = null; r.held = null; } ws.gone = true; },
      };
      time.set(() => {
        if (ws.gone) return;
        if (!r.listening) { ws.onerror?.({}); ws.onclose?.({}); return; }
        r.live = ws;
        ws.onopen?.({});
        r.say({type: 'server-hello', service: 'webmcp-local-relay', version: 1, host: '127.0.0.1', instanceId: 'stand-in', port: 9333});
      }, 20);
      return ws;
    },
    say(msg) { r.live.onmessage({data: JSON.stringify(msg)}); },
    hear(m) {
      if (m.type === 'hello') {
        r.hello = m;
        if (!r.refuses) return r.say({type: 'hello/accepted'});
        r.say({type: 'hello/rejected', reason: 'host-origin-not-allowed', message: 'Host page origin is not allowed by this relay.'});
        r.hangUp();
      } else if (m.type === 'tools/list') r.held = m.tools;
      else if (m.type === 'tools/changed') { r.held = m.tools; r.changed.push(m.tools.map(t => t.name)); }
      else if (m.type === 'result') { calls.get(m.callId)(m.result); calls.delete(m.callId); }
      else if (m.type === 'pong') r.pongs++;
      else assert.fail(`the page sent the relay a ${m.type}, which it does not take`);
    },
    // The relay goes away: the visitor closed the terminal, or Claude ended.
    hangUp() { const ws = r.live; r.live = null; r.held = null; ws?.onclose?.({}); },
    stop() { r.listening = false; r.hangUp(); },
    names: () => r.held?.map(t => t.name) ?? null,
    // What an agent gets back from a call: the JSON the page answered, and whether it is an error.
    invoke(toolName, args = {}) {
      assert.ok(r.held?.some(t => t.name === toolName) || toolName === 'add_cutout', `the relay holds no tool named ${toolName}`);
      return new Promise(done => {
        const callId = `c${++ids}`;
        calls.set(callId, result => done({isError: result.isError, answer: JSON.parse(result.content[0].text), content: result.content}));
        r.say({type: 'invoke', callId, toolName, args});
      });
    },
  };
  return r;
}

const PAGE = {origin: 'http://localhost:8932', url: 'http://localhost:8932/add.html', title: 'Add a device', tabId: 'tab-1'};

// A session, a stand-in relay and the link between them. `up` starts the
// relay and switches the link on, and lets the socket connect.
async function connected(over = {}) {
  const s = await session(over.session);
  const time = clock();
  const relay = standIn(time);
  const states = [];
  const link = createRelayLink({session: s, socket: relay.socket, timers: time, page: PAGE, onState: st => states.push(st.state)});
  const up = () => { relay.listening = true; link.on(); time.tick(100); };
  return {s, relay, time, states, link, up};
}

test('a relay that is listening is given the chat tools and the open stage\'s, and a call reaches the session', async () => {
  const {s, relay, up} = await connected();
  await sourced(s);
  up();
  assert.deepEqual(relay.dials, [['ws://127.0.0.1:9333', ['webmcp.v1']]]);
  assert.deepEqual(relay.hello, {type: 'hello', ...PAGE});
  assert.deepEqual(relay.names().slice(0, 4), ['wait_for_person', 'say', 'read_stage', 'list_sources']);
  assert.equal(relay.names().at(-1), 'submit_stage_for_review');
  // every stage's tools are there, the side run's among them (Portrayal #1997)
  assert.ok(relay.names().includes('remove_components') && relay.names().includes('set_part_body'));
  assert.ok(relay.names().includes('set_bay') && relay.names().includes('finish_proposal'));
  assert.ok(relay.names().includes('set_panel'));
  assert.equal(new Set(relay.names()).size, relay.names().length, 'a tool two stages offer is given once');
  assert.ok(relay.names().includes('underlay_measure'));
  assert.ok(relay.held.every(t => t.description && t.inputSchema?.type === 'object'));
  const set = await relay.invoke('set_panel', PANEL);
  assert.equal(set.isError, false);
  assert.deepEqual(set.answer.front, {w: 440, h: 43.6});
  assert.match(s.view().files[0].text, /width: 440/, 'the page draws what the desktop AI set');
});

test('the person types on the page and reads the answer there, and a refusal comes back as an error the agent can read', async () => {
  const {s, relay, up} = await connected();
  await sourced(s);
  up();
  s.person('Set the panel to 440 by 43.6 mm.');
  assert.deepEqual((await relay.invoke('wait_for_person')).answer, {type: 'message', text: 'Set the panel to 440 by 43.6 mm.'});
  await relay.invoke('say', {text: 'The panel is set.'});
  assert.deepEqual(s.view().chat.at(-1), {from: 'agent', text: 'The panel is set.'});
  const refused = await relay.invoke('add_cutout', {x: 1});
  assert.equal(refused.isError, true);
  assert.match(refused.answer.refused, /panel/, 'the refusal names the open stage');
});

test('a stage the person reopens reaches the desktop AI through its wait, and read_stage gives that stage again', async () => {
  const {s, relay, up} = await connected();
  await sourced(s);
  up();
  await relay.invoke('set_panel', PANEL);
  assert.equal(s.reopen('sources').ok, true);
  const told = (await relay.invoke('wait_for_person')).answer;
  assert.equal(told.type, 'reopened');
  assert.equal(told.stage, 'sources');
  assert.match(told.say, /The person reopened the sources stage, and its tools work again/);
  assert.equal((await relay.invoke('read_stage')).answer.stage.id, 'sources');
  // a tool of the reopened stage works again, and the panel waits its turn
  assert.equal((await relay.invoke('set_gap', {fact: 'weight', note: 'no document states it'})).isError, false);
  assert.match((await relay.invoke('set_panel', PANEL)).answer.refused, /not open yet\. It opens once the sources stage is approved/);
});

test('a part built in a side run reaches the desktop AI: read_stage gives the run\'s stage and its part, and the verdict says the part is built', async () => {
  const {s, relay, up} = await connected({session: {host: host(lacking)}});
  await toComponents(s);
  up();
  assert.equal((await relay.invoke('build_component', {ref: PSU})).isError, false);
  const read = (await relay.invoke('read_stage')).answer;
  assert.deepEqual([read.stage.id, read.stage.part], ['part-body', PSU]);
  assert.match(read.stage.instructions, /The body is the contract/);
  assert.deepEqual(read.tools, ['set_part_body', 'set_part_element', 'remove_part_elements', 'drop_component', 'submit_stage_for_review']);
  assert.match(read.say, /^This stage is of the part acme\/psu-150w@1, which is built in a side run\./);
  // a tool of the device's stage is refused in words while the part is built
  assert.match((await relay.invoke('place_component', {id: 'p1', ref: PSU})).answer.refused, /waits while the part acme\/psu-150w@1 is built/);
  await relay.invoke('set_part_body', {class: 'psu', w: 14.5, h: 10, description: 'Acme 150 W AC power supply.', source: 'Datasheet p. 7'});
  await relay.invoke('submit_stage_for_review');
  s.verdict({approved: true});
  assert.deepEqual((await relay.invoke('wait_for_person')).answer, {type: 'verdict', stage: 'part-body', part: PSU, approved: true, next: 'part-face'});
  await relay.invoke('draw_part_shape', {id: 'grille', shape: 'rect', x: 1.5, y: 1.5, w: 6, h: 7});
  await relay.invoke('submit_stage_for_review');
  s.verdict({approved: true});
  const done = (await relay.invoke('wait_for_person')).answer;
  assert.deepEqual([done.built, done.next], [{part: PSU, run: 'component'}, 'components']);
  assert.equal((await relay.invoke('read_stage')).answer.stage.id, 'components');
});

test('the work opens on the sources stage with no device: read_stage gives that stage, and the AI names the device by a tool', async () => {
  const {s, relay, up} = await connected();
  up();
  const sources = STAGES.stages.find(st => st.id === 'sources');
  const got = (await relay.invoke('read_stage')).answer;
  assert.equal(got.stage.id, 'sources');
  assert.equal(got.stage.instructions, sources.instructions);
  assert.deepEqual(got.tools.slice(0, 4), ['list_sources', 'read_page', 'look_at_page', 'set_device']);
  assert.match(got.say, /Build this stage with its tools/);
  const named = await relay.invoke('set_device', {...DEVICE, form: 'fixed', document: SHEET, page: 1});
  assert.equal(named.isError, false);
  assert.deepEqual(s.view().device, {...DEVICE, profile: 'networking'});
});

test('a look at a page reaches the AI as a picture, with the numbers that go with it as text', async () => {
  const {s, relay, up} = await connected();
  up();
  const early = await relay.invoke('look_at_page', {document: SHEET, page: 2});
  assert.equal(early.isError, true);
  assert.match(early.answer.refused, /has not been told yet/);
  assert.deepEqual(early.content.map(c => c.type), ['text']);
  s.tell('provider');
  const looked = await relay.invoke('look_at_page', {document: SHEET, page: 2});
  assert.equal(looked.isError, false);
  const {image, ...numbers} = LOOK;
  assert.deepEqual(looked.answer, {document: SHEET, page: 2, ...numbers}, 'the text holds no base64');
  assert.deepEqual(looked.content[1], {type: 'image', data: image.data, mimeType: 'image/png'});
  assert.equal(looked.content.length, 2);
  // an answer with no picture is one text item, as before
  assert.deepEqual((await relay.invoke('read_page', {document: SHEET, page: 2})).content.map(c => c.type), ['text']);
});

test('read_stage gives the open stage\'s instructions from the stage definitions, and says when its review is waiting', async () => {
  const {s, relay, up} = await connected();
  await sourced(s);
  up();
  const panel = STAGES.stages.find(st => st.id === 'panel');
  let got = (await relay.invoke('read_stage')).answer;
  assert.deepEqual(got.stage, {id: 'panel', title: panel.title, produces: panel.produces, instructions: panel.instructions,
                               checks: panel.checks.map(c => c.says)});
  assert.deepEqual(got.tools, ['set_panel', 'underlay_measure', 'underlay_status', 'submit_stage_for_review']);
  assert.equal(got.review, 'not open');
  await relay.invoke('set_panel', PANEL);
  await relay.invoke('submit_stage_for_review');
  got = (await relay.invoke('read_stage')).answer;
  assert.equal(got.review, 'open');
  assert.deepEqual(got.tools, []);
});

test('the page waits for the AI and finds a relay that starts after it, with nothing pressed', async () => {
  const {relay, time, link, states} = await connected();
  assert.equal(link.state().state, 'off');
  link.on();
  assert.equal(link.state().state, 'looking');
  assert.match(link.state().says, /waiting for your AI/i);
  time.tick(60000);
  assert.ok(relay.dials.length >= 6, `in a minute with no relay the page tried ${relay.dials.length} times`);
  assert.ok(relay.dials.length <= 13, `and not so often that the browser slows its sockets to a crawl: ${relay.dials.length} times`);
  assert.equal(link.state().state, 'looking');
  relay.listening = true;       // the visitor runs the command now
  time.tick(10000);
  assert.equal(link.state().state, 'relay', 'within ten seconds of the relay starting the page has found it');
  assert.match(link.state().says, /found/i);
  assert.ok(relay.names().includes('wait_for_person'));
  const dials = relay.dials.length;
  time.tick(60000);
  assert.equal(relay.dials.length, dials, 'a socket that found the relay is left alone');
  assert.deepEqual(states, ['looking', 'relay']);
});

test('a silence does not end the session: the wait answers nothing-yet inside the relay\'s minute and the next call is heard', async () => {
  assert.ok(WAIT_MS <= 50000, 'the relay drops a call at about 60 seconds, so the wait must answer well before');
  const {s, relay, time, link, up} = await connected({session: {waitMs: 5}});
  up();
  for (let i = 0; i < 12; i++) {          // ten minutes of nobody typing
    const got = await relay.invoke('wait_for_person');
    assert.equal(got.isError, false);
    assert.equal(got.answer.type, 'nothing-yet');
    assert.match(got.answer.say, /call wait_for_person again/i);
    relay.say({type: 'ping'});
    time.tick(50000);
  }
  assert.equal(relay.pongs, 12, 'the relay\'s heartbeat is answered, or it hangs up after 25 seconds');
  assert.equal(link.state().state, 'connected');
  assert.equal(relay.dials.length, 1, 'the socket is the same one throughout');
  s.person('Still there?');
  assert.deepEqual((await relay.invoke('wait_for_person')).answer, {type: 'message', text: 'Still there?'});
});

test('an AI that stops is shown as gone, the page looks again, and it is connected again when the command is run again', async () => {
  const {s, relay, time, link, up} = await connected();
  up();
  await relay.invoke('say', {text: 'Hello.'});
  assert.equal(link.state().state, 'connected');
  relay.stop();                            // the visitor closes the terminal
  assert.equal(link.state().state, 'looking');
  assert.match(link.state().says, /has stopped/i);
  s.person('Are you there?');              // typed while nobody listens: it waits
  time.tick(30000);
  assert.match(link.state().says, /has stopped/i, 'it still says the AI stopped while it looks');
  relay.listening = true;                  // the command is run again
  time.tick(10000);
  assert.equal(link.state().state, 'relay');
  assert.deepEqual((await relay.invoke('wait_for_person')).answer, {type: 'message', text: 'Are you there?'});
  assert.equal(link.state().state, 'connected');
});

test('an AI that stops calling while its relay stays up is shown as quiet, not as connected', async () => {
  const {relay, time, link, up} = await connected();
  up();
  await relay.invoke('say', {text: 'Hello.'});
  time.tick(QUIET_MS - 1000);
  assert.equal(link.state().state, 'connected', 'a long think between calls is not a loss');
  time.tick(2000);
  assert.equal(link.state().state, 'relay');
  assert.match(link.state().says, /gone quiet/i);
  await relay.invoke('say', {text: 'Back.'});
  assert.equal(link.state().state, 'connected');
});

test('what the person types as the relay drops is not lost with the wait that took it', async () => {
  const {s, relay, time, up} = await connected();
  up();
  const waiting = relay.invoke('wait_for_person');   // the AI is waiting when its relay goes
  relay.stop();
  s.person('Make it 2 mm wider.');
  relay.listening = true;
  time.tick(10000);
  await new Promise(done => setTimeout(done, 5));      // the wait left running hands back what it took
  assert.deepEqual((await relay.invoke('wait_for_person')).answer, {type: 'message', text: 'Make it 2 mm wider.'});
  void waiting;
});

test('the relay holds every tool from the start, and the page refuses in words what is not open', async () => {
  const {s, relay, up} = await connected();
  up();
  const all = relay.names();
  assert.ok(all.includes('set_panel') && all.includes('submit_stage_for_review'), 'a later stage\'s tools are there before its stage opens');
  let got = await relay.invoke('set_panel', PANEL);
  assert.equal(got.isError, true);
  assert.match(got.answer.refused, /belongs to the panel stage, which is not open yet/);
  await sourced(s);
  assert.equal((await relay.invoke('set_panel', PANEL)).isError, false);
  await relay.invoke('submit_stage_for_review');
  got = await relay.invoke('set_panel', {...PANEL, width: 400});
  assert.match(got.answer.refused, /waiting for its stage review/);
  s.verdict({notes: 'About 2 mm too narrow.'});
  assert.deepEqual((await relay.invoke('wait_for_person')).answer, {type: 'verdict', stage: 'panel', approved: false, notes: 'About 2 mm too narrow.'});
  assert.equal((await relay.invoke('set_panel', {...PANEL, width: 442})).isError, false, 'the spoken correction is made');
  await relay.invoke('submit_stage_for_review');
  s.verdict({approved: true});
  got = await relay.invoke('set_panel', {...PANEL, width: 400});
  assert.equal(got.isError, true);
  assert.match(got.answer.refused, /approved and protected/, 'an edit to an approved stage is refused, in words the AI can pass on');
  assert.match(s.view().files[0].text, /width: 442/);
  assert.deepEqual(relay.names(), all);
  assert.deepEqual(relay.changed, [], 'the list never changes, so an AI never has to list twice in one page');
});

test('a relay that refuses this page\'s address is named, with the flag that fixes it, and the page keeps looking', async () => {
  const {relay, time, link, up} = await connected();
  relay.refuses = true;
  up();
  assert.equal(link.state().state, 'refused');
  assert.equal(link.state().says, 'Your relay refused this page. Start it with --widget-origin http://localhost:8932.');
  assert.equal(relay.held, null, 'a page that was refused sends no tools');
  time.tick(30000);
  assert.equal(link.state().state, 'refused', 'the refusal stays on show while the same relay runs');
  relay.refuses = false;                   // started again, with the right address
  time.tick(10000);
  assert.equal(link.state().state, 'relay');
});

test('a program on the relay\'s port that is not the relay is not taken for it', async () => {
  const {relay, time, link} = await connected();
  relay.listening = true;
  const real = relay.say;
  relay.say = msg => { if (msg.type !== 'server-hello') real(msg); };   // it accepts the socket and says nothing
  link.on();
  time.tick(60000);
  assert.equal(link.state().state, 'looking');
  assert.equal(relay.hello, null, 'the page says nothing of itself to a stranger');
  assert.ok(relay.dials.length > 3, 'and it keeps trying');
});

test('switched off, the socket is closed, nothing more is tried and nothing more is sent', async () => {
  const {relay, time, link, states, up} = await connected();
  up();
  link.off();
  assert.equal(relay.live, null);
  assert.equal(link.state().state, 'off');
  time.tick(600000);
  assert.equal(relay.dials.length, 1);
  assert.deepEqual(states, ['looking', 'relay', 'off']);
});

test('after a reload the relay is given the same tools and the AI picks up where the page was', async () => {
  const store = memory();
  const before = await connected({session: {store}});
  await sourced(before.s);
  const from = before.s.view().chat.length;
  before.up();
  await before.relay.invoke('set_panel', PANEL);
  await before.relay.invoke('say', {text: 'The panel is 440 by 43.6 mm.'});
  before.s.person('Make it 2 mm wider.');   // typed, and not yet given to the AI
  await before.s.saved();

  const after = await connected({session: {store}});   // the reload: a new page over the same saved work
  after.up();
  assert.equal(after.link.state().state, 'relay', 'the new page finds the relay as it opens');
  assert.equal(after.relay.hello.tabId, before.relay.hello.tabId, 'and tells it this is the same tab');
  assert.deepEqual(after.relay.names(), before.relay.names());
  assert.equal((await after.relay.invoke('read_stage')).answer.stage.id, 'panel');
  assert.deepEqual(after.s.view().chat.slice(from).map(c => c.text), ['The panel is 440 by 43.6 mm.', 'Make it 2 mm wider.']);
  assert.deepEqual((await after.relay.invoke('wait_for_person')).answer, {type: 'message', text: 'Make it 2 mm wider.'});
});

// A POSIX shell's reading of a command line made of bare words and single-quoted strings.
function shellWords(line) {
  const words = [];
  for (const m of line.matchAll(/'([^']*)'|(\S+)/g)) words.push(m[1] ?? m[2]);
  return words;
}

test('the one command starts Claude with the relay for this page\'s address, already told to loop on the page', () => {
  for (const origin of ['https://portrayal.dev', 'http://localhost:8932']) {
    const line = claudeCommand({origin, url: `${origin}/add.html`, rules: STAGES.agent.rules});
    assert.doesNotMatch(line, /\n/, 'it is one line');
    assert.equal(line.split("'").length, 5, 'two single-quoted strings and nothing a shell would read inside them');
    const [bin, p, prompt, ...flags] = shellWords(line);
    assert.deepEqual([bin, p], ['claude', '-p']);
    const at = flags.indexOf('--mcp-config');
    const config = JSON.parse(flags[at + 1]);
    const named = JSON.parse(relayConfig(origin));
    // the relay starts on the port it last used unless told: the page dials one port, so the command names it
    named.mcpServers.portrayal.args.push('--port', '9333');
    assert.deepEqual(config, named, 'the relay is the one the Rack Builder names, at the vendored version, on the port the page dials');
    assert.ok(flags.includes('--strict-mcp-config'));
    assert.deepEqual(flags.slice(flags.indexOf('--allowedTools') + 1), ['mcp__portrayal'], 'only the page\'s tools run unasked');
    for (const said of ['wait_for_person', 'say', 'read_stage', 'submit_stage_for_review', 'webmcp_list_tools', `${origin}/add.html`]) {
      assert.ok(prompt.includes(said), `the prompt names ${said}`);
    }
    assert.match(prompt, /never end your turn/i);
    // the rules every connection gives its AI are the stage definitions' own, word for word
    for (const rule of STAGES.agent.rules) assert.ok(prompt.includes(rule.says), `the prompt states the ${rule.id} rule`);
  }
  // a rule that would break the shell's quoting is refused, never pasted into a terminal
  assert.throws(() => claudeCommand({origin: 'https://portrayal.dev', url: 'https://portrayal.dev/add.html', rules: [{id: 'x', says: "the person's words"}]}), /single quote/);
  assert.throws(() => claudeCommand({origin: 'https://portrayal.dev', url: 'https://portrayal.dev/add.html'}), /rules/);
});

// THE WIRE IS WRITTEN OUT IN relay-link.js, so it can drift from the relay the
// command starts. The vendored relay client (vendor/mcp-b/widget.html) speaks
// the same protocol: every frame type and field the page relies on must still
// be in it, and the version the page was read against must be the vendored
// one. Re-vendoring another relay fails here until the wire is read again.
test('the wire the page speaks is still the vendored relay\'s: its version, its frames and their fields', () => {
  const vendored = readFileSync(new URL('../../vendor/mcp-b/VERSION', import.meta.url), 'utf8');
  const version = vendored.match(/^@mcp-b\/webmcp-local-relay (\S+)$/m)?.[1];
  assert.ok(version, 'vendor/mcp-b/VERSION names the relay\'s version');
  assert.equal(WIRE.relay, version, 'relay-link.js was read against the vendored relay');
  // and the command starts that same version
  assert.ok(relayConfig('https://portrayal.dev').includes(`@mcp-b/webmcp-local-relay@${WIRE.relay}"`));

  const client = readFileSync(new URL('../../vendor/mcp-b/widget.html', import.meta.url), 'utf8');
  const literal = word => new RegExp(`[\`'"]${word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}[\`'"]`);
  const field = name => new RegExp(`(?:[{,]${name}:|\\.${name}\\b)`);
  assert.match(client, literal(WIRE.protocol), `the subprotocol ${WIRE.protocol}`);
  assert.match(client, literal(WIRE.service), `the service name ${WIRE.service}`);
  assert.ok(client.includes(`version!==${WIRE.serviceVersion}`) || client.includes(`version===${WIRE.serviceVersion}`), 'the server-hello version');
  const frames = {...WIRE.fromRelay, ...WIRE.toRelay};
  assert.deepEqual(Object.keys(WIRE.fromRelay).sort(), ['hello/accepted', 'hello/rejected', 'invoke', 'ping', 'server-hello']);
  assert.deepEqual(Object.keys(WIRE.toRelay).sort(), ['hello', 'pong', 'result', 'tools/list']);
  for (const [type, fields] of Object.entries(frames)) {
    assert.match(client, literal(type), `the relay client no longer knows a frame of type ${type}`);
    for (const f of fields) assert.match(client, field(f), `the relay client no longer uses the field ${f} (frame ${type})`);
  }
  // the test can fail: a frame or a field nobody speaks is not found
  assert.doesNotMatch(client, literal('tools/replace'));
  assert.doesNotMatch(client, field('toolNamee'));
});

test('read_stage says when the open stage builds the rear face, with the same tools the front was built with', async () => {
  const {s, relay, up} = await connected();
  await fronted(s);
  up();
  const got = (await relay.invoke('read_stage')).answer;
  assert.deepEqual([got.stage.id, got.stage.face], ['rear-panel', 'rear']);
  assert.match(got.say, /^This stage builds the rear face\. .*in this stage they write the rear\..* Build this stage with its tools, then call submit_stage_for_review\.$/);
  assert.ok(got.tools.includes('choose_figure') && got.tools.includes('leave_face_out'));
});
