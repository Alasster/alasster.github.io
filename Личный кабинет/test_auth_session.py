"""Exercise production cookie policy without opening the production database."""
import ast
import asyncio
import os
from pathlib import Path
import unittest

from fastapi import Request, Response


source = ast.parse(Path(__file__).with_name('server.py').read_text(encoding='utf-8'))
names = {'set_session_cookie', 'security_headers'}
functions = [n for n in source.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name in names]
for function in functions:
    function.decorator_list = []
namespace = dict(Request=Request, Response=Response, os=os, Path=Path,
                 SESSION_COOKIE='personal_cabinet_session', SESSION_TTL=604800,
                 generator_server=None, CLOUD_MODE=False, ALLOWED_ORIGINS=[])
exec(compile(ast.Module(body=functions, type_ignores=[]), 'session-policy', 'exec'), namespace)


def request(role='user', scheme='https'):
    req = Request(dict(type='http', method='GET', scheme=scheme, path='/api/me',
                       headers=[(b'cookie', b'personal_cabinet_session=existing')],
                       query_string=b'', server=('example.test', 443)))
    req.state.authenticated_user = {'role': role}
    return req


class SessionPolicyTests(unittest.TestCase):
    def test_all_non_superadmin_roles_use_session_cookies(self):
        for role in ('user', 'teacher', 'admin'):
            with self.subTest(role=role):
                res = Response()
                namespace['set_session_cookie'](res, request(role), 'token', {'role': role})
                cookie = res.headers['set-cookie']
                self.assertNotIn('Max-Age', cookie)
                self.assertNotIn('expires=', cookie.lower())
                for flag in ('HttpOnly', 'Secure', 'SameSite=lax', 'Path=/'):
                    self.assertIn(flag, cookie)

    def test_superadmin_keeps_seven_days(self):
        res = Response()
        namespace['set_session_cookie'](res, request('superadmin'), 'token', {'role': 'superadmin'})
        self.assertIn('Max-Age=604800', res.headers['set-cookie'])

    def test_reload_keeps_token_and_migrates_existing_cookie(self):
        async def next_response(req):
            return Response()
        for _ in range(2):
            res = asyncio.run(namespace['security_headers'](request(), next_response))
            self.assertIn('personal_cabinet_session=existing;', res.headers['set-cookie'])
            self.assertNotIn('Max-Age', res.headers['set-cookie'])

    def test_logout_cookie_is_not_overwritten(self):
        async def logout(req):
            res = Response()
            res.delete_cookie('personal_cabinet_session')
            return res
        res = asyncio.run(namespace['security_headers'](request(), logout))
        self.assertEqual(len(res.headers.getlist('set-cookie')), 1)
        self.assertIn('Max-Age=0', res.headers['set-cookie'])

    def test_superadmin_and_anonymous_are_not_migrated(self):
        async def next_response(req):
            return Response()
        for req in (request('superadmin'), request()):
            if req.state.authenticated_user['role'] != 'superadmin':
                req.state.authenticated_user = None
            res = asyncio.run(namespace['security_headers'](req, next_response))
            self.assertNotIn('set-cookie', res.headers)

    def test_studio_assets_are_public_but_server_files_stay_private(self):
        async def next_response(req):
            return Response()
        allowed = ('playground/python/', 'playground/python/index.html',
                   'playground/python/runtime.py', 'playground/python/game_runtime.py',
                   'playground/python/vendor/pyodide/pyodide.asm.wasm')
        blocked = ('playground/python/preview.py', 'playground/python/tests/test_studio.py',
                   'playground/python/ARCHITECTURE.txt', 'playground/python/.env',
                   'playground/python/vendor/../preview.py', 'playground/python/vendor/cabinet.sqlite',
                   'server.py', '.git/config')
        for relative in allowed + blocked:
            with self.subTest(path=relative):
                req = request()
                req.scope['path'] = '/site/' + relative
                res = asyncio.run(namespace['security_headers'](req, next_response))
                self.assertEqual(res.status_code, 200 if relative in allowed else 404)
                if relative in allowed:
                    self.assertEqual(res.headers['Access-Control-Allow-Origin'], '*')
                    self.assertNotIn('Access-Control-Allow-Credentials', res.headers)
        res = asyncio.run(namespace['security_headers'](request(), next_response))
        self.assertNotIn('Access-Control-Allow-Origin', res.headers)


if __name__ == '__main__':
    unittest.main()
