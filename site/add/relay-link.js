// CONNECT BY SUBSCRIPTION (Portrayal #1991, spec #1984): the visitor's desktop
// Claude drives the staged Add a device page through MCP-B's local relay, the
// one the Rack Builder already uses (site/agent/relay.js). This is the link
// between the relay and the page's session (staged-session.js). Pure: no DOM,
// no socket and no clock of its own, so tests/add/ holds it under Node with a
// stand-in for the relay. relay-panel.js gives it a real WebSocket.
//
//   const link = createRelayLink({session, socket, timers, page, onState});
//   link.on() / link.off()      the visitor's switch
//   link.state()                {state, says}; onState hears every change
//
// `socket(url, protocols)` returns a WebSocket (onopen, onmessage, onclose,
// send, close). `timers` is {set(fn, ms) -> id, clear(id)}. `page` is {origin,
// url, title, tabId}: what the relay is told about this tab.
//
// THE STATES
//   off         the switch is off: no socket, nothing asked
//   looking     no relay yet, or it went away: the page tries again by itself
//   relay       the relay has this page's tools; no AI has called one lately
//   connected   an AI is calling the page's tools
//   refused     a relay is there and will not take this page's address
//
// WHY THE PAGE HOLDS THE SOCKET ITSELF, and does not load the relay's widget
// as the Rack Builder does. This page has to find a relay that starts AFTER
// it, with nothing pressed: the visitor copies the command from here. The
// widget looks by probing thirty-three ports in a row and drops a probe after
// 1.2 seconds. Chromium delays each new socket by one to five seconds once a
// page's sockets have failed sixteen times in two minutes, which one pass
// does. Measured with the vendored widget in this page: from then on nearly
// every probe was dropped before it was tried, and a relay that started
// listening was not found. So the page opens one socket to the relay's usual
// port, waits for it however long the browser takes, and tries again a few
// seconds after a failure. It also sees the socket close, so it can say the
// AI has gone instead of guessing from silence.
//
// THE WIRE is the relay's browser protocol, as @mcp-b/webmcp-local-relay 5.1.0
// speaks it (the version relay.js names in the command, so the two cannot
// drift apart unseen), in JSON text frames under the subprotocol webmcp.v1:
//   relay to page   server-hello {service, version}    on connect
//                   hello/accepted | hello/rejected    its answer to hello
//                   invoke {callId, toolName, args}
//                   ping                               every 15 s; no pong for 25 s and it hangs up
//   page to relay   hello {tabId, origin, url, title}
//                   tools/list {tools}
//                   result {callId, result: {content, isError}}
// `content` is MCP's: text items, and an image item {type: 'image', data,
// mimeType} for the picture look_at_page answers with, so the AI sees the page
// and is not handed its base64 as text.
//                   pong
// The relay gives up on an invoke after 65 seconds. wait_for_person answers
// "nothing yet" after 50 (staged-session.js WAIT_MS), so a silence costs the
// AI one more call and never an error.
import {SUBMIT, rearWords} from './staged-session.js';
import {rejectedText, relayConfig} from '../agent/relay.js';

export const RELAY_URL = 'ws://127.0.0.1:9333';   // the relay's default port; add-staged.html's connect-src names the same address
const PROTOCOL = 'webmcp.v1';
// How long after a failed or closed socket the page tries again.
export const RETRY_MS = 5000;
// A socket that opened and has not said server-hello by now is some other program's.
export const HELLO_MS = 3000;
// An AI that is there calls wait_for_person at least every 50 seconds, and
// thinks between calls. After this long with no call it is shown as quiet.
export const QUIET_MS = 180000;
export const READ_STAGE = 'read_stage';

const READ_STAGE_TOOL = {
  name: READ_STAGE,
  description: 'Read the build stage that is open on the page: what it produces, its instructions, its checks and '
    + 'whether its stage review is waiting. Call it first, after every approved stage, and after the page was reloaded.',
  inputSchema: {type: 'object', additionalProperties: false, properties: {}},
};

const SAYS = {
  off: '',
  looking: 'Waiting for your AI. Run the command on your computer; this page finds it by itself.',
  lost: 'Your AI has stopped. This page is looking for it again: run the command again to carry on.',
  relay: 'Found the relay on your computer. Waiting for your AI to start.',
  quiet: 'Your AI has gone quiet. If it has stopped, run the command again.',
  connected: 'Your AI is connected. Type in the chat box.',
};

