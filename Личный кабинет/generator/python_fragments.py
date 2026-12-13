"""Award configured points for Python AST fragments, without executing pupil code."""
import ast
import builtins
import collections
import copy
import io
import math
import textwrap
import tokenize

RESERVED = set(dir(builtins))


def default_rubric(algorithm='bubble'):
    if algorithm == 'selection':
        return [
            dict(label='Внешний цикл', code='for i in range(len(a) - 1):', points=1,
                 alternatives=['for i in range(len(a)):', 'while i < len(a) - 1:']),
            dict(label='Начальный индекс минимума и просмотр оставшейся части',
                 code='m = i\nfor j in range(i + 1, len(a)):', points=1,
                 alternatives=['m = i\nj = i + 1\nwhile j < len(a):']),
            dict(label='Сравнение и обновление индекса минимума', code='if a[j] < a[m]:\n    m = j', points=1,
                 alternatives=['if a[m] > a[j]:\n    m = j', 'if a[j] <= a[m]:\n    m = j', 'if a[m] >= a[j]:\n    m = j']),
            dict(label='Обмен текущего элемента с минимумом', code='a[i], a[m] = a[m], a[i]', points=1),
        ]
    return [
        dict(label='Внешний цикл', code='for i in range(len(a) - 1):', points=1,
             alternatives=['for i in range(len(a)):', 'for i in range(1, len(a)):', 'while i < len(a) - 1:']),
        dict(label='Внутренний цикл', code='for j in range(len(a) - i - 1):', points=1,
             alternatives=['for j in range(len(a) - 1):', 'for j in range(len(a) - i):', 'while j < len(a) - i - 1:', 'while j < len(a) - 1:']),
        dict(label='Сравнение соседних элементов', code='if a[j] > a[j + 1]:', points=1,
             alternatives=['if a[j + 1] < a[j]:', 'if a[j] >= a[j + 1]:', 'if a[j + 1] <= a[j]:']),
        dict(label='Обмен соседних элементов', code='a[j], a[j + 1] = a[j + 1], a[j]', points=1),
    ]


def rubric_config(config):
    if not isinstance(config, dict):
        return None
    if isinstance(config.get('rubric'), list):
        return config
    if config.get('algorithm') in ('bubble', 'selection'):
        return {**config, 'version': 2, 'rubric': default_rubric(config['algorithm'])}
    return None


def parse_fragment(code):
    code = textwrap.dedent(code).strip()
    # A teacher may enter a loop/condition header without a dummy body.
    if code.endswith(':'):
        last = code.splitlines()[-1]
        indent = len(last) - len(last.lstrip())
        code += '\n' + ' ' * (indent + 4) + 'pass'
    tree = ast.parse(code)
    if not tree.body:
        raise ValueError('empty fragment')
    return tree


def dump(node):
    node = copy.deepcopy(node)
    for child in ast.walk(node):
        if hasattr(child, 'ctx'):
            child.ctx = ast.Load()
    return ast.dump(node, include_attributes=False)


def program_trees(source):
    try:
        return [ast.parse(source)]
    except (SyntaxError, ValueError):
        pass
    # Keep valid fragments even when another statement has a syntax error.
    # Never recover apparent code from comments or multiline string literals.
    lines = source.splitlines()
    excluded = set()
    try:
        for token in tokenize.generate_tokens(io.StringIO(source).readline):
            if token.type == tokenize.STRING and token.start[0] != token.end[0]:
                excluded.update(range(token.start[0] - 1, token.end[0]))
    except tokenize.TokenError as exc:
        if 'multi-line string' in str(exc):
            excluded.update(range(exc.args[1][0] - 1, len(lines)))
    except (IndentationError, SyntaxError):
        pass
    trees = []
    for start in range(min(len(lines), 500)):
        if start in excluded or not lines[start].strip() or lines[start].lstrip().startswith('#'):
            continue
        for size in (1, 2, 3, 4, 6, 8):
            if any(i in excluded for i in range(start, min(start + size, len(lines)))):
                break
            fragment = '\n'.join(lines[start:start + size])
            try:
                trees.append(ast.increment_lineno(parse_fragment(fragment), start))
            except (SyntaxError, ValueError):
                continue
    return trees


