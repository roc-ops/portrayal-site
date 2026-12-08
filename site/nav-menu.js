// THE NAV MENUS, for a page whose Content-Security-Policy runs no inline
// script (add.html, Portrayal #1998). The other pages carry these same lines
// inline, at the end of their body.
//
// Close the export menu on Escape or on a click outside it. <details> handles
// opening, keyboard focus and the disclosure semantics on its own; these are the
// two behaviors a nav menu needs that it does not give you.
document.addEventListener('click', e => {
  for (const d of document.querySelectorAll('details.navmenu[open]')) {
    if (!d.contains(e.target)) d.open = false;
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  for (const d of document.querySelectorAll('details.navmenu[open]')) {
    d.open = false;
    d.querySelector('summary')?.focus();
  }
});
