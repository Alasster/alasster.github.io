"""Credential resolution must never silently fall back to a published secret."""
import ast
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


class CredentialTests(unittest.TestCase):
    def test_key_sources(self):
        source = Path(__file__).with_name('ksp_service.py').read_text(encoding='utf-8-sig')
        tree = ast.parse(source)
        function = next(node for node in tree.body
                        if isinstance(node, ast.FunctionDef) and node.name == 'get_gemini_api_key')
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {}, clear=True):
            root = Path(directory)
            base = root / 'cabinet'
            base.mkdir()
            namespace = {'os': os, 'BASE': base, 'ROOT': root}
            exec(compile(ast.Module(body=[function], type_ignores=[]), 'credentials', 'exec'), namespace)
            resolve = namespace['get_gemini_api_key']
            self.assertEqual(resolve(), '')
            (base / '.env').write_text('GEMINI_API_KEY="local-test-value"\n', encoding='utf-8')
            self.assertEqual(resolve(), 'local-test-value')
            os.environ['GEMINI_API_KEY'] = 'environment-test-value'
            self.assertEqual(resolve(), 'environment-test-value')


if __name__ == '__main__':
    unittest.main()
