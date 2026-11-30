// What a visitor does with a clean proposal on /add (Portrayal #1954): download
// it as a zip laid out as the library lays it out, and request the device with
// the existing device-request issue form, vendor and model filled in. Pure, so
// tests/add/ holds it under Node; the zip itself is fflate's (vendored with
// three's addons), written in the page.

export const REQUEST_FORM = 'https://github.com/roc-ops/Portrayal/issues/new';

const strip = (path, folder) => String(path).replace(new RegExp(`^${folder}/`), '');

// [{name, text}]: each file of the set at its place in the library. A device or
// layout box goes under devices/, a component contract or skin under
// components/. A layout also brings the device.yaml it became (`expanded`, the
// kit's expandLayout devices), beside it, as the library keeps both.
export function zipEntries(files, expanded = []) {
  const out = [];
  for (const f of files ?? []) {
    if (!f?.text) continue;
    if (f.box === 'device' || f.box === 'layout') out.push({name: `devices/${strip(f.path, 'devices')}`, text: f.text});
    else if (f.box === 'component' || f.box === 'skin') out.push({name: `components/${strip(f.path, 'components')}`, text: f.text});
  }
  for (const d of expanded ?? []) {
    const name = `devices/${strip(d.path, 'devices')}`;
    if (!out.some(e => e.name === name)) out.push({name, text: d.text});
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// The zip's own name: the device's folder, as <vendor>-<name>-proposal.zip.
export function zipName(files) {
  const dev = (files ?? []).find(f => f.box === 'device' || f.box === 'layout');
  const parts = strip(dev?.path ?? '', 'devices').split('/');
  return parts.length >= 3 ? `${parts[0]}-${parts[1]}-proposal.zip` : 'proposal.zip';
}

// The device-request form with the vendor and model filled in, and a note
// asking for the zip. GitHub fills an issue form's fields from query
// parameters named by the fields' ids (device, notes) and the title.
export function requestUrl({vendor, model, library, zip}) {
  const device = [vendor, model].filter(Boolean).join(' ');
  const lib = library?.date ? ` against the library as of ${library.date}${library.commit ? ` (${library.commit})` : ''}` : '';
  const q = new URLSearchParams({
    template: 'device-request.yml',
    title: `${device}: proposal from portrayal.dev/add`,
    device,
    notes: `A proposal written with a chat assistant on portrayal.dev/add, which lints clean${lib}. `
      + `Attach ${zip} to this issue: drag it into this box.`,
  });
  return `${REQUEST_FORM}?${q}`;
}

// {clean, why}: both actions are for a clean proposal only, one that lints
// with no error at maturity modelled. `why` says, for a proposal that is not,
// why they are off.
export function cleanState(result) {
  if (!result) return {clean: false, why: 'Check a proposal first.'};
  const n = (result.problems ?? []).filter(x => x.severity === 'error').length;
  if (n) {
    return {clean: false,
            why: `Not a clean proposal yet: ${n} error${n === 1 ? '' : 's'} to fix first. A maintainer can only take a proposal that lints clean, so the download and the request wait for it.`};
  }
  return {clean: true, why: ''};
}
