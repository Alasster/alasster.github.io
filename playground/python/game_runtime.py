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
    frame_due = False

    async def pause(force=False):
        nonlocal last_yield, frame_due
        now = time.monotonic()
        if not force and not frame_due and (now - last_yield) < 0.012:
            return
        frame_due = False
        last_yield = now
        await asyncio.sleep(0)
        last_yield = time.monotonic()

    suspended = set()
    guard_ticks = 0

    def guard(frame, event, arg):
        nonlocal last_yield, guard_ticks
        guard_ticks += 1
        if event == 'line' and (guard_ticks & 255):
            return guard
        own = frame.f_code.co_filename == filename or frame.f_code.co_filename.startswith('/workspace/')
        if not own:
            return guard
        if event == 'call' and id(frame) in suspended:
            suspended.discard(id(frame))
            last_yield = time.monotonic()
        elif event == 'return' and (frame.f_code.co_flags & inspect.CO_COROUTINE):
            code = frame.f_code.co_code
            if frame.f_lasti >= 0 and (code[frame.f_lasti] == dis.opmap['YIELD_VALUE'] or
                (frame.f_lasti >= 2 and code[frame.f_lasti - 2] == dis.opmap['YIELD_VALUE'])):
                suspended.add(id(frame))
        if time.monotonic() - last_yield > 0.6:
            raise TimeoutError('Слишком долгое действие внутри одного кадра. Добавь await asyncio.sleep(0) в цикл игры.')
        return guard

    original_sleep = time.sleep

    def short_sleep(seconds):
        if seconds > 0.05:
            raise RuntimeError('Долгая пауза внутри обычной функции остановила бы игру. Используй await asyncio.sleep(секунды) внутри async def.')
        return original_sleep(seconds)

    time.sleep = short_sleep
    import pygame
    orig_flip = pygame.display.flip
    def paced_flip():
        nonlocal frame_due
        frame_due = True
        return orig_flip()
    pygame.display.flip = paced_flip
    orig_update = pygame.display.update
    def paced_update(*args, **kwargs):
        nonlocal frame_due
        frame_due = True
        return orig_update(*args, **kwargs)
    pygame.display.update = paced_update
    orig_set_caption = pygame.display.set_caption
    def studio_set_caption(title, icontitle=None):
        res = orig_set_caption(title) if icontitle is None else orig_set_caption(title, icontitle)
        try:
            cb = globals().get('__studio_set_caption')
            if cb is not None:
                cb(str(title))
        except Exception:
            pass
        return res
    pygame.display.set_caption = studio_set_caption
    orig_set_icon = pygame.display.set_icon
    def studio_set_icon(surface):
        res = orig_set_icon(surface)
        try:
            cb = globals().get('__studio_set_icon')
            if cb is not None and surface is not None:
                import io, base64
                buf = io.BytesIO()
                w, h = surface.get_width(), surface.get_height()
                scaled = pygame.transform.smoothscale(surface, (32, 32)) if (w > 64 or h > 64) else surface
                pygame.image.save(scaled, buf, 'icon.png')
                cb('data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii'))
        except Exception:
            pass
        return res
    pygame.display.set_icon = studio_set_icon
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
