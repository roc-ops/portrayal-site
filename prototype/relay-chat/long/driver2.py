import time, json, socket
from playwright.sync_api import sync_playwright
T0=time.time()
def log(*a): print(f"[{time.time()-T0:7.1f}s]", *a, flush=True)
URL="http://localhost:8765/?wait=70"
with sync_playwright() as p:
    b=p.chromium.launch(headless=True); pg=b.new_page()
    while True:
        try: socket.create_connection(("127.0.0.1",9333),1).close(); break
        except OSError: time.sleep(0.5)
    pg.goto(URL); log("page open")
    st=lambda: pg.evaluate("()=>({stage:S.stage,panel:S.panel,review:S.review,waits:S.waits,says:document.querySelectorAll('#log .ai').length})")
    def until(desc, fn, t=240):
        e=time.time()+t
        while time.time()<e:
            s=st()
            if fn(s): log("OK", desc, json.dumps(s)); return True
            time.sleep(1)
        log("TIMEOUT", desc, json.dumps(st())); return False
    def ask(t, wait=180):
        n=st()["says"]; log("TYPE", t); pg.fill("#msg", t); pg.press("#msg","Enter"); return until("answered: "+t[:30], lambda s:s["says"]>n, wait)
    def idle(sec):
        w=st()["waits"]; log(f"IDLE {sec}s"); time.sleep(sec); log("waits during idle:", st()["waits"]-w)
    if until("agent arrived", lambda s:s["waits"]>=1, 180):
        ask("Set the panel to 440 by 43.7 mm.")
        until("review waiting", lambda s:s["review"]=="waiting"); pg.click("#approve"); log("approved")
        idle(600); ask("Still there after ten minutes? What size is the panel?")
        idle(600); ask("And after another ten minutes: what did I approve?")
        log("RELOAD"); pg.goto(URL)
        if until("agent back after reload", lambda s:s["waits"]>=1, 240): ask("The page was reloaded. Can you hear me? Reply with the word yes.")
        idle(420); ask("Last check. Say done.")
        pg.fill("#msg","goodbye"); pg.press("#msg","Enter"); time.sleep(20)
    log("FINAL", json.dumps(pg.evaluate("()=>[...document.querySelectorAll('#log div')].map(d=>d.className+': '+d.textContent)"), indent=1))
    b.close()
