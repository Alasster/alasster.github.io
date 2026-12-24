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
        page.get_by_text('Load test',exact=True).click()
        page.get_by_role('button',name='schema',exact=True).click()
        page.locator('pre').filter(has_text='ready').wait_for(timeout=5000)
        page.get_by_role('button',name='90 burst',exact=True).click()
        result=json.loads(page.locator('pre').filter(has_text='"db"').inner_text(timeout=60000))
        print(result,flush=True)
        assert result['ok']==90 and result['log']['heartbeat 200 worker']==90
        assert result['db']==dict(joined=90,submitted=90,correct=90,receipts=90,ips=0)
        browser.close()
finally:
    proc.terminate()
    proc.wait()
