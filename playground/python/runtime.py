"""Real CPython execution; user code is never rewritten or regex-preprocessed."""
import ast
import builtins
import difflib
import gc
import inspect
import io
import linecache
import re
import sys
import traceback

_studio_streams = (sys.stdin, sys.stdout, sys.stderr)
_studio_path = list(sys.path)
_studio_builtins = dict(vars(builtins))
_studio_modules = set(sys.modules)


def studio_reset():
    """Fresh user namespace/files on a warm interpreter; keep the loaded runtime."""
    sys.settrace(None)
    sys.setprofile(None)
    sys.stdin, sys.stdout, sys.stderr = _studio_streams
    sys.path[:] = _studio_path
    vars(builtins).update(_studio_builtins)
    for name in set(vars(builtins)) - set(_studio_builtins):
        delattr(builtins, name)
    for name in set(sys.modules) - _studio_modules:
        sys.modules.pop(name, None)
    linecache.clearcache()
    gc.collect()


def studio_error(exc, source, filename):
    details = ''.join(traceback.format_exception(exc))
    frames = traceback.extract_tb(exc.__traceback__)
    own = [f for f in frames if f.filename == filename or f.filename.startswith('/workspace/')]
    frame = own[-1] if own else None
    line = getattr(exc, 'lineno', None) or (frame.lineno if frame else None)
    file = getattr(exc, 'filename', None) or (frame.filename if frame else filename)
    lines = source.splitlines()
    text = lines[line - 1] if line and file == filename and line <= len(lines) else (
        getattr(exc, 'text', None) or (linecache.getline(file, line) if line else '') or (frame.line if frame else ''))
    text = text.rstrip('\r\n')
    if isinstance(exc, IndentationError) and not text.strip():
        ref = re.search(r'on line (\d+)', str(exc))
        if ref:
            ref_line = int(ref.group(1))
            if 1 <= ref_line <= len(lines):
                line = ref_line
    if isinstance(exc, SyntaxError):
        column = max(0, (exc.offset or 1) - 1)
        end_column = max(column + 1, (exc.end_offset or column + 2) - 1)
    elif frame is not None and frame.colno is not None:
        # PEP 657 columns are UTF-8 byte offsets, not character offsets.
        encoded = text.encode('utf-8')
        column = len(encoded[:frame.colno].decode('utf-8', errors='ignore'))
        end_column = len(encoded[:frame.end_colno].decode('utf-8', errors='ignore')) if frame.end_colno is not None else column + 1
    else:
        column, end_column = 0, max(1, len(text))
    suggestion = ''
    match = re.search(r"Did you mean:\s*['\"]([^'\"]+)['\"]", details)
    if match:
        suggestion = match.group(1)
    elif isinstance(exc, (NameError, AttributeError)) and getattr(exc, 'name', None):
        candidates = set()
        if isinstance(exc, AttributeError) and getattr(exc, 'obj', None) is not None:
            candidates.update(dir(exc.obj))
        elif isinstance(exc, NameError):
            candidates.update(vars(builtins))
            tb = exc.__traceback__
            while tb is not None:
                if tb.tb_frame.f_code.co_filename == file:
                    candidates.update(tb.tb_frame.f_locals)
                    candidates.update(tb.tb_frame.f_globals)
                tb = tb.tb_next
        matches = difflib.get_close_matches(exc.name, [x for x in candidates if not x.startswith('__')], n=1, cutoff=.68)
        if matches:
            suggestion = matches[0]
    return {'ok': False, 'type': type(exc).__name__, 'message': str(exc), 'line': line,
            'file': file, 'source': text, 'column': column, 'end_column': max(column + 1, end_column),
            'offset': column + 1, 'suggestion': suggestion, 'details': details}


async def studio_execute(source, filename, bridge):
    namespace = {"__name__": "__main__", "__file__": filename, "__builtins__": __builtins__}
    linecache.cache[filename] = (len(source), None, source.splitlines(True), filename)
    outcome = None
    try:
        compiled = compile(source, filename, "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
        result = eval(compiled, namespace)
        if inspect.isawaitable(result):
            await result
        outcome = {"ok": True}
    except SystemExit as exc:
        if exc.code is None or exc.code == 0:
            outcome = {"ok": True}
        else:
            outcome = {"ok": False, "type": "SystemExit", "message": str(exc.code), "line": None}
    except BaseException as exc:
        outcome = studio_error(exc, source, filename)
    finally:
        # A warm interpreter must finalize a program's open files like process exit does.
        for value in tuple(namespace.values()):
            if isinstance(value, io.IOBase) and not any(value is stream for stream in _studio_streams):
                try:
                    value.close()
                except Exception as close_error:
                    if outcome is None or outcome.get('ok'):
                        outcome = studio_error(close_error, source, filename)
    return outcome
