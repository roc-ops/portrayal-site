// WHERE THE STAGED ADD A DEVICE PAGE KEEPS A VISITOR'S WORK (Portrayal #1989):
// this browser's IndexedDB, and nowhere else. Two things under two keys: the
// session's doc (plain JSON, see staged-session.js) and the documents the
// person gave, so a reload can read them and draw the source underlay again
// without asking for the files. A vendor's PDF does not fit localStorage; a
// Blob in IndexedDB does.
//
//   const store = browserStore();
//   await store.load() / store.save(doc)              the session's store
//   await store.loadSources() / store.saveSources(l)  [{file: Blob, name, type}]
const DB = 'portrayal-add-staged';
const WORK = 'work';

const done = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });

export function browserStore({name = DB} = {}) {
  let opening = null;
  const db = () => (opening ??= new Promise((ok, no) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(WORK);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  }));
  const get = async key => (await done((await db()).transaction(WORK).objectStore(WORK).get(key))) ?? null;
  const put = async (key, value) => { await done((await db()).transaction(WORK, 'readwrite').objectStore(WORK).put(value, key)); };
  return {
    load: () => get('doc'),
    save: doc => put('doc', doc),
    loadSources: async () => (await get('sources')) ?? [],
    saveSources: list => put('sources', list),
  };
}
