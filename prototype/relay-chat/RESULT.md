PROTOTYPE, throwaway. Question: can the person type on the page while a subscription Claude, connected through the MCP-B relay, does the work?
Verdict 2026-12-07: yes, in one scripted run. Claude Code 2.1.337 headless (`claude -p`, --mcp-config mcp.json) stayed in the loop for 206 s and 22 turns:
answered through `say`, acted on a spoken 2 mm correction, took a review verdict from `submit_stage_for_review`, kept polling through a 130 s silence
(wait_for_person returns NOTHING_YET after 50 s), and reported a refused edit to a closed stage. It ended only on "goodbye".
Not tested: silences over ~2 min, a 30+ min session, Claude Desktop, tool waits longer than 50 s, a page reload mid-session.
Found: the page must open after the relay is listening, or the agent sees no tools and gives up; on a quiet wait the agent acted unasked (submitted for review).
Run: python3 -m http.server 8765 --bind 127.0.0.1; claude -p "$(cat prompt.txt)" --mcp-config mcp.json --strict-mcp-config --allowedTools mcp__page; python3 driver.py 130

Long session, same day (long/driver2.py, long/driver.log): 30 min 26 s, 51 turns, ended only on "goodbye".
- Two 10 minute silences and one 7 minute silence: the agent kept polling (about one call a minute) and answered within 2 s each time.
- The relay answers "Host response timeout" after about 60 s. A 70 s wait hit it every time; the agent called again and nothing was lost. Keep the page's wait under 60 s.
- Page reload: the old tool call failed with "Tool source disconnected", the agent listed tools again and was back in 3 s. Page state was lost because this page keeps none.
- Usage for the half hour: 1.34 M cached input tokens read, 37 k written, 2.3 k output; the CLI priced it at 0.25 USD. Idle polling is most of it.
- index.html needs the site's vendor/mcp-b files beside it (global.js, embed.js, widget.html).
Not tried: Claude Desktop.
