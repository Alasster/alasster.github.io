import ast
import unittest
from pathlib import Path
from datetime import datetime, timezone, timedelta
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock


class ServerClockTests(unittest.IsolatedAsyncioTestCase):
    async def test_early_automatic_submit_does_not_write(self):
        tree = ast.parse((Path(__file__).parent / 'generator/server.py').read_text(encoding='utf-8'))
        nodes = [n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))
                 and n.name in ('attempt_deadline_expired', 'student_submit')]
        for n in nodes:
            n.decorator_list = []
        for deadline in (None, (datetime.now(timezone.utc) + timedelta(minutes=20)).isoformat()):
            row = dict(id='test', status='in_progress', server_deadline=deadline)
            cursor = SimpleNamespace(fetchone=AsyncMock(return_value=row))
            db = SimpleNamespace(execute=AsyncMock(return_value=cursor))

            @asynccontextmanager
            async def get_db():
                yield db

            ns = dict(datetime=datetime, timezone=timezone, timedelta=timedelta,
                      StudentSubmitRequest=object, Depends=lambda x: None,
                      get_current_student_attempt=None, get_db=get_db)
            exec(compile(ast.Module(body=nodes, type_ignores=[]), 'routes', 'exec'), ns)
            result = await ns['student_submit'](SimpleNamespace(auto_expired=True), dict(row))
            self.assertEqual(result['status'], 'in_progress')
            self.assertEqual(result['server_deadline'], deadline)
            self.assertIsNotNone(datetime.fromisoformat(result['server_now']).tzinfo)
            statements = [call.args[0] for call in db.execute.call_args_list]
            self.assertEqual(len(statements), 2)
            self.assertTrue(statements[1].startswith('SELECT'))


if __name__ == '__main__':
    unittest.main()
