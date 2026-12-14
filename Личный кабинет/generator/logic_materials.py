"""Six-task logic assessment and safe evaluation of student-built circuits."""
import secrets
import copy
import json
import re
from itertools import permutations
from decimal import Decimal, ROUND_HALF_UP
from graph_materials import personalize_graphs


def apply_gate(op, x, y=0):
    return {'AND': lambda: x & y, 'OR': lambda: x | y, 'XOR': lambda: x ^ y,
            'NOT': lambda: 1 - x, 'IMP': lambda: (1 - x) | y,
            'EQ': lambda: int(x == y)}[op]()


def circuit_outputs(answer):
    """Validate a four-gate acyclic circuit with no disconnected gates."""
    if isinstance(answer, dict) and 'wires' in answer:
        answer = normalize_circuit(answer)
    if not isinstance(answer, dict) or not isinstance(answer.get('gates'), list) or len(answer['gates']) != 4:
        raise ValueError('Нужно ровно четыре элемента')
    gates = answer['gates']
    output = answer.get('output')
    used = set()
    def visit(ref):
        if ref in ('A', 'B'):
            return
        if ref not in ('g1', 'g2', 'g3', 'g4') or ref in used:
            if ref in used:
                return
            raise ValueError('Не выбран выход')
        used.add(ref)
        idx = int(ref[1:]) - 1
        gate = gates[idx]
        if not isinstance(gate, dict) or gate.get('op') not in ('NOT', 'AND', 'OR', 'XOR', 'IMP', 'EQ'):
            raise ValueError('Не выбран элемент')
        refs = [gate.get('a')] + ([] if gate['op'] == 'NOT' else [gate.get('b')])
        for source in refs:
            if source not in ('A', 'B') and source not in [f'g{i+1}' for i in range(idx)]:
                raise ValueError('Связь должна идти от входа или предыдущего элемента')
            visit(source)
    visit(output)
    if len(used) != 4:
        raise ValueError('Все четыре элемента должны участвовать в схеме')
    values = []
    for a, b in ((0, 0), (0, 1), (1, 0), (1, 1)):
        signals = {'A': a, 'B': b}
        for i, gate in enumerate(gates, 1):
            signals[f'g{i}'] = apply_gate(gate['op'], signals[gate['a']], signals.get(gate.get('b'), 0))
        values.append(signals[output])
    return values


def normalize_circuit(answer):
    gates = answer.get('gates', [])
    wires = answer.get('wires', [])
    if len(gates) != 4 or not isinstance(wires, list):
        raise ValueError('Нужно четыре элемента')
    by_id = {g['id']: g for g in gates}
    incoming = {w['to']: w['from'] for w in wires}
    if len(by_id) != 4 or len(incoming) != len(wires):
        raise ValueError('Повторное соединение')
    built, refs, visiting = [], {}, set()
    def visit(ref):
        if ref in ('A', 'B'): return ref
        if ref in refs: return refs[ref]
        if ref in visiting or ref not in by_id: raise ValueError('Петля или неизвестный элемент')
        visiting.add(ref)
        gate = by_id[ref]
        op = gate['op'].upper()
        a = visit(incoming[f'{ref}:0'])
        b = '' if op == 'NOT' else visit(incoming[f'{ref}:1'])
        built.append(dict(op=op,a=a,b=b))
        refs[ref] = f'g{len(built)}'
        visiting.remove(ref)
        return refs[ref]
    output = visit(incoming['Y:0'])
    if len(built) != 4: raise ValueError('Есть неиспользуемые элементы')
    return dict(gates=built,output=output)


def circuit_structure(answer):
    if 'wires' in answer: answer = normalize_circuit(answer)
    def visit(ref):
        if ref in ('A','B'): return ref
        gate=answer['gates'][int(ref[1:])-1]
        left=visit(gate['a'])
        if gate['op']=='NOT': return ('NOT',left)
        right=visit(gate['b'])
        children=[left,right]
        if gate['op'] in ('AND','OR','XOR','EQ'): children.sort(key=repr)
        return (gate['op'],*children)
    return visit(answer['output'])


