// THE API KEY PANEL on the staged Add a device page (Portrayal #1990): where
// the visitor gives their Anthropic key, what the page says about where the
// key is kept and sent, the "AI is working" line and the running token count.
// The connection itself is staged-api.js; this is its DOM and nothing else.
// The panel builds its own markup and brings its own stylesheet, so the page's
// HTML carries one script tag for it.
//
// Until a key is connected this module reads nothing from the session, so
// another connection (the relay, #1991) or a browser check's stand-in agent
// has the queue to itself.
import {$, el} from './dom.js';
import {ready} from './staged-page.js';
import {createApiConnection, keyStore, MODEL} from './staged-api.js';

document.head.append(el('link', {rel: 'stylesheet', href: 'site/add/staged-api.css'}));

const {session} = await ready;
const keys = keyStore({tab: window.sessionStorage, device: window.localStorage});
const connection = createApiConnection({session});

const WHERE = 'Your key stays in this tab and is gone when you close it. Tick the box and it is kept in this browser, on this '
  + 'device, until you forget it. The page sends it only to Anthropic (api.anthropic.com), along with what you type and the '
  + 'work on this device. Portrayal never receives it. What the AI uses is charged to your Anthropic account.';

const key = el('input', {id: 'stagedApiKey', type: 'password', autocomplete: 'off', spellcheck: 'false', required: '', placeholder: 'sk-ant-…'});
const remember = el('input', {id: 'stagedApiRemember', type: 'checkbox'});
const why = el('p', {class: 'staged-hint', id: 'stagedApiWhy', role: 'status'});
const form = el('form', {class: 'staged-api-form', id: 'stagedApiForm'}, [
  el('label', {for: 'stagedApiKey', text: 'Anthropic API key'}),
  key,
  el('label', {class: 'staged-api-remember'}, [remember, ' Remember this key on this device']),
  el('button', {type: 'submit', class: 'staged-button', id: 'stagedApiConnect', text: 'Connect'}),
  why,
]);
const held = el('span', {id: 'stagedApiHeld'});
const forget = el('button', {type: 'button', class: 'staged-link', id: 'stagedApiForget', text: 'Forget the key'});
const on = el('p', {class: 'staged-api-on'}, [held, ' ', forget]);
const status = el('p', {class: 'staged-hint', id: 'stagedApiStatus', role: 'status'});
const tokens = el('p', {class: 'staged-hint', id: 'stagedApiTokens'});
const panel = el('section', {class: 'staged-api', id: 'stagedApi', 'aria-labelledby': 'stagedApiTitle'}, [
  el('h2', {id: 'stagedApiTitle', text: 'Your AI'}),
  form, on,
  el('p', {class: 'staged-hint', id: 'stagedApiWhere', text: WHERE}),
  status, tokens,
]);

let remembered = false;
let wanted = false;        // a key was given and has not been forgotten or refused

function show(s) {
  // the provider refused the key: it is not kept, and the form comes back
  if (wanted && !s.connected) {
    wanted = false;
    keys.forget();
    why.textContent = 'Anthropic did not accept that key. Check it and enter it again.';
  }
  panel.dataset.connected = String(s.connected);
  panel.dataset.busy = String(s.busy);
  form.hidden = s.connected;
  on.hidden = !s.connected;
  held.textContent = `Connected to Anthropic (${MODEL}) with your key, ${remembered ? 'remembered on this device' : 'kept in this tab only'}.`;
  status.textContent = !s.connected ? 'No AI is connected. What you type waits until one is.' : s.busy ? 'The AI is working…' : 'The AI is waiting for you.';
  const n = s.tokens.input + s.tokens.output;
  tokens.dataset.input = String(s.tokens.input);
  tokens.dataset.output = String(s.tokens.output);
  tokens.textContent = n ? `Tokens used in this tab: ${s.tokens.input.toLocaleString('en')} in, ${s.tokens.output.toLocaleString('en')} out.` : '';
}

function connect(k, keep) {
  remembered = keep;
  wanted = true;
  why.textContent = '';
  connection.connect(k);
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const k = key.value.trim();
  if (!k) return;
  keys.save(k, {remember: remember.checked});
  // what the store could really do: a browser that refuses storage remembers nothing
  const kept = keys.load()?.remembered ?? false;
  key.value = '';
  connect(k, kept);
});
forget.addEventListener('click', () => {
  wanted = false;
  keys.forget();
  remember.checked = false;
  connection.disconnect();
});

connection.on(show);
$('stagedChatTitle').closest('section').before(panel);
const kept = keys.load();
if (kept) { remember.checked = kept.remembered; connect(kept.key, kept.remembered); } else show(connection.state());
document.body.dataset.stagedApiReady = '';
