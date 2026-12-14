"""Idempotent, transactional correction of submitted grade-9 Q2 logic work.

Every replaced grade is backed up in logic_score_audit in the same transaction.
Answers, attempt state, launch snapshots and manual marks are never changed.
"""
import json
from datetime import datetime, timezone

from evaluator import evaluate_answer
from logic_materials import tasks_for_attempt

VERSION = 'logic-partial-2026-12-14-v1'
KINDS = {'single_choice', 'multi_choice', 'matching', 'group_classification',
         'truth_table', 'logic_circuit'}


async def regrade_logic(db):
    await db.execute('''CREATE TABLE IF NOT EXISTS logic_score_audit (
        version TEXT NOT NULL, answer_id TEXT NOT NULL, attempt_id TEXT NOT NULL,
        old_row_json TEXT NOT NULL, new_auto_score REAL NOT NULL,
        changed_at TEXT NOT NULL, PRIMARY KEY(version, answer_id))''')
    await db.commit()
    counts = dict(attempts=0, answers=0, changed=0)
    await db.execute('BEGIN IMMEDIATE')
    try:
        attempts = await (await db.execute('''
            SELECT sa.id, sa.variant, l.snapshot_tasks_json
            FROM student_attempts sa JOIN launches l ON l.id=sa.launch_id
            JOIN tests t ON t.id=l.test_id
            WHERE t.grade_level='9' AND t.quarter=2 AND t.exam_type='СОР'
              AND sa.status IN ('submitted','time_expired')
              AND EXISTS (SELECT 1 FROM student_answers a WHERE a.attempt_id=sa.id
                  AND NOT EXISTS (SELECT 1 FROM logic_score_audit x
                      WHERE x.answer_id=a.id AND x.version=?))
        ''', (VERSION,))).fetchall()
        for attempt in attempts:
            tasks = json.loads(attempt['snapshot_tasks_json'])
            if len(tasks) != 6 or {t.get('question_type') for t in tasks} != KINDS:
                continue
            tasks = await tasks_for_attempt(db, attempt['id'], tasks)
            variant = str(attempt['variant'] or '1')
            by_id = {t['id']:t for t in tasks if str(t.get('variant') or '1') in (variant, 'all', '1,2')}
            answers = await (await db.execute('''SELECT a.* FROM student_answers a
                WHERE a.attempt_id=? AND NOT EXISTS (SELECT 1 FROM logic_score_audit x
                    WHERE x.answer_id=a.id AND x.version=?)''', (attempt['id'], VERSION))).fetchall()
            touched = False
            for row in answers:
                task = by_id.get(row['task_id'])
                if not task:
                    continue
                answer = json.loads(row['answer_json']) if row['answer_json'] else None
                score, graded = evaluate_answer(task['question_type'], answer, task.get('answer_key'),
                    float(task.get('max_score', 1)), task.get('check_method', 'exact'), float(task.get('tolerance') or 0))
                if not graded:
                    continue
                now = datetime.now(timezone.utc).isoformat()
                await db.execute('INSERT INTO logic_score_audit VALUES (?,?,?,?,?,?)',
                    (VERSION, row['id'], attempt['id'], json.dumps(dict(row), ensure_ascii=False), score, now))
                final = row['manual_score'] if row['manual_score'] is not None else score
                if row['auto_score'] != score or row['final_score'] != final or not row['is_graded']:
                    await db.execute('''UPDATE student_answers SET auto_score=?,
                        final_score=COALESCE(manual_score,?), is_graded=1, updated_at=? WHERE id=?''',
                        (score, score, now, row['id']))
                    counts['changed'] += 1
                counts['answers'] += 1
                touched = True
            counts['attempts'] += int(touched)
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return counts


Q2_PARTIAL_VERSION = 'q2-partial-2026-12-14-v3'
Q2_PARTIAL_KINDS = {'multi_choice', 'ordering', 'truth_table', 'logic_circuit'}


async def regrade_q2_partial(db):
    """Idempotent partial-credit regrade for Q2 multi_choice and ordering across all grades."""
    counts = dict(attempts=0, answers=0, changed=0)
    await db.execute('BEGIN IMMEDIATE')
    try:
        attempts = await (await db.execute('''
            SELECT sa.id, sa.variant, l.snapshot_tasks_json
            FROM student_attempts sa JOIN launches l ON l.id=sa.launch_id
            JOIN tests t ON t.id=l.test_id
            WHERE t.quarter=2
              AND sa.status IN ('submitted','time_expired')
              AND EXISTS (SELECT 1 FROM student_answers a WHERE a.attempt_id=sa.id
                  AND NOT EXISTS (SELECT 1 FROM logic_score_audit x
                      WHERE x.answer_id=a.id AND x.version=?))
        ''', (Q2_PARTIAL_VERSION,))).fetchall()
        for attempt in attempts:
            tasks = json.loads(attempt['snapshot_tasks_json'] or '[]')
            tasks = await tasks_for_attempt(db, attempt['id'], tasks)
            variant = str(attempt['variant'] or '1')
            by_id = {t['id']: t for t in tasks if str(t.get('variant') or '1') in (variant, 'all', '1,2')}
            answers = await (await db.execute('''SELECT a.* FROM student_answers a
                WHERE a.attempt_id=? AND NOT EXISTS (SELECT 1 FROM logic_score_audit x
                    WHERE x.answer_id=a.id AND x.version=?)''', (attempt['id'], Q2_PARTIAL_VERSION))).fetchall()
            touched = False
            for row in answers:
                task = by_id.get(row['task_id'])
                if not task or task.get('question_type') not in Q2_PARTIAL_KINDS:
                    continue
                answer = json.loads(row['answer_json']) if row['answer_json'] else None
                score, graded = evaluate_answer(
                    task['question_type'], answer, task.get('answer_key'),
                    float(task.get('max_score', 1)), 'partial', float(task.get('tolerance') or 0)
                )
                if not graded:
                    continue
                now = datetime.now(timezone.utc).isoformat()
                await db.execute('INSERT INTO logic_score_audit VALUES (?,?,?,?,?,?)',
                    (Q2_PARTIAL_VERSION, row['id'], attempt['id'], json.dumps(dict(row), ensure_ascii=False), score, now))
                final = row['manual_score'] if row['manual_score'] is not None else score
                if row['auto_score'] != score or row['final_score'] != final or not row['is_graded']:
                    await db.execute('''UPDATE student_answers SET auto_score=?,
                        final_score=COALESCE(manual_score,?), is_graded=1, updated_at=? WHERE id=?''',
                        (score, score, now, row['id']))
                    counts['changed'] += 1
                counts['answers'] += 1
                touched = True
            counts['attempts'] += int(touched)
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return counts
