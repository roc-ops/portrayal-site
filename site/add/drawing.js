// The Add a device page's words and layout for a drawn proposal (Portrayal
// #1949). The drawing is the kit's renderProposal: the library's own renderer,
// in Pyodide. Pure, so tests/add/ holds it under Node.
import {faceFile} from '../faces.js';

// The words the kit draws on every face, and the page puts on its 3D view,
// whose textures carry no band.
export const BAND = 'PROPOSAL, not reviewed';

const LARGE = ['front', 'rear'];
const SMALL = ['top', 'bottom', 'left', 'right'];

// {large, small}: the faces renderProposal drew, front and rear large, the
// other four small, each in the library's order.
export function faceLayout(result) {
  const have = result?.faces ?? {};
  return {large: LARGE.filter(f => f in have), small: SMALL.filter(f => f in have)};
}

const list = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

// The notice a draft proposal carries: the faces it does not draw yet. ''
// when all six are there.
export function missingNotice(missing) {
  const xs = missing ?? [];
  if (!xs.length) return '';
  return xs.length === 1 ? `Not yet modelled: this face is missing: ${xs[0]}.`
    : `Not yet modelled: these faces are missing: ${list(xs)}.`;
}

// One configuration in the switcher.
export function configLabel(c) {
  const head = c.default ? `${c.name} (default)` : c.name;
  return c.description ? `${head}: ${c.description}` : head;
}

// A face's file name, as the proposal's own build names it: a face drawn the
// same in two configurations is one file, under the first one's name, so it is
// looked up in <device>.configs.json, never built from the config.
export function faceFileName(result, face) {
  let index = null;
  try {
    index = JSON.parse(result?.dist?.[`${result.device}.configs.json`] ?? 'null');
  } catch {
    index = null;
  }
  return faceFile(index ?? {device: result.device}, result.config, face);
}
