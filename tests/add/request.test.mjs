// DOWNLOAD AND REQUEST on /add (Portrayal #1954): a clean proposal downloads as
// a zip laid out as the library lays it out, and the request link opens the
// device-request form with the vendor and model filled in. These hold the zip's
// paths (through fflate, as the page writes it), the link, and when both are
// off.
import test from 'node:test';
import assert from 'node:assert/strict';
import {zipEntries, zipName, requestUrl, cleanState, REQUEST_FORM} from '../../site/add/request.js';
import {proposalZip} from '../../site/add/zip.js';
import {unzipSync, strFromU8} from '../../vendor/three/addons/libs/fflate.module.js';

const SET = [
  {box: 'device', path: 'example/overlay-switch/device.yaml', text: 'format: 1\n'},
  {box: 'component', path: 'example/psu-650w/v1/contract.yaml', text: 'kind: module\n'},
  {box: 'skin', path: 'components/example/psu-650w/v1/skins/default.svg', text: '<svg/>\n'},
];

test('the zip lays the files out as the library does: devices/ and components/', () => {
  assert.deepEqual(zipEntries(SET).map(e => e.name), [
    'components/example/psu-650w/v1/contract.yaml',
    'components/example/psu-650w/v1/skins/default.svg',
    'devices/example/overlay-switch/device.yaml',
  ]);
});

test('a layout goes in with the device.yaml it became, side by side', () => {
  const names = zipEntries([{box: 'layout', path: 'devices/example/layout-switch/layout.yaml', text: 'layout-format: 1\n'}],
                           [{box: 'device', path: 'example/layout-switch/device.yaml', text: 'format: 1\n'}]).map(e => e.name);
  assert.deepEqual(names, ['devices/example/layout-switch/device.yaml', 'devices/example/layout-switch/layout.yaml']);
});

test('the zip the page writes holds those paths and those bytes', () => {
  const files = unzipSync(proposalZip(zipEntries(SET)));
  assert.deepEqual(Object.keys(files).sort(), zipEntries(SET).map(e => e.name));
  assert.equal(strFromU8(files['devices/example/overlay-switch/device.yaml']), 'format: 1\n');
});

test("the zip is named for the device's folder", () => {
  assert.equal(zipName(SET), 'example-overlay-switch-proposal.zip');
  assert.equal(zipName([]), 'proposal.zip');
});

test('the request opens the device-request form with the vendor and model filled in, asking for the zip', () => {
  const url = new URL(requestUrl({vendor: 'Example', model: 'OVERLAY-SWITCH', library: {date: '2026-11-30', commit: 'cc604c0ef'},
                                  zip: 'example-overlay-switch-proposal.zip'}));
  assert.equal(`${url.origin}${url.pathname}`, REQUEST_FORM);
  assert.equal(url.searchParams.get('template'), 'device-request.yml');
  assert.equal(url.searchParams.get('device'), 'Example OVERLAY-SWITCH');
  assert.match(url.searchParams.get('title'), /^Example OVERLAY-SWITCH: /);
  assert.match(url.searchParams.get('notes'), /Attach example-overlay-switch-proposal\.zip/);
  assert.match(url.searchParams.get('notes'), /2026-11-30 \(cc604c0ef\)/);
});

test('both actions wait for a clean proposal, and say why', () => {
  assert.deepEqual(cleanState({problems: [{severity: 'warning'}]}), {clean: true, why: ''});
  const off = cleanState({problems: [{severity: 'error'}, {severity: 'error'}, {severity: 'warning'}]});
  assert.equal(off.clean, false);
  assert.match(off.why, /2 errors to fix first/);
  assert.equal(cleanState(null).clean, false);
});

test("the request names the vendor as the library does, and the device's model", async () => {
  const {deviceNames} = await import('../../site/add/model.js');
  const VENDORS = {vendors: {juniper: {display: 'Juniper Networks', aka: ['Juniper']}}};
  assert.deepEqual(deviceNames('name: ex3300-24t\nmanufacturer: Juniper\nmodel: EX3300-24T\n', VENDORS),
                   {vendor: 'Juniper Networks', model: 'EX3300-24T'});
  assert.deepEqual(deviceNames("manufacturer: New Vendor Inc.\nmodel: 'NV-1'\n", VENDORS), {vendor: 'New Vendor Inc.', model: 'NV-1'});
  assert.deepEqual(deviceNames('name: x1\n', null), {vendor: '', model: 'x1'});
});

test('a blocked parts answer turns both off, naming what stops the device', async () => {
  const {readFileSync} = await import('node:fs');
  const {partsCheck, DIST_URL} = await import('../../site/add/kit.js');
  const text = readFileSync(new URL('./fixtures/parts/every-group.txt', import.meta.url), 'utf8');
  const answer = await partsCheck(text, {distUrl: DIST_URL});
  const off = cleanState({problems: []}, answer);
  assert.equal(off.clean, false);
  assert.match(off.why, /STOP/);
  assert.match(off.why, /osfp-xd/);
  assert.match(off.why, /common\/fan-77mm-acme/);
  const clear = await partsCheck(readFileSync(new URL('./fixtures/parts/all-in-library.txt', import.meta.url), 'utf8'), {distUrl: DIST_URL});
  assert.deepEqual(cleanState({problems: []}, clear), {clean: true, why: ''});
  assert.deepEqual(cleanState({problems: []}, null), {clean: true, why: ''}, 'no parts list pasted: lint alone decides');
});
