"""Four-vertex adjacency matrices, stable per attempt."""
import hashlib
import json
import random

LABELS = 'ABCD'
TEXT = 'Заполните матрицу смежности графа. Строка — откуда идёт связь, столбец — куда. Введите 1, если есть ребро (дуга), иначе 0. Граф без петель: на диагонали 0. Для неориентированного графа заполните обе симметричные ячейки.'
DESCRIPTOR = '4 балла: по 1 баллу за каждую полностью верную строку из четырёх ячеек, включая диагональ. Незаполненная или ошибочная ячейка лишает балла только за её строку.'


def graph_task(seed='template', variant='1'):
    rng = random.Random(int.from_bytes(hashlib.sha256(str(seed).encode()).digest(), 'big'))
    directed = rng.choice([True, False])
    pairs = [(a, b) for a in range(4) for b in range(a + 1, 4)]
    order = list(range(4))
    rng.shuffle(order)
    edges = [tuple(sorted((order[i], order[rng.randrange(i)]))) for i in range(1, 4)]
    edges += rng.sample([pair for pair in pairs if pair not in edges], rng.randint(1, 2))
    if directed:
        edges = [(b, a) if rng.choice([True, False]) else (a, b) for a, b in edges]
    matrix = {a: [0]*4 for a in LABELS}
    for a, b in edges:
        matrix[LABELS[a]][b] = 1
        if not directed:
            matrix[LABELS[b]][a] = 1
    return dict(question_type='adjacency_matrix', question_text=TEXT,
                options=[json.dumps(dict(directed=directed, edges=edges))],
                categories=[], answer_key=matrix, variant=variant, max_score=4,
                check_method='partial', tolerance=0, descriptor=DESCRIPTOR,
                comment_explanation=DESCRIPTOR)


def personalize_graphs(attempt_id, tasks):
    for task in tasks:
        if task.get('question_type') == 'adjacency_matrix':
            generated = graph_task(f"{attempt_id}:{task['id']}", task.get('variant', '1'))
            task.update(options=generated['options'], answer_key=generated['answer_key'])
    return tasks


def score_matrix(answer, key, maximum):
    if not isinstance(answer, dict) or not isinstance(key, dict):
        return 0.0
    rows = sum(isinstance(answer.get(row), list) and len(answer[row]) == 4
               and all(str(answer[row][col]) == str(key[row][col]) for col in range(4))
               for row in LABELS)
    return round(float(maximum)*rows/4, 2)
