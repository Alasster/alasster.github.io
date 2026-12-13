"""Run real CPython using the existing Online Python assets, not browser mocks."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
import unittest
import sys
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).parent.parent
GEN = Path(__file__).parent / 'generator'


class SharedPythonEngineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        class Handler(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def translate_path(self, path):
                path = unquote(urlsplit(path).path)
                if path.startswith('/site/'):
                    return str(ROOT / path.removeprefix('/site/'))
                if path.startswith('/generator/static/'):
                    return str(GEN / 'static' / path.removeprefix('/generator/static/'))
                return str(ROOT / '__not_a_public_file__')

            def end_headers(self):
                if self.path.startswith('/site/playground/python/'):
                    self.send_header('Access-Control-Allow-Origin', '*')
                if self.path.startswith('/site/playground/python/assessment-frame.html'):
                    self.send_header('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' http: https:; worker-src blob:; connect-src 'self' *;")
                super().end_headers()

            def do_GET(self):
                if self.path == '/':
                    body = b'<!doctype html><script src="/generator/static/js/assessment-python.js"></script>'
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/html; charset=utf-8')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                else:
                    super().do_GET()
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f'http://127.0.0.1:{cls.server.server_port}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_real_python_errors_input_isolation_stop_and_reuse(self):
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='msedge', headless=True)
            page = browser.new_page()
            page.goto(self.base)
            self.assertEqual(page.locator('iframe').count(), 0)
            def run(source, **options):
                return page.evaluate('async ({source,options}) => await AssessmentPython.run(source,options)',
                                     {'source': source, 'options': options})
            result = run('import math\ndef square(x):\n    return x * x\nprint(len([square(i) for i in range(3)]))\nprint(math.sqrt(9))')
            self.assertIsNone(result['error'], result)
            self.assertEqual(result['output'], '3\n3.0\n')
            self.assertEqual(page.locator('iframe').count(), 1)
            self.assertEqual(run('print(int(input()) + int(input()))', stdin='7\n5')['output'], '12\n')
            self.assertEqual(run('print(sorted([3, 1, 2]))')['output'], '[1, 2, 3]\n')
            error = run('a = [1]\nprint(a[8])')['error']
            self.assertEqual(error, 'Строка 2: IndexError: list index out of range')
            self.assertNotIn('\n', error)
            self.assertIn('SyntaxError', run('for i in range(3)\n    print(i)')['error'])
            # A pupil program has neither the assessment DOM nor its storage.
            self.assertEqual(run('import js\nprint(hasattr(js, "document"))')['output'], 'False\n')
            self.assertEqual(run('import js\nprint(js.location.origin)')['output'], 'null\n')
            self.assertIn('NameError', run('print(square(2))')['error'])  # Fresh namespace on warm reuse.
            self.assertIn('TimeoutError', run('while True:\n    pass', timeLimit=100)['error'])
            self.assertEqual(run('print(42)')['output'], '42\n')
            stopped = page.evaluate('''async () => {
                const controller = new AbortController();
                const result = AssessmentPython.run('while True:\\n    pass', {signal: controller.signal});
                setTimeout(()=>controller.abort(), 100);
                return await result;
            }''')
            self.assertEqual(stopped['error'], 'Строка —: Выполнение остановлено')
            self.assertEqual(run('print(43)')['output'], '43\n')
            browser.close()


class StudioAssetAccessTests(unittest.TestCase):
    def test_production_csp_is_a_valid_http_header(self):
        import ast
        from types import SimpleNamespace
        import h11
        tree = ast.parse((GEN.parent/'server.py').read_text(encoding='utf-8'))
        middleware = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'security_headers')
        assignment = next(n for n in middleware.body if isinstance(n, ast.Assign) and any(
            isinstance(t, ast.Subscript) and isinstance(t.slice, ast.Constant) and t.slice.value == 'Content-Security-Policy'
            for t in n.targets))
        extension = next(n for n in middleware.body if isinstance(n, ast.If) and '/site/playground/python/assessment-frame.html' in ast.unparse(n.test))
        response = SimpleNamespace(headers={})
        ns = dict(response=response, request=SimpleNamespace(url=SimpleNamespace(path='/site/playground/python/assessment-frame.html')))
        exec(compile(ast.Module(body=[assignment, extension], type_ignores=[]), 'headers', 'exec'), ns)
        value = response.headers['Content-Security-Policy']
        self.assertIn('worker-src blob:', value)
        h11.Response(status_code=200, headers=[(b'Content-Security-Policy', value.encode('ascii'))])

    def test_student_gateway_exposes_only_execution_assets(self):
        sys.path.insert(0, str(GEN))
        try:
            from public_gateway import is_studio_execution_asset
        finally:
            sys.path.pop(0)
        for asset in ('assessment-frame.html', 'assessment-frame.js', 'runner.js', 'runtime.py', 'vendor/pyodide/pyodide.js'):
            self.assertTrue(is_studio_execution_asset('/site/playground/python/' + asset))
        for asset in ('editor.js', 'preview.py', '../secret', 'vendor/../../secret', 'vendor/.secret'):
            self.assertFalse(is_studio_execution_asset('/site/playground/python/' + asset))
        self.assertFalse(is_studio_execution_asset('/api/teacher/python/check'))


if __name__ == '__main__':
    unittest.main()
