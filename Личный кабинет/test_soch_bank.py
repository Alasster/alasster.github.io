import contextlib
import io
from pathlib import Path
import sqlite3
import sys
import subprocess
import unittest

sys.path.insert(0, str(Path(__file__).parent / 'generator'))
from evaluator import evaluate_answer
from import_q2_soch import import_bank
from materials.soch_10emn_q2 import build_bank


class QuarterBankTests(unittest.TestCase):
    def test_dependencies_loaded_before_bootstrap_path_is_removed(self):
        generator = str(Path(__file__).parent / 'generator')
        code = '''
import sys
sys.path.insert(0, sys.argv[1])
import import_q2_sor
sys.path.remove(sys.argv[1])
assert 'import_q2_soch' in sys.modules
assert 'materials.soch_10emn_q2' in sys.modules
assert len(import_q2_sor.import_quarter_bank.__globals__['build_bank']()['tasks']) == 60
'''
        subprocess.run([sys.executable, '-B', '-c', code, generator], check=True)

    def test_variants_and_scoring(self):
        bank = build_bank()
        for variant in ('1', '2'):
            tasks = [t for t in bank['tasks'] if t['variant'] == variant]
            self.assertEqual(len(tasks), 30)
            self.assertEqual(sum(t['max_score'] for t in tasks), 40)
            self.assertEqual(sum(t['max_score'] for t in tasks[:15]), 20)
            self.assertEqual(len({t['question_type'] for t in tasks}), 10)
            self.assertEqual(sum(t['question_type'] == 'text_manual' for t in tasks), 5)
            for task in tasks:
                kind, key = task['question_type'], task['answer_key']
                if kind in ('single_choice', 'multi_choice', 'dropdown'):
                    self.assertEqual(len(set(task['options'])), 5)
                    for answer in key if isinstance(key, list) else [key]:
                        self.assertIn(answer, task['options'])
                score, graded = evaluate_answer(kind, key, key, task['max_score'], task['check_method'])
                if kind == 'text_manual':
                    self.assertFalse(graded)
                else:
                    self.assertTrue(graded)
                    self.assertEqual(score, task['max_score'])
                if kind in ('matching', 'group_classification'):
                    half = dict(list(key.items())[:2])
                    self.assertEqual(evaluate_answer(kind, half, key, 2, 'partial')[0], 1)
                if kind == 'multi_choice':
                    wrong = next(x for x in task['options'] if x not in key)
                    self.assertEqual(evaluate_answer(kind, key + [wrong], key, 1, 'all_or_nothing')[0], 0)

    def test_python_traces(self):
        for task in build_bank()['tasks']:
            text = task['question_text']
            if task['question_type'] == 'number' and '\nprint(' in text:
                lines = text.splitlines()
                start = next(i for i, line in enumerate(lines) if line.startswith(('def ', 'a = ')))
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    exec('\n'.join(lines[start:]), {})
                self.assertEqual(float(output.getvalue()), task['answer_key'])
            if task['question_type'] == 'short_text' and '\nitems =' in text:
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    exec(text[text.index('items ='):], {})
                self.assertEqual(output.getvalue().strip(), task['answer_key'])

    def test_reference_programs(self):
        tasks = build_bank()['tasks']
        for offset in (0, 30):
            namespace = {}
            exec(tasks[offset + 14]['answer_key'], namespace)
            func = namespace['total' if offset == 0 else 'count']
            self.assertEqual(func([]), 0)
            self.assertEqual(func([2, -3, 8]), 7 if offset == 0 else 3)
            items = [('B', 5), ('C', 3), ('A', 5)]
            namespace = {'items': list(items)}
            exec(tasks[offset + 29]['answer_key'], namespace)
            expected = [('A', 5), ('B', 5), ('C', 3)] if offset == 0 else [('C', 3), ('A', 5), ('B', 5)]
            self.assertEqual(namespace['result'], expected)
            self.assertEqual(namespace['items'], items)

    def test_import_preserves_existing_cards_and_teacher_edits(self):
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE teachers (id TEXT PRIMARY KEY)')
        db.execute("INSERT INTO teachers VALUES ('teacher')")
        db.execute('CREATE TABLE tests (id TEXT PRIMARY KEY, teacher_id TEXT, title TEXT, exam_type TEXT, subject TEXT, grade_level TEXT, quarter INTEGER, variant TEXT, has_variants INTEGER, duration_minutes INTEGER, section TEXT, instructions TEXT, learning_objectives TEXT, assessment_criteria TEXT, class_letters_json TEXT, created_at TEXT, updated_at TEXT, is_archived INTEGER)')
        db.execute('CREATE TABLE tasks (id TEXT PRIMARY KEY, test_id TEXT, order_index INTEGER, question_text TEXT, question_type TEXT, max_score REAL, descriptor TEXT, check_method TEXT, tolerance REAL, comment_explanation TEXT, variant TEXT, options_json TEXT, categories_json TEXT, answer_key_json TEXT, created_at TEXT)')
        db.execute("INSERT INTO tests (id,title) VALUES ('existing','Existing teacher title')")
        db.commit()
        result = import_bank(db, 'teacher')
        self.assertEqual(len(result), 1)
        test_id = result[0][0]
        self.assertEqual(db.execute('SELECT COUNT(*) FROM tasks WHERE test_id=?', (test_id,)).fetchone()[0], 60)
        self.assertEqual(db.execute("SELECT title FROM tests WHERE id='existing'").fetchone()[0], 'Existing teacher title')
        db.execute("UPDATE tests SET title='Teacher renamed' WHERE id=?", (test_id,))
        db.execute('DELETE FROM tasks WHERE test_id=? AND order_index=1', (test_id,))
        db.commit()
        self.assertEqual(import_bank(db, 'teacher'), [])
        self.assertEqual(db.execute('SELECT title FROM tests WHERE id=?', (test_id,)).fetchone()[0], 'Teacher renamed')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM tasks WHERE test_id=?', (test_id,)).fetchone()[0], 59)
        db.close()


if __name__ == '__main__':
    unittest.main()
