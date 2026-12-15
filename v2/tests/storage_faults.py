"""Use disposable Chromium storage only. No writes to a user's existing profile."""
from playwright.sync_api import sync_playwright

url="http://127.0.0.1:8077/"
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    context=browser.new_context()
    page=context.new_page()
    page.goto(url)
    print(page.evaluate("""async()=>{
        const bucket=await navigator.storageBuckets.open("test-limit",{quota:1048576})
        const req=bucket.indexedDB.open("quota",2)
        req.onupgradeneeded=()=>{
          req.result.createObjectStore("ledger")
          req.result.createObjectStore("snapshots",{autoIncrement:true})
        }
        const db=await new Promise((resolve,reject)=>{
          req.onsuccess=()=>resolve(req.result)
          req.onerror=()=>reject(req.error)
        })
        const {saveLedger,readLedger,snapshots}=await import("./storage.mjs")
        await saveLedger(db,{marker:1},0)
        const data=Array.from({length:48},()=>crypto.getRandomValues(new Uint8Array(65000)))
        for(let i=1;i<=3;i++){
          try{await saveLedger(db,{data,marker:i+1},i)}
          catch(e){
            if((await readLedger(db)).marker!==i||(await snapshots(db)).length!==i-1)throw Error("non-atomic failure")
            if(e.name!=="QuotaExceededError"&&!String(e).includes("quota"))throw e
            return "bucket quota enforced; current and snapshots intact at revision "+i
          }
        }
        return "SKIP bucket quota unenforced"
    }"""))
    page.evaluate("""async()=>{
        const {openLedger,saveLedger}=await import("./storage.mjs")
        const db=await openLedger("interrupt")
        await saveLedger(db,{marker:"original"},0)
        const t=db.transaction(["ledger","snapshots"],"readwrite")
        const s=t.objectStore("ledger")
        t.objectStore("snapshots").add({marker:"original"})
        s.put({marker:"interrupted",revision:2},"current")
        function keepActive(){s.get("current").onsuccess=keepActive}
        keepActive()
    }""")
    page.close()
    check=context.new_page()
    check.goto(url)
    assert check.evaluate("""async()=>{
        const {openLedger,readLedger,snapshots}=await import("./storage.mjs")
        const db=await openLedger("interrupt")
        return (await readLedger(db)).marker==="original" && !(await snapshots(db)).length
    }""")
    print("tab closure midtransaction preserved current revision and history")
    browser.close()
