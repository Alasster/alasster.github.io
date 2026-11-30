"""Isolated API tests: never reads production accounts or databases."""
import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from python_studio import init_studio_schema, install_studio_routes, validate_project


class StudioTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / 'studio.sqlite'
        def open_db():
            db = sqlite3.connect(self.path, timeout=10)
            db.row_factory = sqlite3.Row
            return db
        self.open_db = open_db
        with closing(open_db()) as db:
            db.execute('CREATE TABLE users(id INTEGER PRIMARY KEY)')
            db.executemany('INSERT INTO users VALUES (?)', [(1,), (2,)])
            init_studio_schema(db)
            db.commit()
        app = FastAPI()
        install_studio_routes(app, open_db, lambda req: {'id': int(req.headers['x-test-user'])} if req.headers.get('x-test-user') else None)
        self.client = TestClient(app)
        self.project_id = str(uuid4())

    def tearDown(self):
        self.client.close()
        self.tmp.cleanup()

    def save(self, user=1, version=0, project=None, project_id=None, claimed=None):
        return self.client.put('/api/python-studio/' + (project_id or self.project_id),
            headers={'x-test-user': str(user)}, json={'user_id': claimed or user, 'version': version,
                'project': project if project is not None else {'name': 'Программа.py', 'code': 'print(42)', 'files': {}}})

    def projects(self, user=1):
        return self.client.get('/api/python-studio', headers={'x-test-user': str(user)}).json()['projects']

    def test_authentication_and_isolation(self):
        for path in ['/api/python-studio', f'/api/python-studio/{self.project_id}/history', f'/api/python-studio/{self.project_id}/history/2026-11-30']:
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.put('/api/python-studio/' + self.project_id, json={'user_id': 1, 'version': 0, 'project': {}}).status_code, 401)
        self.assertEqual(self.save().status_code, 200)
        self.assertEqual(self.projects(2), [])
        self.assertEqual(self.save(user=2, claimed=1).status_code, 403)
        self.assertEqual(self.client.get(f'/api/python-studio/{self.project_id}/history', headers={'x-test-user': '2'}).json()['history'], [])

    def test_timestamp_and_daily_history(self):
        first = self.save().json()['project']
        changed = self.save(version=1, project={'name': 'Программа.py', 'code': 'print(43)'}).json()['project']
        self.assertEqual(changed['version'], 2)
        self.assertEqual(changed['created_at'], first['created_at'])
        self.assertGreaterEqual(changed['updated_at'], first['updated_at'])
        response = self.client.get(f'/api/python-studio/{self.project_id}/history', headers={'x-test-user': '1'})
        rows = response.json()['history']
        self.assertEqual(len(rows), 1)
        history = self.client.get(f'/api/python-studio/{self.project_id}/history/{rows[0]["day"]}', headers={'x-test-user': '1'}).json()
        self.assertEqual(history['project']['code'], 'print(43)')
        self.assertEqual(self.client.get(f'/api/python-studio/{self.project_id}/history/{rows[0]["day"]}', headers={'x-test-user': '2'}).status_code, 404)

    def test_conflict_and_missing_version(self):
        self.assertEqual(self.save().status_code, 200)
        self.assertEqual(self.save().status_code, 409)
        self.assertEqual(self.save(version=8).status_code, 409)
        self.assertEqual(self.save(version=8, project_id=str(uuid4())).status_code, 409)
        self.assertEqual(self.projects()[0]['code'], 'print(42)')

    def test_empty_code_files_and_settings_round_trip(self):
        data = {'name': 'Empty.py', 'code': '', 'files': {"teacher's.txt": base64.b64encode('Привет'.encode()).decode(), 'img/a.bin': 'AP8='},
            'stdin': 'one\ntwo\n', 'batchMode': True, 'fontSize': 20, 'split': 45, 'timeLimit': 60, 'archived': True}
        saved = self.save(project=data).json()['project']
        for key in data:
            self.assertEqual(saved[key], data[key])
        self.assertEqual(self.projects()[0]['files'], data['files'])

    def test_noop_does_not_change_version(self):
        first = self.save().json()['project']
        second = self.save(version=1).json()['project']
        self.assertEqual(second['version'], 1)
        self.assertEqual(second['updated_at'], first['updated_at'])

    def test_invalid_paths_and_content(self):
        for path in ['../secret', '/etc/passwd', 'a/../b', 'a\\b', 'a//b', 'a\0b', '']:
            self.assertEqual(self.save(project={'name': 'a.py', 'code': '', 'files': {path: ''}}).status_code, 413)
        self.assertEqual(self.save(project={'name': 'a.py', 'code': '', 'files': {'x': 'invalid base64!'}}).status_code, 413)
        self.assertEqual(self.save(project={'name': '../a.py', 'code': ''}).status_code, 413)
        self.assertEqual(self.save(project={'name': 'a.py', 'code': 'я'*150000}).status_code, 413)

    def test_project_limit_and_invalid_keys(self):
        self.assertEqual(self.save(project={'name': 'a.py', 'code': '', 'files': {'large': base64.b64encode(b'x'*2100000).decode()}}).status_code, 413)
        self.assertEqual(self.save(project_id='bad').status_code, 400)

    def test_schema_migration_idempotent(self):
        self.save()
        with closing(self.open_db()) as db:
            init_studio_schema(db)
            init_studio_schema(db)
            db.commit()
        self.assertEqual(self.projects()[0]['code'], 'print(42)')

    def test_two_tabs_independent(self):
        second = str(uuid4())
        self.save()
        self.save(project_id=second, project={'name': 'Other.py', 'code': 'other'})
        self.save(version=1, project={'name': 'First.py', 'code': 'changed'})
        self.assertEqual({p['code'] for p in self.projects()}, {'other', 'changed'})

    def test_parallel_create_does_not_overwrite(self):
        # Both browsers start from version 0: exactly one write must win.
        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(lambda _: self.save().status_code, range(2)))
        self.assertEqual(sorted(statuses), [200, 409])
        self.assertEqual(len(self.projects()), 1)



    def test_full_size_asset_is_accepted_and_total_file_limit_is_enforced(self):
        content = base64.b64encode(b'x' * (2 * 1024 * 1024)).decode()
        self.assertEqual(self.save(project={'name':'Large.py','code':'','files':{'large.bin':content}}).status_code, 200)
        self.assertEqual(self.projects()[0]['files']['large.bin'], content)
        self.assertEqual(self.save(version=1, project={'name':'Large.py','code':'','files':{str(i):content for i in range(5)}}).status_code, 413)


if __name__ == '__main__':
    unittest.main()
