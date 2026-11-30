"""Cooperative browser frames without changing the saved source or line numbers."""
import asyncio
import ast
import dis
import inspect
import json
import linecache
import sys
import time
import traceback


async def studio_game(source, filename):
    class YieldFrames(ast.NodeTransformer):
        def visit_FunctionDef(self, node):
            # Keep ordinary functions synchronous. The time guard below catches long loops.
            return node

        def visit_Lambda(self, node):
            return node

        def visit_ClassDef(self, node):
            # Methods keep their Python semantics; an async method can yield explicitly.
            return node

        def visit_While(self, node):
            self.generic_visit(node)
            pause = ast.Expr(value=ast.Await(value=ast.Call(func=ast.Name(id='__studio_pause__', ctx=ast.Load()), args=[], keywords=[])))
            ast.copy_location(pause, node)
            node.body.insert(0, pause)
            return node

        visit_For = visit_While

        def visit_Call(self, node):
            self.generic_visit(node)
            if (isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name)
                    and node.func.value.id == 'time' and node.func.attr == 'sleep'):
                return ast.copy_location(ast.Await(value=ast.Call(
                    func=ast.Name(id='__studio_sleep__', ctx=ast.Load()), args=node.args, keywords=node.keywords)), node)
            if (isinstance(node.func, ast.Attribute) and node.func.attr == 'run'
                    and isinstance(node.func.value, ast.Name) and node.func.value.id == 'asyncio'
                    and len(node.args) == 1):
                return ast.copy_location(ast.Await(value=node.args[0]), node)
            return node

    last_yield = time.monotonic()

    async def pause():
        nonlocal last_yield
        last_yield = time.monotonic()
        await asyncio.sleep(0.001)
        last_yield = time.monotonic()

    suspended = set()

    def guard(frame, event, arg):
        nonlocal last_yield
        own = frame.f_code.co_filename == filename or frame.f_code.co_filename.startswith('/workspace/')
        if own and event == 'call' and id(frame) in suspended:
            suspended.discard(id(frame))
            last_yield = time.monotonic()
        code = frame.f_code.co_code
        yielding = frame.f_lasti >= 0 and (code[frame.f_lasti] == dis.opmap['YIELD_VALUE'] or
            (frame.f_lasti >= 2 and code[frame.f_lasti - 2] == dis.opmap['YIELD_VALUE']))
        if own and event == 'return' and frame.f_code.co_flags & inspect.CO_COROUTINE and yielding:
            suspended.add(id(frame))
        if own and time.monotonic() - last_yield > 0.6:
            raise TimeoutError('Слишком долгое действие внутри одного кадра. Добавь await asyncio.sleep(0) в цикл игры.')
        return guard

    original_sleep = time.sleep

    def short_sleep(seconds):
        if seconds > 0.05:
            raise RuntimeError('Долгая пауза внутри обычной функции остановила бы игру. Используй await asyncio.sleep(секунды) внутри async def.')
        return original_sleep(seconds)

    time.sleep = short_sleep
    import pygame
    for action in ('wait', 'delay'):
        original = getattr(pygame.time, action)
        def safe_delay(milliseconds, _original=original):
            if milliseconds > 50:
                raise RuntimeError('Долгая пауза остановила бы игру. Используй await asyncio.sleep(миллисекунды / 1000).')
            return _original(milliseconds)
        setattr(pygame.time, action, safe_delay)

    namespace = {'__name__': '__main__', '__file__': filename, '__studio_pause__': pause, '__studio_sleep__': asyncio.sleep}
    linecache.cache[filename] = (len(source), None, source.splitlines(True), filename)
    try:
        tree = YieldFrames().visit(ast.parse(source, filename=filename))
        ast.fix_missing_locations(tree)
        compiled = compile(tree, filename, 'exec', flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
        sys.settrace(guard)
        result = eval(compiled, namespace)
        if inspect.isawaitable(result):
            await result
        return {'ok': True}
    except SystemExit as exc:
        return {'ok': exc.code in (None, 0), 'type': 'SystemExit', 'message': str(exc.code or '')}
    except BaseException as exc:
        return studio_error(exc, source, filename)
    finally:
        sys.settrace(None)
        try:
            import pygame
            pygame.quit()
        except Exception:
            pass
