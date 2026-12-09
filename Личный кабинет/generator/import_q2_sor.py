"""Save the three authored banks as ordinary editable test/task records.

Run in the generator's configured server environment:
    python import_q2_sor.py --teacher-id <existing teacher id>
An omitted teacher id is accepted only when exactly one teacher exists.
Existing imports (including teacher edits) are never overwritten.
No launches are created. The teacher selects 10 points before launching.
"""
import argparse
import json
import os
import sqlite3
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
SLUGS = ('10ogn', '10emn', '11')
IMPORT_NAME = 'sor-q2-2026-v4-graph-add'
REVISION_NAME = 'sor-q2-2026-v5-grade11-options-and-paths'


def load_banks():
    banks = []
    for slug in SLUGS:
        bank = json.loads((BASE / 'materials' / f'sor_{slug}_q2.json').read_text(encoding='utf-8'))
        tasks = bank['tasks']
        v1 = [t for t in tasks if str(t.get('variant', '1')) == '1']
        v2 = [t for t in tasks if str(t.get('variant', '1')) == '2']
        assert len(v1) == 20 and len(v2) == 20 and bank['duration_minutes'] == 20, (slug, len(v1), len(v2))
        assert len({t['question_type'] for t in v1}) >= 8
        assert len({t['question_type'] for t in v2}) >= 8
        selected = bank['recommended_task_numbers']
        assert len(selected) == len(set(selected))
        assert sum(v1[i - 1]['max_score'] for i in selected) == bank['target_score'] == 10
        assert sum(v2[i - 1]['max_score'] for i in selected) == bank['target_score'] == 10
        for source in bank['source_files']:
            assert (BASE.parent.parent / source).is_file(), source
        banks.append((slug, bank))
    return banks


def _insert_task(db, test_id, task, now, task_id=None):
    record = {k: task[k] for k in ('order_index', 'question_text', 'question_type',
              'max_score', 'descriptor', 'check_method', 'tolerance',
              'comment_explanation', 'variant')}
    for field in ('options', 'categories', 'answer_key'):
        record[field + '_json'] = json.dumps(task[field], ensure_ascii=False)
    record.update(id=task_id or str(uuid.uuid5(uuid.UUID(test_id), str(task['order_index']))),
                  test_id=test_id, created_at=now)
    insert(db, 'tasks', record)


