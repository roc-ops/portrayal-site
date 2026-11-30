// The parts panel on /add (Portrayal #1951): a pasted parts list, and the
// parts answer @portrayal/kit/proposal's partsCheck gives for it - the count
// per group, each line with what to do, the pick lists, and the stop when a
// line needs its own pull request first. The words are site/add/parts.js's.
import {partsCheck} from './kit.js';
import {GROUP_LABEL, partsSummary, lineAdvice} from './parts.js';

const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, kids = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null) n.append(c);
  return n;
};

export function mountPartsPanel({onAnswer} = {}) {
  const box = $('partsBox'), results = $('partsResults');
  const status = t => { $('partsStatus').textContent = t; };
  let run = 0, timer = 0;

  function render(a) {
    const {stop, flags} = partsSummary(a);
    $('partsStop').textContent = stop;
    $('partsStop').hidden = !stop;
    $('partsCounts').replaceChildren(...Object.entries(GROUP_LABEL).map(([g, label]) =>
      el('li', {'data-group': g, class: a.counts[g] ? '' : 'is-zero'}, [
        el('span', {class: 'parts-count mono', text: String(a.counts[g] ?? 0)}), ` ${label}`])));
    $('partsFlags').replaceChildren(...flags.map(f => el('li', {text: f})));
    $('partsLines').replaceChildren(...a.lines.map(l => el('li', {
      class: 'parts-line', 'data-n': String(l.n), 'data-group': l.group, 'data-blocking': String(!!l.blocking)}, [
      el('span', {class: 'add-line mono', text: `line ${l.n}`}),
      el('span', {class: 'parts-group', 'data-group': l.group, text: GROUP_LABEL[l.group] ?? l.group}),
      el('code', {class: 'parts-text mono', text: l.text}),
      el('span', {class: 'parts-advice', text: lineAdvice(l)}),
      l.choose === 'pick' && l.candidates?.length
        ? el('ul', {class: 'parts-picks'}, l.candidates.map(c => el('li', {class: 'parts-pick mono', text: c})))
        : null,
      el('span', {class: 'parts-reason', text: l.reason}),
    ])));
    const who = [a.vendor?.name, a.model].filter(Boolean).join(' ');
    status(`${who ? `${who}: ` : ''}${a.lines.length} line${a.lines.length === 1 ? '' : 's'} checked${a.blocked ? ', and the device is stopped' : ''}.`);
    results.hidden = false;
    results.dataset.checked = '';
    onAnswer?.(a);
  }

  async function check() {
    const mine = ++run;
    if (!box.value.trim()) {
      results.hidden = true;
      status('Waiting for a parts list.');
      onAnswer?.(null);
      return;
    }
    try {
      const a = await partsCheck(box.value);
      if (mine === run) render(a);
    } catch (e) {
      if (mine === run) {
        results.hidden = true;
        status(`The parts check could not run: ${e?.message ?? e}`);
        onAnswer?.(null);
      }
    }
  }

  box.addEventListener('input', () => {
    delete results.dataset.checked;
    clearTimeout(timer);
    timer = setTimeout(check, 200);
  });
  if (box.value.trim()) check();
}
