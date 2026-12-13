"""Private reusable rubric matching and safe migration of the existing task."""
import ast
from contextlib import asynccontextmanager
import json
from pathlib import Path
import sqlite3
import sys
import unittest

GEN = Path(__file__).parent / 'generator'
sys.path.insert(0, str(GEN))
from python_fragments import grade_fragments, default_rubric
from import_q2_soch import upgrade_fragment_rubrics
from sorting_python import sorting_task


class FragmentTests(unittest.TestCase):
    def test_functions_and_variable_names(self):
        key = {'rubric': [{'code': 'def double(x):\n    return x * 2', 'points': 2}]}
        self.assertEqual(grade_fragments('def twice(number):\n    return number * 2', key), (2., True))
        self.assertEqual(grade_fragments('def twice(number):\n    return number * 3', key), (0., True))

    def test_builtins_are_not_interchangeable(self):
        key = {'rubric': [{'code': 'n = len(a)', 'points': 1}]}
        self.assertEqual(grade_fragments('size = len(items)', key), (1., True))
        self.assertEqual(grade_fragments('size = sum(items)', key), (0., True))

    def test_lambda_and_string_order(self):
        key = {'rubric': [{'code': 'sorted(items, key=lambda p: p[1])', 'points': 1}]}
        self.assertEqual(grade_fragments('sorted(records, key=lambda row: row[1])', key), (1., True))
        key = {'rubric': [{'code': 'name = "prefix" + value', 'points': 1}]}
        self.assertEqual(grade_fragments('result = value + "prefix"', key), (0., True))
        self.assertEqual(grade_fragments('print(1)', {'rubric':[{'code':'# comment', 'points':1}]}), (0.,False))

    def test_one_rule_is_not_awarded_twice_and_weights_are_literal(self):
        key = {'rubric': [{'code': 'print(a)', 'points': .5, 'alternatives': ['print(*a)']}]}
        self.assertEqual(grade_fragments('print(items)\nprint(items)\nprint(*items)', key), (.5, True))

    def test_migration_preserves_teacher_text_starter_and_custom_rubrics(self):
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE tasks(id TEXT,test_id TEXT,question_type TEXT,question_text TEXT,answer_key_json TEXT,descriptor TEXT,comment_explanation TEXT,options_json TEXT,max_score REAL)')
        old = {'algorithm': 'bubble', 'version': 1, 'initial': [5, 1]}
        custom = {'version': 2, 'rubric': [{'label': 'Teacher label', 'code': 'print(42)', 'points': 3}]}
        rows = [
            ('old', 'test', 'python_code', 'Teacher-authored condition', json.dumps(old), 'Teacher descriptor', 'Teacher comment', '["custom starter"]', 4),
            ('custom', 'test', 'python_code', 'Custom condition', json.dumps(custom), '', '', '[]', 3),
            ('other', 'other-test', 'python_code', 'Other test condition', json.dumps(old), '', '', '[]', 4),
        ]
        db.executemany('INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)', rows)
        self.assertEqual(upgrade_fragment_rubrics(db, 'test'), 1)
        changed = db.execute("SELECT * FROM tasks WHERE id='old'").fetchone()
        self.assertEqual(changed[:4], rows[0][:4])
        self.assertEqual(changed[5:], rows[0][5:])
        self.assertEqual(len(json.loads(changed[4])['rubric']), 4)
        self.assertEqual(json.loads(changed[4])['version'], 2)
        self.assertEqual(db.execute("SELECT * FROM tasks WHERE id='custom'").fetchone(), rows[1])
        self.assertEqual(db.execute("SELECT * FROM tasks WHERE id='other'").fetchone(), rows[2])
        self.assertEqual(upgrade_fragment_rubrics(db, 'test'), 0)
        db.close()

    def test_default_task_has_no_student_rubric_or_old_restrictions(self):
        for variant in ('1', '2'):
            task = sorting_task(variant)
            self.assertNotIn('Критерии', task['question_text'])
            self.assertNotIn('балл', task['question_text'])
            self.assertNotIn('import', task['question_text'])
            self.assertEqual(task['descriptor'], '')
            self.assertEqual(sum(r['points'] for r in task['answer_key']['rubric']), 4)


class PublishedCodeTests(unittest.IsolatedAsyncioTestCase):
    async def test_published_results_never_expose_private_fragments(self):
        from fastapi import FastAPI, Depends, HTTPException
        task = dict(sorting_task('1'), id='task')
        class Cursor:
            async def fetchone(self):
                return {'snapshot_tasks_json': json.dumps([task])}
            async def fetchall(self):
                return [{'task_id': 'task', 'answer_json': json.dumps('print(a)'), 'final_score': 1, 'is_graded': 1}]
        class DB:
            async def execute(self, *args):
                return Cursor()
        @asynccontextmanager
        async def get_db():
            yield DB()
        async def tasks_for_attempt(db, attempt, snapshot):
            return json.loads(snapshot)
        tree = ast.parse((GEN/'server.py').read_text(encoding='utf-8'))
        route = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'student_get_results')
        ns = dict(app=FastAPI(), Depends=Depends, HTTPException=HTTPException,
                  get_current_student_attempt=lambda: None, get_db=get_db, tasks_for_attempt=tasks_for_attempt, json=json)
        exec(compile(ast.Module(body=[route], type_ignores=[]), 'results', 'exec'), ns)
        result = await ns['student_get_results']({'id': 'student', 'launch_id': 'launch', 'variant': '1',
            'status': 'submitted', 'publish_scores': 1, 'publish_answers': 1, 'publish_comments': 0})
        self.assertEqual(result['tasks'][0]['student_answer'], 'print(a)')
        self.assertNotIn('correct_answer', result['tasks'][0])
        self.assertNotIn('rubric', json.dumps(result))
        self.assertNotIn('answer_key', json.dumps(result))


if __name__ == '__main__':
    unittest.main()