// THE ONE COMMAND (spec #1984, "Agent connection"): it starts the visitor's
// Claude Code with no window, with the relay as its only MCP server and
// already told to loop on the page. This is the route the long-session test
// held for half an hour (Portrayal #1988). The relay is the Rack Builder's
// own entry (relayConfig), so the version is the vendored one and the server
// is named `portrayal`: its tools are `mcp__portrayal__*`, which is all that
// --allowedTools lets run unasked.
//
// The prompt and the JSON sit in single quotes, which a POSIX shell reads as
// written, so neither may hold a single quote. (Windows PowerShell strips the
// JSON's double quotes on the way to a program: there the command wants WSL or
// Git Bash.)
const PROMPT = url => [
  'You are connected to the Portrayal Add a device page through the portrayal MCP server.',
  'The person is at that page. They type there and read only there: they never see this chat.',
  'First call webmcp_list_tools. If it does not list wait_for_person, call it again every few seconds for up to five minutes: the page finds the relay a few seconds after the relay starts.',
  `Then loop for as long as you can: call wait_for_person; do what the person asks with the page tools; answer only with the say tool; call wait_for_person again.`,
  `Call ${READ_STAGE} before you build anything, after every approved stage and after any tool call fails, and follow the instructions it returns.`,
  `Take every size and position from a tool result or from what the person says, never from a guess.`,
  `When the open stage is built, call ${SUBMIT}, then wait_for_person for the verdict of the person. Only the page opens a stage review and only the person approves one.`,
  'When wait_for_person answers nothing-yet, call it again at once and do nothing else in between.',
  'A tool call the page refuses is not open now: read why, and tell the person with say if they asked for it.',
  'If a tool call fails or the tools are gone, the page was reloaded: call webmcp_list_tools again and carry on.',
  'Never end your turn while the page is reachable. Stop only if the person types goodbye.',
  `The page is ${url}`,
].join(' ');

export function claudeCommand({origin, url}) {
  const config = JSON.stringify(JSON.parse(relayConfig(origin)));
  const server = Object.keys(JSON.parse(config).mcpServers)[0];
  const line = `claude -p '${PROMPT(url)}' --mcp-config '${config}' --strict-mcp-config --allowedTools mcp__${server}`;
  if (line.split("'").length !== 5) throw new Error('claudeCommand: the prompt or the address holds a single quote');
  return line;
}

