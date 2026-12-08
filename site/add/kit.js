// THE ONE PLACE THE ADD A DEVICE PAGE MEETS THE PROPOSAL KIT. The page and
// its tests import @portrayal/kit/proposal from here and nowhere else. (The 3D
// viewer and fflate are other kit modules, imported where they are used.)
//
// @portrayal/kit/proposal (Portrayal #1948) runs the library's own lint over a
// proposal, in Pyodide in a background worker. It is vendored with the rest of
// the kit by refresh-assets.sh, and its tools with it: the build's proposal
// bundle, at assets/dist/proposal/. The kit's default bundle URL is
// ../dist/proposal/ beside the PAGE, which is not where this site keeps it, so
// every call is given this site's own.
import * as kit from '../../vendor/proposal.js';
import {DIST} from '../dist.js';

// The site's one dist base (site/dist.js DIST, which is beside the site root),
// as a URL from here, so Node tests reach the same files: the build's dist
// folder, which here is assets/dist/, and its proposal bundle inside it.
export const DIST_URL = new URL(`../../${DIST}`, import.meta.url).href;
export const BUNDLE_URL = new URL('proposal/', DIST_URL).href;

const withBundle = options => ({bundleUrl: BUNDLE_URL, ...options});

// Start Python and the tools when the page opens, so the first check pays only
// for lint. Resolves {library}.
export const warmUp = (options = {}) => kit.warmUp(withBundle(options));

// lintProposal(files, options) -> {problems, skipped, library, maturity}.
export const lintProposal = (files, options = {}) => kit.lintProposal(files, withBundle(options));

// expandLayout(files, options) -> {devices, problems, library} (#1950): the
// device.yaml a pasted layout.yaml becomes, by the library's own expand.py.
// lintProposal expands a layout box itself; this is for showing the result.
export const expandLayout = (files, options = {}) => kit.expandLayout(files, withBundle(options));

// renderProposal(files, options) -> {device, config, configs, faces, missing,
// dist, library} (#1949): the proposal drawn by the library's own renderer.
// proposalDist(result, libraryDist) is the 3D viewer's dist over it.
export const renderProposal = (files, options = {}) => kit.renderProposal(files, withBundle(options));
export const proposalDist = kit.proposalDist;

// The parts check (#1951) reads components.json, vendors.json and
// standards.json from the build's dist folder, DIST_URL.

// partsCheck(text, options) -> the parts answer (format 2). Plain JavaScript,
// no Python: it needs no warmUp.
export const partsCheck = (text, options = {}) => kit.partsCheck(text, {distUrl: DIST_URL, ...options});

// The two prompts (#1952). loadPrompts() -> {format, library, one, two}: the
// build's prompts.json from this site's proposal bundle (prompt 1 is `one`).
// promptTwo(answer, prompts) -> prompt 2's text, from a parts answer.
export const loadPrompts = (options = {}) => kit.loadPrompts({bundleUrl: BUNDLE_URL, ...options});
export const promptTwo = kit.promptTwo;

// New vendor components (#1953). componentBoxes({answer, files, library}) ->
// [{ref, from, contract, skin}]: a contract box and a skin box per new vendor
// part (never a shared namespace, never a part the library has). partsLibrary()
// is the library it reads, as the parts check loads it from assets/dist/.
export const componentBoxes = kit.componentBoxes;
export const partsLibrary = (options = {}) => kit.loadPartsLibrary({distUrl: DIST_URL, ...options});
export const SHARED_NAMESPACES = kit.SHARED_NAMESPACES;

// The staged build (Portrayal #1986, spec #1984): a proposal built one build
// stage at a time, with a stage review after each. loadStages() -> the build's
// stages.json from this site's proposal bundle. createStagedBuild({stages,
// device, lint}) and replayRecord(record, {stages, lint}) are the kit's own;
// site/add/staged-session.js is the one caller.
export const loadStages = (options = {}) => kit.loadStages(withBundle(options));
export const createStagedBuild = kit.createStagedBuild;
export const replayRecord = kit.replayRecord;

// What a stage review shows (Portrayal #1993, #1995): reviewContent({review,
// files, render, sources}) is the kit's own, the code a checkout's local
// review page is made by. site/add/staged-review.js is the one caller.
export const reviewContent = kit.reviewContent;
