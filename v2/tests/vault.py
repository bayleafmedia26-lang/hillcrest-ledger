"""Automated disposable vault, attachment retention and backup verification."""
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={"width":390,"height":844})
    p.set_default_timeout(7000)
    errors=[]
    p.on("pageerror",lambda error:errors.append(str(error)))
    def click(label):
        p.get_by_role("button",name=label,exact=True).first.click()
    def field(k,v):
        p.locator("[name="+k+"]").fill(v)
    def wait(s):
        p.get_by_text(s,exact=False).first.wait_for()
    p.goto("http://127.0.0.1:8077/?vault")
    key="private fictional test passphrase"
    field("password",key)
    field("confirm",key)
    click("Create vault")
    click("Seller financing")
    field("buyer","Example Vault Buyer")
    field("seller","Sample")
    field("start","2024-01-01")
    p.check('input[type=checkbox]')
    click("Review terms")
    click("Confirm & save")
    wait("Saved and verified")
    click("Manage")
    p.set_input_files("[name=file]",str(Path(__file__).resolve().parents[1]/"192.png"))
    wait("Download 192.png")
    click("Encrypted backup")
    field("password",key)
    field("confirm",key)
    with p.expect_download() as dl:click("Encrypt and download")
    p.set_input_files("[name=verify]",dl.value.path())
    field("password",key)
    click("Preview backup")
    wait("Matches the current revision")
    click("Close")
    wait("Matching backup verified")
    click("＋ Record payment")
    click("Preview allocation")
    click("Confirm & save")
    wait("No matching backup")
    click("Lock vault")
    wait("Unlock vault")
    assert "Example Vault Buyer" not in p.locator("body").inner_text()
    field("password","incorrect")
    click("Unlock vault")
    wait("Incorrect passphrase")
    field("password",key)
    click("Unlock vault")
    wait("Example Vault Buyer")
    assert p.evaluate("""async()=>{
      const {openLedger}=await import("./storage.mjs")
      const db=await openLedger("hillcrest-v2-vault")
      const tx=db.transaction(["ledger","snapshots","files"])
      const sets=await Promise.all(["ledger","snapshots","files"].map(k=>new Promise(resolve=>{
        const req=tx.objectStore(k).getAll()
        req.onsuccess=()=>resolve(req.result)
      })))
      db.close()
      return sets[2].length===1 && !!sets[2][0].box && sets[1].every(r=>r.body.box) && !JSON.stringify(sets).includes("Example Vault Buyer")
    }""")
    click("Manage")
    click("Snapshots")
    click("Review revision 2")
    click("Confirm & save")
    wait("Saved and verified")
    wait("Download 192.png")
    print("vault, lock, wrong passphrase, encrypted files and snapshots, verify without restore passed")
    print(p.evaluate("""async()=>{
      const {openLedger,saveLedger,snapshots}=await import('./storage.mjs')
      const db=await openLedger("retention")
      for(let n=0;n<15;n++)await saveLedger(db,{docs:[{name:"fictional",data:n<3?"old":"repeat"}],raw:{source:"original"}},n)
      const list=await snapshots(db)
      const count=db.transaction('files').objectStore('files').count()
      const total=await new Promise(resolve=>count.onsuccess=()=>resolve(count.result))
      if(total!==2||list.length!==10||!list.every(s=>s.docs[0].data==='repeat'&&s.raw.source==="original"))throw Error('file rotation')
      return "15 revisions, 10 retained snapshots, 2 distinct objects, obsolete content retired"
    }"""))
    print(p.evaluate("""async()=>{
        const {saveLedger,readLedger,openLedger,readSnapshot,snapshotIndex,inspectLegacy}=await import('./storage.mjs')
        const request=indexedDB.open("v2-old-format",2)
        request.onupgradeneeded=()=>{
          request.result.createObjectStore("ledger")
          request.result.createObjectStore("snapshots",{autoIncrement:true})
        }
        const before=await new Promise(resolve=>request.onsuccess=()=>resolve(request.result))
        const original={docs:[{name:'sample',data:'test data'}],revision:1}
        await saveLedger(before,original,0)
        before.close()
        const db=await openLedger("v2-old-format")
        if((await readLedger(db)).docs[0].data!=="test data")throw Error("inline record lost")
        await saveLedger(db,original,1)
        const index=await snapshotIndex(db)
        const tx=db.transaction("files","readwrite")
        tx.objectStore("files").clear()
        await new Promise(resolve=>tx.oncomplete=resolve)
        let blocked=false
        try{await readLedger(db)}catch{blocked=true}
        if(!blocked||(await readSnapshot(db,index[0])).docs[0].data!=="test data")throw Error("damaged file handling")
        const fixtures={hl_settings:"{}",hl_payments:"[]",hl_doc_index:"[]",hl_doc_123:"fictional"}
        window.storage={get:async(k,shared)=>{if(shared)throw Error("wrong scope");return {value:fixtures[k]}},list:async()=>({keys:Object.keys(fixtures)})}
        const result=await inspectLegacy()
        if(result.orphans[0]!=="hl_doc_123"||result.errors.length)throw Error("orphan scan")
        return 'v2 migration, missing content detection, retained inline recovery, read-only mock bridge and orphan discovery passed'
    }"""))
    assert not errors,errors
    browser.close()