def build_logic_assessment(scheme_score):
    # Every template has two variables and exactly four operations; reject trivial outputs.
    candidates = []
    for first in ('AND', 'OR', 'XOR'):
        for second in ('AND', 'OR', 'XOR'):
            for final in ('AND', 'OR', 'XOR'):
                gates = [dict(op=first, a='A', b='B'), dict(op='NOT', a='g1', b=''),
                         dict(op=second, a='A', b='B'), dict(op=final, a='g2', b='g3')]
                values = circuit_outputs(dict(gates=gates, output='g4'))
                if len(set(values)) == 2 and values not in ([0, 0, 1, 1], [0, 1, 0, 1], [1, 1, 0, 0], [1, 0, 1, 0]):
                    candidates.append((gates, values))
    gates, values = secrets.choice(candidates)
    symbols = dict(AND='∧', OR='∨', XOR='⊕')
    sub1 = f"A {symbols[gates[0]['op']]} B"
    sub2 = f"¬({sub1})"
    sub3 = f"A {symbols[gates[2]['op']]} B"
    expression = f"{sub2} {symbols[gates[3]['op']]} ({sub3})"
    rows = {}
    for a, b in ((0, 0), (0, 1), (1, 0), (1, 1)):
        v1 = apply_gate(gates[0]['op'], a, b)
        v3 = apply_gate(gates[2]['op'], a, b)
        rows[f'{a}{b}'] = [v1, 1-v1, v3, values[a*2+b]]
    def task(kind, text, key, score=1, options=None, categories=None, explanation=''):
        return dict(question_type=kind, question_text=text, answer_key=key, max_score=score,
                    options=options or [], categories=categories or [], variant='1',
                    descriptor=logic_rubric(kind, score),
                    check_method='partial' if kind == 'multi_choice' else 'all_or_nothing', comment_explanation=explanation)
    # Intermediate columns share half the points; the output column receives half.
    columns = [sub1, sub2, sub3, 'Y']
    table_key = rows
    return [
        task('single_choice', 'Выберите логическое высказывание — утверждение, которое может быть истинным или ложным.', 'Число 12 делится на 3.',
             options=['Откройте тетрадь!', 'Который сейчас час?', 'Число 12 делится на 3.', 'Решите пример.', 'Ура!']),
        task('multi_choice', 'Выберите все выражения, равные 1 при A = 1, B = 0.', ['A ∨ B', 'A ⊕ B'],
             options=['A ∧ B', 'A ∨ B', 'A ⊕ B', 'A → B', 'A ↔ B']),
        task('matching', 'Сопоставьте логическую операцию и условие истинности.',
             {'И (∧)': 'Оба входа равны 1', 'ИЛИ (∨)': 'Хотя бы один вход равен 1', 'XOR (⊕)': 'Входы различны', 'НЕ (¬)': 'Единственный вход равен 0', 'Импликация (→)': 'Ложна только при первом входе 1 и втором 0', 'Эквивалентность (↔)': 'Входы одинаковы'}),
        task('group_classification', 'Распределите восемь обозначений по логическим операциям. A̅ означает черту над переменной A.',
             {'∧': 'Конъюнкция', '&': 'Конъюнкция', '·': 'Конъюнкция', '∨': 'Дизъюнкция', '|': 'Дизъюнкция', '+': 'Дизъюнкция', '¬': 'Инверсия', 'A̅': 'Инверсия'},
             options=['∧', '&', '·', '∨', '|', '+', '¬', 'A̅'], categories=['Конъюнкция', 'Дизъюнкция', 'Инверсия']),
        task('truth_table', f'Заполните таблицу истинности для Y = {expression}.\nS1 = {sub1}; S2 = {sub2}; S3 = {sub3}. В выражении две переменные и четыре логические операции. Баллы за каждый столбец начисляются пропорционально числу верных ячеек: S1, S2, S3 — до 0,5 балла; Y — до 1,5 балла.',
             table_key, 3, options=columns, explanation='Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y.'),
        task('logic_circuit', f'Постройте логическую схему для того же выражения: Y = {expression}.\nИспользуйте ровно четыре элемента. Выберите операции, соедините входы элементов и укажите выход Y. Все элементы должны участвовать в схеме.',
             dict(outputs=values, gates=gates, output='g4'), scheme_score, options=[expression],
             explanation=f"S1 = {sub1}; S2 = ¬S1; S3 = {sub3}; Y = S2 {symbols[gates[3]['op']]} S3. " + logic_rubric('logic_circuit', scheme_score)),
    ]


