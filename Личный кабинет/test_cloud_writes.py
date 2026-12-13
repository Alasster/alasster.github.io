import asyncio
import ast
from contextlib import asynccontextmanager
from datetime import datetime
import json
import os
from pathlib import Path
import sqlite3
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import patch

import httpx

from cloud_db import AsyncConnection


class CloudWrites(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.env = patch.dict(os.environ, {
            'TURSO_TEST_URL': 'https://test.turso.io', 'TURSO_TEST_TOKEN': 'test-only'
        })
        self.env.start()
        self.owner = None
        self.next_stream = 0
        self.commits = 0
        self.begins = 0
        self.fail_write = False
        self.connections = []

    async def asyncTearDown(self):
        for db in self.connections:
            await db.close()
        self.env.stop()

    async def handle(self, request):
        body = json.loads(request.content)
        stream = body.get('baton')
        if not stream:
            self.next_stream += 1
            stream = str(self.next_stream)
        results = []
        for item in body['requests']:
            if item['type'] == 'close':
                if self.owner == stream:
                    self.owner = None
                stream = None
            else:
                sql = item['stmt']['sql']
                if sql.startswith('BEGIN'):
                    self.begins += 1
                    if self.owner is not None:
                        return httpx.Response(200, json={'baton': stream, 'results': [{
                            'type': 'error', 'error': {'code': 'SQLITE_BUSY'}
                        }]})
                    self.owner = stream
                elif sql == 'COMMIT':
                    self.commits += 1
                    self.owner = None
                elif sql == 'ROLLBACK':
                    self.owner = None
                elif sql.startswith('UPDATE') and self.fail_write:
                    raise httpx.ReadTimeout('uncertain result')
            await asyncio.sleep(0)
            results.append({'type': 'ok', 'response': {'result': {}}})
        return httpx.Response(200, json={'baton': stream, 'results': results})

    def connection(self):
        client = httpx.AsyncClient(transport=httpx.MockTransport(self.handle))
        db = AsyncConnection('TEST', client=client)
        self.connections.append(db)
        return db

    async def test_35_parallel_writers_are_committed(self):
        async def write(index):
            db = self.connection()
            await db.execute('SELECT id FROM students')
            if index % 2:
                await db.execute('BEGIN IMMEDIATE')
            await db.execute('UPDATE students SET admitted = 1')
            await db.commit()
            await db.close()
        await asyncio.wait_for(asyncio.gather(*(write(i) for i in range(35))), 5)
        self.assertEqual(self.commits, 35)
        self.assertIsNone(self.owner)

    async def test_reader_does_not_wait_for_writer(self):
        first = self.connection()
        await first.execute('BEGIN IMMEDIATE')
        await asyncio.wait_for(self.connection().execute('SELECT id FROM students'), .5)
        await first.rollback()
        await asyncio.wait_for(self.connection().execute('BEGIN IMMEDIATE'), .5)

    async def test_failed_write_is_not_retried_and_close_releases_writer(self):
        db = self.connection()
        self.fail_write = True
        with self.assertRaises(sqlite3.OperationalError):
            await db.execute('UPDATE students SET admitted = 1')
        self.assertEqual(self.begins, 1)
        await db.close()
        self.fail_write = False
        await asyncio.wait_for(self.connection().execute('BEGIN IMMEDIATE'), .5)

    async def test_cancelled_waiter_does_not_release_other_writer(self):
        first, second = self.connection(), self.connection()
        await first.execute('BEGIN IMMEDIATE')
        waiting = asyncio.create_task(second.execute('BEGIN IMMEDIATE'))
        await asyncio.sleep(0)
        waiting.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await waiting
        await second.close()
        self.assertTrue(first._writer.locked())
        await first.close()
        self.assertFalse(first._writer.locked())


class StudentManagement(unittest.IsolatedAsyncioTestCase):
    async def test_admit_and_remove_keep_other_students_and_submitted_answers(self):
        from fastapi import FastAPI, Depends, HTTPException, Query
        db = sqlite3.connect(':memory:')
        db.row_factory = sqlite3.Row
        db.executescript('''
          CREATE TABLE launches(id TEXT,teacher_id TEXT,snapshot_tasks_json TEXT);
          CREATE TABLE student_attempts(id TEXT,launch_id TEXT,status TEXT,student_name TEXT,
            student_class TEXT,submitted_at TEXT,hidden_from_live INTEGER,server_deadline TEXT);
          CREATE TABLE student_answers(attempt_id TEXT,answer_json TEXT);
          CREATE TABLE audit_logs(id TEXT,launch_id TEXT,action TEXT,details_json TEXT,created_at TEXT);
          INSERT INTO launches VALUES('launch','owner','[]');
          INSERT INTO student_attempts VALUES('pending','launch','waiting_approval','Test','10 A',NULL,0,NULL);
          INSERT INTO student_attempts VALUES('done','launch','submitted','Real','10 A','date',0,NULL);
          INSERT INTO student_answers VALUES('done','42');
        ''')
        class Cursor:
            def __init__(self, cursor): self.cursor = cursor
            async def fetchone(self): return self.cursor.fetchone()
        class DB:
            async def execute(self, *args): return Cursor(db.execute(*args))
            async def commit(self): db.commit()
        @asynccontextmanager
        async def get_db(): yield DB()
        ns = dict(app=FastAPI(), Depends=Depends, Query=Query, HTTPException=HTTPException,
                  get_current_teacher=lambda:None, get_db=get_db, datetime=datetime, uuid=uuid,
                  json=json, TeacherActionStudentRequest=SimpleNamespace,
                  broadcast_live_event=lambda *args:None, normalize_student_identity=lambda s:s)
        tree = ast.parse((Path(__file__).parent/'generator/server.py').read_text(encoding='utf-8'))
        names = {'teacher_student_action','delete_student_attempt_endpoint','record_retake_permission'}
        functions = [n for n in tree.body if isinstance(n,ast.AsyncFunctionDef) and n.name in names]
        for function in functions:
            function.decorator_list = []
        exec(compile(ast.Module(body=functions,type_ignores=[]),'management','exec'),ns)
        try:
            result = await ns['teacher_student_action']('launch','pending',SimpleNamespace(action='admit',extra_minutes=5),{'id':'owner'})
            self.assertTrue(result['ok'])
            self.assertEqual(db.execute("SELECT status FROM student_attempts WHERE id='pending'").fetchone()[0],'approved')
            for student in ('pending','done'):
                self.assertTrue((await ns['delete_student_attempt_endpoint']('launch',student,False,{'id':'owner'}))['ok'])
            self.assertEqual(db.execute("SELECT status FROM student_attempts WHERE id='pending'").fetchone()[0],'removed')
            self.assertEqual(tuple(db.execute("SELECT status,hidden_from_live FROM student_attempts WHERE id='done'").fetchone()),('submitted',1))
            self.assertEqual(db.execute('SELECT answer_json FROM student_answers').fetchone()[0],'42')
            with self.assertRaises(HTTPException):
                await ns['teacher_student_action']('launch','done',SimpleNamespace(action='admit'),{'id':'stranger'})
        finally:
            db.close()


if __name__ == '__main__':
    unittest.main()
