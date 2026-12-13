"""Sorting execution, algorithm-specific grading and preservation of teacher cards."""
import ast
import asyncio
from contextlib import asynccontextmanager
import json
from pathlib import Path
import sqlite3
import sys
import time
import unittest
import uuid

GEN = Path(__file__).parent / 'generator'
sys.path.insert(0, str(GEN))
from sorting_python import grade_sorting, sorting_task
from evaluator import evaluate_answer
from import_q2_soch import import_bank

BUBBLE = '''a = [7, 3, 9, 2, 6, 1]
for row in range(len(a) - 1):
    for col in range(len(a) - row - 1):
        if a[col] > a[col + 1]:
            a[col], a[col + 1] = a[col + 1], a[col]
print(a)
'''
SELECTION = '''a = [8, 4, 7, 1, 5, 2]
for position in range(len(a) - 1):
    least = position
    for candidate in range(position + 1, len(a)):
        if a[candidate] < a[least]:
            least = candidate
    a[position], a[least] = a[least], a[position]
print(a)
'''


class SortingTests(unittest.TestCase):
    def grade(self, code, variant):
        task = sorting_task(variant)
        return evaluate_answer('python_code', code, task['answer_key'], 4)

    def test_complete_programs_and_len_alias(self):
        self.assertEqual(self.grade(BUBBLE, '1'), (4., True))
        self.assertEqual(self.grade(SELECTION, '2'), (4., True))
        code = BUBBLE.replace('for row', 'n = len(a)\nfor row', 1).replace('len(a) - 1', 'n - 1').replace('len(a) - row - 1', 'n - 1 - row')
        self.assertEqual(self.grade(code, '1'), (4., True))

    def test_independent_partial_credit_despite_other_errors(self):
        swap = 'a[j], a[j+1] = a[j+1], a[j]'
        self.assertEqual(self.grade(swap, '1'), (1., True))
        self.assertEqual(self.grade('this is invalid syntax\n' + swap, '1'), (1., True))
        self.assertEqual(self.grade('print(unknown_name)\n' + swap, '1'), (1., True))
        self.assertEqual(self.grade(BUBBLE.replace('print(a)', ''), '1'), (4., True))
        self.assertEqual(self.grade('print([1, 2, 3, 6, 7, 9])', '1'), (0., True))

    def test_comments_and_strings_are_not_code(self):
        swap = 'a[j], a[j+1] = a[j+1], a[j]'
        for code in ('# ' + swap, repr(swap), '"""\n' + swap + '\n"""', 'bad syntax\n"""\n' + swap + '\n"""'):
            with self.subTest(code=code):
                self.assertEqual(self.grade(code, '1'), (0., True))

    def test_wrong_exchange_and_renamed_temporary_exchange(self):
        self.assertEqual(self.grade('a[j],a[j+1]=a[j],a[j+1]', '1'), (0., True))
        self.assertEqual(self.grade('temp=b[k]\nb[k]=b[k+1]\nb[k+1]=temp', '1'), (1., True))
        self.assertEqual(self.grade('b[k+1],b[k]=b[k],b[k+1]', '1'), (1., True))
        selection = SELECTION.replace('    a[position], a[least] = a[least], a[position]',
            '    temp = a[position]\n    a[position] = a[least]\n    a[least] = temp')
        self.assertEqual(self.grade(selection, '2'), (4., True))

    def test_arbitrary_reusable_fragments_and_literal_points(self):
        key = {'version':2, 'rubric':[
            {'label':'double', 'code':'result = value * 2', 'points':1.5},
            {'label':'print', 'code':'print(result)', 'points':.5}]}
        self.assertEqual(evaluate_answer('python_code','answer = number * 2\nprint(answer)',key,2), (2.,True))
        self.assertEqual(evaluate_answer('python_code','answer = number * 3',key,2), (0.,True))
        self.assertEqual(evaluate_answer('python_code','print(answer)',key,2), (.5,True))
        self.assertEqual(evaluate_answer('python_code','answer = number * 2\nprint(answer)',key,1), (1.,True))
        self.assertEqual(self.grade({'score':4}, '1'), (0., True))

    def test_grading_never_executes_code(self):
        key = {'version':2, 'rubric':[{'label':'loop', 'code':'while True:', 'points':1}]}
        started = time.monotonic()
        self.assertEqual(evaluate_answer('python_code','while True:\n    pass',key,1), (1.,True))
        self.assertEqual(self.grade('import os\nopen("DO_NOT_CREATE","w")', '1'), (0.,True))
        self.assertFalse(Path('DO_NOT_CREATE').exists())
        self.assertLess(time.monotonic() - started, 1)

    def test_legacy_keys_and_bad_teacher_configuration(self):
        self.assertEqual(grade_sorting(BUBBLE, {'algorithm':'bubble','initial':[3,2,1],'version':1}), (4.,True))
        for key in ({'version':2,'rubric':[]}, {'version':2,'rubric':[{'code':'invalid ???','points':1}]}):
            self.assertEqual(grade_sorting(BUBBLE,key), (0.,False))

    def test_upgrade_appends_exactly_one_task_per_variant(self):
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE teachers(id TEXT PRIMARY KEY)')
        db.execute("INSERT INTO teachers VALUES ('teacher')")
        db.execute('CREATE TABLE tests (id TEXT PRIMARY KEY, teacher_id TEXT, title TEXT, exam_type TEXT, subject TEXT, grade_level TEXT, quarter INTEGER, variant TEXT, has_variants INTEGER, duration_minutes INTEGER, section TEXT, instructions TEXT, learning_objectives TEXT, assessment_criteria TEXT, class_letters_json TEXT, created_at TEXT, updated_at TEXT, is_archived INTEGER)')
        db.execute('CREATE TABLE tasks (id TEXT PRIMARY KEY, test_id TEXT, order_index INTEGER, question_text TEXT, question_type TEXT, max_score REAL, descriptor TEXT, check_method TEXT, tolerance REAL, comment_explanation TEXT, variant TEXT, options_json TEXT, categories_json TEXT, answer_key_json TEXT, created_at TEXT)')
        db.commit()
        test_id = import_bank(db, 'teacher')[0][0]
        for variant in ('1', '2'):
            ids = [r[0] for r in db.execute('SELECT id FROM tasks WHERE test_id=? AND variant=? ORDER BY order_index', (test_id, variant))]
            db.executemany('DELETE FROM tasks WHERE id=?', [(i,) for i in ids[16:]])
            db.execute('UPDATE tasks SET max_score=1 WHERE variant=?', (variant,))
            db.executemany('UPDATE tasks SET max_score=2 WHERE id=?', [(i,) for i in ids[:4]])
        db.execute("UPDATE tests SET title='Teacher title',instructions='Teacher instructions' WHERE id=?", (test_id,))
        db.commit()
        before = db.execute('SELECT * FROM tasks ORDER BY id').fetchall()
        self.assertEqual(len(import_bank(db, 'teacher')), 1)
        self.assertEqual(db.execute("SELECT * FROM tasks WHERE question_type<>'python_code' ORDER BY id").fetchall(), before)
        self.assertEqual(db.execute('SELECT title,instructions FROM tests WHERE id=?', (test_id,)).fetchone(), ('Teacher title', 'Teacher instructions'))
        self.assertEqual(db.execute('SELECT variant,COUNT(*),SUM(max_score) FROM tasks GROUP BY variant ORDER BY variant').fetchall(), [('1', 17, 24.), ('2', 17, 24.)])
        self.assertEqual(import_bank(db, 'teacher'), [])
        db.execute("DELETE FROM tasks WHERE question_type='python_code'")
        db.commit()
        self.assertEqual(import_bank(db, 'teacher'), [])  # Honor later teacher deletion.
        self.assertEqual(db.execute('SELECT COUNT(*) FROM tasks').fetchone()[0], 32)
        db.close()


class SortingRunRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_run_authorization_variant_deadline_and_no_keys(self):
        from fastapi import FastAPI, Depends, HTTPException
        from models import SaveAnswerRequest
        from httpx import AsyncClient, ASGITransport
        tasks = [dict(sorting_task(v), id=v) for v in ('1', '2')]
        class Cursor:
            async def fetchone(self):
                return {'snapshot_tasks_json': json.dumps(tasks)}
        class DB:
            async def execute(self, *args):
                return Cursor()
        @asynccontextmanager
        async def get_db():
            yield DB()
        async def get_tasks(db, attempt_id, snapshot):
            return json.loads(snapshot)
        attempt = dict(id='student', launch_id='launch', variant='1', status='in_progress')
        def current_attempt():
            return attempt
        app = FastAPI()
        ns = dict(app=app, Depends=Depends, HTTPException=HTTPException, SaveAnswerRequest=SaveAnswerRequest,
                  get_current_student_attempt=current_attempt, attempt_deadline_expired=lambda a: a.get('expired', False),
                  get_db=get_db, tasks_for_attempt=get_tasks, asyncio=asyncio)
        tree = ast.parse((GEN / 'server.py').read_text(encoding='utf-8'))
        route = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'student_run_python')
        exec(compile(ast.Module(body=[route], type_ignores=[]), 'route', 'exec'), ns)
        async with AsyncClient(transport=ASGITransport(app=app), base_url='http://test') as client:
            payload = dict(task_id='1', answer=BUBBLE, version=0)
            response = await client.post('/api/student/python/run', json=payload)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(set(response.json()), {'ok', 'engine'})
            self.assertTrue(response.json()['ok'])
            for bad_id in ('2', 'unknown'):
                self.assertEqual((await client.post('/api/student/python/run', json={**payload, 'task_id': bad_id})).status_code, 404)
            attempt['status'] = 'submitted'
            self.assertEqual((await client.post('/api/student/python/run', json=payload)).status_code, 403)
            attempt['status'] = 'in_progress'
            attempt['expired'] = True
            self.assertEqual((await client.post('/api/student/python/run', json=payload)).status_code, 403)


if __name__ == '__main__':
    unittest.main()
