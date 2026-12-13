"""Add the separate grade 10 EMN quarter card without modifying existing tests."""
import uuid
from datetime import datetime, timezone

from materials.soch_10emn_q2 import build_bank
from sorting_python import sorting_task
from python_fragments import rubric_config


def upgrade_fragment_rubrics(db, test_id):
    import json
    updates = []
    rows = db.execute("SELECT id,question_text,answer_key_json,descriptor,comment_explanation FROM tasks WHERE test_id=? AND question_type='python_code'", (test_id,)).fetchall()
    old_restriction = '\nИспользуйте циклы for или while, if, индексы и обмен элементов. Пишите алгоритм прямо под списком, без функций и import. Готовые sort(), sorted() и min() запрещены.'
    for task_id, question, raw_key, descriptor, explanation in rows:
        key = json.loads(raw_key or '{}')
        if not isinstance(key, dict) or key.get('version') == 2 or 'rubric' in key:
            continue
        revised = rubric_config(key)
        if not revised:
            continue
        question = question.split('\n\nКритерии (4 балла):', 1)[0].replace(old_restriction, '')
        if descriptor and descriptor.startswith(('Повторные проходы — 1 балл;', 'Последовательная обработка неотсортированной части — 1 балл;')):
            descriptor = ''
        if explanation == 'Автопроверка выполняет программу на нескольких списках и проверяет действия выбранного алгоритма.':
            explanation = ''
        updates.append((json.dumps(revised, ensure_ascii=False), question, descriptor, explanation, task_id, raw_key))
    if updates:
        db.executemany('UPDATE tasks SET answer_key_json=?,question_text=?,descriptor=?,comment_explanation=? WHERE id=? AND answer_key_json=?', updates)
    return len(updates)


def bank_status(db, teacher_id):
    test_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'alasster:soch:q2:2026:{teacher_id}:10emn'))
    rows = db.execute("SELECT variant,COUNT(*),SUM(max_score),SUM(CASE WHEN question_type='python_code' THEN 1 ELSE 0 END),SUM(CASE WHEN question_type='python_code' AND json_extract(answer_key_json,'$.version')=2 THEN 1 ELSE 0 END) FROM tasks WHERE test_id=? GROUP BY variant", (test_id,)).fetchall()
    return {str(variant): dict(task_count=count, max_score=score, python_tasks=python_count, fragment_tasks=fragments)
            for variant, count, score, python_count, fragments in rows}


def upgrade_sorting_tasks(db, test_id, teacher_id, now):
    """Append only to the teacher's 16-card variants; never replace their cards."""
    from import_q2_sor import _task_record
    marker = 'soch-q2-10emn-python-v1'
    db.execute('CREATE TABLE IF NOT EXISTS authored_material_imports (name TEXT NOT NULL, teacher_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (name, teacher_id))')
    if db.execute('SELECT name FROM authored_material_imports WHERE name=? AND teacher_id=?', (marker, teacher_id)).fetchone():
        return []
    rows = db.execute('SELECT id, variant, order_index, question_type FROM tasks WHERE test_id=?', (test_id,)).fetchall()
    records = []
    ready = 0
    for variant in ('1', '2'):
        current = [r for r in rows if str(r[1]) == variant]
        if any(r[3] == 'python_code' for r in current):
            ready += 1
            continue
        if len(current) != 16:
            continue
        task = sorting_task(variant)
        task['order_index'] = max(r[2] for r in current) + 1
        task_id = str(uuid.uuid5(uuid.UUID(test_id), 'python-sorting-' + variant))
        records.append(_task_record(test_id, task, now, task_id))
        ready += 1
    if records:
        columns = list(records[0])
        db.executemany(f'INSERT INTO tasks ({", ".join(columns)}) VALUES ({", ".join("?" for _ in columns)})',
                       [tuple(record[c] for c in columns) for record in records])
        db.execute('UPDATE tests SET updated_at=? WHERE id=?', (now, test_id))
    if ready == 2:
        db.execute('INSERT INTO authored_material_imports (name,teacher_id,created_at) VALUES (?,?,?)', (marker, teacher_id, now))
    return [(test_id, f'added {len(records)} Python sorting tasks')] if records else []


def import_bank(db, teacher_id):
    from import_q2_sor import _task_record, insert

    bank = build_bank()
    test_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'alasster:soch:q2:2026:{teacher_id}:10emn'))
    now = datetime.now(timezone.utc).isoformat()
    try:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT id FROM tests WHERE id=?', (test_id,)).fetchone():
            upgrades = upgrade_sorting_tasks(db, test_id, teacher_id, now)
            converted = upgrade_fragment_rubrics(db, test_id)
            if converted:
                upgrades.append((test_id, f'updated {converted} private fragment rubrics'))
            db.commit()
            return upgrades  # Preserve all later teacher edits, including the title.
        if not db.execute('SELECT id FROM teachers WHERE id=?', (teacher_id,)).fetchone():
            raise ValueError('An existing teacher is required')
        fields = ('title', 'exam_type', 'subject', 'grade_level', 'quarter', 'variant',
                  'duration_minutes', 'section', 'instructions', 'learning_objectives', 'assessment_criteria')
        record = {key: bank[key] for key in fields}
        import json
        record.update(id=test_id, teacher_id=teacher_id, has_variants=1,
                      class_letters_json=json.dumps(bank['class_letters'], ensure_ascii=False),
                      created_at=now, updated_at=now, is_archived=0)
        insert(db, 'tests', record)
        records = [_task_record(test_id, task, now) for task in bank['tasks']]
        columns = list(records[0])
        db.executemany(
            f'INSERT INTO tasks ({", ".join(columns)}) VALUES ({", ".join("?" for _ in columns)})',
            [tuple(record[column] for column in columns) for record in records],
        )
        assert db.execute('SELECT COUNT(*) FROM tasks WHERE test_id=?', (test_id,)).fetchone()[0] == 60
        db.commit()
        return [(test_id, 'created: SOCh, 30 tasks per variant, 40 points per variant')]
    except Exception:
        db.rollback()
        raise
