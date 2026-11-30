// THE TWO PROMPTS on /add (Portrayal #1952). Prompt 1 is the build's, from
// this site's proposal bundle, with a copy button at the top of the flow.
// Prompt 2 is the kit's promptTwo over the parts answer, shown under the
// answer with its own copy button, and in its STOP state when the answer is
// blocked.
import {loadPrompts, promptTwo} from './kit.js';
import {promptTwoState} from './reply.js';

const $ = id => document.getElementById(id);

async function copy(text, note) {
  try {
    await navigator.clipboard.writeText(text);
    note.textContent = 'Copied. Paste it to your assistant.';
  } catch {
    note.textContent = 'Your browser would not copy; open the prompt below and select it instead.';
  }
}

function wire(button, note, text) {
  button.onclick = () => copy(text(), note);
}

/** Load the prompts and show prompt 1. Returns {onAnswer}, which the parts
 *  panel calls with each parts answer (null when there is none). */
export function mountPrompts() {
  let prompts = null;
  let answer = null;
  let two = '';
  const one = $('prompt1Copy');
  wire(one, $('prompt1Note'), () => prompts?.one ?? '');
  wire($('prompt2Copy'), $('prompt2Note'), () => two);

  const showTwo = () => {
    const box = $('prompt2');
    delete box.dataset.ready;
    if (!answer || !prompts) {
      box.hidden = true;
      two = '';
      return;
    }
    try {
      two = promptTwo(answer, prompts);
    } catch (e) {
      box.hidden = true;
      two = '';
      $('partsStatus').textContent += ` Prompt 2 could not be written: ${e?.message ?? e}`;
      return;
    }
    const state = promptTwoState(answer);
    $('prompt2Stop').textContent = state.note;
    $('prompt2Stop').hidden = !state.stop;
    box.toggleAttribute('data-stop', state.stop);
    $('prompt2Copy').textContent = state.copy;
    $('prompt2Note').textContent = `${two.length.toLocaleString('en-US')} characters`;
    $('prompt2Text').textContent = two;
    box.hidden = false;
    box.dataset.ready = '';
  };

  loadPrompts().then(p => {
    prompts = p;
    $('prompt1Text').textContent = p.one;
    $('prompt1Note').textContent = `${p.one.length.toLocaleString('en-US')} characters, from the library as of ${p.library?.date ?? 'an unknown date'}`;
    one.disabled = false;
    $('prompt1').dataset.ready = '';
    showTwo();
  }, e => {
    $('prompt1Note').textContent = `Prompt 1 could not be loaded: ${e?.message ?? e}`;
  });

  return {
    onAnswer(a) {
      answer = a;
      showTwo();
    },
  };
}
