"""Visible minimal UI, inline terminal input, warm execution and editable file tabs."""
import statistics
import unittest
from time import perf_counter

from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:8768/playground/python/'


class MinimalStudioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width':1440,'height':1000}, accept_downloads=True)
        self.page = self.context.new_page()
        self.errors = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.route('**/api/me', lambda route: route.fulfill(status=401, json={}))
        self.page.goto(URL, wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")

    def tearDown(self):
        self.context.close()

    def run_code(self, code):
        self.page.locator('#codeEditor').fill(code)
        self.page.locator('#runStopBtn').click()
        self.page.wait_for_selector('#runStopBtn[data-running="false"]', timeout=45000)
        return self.page.locator('#output').text_content()

    def test_minimal_page_and_drawer(self):
        self.assertEqual(self.page.locator('h1').inner_text(), 'Python мастерская')
        for control in ['saveStatus','importCode','exportCode','fontSize','timeLimit','openLibrary','stdinData','vfsBar']:
            self.assertFalse(self.page.locator('#'+control).is_visible(), control)
        self.assertEqual(self.page.locator('.studio-header button:visible').count(), 1)
        self.assertEqual(self.page.locator('.home-button').get_attribute('href'), 'https://alasster.github.io/')
        self.page.locator('#sidebarToggle').click()
        self.assertTrue(self.page.locator('#importCode').is_visible())
        self.assertTrue(self.page.locator('#saveStatus').is_visible())
        self.page.locator('#sidebarClose').click()
        self.assertFalse(self.page.locator('#importCode').is_visible())
        self.assertEqual(self.errors, [])

    def test_plus_rename_and_notepad_txt(self):
        self.page.locator('#codeEditor').fill('print("kept")')
        self.page.locator('#addTab').click()
        self.page.locator('#addTextTab').click()
        self.assertEqual(self.page.locator('.tab-main').count(), 2)
        self.assertTrue(self.page.locator('#workspace').evaluate('(node)=>node.classList.contains("is-text")'))
        self.assertFalse(self.page.locator('#runStopBtn').is_visible())
        field = self.page.locator('#codeEditor')
        field.fill('Заметки:')
        field.press('End');field.press('Enter');field.press_sequentially('next')
        self.assertEqual(field.input_value(), 'Заметки:\nnext')
        self.page.locator('.tab-main[aria-selected=true]').dblclick()
        name = self.page.locator('.tab-name-input')
        name.fill('Мой текст.txt');name.press('Enter')
        self.assertEqual(self.page.locator('.tab-main[aria-selected=true]').inner_text(), 'Мой текст.txt')
        self.page.locator('#sidebarToggle').click()
        with self.page.expect_download() as download:
            self.page.locator('#exportCode').click()
        self.assertEqual(download.value.suggested_filename, 'Мой текст.txt')
        self.page.locator('#sidebarClose').click()
        self.page.reload(wait_until='domcontentloaded')
        self.page.wait_for_function("document.querySelector('#workspace') && !document.querySelector('#workspace').inert")
        self.assertEqual(field.input_value(), 'Заметки:\nnext')
        self.assertEqual(self.page.locator('.tab-main[aria-selected=true]').inner_text(), 'Мой текст.txt')
        self.page.locator('.tab-main').first.click()
        self.assertEqual(field.input_value(), 'print("kept")')
        self.assertTrue(self.page.locator('#runStopBtn').is_visible())

    def test_input_is_inside_output_and_on_prompt_line(self):
        self.page.locator('#codeEditor').fill('a=input("Имя: ")\nb=input("Возраст: ")\nprint(a,b)')
        self.page.locator('#runStopBtn').click()
        field=self.page.locator('#output #liveInput')
        field.wait_for(timeout=45000)
        self.assertEqual(self.page.locator('#inputArea button').count(), 0)
        positions=self.page.evaluate('''()=>{const text=document.querySelector('#consoleText');const r=document.createRange();r.selectNodeContents(text);return {prompt:r.getBoundingClientRect().top,input:document.querySelector('#liveInput').getBoundingClientRect().top};}''')
        self.assertLess(abs(positions['prompt']-positions['input']), 6)
        field.fill('Аня');field.press('Enter')
        field.fill('15');field.press('Enter')
        self.page.wait_for_selector('#runStopBtn[data-running="false"]')
        self.assertIn('Имя: Аня\nВозраст: 15\nАня 15',self.page.locator('#output').text_content())
        self.assertEqual(self.errors, [])

    def test_did_you_mean_context_and_carets(self):
        self.run_code('inpt(" asdasd ")')
        error=self.page.locator('.output-error')
        self.assertIn('input',error.locator('div').inner_text())
        self.assertIn('Возможно',error.inner_text())
        self.assertNotIn('Did you mean:',error.inner_text())
        self.assertEqual(error.locator('.error-source').inner_text(),'1 │ inpt(" asdasd ")\n  │ ^^^^')
        self.assertIn("Did you mean: 'input'",error.locator('details pre').text_content())
        self.run_code('number=1\nprint(numbr)')
        self.assertIn('number',self.page.locator('.output-error').inner_text())
        self.assertEqual(self.page.locator('.error-source').inner_text(),'2 │ print(numbr)\n  │       ^^^^^')
        self.run_code('items=[1]\nitems.apend(2)')
        self.assertIn('append',self.page.locator('.output-error').inner_text())

    def test_warm_runs_are_fast_and_user_namespace_is_reset(self):
        self.assertEqual(self.run_code('secret=123\nprint(42)'), '42\n')
        timings=[]
        for _ in range(5):
            started=perf_counter()
            self.assertEqual(self.run_code('print(42)'), '42\n')
            timings.append(perf_counter()-started)
        print('Warm runs (seconds):',','.join(f'{t:.3f}' for t in timings),flush=True)
        self.assertLess(statistics.median(timings), .6)
        self.run_code('print(secret)')
        self.assertIn('NameError',self.page.locator('.output-error details pre').text_content())
        self.assertEqual(self.run_code('print(43)'), '43\n')
        self.assertEqual(self.errors, [])

    def test_mobile_has_no_overflow_or_open_drawer(self):
        for width,height in [(320,740),(390,844),(768,900),(390,400)]:
            with self.subTest(width=width,height=height):
                self.page.set_viewport_size({'width':width,'height':height})
                self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth>innerWidth'))
                self.assertTrue(self.page.locator('#codeEditor').is_visible())
                self.assertFalse(self.page.locator('#importCode').is_visible())
        self.page.set_viewport_size({'width':390,'height':844})
        self.page.screenshot(path='playground/python/tests/artifacts/minimal-mobile.png')

    def test_warm_engine_flushes_unclosed_files_and_recovers_closed_stream(self):
        self.run_code('def helper():\n    pass\nf=open("buffered.txt","w")\nf.write("saved")')
        self.assertEqual(self.run_code('print(open("buffered.txt").read())'), 'saved\n')
        self.run_code('import sys\nsys.stdout.close()')
        self.assertEqual(self.run_code('print(44)'), '44\n')


if __name__ == '__main__':
    unittest.main(verbosity=2)