def logic_rubric(kind, maximum):
    return {
        'single_choice': 'За верный ответ — полный балл.',
        'multi_choice': 'Доля балла = (верные отметки − лишние отметки) / число верных вариантов; минимум 0. Пропущенный вариант не отменяет верные отметки.',
        'matching': 'Баллы пропорциональны числу верных пар.',
        'group_classification': 'Баллы пропорциональны числу верно распределённых обозначений.',
        'truth_table': 'S1, S2, S3 — по 1/6 максимума; Y — 1/2 максимума. Каждый столбец оценивается по доле верных ячеек. Итог округляется до сотых.',
        'logic_circuit': f'По {maximum / 4:g} балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется.',
    }.get(kind, '')


def partial_circuit(answer):
    """Keep unfinished gates for local grading; never evaluate invalid signals."""
    if not isinstance(answer, dict) or not isinstance(answer.get('gates'), list) or len(answer['gates']) > 4:
        raise ValueError('Invalid circuit')
    gates = copy.deepcopy(answer['gates'])
    if any(not isinstance(g, dict) for g in gates):
        raise ValueError('Invalid gate')
    output = answer.get('output')
    if 'wires' in answer:
        ids = {g['id']: f'g{i+1}' for i, g in enumerate(gates)}
        incoming = {w['to']: w['from'] for w in answer['wires']}
        if len(ids) != len(gates) or len(incoming) != len(answer['wires']):
            raise ValueError('Duplicate gate or wire')
        def source(port):
            ref = incoming.get(port)
            return ids.get(ref, ref)
        output = source('Y:0')
        gates = [dict(op=str(g.get('op', '')).upper(), a=source(f"{g['id']}:0"), b=source(f"{g['id']}:1")) for g in gates]
    return dict(gates=gates + [{} for _ in range(4-len(gates))], output=output)


def score_logic(kind, answer, key, max_score):
    if kind == 'truth_table':
        if not isinstance(answer, dict) or not isinstance(key, dict) or not key:
            return 0.0
        width = len(next(iter(key.values())))
        weights = [0.5, 0.5, 0.5, 1.5] if width == 4 else [1]*width
        correct = 0
        for col in range(width):
            correct += weights[col] * sum(
                isinstance(answer.get(row), list) and len(answer[row]) > col
                and str(answer[row][col]) == str(expected[col])
                for row, expected in key.items()) / len(key)
        return float(Decimal(str(max_score * correct / sum(weights))).quantize(Decimal('.01'), rounding=ROUND_HALF_UP))
    if kind == 'logic_circuit':
        try:
            circuit_outputs(key)
            answer = partial_circuit(answer)
            if 'wires' in key:
                key = normalize_circuit(key)
            # Gate IDs/order are arbitrary. Match local operations and connections,
            # without penalizing a downstream gate again for an upstream mistake.
            best = 0
            for order in permutations(range(4)):
                refs = {f'g{i+1}': f'g{j+1}' for i, j in enumerate(order)}
                correct = 0
                for i, j in enumerate(order):
                    actual, expected = answer['gates'][i], key['gates'][j]
                    if actual.get('op') != expected['op']:
                        continue
                    if (answer['output'] == f'g{i+1}') != (key['output'] == f'g{j+1}'):
                        continue
                    fields = ('a',) if expected['op'] == 'NOT' else ('a', 'b')
                    inputs = [refs.get(actual.get(f), actual.get(f)) for f in fields]
                    wanted = [expected[f] for f in fields]
                    if any(ref not in ('A', 'B', 'g1', 'g2', 'g3', 'g4') for ref in inputs):
                        continue
                    if expected['op'] in ('AND', 'OR', 'XOR', 'EQ'):
                        inputs.sort()
                        wanted.sort()
                    correct += inputs == wanted
                best = max(best, correct)
            return round(max_score * best / 4, 2)
        except (ValueError, TypeError, KeyError, IndexError):
            return 0.0
    return 0.0


