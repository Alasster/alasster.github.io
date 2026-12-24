export const defaults={
  "bubble": [
    {
      "label": "Внешний цикл",
      "code": "for i in range(len(a) - 1):",
      "points": 1,
      "alternatives": [
        "for i in range(len(a)):",
        "for i in range(1, len(a)):",
        "while i < len(a) - 1:"
      ]
    },
    {
      "label": "Внутренний цикл",
      "code": "for j in range(len(a) - i - 1):",
      "points": 1,
      "alternatives": [
        "for j in range(len(a) - 1):",
        "for j in range(len(a) - i):",
        "while j < len(a) - i - 1:",
        "while j < len(a) - 1:"
      ]
    },
    {
      "label": "Сравнение соседних элементов",
      "code": "if a[j] > a[j + 1]:",
      "points": 1,
      "alternatives": [
        "if a[j + 1] < a[j]:",
        "if a[j] >= a[j + 1]:",
        "if a[j + 1] <= a[j]:"
      ]
    },
    {
      "label": "Обмен соседних элементов",
      "code": "a[j], a[j + 1] = a[j + 1], a[j]",
      "points": 1
    }
  ],
  "selection": [
    {
      "label": "Внешний цикл",
      "code": "for i in range(len(a) - 1):",
      "points": 1,
      "alternatives": [
        "for i in range(len(a)):",
        "while i < len(a) - 1:"
      ]
    },
    {
      "label": "Начальный индекс минимума и просмотр оставшейся части",
      "code": "m = i\nfor j in range(i + 1, len(a)):",
      "points": 1,
      "alternatives": [
        "m = i\nj = i + 1\nwhile j < len(a):"
      ]
    },
    {
      "label": "Сравнение и обновление индекса минимума",
      "code": "if a[j] < a[m]:\n    m = j",
      "points": 1,
      "alternatives": [
        "if a[m] > a[j]:\n    m = j",
        "if a[j] <= a[m]:\n    m = j",
        "if a[m] >= a[j]:\n    m = j"
      ]
    },
    {
      "label": "Обмен текущего элемента с минимумом",
      "code": "a[i], a[m] = a[m], a[i]",
      "points": 1
    }
  ]
}
export const builtins=new Set(["ArithmeticError", "AssertionError", "AttributeError", "BaseException", "BaseExceptionGroup", "BlockingIOError", "BrokenPipeError", "BufferError", "BytesWarning", "ChildProcessError", "ConnectionAbortedError", "ConnectionError", "ConnectionRefusedError", "ConnectionResetError", "DeprecationWarning", "EOFError", "Ellipsis", "EncodingWarning", "EnvironmentError", "Exception", "ExceptionGroup", "False", "FileExistsError", "FileNotFoundError", "FloatingPointError", "FutureWarning", "GeneratorExit", "IOError", "ImportError", "ImportWarning", "IndentationError", "IndexError", "InterruptedError", "IsADirectoryError", "KeyError", "KeyboardInterrupt", "LookupError", "MemoryError", "ModuleNotFoundError", "NameError", "None", "NotADirectoryError", "NotImplemented", "NotImplementedError", "OSError", "OverflowError", "PendingDeprecationWarning", "PermissionError", "ProcessLookupError", "RecursionError", "ReferenceError", "ResourceWarning", "RuntimeError", "RuntimeWarning", "StopAsyncIteration", "StopIteration", "SyntaxError", "SyntaxWarning", "SystemError", "SystemExit", "TabError", "TimeoutError", "True", "TypeError", "UnboundLocalError", "UnicodeDecodeError", "UnicodeEncodeError", "UnicodeError", "UnicodeTranslateError", "UnicodeWarning", "UserWarning", "ValueError", "Warning", "ZeroDivisionError", "__build_class__", "__debug__", "__doc__", "__import__", "__loader__", "__name__", "__package__", "__spec__", "abs", "aiter", "all", "anext", "any", "ascii", "bin", "bool", "breakpoint", "bytearray", "bytes", "callable", "chr", "classmethod", "compile", "complex", "copyright", "credits", "delattr", "dict", "dir", "divmod", "enumerate", "eval", "exec", "exit", "filter", "float", "format", "frozenset", "getattr", "globals", "hasattr", "hash", "help", "hex", "id", "input", "int", "isinstance", "issubclass", "iter", "len", "license", "list", "locals", "map", "max", "memoryview", "min", "next", "object", "oct", "open", "ord", "pow", "print", "property", "quit", "range", "repr", "reversed", "round", "set", "setattr", "slice", "sorted", "staticmethod", "str", "sum", "super", "tuple", "type", "vars", "zip"])
