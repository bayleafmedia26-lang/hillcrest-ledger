from playwright.sync_api import sync_playwright
import tempfile
url='http://127.0.0.1:8077/'
with tempfile.TemporaryDirectory() as directory,sync_playwright() as pw:
 c=pw.chromium.launch_persistent_context(directory,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=c.pages[0]
 p.goto(url)
 p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
 s=c.new_cdp_session(p)
 s.send('Page.enable')
 assert not s.send('Page.getAppManifest')['errors']
 result=s.send('Page.getInstallabilityErrors')
 print(result)
 assert not result['installabilityErrors']
 s.send('PWA.install',{'manifestId':url,'installUrlOrBundleUrl':url})
 print('installed')
 c.set_offline(True)
 with c.expect_page(timeout=6000) as info:s.send('PWA.launch',{'manifestId':url})
 info.value.get_by_text('Start your ledger').wait_for(timeout=5000)
 print('launched offline')
 c.close()
