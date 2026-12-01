// The proposal as a zip (#1954), written with fflate, which the site already
// vendors with three's addons. [{name, text}] -> Uint8Array.
import {zipSync, strToU8} from '../../vendor/three/addons/libs/fflate.module.js';

// A fixed date, so the same files make the same zip.
const MTIME = new Date('2026-01-01T00:00:00Z');

export function proposalZip(entries) {
  const tree = {};
  for (const e of entries) tree[e.name] = [strToU8(e.text), {mtime: MTIME}];
  return zipSync(tree, {level: 6});
}