export function createRelayLink({session, socket, timers, page, onState = () => {}}) {
  let state = 'off';
  let says = '';
  let ws = null;          // the one socket, from the moment it is asked for
  let accepted = false;   // the relay took this page's hello on `ws`
  let retry = null, hello = null, quiet = null;
  const kept = [];        // what the person did that was taken for the AI and could not be sent to it

  function set(next, words = SAYS[next]) {
    if (state === next && says === words) return;
    state = next;
    says = words;
    onState({state, says});
  }
  const send = msg => { ws?.send(JSON.stringify(msg)); };

  // EVERY TOOL, ONCE. The relay is given every tool the session can ever
  // offer, and the session refuses, in words, a call to one that is not open:
  // a later stage's, or a stage's own while its review waits or once it is
  // approved. So an edit to an approved stage comes back to the AI as the
  // page's sentence, which it can pass on, and not as a tool that vanished.
  // And the list an AI read when it arrived holds for as long as the page is
  // open, which is how the route was proved (Portrayal #1988).
  // read_stage says which of them are open now.
  const tools = () => {
    const [wait, say, ...rest] = session.tools({chat: true, all: true});
    return [wait, say, READ_STAGE_TOOL, ...rest];
  };

  // The stage's words are the stage definitions', as the session holds them:
  // this page writes none of its own (spec #1984, ADR 0004).
  function readStage() {
    const view = session.view();
    const names = session.tools().map(t => t.name);
    const st = view.stage;
    if (!st) return {stage: null, tools: names, review: 'not open', say: 'Every stage is approved. Nothing is left to build here.'};
    return {
      // a stage of a side run says which part it builds (Portrayal #1997), and a rear stage that it builds the rear (#1996)
      stage: {id: st.id, ...(st.part ? {part: st.part} : {}), ...(st.face === 'rear' ? {face: 'rear'} : {}), title: st.title, produces: st.produces,
              instructions: st.instructions, checks: st.checks.map(c => c.says)},
      tools: names,
      review: view.review ? 'open' : 'not open',
      say: (st.part ? `This stage is of the part ${st.part}, which is built in a side run. ` : '')
        + (view.review ? 'The stage review is open. The person answers it on the page: wait for their verdict.'
          : `${rearWords(st) ? `${rearWords(st)} ` : ''}Build this stage with its tools, then call ${SUBMIT}.`),
    };
  }

  // What the session answered, as MCP content. A picture goes as a picture.
  function content(r) {
    if (!r.ok) return [{type: 'text', text: JSON.stringify({refused: r.refused})}];
    const image = r.result?.image;
    if (!(image?.data && image.mediaType)) return [{type: 'text', text: JSON.stringify(r.result)}];
    const {image: _, ...rest} = r.result;
    return [{type: 'text', text: JSON.stringify(rest)}, {type: 'image', data: image.data, mimeType: image.mediaType}];
  }

  const WAIT = 'wait_for_person';
  async function call(name, args) {
    if (name === READ_STAGE) return {ok: true, result: readStage()};
    if (name === WAIT && kept.length) return {ok: true, result: kept.shift()};
    return session.call(name, args);
  }

  async function invoke(from, {callId, toolName, args}) {
    let result;
    try {
      const r = await call(String(toolName ?? ''), args ?? {});
      if (from !== ws) {
        // The socket closed while the call ran, so the answer has nowhere to
        // go. A wait left running this way still takes the next thing the
        // person types, and that must not go with it: it is kept for the
        // AI's next wait.
        if (toolName === WAIT && r.ok && r.result.type !== 'nothing-yet') kept.push(r.result);
        return;
      }
      result = {content: content(r), isError: !r.ok};
    } catch (e) {
      // the session answers an agent's mistakes in words; this is a fault of the page's own
      if (from !== ws) return;
      result = {content: [{type: 'text', text: `The page failed on ${toolName}: ${e.message}`}], isError: true};
    }
    send({type: 'result', callId, result});
  }

  function called() {
    set('connected');
    timers.clear(quiet);
    quiet = timers.set(() => { if (accepted) set('relay', SAYS.quiet); }, QUIET_MS);
  }

  function hear(from, data) {
    if (from !== ws) return;
    let m;
    try { m = JSON.parse(String(data)); } catch { return; }
    if (m?.type === 'server-hello' && m.service === 'webmcp-local-relay' && m.version === 1) {
      timers.clear(hello);
      send({type: 'hello', tabId: page.tabId, origin: page.origin, url: page.url, title: page.title});
    } else if (m?.type === 'hello/accepted') {
      accepted = true;
      set('relay');
      send({type: 'tools/list', tools: tools()});
    } else if (m?.type === 'hello/rejected') {
      set('refused', rejectedText(page.origin));
    } else if (m?.type === 'ping') {
      send({type: 'pong'});
    } else if (m?.type === 'invoke' && accepted) {
      called();
      invoke(from, m);
    }
  }

  function closed(from) {
    if (from !== ws) return;
    const was = accepted;
    drop();
    // A relay that refuses this page hangs up after saying so: the refusal
    // stays on show while the page keeps trying, in case it is started again.
    if (state !== 'refused') set('looking', was ? SAYS.lost : says || SAYS.looking);
    retry = timers.set(dial, RETRY_MS);
  }

  function drop() {
    for (const t of [retry, hello, quiet]) timers.clear(t);
    const old = ws;
    ws = null;
    accepted = false;
    if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch { /* never opened */ } }
  }

  function dial() {
    drop();
    const mine = ws = socket(RELAY_URL, [PROTOCOL]);
    mine.onopen = () => { if (mine === ws) hello = timers.set(() => closed(mine), HELLO_MS); };
    mine.onmessage = e => hear(mine, e.data);
    mine.onclose = () => closed(mine);
    mine.onerror = () => {};   // a close always follows
  }

  return {
    on() {
      if (state !== 'off') return;
      set('looking');
      dial();
    },
    off() {
      if (state === 'off') return;
      drop();
      set('off');
    },
    state: () => ({state, says}),
  };
}
