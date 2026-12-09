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

// WHAT AN AGENT IS SHOWN OF A PAGE (Portrayal #1992). A model is shown a
// picture no longer than MAX_LOOK on a side, so a look is a region of the
// rendered page, `box` as [x0, y0, x1, y1] in figure pixels or the whole page,
// reduced to fit. The answer is the region as it was cut to the page, the size
// of the picture, the reduction (figure pixels to one picture pixel), and
// toFigure, which turns a point on the picture into figure pixels.
export const MAX_LOOK = 1568;

export function lookSize({width, height, box, maxSide = MAX_LOOK}) {
  if (box !== undefined && !(Array.isArray(box) && box.length === 4 && box.every(Number.isFinite))) {
    throw new Error('box is [x0, y0, x1, y1] in figure pixels');
  }
  const [ax, ay, bx, by] = box ?? [0, 0, width, height];
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx))), y0 = Math.max(0, Math.floor(Math.min(ay, by)));
  const x1 = Math.min(width, Math.ceil(Math.max(ax, bx))), y1 = Math.min(height, Math.ceil(Math.max(ay, by)));
  if (!(x1 > x0 && y1 > y0)) throw new Error(`the region ${JSON.stringify(box)} is outside the page, which is ${width} x ${height} px`);
  const reduction = Math.max(1, Math.max(x1 - x0, y1 - y0) / maxSide);
  return {
    box: [x0, y0, x1, y1], reduction,
    width: Math.round((x1 - x0) / reduction), height: Math.round((y1 - y0) / reduction),
    toFigure: p => ({x: Math.round(x0 + p.x * reduction), y: Math.round(y0 + p.y * reduction)}),
  };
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

// Open a File (or Blob). Answers {kind: 'pdf' | 'image', name, pages, render,
// text}. text(page) answers the page's words; an image has none.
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
    const has = page => {
      if (!(Number.isInteger(page) && page >= 1 && page <= doc.numPages)) {
        throw new Error(`there is no page ${page}: ${name || 'this PDF'} has ${doc.numPages}`);
      }
    };
    // The page's words, a line of the page to a line of text, as PDF.js reads them.
    const text = async (page = 1) => {
      has(page);
      const {items} = await (await doc.getPage(page)).getTextContent();
      return items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('').replace(/[ \t]+\n/g, '\n').trim();
    };
    return {kind: 'pdf', name, pages: doc.numPages, text, async render(page = 1, {dpi = DPI} = {}) {
      has(page);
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
  return {kind: 'image', name, pages: 1, text: async () => '', async render() {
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