class Normalize(ast.NodeTransformer):
    def __init__(self, aliases=None):
        self.aliases = aliases or {}

    def visit_Name(self, node):
        if isinstance(node.ctx, ast.Load) and node.id in self.aliases:
            return copy.deepcopy(self.aliases[node.id])
        return node

    def visit_BinOp(self, node):
        node = self.generic_visit(node)
        if not isinstance(node.op, (ast.Add, ast.Sub)):
            return node
        if not any(isinstance(part, ast.Call) and isinstance(part.func, ast.Name) and part.func.id == 'len' for part in ast.walk(node)):
            return node
        terms = []
        def flatten(part, sign=1):
            if isinstance(part, ast.BinOp) and isinstance(part.op, (ast.Add, ast.Sub)):
                flatten(part.left, sign)
                flatten(part.right, sign if isinstance(part.op, ast.Add) else -sign)
            else:
                terms.append((sign, part))
        flatten(node)
        numbers = sum(sign * part.value for sign, part in terms if isinstance(part, ast.Constant) and type(part.value) is int)
        terms = [(sign, part) for sign, part in terms if not (isinstance(part, ast.Constant) and type(part.value) is int)]
        terms.sort(key=lambda item: (type(item[1]).__name__, item[0]))
        if numbers or not terms:
            terms.append((1, ast.Constant(numbers)))
        sign, result = terms[0]
        if sign < 0:
            result = ast.UnaryOp(ast.USub(), result)
        for sign, part in terms[1:]:
            result = ast.BinOp(result, ast.Add() if sign > 0 else ast.Sub(), part)
        return result


def aliases_for(trees):
    writes = collections.Counter()
    possible = {}
    for tree in trees:
        for node in ast.walk(tree):
            if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
                writes[node.id] += 1
            if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
                value = node.value
                if isinstance(value, ast.Call) and isinstance(value.func, ast.Name) and value.func.id == 'len':
                    possible[node.targets[0].id] = value
    return {name: value for name, value in possible.items() if writes[name] == 1}


def body_lists(tree):
    for node in ast.walk(tree):
        for _name, value in ast.iter_fields(node):
            if isinstance(value, list) and value and all(isinstance(x, ast.stmt) for x in value):
                yield value


def swaps_from_temporaries(tree):
    for body in body_lists(tree):
        for first, second, third in zip(body, body[1:], body[2:]):
            if not all(isinstance(n, ast.Assign) and len(n.targets) == 1 for n in (first, second, third)):
                continue
            temp, left, right = first.targets[0], second.targets[0], third.targets[0]
            if (isinstance(temp, ast.Name) and isinstance(left, ast.Subscript) and isinstance(right, ast.Subscript)
                    and isinstance(third.value, ast.Name) and third.value.id == temp.id
                    and dump(first.value) == dump(left) and dump(second.value) == dump(right)):
                swap = ast.Assign(targets=[ast.Tuple(elts=[left, right], ctx=ast.Store())],
                                  value=ast.Tuple(elts=[copy.deepcopy(right), copy.deepcopy(left)], ctx=ast.Load()))
                swap._fragment_lines = [getattr(n, 'lineno', 0) for n in (first, second, third)]
                yield ast.copy_location(swap, first)


def reversed_swap(node):
    if not isinstance(node, ast.Assign) or len(node.targets) != 1:
        return None
    target, value = node.targets[0], node.value
    if not isinstance(target, (ast.Tuple, ast.List)) or not isinstance(value, (ast.Tuple, ast.List)) or len(target.elts) != 2 or len(value.elts) != 2:
        return None
    if dump(target.elts[0]) != dump(value.elts[1]) or dump(target.elts[1]) != dump(value.elts[0]):
        return None
    swap = ast.Assign(targets=[ast.Tuple(elts=list(reversed(target.elts)), ctx=ast.Store())],
                      value=ast.Tuple(elts=list(reversed(value.elts)), ctx=ast.Load()))
    swap._fragment_lines = getattr(node, '_fragment_lines', [getattr(node, 'lineno', 0)])
    return ast.copy_location(swap, node)


