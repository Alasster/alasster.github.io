"""Exercise the real job queue with isolated storage and no external requests."""
import ast
import os
import sqlite3
import tempfile
import threading
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock, patch


class QueueTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        (root / 'ksp_template.docx').write_bytes(b'template')
        tree = ast.parse(Path(__file__).with_name('ksp_service.py').read_text(encoding='utf-8-sig'))
        cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'KspService')
        output = lambda source, folder: root / (source['key'] + '.docx')
        self.scan = Mock(side_effect=AssertionError('Unexpected Drive scan'))
        namespace = dict(Path=Path, BASE=root, ROOT=root, os=os, sqlite3=sqlite3,
                         threading=threading, uuid=uuid, contextmanager=contextmanager,
                         ThreadPoolExecutor=ThreadPoolExecutor, drive_available=lambda: True,
                         output_path=output, canonical_output_path=output,
                         get_google_drive_file_url=lambda _: 'https://docs.google.com/document/d/test',
                         lesson_source=lambda key: dict(key=key, source_hash=key),
                         validate_plan=lambda *args: None,
                         build_docx=lambda template, target, *args: target.write_bytes(b'created'))
        exec(compile(ast.Module(body=[cls], type_ignores=[]), 'queue', 'exec'), namespace)
        with patch.dict(os.environ, {'KSP_TEMPLATE_PATH': str(root / 'ksp_template.docx')}):
            self.service = namespace['KspService'](state_dir=root / 'state', generator=lambda _: {})
        self.service.sync_existing_files = self.scan
        self.addCleanup(lambda: self.service.pool.shutdown(wait=True))

    def test_multiple_lessons_wait_in_order_and_duplicate_does_not_enqueue(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)
        calls = []

        def generate(source):
            calls.append(source['key'])
            if source['key'] == 'first':
                entered.set()
                if not release.wait(5):
                    raise AssertionError('Test did not release first job')
            return {}

        svc = self.service
        svc.generator = generate
        svc.start('first')
        self.assertTrue(entered.wait(2))
        second = svc.start('second')
        third = svc.start('third')
        duplicate = svc.start('second')
        self.assertEqual(second['id'], duplicate['id'])
        self.assertEqual(second['status'], 'queued')
        self.assertEqual(third['status'], 'queued')
        statuses = svc.statuses()
        self.assertEqual(statuses['first']['status'], 'generating')
        self.assertEqual(statuses['second']['status'], 'queued')
        self.assertEqual(calls, ['first'])
        self.scan.assert_not_called()
        release.set()
        svc.pool.shutdown(wait=True)
        self.assertEqual(calls, ['first', 'second', 'third'])
        with svc.db() as db:
            self.assertEqual([row[0] for row in db.execute('SELECT status FROM jobs')], ['ready'] * 3)

    def test_cloud_acceptance_does_not_wait_for_drive(self):
        svc = self.service
        svc.pool.shutdown(wait=True)
        svc.pool = Mock()
        svc.local, svc.cloud = False, True
        svc.drive = Mock()
        svc.sync_cloud = self.scan
        result = svc.start('cloud')
        self.assertEqual(result['status'], 'queued')
        self.scan.assert_not_called()
        svc.drive.assert_not_called()
        self.assertEqual(svc.drive.mock_calls, [])
        svc.update('cloud', 'ready', 'Ready', 'gdrive:document')
        self.assertEqual(svc.start('cloud')['status'], 'ready')
        self.assertEqual(svc.drive.mock_calls, [])


if __name__ == '__main__':
    unittest.main()