async def tasks_for_attempt(db, attempt_id, tasks, create=False):
    """Persist the student's own expression; overlay it for every grading/review path."""
    tasks = json.loads(tasks) if isinstance(tasks, str) else copy.deepcopy(tasks)
    tasks = personalize_graphs(attempt_id, tasks)
    pair = [t for t in tasks if t.get('question_type') in ('truth_table', 'logic_circuit')]
    if not pair:
        return tasks
    row = await (await db.execute('SELECT tasks_json FROM logic_attempt_tasks WHERE attempt_id = ?', (attempt_id,))).fetchone()
    if not row and create:
        generated = build_logic_assessment(3)
        by_kind = {t['question_type']: t for t in generated[4:]}
        answered = await (await db.execute('SELECT task_id FROM student_answers WHERE attempt_id = ? AND answer_json IS NOT NULL', (attempt_id,))).fetchall()
        started_pair = {r['task_id'] for r in answered} & {t['id'] for t in pair}
        overrides = []
        for task in pair:
            replacement = copy.deepcopy(task if started_pair else by_kind[task['question_type']])
            replacement.update(id=task['id'], variant=task.get('variant','1'), order_index=task.get('order_index'), max_score=task.get('max_score',3))
            overrides.append(replacement)
        await db.execute('INSERT OR IGNORE INTO logic_attempt_tasks (attempt_id, tasks_json) VALUES (?, ?)', (attempt_id,json.dumps(overrides,ensure_ascii=False)))
        await db.commit()
        row = await (await db.execute('SELECT tasks_json FROM logic_attempt_tasks WHERE attempt_id = ?', (attempt_id,))).fetchone()
    if row:
        overrides = {t['id']:t for t in json.loads(row['tasks_json'])}
        revised=[]
        for task in tasks:
            saved=overrides.get(task['id'])
            if not saved:
                revised.append(task)
                continue
            circuit=next((t for t in overrides.values() if t['question_type']=='logic_circuit' and t.get('variant','1')==saved.get('variant','1')),None)
            expression=(circuit.get('options') or [None])[0] if circuit else None
            if not expression and circuit:
                match=re.search(r'Y\s*=\s*([^\n.]+)',circuit.get('question_text',''))
                expression=match.group(1) if match else None
            current_circuit=next((t for t in tasks if t['question_type']=='logic_circuit' and t.get('variant','1')==task.get('variant','1')),None)
            old_expression=(current_circuit.get('options') or [None])[0] if current_circuit else None
            substitutions={}
            if old_expression and expression: substitutions[old_expression]=expression
            if task['question_type']=='truth_table':
                substitutions.update({old:new for old,new in zip(task.get('options',[]),saved.get('options',[])) if old and old!='Y' and old!=new})
            text=task['question_text']
            if substitutions:
                pattern='|'.join(re.escape(s) for s in sorted(substitutions,key=len,reverse=True))
                text=re.sub(pattern,lambda m:substitutions[m.group()],text)
            # Personalization owns the expression and key, never the teacher's condition.
            revised.append({**task,'options':saved.get('options',[]),'answer_key':saved.get('answer_key'),
                            'question_text':text,'logic_expression':expression,
                            'comment_explanation':saved.get('comment_explanation',task.get('comment_explanation',''))})
        tasks=revised
    # Old launch snapshots retain their original questions and personalized keys.
    # Apply the corrected rubric to this six-task bank on every grading path.
    if len(tasks) == 6 and {t.get('question_type') for t in tasks} == {
            'single_choice', 'multi_choice', 'matching', 'group_classification',
            'truth_table', 'logic_circuit'}:
        for task in tasks:
            task['descriptor'] = logic_rubric(task['question_type'], float(task.get('max_score', 1)))
            if task['question_type'] == 'truth_table':
                task['question_text'] = task.get('question_text', '').replace(
                    'За полностью верные столбцы S1, S2, S3 — по 0,5 балла; за Y — 1,5 балла.',
                    'Баллы за столбцы начисляются пропорционально числу верных ячеек: S1, S2, S3 — до 0,5 балла; Y — до 1,5 балла.')
            if task['question_type'] == 'multi_choice':
                task['check_method'] = 'partial'
    return tasks
