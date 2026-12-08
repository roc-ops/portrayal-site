import time, json, sys
from playwright.sync_api import sync_playwright
T0=time.time()
def log(*a): print(f"[{time.time()-T0:6.1f}s]", *a, flush=True)
IDLE=int(sys.argv[1]) if len(sys.argv)>1 else 130
with sync_playwright() as p:
    b=p.chromium.launch(headless=True); pg=b.new_page()
    pg.on("console", lambda m: m.type in("error","warning") and log("console", m.text[:200]))
    import socket
    while True:
        try: socket.create_connection(("127.0.0.1",9333),1).close(); break
        except OSError: time.sleep(0.5)
    log("relay is listening"); pg.goto("http://localhost:8765/?wait=50")
    st=lambda: pg.evaluate("()=>({stage:S.stage,panel:S.panel,review:S.review,waits:S.waits,calls:S.calls.length,says:document.querySelectorAll('#log .ai').length})")
    def until(desc, fn, t=240):
        e=time.time()+t
        while time.time()<e:
            s=st()
            if fn(s): log("OK", desc, json.dumps(s)); return True
            time.sleep(1)
        log("TIMEOUT", desc, json.dumps(st())); return False
    def typ(t): log("TYPE", t); pg.fill("#msg", t); pg.press("#msg","Enter")
    ok=until("agent arrived (first wait_for_person)", lambda s:s["waits"]>=1, 180)
    if ok:
        typ("Hi. Set the panel to 440 by 43.7 mm.")
        until("panel set and review waiting", lambda s:s["panel"] and s["review"]=="waiting")
        typ("It is about 2 mm too narrow.")
        until("panel widened and review waiting again", lambda s:s["panel"] and s["panel"]["w"]>441 and s["review"]=="waiting")
        log("CLICK approve"); pg.click("#approve")
        until("back to waiting after approval", lambda s:s["stage"]=="done")
        w=st()["waits"]; log(f"IDLE {IDLE}s"); time.sleep(IDLE); log("waits during idle:", st()["waits"]-w)
        n=st()["says"]; typ("Are you still there? What size is the panel?")
        until("answered after idle", lambda s:s["says"]>n, 120)
        n=st()["says"]; typ("Now set the panel to 400 by 40.")
        until("answered the closed-stage request", lambda s:s["says"]>n, 120)
        typ("goodbye"); time.sleep(20)
    log("FINAL", json.dumps(pg.evaluate("()=>({S, log:[...document.querySelectorAll('#log div')].map(d=>d.className+': '+d.textContent)})"), indent=1))
    pg.screenshot(path="final.png"); b.close()
