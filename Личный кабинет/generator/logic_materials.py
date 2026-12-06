"""Six-task logic assessment and safe evaluation of student-built circuits."""
import secrets


def apply_gate(op, x, y=0):
    return {'AND': lambda: x & y, 'OR': lambda: x | y, 'XOR': lambda: x ^ y,
            'NOT': lambda: 1 - x, 'IMP': lambda: (1 - x) | y,
            'EQ': lambda: int(x == y)}[op]()


def circuit_outputs(answer):
    """Validate a four-gate acyclic circuit with no disconnected gates."""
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
                    descriptor='Логические операции. ' + ('По 1 баллу за каждый полностью верный столбец S1, S2 и Y.' if kind == 'truth_table' else 'Правильно выполняет задание.'),
                    check_method='all_or_nothing', comment_explanation=explanation)
    # Three scored columns: two intermediate signals and Y. Four operations still appear in the expression.
    columns = [sub1, sub2, 'Y']
    table_key = {row: [v[0], v[1], v[3]] for row, v in rows.items()}
    return [
        task('single_choice', 'Какая операция равна 1 только тогда, когда оба входа равны 1?', 'Конъюнкция (И)',
             options=['Конъюнкция (И)', 'Дизъюнкция (ИЛИ)', 'Инверсия (НЕ)', 'Исключающее ИЛИ (XOR)', 'Импликация (→)']),
        task('multi_choice', 'Выберите все выражения, равные 1 при A = 1, B = 0.', ['A ∨ B', 'A ⊕ B'],
             options=['A ∧ B', 'A ∨ B', 'A ⊕ B', 'A → B', 'A ↔ B']),
        task('matching', 'Сопоставьте логическую операцию и условие истинности.',
             {'И': 'Оба входа равны 1', 'ИЛИ': 'Хотя бы один вход равен 1', 'XOR': 'Входы различны', 'НЕ': 'Единственный вход равен 0'}),
        task('group_classification', 'Распределите операции по числу операндов.',
             {'НЕ': 'Один операнд', 'И': 'Два операнда', 'ИЛИ': 'Два операнда', 'XOR': 'Два операнда', 'Импликация': 'Два операнда'},
             options=['И', 'НЕ', 'ИЛИ', 'XOR', 'Импликация'], categories=['Один операнд', 'Два операнда']),
        task('truth_table', f'Заполните таблицу истинности для Y = {expression}.\nS1 = {sub1}; S2 = {sub2}. В выражении две переменные и четыре логические операции. За каждый полностью верный столбец S1, S2 и Y — 1 балл.',
             table_key, 3, options=columns, explanation='Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y.'),
        task('logic_circuit', f'Постройте логическую схему для того же выражения: Y = {expression}.\nИспользуйте ровно четыре элемента. Выберите операции, соедините входы элементов и укажите выход Y. Все элементы должны участвовать в схеме.',
             dict(outputs=values, gates=gates, output='g4'), scheme_score,
             explanation=f"S1 = {sub1}; S2 = ¬S1; S3 = {sub3}; Y = S2 {symbols[gates[3]['op']]} S3. За полностью верную схему из четырёх связанных элементов — {scheme_score} балла."),
    ]


def score_logic(kind, answer, key, max_score):
    if kind == 'truth_table':
        if not isinstance(answer, dict) or not isinstance(key, dict) or not key:
            return 0.0
        width = len(next(iter(key.values())))
        correct = 0
        for col in range(width):
            if all(isinstance(answer.get(row), list) and len(answer[row]) == width
                   and str(answer[row][col]) == str(expected[col]) for row, expected in key.items()):
                correct += 1
        return round(max_score * correct / width, 2)
    if kind == 'logic_circuit':
        try:
            return float(max_score) if circuit_outputs(answer) == key['outputs'] else 0.0
        except (ValueError, TypeError, KeyError, IndexError):
            return 0.0
    return 0.0