class Matcher:
    def __init__(self):
        self.remaining = 150000

    def same(self, pattern, actual, names):
        self.remaining -= 1
        if self.remaining < 0:
            raise ValueError('fragment comparison limit')
        if isinstance(pattern, ast.Name) and isinstance(actual, ast.Name):
            if pattern.id == '_':
                return True
            if pattern.id in names:
                return names[pattern.id] == actual.id
            if actual.id in names.values():
                return False
            names[pattern.id] = actual.id
            return True
        if type(pattern) is not type(actual):
            return False
        if isinstance(pattern, ast.AST):
            if isinstance(pattern, ast.Call) and isinstance(pattern.func, ast.Name) and isinstance(actual.func, ast.Name):
                if (pattern.func.id in RESERVED or actual.func.id in RESERVED) and pattern.func.id != actual.func.id:
                    return False
            for field, value in ast.iter_fields(pattern):
                if field in ('ctx', 'type_comment'):
                    continue
                if field == 'body' and isinstance(value, list) and len(value) == 1 and isinstance(value[0], ast.Pass):
                    continue
                if (isinstance(pattern, (ast.FunctionDef, ast.AsyncFunctionDef)) and field == 'name') or (isinstance(pattern, ast.arg) and field == 'arg'):
                    if not self.same(ast.Name(id=value), ast.Name(id=getattr(actual, field)), names):
                        return False
                    continue
                if not self.same(value, getattr(actual, field, None), names):
                    return False
            return True
        if isinstance(pattern, list):
            return len(pattern) == len(actual) and all(self.same(p, a, names) for p, a in zip(pattern, actual))
        return pattern == actual

    def find(self, fragment, trees):
        expected = fragment.body
        for tree in trees:
            if len(expected) == 1:
                candidates = list(ast.walk(tree)) + list(swaps_from_temporaries(tree))
                candidates += [reverse for node in candidates if (reverse := reversed_swap(node)) is not None]
                for candidate in candidates:
                    if self.same(expected[0], candidate, {}):
                        return candidate
            else:
                for body in body_lists(tree):
                    for index in range(len(body) - len(expected) + 1):
                        if self.same(expected, body[index:index + len(expected)], {}):
                            return body[index:index + len(expected)]
        return None

    def contains(self, fragment, trees):
        return self.find(fragment, trees) is not None


def analyze_fragments(source, config):
    result = {'score': 0.0, 'is_graded': False, 'criteria': []}
    if not isinstance(source, str):
        result['is_graded'] = True
        return result
    config = rubric_config(config)
    if not config or not config.get('rubric') or len(config['rubric']) > 32:
        return result
    if len(source) > 12000:
        return result
    try:
        trees = program_trees(source)
        if sum(sum(1 for _ in ast.walk(t)) for t in trees) > 15000:
            return result
        raw_trees = trees
        aliases = aliases_for(raw_trees)
        normalized_trees = [Normalize(aliases).visit(copy.deepcopy(t)) for t in raw_trees]
        trees = normalized_trees + raw_trees
        reference = config.get('reference_code') or ''
        reference_aliases = {}
        result['full_match'] = False
        if isinstance(reference, str) and reference.strip() and len(reference) <= 12000:
            try:
                reference_tree = ast.parse(reference)
                reference_aliases = aliases_for([reference_tree])
                normalized_reference = Normalize(reference_aliases).visit(copy.deepcopy(reference_tree))
                full_matcher = Matcher()
                result['full_match'] = any(full_matcher.same(pattern, candidate, {})
                    for pattern in (normalized_reference, reference_tree) for candidate in trees)
            except (SyntaxError, ValueError, RecursionError):
                pass
        matcher = Matcher()
        score = 0.0
        for index, rule in enumerate(config['rubric']):
            points = float(rule.get('points', 0))
            if not math.isfinite(points) or not 0 < points <= 100:
                return result
            alternatives = rule.get('alternatives') or []
            if not isinstance(alternatives, list):
                return result
            variants = [rule.get('code', '')] + alternatives
            if len(variants) > 12:
                return result
            found = None
            for code in variants:
                if not isinstance(code, str) or not code.strip() or len(code) > 8000:
                    return result
                original_pattern = parse_fragment(code)
                for pattern in (Normalize(reference_aliases).visit(copy.deepcopy(original_pattern)), original_pattern):
                    candidate = matcher.find(pattern, trees)
                    if candidate is not None and found is None:
                        found = candidate
            matched = found is not None
            if matched:
                score += points
            nodes = found if isinstance(found, list) else ([found] if matched else [])
            lines = sorted({line for node in nodes for line in getattr(node, '_fragment_lines', [getattr(node, 'lineno', 0)])} - {0})
            result['criteria'].append(dict(label=rule.get('label') or f'Фрагмент {index + 1}',
                code=rule.get('code', ''), points=points, awarded=points if matched else 0,
                matched=matched, lines=lines))
        result.update(score=round(score, 2), is_graded=True)
        return result
    except (SyntaxError, ValueError, TypeError, KeyError, AttributeError, RecursionError, OverflowError):
        return {'score': 0.0, 'is_graded': False, 'criteria': []}


def grade_fragments(source, config):
    result = analyze_fragments(source, config)
    return result['score'], result['is_graded']
