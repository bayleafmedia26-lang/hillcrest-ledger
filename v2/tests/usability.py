from playwright.sync_api import sync_playwright
import subprocess,os
from pathlib import Path

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    p=browser.new_page(viewport={"width":375,"height":812},is_mobile=True,has_touch=True)
    p.set_default_timeout(5000)
    p.goto("http://127.0.0.1:8077/?demo")
    p.get_by_text("Overview").wait_for()
    if os.environ.get("AXE"):p.evaluate(Path(os.environ["AXE"]).read_text())
    def check():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if os.environ.get("AXE"):
            results=p.evaluate("async()=> (await axe.run()).violations.map(x=>[x.id,x.nodes[0].target])")
            assert not results,results
    def btn(label):return p.get_by_role("button",name=label,exact=True).first
    def pdf(name,text):
        path="/tmp/"+name+".pdf"
        p.pdf(path=path,format="A4")
        out=subprocess.check_output(["pdftotext",path,"-"]).decode()
        assert text in out and "Recent activity" not in out,out[:500]
    p.screenshot(path="/tmp/mobile-v2.png")
    check()
    btn("Payoff estimate").focus()
    p.keyboard.press("Enter")
    dialog=p.get_by_role("dialog",name="Payoff estimate")
    dialog.wait_for()
    assert p.evaluate("document.activeElement.id==='dialogHeading'")
    check()
    p.locator("[name=date]").fill("2020-01-01")
    p.keyboard.press("Enter")
    p.get_by_text("Estimated total on 2020-01-01").wait_for()
    pdf("estimate","$31,000.00")
    p.keyboard.press("Escape")
    assert btn("Payoff estimate").evaluate("b=>document.activeElement===b")
    btn("View").tap()
    check()
    pdf("receipt","Payment allocation")
    p.keyboard.press("Escape")
    p.locator(".bars button").first.tap()
    p.get_by_text("Statement ·",exact=False).wait_for()
    assert p.evaluate("document.activeElement.tagName==='H1'")
    check()
    for width in [320,390,768,1280]:
        p.set_viewport_size(dict(width=width,height=800))
        for target in ["Home","Payments","Schedule","Reports","Manage"]:
            btn(target).tap()
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,target)
            assert btn(target).get_attribute("aria-current")=="page"
    print("payoff, keyboard, dialog focus and name, touch month navigation, receipt and estimate PDF, 4 layout widths passed")
    browser.close()
