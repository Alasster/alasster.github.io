import ast
from contextlib import asynccontextmanager
from datetime import datetime
import json
from pathlib import Path
import sqlite3
import sys
import unittest

GEN = Path(__file__).parent/'generator'
sys.path.insert(0, str(GEN))
from python_fragments import analyze_fragments
from sorting_python import sorting_task

SOURCE = '''a = [7, 3, 9, 2, 6, 1]
n = len(a)
for i in range(n-1):
    for j in range(n-1-i):
        if a[j]>a[j+1]:
            a[j],a[j+1] = a[j+1], a[j]
print(a)
'''


class PythonReviewTests(unittest.IsolatedAsyncioTestCase):
    def test_teacher_n_fragments_and_reference_variable_placeholders(self):
        key = sorting_task('1')['answer_key']
        key['rubric'][0].update(code='for i in range(n - 1):',alternatives=[])
        key['rubric'][1].update(code='for j in range(n - 1 - i):',alternatives=[])
        self.assertEqual(analyze_fragments(SOURCE,key)['score'],4)
        class Templates(ast.NodeTransformer):
            def visit_Name(self,node):
                if node.id not in ('len','range','print'): node.id = '_' + node.id
                return node
        reference = ast.unparse(Templates().visit(ast.parse(SOURCE)))
        key['reference_code'] = reference
        for rule in key['rubric']:
            fragment = rule['code']
            parsed = ast.parse(fragment+'\n    pass' if fragment.endswith(':') else fragment)
            rule['code'] = ast.unparse(Templates().visit(parsed))
            rule['alternatives'] = []
        renamed = SOURCE.replace('a[','items[').replace('a =','items =').replace('len(a)','len(items)').replace('print(a)','print(items)')
        renamed = renamed.replace('n =','size =').replace('n-1','size-1').replace('for i ', 'for row ').replace('-i)', '-row)').replace('for j ', 'for col ').replace('[j', '[col')
        review = analyze_fragments(renamed,key)
        self.assertEqual(review['score'],4)
        self.assertTrue(review['full_match'])
        inline = SOURCE.replace('n = len(a)\n','').replace('n-1','len(a)-1')
        self.assertEqual(analyze_fragments(inline,key)['score'],4)
        self.assertEqual(analyze_fragments('print(other)',{'rubric':[{'code':'print(_)','points':1}]} )['score'],1)

    def test_browser_shows_matching_parts_and_expected_fragments(self):
        from playwright.sync_api import sync_playwright
        task = sorting_task('1')
        report = analyze_fragments(SOURCE,task['answer_key'])
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='msedge',headless=True)
            page = browser.new_page()
            page.set_content('<main id="review"></main>')
            page.add_script_tag(content=(GEN/'static/js/python-task-ui.js').read_text(encoding='utf-8'))
            for file in (GEN/'static/js/teacher.js',GEN.parent/'static/test-generator.js'):
                page.evaluate('source=>{new Function(source);}',file.read_text(encoding='utf-8'))
            page.evaluate('''({task,source,report})=>{
                const escape=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
                document.getElementById('review').innerHTML=PythonTaskUI.review(task,{answer_parsed:source,python_review:report},escape);
            }''',{'task':task,'source':SOURCE,'report':report})
            self.assertEqual(page.locator('details').count(),4)
            self.assertEqual(page.locator('pre > span[style*="#dcfce7"]').count(),4)
            self.assertEqual(page.locator('strong').filter(has_text='1 / 1').count(),4)
            self.assertIn('Обмен соседних элементов',page.locator('main').inner_text())
            browser.close()

    def test_spaces_and_lines(self):
        key = sorting_task('1')['answer_key']
        for source in (SOURCE, SOURCE.replace('n-1', 'n - 1').replace('a[j]>', 'a[j] > ')):
            report = analyze_fragments(source, key)
            self.assertEqual(report['score'], 4)
            self.assertTrue(all(r['matched'] for r in report['criteria']))
            self.assertEqual([r['lines'] for r in report['criteria']], [[3], [4], [5], [6]])

    async def test_refresh_old_python_scores_preserves_manual_and_other_tasks(self):
        from fastapi import FastAPI, Depends, HTTPException
        db = sqlite3.connect(':memory:')
        db.row_factory = sqlite3.Row
        db.executescript('''
        CREATE TABLE tests(id TEXT,quarter INTEGER,subject TEXT,grade_level TEXT,exam_type TEXT);
        CREATE TABLE launches(id TEXT,test_id TEXT,teacher_id TEXT,snapshot_tasks_json TEXT);
        CREATE TABLE student_attempts(id TEXT,launch_id TEXT,status TEXT,student_name TEXT,variant TEXT);
        CREATE TABLE student_answers(id TEXT,attempt_id TEXT,task_id TEXT,answer_json TEXT,auto_score REAL,manual_score REAL,final_score REAL,is_graded INTEGER,updated_at TEXT);
        ''')
        task = dict(sorting_task('1'), id='python')
        tasks = [task, dict(id='number',question_type='number',variant='1',max_score=1,question_text='Number')]
        db.execute("INSERT INTO tests VALUES ('test',2,'IT','10','SOCH')")
        db.execute("INSERT INTO launches VALUES ('launch','test','owner',?)", (json.dumps(tasks),))
        for attempt, manual in (('auto', None), ('manual', 3)):
            db.execute("INSERT INTO student_attempts VALUES (?,'launch','submitted',?,'1')", (attempt, attempt))
            db.execute('INSERT INTO student_answers VALUES (?,?,?,?,?,?,?,?,?)', (attempt, attempt, 'python', json.dumps(SOURCE), 2, manual, manual if manual is not None else 2, 1, 'old'))
            db.execute('INSERT INTO student_answers VALUES (?,?,?,?,?,?,?,?,?)', (attempt+'-number', attempt, 'number', '1', 1, None, 1, 1, 'old'))
        db.commit()
        class Cursor:
            def __init__(self, cursor): self.cursor = cursor
            async def fetchone(self): return self.cursor.fetchone()
            async def fetchall(self): return self.cursor.fetchall()
        class AsyncDB:
            async def execute(self, *args): return Cursor(db.execute(*args))
            async def executemany(self, *args): return Cursor(db.executemany(*args))
            async def commit(self): db.commit()
        @asynccontextmanager
        async def get_db(): yield AsyncDB()
        async def for_attempt(_db, _attempt, bank): return bank
        ns = dict(app=FastAPI(), Depends=Depends, HTTPException=HTTPException, get_current_teacher=lambda:None,
                  get_db=get_db, tasks_for_attempt=for_attempt, analyze_fragments=analyze_fragments, json=json, datetime=datetime)
        tree = ast.parse((GEN/'server.py').read_text(encoding='utf-8'))
        fn = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name=='get_launch_grading_data')
        exec(compile(ast.Module(body=[fn],type_ignores=[]),'grading','exec'),ns)
        result = await ns['get_launch_grading_data']('launch',{'id':'owner'})
        self.assertEqual({a['id']:a['total_score'] for a in result['attempts']}, {'auto':5, 'manual':4})
        self.assertEqual(db.execute("SELECT auto_score,final_score FROM student_answers WHERE id='auto'").fetchone()[:], (4,4))
        self.assertEqual(db.execute("SELECT auto_score,manual_score,final_score FROM student_answers WHERE id='manual'").fetchone()[:], (4,3,3))
        self.assertEqual(db.execute("SELECT updated_at FROM student_answers WHERE id='auto-number'").fetchone()[0], 'old')
        report = result['answers_by_attempt']['auto']['python']['python_review']
        self.assertEqual(len(report['criteria']),4)
        changes = db.total_changes
        await ns['get_launch_grading_data']('launch',{'id':'owner'})
        self.assertEqual(db.total_changes,changes)
        with self.assertRaises(HTTPException): await ns['get_launch_grading_data']('launch',{'id':'other'})
        db.close()


if __name__ == '__main__': unittest.main()
