// The proposal as a zip (#1954), written with fflate, which the site already
// vendors with three's addons. [{name, text}] -> Uint8Array, and back.
import {zipSync, unzipSync, strToU8, strFromU8} from '../../vendor/three/addons/libs/fflate.module.js';

// A fixed date, so the same files make the same zip.
const MTIME = new Date('2026-01-01T00:00:00Z');

export function proposalZip(entries) {
  const tree = {};
  for (const e of entries) tree[e.name] = [strToU8(e.text), {mtime: MTIME}];
  return zipSync(tree, {level: 6});
}

// A zip read back, Uint8Array -> [{name, text}]: only the entries `wanted`
// names. A zip a visitor opens is a file from anywhere, so nothing else in it
// is handed on, and a file far larger than any work is not unpacked at all
// (the vendored fflate unpacks a whole zip or none of it). Throws with a plain
// sentence for a file that is not a zip.
export function readZip(bytes, {wanted = WORK_FILES, limit = 32e6} = {}) {
  if (bytes.length > limit) throw new Error('That file is too large to be a work downloaded from this page.');
  let files;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error('That file is not a zip.');
  }
  return wanted.filter(name => files[name]).map(name => ({name, text: strFromU8(files[name])}));
}

// The entries of a downloaded work that the page reads back to reopen it.
export const WORK_FILES = ['submission.json', 'record.json', 'chat.json'];
