"""Bounded interpreter for classroom sorting programs. Never executes host Python.

Only explicit AST operations below are supported; no imports, attributes, files,
network, eval, functions or access to interpreter internals.
"""
import ast
import random
import time


class ProgramError(Exception):
    pass


class BreakLoop(Exception):
    pass


class ContinueLoop(Exception):
    pass


class SortingRunner:
    def __init__(self, initial=None):
        self.initial = None if initial is None else list(initial)
        self.env = {'a': list(initial)} if initial is not None else {}
        self.root = self.env.get('a')
        self.baseline = list(initial) if initial is not None else None
        self.assigned_a = False
        self.output = []
        self.steps = 0
        self.deadline = time.monotonic() + 0.3
        self.loops = []
        self.max_depth = 0
        self.outer_iterations = 0
        self.comparisons = []
        self.swaps = []
        self.minimum_updates = 0
        self.conditions = []
        self.printed_lists = []

    def tick(self, node):
        self.steps += 1
        if self.steps > 30000 or time.monotonic() > self.deadline:
            raise ProgramError('Превышен лимит выполнения. Проверьте условия циклов.')
        self.line = getattr(node, 'lineno', 1)

    def bounded(self, value):
        if isinstance(value, int) and abs(value) > 10**12:
            raise ProgramError('Слишком большое число.')
        if isinstance(value, (list, tuple, str, range)) and len(value) > 256:
            raise ProgramError('Слишком большой список или строка.')
        return value

    def expression(self, node):
        self.tick(node)
        if isinstance(node, ast.Constant) and type(node.value) in (int, bool, str, type(None)):
            return self.bounded(node.value)
        if isinstance(node, ast.Name):
            if node.id not in self.env:
                raise ProgramError(f'Переменная {node.id} ещё не определена.')
            return self.env[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            if len(node.elts) > 256:
                raise ProgramError('В списке допускается не больше 256 элементов.')
            values = [self.expression(x) for x in node.elts]
            if any(type(x) not in (int, bool) for x in values):
                raise ProgramError('В этом задании используйте плоские списки целых чисел.')
            return values if isinstance(node, ast.List) else tuple(values)
        if isinstance(node, ast.Subscript):
            obj, index = self.expression(node.value), self.expression(node.slice)
            if not isinstance(obj, (list, tuple, str, range)) or not isinstance(index, (int, slice)):
                raise ProgramError('Проверьте список и индекс элемента.')
            return self.bounded(obj[index])
        if isinstance(node, ast.Slice):
            return slice(*(self.expression(x) if x is not None else None for x in (node.lower, node.upper, node.step)))
        if isinstance(node, ast.UnaryOp):
            value = self.expression(node.operand)
            if isinstance(node.op, ast.Not):
                return not value
            if type(value) not in (int, bool):
                raise ProgramError('Для знака + или - требуется число.')
            if isinstance(node.op, ast.USub):
                return self.bounded(-value)
            if isinstance(node.op, ast.UAdd):
                return value
        if isinstance(node, ast.BinOp):
            left, right = self.expression(node.left), self.expression(node.right)
            if type(left) not in (int, bool) or type(right) not in (int, bool):
                raise ProgramError('В арифметических выражениях используйте целые числа.')
            operations = {ast.Add: lambda: left + right, ast.Sub: lambda: left - right,
                          ast.Mult: lambda: left * right, ast.FloorDiv: lambda: left // right,
                          ast.Mod: lambda: left % right}
            if type(node.op) in operations:
                return self.bounded(operations[type(node.op)]())
        if isinstance(node, ast.BoolOp):
            value = None
            for part in node.values:
                value = self.expression(part)
                if isinstance(node.op, ast.And) and not value:
                    break
                if isinstance(node.op, ast.Or) and value:
                    break
            return value
        if isinstance(node, ast.Compare):
            left_node = node.left
            left = self.expression(left_node)
            for op, right_node in zip(node.ops, node.comparators):
                right = self.expression(right_node)
                operations = {ast.Lt: lambda: left < right, ast.Gt: lambda: left > right,
                              ast.LtE: lambda: left <= right, ast.GtE: lambda: left >= right,
                              ast.Eq: lambda: left == right, ast.NotEq: lambda: left != right}
                if type(op) not in operations:
                    raise ProgramError('Используйте сравнения <, >, <=, >=, == или !=.')
                result = operations[type(op)]()
                indexes = []
                for operand in (left_node, right_node):
                    if isinstance(operand, ast.Subscript) and self.expression(operand.value) is self.root:
                        index = self.expression(operand.slice)
                        if type(index) is int:
                            indexes.append(index % len(self.root))
                if len(indexes) == 2:
                    self.comparisons.append((indexes[0], indexes[1], left, right, len(self.loops)))
                if not result:
                    return False
                left_node, left = right_node, right
            return True
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            name = node.func.id
            if name not in ('range', 'len', 'print', 'abs', 'enumerate'):
                raise ProgramError('Готовые сортировки и поиск минимума запрещены. Используйте циклы и индексы.')
            values = []
            for arg in node.args:
                if isinstance(arg, ast.Starred) and name == 'print':
                    values.extend(self.expression(arg.value))
                else:
                    values.append(self.expression(arg))
            if name == 'range':
                return self.bounded(range(*values))
            if name == 'len' and len(values) == 1:
                return len(values[0])
            if name == 'abs' and len(values) == 1 and type(values[0]) is int:
                return self.bounded(abs(values[0]))
            if name == 'enumerate' and len(values) == 1 and isinstance(values[0], (list, tuple, range)):
                return list(enumerate(values[0]))
            if name == 'print':
                self.printed_lists.extend(list(v) for v in values if isinstance(v, list))
                if all(type(v) is int for v in values):
                    self.printed_lists.append(list(values))
                line = ' '.join(str(v) for v in values)
                if sum(map(len, self.output)) + len(line) > 8000:
                    raise ProgramError('Слишком много вывода. Уберите print из внутреннего цикла.')
                self.output.append(line)
                return None
        raise ProgramError('Здесь поддерживаются целые числа, списки, индексы, for/while, if, обмен, len, range и print. Пишите алгоритм прямо под списком, без import и функций.')

    def assign(self, target, value, value_node=None):
        if isinstance(target, ast.Name):
            if target.id.startswith('__'):
                raise ProgramError('Это имя переменной недоступно.')
            if target.id == 'a' and not self.assigned_a:
                self.assigned_a = True
                if self.initial is not None:
                    value = list(self.initial)
                if not isinstance(value, list) or any(type(x) is not int for x in value):
                    raise ProgramError('a должен быть списком целых чисел.')
                self.root = value
                self.baseline = list(value)
            # Observe an index selected after comparing two elements, not a variable name.
            if isinstance(value_node, ast.Name) and type(value) is int:
                for i, j, left, right, _depth in self.conditions:
                    if (value == i and left < right) or (value == j and right < left):
                        self.minimum_updates += 1
                        break
            self.env[target.id] = self.bounded(value)
            return
        if isinstance(target, (ast.Tuple, ast.List)):
            if not isinstance(value, (tuple, list)) or len(target.elts) != len(value):
                raise ProgramError('Количество переменных и значений при обмене не совпадает.')
            for part, item in zip(target.elts, value):
                self.assign(part, item)
            return
        if isinstance(target, ast.Subscript):
            obj, index = self.expression(target.value), self.expression(target.slice)
            if not isinstance(obj, list) or type(index) is not int or type(value) is not int:
                raise ProgramError('Меняйте отдельные элементы списка по целочисленному индексу.')
            obj[index] = self.bounded(value)
            if obj is self.root:
                before = self.baseline
                changed = [i for i, (a, b) in enumerate(zip(before, obj)) if a != b]
                if len(changed) == 2:
                    i, j = changed
                    if before[i] == obj[j] and before[j] == obj[i]:
                        self.swaps.append((i, j, list(before), len(self.loops)))
                        self.baseline = list(obj)
            return
        raise ProgramError('Неподдерживаемое присваивание.')

    def block(self, statements):
        for node in statements:
            self.tick(node)
            if isinstance(node, ast.Assign):
                value = self.expression(node.value)
                for target in node.targets:
                    self.assign(target, value, node.value)
            elif isinstance(node, ast.AugAssign) and isinstance(node.op, (ast.Add, ast.Sub)):
                value = self.expression(node.target)
                right = self.expression(node.value)
                if type(value) is not int or type(right) is not int:
                    raise ProgramError('Счётчики должны быть целыми числами.')
                self.assign(node.target, self.bounded(value + right if isinstance(node.op, ast.Add) else value - right))
            elif isinstance(node, ast.Expr):
                self.expression(node.value)
            elif isinstance(node, ast.If):
                start = len(self.comparisons)
                truth = self.expression(node.test)
                previous = self.conditions
                self.conditions = self.comparisons[start:] if truth else []
                try:
                    self.block(node.body if truth else node.orelse)
                finally:
                    self.conditions = previous
            elif isinstance(node, (ast.For, ast.While)):
                iterator = None
                if isinstance(node, ast.For):
                    values = self.expression(node.iter)
                    if not isinstance(values, (list, tuple, range)):
                        raise ProgramError('В for используйте range или список.')
                    iterator = iter(values)
                self.loops.append(id(node))
                broken = False
                try:
                    while True:
                        self.tick(node)
                        if iterator is not None:
                            try:
                                value = next(iterator)
                            except StopIteration:
                                break
                            self.assign(node.target, value)
                        elif not self.expression(node.test):
                            break
                        self.max_depth = max(self.max_depth, len(self.loops))
                        if len(self.loops) == 1:
                            self.outer_iterations += 1
                        try:
                            self.block(node.body)
                        except ContinueLoop:
                            continue
                        except BreakLoop:
                            broken = True
                            break
                finally:
                    self.loops.pop()
                if not broken:
                    self.block(node.orelse)
            elif isinstance(node, ast.Break) and self.loops:
                raise BreakLoop()
            elif isinstance(node, ast.Continue) and self.loops:
                raise ContinueLoop()
            elif not isinstance(node, ast.Pass):
                raise ProgramError('Используйте циклы for/while, if и присваивания; функции и import в этом задании не нужны.')

    def run(self, source):
        error = None
        try:
            if not isinstance(source, str) or len(source) > 12000:
                raise ProgramError('Код должен содержать не больше 12 000 символов.')
            tree = ast.parse(source)
            if sum(1 for _ in ast.walk(tree)) > 2500:
                raise ProgramError('Программа слишком большая.')
            self.block(tree.body)
        except SyntaxError as exc:
            error = f'Строка {exc.lineno}: синтаксическая ошибка. Проверьте двоеточия и отступы.'
        except ProgramError as exc:
            error = f'Строка {getattr(self, "line", 1)}: {exc}'
        except IndexError:
            error = f'Строка {getattr(self, "line", 1)}: индекс выходит за границы списка.'
        except (TypeError, ValueError, ZeroDivisionError, OverflowError, RecursionError):
            error = f'Строка {getattr(self, "line", 1)}: проверьте типы данных, индексы и арифметические операции.'
        return {'output': '\n'.join(self.output), 'error': error}


def grade_sorting(source, config):
    if not isinstance(source, str) or not isinstance(config, dict):
        return 0.0, True
    algorithm = config.get('algorithm')
    if algorithm not in ('bubble', 'selection'):
        return 0.0, False
    initial = config.get('initial')
    if not isinstance(initial, list) or len(initial) > 64 or any(type(x) is not int or abs(x) > 1000000 for x in initial):
        return 0.0, False
    # Server-only tests differ from the visible list and from one another.
    rng = random.Random(17319)
    cases = [initial, [6, 5, 4, 3, 2, 1], [-7, 13, -7, 0, 4, 2],
             [1, 2, 3, 4], [5, 5, 5], [42], [], rng.sample(range(-40, 50), 8)]
    results = []
    for initial in cases:
        runner = SortingRunner(initial)
        report = runner.run(source)
        if report['error']:
            return 0.0, True
        results.append((runner, report, sorted(initial)))
    # Syntax/resource/unsupported-operation errors are not a valid submission.
    if any(report['error'] for _, report, _ in results):
        return 0.0, True
    substantial = [r for r, _report, expected in results if len(set(expected)) > 2]
    passes = all(r.max_depth >= 2 for r in substantial) and results[1][0].outer_iterations >= 5
    if algorithm == 'bubble':
        comparisons = all(r.comparisons and all(abs(i - j) == 1 for i, j, _a, _b, _d in r.comparisons) for r in substantial)
        exchanges = all(r.swaps and all(j == i + 1 and before[i] > before[j] for i, j, before, _d in r.swaps)
                        for r in substantial if r.initial != sorted(r.initial))
    else:
        comparisons = all(r.minimum_updates > 0 for r in substantial if r.initial != sorted(r.initial))
        exchanges = all(r.swaps and all(before[j] == min(before[i:]) and depth == 1 for i, j, before, depth in r.swaps)
                        for r in substantial if r.initial != sorted(r.initial))
    correct = all(r.env.get('a') == expected and expected in r.printed_lists for r, _report, expected in results)
    return float(sum((passes, comparisons, exchanges, correct))), True


def sorting_task(variant):
    bubble = str(variant) == '1'
    initial = [7, 3, 9, 2, 6, 1] if bubble else [8, 4, 7, 1, 5, 2]
    algorithm = 'bubble' if bubble else 'selection'
    title = 'пузырьковой сортировки' if bubble else 'сортировки выбором'
    rubric = ('Повторные проходы — 1 балл; сравнение соседних элементов — 1 балл; обмен соседей при нарушении порядка — 1 балл; правильная сортировка и вывод на проверочных списках — 1 балл.' if bubble else
              'Последовательная обработка неотсортированной части — 1 балл; поиск индекса минимального элемента — 1 балл; обмен минимума с текущим элементом после поиска — 1 балл; правильная сортировка и вывод на проверочных списках — 1 балл.')
    return dict(question_type='python_code',
                question_text=f'Дан список:\na = {initial}\nНапишите алгоритм {title} по возрастанию и выведите список командой print(a).\nИспользуйте циклы for или while, if, индексы и обмен элементов. Пишите алгоритм прямо под списком, без функций и import. Готовые sort(), sorted() и min() запрещены.\n\nКритерии (4 балла): {rubric}',
                options=[f'a = {initial}\n'], categories=[], max_score=4, variant=str(variant),
                check_method='partial', tolerance=0, descriptor=rubric,
                answer_key={'algorithm': algorithm, 'initial': initial, 'version': 1},
                comment_explanation='Автопроверка выполняет программу на нескольких списках и проверяет действия выбранного алгоритма.')
