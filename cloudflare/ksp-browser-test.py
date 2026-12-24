import json,shutil,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
proc=subprocess.Popen(['node',str(Path(__file__).with_name('dashboard-fixture.mjs')),'ksp'],stdout=subprocess.PIPE,text=True)
try:
    origin='http://127.0.0.1:'+proc.stdout.readline().strip()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for width,height in [(1280,900),(375,812)]:
            p=browser.new_page(viewport={'width':width,'height':height})
            p.set_default_timeout(9000)
            p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
            errors=[]
            p.on('pageerror',lambda err:errors.append(str(err)))
            p.goto(origin)
            p.get_by_role('button',name='Проверить копию').click()
            data=json.loads(p.locator('pre').filter(has_text='{').inner_text())
            assert data['same'] and data['identical'] and data['student']==403,data
            p.get_by_title('Открыть КСП из кабинета').click()
            frame=p.frame_locator('iframe')
            frame.locator('h2').last.wait_for()
            assert frame.locator('h2').count()==5
            assert frame.locator('body').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
            with p.expect_download() as event:p.get_by_text('Скачать HTML').click()
            file=event.value
            assert file.suggested_filename=='КСП.html'
            html=file.path().read_text()
            assert html.count('<section>')==5 and 'Тестовая школа' in html
            p.get_by_role('button',name='Закрыть').click()
            p.locator('dialog').wait_for(state='detached')
            def linked(route):
                real=route.fetch()
                info=real.json()
                job=next(iter(info['lessons'].values()))
                job.update(storage='drive',copy_url=job['view_url'],google_docs_url='https://docs.google.com/document/d/demo-file/edit')
                route.fulfill(json=info)
            p.route(origin+'/api/ksp?*',linked)
            p.evaluate('window.KspButtons.refresh(true)')
            p.get_by_role('button',name='Копия КСП',exact=True).click()
            frame.locator('h2').last.wait_for()
            assert frame.locator('h2').count()==5
            p.get_by_role('button',name='Закрыть').click()
            p.locator('dialog').wait_for(state='detached')
            assert not errors and len(p.context.pages)==1,errors
            print('KSP viewer, download, close OK',width,height)
            p.close()
        browser.close()
finally:
    proc.terminate()
    proc.wait()