def import_banks(db, teacher_id=None, *, once=False):
    banks = load_banks()
    teachers = db.execute('SELECT id FROM teachers').fetchall()
    ids = [r[0] for r in teachers]
    if teacher_id is None and len(ids) == 1:
        teacher_id = ids[0]
    if teacher_id not in ids:
        raise ValueError('Укажите существующего учителя через --teacher-id; пустая база не подходит.')
    now = datetime.now(timezone.utc).isoformat()
    results = []
    try:
        db.execute('BEGIN IMMEDIATE')
        if once:
            db.execute('CREATE TABLE IF NOT EXISTS authored_material_imports (name TEXT NOT NULL, teacher_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (name, teacher_id))')
            if not db.execute('SELECT name FROM authored_material_imports WHERE name = ? AND teacher_id = ?', (REVISION_NAME, teacher_id)).fetchone():
                test_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'alasster:sor:q2:2026:{teacher_id}:11'))
                _upgrade_requested_tasks(db, test_id, dict(banks)['11'])
                db.execute('INSERT INTO authored_material_imports (name, teacher_id, created_at) VALUES (?, ?, ?)', (REVISION_NAME, teacher_id, now))
            if db.execute('SELECT name FROM authored_material_imports WHERE name = ? AND teacher_id = ?', (IMPORT_NAME, teacher_id)).fetchone():
                db.commit()
                return []
        for slug, bank in banks:
            test_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'alasster:sor:q2:2026:{teacher_id}:{slug}'))
            exists = db.execute('SELECT id FROM tests WHERE id = ?', (test_id,)).fetchone()
            if exists:
                if slug == '11':
                    _upgrade_requested_tasks(db, test_id, bank)
                if once:
                    if slug == '11':
                        _upgrade_graph_tasks(db, test_id, bank, now)
                    continue
                db.execute(
                    'UPDATE tests SET title = ?, variant = ?, has_variants = ?, class_letters_json = ?, instructions = ?, updated_at = ? WHERE id = ?',
                    (
                        bank['title'],
                        bank['variant'],
                        int(bool(bank['has_variants'])),
                        json.dumps(bank['class_letters'], ensure_ascii=False),
                        bank['instructions'],
                        now,
                        test_id,
                    ),
                )
                v2_count = db.execute("SELECT COUNT(*) FROM tasks WHERE test_id = ? AND variant = '2'", (test_id,)).fetchone()[0]
                if v2_count == 0:
                    added = 0
                    for task in bank['tasks']:
                        if str(task.get('variant', '1')) != '2':
                            continue
                        task_id = str(uuid.uuid5(uuid.UUID(test_id), str(task['order_index'])))
                        if db.execute('SELECT id FROM tasks WHERE id = ?', (task_id,)).fetchone():
                            continue
                        _insert_task(db, test_id, task, now)
                        added += 1
                    results.append((test_id, f'updated title + added {added} v2 tasks'))
                else:
                    results.append((test_id, f'updated metadata (v2 already has {v2_count} tasks)'))
                if slug == '11':
                    _upgrade_graph_tasks(db, test_id, bank, now)
                continue
            fields = ['title', 'exam_type', 'subject', 'grade_level', 'quarter', 'variant',
                      'has_variants', 'duration_minutes', 'section', 'instructions',
                      'learning_objectives', 'assessment_criteria']
            record = {k: bank[k] for k in fields}
            record['has_variants'] = int(bool(record['has_variants']))
            record.update(id=test_id, teacher_id=teacher_id,
                          class_letters_json=json.dumps(bank['class_letters'], ensure_ascii=False),
                          created_at=now, updated_at=now, is_archived=0)
            insert(db, 'tests', record)
            for task in bank['tasks']:
                _insert_task(db, test_id, task, now)
            count = db.execute('SELECT COUNT(*) FROM tasks WHERE test_id = ?', (test_id,)).fetchone()[0]
            assert count == 40
            results.append((test_id, 'created: 40 tasks (20 v1 + 20 v2)'))
        if once:
            db.execute('INSERT INTO authored_material_imports (name, teacher_id, created_at) VALUES (?, ?, ?)', (IMPORT_NAME, teacher_id, now))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return results


def insert(db, table, record):
    db.execute(f'INSERT INTO {table} ({", ".join(record)}) VALUES ({", ".join("?" for _ in record)})', tuple(record.values()))


def _upgrade_requested_tasks(db, test_id, bank):
    """Update only unchanged authored cards, preserving selection, order and edits."""
    previous = json.loads((BASE / 'materials' / 'sor_11_q2_previous_tasks.json').read_text(encoding='utf-8'))
    current = {task['order_index']: task for task in bank['tasks']}
    fields = ('question_type', 'question_text', 'max_score', 'descriptor',
              'check_method', 'tolerance', 'comment_explanation', 'variant',
              'options', 'categories', 'answer_key')
    columns = [field + '_json' if field in ('options', 'categories', 'answer_key') else field for field in fields]
    for old in previous:
        rows = db.execute(f'SELECT id, {", ".join(columns)} FROM tasks WHERE test_id=? AND variant=? AND question_text=?',
                          (test_id, old['variant'], old['question_text'])).fetchall()
        for row in rows:
            values = [json.loads(value) if column.endswith('_json') else value
                      for column, value in zip(columns, row[1:])]
            if values != [old[field] for field in fields]:
                continue
            new = current[old['order_index']]
            changed = [field for field in fields if old[field] != new[field]]
            update_columns = [field + '_json' if field in ('options', 'categories', 'answer_key') else field for field in changed]
            update_values = [json.dumps(new[field], ensure_ascii=False) if column.endswith('_json') else new[field]
                             for field, column in zip(changed, update_columns)]
            db.execute(f'UPDATE tasks SET {", ".join(column + "=?" for column in update_columns)} WHERE id=?',
                       (*update_values, row[0]))


