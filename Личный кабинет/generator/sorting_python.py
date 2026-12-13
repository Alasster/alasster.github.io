"""Sorting task defaults; execution belongs to the shared browser Python studio."""
from python_fragments import default_rubric, grade_fragments, rubric_config


def grade_sorting(source, config):
    # Kept as an import-compatible name for stored tasks of the original type.
    return grade_fragments(source, config)


def sorting_task(variant):
    bubble = str(variant) == '1'
    initial = [7, 3, 9, 2, 6, 1] if bubble else [8, 4, 7, 1, 5, 2]
    algorithm = 'bubble' if bubble else 'selection'
    title = 'пузырьковой сортировки' if bubble else 'сортировки выбором'
    return dict(question_type='python_code',
                question_text=f'Дан список:\na = {initial}\nНапишите алгоритм {title} по возрастанию и выведите список командой print(a).',
                options=[f'a = {initial}\n'], categories=[], max_score=4, variant=str(variant),
                check_method='partial', tolerance=0, descriptor='',
                answer_key={'algorithm': algorithm, 'initial': initial, 'version': 2,
                            'rubric': default_rubric(algorithm)}, comment_explanation='')
