// New vendor components on /add (Portrayal #1953): the page's words for why a
// contract/skin pair is offered, and for a pasted part that is refused (a
// shared namespace) or set aside (the library already has it). Pure, so
// tests/add/ holds it under Node. Which pairs to offer is the kit's
// componentBoxes; the rules are lint's.
import {SHARED_NAMESPACES} from './kit.js';

const FROM = {parts: 'new in the parts list', device: 'named by the device, not in the library'};

/** Why a pair is offered: componentBoxes' `from`, in words. */
export const offeredFrom = from => (from ?? []).map(f => FROM[f] ?? f).join(', ');

const nsOf = path => String(path ?? '').replace(/^components\//, '').split('/')[0];

/** {state, note} for a component or skin box: 'refused' for a shared
 *  namespace (known from the path at once, and lint's 'shared' error says the
 *  same), 'library' when lint set it aside for the library's own part, else ''. */
export function fileState(file, problems) {
  const mine = (problems ?? []).filter(x => x.box === file.box && x.path === file.path);
  const ns = nsOf(file.path);
  if (SHARED_NAMESPACES.includes(ns) || mine.some(x => x.rule === 'shared')) {
    return {state: 'refused',
            note: `Refused: ${ns}/ is a shared namespace, and a shared part cannot come with a proposal. `
              + 'It needs its own pull request to the library first; a maintainer reviews it on its own. '
              + 'Until then the device cannot use it.'};
  }
  if (mine.some(x => x.rule === 'library-has')) {
    return {state: 'library',
            note: "The library already has this part, so the library's part is used and this file is set aside."};
  }
  return {state: '', note: ''};
}
