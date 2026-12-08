// WHEN A PROPOSAL IS NOT DRAWN IN 3D (Portrayal #1953 SECURITY). A proposal is
// a stranger's file, and the 3D viewer reads its faces as markup. Lint refuses
// markup that could run as script (rule 'unsafe-svg': an on* handler, a
// <script>, a javascript: link), and a proposal it refused is never handed to
// the viewer. Pure, so tests/add/ holds it under Node.
import {list} from './words.js';

/** The files lint refuses as unsafe SVG. */
export function unsafeSvg(problems) {
  return [...new Set((problems ?? []).filter(x => x.rule === 'unsafe-svg').map(x => x.path ?? 'a file'))];
}

/** Why the 3D view is skipped, or ''. */
export function skip3d(paths) {
  if (!paths.length) return '';
  return `Not drawn in 3D: ${list(paths)} ${paths.length === 1 ? 'carries' : 'carry'} markup that is unsafe in a page `
    + '(lint\'s unsafe-svg). Ask your AI to draw the part again without it, and the 3D view comes back.';
}
