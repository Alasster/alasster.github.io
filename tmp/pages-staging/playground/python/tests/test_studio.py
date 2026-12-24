"""Real browser regressions against preview.py. No live accounts are used."""
import base64
import json
import os
from pathlib import Path
import time
import unittest
from playwright.sync_api import sync_playwright

URL = os.environ.get('PYTHON_STUDIO_TEST_URL', 'http://127.0.0.1:8768/playground/python/')


class BrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        self.page = self.context.new_page()
        self.errors = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.route('**/api/me', lambda route: route.fulfill(status=401, json={}))
        self.page.goto(URL, wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.page.locator('#codeEditor').wait_for()

    def tearDown(self):
        self.context.close()

    def code(self, source):
        self.page.locator('#codeEditor').fill(source)

    def start(self, source):
        self.code(source)
        self.page.locator('#runStopBtn').click()

    def done(self, timeout=45000):
        self.page.wait_for_selector('#runStopBtn[data-running="false"]', timeout=timeout)
        return self.page.locator('#output').text_content()

    def run_code(self, source):
        self.start(source)
        return self.done()

    def cache(self):
        return self.page.evaluate('JSON.parse(localStorage.getItem("python-studio-v2:guest"))')

    def asset(self, name, content):
        self.page.locator('#assetUpload').set_input_files({'name': name, 'mimeType': 'application/octet-stream', 'buffer': content})

    def test_01_cpython_language_and_error_regressions(self):
        cases = [
            ('arithmetic', 'print(2**10, 7//2, 7%2)', '1024 3 1\n', None),
            ('unicode', 'print("Привет 👋")', 'Привет 👋\n', None),
            ('collections', 'print(sorted({3,1,2}), {"a":5}["a"])', '[1, 2, 3] 5\n', None),
            ('loops', 'print(sum(i*i for i in range(5)))', '30\n', None),
            ('recursion', 'def f(n):\n    return 1 if n<2 else n*f(n-1)\nprint(f(6))', '720\n', None),
            ('classes', 'class A:\n    x=7\nprint(A().x)', '7\n', None),
            ('stdlib', 'import math, random, json, statistics, datetime\nprint(math.sqrt(81), random.randint(1,1), json.loads("[2]")[0], statistics.mean([1,2,3]), datetime.date(2026,1,2).year)', '9.0 1 2 2 2026\n', None),
            ('single_quotes', "x=3.14159\nprint(f'{x:.2f}')", '3.14\n', None),
            ('repr_format', 'x="abc"\nprint(f"{x!r:>8}")', "   'abc'\n", None),
            ('dynamic_format', 'x=3.14159\np=2\nprint(f"{x:.{p}f}")', '3.14\n', None),
            ('match', 'x=1\nmatch x:\n    case 1:\n        print("one")', 'one\n', None),
            ('walrus', 'if (n := 3):\n    print(n)', '3\n', None),
            ('large_integer', 'print(10**30+1)', '1000000000000000000000000000001\n', None),
            ('print_separators', 'print("a","b",sep="-",end="!")\nprint("c")', 'a-b!c\n', None),
            ('exit_success', 'import sys\nprint("before")\nsys.exit(0)\nprint("after")', 'before\n', None),
            ('exit_builtin', 'exit()', '', None),
            ('division', 'print(1/0)', None, 'ZeroDivisionError'),
            ('modulo', 'print(1%0)', None, 'ZeroDivisionError'),
            ('syntax', 'if True\n    print(1)', None, 'SyntaxError'),
            ('indent', 'if True:\nprint(1)', None, 'IndentationError'),
            ('name', 'print(missing)', None, 'NameError'),
            ('case_hint', 'Print(1)', None, 'NameError'),
            ('type', 'print(1+"a")', None, 'TypeError'),
            ('value', 'int("a")', None, 'ValueError'),
            ('key', 'print({}["missing"])', None, 'KeyError'),
            ('index', 'print([][0])', None, 'IndexError'),
            ('unpack', 'a,b=[1]', None, 'ValueError'),
            ('attribute', 'print(1 .append(2))', None, 'AttributeError'),
            ('module', 'import definitely_missing_module', None, 'ModuleNotFoundError'),
            ('assert', 'assert False', None, 'AssertionError'),
            ('not_callable', 'print=5\nprint(1)', None, 'TypeError'),
            ('not_iterable', 'for x in 5:\n    pass', None, 'TypeError'),
            ('repeat_after_error', 'print(42)', '42\n', None),
        ]
        for name, source, expected, error in cases:
            with self.subTest(name=name):
                output = self.run_code(source)
                if error:
                    self.assertIn(error, self.page.locator('.output-error pre').text_content())
                    self.assertGreater(len(self.page.locator('.output-error>div').inner_text()), 20)
                else:
                    self.assertEqual(self.page.locator('.output-error').count(), 0, output)
                    self.assertEqual(output, expected)
        self.assertEqual(self.errors, [])

    def test_02_files_semantics_and_error_persistence(self):
        self.asset('notes.txt', b'abcd')
        cases = [
            ('append', 'with open("notes.txt","a") as f:\n    f.write("e")\nprint(open("notes.txt").read())', 'abcde\n', None),
            ('rplus', 'with open("notes.txt","r+") as f:\n    f.write("Z")\nprint(open("notes.txt").read())', 'Zbcde\n', None),
            ('seek', 'f=open("notes.txt")\nf.seek(1)\nprint(f.read())', 'bcde\n', None),
            ('read_closed', 'f=open("notes.txt")\nf.close()\nf.readline()', None, 'ValueError'),
            ('write_number', 'f=open("number.txt","w")\nf.write(123)', None, 'TypeError'),
            ('read_writeonly', 'f=open("wo.txt","w")\nf.read()', None, 'UnsupportedOperation'),
            ('exclusive', 'open("notes.txt","x")', None, 'FileExistsError'),
            ('alias', 'op=open\nprint(op("notes.txt").read())', 'Zbcde\n', None),
            ('after_write_error', 'f=open("persist.txt","w")\nf.write("keep")\nf.close()\n1/0', None, 'ZeroDivisionError'),
            ('persisted', 'print(open("persist.txt").read())', 'keep\n', None),
            ('binary', 'with open("binary.bin","wb") as f:\n    f.write(bytes([0,255,1]))\nprint(list(open("binary.bin","rb").read()))', '[0, 255, 1]\n', None),
            ('missing', 'open("missing.txt")', None, 'FileNotFoundError'),
        ]
        for name, source, expected, error in cases:
            with self.subTest(name=name):
                output = self.run_code(source)
                if error: self.assertIn(error, self.page.locator('.output-error pre').text_content())
                else: self.assertEqual(output, expected)
        self.run_code('open("notes.txt")\n1/0')
        self.assertIn('2', self.page.locator('.output-error strong').inner_text())
        self.assertEqual(self.page.locator('.gutter-error').inner_text().strip(), '2')
        self.page.reload(wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.assertEqual(self.run_code('print(open("persist.txt").read())'), 'keep\n')
        self.open_control('vfsBar')
        self.assertTrue(self.page.locator('#vfsBar').is_visible())

    def test_03_keyboard_undo_and_empty_save(self):
        field = self.page.locator('#codeEditor')
        field.fill('a=1\nb=2');field.press('Control+a');field.press('Tab')
        self.assertEqual(field.input_value(), '    a=1\n    b=2')
        field.press('Shift+Tab');self.assertEqual(field.input_value(), 'a=1\nb=2')
        field.press('Control+z');self.assertEqual(field.input_value(), '    a=1\n    b=2')
        field.press('Control+Shift+z');self.assertEqual(field.input_value(), 'a=1\nb=2')
        field.fill('if True:');field.press('End');field.press('Enter')
        self.assertEqual(field.input_value(), 'if True:\n    ')
        field.press('Control+z');self.assertEqual(field.input_value(), 'if True:')
        self.open_control('clearCode')
        self.page.locator('#clearCode').click();self.page.reload(wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.assertEqual(field.input_value(), '')
        self.open_control('fontSize')
        self.page.locator('#fontSize').select_option('20');self.page.reload(wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.assertEqual(self.page.locator('#fontSize').input_value(), '20')
        self.code('print(123)');field.press('Control+Enter');self.assertEqual(self.done(), '123\n')

    def test_04_interactive_input_stop_and_clear(self):
        self.start('a=input("A:")\nb=input("B:")\nprint(a,b)')
        self.page.locator('#liveInput').wait_for(timeout=45000)
        self.page.locator('#liveInput').fill('one');self.page.locator('#liveInput').press('Enter')
        self.page.locator('#liveInput').fill('two');self.page.locator('#liveInput').press('Enter')
        self.assertIn('one two', self.done())
        self.start('input("wait:")\nopen("after_stop.txt","w").write("bad")')
        self.page.locator('#liveInput').wait_for(timeout=45000);self.page.locator('#clearOutput').click()
        self.assertTrue(self.page.locator('#liveInput').is_visible())
        self.page.locator('#runStopBtn').click();self.done()
        self.assertNotIn('after_stop.txt', self.cache()['projects'][0]['files'])
        self.open_control('timeLimit')
        self.page.locator('#timeLimit').select_option('10')
        self.start('print(input("wait:"))');self.page.locator('#liveInput').wait_for(timeout=45000)
        self.page.wait_for_timeout(10500)
        self.page.locator('#liveInput').fill('late');self.page.locator('#liveInput').press('Enter')
        self.assertIn('late\n', self.done())
        self.assertEqual(self.page.locator('.output-error').count(), 0)

    def test_05_batch_input_and_eof(self):
        self.open_control('stdinData')
        self.page.locator('#stdinData').fill('2\n3\n')
        self.page.locator('#batchMode').check()
        self.assertEqual(self.run_code('print(int(input())+int(input()))'), '5\n')
        self.assertEqual(self.run_code('import sys\nprint(repr(sys.stdin.read()))'), "'2\\n3\\n'\n")
        self.run_code('input()\ninput()\ninput()')
        self.assertIn('EOFError', self.page.locator('.output-error pre').text_content())

    def test_06_tabs_are_independent_and_can_run_together(self):
        self.asset('one.txt', b'first')
        self.start('print(input("first:"))');self.page.locator('#liveInput').wait_for(timeout=45000)
        self.page.locator('#liveInput').fill('unfinished')
        self.add_tab()
        self.assertEqual(self.page.locator('#vfsBar button').count(), 0)
        self.assertEqual(self.run_code('print("second")'), 'second\n')
        self.page.locator('.tab-main').nth(0).click()
        self.assertEqual(self.page.locator('#liveInput').input_value(), 'unfinished')
        self.page.locator('#liveInput').press('Enter');self.assertIn('unfinished', self.done())
        self.assertEqual(self.page.locator('#vfsBar button').text_content(), 'one.txt')
        self.page.locator('.tab-main').nth(1).click()
        self.assertEqual(self.page.locator('#output').text_content(), 'second\n')
        self.page.reload(wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.assertEqual(self.page.locator('.tab-main').count(), 2)
        self.assertEqual(self.page.locator('#codeEditor').input_value(), 'print("second")')

    def test_07_filenames_are_text_and_preview_quotes_work(self):
        self.asset("teacher's.txt", b'hello')
        self.open_control('vfsBar')
        self.page.locator('#vfsBar button').click()
        self.assertEqual(self.page.locator('#fileContent').input_value(), 'hello')
        self.page.locator('#fileContent').fill('edited');self.page.locator('#saveFile').click()
        self.assertEqual(self.run_code('print(open("teacher\'s.txt").read())'), 'edited\n')
        self.run_code('with open("<img src=x onerror=window.__injected=1>","w") as f:\n    f.write("test")')
        self.assertFalse(self.page.evaluate('window.__injected===1'))
        self.assertEqual(self.page.locator('#vfsBar img').count(), 0)
        self.assertEqual(self.errors, [])

    def test_08_import_export_and_modules(self):
        self.asset('utils.py', b'def twice(n):\n    return n*2\n')
        self.assertEqual(self.run_code('import utils\nprint(utils.twice(4))'), '8\n')
        self.open_control('exportCode')
        with self.page.expect_download() as download:
            self.page.locator('#exportCode').click()
        self.assertTrue(download.value.suggested_filename.endswith('.py'))
        self.open_control('exportProject')
        with self.page.expect_download() as download:
            self.page.locator('#exportProject').click()
        project = Path(download.value.path()).read_bytes()
        self.page.locator('#projectUpload').set_input_files({'name': 'project.json', 'mimeType': 'application/json', 'buffer': project})
        self.assertEqual(self.page.locator('.tab-main').count(), 2)
        self.assertEqual(self.run_code('import utils\nprint(utils.twice(5))'), '10\n')
        self.page.locator('#codeUpload').set_input_files({'name':'loaded.py','mimeType':'text/x-python','buffer':b'print(99)'})
        self.assertEqual(self.page.locator('#codeEditor').input_value(), 'print(99)')
        self.assertEqual(self.page.locator('.tab-main').count(), 3)

    def test_09_limits_stop_and_rerun(self):
        self.start('while True:\n    pass')
        self.page.wait_for_timeout(1400)
        self.page.locator('#runStopBtn').click();self.done()
        self.assertEqual(self.run_code('print(42)'), '42\n')
        self.run_code('print("x"*310000)')
        self.assertEqual(self.page.locator('#runStopBtn').get_attribute('data-running'), 'false')
        self.assertEqual(self.run_code('print(43)'), '43\n')
        self.run_code('open("large.bin","wb").write(bytes(2100000))')
        self.assertEqual(self.page.locator('.output-error').count(), 1)

    def test_10_responsive_highlighting_and_accessibility(self):
        self.code('s="""hello\n# still string\nworld"""\nprint(s)')
        self.assertEqual(self.page.locator('#editorHighlight .tk-cm').count(), 0)
        for width in [320, 390, 768, 1024, 1440]:
            with self.subTest(width=width):
                self.page.set_viewport_size({'width':width,'height':900})
                self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth>innerWidth'))
                self.assertTrue(self.page.locator('#runStopBtn').is_visible())
        self.assertIsNotNone(self.page.locator('#codeEditor').get_attribute('aria-label'))
        self.page.locator('#paneDivider').focus();self.page.locator('#paneDivider').press('ArrowUp')
        self.assertEqual(self.page.locator('#paneDivider').get_attribute('aria-valuenow'), '55')

    def test_11_closed_tabs_remain_in_library(self):
        self.code('print("keep")');self.page.locator('.tab-close').click()
        self.open_control('openLibrary')
        self.page.locator('#openLibrary').click()
        self.assertEqual(self.page.locator('.library-item').count(), 2)
        self.page.locator('.library-item').filter(has_text='').first.locator('.item-actions button').first.click()
        self.assertGreaterEqual(self.page.locator('.tab-main').count(), 1)

    def test_12_storage_denied_still_runs(self):
        self.context.close()
        self.context=self.browser.new_context()
        self.page=self.context.new_page()
        self.page.route('**/api/me',lambda route:route.fulfill(status=401,json={}))
        self.page.add_init_script("Storage.prototype.getItem=()=>{throw Error('denied')};Storage.prototype.setItem=()=>{throw Error('denied')};IDBFactory.prototype.open=()=>{throw Error('denied')}")
        self.page.goto(URL,wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.assertEqual(self.run_code('print(42)'), '42\n')
        self.assertTrue(self.page.locator('#notice').is_visible())


class CloudBrowserTests(unittest.TestCase):
    """Use the real frontend and simulated authenticated API responses."""
    def setUp(self):
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch(executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless=True)
        self.context = self.browser.new_context()
        self.current_user = 1
        self.rows = {1: {}, 2: {}}
        self.calls = []
        self.unavailable = False
        self.context.route('**/api/me', self.me)
        self.context.route('**/api/python-studio**', self.api)
        self.page = self.context.new_page()
        self.page.goto(URL, wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.wait_saved()

    def tearDown(self):
        self.context.close()
        self.browser.close()
        self.pw.stop()

    def me(self, route):
        if self.current_user:
            route.fulfill(json={'id': self.current_user, 'display_name': 'Student ' + str(self.current_user)})
        else:
            route.fulfill(status=401, json={})

    def api(self, route):
        from datetime import datetime, timezone
        if self.unavailable:
            route.abort('failed')
            return
        uid = self.current_user
        if not uid:
            route.fulfill(status=401, json={})
            return
        if route.request.method == 'GET':
            route.fulfill(json={'user_id': uid, 'projects': list(self.rows[uid].values())})
            return
        data = route.request.post_data_json
        project_id = route.request.url.rsplit('/', 1)[-1]
        self.calls.append(data)
        if data['user_id'] != uid:
            route.fulfill(status=403, json={})
            return
        previous = self.rows[uid].get(project_id)
        if (previous and previous['version'] != data['version']) or (not previous and data['version'] != 0):
            route.fulfill(status=409, json={'current': previous})
            return
        now = datetime.now(timezone.utc).isoformat()
        row = {**data['project'], 'id': project_id, 'version': (previous['version'] if previous else 0) + 1,
               'created_at': previous['created_at'] if previous else now, 'updated_at': now}
        self.rows[uid][project_id] = row
        route.fulfill(json={'user_id': uid, 'project': row})

    def wait_saved(self):
        self.page.wait_for_function("document.querySelector('#saveStatus').textContent === '\u0421\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u043e \u0432 \u0430\u043a\u043a\u0430\u0443\u043d\u0442\u0435'", timeout=20000)

    def test_autosave_dates_logout_and_account_isolation(self):
        self.page.locator('#codeEditor').fill('print("private one")')
        self.wait_saved()
        self.assertTrue(any(p['code'] == 'print("private one")' for p in self.rows[1].values()))
        row = next(p for p in self.rows[1].values() if p['code'] == 'print("private one")')
        self.assertTrue(row['name'].endswith('.py'))
        self.assertIn('T', row['updated_at'])
        self.page.locator('#assetUpload').set_input_files({'name':'private.txt','mimeType':'text/plain','buffer':b'private content'})
        self.wait_saved()
        self.open_control('vfsBar')
        self.page.locator('#vfsBar button').click()
        self.assertTrue(self.page.locator('#fileDialog').is_visible())
        self.current_user = 2
        self.page.evaluate('dispatchEvent(new Event("focus"))')
        self.page.wait_for_function("document.querySelector('#accountButton').textContent==='Student 2'")
        self.assertNotIn('private one', self.page.locator('#codeEditor').input_value())
        self.assertFalse(self.page.locator('#fileDialog').is_visible())
        self.page.locator('#codeEditor').fill('print("private two")')
        self.wait_saved()
        self.current_user = None
        self.page.evaluate('dispatchEvent(new Event("focus"))')
        self.page.wait_for_function("document.querySelector('#accountButton').textContent==='\u0412\u043e\u0439\u0442\u0438'")
        self.assertNotIn('private two', self.page.locator('#codeEditor').input_value())
        self.current_user = 1
        self.page.evaluate('dispatchEvent(new Event("focus"))')
        self.page.wait_for_function("document.querySelector('#accountButton').textContent==='Student 1'")
        self.assertEqual(self.page.locator('#codeEditor').input_value(), 'print("private one")')

    def test_conflict_keeps_local_copy_and_remote_version(self):
        self.page.locator('#codeEditor').fill('print("original")')
        self.wait_saved()
        row = next(p for p in self.rows[1].values() if p['code'] == 'print("original")')
        row['code'] = 'print("remote")'
        row['version'] += 1
        self.page.locator('#codeEditor').fill('print("local")')
        self.wait_saved()
        self.assertGreaterEqual(self.page.locator('.tab-main').count(), 2)
        self.assertEqual(self.page.locator('#codeEditor').input_value(), 'print("local")')
        self.assertTrue(any(p['code'] == 'print("remote")' for p in self.rows[1].values()))
        self.assertTrue(any(p['code'] == 'print("local")' for p in self.rows[1].values()))

    def test_offline_does_not_claim_cloud_saved_and_recovers(self):
        self.unavailable = True
        self.page.locator('#codeEditor').fill('print("offline")')
        self.page.wait_for_timeout(1300)
        self.assertNotEqual(self.page.locator('#saveStatus').inner_text(), 'Сохранено в аккаунте')
        local = self.page.evaluate('JSON.parse(localStorage.getItem("python-studio-v2:1"))')
        self.assertTrue(any(p['code'] == 'print("offline")' and p['dirty'] for p in local['projects']))
        self.unavailable = False
        self.page.evaluate('dispatchEvent(new Event("online"))')
        self.wait_saved()
        self.assertTrue(any(p['code'] == 'print("offline")' for p in self.rows[1].values()))


class GameBrowserTests(BrowserTests):
    # Only game tests, not inherited console tests.
    pass

for _name in list(BrowserTests.__dict__):
    if _name.startswith('test_'):
        setattr(GameBrowserTests, _name, None)


def test_game_draw_input_assets_and_stop(self):
    self.open_control('gameExample')
    self.page.locator('#gameExample').click()
    self.page.locator('#runStopBtn').click()
    frame = self.page.frame_locator('.game-dialog iframe')
    frame.locator('#canvas').wait_for(timeout=45000)
    self.page.wait_for_function("document.querySelector('#pyStatus').textContent.includes('Pygame-ce')", timeout=45000)
    self.page.wait_for_timeout(500)
    canvas = frame.locator('#canvas')
    pixel = canvas.evaluate('(c)=>Array.from(c.getContext("2d").getImageData(320,200,1,1).data)')
    self.assertEqual(pixel[:3], [151,135,255])
    canvas.click(position={'x':320,'y':200})
    self.page.keyboard.down('ArrowRight')
    self.page.wait_for_timeout(300)
    self.page.keyboard.up('ArrowRight')
    self.assertNotEqual(canvas.evaluate('(c)=>Array.from(c.getContext("2d").getImageData(320,200,1,1).data)')[:3], [151,135,255])
    # Parent keeps responding while an animation is running.
    self.page.locator('.game-bar button').nth(1).click()
    self.add_tab()
    self.assertEqual(self.run_code('print(123)'), '123\n')
    self.page.locator('.tab-main').nth(1).click()
    self.page.locator('.game-bar button').last.click()
    self.assertEqual(self.page.locator('.game-dialog').count(), 0)
    self.page.locator('.tab-main').nth(1).click()
    self.assertEqual(self.page.locator('#runStopBtn').get_attribute('data-running'), 'false')
    self.assertEqual(self.errors, [])


def test_game_sync_loop_guard_and_rerun(self):
    self.start('import pygame\npygame.init()\nscreen=pygame.display.set_mode((100,100))\nfor i in range(4):\n    screen.fill((255,0,0))\n    pygame.display.flip()\nprint("done")')
    self.assertIn('done', self.done())
    self.start('import pygame\ndef stuck():\n    while True:\n        pass\nstuck()')
    self.done()
    self.assertIn('TimeoutError', self.page.locator('.output-error pre').text_content())
    self.assertEqual(self.run_code('print(42)'), '42\n')


GameBrowserTests.test_game_draw_input_assets_and_stop = test_game_draw_input_assets_and_stop
GameBrowserTests.test_game_sync_loop_guard_and_rerun = test_game_sync_loop_guard_and_rerun




def test_game_assets_sound_and_long_async_wait(self):
    import io, wave, struct, zlib
    def chunk(kind, data):
        return struct.pack('!I', len(data))+kind+data+struct.pack('!I', zlib.crc32(kind+data)&0xffffffff)
    png = b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',4,4,8,6,0,0,0))+chunk(b'IDAT',zlib.compress((b'\0'+bytes([0,255,0,255])*4)*4))+chunk(b'IEND',b'')
    sound = io.BytesIO()
    with wave.open(sound, 'wb') as file:
        file.setnchannels(1);file.setsampwidth(2);file.setframerate(22050)
        file.writeframes(bytes(4410))
    self.page.locator('#assetUpload').set_input_files([
        {'name':'pixel.png','mimeType':'image/png','buffer':png},
        {'name':'sound.wav','mimeType':'audio/wav','buffer':sound.getvalue()}])
    source = '''import asyncio, pygame
pygame.init()
screen=pygame.display.set_mode((100,100))
image=pygame.image.load("pixel.png").convert_alpha()
assert image.get_at((0,0)).g == 255
assert pygame.transform.scale(image,(8,8)).get_size() == (8,8)
sprite=pygame.sprite.Sprite()
sprite.image=image
sprite.rect=image.get_rect()
assert pygame.sprite.spritecollideany(sprite,pygame.sprite.Group(sprite)) is sprite
assert pygame.math.Vector2(3,4).length() == 5
sound=pygame.mixer.Sound("sound.wav")
assert sound.get_length()>0
sound.play()
screen.blit(image,(0,0))
pygame.display.flip()
print("graphics images sprites vector mixer ok")
await asyncio.sleep(1)
print("async wait ok")
'''
    output = self.run_code(source)
    self.assertIn('graphics images sprites vector mixer ok', output)
    self.assertIn('async wait ok', output)
    self.assertEqual(self.page.locator('.output-error').count(), 0)


GameBrowserTests.test_game_assets_sound_and_long_async_wait = test_game_assets_sound_and_long_async_wait



def test_error_explanations_are_specific_and_safe(self):
    cases = [
        ({'type':'SyntaxError','message':'expected \':\''}, 'двоеточия'),
        ({'type':'SyntaxError','message':'cannot assign to literal','source':'5 = x'}, 'Слева от ='),
        ({'type':'NameError','message':"name 'Print' is not defined"}, 'print вместо Print'),
        ({'type':'NameError','message':"name 'nаme' is not defined"}, 'смешаны'),
        ({'type':'UnboundLocalError','message':'local variable'}, 'раньше'),
        ({'type':'TabError'}, 'смешаны'),
        ({'type':'ZeroDivisionError'}, 'ноль'),
        ({'type':'KeyError','message':"'a'"}, 'нет записи'),
        ({'type':'ValueError','message':"invalid literal for int() with base 10: 'a'"}, 'точкой'),
        ({'type':'ValueError','message':'not enough values to unpack'}, 'Количество'),
        ({'type':'TypeError','message':"'int' object is not callable"}, 'нельзя запускать'),
        ({'type':'TypeError','message':"write() argument must be str, not int"}, 'str(число)'),
        ({'type':'AttributeError','message':"'int' object has no attribute 'append'"}, 'append'),
        ({'type':'FileNotFoundError'}, 'Добавь'),
        ({'type':'UnsupportedOperation'}, 'режим'),
        ({'type':'UnicodeDecodeError'}, 'кодировка'),
        ({'type':'EOFError'}, 'данные'),
        ({'type':'RecursionError'}, 'вызывает сама себя'),
        ({'type':'TimeoutError'}, 'лимит'),
        ({'type':'MemoryError'}, 'памяти'),
        ({'type':'NotImplementedError'}, 'не поддерживается'),
        ({'type':'StopIteration'}, 'закончились'),
    ]
    for error, expected in cases:
        with self.subTest(error=error):
            text = self.page.evaluate('async (e)=>(await import("./core.js")).errorExplanation(e)', error)
            self.assertIn(expected, text)
    self.run_code('raise ValueError("<img src=x onerror=window.__errorInjected=1>")')
    self.assertFalse(self.page.evaluate('window.__errorInjected===1'))
    self.assertEqual(self.page.locator('#output img').count(), 0)


BrowserTests.test_13_error_explanations_are_specific_and_safe = test_error_explanations_are_specific_and_safe
GameBrowserTests.test_13_error_explanations_are_specific_and_safe = None



def test_indexeddb_large_asset_reload_and_file_metadata_limits(self):
    self.asset('large.bin', bytes([255])*2097152)
    self.open_control('vfsBar')
    self.page.locator('#vfsBar button').wait_for()
    self.page.wait_for_function("document.querySelector('#saveStatus').textContent==='Сохранено в этом браузере'")
    self.page.reload(wait_until='domcontentloaded')
    self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
    self.assertEqual(self.page.locator('#vfsBar button').text_content(), 'large.bin')
    self.assertEqual(self.run_code('print(len(open("large.bin","rb").read()))'), '2097152\n')
    self.run_code('f=open("large.bin","r+b")\nf.truncate(3000000)')
    self.assertIn('OSError', self.page.locator('.output-error pre').text_content())
    self.add_tab()
    self.run_code('for i in range(101):\n    open(str(i)+".txt","w").close()')
    self.assertIn('OSError', self.page.locator('.output-error pre').text_content())
    self.assertEqual(self.page.locator('#vfsBar button').count(), 100)
    self.open_control('newFile')
    self.page.locator('#newFile').click()
    self.assertFalse(self.page.locator('#textDialog').is_visible())
    self.assertEqual(self.page.locator('#vfsBar button').count(), 100)
    self.page.reload(wait_until='domcontentloaded')
    self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
    self.assertEqual(self.page.locator('#vfsBar button').count(), 100)


BrowserTests.test_14_indexeddb_large_asset_reload_and_file_metadata_limits = test_indexeddb_large_asset_reload_and_file_metadata_limits
GameBrowserTests.test_14_indexeddb_large_asset_reload_and_file_metadata_limits = None



def test_history_restore_of_closed_project_creates_visible_copy(self):
    self.page.locator('#codeEditor').fill('print("history")')
    self.wait_saved()
    row = next(p for p in self.rows[1].values() if p['code']=='print("history")')
    original_id = row['id']
    archived = {**row, 'archived':True}
    def history_route(route):
        if route.request.url.endswith('/history'):
            route.fulfill(json={'user_id':1,'history':[{'day':'2026-11-30','saved_at':row['updated_at']}]})
        else:
            route.fulfill(json={'user_id':1,'project':archived,'saved_at':row['updated_at']})
    self.context.route('**/api/python-studio/*/history**', history_route)
    self.page.locator('.tab-close').click()
    self.wait_saved()
    self.open_control('openLibrary')
    self.page.locator('#openLibrary').click()
    self.page.locator(f'.library-item[data-project-id="{original_id}"] .item-actions button').nth(1).click()
    self.page.locator('#historyList button').click()
    self.page.wait_for_function("document.querySelector('#codeEditor').value === 'print(\"history\")'")
    self.assertEqual(self.page.locator('#codeEditor').input_value(),'print("history")')
    self.assertEqual(self.page.locator('.tab-main[aria-selected="true"]').count(),1)
    self.wait_saved()
    self.assertTrue(any(p['id']!=original_id and p['code']=='print("history")' and not p['archived'] for p in self.rows[1].values()))


CloudBrowserTests.test_history_restore_of_closed_project_creates_visible_copy = test_history_restore_of_closed_project_creates_visible_copy



def test_game_audio_activation_and_fullscreen_minimize(self):
    self.page.add_init_script('''window.__audio=[];if(window.AudioContext){const Original=window.AudioContext;window.AudioContext=class extends Original{constructor(...args){super(...args);window.__audio.push(this);}};}''')
    self.page.reload(wait_until='domcontentloaded')
    self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
    self.open_control('gameExample')
    self.page.locator('#gameExample').click();self.page.locator('#runStopBtn').click()
    self.page.wait_for_function("document.querySelector('#pyStatus').textContent.includes('Pygame-ce')",timeout=45000)
    frame=self.page.frames[1]
    frame.wait_for_function('window.__audio.length>0')
    self.page.wait_for_selector('.game-dialog[aria-busy="false"]')
    self.assertEqual(frame.locator('#audio').count(), 0)
    self.assertEqual(self.page.locator('.game-bar button').all_text_contents(), ['', '', ''])
    self.assertEqual(self.page.locator('.game-dialog').evaluate('(node)=>getComputedStyle(node).backgroundColor'), 'rgb(233, 236, 244)')
    self.assertLessEqual(self.page.locator('.game-dialog').bounding_box()['width'], 760)
    Path('playground/python/tests/artifacts').mkdir(exist_ok=True)
    self.page.screenshot(path='playground/python/tests/artifacts/game-minimal-desktop.png')
    frame.locator('#canvas').click()
    frame.wait_for_function('window.__audio.every(x=>x.state==="running")')
    self.page.locator('.game-bar button').first.click()
    self.assertTrue(self.page.evaluate('!!document.fullscreenElement'))
    self.page.locator('.game-bar button').nth(1).click()
    self.page.wait_for_function('!document.fullscreenElement')
    self.assertFalse(self.page.locator('.game-dialog').is_visible())
    self.page.locator('.tab-main').nth(1).click()
    self.assertTrue(self.page.locator('.game-dialog').is_visible())
    self.page.set_viewport_size({'width':390,'height':844})
    box=self.page.locator('.game-dialog').bounding_box()
    self.assertGreaterEqual(box['x'], 0)
    self.assertLessEqual(box['x']+box['width'], 390)
    self.page.screenshot(path='playground/python/tests/artifacts/game-minimal-mobile.png')
    self.page.locator('.game-bar button').last.click()
    self.assertEqual(self.page.locator('.game-dialog').count(),0)


GameBrowserTests.test_game_audio_activation_and_fullscreen_minimize = test_game_audio_activation_and_fullscreen_minimize


def reveal_control(self, name):
    if self.page.locator('#sidebarToggle').get_attribute('aria-expanded') != 'true':
        self.page.locator('#sidebarToggle').click()
    element = self.page.locator('#'+name)
    for detail in reversed(element.locator('xpath=ancestor::details').all()):
        if not detail.evaluate('(node)=>node.open'):
            detail.locator('summary').first.click()

def add_python_tab(self):
    self.page.locator('#addTab').click()
    self.page.locator('#addPythonTab').click()

BrowserTests.open_control = reveal_control
BrowserTests.add_tab = add_python_tab
CloudBrowserTests.open_control = reveal_control

if __name__ == '__main__':
    unittest.main(verbosity=2)
