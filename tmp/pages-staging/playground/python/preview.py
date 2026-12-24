"""Local-only preview. Only public editor assets are exposed to the opaque game."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
from urllib.parse import unquote, urlsplit
import argparse

PUBLIC = {
    'index.html', 'editor.js', 'core.js', 'editor.css', 'studio.css',
    'runner.js', 'runtime.py', 'input-service.js', 'game.html',
    'game-frame.js', 'game-launcher.js', 'game_runtime.py',
}


class PreviewHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def allowed(self):
        path = unquote(urlsplit(self.path).path)
        if any(part in ('.', '..') for part in path.split('/')) or chr(92) in path:
            return False
        prefix = '/playground/python/'
        return (path == prefix or path in {prefix + name for name in PUBLIC}
                or path.startswith(prefix + 'vendor/')
                or path.startswith('/стили/vendor/flaticon/'))

    def do_GET(self):
        if not self.allowed():
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        if not self.allowed():
            self.send_error(404)
            return
        super().do_HEAD()

    def end_headers(self):
        if self.headers.get('Origin') == 'null':
            self.send_header('Access-Control-Allow-Origin', 'null')
            self.send_header('Vary', 'Origin')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8768)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    print(f'http://127.0.0.1:{args.port}/playground/python/', flush=True)
    ThreadingHTTPServer(('127.0.0.1', args.port), partial(PreviewHandler, directory=str(root))).serve_forever()
