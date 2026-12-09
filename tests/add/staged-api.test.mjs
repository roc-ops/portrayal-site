// THE API KEY CONNECTION (Portrayal #1990, spec #1984): the visitor's own key,
// the provider called from the page, and a model building the open stage
// through the session's tools. Driven from outside: a person types and gives
// verdicts on a real session, the provider's replies are scripted, and the
// asserts are on what was sent to the provider and on what the page shows.
// No model is called and no key is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../../site/add/staged-session.js';
import {aiStatus, createApiConnection, keyStore, MODEL, PROVIDER} from '../../site/add/staged-api.js';
import {STAGES, SHEET, DEVICE, LOOK, host, sourced, fronted} from './staged-work.mjs';

const PANEL = {width: 440, height: 43.6, depth: 300, ru: 1, source: 'The person said so'};
const KEY = 'sk-ant-test-not-a-key';

function memory() {
  let doc = null;
  return {load: async () => doc, save: async d => { doc = structuredClone(d); }};
}

// The provider, scripted: each request takes the next reply. A reply is a
// message's fields, or {status, error} for an error answer, or an Error to
// throw as a network that could not be reached.
function provider(replies) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({url, headers: init.headers, body: JSON.parse(init.body)});
    const r = replies.shift();
    if (!r) throw new Error('the script has no more replies');
    if (r instanceof Error) throw r;
    if (r.status) {
      return new Response(JSON.stringify({type: 'error', error: r.error}), {status: r.status, headers: r.headers});
    }
    return new Response(JSON.stringify({id: `msg_${requests.length}`, type: 'message', role: 'assistant', model: 'claude-opus-5-5',
      stop_reason: 'end_turn', usage: {input_tokens: 100, output_tokens: 10}, ...r}), {status: 200});
  };
  return {fetch, requests, left: () => replies.length};
}
const text = t => ({type: 'text', text: t});
const use = (id, name, input) => ({type: 'tool_use', id, name, input});

async function until(what, cond) {
  for (let i = 0; i < 500; i++) {
    if (await cond()) return;
    await new Promise(r => setTimeout(r, 2));
  }
  assert.fail(`never happened: ${what}`);
}

const create = store => createSession({stages: STAGES, lint: async () => ({problems: []}), store, host: host()});

// A session and a connection over the scripted provider. The work is taken to
// the panel stage first, by a stand-in agent, unless `panel` is false: then it
// is a new work, on the sources stage, with no device. `chat` is what was said
// from here on.
async function open(replies, {panel = true} = {}) {
  const session = await create(memory());
  if (panel) await sourced(session);
  const from = session.view().chat.length;
  const p = provider(replies);
  const connection = createApiConnection({session, fetch: p.fetch, waitMs: 20, retryMs: 1});
  const chat = () => session.view().chat.slice(from).map(c => [c.from, c.text]);
  return {session, connection, chat, ...p};
}

