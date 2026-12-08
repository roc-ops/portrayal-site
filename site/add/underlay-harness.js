// THE UNDERLAY HARNESS (Portrayal #1987): a bare page over source-load.js,
// underlay.js and underlay-view.js, standing in for the Add a device page until
// it shows a source underlay itself. A file is opened, a page is rendered, and
// every change after that is a call: window.sourceUnderlay.call(name, args),
// which is also what the form on the page runs. Nothing is dragged.
import {$} from './dom.js';
import {openSource} from './source-load.js';
import {createUnderlay, callUnderlay, CALLS} from './underlay.js';
import {underlaySvg} from './underlay-view.js';

let source = null;      // what openSource answered
let shown = null;       // {canvas, width, height, dpi, page, href}
let underlay = null;
let loads = 0;

const fmt = (v) => JSON.stringify(v, null, 1);

function draw() {
  const stage = $('underlayStage');
  stage.replaceChildren(underlaySvg({href: shown.href, placement: underlay.placement(), pixels: shown}));
  const st = underlay.status();
  const out = $('underlayStatus');
  out.dataset.proof = st.proof ? (st.proof.ok ? 'ok' : 'failed') : 'none';
  out.dataset.verdict = st.orthographic ? st.orthographic.verdict : 'unchecked';
  const lines = [
    `${source.name || 'file'}: ${source.kind === 'pdf' ? `page ${shown.page} of ${source.pages}` : 'image'}, `
      + `${shown.width} x ${shown.height} px${shown.dpi ? ` at ${shown.dpi} dpi` : ''}`,
    st.pxPerMm ? `Scale: ${st.pxPerMm} px/mm${st.rescaled !== 1 ? ` (rescaled by ${st.rescaled})` : ''}` : 'Scale: not set',
    st.proof ? (st.proof.ok
      ? `Proof passed: ${st.proof.mm} mm measures ${st.proof.measured} mm`
      : `Proof failed: ${st.proof.mm} mm measures ${st.proof.measured} mm, ${Math.abs(st.proof.error)} mm out`) : 'Proof: none',
    st.orthographic ? `Orthographic check: ${st.orthographic.verdict}. ${st.orthographic.message}` : 'Orthographic check: not run',
    st.measurable ? 'This figure may be measured.' : `Not measurable: ${st.why}`,
  ];
  out.textContent = lines.join('\n');
}

async function show(page) {
  const r = await source.render(page);
  if (shown) URL.revokeObjectURL(shown.href);
  const blob = await new Promise(ok => r.canvas.toBlob(ok, 'image/png'));
  shown = {...r, href: URL.createObjectURL(blob)};
  underlay = createUnderlay({width: r.width, height: r.height});
  $('sourcePage').max = source.pages;
  $('sourcePage').value = r.page;
  draw();
  document.body.dataset.underlayLoaded = String(++loads);
}

async function open(file) {
  try {
    source = await openSource(file);
    await show(1);
  } catch (e) {
    $('underlayStatus').dataset.proof = 'none';
    $('underlayStatus').textContent = `Could not open: ${e.message}`;
  }
}

window.sourceUnderlay = {
  calls: CALLS,
  call(name, args) {
    if (!underlay) return {ok: false, error: 'no figure is open: choose a PDF or an image first'};
    const got = callUnderlay(underlay, name, args);
    draw();
    return got;
  },
  showPage: (n) => show(n),
  source: () => source && shown && {kind: source.kind, name: source.name, pages: source.pages, page: shown.page,
    dpi: shown.dpi, width: shown.width, height: shown.height},
  // One pixel of the rendered figure, [r, g, b, a].
  pixel(x, y) {
    return shown ? [...shown.canvas.getContext('2d').getImageData(x, y, 1, 1).data] : null;
  },
  state: () => underlay && underlay.state(),
};

$('sourceFile').addEventListener('change', (e) => { if (e.target.files[0]) open(e.target.files[0]); });
$('sourcePage').addEventListener('change', (e) => { if (source) show(+e.target.value).catch(err => { $('underlayStatus').textContent = err.message; }); });
for (const name of Object.keys(CALLS)) $('callName').append(new Option(name, name));
const hint = () => { $('callHint').textContent = CALLS[$('callName').value]; };
$('callName').addEventListener('change', hint);
hint();
$('callRun').addEventListener('click', () => {
  let args;
  try { args = $('callArgs').value.trim() ? JSON.parse($('callArgs').value) : undefined; }
  catch (e) { $('callResult').textContent = `The arguments are not JSON: ${e.message}`; return; }
  $('callResult').textContent = fmt(window.sourceUnderlay.call($('callName').value, args));
});
// A click says where it landed, in figure pixels, so a point can be typed into a call.
$('underlayStage').addEventListener('click', (e) => {
  const el = $('underlayStage').querySelector('svg');
  if (!el || !underlay) return;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(el.getScreenCTM().inverse());
  const at = el.dataset.frame === 'mm' ? underlay.toPx({x: p.x, y: p.y}) : {x: p.x, y: p.y};
  $('underlayPoint').textContent = `{"x": ${Math.round(at.x)}, "y": ${Math.round(at.y)}}`;
});
document.body.dataset.underlayReady = '';
