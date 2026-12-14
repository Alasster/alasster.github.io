"""Run: python -B test_logic_materials.py (isolated SQLite; no live account)."""
import ast
import asyncio
import copy
from datetime import datetime, timezone, timedelta
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
import uuid
from unittest.mock import patch

ROOT = Path(__file__).parent
GEN = ROOT / 'generator'
sys.path.insert(0, str(GEN))
import database
from evaluator import evaluate_answer
from logic_materials import build_logic_assessment, circuit_outputs, tasks_for_attempt
from models import TaskItem
from regrade_logic import regrade_logic
from fastapi import FastAPI, Depends, HTTPException


class LogicScoringTests(unittest.TestCase):
    def test_all_expression_templates(self):
        candidates = []
        def collect(items):
            candidates.extend(items)
            return items[0]
        with patch('logic_materials.secrets.choice', side_effect=collect):
            build_logic_assessment(3)
        self.assertGreater(len(candidates), 1)
        for candidate in candidates:
            with patch('logic_materials.secrets.choice', return_value=candidate):
                tasks = build_logic_assessment(3)
            self.assertEqual([t['max_score'] for t in tasks], [1, 1, 1, 1, 3, 3])
            self.assertEqual([t['question_type'] for t in tasks], ['single_choice', 'multi_choice', 'matching', 'group_classification', 'truth_table', 'logic_circuit'])
            table, circuit = tasks[4:]
            self.assertEqual(table['question_text'].split('Y = ')[1].split('.')[0], circuit['question_text'].split('Y = ')[1].split('.')[0])
            self.assertEqual([table['answer_key'][row][-1] for row in ('00','01','10','11')], circuit['answer_key']['outputs'])
            for item in tasks:
                TaskItem(**item)
                self.assertEqual(evaluate_answer(item['question_type'], item['answer_key'], item['answer_key'], item['max_score'], item['check_method']), (float(item['max_score']), True))
                self.assertEqual(evaluate_answer(item['question_type'], None, item['answer_key'], item['max_score']), (0., True))

    def test_partial_columns_and_incomplete_table(self):
        task = build_logic_assessment(3)[4]
        answer = copy.deepcopy(task['answer_key'])
        answer['00'][1] = 1-answer['00'][1]
        self.assertEqual(evaluate_answer('truth_table', answer, task['answer_key'], 3), (2.88, True))
        self.assertEqual(evaluate_answer('truth_table', {}, task['answer_key'], 3), (0., True))
        answer.pop('01')
        self.assertEqual(evaluate_answer('truth_table', answer, task['answer_key'], 3), (2.13, True))

    def test_partial_multi_choice_and_select_all(self):
        task = build_logic_assessment(3)[1]
        for answer, score in [(task['answer_key'][:1], .5), (task['answer_key'], 1),
                              (task['options'], 0), ([], 0)]:
            self.assertEqual(evaluate_answer('multi_choice', answer, task['answer_key'], 1, task['check_method']), (score, True))

    def test_screenshot_table_and_circuit(self):
        gates = [dict(op='OR', a='A', b='B'), dict(op='NOT', a='g1', b=''),
                 dict(op='AND', a='A', b='B'), dict(op='XOR', a='g2', b='g3')]
        key = dict(gates=gates, output='g4', outputs=[1, 0, 0, 1])
        answer = copy.deepcopy(key)
        answer['gates'][0]['op'] = 'AND'
        answer['gates'][2]['op'] = 'OR'
        self.assertEqual(evaluate_answer('logic_circuit', answer, key, 3), (1.5, True))
        table = {'00':[0,1,0,1], '01':[1,0,0,0], '10':[1,0,0,0], '11':[1,0,1,1]}
        submitted = {'00':[0,1,0,1], '01':[0,1,1,0], '10':[0,1,1,1], '11':[1,0,0,0]}
        self.assertEqual(evaluate_answer('truth_table', submitted, table, 3), (1.38, True))

    def test_bad_circuits(self):
        task = build_logic_assessment(3)[5]
        for change in ('cycle', 'disconnected', 'wrong_op', 'unfilled', 'extra_gate'):
            answer = copy.deepcopy(task['answer_key'])
            if change == 'cycle': answer['gates'][0]['a'] = 'g4'
            elif change == 'disconnected': answer['output'] = 'g2'
            elif change == 'wrong_op': answer['gates'][0]['op'] = 'EXEC'
            elif change == 'unfilled': answer['gates'][0]['a'] = ''
            else: answer['gates'].append(answer['gates'][0])
            score, graded = evaluate_answer('logic_circuit', answer, task['answer_key'], 3)
            self.assertTrue(graded)
            self.assertLess(score, 3, change)
            if change == 'extra_gate': self.assertEqual(score, 0)
            else: self.assertGreater(score, 0, change)

    def test_existing_task_types(self):
        bank = json.loads((GEN/'materials/sor9_q2.json').read_text(encoding='utf-8'))
        for item in bank:
            key = item['answer_key']
            answer = key[0] if item['question_type']=='short_text' else key
            self.assertEqual(evaluate_answer(item['question_type'], answer, key, 1, item['check_method']), (1., True))


class MigrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_personalization_preserves_teacher_text_even_with_old_saved_payload(self):
        tasks=build_logic_assessment(3)
        for i,t in enumerate(tasks):t['id']=f'custom{i}'
        tasks[4]['question_text']='Заполните таблицу.'
        tasks[5]['question_text']='Постройте схему.'
        async with database.get_db() as db:
            first=await tasks_for_attempt(db,'custom-pupil',tasks,True)
            self.assertEqual(first[4]['question_text'],tasks[4]['question_text'])
            self.assertEqual(first[5]['question_text'],tasks[5]['question_text'])
            self.assertEqual(first[4]['logic_expression'],first[5]['logic_expression'])
            self.assertTrue(first[4]['logic_expression'])
            saved=json.loads((await (await db.execute('SELECT tasks_json FROM logic_attempt_tasks WHERE attempt_id=?',('custom-pupil',))).fetchone())['tasks_json'])
            for item in saved:item['question_text']='Old generated text must not be displayed'
            await db.execute('UPDATE logic_attempt_tasks SET tasks_json=? WHERE attempt_id=?',(json.dumps(saved,ensure_ascii=False),'custom-pupil'))
            await db.commit()
            reloaded=await tasks_for_attempt(db,'custom-pupil',tasks,True)
            self.assertEqual(reloaded[4]['question_text'],'Заполните таблицу.')
            self.assertEqual(reloaded[5]['question_text'],'Постройте схему.')
            self.assertEqual(reloaded[4]['logic_expression'],first[4]['logic_expression'])
            self.assertEqual(reloaded[4]['answer_key'],first[4]['answer_key'])

    async def test_student_expression_is_persistent_and_graded_with_own_key(self):
        tasks=build_logic_assessment(3)
        for i,t in enumerate(tasks): t['id']=f't{i}'
        async with database.get_db() as db:
            first=await tasks_for_attempt(db,'student1',tasks,create=True)
        async with database.get_db() as db:
            reloaded=await tasks_for_attempt(db,'student1',tasks,create=True)
            for_grading=await tasks_for_attempt(db,'student1',tasks)
        self.assertEqual(first,reloaded)
        self.assertEqual(first,for_grading)
        self.assertEqual(first[4]['question_text'].split('Y = ')[1].split('.')[0],first[5]['options'][0])
        for task in first[4:]:
            self.assertEqual(evaluate_answer(task['question_type'],task['answer_key'],for_grading[first.index(task)]['answer_key'],3),(3.,True))
        self.assertEqual(len(first[4]['options']),4)
        self.assertEqual(len(first[2]['answer_key']),6)
        self.assertEqual([list(first[3]['answer_key'].values()).count(c) for c in first[3]['categories']],[3,3,2])

    async def test_separate_students_receive_independently_selected_expressions(self):
        candidates=[]
        def collect(items): candidates.extend(items); return items[0]
        with patch('logic_materials.secrets.choice',side_effect=collect): tasks=build_logic_assessment(3)
        for i,t in enumerate(tasks):t['id']=f't{i}'
        async with database.get_db() as db:
            with patch('logic_materials.secrets.choice',return_value=candidates[0]):
                first=await tasks_for_attempt(db,'one',tasks,True)
            with patch('logic_materials.secrets.choice',return_value=candidates[-1]):
                second=await tasks_for_attempt(db,'two',tasks,True)
            self.assertNotEqual(first[5]['options'],second[5]['options'])
            with patch('logic_materials.secrets.choice',side_effect=AssertionError('Must not regenerate')):
                self.assertEqual(await tasks_for_attempt(db,'one',tasks,True),first)

    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        database.set_current_db_path(str(Path(self.temp.name)/'db.sqlite3'))
        await database.init_db()
        self.teacher = {'id':'t'}
        tree = ast.parse((GEN/'server.py').read_text(encoding='utf-8'))
        funcs = [node for node in tree.body if isinstance(node, ast.AsyncFunctionDef) and node.name in ('add_sor9_materials','sync_launches_for_test','auto_grade_attempt','get_launch_grading_data')]
        self.ns = dict(app=FastAPI(), get_current_teacher=lambda:None, Depends=Depends, TaskItem=TaskItem,
                       HTTPException=HTTPException, get_db=database.get_db, json=json, os=os, uuid=uuid,
                       datetime=datetime, timezone=timezone, timedelta=timedelta, __file__=str(GEN/'server.py'),
                       broadcast_live_event=lambda *args:None, build_logic_assessment=build_logic_assessment,tasks_for_attempt=tasks_for_attempt,evaluate_answer=evaluate_answer)
        exec(compile(ast.Module(body=funcs,type_ignores=[]), 'routes', 'exec'), self.ns)
        async with database.get_db() as db:
            await db.execute("INSERT INTO teachers (id,username,password_hash,full_name,created_at) VALUES ('t','test','unused','Test','now')")
            for ident in ('work','other'):
                await db.execute("INSERT INTO tests (id,teacher_id,title,exam_type,subject,grade_level,quarter,created_at,updated_at) VALUES (?, 't','Logic','СОР','Информатика','9',2,'now','now')", (ident,))
            await db.commit()

    async def asyncTearDown(self):
        database.set_current_db_path(None)
        self.temp.cleanup()

    async def seed_old_bank(self):
        bank = json.loads((GEN/'materials/sor9_q2.json').read_text(encoding='utf-8'))
        async with database.get_db() as db:
            for i,t in enumerate(bank,1):
                await db.execute('INSERT INTO tasks (id,test_id,order_index,question_text,question_type,options_json,max_score,descriptor,check_method,answer_key_json,comment_explanation,categories_json,variant,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                    (f'old{i}','work',i,t['question_text'],t['question_type'],json.dumps(t['options'],ensure_ascii=False),t['max_score'],t['descriptor'],t['check_method'],json.dumps(t['answer_key'],ensure_ascii=False),t['comment_explanation'],json.dumps(t['categories'],ensure_ascii=False),t['variant'],'now'))
            await db.commit()

    async def test_server_grades_against_students_expression(self):
        result=await self.ns['add_sor9_materials']('work',self.teacher)
        async with database.get_db() as db:
            raw=await (await db.execute('SELECT * FROM tasks WHERE test_id=? ORDER BY order_index',(result['id'],))).fetchall()
            tasks=[]
            for row in raw:
                t=dict(row);t['answer_key']=json.loads(t['answer_key_json']);t['options']=json.loads(t['options_json']);tasks.append(t)
            await db.execute("INSERT INTO launches (id,test_id,teacher_id,title,allowed_classes_json,snapshot_tasks_json,created_at) VALUES ('run',?,'t','Logic','[]',?,'now')",(result['id'],json.dumps(tasks,ensure_ascii=False)))
            await db.execute("INSERT INTO student_attempts (id,launch_id,student_name,student_class,attempt_token,created_at) VALUES ('pupil','run','Pupil','9','unused','now')")
            await db.commit()
            personalized=await tasks_for_attempt(db,'pupil',tasks,True)
            for task in personalized:
                await db.execute('INSERT INTO student_answers (id,attempt_id,task_id,answer_json,updated_at) VALUES (?,?,?,?,?)',(str(uuid.uuid4()),'pupil',task['id'],json.dumps(task['answer_key'],ensure_ascii=False),'now'))
            await self.ns['auto_grade_attempt'](db,'pupil',json.dumps(tasks,ensure_ascii=False))
            score=await (await db.execute("SELECT SUM(final_score) AS total FROM student_answers WHERE attempt_id='pupil'")).fetchone()
            self.assertEqual(score['total'],10)

    async def test_regrade_preserves_answers_manual_marks_and_is_idempotent(self):
        tasks = build_logic_assessment(3)
        for i, task in enumerate(tasks):
            task.update(id=f'r{i}', check_method='all_or_nothing')
        snapshot = json.dumps(tasks, ensure_ascii=False)
        async with database.get_db() as db:
            await db.execute("INSERT INTO launches (id,test_id,teacher_id,title,allowed_classes_json,snapshot_tasks_json,created_at) VALUES ('run','work','t','Logic','[]',?,'now')", (snapshot,))
            for ident, status in [('done','submitted'), ('active','in_progress')]:
                await db.execute("INSERT INTO student_attempts (id,launch_id,student_name,student_class,attempt_token,status,created_at) VALUES (?,'run','Pupil','9',?,?,'now')", (ident, ident, status))
                for i, task in enumerate(tasks):
                    answer = task['answer_key'][:1] if i == 1 else task['answer_key']
                    await db.execute('INSERT INTO student_answers (id,attempt_id,task_id,answer_json,auto_score,manual_score,final_score,updated_at) VALUES (?,?,?,?,0,?,?,?)',
                        (f'{ident}{i}', ident, task['id'], json.dumps(answer,ensure_ascii=False), .25 if i == 2 else None, .25 if i == 2 else 0, 'before'))
            await db.commit()
            before = [dict(r) for r in await (await db.execute('SELECT * FROM student_answers ORDER BY id')).fetchall()]
            self.assertEqual(await regrade_logic(db), dict(attempts=1,answers=6,changed=6))
            after = [dict(r) for r in await (await db.execute('SELECT * FROM student_answers ORDER BY id')).fetchall()]
            for old, new in zip(before, after):
                self.assertEqual(old['answer_json'], new['answer_json'])
                self.assertEqual(old['manual_score'], new['manual_score'])
                if old['attempt_id']=='active': self.assertEqual(old, new)
            self.assertEqual(next(r for r in after if r['id']=='done1')['final_score'], .5)
            self.assertEqual(next(r for r in after if r['id']=='done2')['final_score'], .25)
            self.assertEqual((await (await db.execute("SELECT snapshot_tasks_json FROM launches WHERE id='run'")).fetchone())[0], snapshot)
            backups = await (await db.execute('SELECT old_row_json FROM logic_score_audit')).fetchall()
            self.assertEqual(len(backups), 6)
            self.assertEqual({json.loads(r[0])['id'] for r in backups}, {r['id'] for r in before if r['attempt_id']=='done'})
            self.assertEqual(await regrade_logic(db), dict(attempts=0,answers=0,changed=0))
        review = await self.ns['get_launch_grading_data']('run', self.teacher)
        revision = review['answers_by_attempt']['done']['r1']['score_revision']
        self.assertEqual((revision['before'], revision['after']), (0, .5))
        self.assertNotIn('old_row_json', revision)
        with self.assertRaises(HTTPException) as denied:
            await self.ns['get_launch_grading_data']('run', {'id':'stranger'})
        self.assertEqual(denied.exception.status_code, 404)

    async def test_upgrade_keeps_existing_launch_snapshot_and_original(self):
        result=await self.ns['add_sor9_materials']('work',self.teacher)
        target=result['id']
        async with database.get_db() as db:
            await db.execute('UPDATE logic_material_versions SET version=2 WHERE test_id=?',(target,))
            await db.execute("UPDATE tasks SET question_text='Old question' WHERE test_id=? AND order_index=1",(target,))
            await db.execute("INSERT INTO launches (id,test_id,teacher_id,title,allowed_classes_json,snapshot_tasks_json,created_at) VALUES ('active',?,'t','Logic','[]','[]','now')",(target,))
            await db.execute("INSERT INTO student_attempts (id,launch_id,student_name,student_class,attempt_token,created_at) VALUES ('pupil','active','Pupil','9','unused','now')")
            await db.commit()
        await self.ns['add_sor9_materials'](target,self.teacher)
        async with database.get_db() as db:
            prompt=await (await db.execute('SELECT question_text FROM tasks WHERE test_id=? AND order_index=1',(target,))).fetchone()
            self.assertNotEqual(prompt['question_text'],'Old question')
            snap=await (await db.execute("SELECT snapshot_tasks_json FROM launches WHERE id='active'")).fetchone()
            self.assertEqual(snap['snapshot_tasks_json'],'[]')

    async def test_separate_card_settings_idempotence_and_original_snapshot(self):
        await self.seed_old_bank()
        async with database.get_db() as db:
            await db.execute("INSERT INTO launches (id,test_id,teacher_id,title,allowed_classes_json,snapshot_tasks_json,created_at) VALUES ('launch','work','t','Logic','[]','[]','now')")
            await db.execute("UPDATE tests SET duration_minutes=20, bg_color_v1='#123456', class_letters_json='[\"А\",\"Б\"]', instructions='Keep me' WHERE id='work'")
            await db.commit()
        result = await self.ns['add_sor9_materials']('work',self.teacher)
        self.assertEqual(result['added'],6)
        target = result['id']
        self.assertNotEqual(target,'work')
        async with database.get_db() as db:
            tasks=await (await db.execute("SELECT * FROM tasks WHERE test_id=?",(target,))).fetchall()
            snapshot=await (await db.execute("SELECT snapshot_tasks_json FROM launches WHERE id='launch'")).fetchone()
            original=dict(await (await db.execute("SELECT * FROM tests WHERE id='work'")).fetchone())
            copied=dict(await (await db.execute('SELECT * FROM tests WHERE id=?',(target,))).fetchone())
            old_tasks=await (await db.execute("SELECT * FROM tasks WHERE test_id='work'")).fetchall()
        self.assertEqual(len(tasks),6)
        self.assertEqual(sum(t['max_score'] for t in tasks),10)
        self.assertEqual(json.loads(snapshot['snapshot_tasks_json']),[])
        self.assertEqual(len(old_tasks),20)
        for field,value in original.items():
            if field not in ('id','created_at','updated_at'):
                self.assertEqual(copied[field],value,field)
        self.assertEqual(original['updated_at'],'now')
        self.assertEqual((await self.ns['add_sor9_materials']('work',self.teacher))['id'],target)
        self.assertEqual((await self.ns['add_sor9_materials'](target,self.teacher))['added'],0)

    async def test_original_edited_tasks_untouched(self):
        await self.seed_old_bank()
        async with database.get_db() as db:
            await db.execute("UPDATE tasks SET max_score=2 WHERE id='old1'")
            await db.commit()
        self.assertEqual((await self.ns['add_sor9_materials']('work',self.teacher))['added'],6)
        async with database.get_db() as db:
            self.assertEqual((await (await db.execute("SELECT COUNT(*) n FROM tasks WHERE test_id='work'")).fetchone())['n'],20)
            self.assertEqual((await (await db.execute("SELECT max_score FROM tasks WHERE id='old1'")).fetchone())['max_score'],2)

    async def test_cabinet_removes_generator_import_path(self):
        # Reproduce load_generator_server(): sys.path is restored before any HTTP handler runs.
        with patch.object(sys, 'path', [p for p in sys.path if Path(p).resolve() != GEN.resolve()]), patch.dict(sys.modules):
            sys.modules.pop('logic_materials', None)
            self.assertEqual((await self.ns['add_sor9_materials']('work', self.teacher))['added'],6)
            task = build_logic_assessment(3)[5]
            self.assertEqual(evaluate_answer('logic_circuit', task['answer_key'], task['answer_key'], 3), (3.,True))

    async def test_attempts_preserved_and_owner_checked(self):
        await self.seed_old_bank()
        with self.assertRaises(HTTPException) as raised:
            await self.ns['add_sor9_materials']('work',{'id':'stranger'})
        self.assertEqual(raised.exception.status_code,404)
        async with database.get_db() as db:
            await db.execute("INSERT INTO launches (id,test_id,teacher_id,title,allowed_classes_json,snapshot_tasks_json,created_at) VALUES ('launch','work','t','Logic','[]','[]','now')")
            await db.execute("INSERT INTO student_attempts (id,launch_id,student_name,student_class,attempt_token,created_at) VALUES ('attempt','launch','Test','9','unused-token','now')")
            await db.commit()
        result = await self.ns['add_sor9_materials']('work',self.teacher)
        self.assertEqual(result['added'],6)
        async with database.get_db() as db:
            attempt=await (await db.execute("SELECT launch_id FROM student_attempts WHERE id='attempt'")).fetchone()
            self.assertEqual(attempt['launch_id'],'launch')
            self.assertEqual((await (await db.execute("SELECT COUNT(*) n FROM tasks WHERE test_id='work'")).fetchone())['n'],20)


if __name__ == '__main__':
    unittest.main()
