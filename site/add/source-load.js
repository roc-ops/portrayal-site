// A VISITOR'S SOURCE, OPENED IN THEIR BROWSER (Portrayal #1987). A PDF page or
// an image becomes a canvas a figure can be measured on. The file is read from
// the File the visitor chose and goes nowhere: nothing here fetches, posts or
// stores it. PDF.js is the vendored copy (vendor/pdfjs/), imported only when a
// PDF is opened, and it is given no font or character-map URL to fetch from.

const PDFJS = '/vendor/pdfjs/pdf.min.mjs';
const PDFJS_WORKER = '/vendor/pdfjs/pdf.worker.min.mjs';

// The modelling guide renders a page at 400 to 600 dpi before it measures. A
// page too large for that is rendered as fine as the canvas allows, and the
// answer says what it got, so a caller is never told 600 when it has 227.
export const DPI = 600;
export const MAX_PIXELS = 40e6;

// The canvas a page of widthPt x heightPt points (1/72 in) is rendered on.
export function renderSize({widthPt, heightPt, dpi = DPI, maxPixels = MAX_PIXELS}) {
  const over = (widthPt * dpi / 72) * (heightPt * dpi / 72) / maxPixels;
  if (over > 1) dpi = Math.floor(dpi / Math.sqrt(over));
  return {dpi, scale: dpi / 72, width: Math.round(widthPt * dpi / 72), height: Math.round(heightPt * dpi / 72)};
}

let pdfjs = null;
async function loadPdfjs() {
  if (!pdfjs) {
    pdfjs = await import(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  }
  return pdfjs;
}

const isPdf = (bytes) => bytes.length > 4 && String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-';

// Open a File (or Blob). Answers {kind: 'pdf' | 'image', name, pages, render}.
// render(page, {dpi}) answers {canvas, width, height, dpi, page}; an image has
// one page, is drawn at its own pixels, and its dpi is null because the file's
// pixels say nothing certain about millimetres. A file that is neither is
// refused with a reason.
export async function openSource(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name || '';
  if (isPdf(bytes)) {
    const lib = await loadPdfjs();
    let doc;
    try {
      doc = await lib.getDocument({data: bytes, isEvalSupported: false, disableAutoFetch: true, disableStream: true,
        disableRange: true}).promise;
    } catch (e) {
      throw new Error(`${name || 'this file'} could not be read as a PDF: ${e.message}`);
    }
    return {kind: 'pdf', name, pages: doc.numPages, async render(page = 1, {dpi = DPI} = {}) {
      if (!(Number.isInteger(page) && page >= 1 && page <= doc.numPages)) {
        throw new Error(`there is no page ${page}: ${name || 'this PDF'} has ${doc.numPages}`);
      }
      const p = await doc.getPage(page);
      const at72 = p.getViewport({scale: 1});
      const size = renderSize({widthPt: at72.width, heightPt: at72.height, dpi});
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await p.render({canvasContext: ctx, viewport: p.getViewport({scale: size.scale})}).promise;
      return {canvas, width: canvas.width, height: canvas.height, dpi: size.dpi, page};
    }};
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], {type: file.type || ''}));
  } catch {
    throw new Error(`${name || 'this file'} is not a PDF or an image this browser can read`);
  }
  return {kind: 'image', name, pages: 1, async render() {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    return {canvas, width: canvas.width, height: canvas.height, dpi: null, page: 1};
  }};
}
