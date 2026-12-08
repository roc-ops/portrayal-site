// THE DOCUMENTS A VISITOR GAVE, AS THE STAGED BUILD'S HOST (Portrayal #1992,
// spec #1984). The person adds PDFs and images on the page. They are opened in
// this tab (source-load.js), kept in this browser (staged-store.js) and sent
// nowhere by this file. The sources stage's tools read them through `host`:
//
//   const docs = createSources({store});
//   await docs.restore();              the documents kept from last time
//   await docs.add(file);              one more, or a newer copy of the same name
//   docs.listed()                      [{document, kind, pages}]
//   docs.host                          {list, text, look, figure} for createSession
//   await docs.href(document, page)    a blob URL of the rendered page, to draw
//                                      as the source underlay; null when the
//                                      document is not in this browser
//   await docs.clear()                 forget them all
//
// WHAT LEAVES THE TAB is decided by the caller, not here: `text` and `look`
// return a page's words and a picture of it to the session, which hands them to
// the visitor's own AI only after the person was told (staged-session.js).
//
// ONE RENDERED PAGE IS KEPT AT A TIME. A page is rendered at up to 40
// megapixels, which is 160 MB as a canvas, so looking at another page lets the
// last one go.
import {openSource, lookSize} from './source-load.js';

const base64 = async blob => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const png = canvas => new Promise(ok => canvas.toBlob(ok, 'image/png'));

export function createSources({store}) {
  const docs = new Map();       // name -> {source, file}
  let last = null;              // {key, shown}: the one rendered page kept
  let shown = null;             // {key, href}: the page drawn as the underlay

  const listed = () => [...docs].map(([document, d]) => ({document, kind: d.source.kind, pages: d.source.pages}));
  function named(document) {
    const d = docs.get(document);
    if (d) return d.source;
    const have = listed().map(x => x.document);
    throw new Error(have.length ? `there is no document named ${document}. The documents are: ${have.join(', ')}`
      : 'the person has given no document yet. Ask them to add their datasheets and guides on the page');
  }
  async function rendered(document, page) {
    const key = `${document}#${page}`;
    if (last?.key !== key) last = {key, shown: await named(document).render(page)};
    return last.shown;
  }
  const keep = () => store.saveSources([...docs.values()].map(d => d.file));

  return {
    listed,
    async add(file) {
      const source = await openSource(file);
      docs.set(source.name, {source, file: {file, name: file.name, type: file.type}});
      if (last?.key.startsWith(`${source.name}#`)) last = null;
      await keep();
    },
    async restore() {
      for (const kept of await store.loadSources()) {
        try {
          const source = await openSource(new File([kept.file], kept.name, {type: kept.type}));
          docs.set(source.name, {source, file: kept});
        } catch { /* a file this browser can no longer read is asked for again */ }
      }
    },
    async clear() {
      docs.clear();
      last = null;
      if (shown) URL.revokeObjectURL(shown.href);
      shown = null;
      await keep();
    },
    async href(document, page) {
      const key = `${document}#${page}`;
      if (shown?.key === key) return shown.href;
      if (!docs.has(document)) return null;
      const r = await rendered(document, page);
      if (shown) URL.revokeObjectURL(shown.href);
      shown = {key, href: URL.createObjectURL(await png(r.canvas))};
      return shown.href;
    },
    host: {
      list: async () => listed(),
      text: async ({document, page}) => {
        const text = await named(document).text(page);
        return {document, page, text, ...(text ? {} : {say: 'This page has no text to read. Look at it with look_at_page.'})};
      },
      figure: async ({document, page}) => {
        const r = await rendered(document, page);
        return {width: r.width, height: r.height, dpi: r.dpi};
      },
      look: async ({document, page, box}) => {
        const r = await rendered(document, page);
        const look = lookSize({width: r.width, height: r.height, box});
        const [x0, y0, x1, y1] = look.box;
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = look.width;
        canvas.height = look.height;
        canvas.getContext('2d').drawImage(r.canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, look.width, look.height);
        const k = Math.round(look.reduction * 1000) / 1000;
        return {
          document, page, box: look.box, width: look.width, height: look.height, reduction: k,
          figure: {width: r.width, height: r.height},
          say: `This picture shows figure pixels ${x0}, ${y0} to ${x1}, ${y1}. A point (u, v) on it is figure pixel `
            + `(${x0} + u * ${k}, ${y0} + v * ${k}). Look at a smaller region to place a point exactly.`,
          image: {mediaType: 'image/png', data: await base64(await png(canvas))},
        };
      },
    },
  };
}
