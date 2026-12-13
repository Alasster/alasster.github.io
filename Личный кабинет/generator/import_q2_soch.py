"""Add the separate grade 10 EMN quarter card without modifying existing tests."""
import uuid
from datetime import datetime, timezone

from materials.soch_10emn_q2 import build_bank


def import_bank(db, teacher_id):
    from import_q2_sor import _task_record, insert

    bank = build_bank()
    test_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'alasster:soch:q2:2026:{teacher_id}:10emn'))
    now = datetime.now(timezone.utc).isoformat()
    try:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT id FROM tests WHERE id=?', (test_id,)).fetchone():
            db.commit()
            return []  # Preserve all later teacher edits, including the title.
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
