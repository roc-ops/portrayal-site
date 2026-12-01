// The Add a device page's two DOM helpers, shared by its panels.

export const $ = id => document.getElementById(id);

/** An element: attrs (class, text, or any attribute) and children. */
export function el(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null) n.append(c);
  return n;
}
