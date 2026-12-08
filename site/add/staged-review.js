// WHAT A STAGE REVIEW SHOWS ON THE PAGE (Portrayal #1995). The stage's
// definition lists what its review puts in front of the person, and the kit's
// reviewContent turns that list into things to look at: the same code the
// checkout's local review page is made by, so both show one table. Pure: no
// DOM, so tests/add/ holds it under Node.
//
//   await reviewShown({view, render})   [{id, says, rows, note?, gaps?, drawn?}]
//
// `view` is session.view() and `render` is renderProposal. One entry for each
// thing the open review shows, in the definition's order, and none when no
// review is open:
//   rows    the table: [name, value] or, for a fact, [name, value, document and page]
//   gaps    for the facts: [name, note] of what no document states
//   note    a sentence to show with it: the face is not checked against a
//           drawing, or the table could not be made
//   drawn   true when the kit drew a picture for it
//
// THE PICTURE IS NOT PASSED ON. The kit's picture holds the proposal's own
// SVG, a stranger's markup. The page shows the face in its own drawing, as an
// image (staged-drawing.js), so a review's picture is said to be on the
// drawing and never put in the page.
import {reviewContent} from './kit.js';

export async function reviewShown({view, render}) {
  const review = view.review;
  if (!review) return [];
  let content;
  try {
    content = await reviewContent({review, files: view.files, render, sources: view.sources});
  } catch (e) {
    // the review is still the person's to answer: say what could not be shown
    return review.shows.map(s => ({id: s.id, says: s.says, rows: [], note: `This could not be drawn for the review: ${e.message}`}));
  }
  return content.shows.map(s => ({
    id: s.id,
    says: s.says,
    rows: s.facts ? s.facts.map(f => [f.name, f.value, f.source ?? '']) : (s.figures ?? []).map(f => [f.name, f.value]),
    ...(s.gaps?.length ? {gaps: s.gaps.map(g => [g.name, g.note])} : {}),
    ...(s.note ? {note: s.note} : {}),
    ...(s.picture ? {drawn: true} : {}),
  }));
}
