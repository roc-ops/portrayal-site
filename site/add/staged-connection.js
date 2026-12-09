// WHAT BOTH AGENT CONNECTIONS DO THE SAME WAY (spec #1984, ADR 0004). The page
// reaches an AI by an API key (staged-api.js) and through the local relay
// (relay-link.js). Each speaks its own protocol, and each used to hold its own
// copy of the two things below. They are here once. Pure: no DOM, no socket
// and no provider.
//
//   stageFacts(session, stage)   what an AI is told about an open stage
//   pictured(r)                  a tool's answer, with its picture apart
//
// Neither writes a word about a stage: the title, what it produces, its
// checks and its instructions are the stage definitions', as the session holds
// them, and the rear's sentence is the definitions' too (session.rules).

/** The open stage as a connection tells its AI of it: {id, part?, face?,
 *  title, produces, instructions, checks, tools, rear}. `checks` is each
 *  check's sentence, `tools` the names of the tools open now, and `rear` the
 *  sentence a stage that builds the rear adds ('' for any other). `part` is
 *  there for a stage of a side run (Portrayal #1997), `face` for a rear stage
 *  (#1996). The API connection writes it into a <stage> block; the relay's
 *  read_stage tool answers with it. */
export function stageFacts(session, stage) {
  return {
    id: stage.id,
    ...(stage.part ? {part: stage.part} : {}),
    ...(stage.face === 'rear' ? {face: 'rear'} : {}),
    title: stage.title,
    produces: stage.produces,
    instructions: stage.instructions,
    checks: stage.checks.map(c => c.says),
    tools: session.tools().map(t => t.name),
    rear: session.rules(stage).rear,
  };
}

/** What the session answered a call, with its picture apart: {ok, refused?,
 *  rest, image}. `image` is {mediaType, data} (base64) when the answer holds
 *  a picture (look_at_page), else null, and `rest` is the result without it.
 *  A picture goes to a model as a picture: as JSON text it would cost many
 *  tokens and show nothing. Each connection wraps the two in its own
 *  protocol's blocks. */
export function pictured(r) {
  if (!r.ok) return {ok: false, refused: r.refused, rest: null, image: null};
  const image = r.result?.image;
  if (!(image?.data && image.mediaType)) return {ok: true, rest: r.result, image: null};
  const {image: _, ...rest} = r.result;
  return {ok: true, rest, image: {mediaType: image.mediaType, data: image.data}};
}
