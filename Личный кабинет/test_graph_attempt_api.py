"""Exercise the actual student attempt route with a graph bank and isolated DB."""
import ast
import json
import sys
import tempfile
import unittest
import uuid
from unittest.mock import patch
from datetime import datetime, timezone
from pathlib import Path
from fastapi import FastAPI, Depends, HTTPException

GEN = Path(__file__).parent/'generator'
sys.path.insert(0, str(GEN))
import database
from models import StudentTaskView
from logic_materials import tasks_for_attempt


class GraphAttemptTests(unittest.IsolatedAsyncioTestCase):
    async def test_both_variants_load_without_answer_keys(self):
        with tempfile.TemporaryDirectory() as tmp:
            database.set_current_db_path(str(Path(tmp)/'test.sqlite3'))
            try:
                await database.init_db()
                bank = json.loads((GEN/'materials/sor_11_q2.json').read_text(encoding='utf-8'))['tasks']
                for task in bank:
                    task['id'] = str(uuid.uuid4())
                tree = ast.parse((GEN/'server.py').read_text(encoding='utf-8'))
                fn = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'get_student_attempt')
                ns = dict(app=FastAPI(), Depends=Depends, get_current_student_attempt=lambda:None,
                          get_db=database.get_db, tasks_for_attempt=tasks_for_attempt,
                          HTTPException=HTTPException, json=json, StudentTaskView=StudentTaskView,
                          datetime=datetime, timezone=timezone)
                exec(compile(ast.Module(body=[fn], type_ignores=[]), 'route', 'exec'), ns)
                async with database.get_db() as db:
                    await db.execute("INSERT INTO teachers(id,username,password_hash,full_name,created_at) VALUES('t','t','x','t','now')")
                    await db.execute("INSERT INTO tests(id,teacher_id,title,exam_type,subject,grade_level,quarter,created_at,updated_at) VALUES('test','t','test','SOR','IT','11',2,'now','now')")
                    await db.execute("INSERT INTO launches(id,test_id,teacher_id,title,status,allowed_classes_json,snapshot_tasks_json,created_at) VALUES('run','test','t','test','active','[]',?,'now')", (json.dumps(bank),))
                    await db.commit()
                for variant in ('1', '2'):
                    # Cabinet removes this import path after loading the server.
                    # A cached graph module would conceal the late-import failure.
                    with patch.object(sys, 'path', [p for p in sys.path if Path(p).resolve() != GEN.resolve()]), patch.dict(sys.modules):
                        sys.modules.pop('graph_materials', None)
                        result = await ns['get_student_attempt'](dict(id='pupil', launch_id='run',
                            student_name='Test', student_class='11', variant=variant,
                            status='approved', launch_status='active'))
                        from evaluator import evaluate_answer
                        self.assertEqual(evaluate_answer('adjacency_matrix', {'A':[0]*4}, {'A':[0]*4,'B':[0]*4,'C':[0]*4,'D':[0]*4}, 4), (1., True))
                    self.assertEqual(len(result['tasks']), 20)
                    self.assertEqual(sum(t['question_type'] == 'adjacency_matrix' for t in result['tasks']), 1)
                    self.assertTrue(all('answer_key' not in task for task in result['tasks']))
            finally:
                database.set_current_db_path(None)