test('a typed message goes to the provider with the key, the stage\'s instructions and its tools; the model builds the panel and answers in the chat', async t => {
  const {session, connection, requests, chat} = await open([
    {stop_reason: 'tool_use', content: [{type: 'thinking', thinking: '', signature: 'sig1'}, text('I will set the panel.'), use('tu_1', 'set_panel', PANEL)]},
    {content: [text('The panel is 440 x 43.6 x 300 mm, 1 RU.')]},
  ]);
  t.after(() => connection.stop());
  connection.connect(KEY);
  session.person('It is a 1 RU switch, 440 x 43.6 x 300 mm.');
  await until('the model answered', () => chat().length === 3);

  assert.deepEqual(chat(), [
    ['person', 'It is a 1 RU switch, 440 x 43.6 x 300 mm.'],
    ['agent', 'I will set the panel.'],
    ['agent', 'The panel is 440 x 43.6 x 300 mm, 1 RU.'],
  ]);
  assert.match(session.view().files[0].text, /width: 440/, 'the model\'s call went through the page\'s tools');

  const [first, second] = requests;
  assert.equal(first.url, PROVIDER);
  assert.equal(first.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(first.headers['x-api-key'], KEY);
  assert.equal(first.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(first.headers['anthropic-version'], '2026-10-21');
  assert.equal(first.body.model, 'claude-opus-5-5');
  // THE MODEL THE PANEL NAMES IS THE ONE THAT ANSWERS: nothing in the request lets the provider hand it to another
  assert.equal(first.body.model, MODEL);
  assert.equal(first.headers['anthropic-beta'], undefined);
  assert.equal('fallbacks' in first.body, false);
  // the conversation so far is cached by the provider's automatic marker, which sits on the request itself
  assert.deepEqual(first.body.cache_control, {type: 'ephemeral'});

  // the tools are the stage definition's, in the provider's shape
  const panel = STAGES.stages.find(st => st.id === 'panel');
  const sent = first.body.tools.find(x => x.name === 'set_panel');
  assert.deepEqual(sent, {name: 'set_panel', description: panel.tools[0].description, input_schema: panel.tools[0].inputSchema});
  assert.ok(first.body.tools.some(x => x.name === 'submit_stage_for_review'));

  // the instructions are the stage definition's, whole, with what the person typed
  assert.equal(first.body.messages.length, 1);
  assert.equal(first.body.messages[0].role, 'user');
  const said = first.body.messages[0].content.map(b => b.text).join('\n');
  assert.ok(said.includes(panel.instructions), 'the guide\'s section is given as it is');
  assert.ok(said.includes(panel.produces));
  assert.ok(said.includes(panel.checks[0].says));
  assert.ok(said.includes('It is a 1 RU switch, 440 x 43.6 x 300 mm.'));
  assert.match(said, /Acme/);
  // and the model is told the guide's shell commands are the page's tools here
  assert.match(first.body.system, /commands/);
  assert.match(first.body.system, /tools/);
  // the rules every connection gives its AI are the stage definitions' own, word for word
  assert.equal(STAGES.agent.rules.length, 2);
  for (const rule of STAGES.agent.rules) assert.ok(first.body.system.includes(rule.says), `the system prompt states the ${rule.id} rule`);

  // the second request carries the model's turn back unchanged, then the tool's answer
  assert.deepEqual(second.body.messages[1], {role: 'assistant', content: [{type: 'thinking', thinking: '', signature: 'sig1'}, text('I will set the panel.'), use('tu_1', 'set_panel', PANEL)]});
  const result = second.body.messages[2].content[0];
  assert.equal(result.type, 'tool_result');
  assert.equal(result.tool_use_id, 'tu_1');
  assert.deepEqual(JSON.parse(result.content), {ok: true, result: {chassis: {width: 440, height: 43.6, depth: 300, ru: 1, mount: 'rack'}, front: {w: 440, h: 43.6}}});
});

test('what the person pointed at reaches the model with their message, named as the tools made it', async t => {
  const {session, connection, requests, chat} = await open([{content: [text('I will move the panel\'s opening.')]}, {content: [text('Yes?')]}]);
  t.after(() => connection.stop());
  // the stand-in agent carries the work to the cutouts, so there is an opening to click
  await session.call('set_panel', PANEL);
  await session.call('submit_stage_for_review', {});
  session.verdict({approved: true});
  await session.call('set_ears', {ears: 'separate', source: 'Install guide p. 12'});
  await session.call('submit_stage_for_review', {});
  session.verdict({approved: true});
  while (await session.next({timeoutMs: 1})) { /* the stand-in agent takes the two verdicts */ }
  await session.call('add_cutout_row', {prefix: 'p', count: 2, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  connection.connect(KEY);
  session.point('cutout', 'p2');
  session.person('this one is 2 mm too far right');
  await until('the model answered', () => chat().at(-1)?.[0] === 'agent');
  const said = requests[0].body.messages.at(-1).content.map(c => c.text).join('\n');
  assert.match(said, /this one is 2 mm too far right\n\[From the page\] The person is pointing at the opening p2, 14\.5 x 10 mm at 62, 12\./);
  // a message with nothing pointed at is the person's words and nothing more
  session.person('hello');
  await until('the model answered again', () => requests.length === 2);
  assert.deepEqual(requests[1].body.messages.at(-1).content.map(c => c.text), ['hello']);
});

test('a reopened stage reaches the model in the page\'s words with that stage\'s instructions, and so does a stage sent back to review', async t => {
  const problems = [];
  const session = await createSession({stages: STAGES, lint: async () => ({problems}), store: memory(), host: host()});
  await sourced(session);
  const p = provider([
    {stop_reason: 'tool_use', content: [use('tu_1', 'set_panel', PANEL), use('tu_2', 'submit_stage_for_review', {})]},
    {content: [text('The panel is ready for your review.')]},
    {content: [text('On to the ears.')]},
    {stop_reason: 'tool_use', content: [use('tu_3', 'set_gap', {fact: 'weight', note: 'no document states it'}), use('tu_4', 'submit_stage_for_review', {})]},
    {content: [text('The sources are ready again.')]},
    {content: [text('I will fix the panel.')]},
  ]);
  const connection = createApiConnection({session, fetch: p.fetch, waitMs: 20, retryMs: 1});
  const said = () => session.view().chat.at(-1).text;
  t.after(() => connection.stop());
  connection.connect(KEY);
  session.person('1 RU, 440 x 43.6 x 300 mm.');
  await until('the panel went to review', () => session.view().review && said() === 'The panel is ready for your review.');
  assert.equal(session.verdict({approved: true}).ok, true);
  await until('the model was told of the approval', () => said() === 'On to the ears.');

  // the panel will fail its check when it is read again
  problems.push({rule: 'L125', severity: 'warning', line: 9, message: 'a rack device states `ru`.', hint: 'state ru'});
  session.reopen('sources');
  await until('the model changed the sources and submitted them', () => session.view().review?.stage === 'sources' && said() === 'The sources are ready again.');
  const turns = p.requests[3].body.messages.filter(m => m.role === 'user').map(m => m.content.filter(b => b.type === 'text').map(b => b.text).join('\n'));
  const reopened = turns.find(x => x.includes('reopened'));
  assert.match(reopened, /^\[From the page\] The person reopened the sources stage, and its tools work again\..*The panel stage stays approved, and its checks run again when you submit\./s);
  assert.match(reopened, /<stage id="sources" title="The sources and the facts">/, 'the reopened stage is briefed again');

  // approving it sends the panel back, and the model is told why
  assert.equal(session.verdict({approved: true}).ok, true);
  await until('the model was told the panel came back', () => said() === 'I will fix the panel.');
  const back = p.requests[5].body.messages.at(-1).content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  assert.match(back, /The person approved the sources stage\. The panel stage came back to review, because its checks now fail: L125: a rack device states `ru`\./);
  assert.match(back, /<stage id="panel"/);
});

test('a stage review\'s notes reach the model as a spoken correction, and what the model was first given never changes behind it', async t => {
  const {session, connection, requests, chat} = await open([
    {stop_reason: 'tool_use', content: [use('tu_1', 'set_panel', PANEL), use('tu_2', 'submit_stage_for_review', {})]},
    {content: [text('The panel is ready for your review.')]},
    {stop_reason: 'tool_use', content: [use('tu_3', 'set_panel', {...PANEL, width: 438}), use('tu_4', 'submit_stage_for_review', {})]},
    {content: [text('Now 438 mm wide.')]},
    {content: [text('On to the ears.')]},
  ]);
  t.after(() => connection.stop());
  connection.connect(KEY);
  session.person('1 RU, 440 x 43.6 x 300 mm.');
  await until('the review opened and the model said so', () => session.view().review && chat().length === 2);

  // both calls of one turn are answered together, in one user turn
  assert.deepEqual(requests[1].body.messages[2].content.map(b => [b.type, b.tool_use_id]), [['tool_result', 'tu_1'], ['tool_result', 'tu_2']]);
  assert.equal(JSON.parse(requests[1].body.messages[2].content[1].content).result.review, 'open');

  session.verdict({notes: 'About 2 mm too wide.'});
  await until('the correction was made and shown again', () => session.view().review && chat().at(-1)[1] === 'Now 438 mm wide.');
  assert.match(session.view().files[0].text, /width: 438/);
  const correction = requests[2].body.messages.at(-1);
  assert.equal(correction.role, 'user');
  assert.match(correction.content.at(-1).text, /did not approve the panel stage.*About 2 mm too wide\./s);

  session.verdict({approved: true});
  await until('the model was told of the approval', () => chat().at(-1)[1] === 'On to the ears.');
  assert.match(requests[4].body.messages.at(-1).content.map(b => b.text).join('\n'), /approved the panel stage.*<stage id="ears"/s);

  // The provider ties the model's thinking to the system prompt, the tools and
  // the earlier messages: each request is the last one with more on the end.
  for (let i = 1; i < requests.length; i++) {
    const was = requests[i - 1].body, now = requests[i].body;
    assert.equal(now.system, was.system, `request ${i + 1}: the system prompt changed`);
    assert.deepEqual(now.tools, was.tools, `request ${i + 1}: the tool list changed`);
    assert.deepEqual(now.messages.slice(0, was.messages.length), was.messages, `request ${i + 1}: an earlier message changed`);
  }
  // so the tools are declared whole at the start, though the open ones came and went with the review
  assert.deepEqual(requests[0].body.tools.map(x => x.name), session.tools({all: true}).map(x => x.name));
  assert.ok(requests[0].body.tools.some(x => x.name === 'underlay_measure'));
});

test('a running token count adds up every request, cached input included', async t => {
  const {session, connection, chat} = await open([
    {usage: {input_tokens: 1000, output_tokens: 50}, stop_reason: 'tool_use', content: [use('tu_1', 'set_panel', PANEL)]},
    {usage: {input_tokens: 20, cache_creation_input_tokens: 300, cache_read_input_tokens: 1000, output_tokens: 30}, content: [text('Done.')]},
    {usage: {input_tokens: 7, cache_creation_input_tokens: null, cache_read_input_tokens: 2000, output_tokens: 40}, content: [text('Yes.')]},
  ]);
  t.after(() => connection.stop());
  const seen = [];
  connection.on(s => seen.push(s));
  assert.deepEqual(connection.state(), {connected: false, busy: false, tokens: {input: 0, output: 0}});
  connection.connect(KEY);
  session.person('1 RU, 440 x 43.6 x 300 mm.');
  await until('the first answer', () => chat().at(-1)[1] === 'Done.' && !connection.state().busy);
  assert.deepEqual(connection.state(), {connected: true, busy: false, tokens: {input: 2320, output: 80}});
  assert.ok(seen.some(s => s.busy), 'the page is told while the model is working');
  assert.ok(seen.some(s => s.tokens.input === 1000 && s.tokens.output === 50), 'the count moves after each request, not only at the end');
  session.person('Is that right?');
  await until('the second answer', () => chat().at(-1)[1] === 'Yes.' && !connection.state().busy);
  // a count the provider leaves null is nothing; the total input is the three input counts added up
  assert.deepEqual(connection.state().tokens, {input: 4327, output: 120});
});

test('with no key nothing is sent, and what was typed waits for one', async t => {
  const {session, connection, requests, chat} = await open([{content: [text('Hello.')]}]);
  t.after(() => connection.stop());
  session.person('Hello?');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(requests.length, 0);
  connection.connect(KEY);
  await until('the answer', () => chat().at(-1)[1] === 'Hello.');
  assert.equal(requests.length, 1);
});

test('a key the provider refuses is said in plain words, the connection drops, and the message is sent once a key works', async t => {
  const {session, connection, requests, chat} = await open([
    {status: 401, error: {type: 'authentication_error', message: 'invalid x-api-key'}},
    {content: [text('Hello.')]},
  ]);
  t.after(() => connection.stop());
  connection.connect('sk-ant-wrong');
  session.person('Hello?');
  await until('the refusal is shown', () => chat().length === 2);
  assert.deepEqual(chat()[1], ['page', 'Anthropic did not accept the key. Check it and enter it again. Your message is kept and is sent as soon as a key works.']);
  assert.equal(connection.state().connected, false);
  assert.equal(requests.length, 1, 'a refused key is not tried again');
  connection.connect(KEY);
  await until('the answer', () => chat().at(-1)[1] === 'Hello.');
  assert.equal(requests[1].headers['x-api-key'], KEY);
  assert.equal(requests[1].body.messages.at(-1).content.at(-1).text, 'Hello?');
});

test('a provider error is shown in the chat in plain words, as the page\'s and not the AI\'s, and the next message carries on', async t => {
  const busy = {status: 529, error: {type: 'overloaded_error', message: 'Overloaded'}};
  const {session, connection, requests, chat} = await open([
    busy, busy, busy,
    {status: 429, error: {type: 'rate_limit_error', message: 'rate limited'}}, {content: [text('Here now.')]},
    new TypeError('Failed to fetch'),
    {status: 400, error: {type: 'invalid_request_error', message: 'prompt is too long'}},
    {status: 402, error: {type: 'billing_error', message: 'Your credit balance is too low'}},
    {stop_reason: 'refusal', content: [], stop_details: {type: 'refusal', category: 'cyber'}},
    {stop_reason: 'max_tokens', content: [text('The panel'), use('tu_9', 'set_panel', {width: 4})]},
    {content: [text('Going on.')]},
  ]);
  t.after(() => connection.stop());
  connection.connect(KEY);
  const last = () => chat().at(-1);
  const says = async (typed, from, pattern) => {
    const before = chat().length;
    session.person(typed);
    await until(`an answer to ${typed}`, () => chat().length >= before + 2 && !connection.state().busy);
    assert.equal(last()[0], from, typed);
    assert.match(last()[1], pattern, typed);
  };
  await says('one', 'page', /^Anthropic is overloaded or having trouble right now\. Wait a moment\. Your message is kept: type anything to try again\.$/);
  assert.equal(requests.length, 3, 'an overloaded provider is tried three times before the person is told');
  await says('two', 'agent', /^Here now\.$/);
  assert.equal(requests.length, 5, 'a rate limit that clears on the second try is not shown at all');
  assert.deepEqual(requests[4].body.messages.at(-2).content.at(-1).text, 'one', 'the message that failed is still in the conversation');
  await says('three', 'page', /^This page could not reach Anthropic\. Check your internet connection\./);
  await says('four', 'page', /^Anthropic could not take the request\. Anthropic said: "prompt is too long"/);
  await says('five', 'page', /billing problem.*no credit left.*"Your credit balance is too low"/);
  await says('six', 'page', /safety check declined/);
  assert.equal(connection.state().connected, true, 'only a refused key drops the connection');

  // an answer cut off mid-call: the call is not run, and is answered so the conversation stays whole
  session.person('seven');
  await until('the cut-off is said', () => last()[0] === 'page' && /cut off at the length limit/.test(last()[1]));
  assert.equal(session.view().files.length, 0, 'the cut-off call was not run');
  session.person('go on');
  await until('it goes on', () => last()[1] === 'Going on.');
  const sent = requests.at(-1).body.messages;
  const cut = sent.findIndex(m => m.role === 'assistant' && m.content.some(b => b.id === 'tu_9'));
  assert.deepEqual(sent[cut + 1].content.map(b => [b.type, b.tool_use_id, b.is_error]), [['tool_result', 'tu_9', true]]);
});

test('after a reload the model is told how the work stands: the file, the chat so far, and a review that is waiting', async t => {
  const store = memory();
  const first = await create(store);
  await sourced(first);
  first.person('1 RU, 440 wide.');
  await first.next({timeoutMs: 5});
  await first.call('set_panel', PANEL);
  first.say('Set to 440 mm.');
  await first.call('submit_stage_for_review', {});
  await first.saved();

  const session = await create(store);
  const p = provider([{content: [text('It is waiting for your review.')]}]);
  const connection = createApiConnection({session, fetch: p.fetch, waitMs: 20, retryMs: 1});
  t.after(() => connection.stop());
  connection.connect(KEY);
  session.person('Where were we?');
  await until('the answer', () => session.view().chat.at(-1).text === 'It is waiting for your review.');
  const said = p.requests[0].body.messages[0].content.map(b => b.text).join('\n');
  assert.match(said, /already under way/);
  assert.ok(said.includes(session.view().files[0].text));
  assert.match(said, /Person: 1 RU, 440 wide\.\nAI: Set to 440 mm\./);
  assert.match(said, /waiting for the person's stage review/);
  assert.equal((said.match(/Where were we\?/g) ?? []).length, 1, 'what was just typed is said once, not also as chat so far');
});

test('a new work has no device: the model is given the sources stage, and naming the device does not start the conversation again', async t => {
  const named = {...DEVICE, form: 'fixed', document: SHEET, page: 1};
  const {session, connection, requests, chat} = await open([
    {stop_reason: 'tool_use', content: [text('I will read your documents.'), use('tu_1', 'list_sources', {}), use('tu_2', 'set_device', named)]},
    {content: [text('It is the Acme SW-48.')]},
    {content: [text('Yes, the SW-48.')]},
  ], {panel: false});
  t.after(() => connection.stop());
  assert.equal(session.view().device, null);
  connection.connect(KEY);
  session.person('Here is the datasheet.');
  await until('the model named the device', () => chat().at(-1)?.[1] === 'It is the Acme SW-48.');
  assert.deepEqual(session.view().device, {...DEVICE, profile: 'networking'});

  const sources = STAGES.stages.find(st => st.id === 'sources');
  const said = requests[0].body.messages[0].content.map(b => b.text).join('\n');
  assert.match(said, /No device is named yet/);
  assert.ok(said.includes(sources.instructions), 'the first stage\'s instructions are given whole');
  assert.match(said, /Tools open in this stage: list_sources, read_page, look_at_page, set_device/);
  assert.ok(said.includes('Here is the datasheet.'));
  assert.doesNotMatch(said, /already under way/, 'a new work is not described as one that was reloaded');

  // the device was null and is now named: it is the same work and the same conversation
  session.person('Is that the SW-48?');
  await until('the second answer', () => chat().at(-1)[1] === 'Yes, the SW-48.');
  const was = requests[1].body.messages, now = requests[2].body.messages;
  assert.deepEqual(now.slice(0, was.length), was, 'nothing the model was given was taken away when it named the device');
  assert.equal(now.at(-1).content.at(-1).text, 'Is that the SW-48?');
  assert.equal(now.filter(m => m.role === 'user' && m.content.some(b => b.text?.includes('<stage '))).length, 1, 'the stage is briefed once');
});

test('a look at a page reaches the model as a picture, with the numbers that go with it as text', async t => {
  const {session, connection, requests, chat} = await open([
    {stop_reason: 'tool_use', content: [use('tu_1', 'look_at_page', {document: SHEET, page: 2}), use('tu_2', 'read_page', {document: SHEET, page: 2})]},
    {content: [text('I can see the front panel.')]},
  ], {panel: false});
  t.after(() => connection.stop());
  session.tell('provider');
  connection.connect(KEY);
  session.person('Look at page 2.');
  await until('the answer', () => chat().at(-1)?.[1] === 'I can see the front panel.');
  const [looked, read] = requests[1].body.messages.at(-1).content;
  assert.equal(looked.tool_use_id, 'tu_1');
  assert.deepEqual(looked.content.map(b => b.type), ['text', 'image']);
  assert.deepEqual(looked.content[1], {type: 'image', source: {type: 'base64', media_type: 'image/png', data: LOOK.image.data}});
  const {image, ...numbers} = LOOK;
  assert.deepEqual(JSON.parse(looked.content[0].text), {ok: true, result: {document: SHEET, page: 2, ...numbers}});
  assert.ok(!JSON.stringify(requests[1].body).replace(JSON.stringify(looked.content[1]), '').includes(image.data), 'the picture is sent once, and not also as text');
  // an answer with no picture is text, as before
  assert.equal(typeof read.content, 'string');
  assert.match(JSON.parse(read.content).result.text, /440 x 43.6 x 300 mm/);
});

test('a page the person was not told about is not looked at: the model is given the refusal, and no picture', async t => {
  const {session, connection, requests, chat} = await open([
    {stop_reason: 'tool_use', content: [use('tu_1', 'look_at_page', {document: SHEET, page: 2})]},
    {content: [text('Please press OK on the notice.')]},
  ], {panel: false});
  t.after(() => connection.stop());
  connection.connect(KEY);
  session.person('Look at page 2.');
  await until('the answer', () => chat().at(-1)?.[1] === 'Please press OK on the notice.');
  const [refused] = requests[1].body.messages.at(-1).content;
  assert.match(JSON.parse(refused.content).refused, /has not been told yet/);
});

test('starting over starts another conversation, about a work with no device yet', async t => {
  const {session, connection, requests} = await open([{content: [text('One.')]}, {content: [text('Two.')]}]);
  t.after(() => connection.stop());
  const last = () => session.view().chat.at(-1)?.text;
  connection.connect(KEY);
  session.person('First device.');
  await until('the first answer', () => last() === 'One.');
  assert.match(requests[0].body.messages[0].content[0].text, /Acme SW-48/);
  await session.startOver();
  session.person('Second device.');
  await until('the second answer', () => last() === 'Two.');
  assert.equal(requests[1].body.messages.length, 1);
  const said = requests[1].body.messages[0].content.map(b => b.text).join('\n');
  assert.match(said, /No device is named yet/);
  assert.doesNotMatch(said, /Acme|First device/);
  assert.deepEqual(requests[1].body.tools, requests[0].body.tools);
});

test('one status line speaks for both connections: it never says no AI is connected while the relay\'s is', () => {
  const none = {connected: false, busy: false};
  assert.equal(aiStatus(none), 'No AI is connected. What you type waits until one is.');
  assert.equal(aiStatus(none, 'off'), aiStatus(none));
  assert.match(aiStatus(none, 'connected'), /^Your Claude is connected/);
  assert.doesNotMatch(aiStatus(none, 'connected'), /No AI/);
  for (const waiting of ['looking', 'relay', 'refused']) assert.match(aiStatus(none, waiting), /^No AI is connected yet: this page is waiting for Claude on your computer/);
  assert.equal(aiStatus({connected: true, busy: true}), 'The AI is working…');
  assert.equal(aiStatus({connected: true, busy: false}, 'off'), 'The AI is waiting for you.');
});

// A storage as the browser's two are: what one tab holds, and what the device keeps.
function storage() {
  const kept = new Map();
  return {getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); }, size: () => kept.size};
}

test('the key is held for the open tab by default, and kept on the device only when the person asks', async () => {
  const tab = storage(), device = storage();
  const keys = keyStore({tab, device});
  assert.equal(keys.load(), null);

  keys.save(KEY, {remember: false});
  assert.deepEqual(keys.load(), {key: KEY, remembered: false}, 'a reload of this tab still has it');
  assert.equal(device.size(), 0, 'nothing is written where another tab or a later visit could read it');
  assert.equal(keyStore({tab: storage(), device}).load(), null, 'another tab has no key');

  keys.save(KEY, {remember: true});
  assert.deepEqual(keyStore({tab: storage(), device}).load(), {key: KEY, remembered: true}, 'a later visit has it');
  assert.equal(tab.size(), 0, 'one copy, in one place');

  keys.save(KEY, {remember: false});
  assert.equal(device.size(), 0, 'taking the tick away takes the key off the device');

  keys.save(KEY, {remember: true});
  keys.forget();
  assert.equal(keys.load(), null);
  assert.equal(tab.size() + device.size(), 0, 'forgetting leaves it nowhere');
});

test('a browser that refuses storage still holds the key while the page is open', async () => {
  const refuses = {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); }};
  const keys = keyStore({tab: refuses, device: refuses});
  assert.equal(keys.load(), null);
  keys.save(KEY, {remember: true});
  assert.deepEqual(keys.load(), {key: KEY, remembered: false}, 'held, and honestly not remembered');
});

test('a stage that builds the rear face is briefed as the rear\'s, so the model does not take the front\'s tools for the front', async t => {
  const session = await create(memory());
  await fronted(session);
  const p = provider([{content: [text('I will look for a rear view.')]}]);
  const connection = createApiConnection({session, fetch: p.fetch, waitMs: 20, retryMs: 1});
  t.after(() => connection.stop());
  connection.connect(KEY);
  session.person('Carry on with the rear.');
  await until('the answer', () => session.view().chat.at(-1).text === 'I will look for a rear view.');
  const said = p.requests[0].body.messages[0].content.map(b => b.text).join('\n');
  assert.match(said, /<stage id="rear-panel" title="The rear face and its figure">\nThis stage builds the rear face\. The tools are the ones the front face was built with, and in this stage they write the rear\./);
});
