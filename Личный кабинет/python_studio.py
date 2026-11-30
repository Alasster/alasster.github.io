"""Independent Python studio projects. User-scoped CAS writes and daily snapshots."""
import base64
import binascii
import json
import re
from contextlib import closing
from datetime import datetime, timedelta, timezone

from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

MAX_PROJECT = 12 * 1024 * 1024
MAX_ACCOUNT = 64 * 1024 * 1024
KEY = re.compile(r'^[a-f0-9-]{36}$')


def init_studio_schema(db):
    db.execute('''CREATE TABLE IF NOT EXISTS python_studio_projects (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL, payload TEXT NOT NULL, version INTEGER NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        PRIMARY KEY(user_id, project_id))''')
    db.execute('''CREATE TABLE IF NOT EXISTS python_studio_history (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL, day TEXT NOT NULL, payload TEXT NOT NULL,
        saved_at TEXT NOT NULL, PRIMARY KEY(user_id, project_id, day))''')


class StudioUpdate(BaseModel):
    user_id: int = Field(gt=0)
    version: int = Field(ge=0)
    project: dict


def serialize(row):
    return {**json.loads(row['payload']), 'id': row['project_id'], 'version': row['version'],
            'created_at': row['created_at'], 'updated_at': row['updated_at']}


def validate_project(data):
    name = data.get('name')
    code = data.get('code')
    files = data.get('files', {})
    if not isinstance(name, str) or not 1 <= len(name) <= 180 or '/' in name or '\\' in name or any(ord(c) < 32 for c in name):
        raise ValueError('Некорректное имя программы')
    if not isinstance(code, str) or len(code.encode('utf-8')) > 262144:
        raise ValueError('Код должен занимать не больше 256 КБ')
    if not isinstance(files, dict) or len(files) > 100:
        raise ValueError('В проекте может быть не больше 100 файлов')
    file_bytes = 0
    for path, content in files.items():
        if (not isinstance(path, str) or not 1 <= len(path) <= 180 or path.startswith('/') or '\\' in path
                or any(ord(c) < 32 for c in path) or any(p in ('', '.', '..') for p in path.split('/'))):
            raise ValueError('Некорректный путь файла')
        try:
            if not isinstance(content, str) or len(content) > MAX_PROJECT * 2:
                raise ValueError('Файл слишком большой')
            decoded = base64.b64decode(content, validate=True)
            file_bytes += len(decoded)
            if len(decoded) > 2 * 1024 * 1024 or file_bytes > 8 * 1024 * 1024:
                raise ValueError('Один файл — до 2 МБ, все файлы — до 8 МБ')
        except (binascii.Error, ValueError, TypeError) as exc:
            raise ValueError('Некорректное содержимое файла') from exc
    stdin = data.get('stdin', '')
    if not isinstance(stdin, str) or len(stdin.encode('utf-8')) > 262144:
        raise ValueError('Слишком большой ввод')
    result = {'name': name, 'code': code, 'files': files, 'stdin': stdin,
              'batchMode': bool(data.get('batchMode', False)), 'archived': bool(data.get('archived', False)),
              'deleted': bool(data.get('deleted', False)),
              'fontSize': data.get('fontSize') if data.get('fontSize') in (13, 15, 17, 20, 24) else 15,
              'timeLimit': data.get('timeLimit') if data.get('timeLimit') in (10, 30, 60) else 30,
              'split': max(25, min(80, data.get('split', 60))) if isinstance(data.get('split', 60), (int, float)) else 60}
    encoded = json.dumps(result, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    if len(encoded.encode('utf-8')) > MAX_PROJECT:
        raise ValueError('Для аккаунта проект вместе с файлами должен занимать не больше 12 МБ. Скачай копию на компьютер.')
    return encoded


def install_studio_routes(app, open_db, get_user):
    @app.get('/api/python-studio')
    def list_projects(request: Request):
        user = get_user(request)
        if user is None:
            return JSONResponse({'detail': 'Требуется вход в аккаунт'}, status_code=401)
        with closing(open_db()) as db:
            rows = db.execute('SELECT * FROM python_studio_projects WHERE user_id=? ORDER BY updated_at DESC', (user['id'],)).fetchall()
        return {'user_id': user['id'], 'projects': [serialize(row) for row in rows]}

    @app.put('/api/python-studio/{project_id}')
    def save_project(project_id: str, payload: StudioUpdate, request: Request):
        user = get_user(request)
        if user is None:
            return JSONResponse({'detail': 'Требуется вход в аккаунт'}, status_code=401)
        if payload.user_id != user['id']:
            return JSONResponse({'detail': 'Аккаунт изменился. Обнови страницу.'}, status_code=403)
        if not KEY.fullmatch(project_id):
            return JSONResponse({'detail': 'Некорректное имя проекта'}, status_code=400)
        try:
            encoded = validate_project(payload.project)
        except (ValueError, TypeError) as exc:
            return JSONResponse({'detail': str(exc)}, status_code=413)
        key = (user['id'], project_id)
        now = datetime.now(timezone.utc)
        stamp = now.isoformat()
        day = now.astimezone(timezone(timedelta(hours=5))).date().isoformat()
        with closing(open_db()) as db:
            current = db.execute('SELECT * FROM python_studio_projects WHERE user_id=? AND project_id=?', key).fetchone()
            if current is not None and current['version'] != payload.version:
                return JSONResponse({'detail': 'Есть другая версия', 'current': serialize(current)}, status_code=409)
            if current is not None and current['payload'] == encoded:
                return {'user_id': user['id'], 'project': serialize(current)}
            rows = db.execute('SELECT project_id,payload FROM python_studio_projects WHERE user_id=?', (user['id'],)).fetchall()
            size = sum(len(row['payload'].encode('utf-8')) for row in rows if row['project_id'] != project_id)
            if size + len(encoded.encode('utf-8')) > MAX_ACCOUNT or (current is None and len(rows) >= 128):
                return JSONResponse({'detail': 'В аккаунте закончилось место для проектов. Скачай копию на компьютер.'}, status_code=413)
            if current is None and payload.version == 0:
                row = db.execute('''INSERT INTO python_studio_projects
                    (user_id,project_id,payload,version,created_at,updated_at) VALUES (?,?,?,1,?,?)
                    ON CONFLICT DO NOTHING RETURNING *''', (*key, encoded, stamp, stamp)).fetchone()
            else:
                row = db.execute('''UPDATE python_studio_projects SET payload=?,version=version+1,updated_at=?
                    WHERE user_id=? AND project_id=? AND version=? RETURNING *''',
                    (encoded, stamp, *key, payload.version)).fetchone()
            if row is None:
                db.rollback()
                latest = db.execute('SELECT * FROM python_studio_projects WHERE user_id=? AND project_id=?', key).fetchone()
                return JSONResponse({'detail': 'Есть другая версия', 'current': serialize(latest) if latest else None}, status_code=409)
            db.execute('''INSERT INTO python_studio_history(user_id,project_id,day,payload,saved_at)
                VALUES (?,?,?,?,?) ON CONFLICT(user_id,project_id,day)
                DO UPDATE SET payload=excluded.payload,saved_at=excluded.saved_at''', (*key, day, encoded, stamp))
            db.commit()
        return {'user_id': user['id'], 'project': serialize(row)}

    @app.get('/api/python-studio/{project_id}/history')
    def list_history(project_id: str, request: Request):
        user = get_user(request)
        if user is None:
            return JSONResponse({'detail': 'Требуется вход в аккаунт'}, status_code=401)
        with closing(open_db()) as db:
            rows = db.execute('SELECT day,saved_at FROM python_studio_history WHERE user_id=? AND project_id=? ORDER BY day DESC', (user['id'], project_id)).fetchall()
        return {'user_id': user['id'], 'history': [dict(row) for row in rows]}

    @app.get('/api/python-studio/{project_id}/history/{day}')
    def read_history(project_id: str, day: str, request: Request):
        user = get_user(request)
        if user is None:
            return JSONResponse({'detail': 'Требуется вход в аккаунт'}, status_code=401)
        with closing(open_db()) as db:
            row = db.execute('SELECT payload,saved_at FROM python_studio_history WHERE user_id=? AND project_id=? AND day=?', (user['id'], project_id, day)).fetchone()
        if row is None:
            return JSONResponse({'detail': 'Сохранение не найдено'}, status_code=404)
        return {'user_id': user['id'], 'project': json.loads(row['payload']), 'saved_at': row['saved_at']}
