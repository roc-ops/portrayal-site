// CONNECT BY SUBSCRIPTION, ON THE PAGE (Portrayal #1991, spec #1984): the
// switch, the one command to copy, and the state of the connection. The rules
// are relay-link.js's; this gives them a real WebSocket, real timers and
// somewhere to say what state the connection is in. It attaches to the staged
// page's session and changes nothing else on the page: its panel is built here
// and put above the page's own.
//
// Nothing of the relay's is loaded: the link speaks to it over one socket to
// this computer (relay-link.js says why it does not use the vendored widget).
// The socket's address is the one address add.html's
// Content-Security-Policy lets this page connect to besides its own site and
// the Pyodide CDN.
import {$, el} from './dom.js';
import {ready} from './staged-page.js';
import {createRelayLink, claudeCommand} from './relay-link.js';

const TAB = '__webmcp_relay_tab_id';       // the key the relay's own embed keeps a tab's id under
const PREF = 'portrayal.add.relay';

const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode: not remembered */ } },
};
// The same id after a reload, so the relay sees one tab come back and not a second one.
function tabId() {
  try {
    let id = sessionStorage.getItem(TAB);
    if (!id) sessionStorage.setItem(TAB, id = crypto.randomUUID());
    return id;
  } catch { return crypto.randomUUID(); }
}

const {session} = await ready;
const here = location.origin + location.pathname;
const link = createRelayLink({
  session,
  socket: (url, protocols) => new WebSocket(url, protocols),
  timers: {set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id)},
  // the tab's id is made when the relay is first told of it: a page whose switch is off stores nothing
  page: {origin: location.origin, url: here, title: document.title, get tabId() { return tabId(); }},
  onState: show,
});

// ---- the panel -----------------------------------------------------------------
// the rules every connection gives its AI are the stage definitions', through the session
const command = claudeCommand({origin: location.origin, url: here, rules: session.rules().rules});
const box = el('input', {type: 'checkbox', id: 'stagedRelayOn'});
const says = el('p', {class: 'staged-relay-says', id: 'stagedRelaySays', role: 'status'});
const copy = el('button', {type: 'button', class: 'staged-button', id: 'stagedRelayCopy', text: 'Copy the command'});
const copied = el('span', {class: 'staged-hint', role: 'status'});
const how = el('div', {class: 'staged-relay-how', id: 'stagedRelayHow', hidden: ''}, [
  el('p', {text: 'Copy this command and run it in a terminal on this computer. It starts your own Claude, '
    + 'already connected to this page. You then type here and read the answers here.'}),
  el('code', {class: 'staged-relay-command', id: 'stagedRelayCommand', tabindex: '0', text: command}),
  el('div', {class: 'staged-relay-row'}, [copy, copied]),
  el('p', {class: 'staged-hint', text: 'It needs Claude Code, signed in with your subscription, and Node.js, '
    + 'and a shell that reads single quotes as written: macOS, Linux, WSL or Git Bash. '
    + 'Your browser may ask whether this page may reach your computer: allow it.'}),
  el('p', {class: 'staged-hint', text: 'Your AI runs on your computer and talks to this page directly: portrayal.dev sees nothing of it. '
    + 'What it reads here goes to Anthropic through your own Claude, and to nobody else. '
    + 'The command lets it use this page\'s tools without asking, and nothing else on your computer. '
    + 'To stop it, type goodbye in the chat or press Ctrl+C in the terminal.'}),
]);
const panel = el('section', {class: 'show staged-relay', id: 'stagedRelay', 'data-state': 'off', 'aria-labelledby': 'stagedRelayTitle'}, [
  el('h2', {id: 'stagedRelayTitle', text: 'Build with your Claude subscription'}),
  el('label', {class: 'staged-relay-switch'}, [box, ' Let Claude on my computer build on this page']),
  says,
  how,
]);

// ONE AI AT A TIME. The API key connection (staged-api-panel.js, #1990) reads
// the same chat, so two connections at once would each take half of what the
// person types. Its panel shows its state as #stagedApi[data-connected]: while
// that is true this switch stays off and says why. That panel does the same in
// the other direction, from this one's data-state: while this switch is on it
// takes no key. Its status line, above the chat, speaks for this connection too.
const API_ON = '#stagedApi[data-connected="true"]';
const TAKEN = 'This page is connected with an API key. Forget the key there to use your subscription instead.';
const taken = () => !!document.querySelector(API_ON);

function show({state, says: words}) {
  if (state === 'off' && taken()) words = TAKEN;
  panel.dataset.state = state;
  if (says.textContent !== words) says.textContent = words;   // only a change is announced
  says.hidden = !words;
  how.hidden = state === 'off' || state === 'connected';   // once the AI is here the command is out of the way
}
function yieldToKey() {
  if (!taken()) { show(link.state()); return; }
  box.checked = false;
  if (link.state().state === 'off') show(link.state()); else link.off();
}
new MutationObserver(yieldToKey).observe(document.body, {subtree: true, attributes: true, attributeFilter: ['data-connected']});

copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(command);
    copied.textContent = 'Copied.';
  } catch {
    // no clipboard here: select the command so Ctrl+C takes it
    getSelection().selectAllChildren($('stagedRelayCommand'));
    copied.textContent = 'Select it and copy it by hand.';
  }
});
box.addEventListener('change', () => {
  if (box.checked && taken()) { yieldToKey(); return; }
  store.set(PREF, box.checked ? 'on' : 'off');
  if (box.checked) link.on(); else link.off();
});

document.head.append(el('link', {rel: 'stylesheet', href: new URL('./relay-panel.css', import.meta.url).href}));
$('stagedNotice').after(panel);
show(link.state());
if (store.get(PREF) === 'on' && !taken()) { box.checked = true; link.on(); }
