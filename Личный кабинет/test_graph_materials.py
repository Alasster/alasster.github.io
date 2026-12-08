"""Graph generation, partial grading, exam persistence and responsive controls."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT/'generator'))
from graph_materials import graph_task, personalize_graphs
from evaluator import evaluate_answer


class GraphTests(unittest.TestCase):
    def test_generation_and_grading(self):
        kinds = set()
        for seed in range(100):
            task = graph_task(seed)
            graph = json.loads(task['options'][0])
            kinds.add(graph['directed'])
            self.assertIn(len(graph['edges']), (4, 5))
            self.assertEqual(len(set(map(tuple, graph['edges']))), len(graph['edges']))
            for a in range(4):
                for b in range(4):
                    expected = int([a,b] in graph['edges'] or (not graph['directed'] and [b,a] in graph['edges']))
                    self.assertEqual(task['answer_key']['ABCD'[a]][b], expected)
            def score(answer):
                return evaluate_answer('adjacency_matrix', answer, task['answer_key'], 4)[0]
            self.assertEqual(score(task['answer_key']), 4)
            self.assertEqual(score({}), 0)
            answer = copy.deepcopy(task['answer_key'])
            answer['A'][0] = 1
            self.assertEqual(score(answer), 3)
            answer['B'][0] = ''
            self.assertEqual(score(answer), 2)
        self.assertEqual(kinds, {True, False})

    def test_personalization_is_stable(self):
        task = dict(graph_task(), id='task', order_index=10)
        first = personalize_graphs('attempt1', [copy.deepcopy(task)])
        self.assertEqual(first, personalize_graphs('attempt1', copy.deepcopy(first)))
        self.assertNotEqual(first, personalize_graphs('attempt2', [copy.deepcopy(task)]))

    def test_existing_bank_upgrade(self):
        import sqlite3
        import uuid
        from import_q2_sor import _upgrade_graph_tasks, load_banks
        bank = next(bank for slug, bank in load_banks() if slug == '11')
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE tasks (id TEXT, test_id TEXT, variant TEXT, order_index INTEGER, created_at TEXT, tolerance REAL, question_type TEXT, question_text TEXT, options_json TEXT, answer_key_json TEXT, max_score REAL, descriptor TEXT, check_method TEXT, comment_explanation TEXT, categories_json TEXT)')
        test_id = str(uuid.uuid4())
        for order, text in [(10, 'Выберите тип графа по смыслу связи.'), (30, 'Распределите модели по типу связи.')]:
            db.execute('INSERT INTO tasks (id,test_id,variant,order_index,question_type,question_text) VALUES (?,?,?,?,?,?)', (str(uuid.uuid5(uuid.UUID(test_id), str(order))), test_id, '1' if order == 10 else '2', order, 'group_classification', text))
        _upgrade_graph_tasks(db, test_id, bank, '')
        self.assertEqual(db.execute("SELECT COUNT(*) FROM tasks WHERE question_type='adjacency_matrix' AND max_score=4").fetchone()[0], 2)
        _upgrade_graph_tasks(db, test_id, bank, '')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM tasks').fetchone()[0], 2)
        db.execute('DELETE FROM tasks')
        for variant in ('1', '2'):
            for order in range(1, 10):
                db.execute('INSERT INTO tasks (id,test_id,variant,order_index,question_type,question_text,max_score) VALUES (?,?,?,?,?,?,?)',
                           (str(uuid.uuid4()), test_id, variant, order, 'number', 'Teacher-selected card', 1))
        _upgrade_graph_tasks(db, test_id, bank, '')
        _upgrade_graph_tasks(db, test_id, bank, '')
        for variant in ('1', '2'):
            self.assertEqual(db.execute('SELECT COUNT(*),SUM(max_score) FROM tasks WHERE variant=?', (variant,)).fetchone(), (10, 13))
            self.assertEqual(db.execute("SELECT order_index FROM tasks WHERE variant=? AND question_type='adjacency_matrix'", (variant,)).fetchone()[0], 10)
        db.close()

    def test_browser_matrix(self):
        from test_logic_ui import LogicBrowserTests
        LogicBrowserTests.setUpClass()
        try:
            harness = LogicBrowserTests()
            for directed in (False, True):
                task = next(graph_task(seed) for seed in range(100) if json.loads(graph_task(seed)['options'][0])['directed'] == directed)
                task['id'] = 'graph-task'
                for width in (1100, 375):
                    page = harness.make_page(width)
                    page.evaluate('task=>{window.task=task;window.saved={};document.getElementById("tasks-container").innerHTML=LogicTasks.render(task,{},a=>window.saved=a,"preview")}', task)
                    self.assertEqual(page.locator('.adjacency-table select').count(), 16)
                    self.assertEqual(page.locator('line[marker-end]').count(), len(json.loads(task['options'][0])['edges']) if directed else 0)
                    for row, values in task['answer_key'].items():
                        for col, value in enumerate(values):
                            page.locator(f'select[data-row="{row}"][data-col="{col}"]').select_option(str(value))
                    self.assertEqual(page.evaluate('LogicTasks.score(task,saved)'), 4)
                    self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
                    page.evaluate('document.getElementById("tasks-container").innerHTML=LogicTasks.render(task,saved,a=>window.saved=a,"preview")')
                    self.assertEqual(page.evaluate('LogicTasks.score(task,saved)'), 4)
                    page.close()
            page = harness.make_page(375)
            page.add_script_tag(content=(ROOT/'generator/static/js/student.js').read_text(encoding='utf-8'))
            safe = dict(graph_task(), id='student-graph', order_index=10)
            safe.pop('answer_key')
            page.evaluate('task=>{currentTasks=[task];renderTasks()}', safe)
            control = page.locator('.adjacency-table select').first
            control.select_option('1')
            self.assertEqual(page.evaluate("localDrafts['student-graph'].answer.A[0]"), '1')
            page.evaluate('renderTasks()')
            self.assertEqual(page.locator('.adjacency-table select').first.input_value(), '1')
            self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            page.close()
        finally:
            LogicBrowserTests.tearDownClass()


if __name__ == '__main__':
    unittest.main()
