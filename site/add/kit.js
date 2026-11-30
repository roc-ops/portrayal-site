// THE ONE PLACE THE ADD A DEVICE PAGE MEETS THE KIT. The page and its tests
// import lintProposal from here and nowhere else.
//
// TODO(Portrayal #1948): @portrayal/kit/proposal is being built on Portrayal's
// add-a-device branch. Until it is vendored, this re-exports a stand-in with
// the same signature and result shape. To swap: vendor the kit's proposal
// module and change the line below to
//   export {lintProposal} from '../../vendor/proposal.js';
export {lintProposal} from './stub-proposal.js';
