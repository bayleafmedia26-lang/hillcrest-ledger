"""Run with trusted local sources only. Uses its own loopback port and temporary copy."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, shutil, tempfile, threading

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    app = root / "v2"
    shutil.copytree(Path(__file__).resolve().parents[1], app)
    (root/"index.html").write_text("Unaffected sibling")
    server = ThreadingHTTPServer(("127.0.0.1",0), partial(Quiet,directory=tmp))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    profile = tempfile.TemporaryDirectory()
    browser = pw.chromium.launch_persistent_context(profile.name,executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    c = browser
    p = c.new_page()
    p.set_default_timeout(6000)
    p.goto(origin+"/v2/?demo")
    p.get_by_text("Overview").wait_for()
    p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    p.reload()
    p.get_by_text("Overview").wait_for()
    assert p.evaluate("navigator.serviceWorker.controller.scriptURL").endswith("/v2/sw.js")
    sibling = c.new_page()
    sibling.goto(origin)
    assert sibling.evaluate("navigator.serviceWorker.controller===null")
    print("sibling outside scope")
    original = (app/"index.html").read_text()
    for version,title in [(5,"Test update"),(6,"Hillcrest Ledger")]:
        (app/"index.html").write_text(original.replace("Hillcrest Ledger",title))
        worker = app/"sw.js"
        worker.write_text(worker.read_text()+f"\n// test version {version}\n".replace("// test",f"self.testVersion={version}; // test"))
        worker.write_text(worker.read_text().replace('prefix + "12"',f'prefix + "{version}"').replace('prefix + "5"',f'prefix + "{version}"'))
        p.evaluate("navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)")
        p.wait_for_function("async()=>!!(await navigator.serviceWorker.ready).waiting")
        assert p.title()!=title
        p.get_by_role("button",name="Manage").click()
        with p.expect_navigation():
            p.get_by_text("Check for updates").click()
        p.wait_for_function("t=>document.title===t",arg=title)
        p.get_by_text("Overview").wait_for()
        assert p.get_by_text("$29,776.24").count()
        print("activated",title)
    axe = os.environ.get("AXE")
    if axe:
        p.get_by_role("button",name="Dark mode").click()
        p.evaluate(Path(axe).read_text())
        for name in ["Home","Payments","Reports","Schedule","Manage","＋ Record payment"]:
            p.get_by_role("button",name=name,exact=True).click()
            violations=p.evaluate("async()=> (await axe.run()).violations.map(x=>[x.id,x.nodes[0].target])")
            assert not violations,(name,violations)
        p.keyboard.press("Escape")
        print("dark axe")
    print("10k validation and storage ms",p.evaluate("""async()=>{
      const {validate,blank,legacyTerms}=await import('./records.mjs')
      const {openLedger,saveLedger}=await import('./storage.mjs')
      const x=blank({...legacyTerms,buyer:'Sample',seller:'Sample',start:'2025-01-01'})
      for(let i=1;i<=10000;i++)x.events.push({id:String(i),amount:i,kind:'Payment',date:'2025-01-01',note:'test'})
      const db=await openLedger('stress')
      const start=performance.now()
      validate(x)
      await saveLedger(db,x,0)
      return performance.now()-start
    }"""))
    session=c.new_cdp_session(p)
    session.send("Storage.overrideQuotaForOrigin",{"origin":origin,"quotaSize":2000000})
    print(p.evaluate("navigator.storage.estimate()"))
    print(p.evaluate("""async()=>{
        const {openLedger,saveLedger,readLedger}=await import('./storage.mjs')
        const db=await openLedger('stress')
        const bytes=new Uint8Array(60000)
        const data=Array.from({length:64},()=>btoa(String.fromCharCode(...crypto.getRandomValues(bytes))))
        let revision=1
        try{
          for(;revision<4;revision++){
            await saveLedger(db,{data},revision)
            await new Promise(resolve=>setTimeout(resolve,500))
          }
        }catch(e){
          if((await readLedger(db)).revision!==revision)throw Error('lost original')
          return 'quota rejected and prior revision '+revision+' preserved: '+e
        }
        return 'SKIP quota override ineffective'
    }"""))
    browser.close()
    profile.cleanup()
    server.shutdown()