def _upgrade_graph_tasks(db, test_id, bank, now):
    """Ensure a graph in both variants, including teacher-trimmed nine-task banks."""
    for task in bank['tasks']:
        if task['question_type'] != 'adjacency_matrix':
            continue
        if db.execute('SELECT id FROM tasks WHERE test_id=? AND variant=? AND question_type=?',
                      (test_id, task['variant'], 'adjacency_matrix')).fetchone():
            continue
        task_id = str(uuid.uuid5(uuid.UUID(test_id), str(task['order_index'])))
        row = db.execute('SELECT question_type, question_text FROM tasks WHERE id=?', (task_id,)).fetchone()
        if row and row[0] == 'group_classification' and row[1] in (
                'Выберите тип графа по смыслу связи.',
                'Распределите модели по типу связи.'):
            db.execute('UPDATE tasks SET question_type=?, question_text=?, options_json=?, answer_key_json=?, max_score=?, descriptor=?, check_method=?, comment_explanation=?, categories_json=? WHERE id=?',
                       (task['question_type'], task['question_text'], json.dumps(task['options']),
                        json.dumps(task['answer_key']), task['max_score'], task['descriptor'],
                        task['check_method'], task['comment_explanation'], '[]', task_id))
        else:
            # The authored slot may have been deleted or edited during selection.
            # Append without replacing any of the teacher's remaining cards.
            last = db.execute('SELECT MAX(order_index) FROM tasks WHERE test_id=? AND variant=?',
                              (test_id, task['variant'])).fetchone()[0]
            added = dict(task, order_index=(last or 0) + 1)
            added_id = str(uuid.uuid5(uuid.UUID(test_id), 'adjacency-matrix-' + task['variant']))
            _insert_task(db, test_id, added, now, task_id=added_id)


def import_owner_banks(owner_username):
    """One-time server migration using the cabinet's existing legacy-owner mapping."""
    sys.path.insert(0, str(BASE.parent))
    if os.environ.get('TURSO_GENERATOR_URL'):
        from cloud_db import Connection
        db = Connection('GENERATOR')
    else:
        path = Path(os.environ.get('BAGALAU_DB_DIR', str(BASE / 'data'))) / 'bagalau.sqlite3'
        db = sqlite3.connect(path.resolve().as_uri() + '?mode=rw', uri=True)
        db.execute('PRAGMA foreign_keys=ON')
    try:
        owner = db.execute('SELECT id FROM teachers WHERE lower(username) = lower(?)', (owner_username,)).fetchone()
        if owner is None:
            # Same legacy teacher assignment as server.get_generator_teacher.
            owner = db.execute("SELECT id FROM teachers WHERE id NOT LIKE 'cabinet_%' ORDER BY created_at, id LIMIT 1").fetchone()
        if owner is None:
            return None  # Never create an account or assign materials to another user.
        return import_banks(db, owner[0], once=True)
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--teacher-id')
    parser.add_argument('--db', type=Path, help='Explicit existing SQLite database (otherwise server configuration)')
    parser.add_argument('--check', action='store_true', help='Validate authored files without accessing a database')
    args = parser.parse_args()
    if args.check:
        for slug, bank in load_banks():
            print(slug, len(bank['tasks']), 'tasks; 20 minutes; recommended selection: 10 points')
        return
    sys.path.insert(0, str(BASE.parent))
    if args.db is None and os.environ.get('TURSO_GENERATOR_URL'):
        from cloud_db import Connection
        db = Connection('GENERATOR')
    else:
        path = args.db or Path(os.environ.get('BAGALAU_DB_DIR', str(BASE / 'data'))) / 'bagalau.sqlite3'
        db = sqlite3.connect(path.resolve().as_uri() + '?mode=rw', uri=True)
        db.execute('PRAGMA foreign_keys=ON')
    try:
        for item in import_banks(db, args.teacher_id):
            print(*item)
    finally:
        db.close()


if __name__ == '__main__':
    main()
