"""Local synthetic Chromium test. No network or real accounts."""
from pathlib import Path
import json,base64,subprocess,sys,shutil
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
src=Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/'Личный кабинет'
def read(name):
    path=src/name
    return (path if path.exists() else src/path.name).read_text()
js=read('static/test-generator.js')
handler=js[js.index('async function handleTaskImageFileUpload'):js.index('function renderImagePreview(')]
grid=next(x.strip() for x in read('dashboard.html').splitlines() if 'id="lesson-catalog-grid"' in x)
panel=grid+'''<input id="image" type="file" onchange="handleTaskImageFileUpload(this)"><img id="check">
<script>let activeTask={};function renderImagePreview(){document.querySelector('#check').src=activeTask.image_url}
async function saveCurrentTask(){}
'''+handler+'''
for(const prefix of ['','доп|']){
 const b=document.createElement('button');b.className='lesson-ksp-button'
 b.dataset.lessonPath=prefix+'10 ОГН/I/1 урок.html'
 document.querySelector('#lesson-catalog-grid').append(b)
}</script><script src="/static/ksp.js"></script>'''
pages={'/login':read('auth.html'),'/static/auth.js':read('static/auth.js'),'/static/ksp.js':read('static/ksp.js'),'/':panel}
state={}
errors=[]
def intercept(route):
    req=route.request
    if not req.url.startswith('https://localhost/'):return route.abort()
    path=req.url.split('?')[0][17:]
    if path in pages:return route.fulfill(body=pages[path],content_type=('application/javascript' if path.endswith('.js') else 'text/html')+'; charset=utf-8')
    if not path.startswith(('/api/','/static/uploads/')):return route.abort()
    proc.stdin.write(json.dumps(dict(url=req.url,method=req.method,headers=req.all_headers(),data=base64.b64encode(req.post_data_buffer or b'').decode()))+'\n')
    proc.stdin.flush()
    data=json.loads(proc.stdout.readline())
    state.update(data)
    print(path,data['status'],flush=True)
    route.fulfill(status=data['status'],headers=data['headers'],body=base64.b64decode(data['body']))
def run():
    p.set_default_timeout(6000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',intercept)
    p.goto('https://localhost/login')
    p.click('[data-auth-switch=reset]')
    p.fill('#reset-email','demo@example.invalid')
    p.click('#reset-request-submit')
    p.wait_for_selector('.code-box')
    for i,d in enumerate(state['code']):p.locator('.code-box').nth(i).fill(d)
    p.wait_for_selector("#reset-new-password")
    for suffix in ('','-confirm'):p.fill('#reset-new-password'+suffix,'Fixture-2026-ui')
    p.click('#reset-password-submit')
    p.fill('#login-password','Fixture-2026-ui')
    p.click('#login-submit')
    p.wait_for_url('https://localhost/')
    teacher=p.evaluate("async()=>await (await fetch('/api/teacher/me')).json()")
    assert teacher['id']=='cabinet_1' and 'password_hash' not in teacher
    for i in range(2):
        b=p.locator('.lesson-ksp-button').nth(i)
        b.click()
        p.wait_for_selector('.ksp-ready:nth-child(%d)'%(i+1))
        assert state['docs']==i+1
    png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
    p.set_input_files('#image',dict(name='test.png',mimeType='image/png',buffer=png))
    p.wait_for_function("document.querySelector('#check').naturalWidth===1")
    assert p.get_attribute('#check','src').startswith('/static/uploads/')
    assert base64.b64decode(state['body'])==png
    assert not errors,errors
    print('Browser checks passed')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    p=browser.new_page(service_workers='block')
    proc=subprocess.Popen(['node',str(root/'ui-fixture.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    try:run()
    finally:
        print(errors[:2])
        proc.terminate()
        proc.wait()
        browser.close()
