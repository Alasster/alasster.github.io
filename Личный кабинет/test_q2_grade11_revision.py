"""Targeted bank revision, grading, migration and real student rendering."""
import copy
import json
import re
import sqlite3
import sys
import unittest
import uuid
from pathlib import Path

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT / 'generator'))
from import_q2_sor import load_banks, _insert_task, _upgrade_requested_tasks, import_banks, IMPORT_NAME
from evaluator import evaluate_answer


class RevisionTests(unittest.TestCase):
    def setUp(self):
        self.bank = dict(load_banks())['11']
        self.tasks = {t['order_index']: t for t in self.bank['tasks']}
        self.old = json.loads((ROOT / 'generator/materials/sor_11_q2_previous_tasks.json').read_text(encoding='utf-8'))

    def test_choices_and_grading(self):
        for order in (1, 6, 7, 21, 26, 27):
            task = self.tasks[order]
            old = next(t for t in self.old if t['order_index'] == order)
            self.assertEqual(task['options'][:4], old['options'])
            self.assertEqual(len(set(task['options'])), 6)
            self.assertEqual(task['answer_key'], old['answer_key'])
            def score(answer):
                return evaluate_answer(task['question_type'], answer, task['answer_key'], task['max_score'], task['check_method'])[0]
            self.assertEqual(score(task['answer_key']), 1)
            for option in task['options'][4:]:
                self.assertEqual(score(option), 0)
                if task['question_type'] == 'multi_choice':
                    self.assertEqual(score(task['answer_key'] + [option]), 0)

    def test_graph_keys_from_question(self):
        for order, vertex in ((3, 'A'), (23, 'B')):
            task = self.tasks[order]
            edges = re.findall(r'\b[A-G]{2}\b', task['question_text'])
            self.assertEqual(len(set(''.join(edges))), 7)
            self.assertEqual(len(edges), len(set(edges)))
            self.assertEqual(len(edges), 11)
            self.assertEqual(sum(vertex in edge for edge in edges), task['answer_key'])
        for order in (8, 28):
            task = self.tasks[order]
            weights = dict((edge, int(weight)) for edge, weight in re.findall(r'([A-Z]{2}) — (\d+)', task['question_text']))
            route = re.search(r'[A-Z](?: → [A-Z])+', task['question_text']).group().split(' → ')
            self.assertEqual(len(route), 7)
            self.assertEqual(len(weights), 10)
            self.assertEqual(sum(weights[a+b] for a, b in zip(route, route[1:])), task['answer_key'])

    def make_db(self):
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE tasks (id TEXT PRIMARY KEY, test_id TEXT, variant TEXT, order_index INTEGER, created_at TEXT, tolerance REAL, question_type TEXT, question_text TEXT, options_json TEXT, answer_key_json TEXT, max_score REAL, descriptor TEXT, check_method TEXT, comment_explanation TEXT, categories_json TEXT)')
        return db

    def test_migration_only_requested_cards_and_idempotency(self):
        db = self.make_db()
        test_id = str(uuid.uuid4())
        originals = {t['order_index']: t for t in self.old}
        for task in self.bank['tasks']:
            _insert_task(db, test_id, originals.get(task['order_index'], task), '')
        before = dict((row[0], row) for row in db.execute('SELECT * FROM tasks'))
        _upgrade_requested_tasks(db, test_id, self.bank)
        after = dict((row[0], row) for row in db.execute('SELECT * FROM tasks'))
        self.assertEqual(sum(before[k] != after[k] for k in before), 10)
        for order in range(1, 41):
            key = str(uuid.uuid5(uuid.UUID(test_id), str(order)))
            if order not in originals:
                self.assertEqual(before[key], after[key])
        _upgrade_requested_tasks(db, test_id, self.bank)
        self.assertEqual(after, dict((row[0], row) for row in db.execute('SELECT * FROM tasks')))
        db.close()

    def test_preserves_edits_deletions_reordering_and_other_tests(self):
        db = self.make_db()
        test_id, other_id = str(uuid.uuid4()), str(uuid.uuid4())
        for old in self.old:
            _insert_task(db, other_id, old, '')
        edited = copy.deepcopy(self.old[0])
        edited['options'][0] = 'Teacher edit'
        _insert_task(db, test_id, edited, '')
        reordered = dict(self.old[1], order_index=99)
        _insert_task(db, test_id, reordered, '')
        before_other = db.execute('SELECT * FROM tasks WHERE test_id=?', (other_id,)).fetchall()
        _upgrade_requested_tasks(db, test_id, self.bank)
        self.assertEqual(before_other, db.execute('SELECT * FROM tasks WHERE test_id=?', (other_id,)).fetchall())
        self.assertEqual(db.execute('SELECT COUNT(*) FROM tasks WHERE test_id=?', (test_id,)).fetchone()[0], 2)
        self.assertEqual(json.loads(db.execute('SELECT options_json FROM tasks WHERE test_id=? AND order_index=1', (test_id,)).fetchone()[0]), edited['options'])
        self.assertEqual(db.execute('SELECT question_text FROM tasks WHERE test_id=? AND order_index=99', (test_id,)).fetchone()[0], self.tasks[3]['question_text'])
        db.close()

    def test_previous_once_marker_does_not_block_revision(self):
        db = self.make_db()
        db.execute('CREATE TABLE teachers (id TEXT)')
        db.execute("INSERT INTO teachers VALUES ('owner')")
        db.execute('CREATE TABLE authored_material_imports (name TEXT, teacher_id TEXT, created_at TEXT, PRIMARY KEY(name, teacher_id))')
        db.execute('INSERT INTO authored_material_imports VALUES (?, ?, ?)', (IMPORT_NAME, 'owner', ''))
        test_id = str(uuid.uuid5(uuid.NAMESPACE_URL, 'alasster:sor:q2:2026:owner:11'))
        for old in self.old:
            _insert_task(db, test_id, old, '')
        db.commit()
        import_banks(db, 'owner', once=True)
        self.assertEqual(len(json.loads(db.execute('SELECT options_json FROM tasks WHERE order_index=1').fetchone()[0])), 6)
        snapshot = db.execute('SELECT * FROM tasks').fetchall()
        import_banks(db, 'owner', once=True)
        self.assertEqual(snapshot, db.execute('SELECT * FROM tasks').fetchall())
        db.close()

    def test_student_rendering_desktop_and_mobile(self):
        from test_logic_ui import LogicBrowserTests
        LogicBrowserTests.setUpClass()
        try:
            for width in (1100, 375):
                page = LogicBrowserTests().make_page(width)
                page.add_script_tag(content=(ROOT / 'generator/static/js/student.js').read_text(encoding='utf-8'))
                tasks = [dict(self.tasks[t['order_index']], id=f"revision-{t['order_index']}") for t in self.old]
                page.evaluate('tasks => {currentTasks=tasks; localDrafts={}; renderTasks()}', tasks)
                self.assertEqual(page.locator('input[type=radio]').count(), 24)
                self.assertEqual(page.locator('input[type=checkbox]').count(), 12)
                self.assertEqual(page.locator('input[type=text]').count(), 4)
                self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
                for task in tasks:
                    if task['question_type'] in ('single_choice', 'multi_choice'):
                        control = page.locator(f"#task-card-{task['id']} input").last
                        control.check()
                        page.evaluate('renderTasks()')
                        self.assertTrue(page.locator(f"#task-card-{task['id']} input").last.is_checked())
                page.close()
        finally:
            LogicBrowserTests.tearDownClass()


if __name__ == '__main__':
    unittest.main()
