from playwright.sync_api import sync_playwright
import subprocess,shutil,json
from pathlib import Path
proc=subprocess.Popen(['node',str(Path(__file__).with_name('dashboard-fixture.mjs'))],stdout=subprocess.PIPE,text=True)
try:
    origin='http://127.0.0.1:'+proc.stdout.readline().strip()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        page=browser.new_page()
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        page.on('pageerror',lambda e:print(str(e)[:140],flush=True))
        page.goto(origin)
        page.click('button:text("storage")')
        page.locator("pre").filter(has_text="{").wait_for(timeout=5000)
        storage=json.loads(page.locator('pre').inner_text())
        assert storage['equal'] and storage['png']==200 and storage['bytes']==524320 and storage['size']==68,storage
        for role in ['superadmin','teacher','user']:
            page.get_by_role('button',name=role,exact=True).click()
            probe=page.frame_locator('iframe').locator('#probe').filter(has_text=chr(34)+"role"+chr(34)+":"+chr(34)+role+chr(34)).filter(has_text=' END')
            data=json.loads(probe.inner_text(timeout=28000).removesuffix(' END'))
            print(data,flush=True)
            assert not data['errors'] and all(v.endswith(' 200') for v in data['calls'])
        browser.close()
finally:
    proc.terminate()
    proc.wait()
