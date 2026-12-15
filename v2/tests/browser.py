from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json
url='http://127.0.0.1:8077/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 c=b.new_context(viewport={'width':1280,'height':900})
 p=c.new_page()
 errors=[]
 p.on('pageerror',lambda err: errors.append(str(err)))
 p.set_default_timeout(3500)
 def click(t):p.get_by_role('button',name=t,exact=True).first.click()
 def wait(t):p.get_by_text(t,exact=False).first.wait_for()
 def fill(name,v):p.locator('[name='+name+']').fill(v)
 def saved():wait('Saved and verified')
 p.goto(url+'?demo')
 wait('Overview')
 p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
 session=c.new_cdp_session(p)
 session.send("Page.enable")
 print("manifest",session.send("Page.getAppManifest")["errors"],session.send("Page.getInstallabilityErrors"))
 p.screenshot(path='/tmp/home.png')
 print('demo',p.locator('main').inner_text()[:140])
 axe=os.environ.get('AXE')
 for width in [1280,360]:
  p.set_viewport_size({'width':width,'height':800})
  for view in ['Home','Payments','Reports','Schedule','Manage']:
   click(view)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),view
   if axe:
    if not p.evaluate('!!window.axe'):p.evaluate(Path(axe).read_text())
    issues=p.evaluate('async()=> (await axe.run()).violations.map(x=>[x.id,x.nodes[0].target])')
    assert not issues,(view,width,issues)
 print('layouts')
 p.goto(url)
 wait('Start your ledger')
 click('Seller financing')
 fill('buyer','<img src=x onerror=alert(1)>')
 fill('seller','Example')
 fill('start','2025-01-31')
 p.check("input[type=checkbox]")
 click('Review terms')
 click('Confirm & save')
 saved()
 assert p.locator('main img').count()==0
 p.reload();wait('Overview')
 c.set_offline(True)
 p.reload();wait('Overview')
 click('＋ Record payment')
 fill('amount','100')
 fill('date','2025-01-31')
 click('Preview allocation');click('Confirm & save');saved()
 p.reload();wait('$100.00')
 click('Reports');p.select_option('[name=range]','Year');fill('period','2025-01')
 click('Show report');wait('Statement · 2025');wait('$100.00')
 p.pdf(path='/tmp/statement.pdf')
 c.set_offline(False)
 click('Payments');click('View');click('Correct');fill('amount','150')
 click('Preview allocation');click('Confirm & save');saved();wait('$150.00')
 click('Manage')
 p.set_input_files('[name=file]',str(Path(__file__).resolve().parents[1]/'192.png'))
 wait('Download 192.png')
 with p.expect_download() as dl:click('Download backup')
 data=json.loads(dl.value.path().read_text())
 assert data['ledger']['docs'][0]['data'].startswith('data:image/png')
 click('Payments');click('View');click('Reverse');click('Confirm & save');saved()
 click('Manage')
 p.set_input_files('[name=restore]',{'name':'copy.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
 click('Confirm & save');saved();wait('Download 192.png')
 click('Snapshots');wait('Review revision');click('Close')
 print('offline, annual report, correction, backup, reverse, restore')
 print(p.evaluate("""async()=>{
 const {openLedger,saveLedger,readLedger}=await import('./storage.mjs')
 const db=await openLedger('test'),other=await openLedger('test')
 const writes=await Promise.allSettled([saveLedger(db,{v:1},0),saveLedger(other,{v:2},0)])
 if(writes.filter(w=>w.status==='fulfilled').length!==1)throw Error('race')
 const t=db.transaction('ledger','readwrite')
 t.objectStore('ledger').put({revision:9},'current');t.abort()
 if((await readLedger(db)).revision!==1)throw Error('abort')
 const upgrade=indexedDB.open('old-preview',1)
 upgrade.onupgradeneeded=()=>{upgrade.result.createObjectStore('ledger');upgrade.result.createObjectStore('snapshots',{autoIncrement:true})}
 await new Promise((resolve,reject)=>{upgrade.onsuccess=resolve;upgrade.onerror=reject})
 await saveLedger(upgrade.result,{v:7},0)
 upgrade.result.close()
 const upgraded=await openLedger('old-preview')
 if((await readLedger(upgraded)).v!==7)throw Error('upgrade')
 const wrapper={transaction:(stores,mode)=>{
 if(mode==='readonly')throw Error('forced read-back failure')
 return upgraded.transaction(stores,mode)
 }}
 const [failed]=await Promise.allSettled([saveLedger(wrapper,{v:8},1)])
 if(failed.status!=='rejected'||(await readLedger(upgraded)).v!==8)throw Error('verification')
 return 'race, abort, schema upgrade, read-back failure passed'
 }"""))
 q=b.new_page()
 q.goto(url);q.get_by_text("Start your ledger").wait_for()
 q.evaluate("""()=>{localStorage.setItem("hl_settings",JSON.stringify({buyer:"Sample",seller:"Test",startDate:"2024-02-29"}));localStorage.setItem("hl_payments",JSON.stringify([{date:"2024-02-29",id:1,amount:372.39,lateFee:false}]))}""")
 q.get_by_text("Scan legacy storage").click()
 q.get_by_text("Confirm & save").click()
 q.get_by_text("Saved and verified",exact=False).wait_for()
 assert q.evaluate("JSON.parse(localStorage.hl_payments).length")==1
 print("legacy scan and import")
 # The ledger has changed in another tab after this tab loaded.
 stale=c.new_page()
 stale.goto(url);stale.get_by_text('Overview').wait_for()
 click('＋ Record payment');fill('amount','1');click('Preview allocation');click('Confirm & save');saved()
 for label in ('＋ Record payment','Preview allocation','Confirm & save'):
  stale.get_by_role('button',name=label,exact=True).click()
 stale.get_by_text('Concurrent update',exact=False).wait_for()
 assert not stale.get_by_text('Saved and verified',exact=False).count()
 print('stale tab rejected')
 p.evaluate("""async()=>{
 const {openLedger,readLedger}=await import('./storage.mjs')
 const db=await openLedger(),x=await readLedger(db)
 x.a.buyer='Changed'
 await new Promise((resolve,reject)=>{
 const t=db.transaction('ledger','readwrite')
 t.objectStore('ledger').put(x,'current')
 t.oncomplete=resolve;t.onabort=reject
 })
 }""")
 p.reload();wait('Ledger unavailable')
 assert not p.get_by_text('Start your ledger').count()
 with p.expect_download() as recovered:p.get_by_text('Export recovery revision',exact=False).first.click()
 assert json.loads(recovered.value.path().read_text())['ledger']['a']['buyer']!='Changed'
 print('corruption detected and snapshot exported')
 for mode in ('Rental','Private loan'):
  r=b.new_page()
  r.set_default_timeout(4000)
  r.goto(url)
  r.get_by_role('button',name=mode,exact=True).click()
  for name,value in {'buyer':'Sample','seller':'Example','installment':'100','start':'2024-01-31'}.items():
   r.locator('[name='+name+']').fill(value)
  if mode=='Private loan':
   r.locator('[name=price]').fill('1000')
   r.locator('[name=apr]').fill('0')
  r.check('input[type=checkbox]')
  for label in ('Review terms','Confirm & save','Schedule'):
   r.get_by_role('button',name=label,exact=True).click()
  r.get_by_text('Original schedule').wait_for()
  if mode=='Rental':assert 'Interest' not in r.locator('main').inner_text()
  r.close()
 print('rental and loan onboarding')
 assert not errors,errors
 b.close()
