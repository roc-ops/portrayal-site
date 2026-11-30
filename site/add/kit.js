// THE ONE PLACE THE ADD A DEVICE PAGE MEETS THE KIT. The page and its tests
// import from here and nowhere else.
//
// @portrayal/kit/proposal (Portrayal #1948) runs the library's own lint over a
// proposal, in Pyodide in a background worker. It is vendored with the rest of
// the kit by refresh-assets.sh, and its tools with it: the build's proposal
// bundle, at assets/dist/proposal/. The kit's default bundle URL is
// ../dist/proposal/ beside the PAGE, which is not where this site keeps it, so
// every call is given this site's own.
import * as kit from '../../vendor/proposal.js';

export const BUNDLE_URL = new URL('../../assets/dist/proposal/', import.meta.url).href;

const withBundle = options => ({bundleUrl: BUNDLE_URL, ...options});

// Start Python and the tools when the page opens, so the first check pays only
// for lint. Resolves {library}.
export const warmUp = (options = {}) => kit.warmUp(withBundle(options));

// lintProposal(files, options) -> {problems, skipped, library, maturity}.
export const lintProposal = (files, options = {}) => kit.lintProposal(files, withBundle(options));
