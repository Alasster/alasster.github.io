"""Автономный сервер личного кабинета.



Запускается отдельно от приложения из папки «Генератор тестов».

Пароль передаётся только через переменную окружения и хранится в базе

исключительно в виде PBKDF2-хеша.

"""



from __future__ import annotations



import asyncio

import base64

import hashlib

import hmac

import json

from html import unescape

import importlib.util

import logging

import os

import re

import secrets

import sqlite3

import sys

import threading

import time

import uuid
import urllib.request
import urllib.error

from contextlib import closing

from datetime import datetime

from functools import lru_cache

from pathlib import Path

from urllib.parse import parse_qs, quote, urlencode, urlparse, urlunparse



from fastapi import FastAPI, HTTPException, Request, Response, status, UploadFile, File, Form

from fastapi.middleware.cors import CORSMiddleware

from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse

from fastapi.staticfiles import StaticFiles

from pydantic import BaseModel

from cloud_db import Connection as CloudConnection, configured as cloud_configured



try:

    from google.analytics.data_v1beta import BetaAnalyticsDataClient

    from google.analytics.data_v1beta.types import (

        DateRange,

        Dimension,

        Metric,

        MinuteRange,

        RunRealtimeReportRequest,

        RunReportRequest,

    )

    from google.oauth2 import service_account

except ImportError:  # pragma: no cover - dependency is installed from requirements.txt

    BetaAnalyticsDataClient = None

    DateRange = Dimension = Metric = MinuteRange = None

    RunRealtimeReportRequest = RunReportRequest = None

    service_account = None





BASE_DIR = Path(__file__).resolve().parent

GENERATOR_DIR = BASE_DIR / "generator"

GENERATOR_DATA_DIR = GENERATOR_DIR / "data"

# Materials directory located on Google Drive OUTSIDE the git repository

drive_root = BASE_DIR.parent.parent

if (drive_root / "alasster.github.io").exists():

    MATERIALS_DIR = drive_root / "Мои материалы"

else:

    MATERIALS_DIR = BASE_DIR / ".runtime" / "materials" if os.environ.get("RENDER") else Path("G:/Мой диск/Мои материалы")

try:

    MATERIALS_DIR.mkdir(parents=True, exist_ok=True)

    (MATERIALS_DIR / "Общие").mkdir(parents=True, exist_ok=True)

except OSError:

    pass

LOGGER = logging.getLogger("personal_cabinet.ga4")

generator_server = None

generator_timer_task = None

generator_student_gateway_class = None

student_gateway_server = None

student_gateway_task = None





def load_local_env() -> None:

    for env_name in (".env", "alasster.env"):

        env_path = BASE_DIR / env_name

        if not env_path.is_file():

            continue

        for raw_line in env_path.read_text(encoding="utf-8").splitlines():

            line = raw_line.strip()

            if not line or line.startswith("#") or "=" not in line:

                continue

            key, value = line.split("=", 1)

            key = key.strip()

            value = value.strip().strip('"').strip("'")

            if key and value:

                os.environ[key] = value





load_local_env()



PERSONAL_CABINET_HOST = os.environ.get("PERSONAL_CABINET_HOST", "0.0.0.0")

PERSONAL_CABINET_PORT = int(os.environ.get("PERSONAL_CABINET_PORT", "8010"))

os.environ.setdefault("BAGALAU_STUDENT_PORT", "8001")

if not os.environ.get("RENDER"):

    os.environ.pop("BAGALAU_PUBLIC_URL", None)

else:

    os.environ.setdefault("BAGALAU_PUBLIC_URL", os.environ.get("RENDER_EXTERNAL_URL", ""))



CLOUD_MODE = cloud_configured("GENERATOR")

ALLOWED_ORIGINS = [
    "https://alasster.site",
    "https://www.alasster.site",
    "https://alasster.github.io",
    "http://alasster.site",
    "http://www.alasster.site",
    "http://alasster.github.io",
]

ALLOWED_ORIGINS.extend(v.strip() for v in os.environ.get("ALASSTER_EXTRA_ORIGINS", "").split(",") if v.strip())

if os.environ.get("RENDER_EXTERNAL_URL"):

    ALLOWED_ORIGINS.append(os.environ["RENDER_EXTERNAL_URL"].rstrip("/"))



DB_PATH = Path(os.environ.get("PERSONAL_CABINET_DB_PATH", BASE_DIR / "data" / "cabinet.sqlite3"))

SESSION_COOKIE = "personal_cabinet_session"

SESSION_TTL = 60 * 60 * 24 * 7

ONLINE_WINDOW = 60 * 5

GA4_PROPERTY_ID = os.environ.get("GA4_PROPERTY_ID", "560432914").strip()

GA4_SERVICE_ACCOUNT_FILE = os.environ.get("GA4_SERVICE_ACCOUNT_FILE", "ga4-service-account.json").strip()

PBKDF2_ITERATIONS = 310_000

SUPERADMIN_EMAIL = os.environ.get("PERSONAL_CABINET_SUPERADMIN_EMAIL", "alasster@yandex.ru").strip().lower()

ALLOWED_ROLES = {"user", "teacher", "admin", "superadmin"}



app = FastAPI(title="Личный кабинет", docs_url=None, redoc_url=None)

app.add_middleware(

    CORSMiddleware,

    allow_origins=ALLOWED_ORIGINS if os.environ.get("RENDER") else ["*"],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],

)

app.mount("/generator/static", StaticFiles(directory=BASE_DIR / "generator" / "static"), name="generator_static_direct")

app.mount("/static/css", StaticFiles(directory=BASE_DIR / "generator" / "static" / "css"), name="generator_css")

app.mount("/static/js", StaticFiles(directory=BASE_DIR / "generator" / "static" / "js"), name="generator_js")

app.mount("/static/vendor", StaticFiles(directory=BASE_DIR / "generator" / "static" / "vendor"), name="generator_vendor")

app.mount("/static/uploads", StaticFiles(directory=BASE_DIR / "generator" / "static" / "uploads"), name="generator_uploads")

app.mount("/materials", StaticFiles(directory=MATERIALS_DIR), name="materials")

app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")

app.mount("/site", StaticFiles(directory=BASE_DIR.parent, html=True), name="site_root")





@app.middleware("http")

async def security_headers(request: Request, call_next):

    if generator_server is not None:

        generator_server.set_current_db_path(None)

    if request.url.path.startswith("/site/"):

        relative = request.url.path[len("/site/"):]

        parts = relative.replace("\\", "/").split("/")

        public_roots = {"index.html", "9 класс", "10 ЕМН", "10 ОГН", "11 класс", "Python основы", "скрипты", "стили", "Файлы"}

        # The lesson studio also runs under /site/. Expose only its browser assets,
        # including the Python sources fetched by Pyodide, never preview/tests.
        studio_path = relative.removeprefix("playground/python/") if relative.startswith("playground/python/") else None
        studio_asset = studio_path is not None and (
            studio_path in {"", "index.html", "editor.js", "core.js", "editor.css", "studio.css",
                            "runner.js", "runtime.py", "input-service.js", "game.html",
                            "game-frame.js", "game-launcher.js", "game_runtime.py",
                            "assessment-frame.html", "assessment-frame.js"}
            or studio_path.startswith("vendor/")
        )

        if ((parts[0] not in public_roots and not studio_asset) or any(p.startswith(".") for p in parts)

                or Path(relative).suffix.lower() in {".sqlite3", ".db", ".sqlite", ".env", ".bak", ".bat", ".ps1"}
                or (Path(relative).suffix.lower() == ".py" and not studio_asset)):

            return Response(status_code=404)

    if os.environ.get("RENDER") and request.method not in {"GET", "HEAD", "OPTIONS"}:

        origin = request.headers.get("origin")

        if origin and origin not in ALLOWED_ORIGINS:

            return JSONResponse({"detail": "Недопустимый источник запроса"}, status_code=403)

    clean_path = request.url.path.removeprefix("/generator")

    if CLOUD_MODE and clean_path.startswith("/api/backup"):

        return JSONResponse({"detail": "Облачные копии управляются отдельно от рабочих данных"}, status_code=403)

    # Исходные шаблоны хранятся на сервере и доступны только через

    # контролируемые маршруты /login, /register и /. Прямые обращения к

    # именам файлов не должны становиться альтернативным способом доступа.

    if request.url.path.lower().endswith(".html") and not request.url.path.startswith(("/site/", "/generator/")):

        return Response(status_code=status.HTTP_404_NOT_FOUND)



    response = await call_next(request)

    # The sandboxed Pygame frame has an opaque origin. Only the public studio
    # assets may be fetched from it; authenticated APIs retain their CORS policy.
    if request.url.path.startswith("/site/playground/python/"):
        response.headers["Access-Control-Allow-Origin"] = "*"
        if "Access-Control-Allow-Credentials" in response.headers:
            del response.headers["Access-Control-Allow-Credentials"]

    # Migrate existing logins without overwriting login/logout Set-Cookie headers.
    user = getattr(request.state, "authenticated_user", None)
    token = request.cookies.get(SESSION_COOKIE)
    has_session_cookie = any(
        value.startswith(SESSION_COOKIE + "=")
        for value in response.headers.getlist("set-cookie")
    )
    if user is not None and user["role"] != "superadmin" and token and not has_session_cookie:
        set_session_cookie(response, request, token, user)

    path_lower = request.url.path.lower()
    is_static = path_lower.startswith(("/static/", "/generator/static/")) or any(path_lower.endswith(ext) for ext in (".css", ".js", ".png", ".jpg", ".svg", ".woff", ".woff2", ".ttf", ".ico"))
    if is_static:
        response.headers["Cache-Control"] = "public, max-age=3600"
    else:
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"

    response.headers["X-Content-Type-Options"] = "nosniff"

    embedded_generator_page = (

        request.url.path == "/generator/teacher"

        or request.url.path == "/teacher"

        or request.url.path.startswith("/generator/exam/")

        or request.url.path.startswith("/exam/")

        or request.url.path.startswith("/generator/lesson/")

        or request.url.path.startswith("/lesson/")

    )

    response.headers["Referrer-Policy"] = "same-origin"

    response.headers["Content-Security-Policy"] = (

        "default-src 'self' 'unsafe-inline' data: blob:; "

        "frame-ancestors *; "

        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*; "

        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*; "

        "font-src 'self' https://fonts.gstatic.com data:; "

        "connect-src 'self' * ws: wss:; "

        "img-src 'self' data: blob: https://* http://*;"

    )

    if request.url.path == '/site/playground/python/assessment-frame.html':
        response.headers['Content-Security-Policy'] += " worker-src blob:;"

    return response





class LoginRequest(BaseModel):

    username: str

    password: str





class RegisterRequest(BaseModel):

    first_name: str

    last_name: str

    email: str

    password: str





class ProfileUpdateRequest(BaseModel):

    first_name: str

    last_name: str

    email: str

    class_name: str = ""

    new_password: str = ""

    new_password_confirm: str = ""





class AdminPasswordResetRequest(BaseModel):

    new_password: str

    new_password_confirm: str






class ForgotPasswordRequest(BaseModel):
    email: str


class VerifyResetCodeRequest(BaseModel):
    email: str
    code: str


class ResetPasswordConfirmRequest(BaseModel):
    email: str
    code: str
    password: str
    password_confirm: str


EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")





def open_db() -> sqlite3.Connection:

    if cloud_configured("CABINET"):

        return CloudConnection("CABINET")

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    connection = sqlite3.connect(DB_PATH, timeout=10.0)

    connection.row_factory = sqlite3.Row

    try:

        connection.execute("PRAGMA journal_mode = WAL")

        connection.execute("PRAGMA busy_timeout = 5000")

    except Exception:

        pass

    return connection





def hash_password(password: str, salt: bytes | None = None) -> str:

    salt = salt or secrets.token_bytes(16)

    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)

    return f"{salt.hex()}:{digest.hex()}"





def verify_password(password: str, encoded_hash: str) -> bool:

    try:

        salt_hex, expected_hex = encoded_hash.split(":", 1)

        salt = bytes.fromhex(salt_hex)

        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)

        return hmac.compare_digest(actual.hex(), expected_hex)

    except (ValueError, TypeError):

        return False





def token_digest(token: str) -> str:

    return hashlib.sha256(token.encode("utf-8")).hexdigest()





def init_db() -> None:

    with closing(open_db()) as db:

        db.executescript(

            """

            CREATE TABLE IF NOT EXISTS users (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                username TEXT NOT NULL UNIQUE COLLATE NOCASE,

                password_hash TEXT NOT NULL,

                display_name TEXT NOT NULL,

                first_name TEXT NOT NULL DEFAULT '',

                last_name TEXT NOT NULL DEFAULT '',

                role TEXT NOT NULL DEFAULT 'user',

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP

            );

            CREATE TABLE IF NOT EXISTS sessions (

                token_hash TEXT PRIMARY KEY,

                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                expires_at INTEGER NOT NULL,

                last_seen INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))

            );

            CREATE TABLE IF NOT EXISTS materials_folders (

                id TEXT PRIMARY KEY,

                name TEXT NOT NULL UNIQUE,

                description TEXT DEFAULT '',

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP

            );

            CREATE TABLE IF NOT EXISTS materials (

                id TEXT PRIMARY KEY,

                title TEXT NOT NULL,

                media_type TEXT NOT NULL DEFAULT 'image',

                folder_name TEXT NOT NULL DEFAULT 'Общие',

                file_name TEXT DEFAULT '',

                file_path TEXT DEFAULT '',

                file_size INTEGER DEFAULT 0,

                mime_type TEXT DEFAULT '',

                source_url TEXT DEFAULT '',

                youtube_id TEXT DEFAULT '',

                youtube_thumbnail TEXT DEFAULT '',

                google_drive_id TEXT DEFAULT '',

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP

            );

            CREATE TABLE IF NOT EXISTS password_resets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL COLLATE NOCASE,
                code_hash TEXT NOT NULL,
                attempts_left INTEGER NOT NULL DEFAULT 5,
                expires_at INTEGER NOT NULL,
                created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
            );

            CREATE TABLE IF NOT EXISTS provisioned_accounts (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS cabinet_assignments (
                grade TEXT NOT NULL, letter TEXT NOT NULL, path TEXT NOT NULL,
                changed INTEGER NOT NULL, PRIMARY KEY(grade,letter)
            );

            CREATE TABLE IF NOT EXISTS lesson_visibility (

                relative_path TEXT PRIMARY KEY,

                is_visible INTEGER NOT NULL DEFAULT 1,

                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP

            );

            CREATE TABLE IF NOT EXISTS lesson_sor_embeds (

                relative_path TEXT PRIMARY KEY,

                launch_id TEXT NOT NULL,

                exam_url TEXT NOT NULL,

                title TEXT NOT NULL DEFAULT '',

                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP

            );

            """

        )

        from python_progress import init_progress_schema
        init_progress_schema(db)
        from python_studio import init_studio_schema
        init_studio_schema(db)

        session_columns = {row["name"] for row in db.execute("PRAGMA table_info(sessions)").fetchall()}

        if "last_seen" not in session_columns:

            db.execute("ALTER TABLE sessions ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0")

        columns = {row["name"] for row in db.execute("PRAGMA table_info(users)").fetchall()}

        for column, definition in (("first_name", "TEXT NOT NULL DEFAULT ''"), ("last_name", "TEXT NOT NULL DEFAULT ''"), ("role", "TEXT NOT NULL DEFAULT 'user'"), ("class_name", "TEXT NOT NULL DEFAULT ''")):

            if column not in columns:

                db.execute(f"ALTER TABLE users ADD COLUMN {column} {definition}")

        db.execute("UPDATE users SET role = 'superadmin' WHERE lower(username) = ?", (SUPERADMIN_EMAIL,))

        db.execute("INSERT OR IGNORE INTO materials_folders (id, name, created_at) VALUES ('default', 'Общие', CURRENT_TIMESTAMP)")

        db.commit()

        username = os.environ.get("PERSONAL_CABINET_ADMIN_USERNAME", "").strip()

        password = os.environ.get("PERSONAL_CABINET_ADMIN_PASSWORD", "")

        if not username or not password:

            return



        existing = db.execute("SELECT id FROM users LIMIT 1").fetchone()

        if existing is None:

            display_name = os.environ.get("PERSONAL_CABINET_ADMIN_NAME", username).strip() or username

            db.execute(

                "INSERT INTO users (username, password_hash, display_name, first_name, last_name, role) VALUES (?, ?, ?, ?, ?, ?)",

                (username.lower(), hash_password(password), display_name, "", "", "superadmin"),

            )

            db.commit()



    sync_public_lesson_visibility()





PUBLIC_VISIBILITY_PATH = BASE_DIR.parent / "скрипты" / "lesson-visibility.json"





def _visibility_rows() -> dict[str, bool]:

    with closing(open_db()) as db:

        rows = db.execute("SELECT relative_path, is_visible FROM lesson_visibility").fetchall()

    return {str(row["relative_path"]): bool(row["is_visible"]) for row in rows}


def _sor_embed_rows() -> dict[str, dict]:

    with closing(open_db()) as db:

        rows = db.execute(
            "SELECT relative_path, launch_id, exam_url, title, updated_at FROM lesson_sor_embeds"
        ).fetchall()

    return {
        str(row["relative_path"]): {
            "launch_id": str(row["launch_id"]),
            "exam_url": str(row["exam_url"]),
            "title": str(row["title"] or ""),
            "updated_at": str(row["updated_at"] or ""),
        }
        for row in rows
    }






PUBLIC_CATALOG_PATH = BASE_DIR.parent / "скрипты" / "lesson-catalog.json"


def sync_public_lesson_catalog() -> None:
    try:
        PUBLIC_CATALOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        mapping = {
            "11 класс": ("c11", "11 класс • Искусственный интеллект"),
            "10 ЕМН": ("c10emn", "10 класс ЕМН • Искусственный интеллект"),
            "10 ОГН": ("c10ogn", "10 класс ОГН • Искусственный интеллект"),
            "9 класс": ("c9", "9 класс • Компьютерные сети"),
            "Python основы": ("cextra", "Дополнительно • Python Практикум"),
        }
        catalog = {}
        for folder_name, (cid, ctitle) in mapping.items():
            dir_path = BASE_DIR.parent / folder_name
            if not dir_path.is_dir():
                continue
            catalog[cid] = {
                "id": cid,
                "name": folder_name,
                "title": ctitle,
                "quarters": {},
                "lessons": []
            }
            html_files = sorted(
                dir_path.rglob("*.html"),
                key=lambda p: [
                    int(s) if s.isdigit() else s.lower()
                    for s in re.split(r'(\d+)', p.as_posix())
                ]
            )
            for f in html_files:
                if f.name.lower() == "logic-flow.html":
                    continue
                rel = f.relative_to(BASE_DIR.parent).as_posix()
                try:
                    c = f.read_text(encoding="utf-8", errors="replace")
                    h1 = re.search(r"<h1\b[^>]*>(.*?)</h1\s*>", c, re.I | re.S)
                    title = h1.group(1).strip() if h1 else ""
                    title = re.sub(r"<[^>]+>", " ", title)
                    title = re.sub(r"\s+", " ", unescape(title)).strip()
                    if not title:
                        t_match = re.search(r"<title\b[^>]*>(.*?)</title\s*>", c, re.I | re.S)
                        title = re.sub(r"\s+", " ", unescape(t_match.group(1))).strip() if t_match else ""
                    if not title:
                        title = f.stem
                except Exception:
                    title = f.stem

                stem = f.stem
                num_match = re.search(r"^(\d+(?:\s*-\s*\d+)?)", stem)
                num = num_match.group(1) if num_match else stem
                if "сор" in stem.lower() and "сор" not in str(num).lower():
                    num = f"{num} СОР"
                elif "соч" in stem.lower() and "соч" not in str(num).lower():
                    num = f"{num} СОЧ"

                quarter_name = f.parent.name if f.parent != dir_path else "1 четверть"
                item = {
                    "num": num,
                    "title": title,
                    "path": rel,
                    "file": rel,
                    "quarter": quarter_name
                }
                catalog[cid]["quarters"].setdefault(quarter_name, []).append(item)
                catalog[cid]["lessons"].append(item)

        PUBLIC_CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception as e:
        LOGGER.warning("Could not sync public lesson catalog: %s", e)


def sync_public_lesson_visibility() -> None:

    PUBLIC_VISIBILITY_PATH.parent.mkdir(parents=True, exist_ok=True)

    payload = {"version": 1, "lessons": _visibility_rows()}

    PUBLIC_VISIBILITY_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    sync_public_lesson_catalog()





def _teacher_or_admin(request: Request) -> sqlite3.Row:

    user = get_user_from_request(request)

    if user is None or user["role"] not in {"teacher", "admin", "superadmin"}:

        raise HTTPException(status_code=403, detail="Недостаточно прав")

    return user





def is_local_request(request: Request) -> bool:

    if request.headers.get("cf-connecting-ip") or request.headers.get("x-forwarded-for"):

        return False

    client_host = request.client.host if request.client else ""

    return client_host in ("127.0.0.1", "::1", "localhost")



_USER_SESSION_CACHE: dict[str, tuple[float, Any]] = {}
_LAST_SEEN_THROTTLE: dict[str, float] = {}

def set_session_cookie(response: Response, request: Request, token: str, user) -> None:
    """Only superadmins keep their login across browser sessions."""
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        SESSION_COOKIE, token,
        max_age=SESSION_TTL if user["role"] == "superadmin" else None,
        httponly=True, samesite="lax", secure=is_https, path="/",
    )


def get_user_from_request(request: Request) -> sqlite3.Row | None:
    if hasattr(request.state, "authenticated_user"):
        return request.state.authenticated_user

    token = request.cookies.get(SESSION_COOKIE) or request.query_params.get("session_token")
    if not token:
        request.state.authenticated_user = None
        return None

    digest = token_digest(token)
    now = time.time()

    cached = _USER_SESSION_CACHE.get(digest)
    if cached:
        cached_time, cached_row = cached
        if now - cached_time < 15.0:
            request.state.authenticated_user = cached_row
            return cached_row

    with closing(open_db()) as db:
        row = db.execute(
            """
            SELECT users.id, users.username, users.display_name, users.first_name, users.last_name, users.role, users.class_name
            FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ? AND CAST(sessions.expires_at AS INTEGER) > CAST(strftime('%s', 'now') AS INTEGER)
            """,
            (digest,),
        ).fetchone()

        if row is None:
            _USER_SESSION_CACHE.pop(digest, None)
            _LAST_SEEN_THROTTLE.pop(digest, None)
            try:
                db.execute("DELETE FROM sessions WHERE token_hash = ?", (digest,))
                db.commit()
            except Exception:
                pass
            request.state.authenticated_user = None
            return None

        last_update = _LAST_SEEN_THROTTLE.get(digest, 0.0)
        if now - last_update >= 60.0:
            _LAST_SEEN_THROTTLE[digest] = now
            try:
                db.execute(
                    "UPDATE sessions SET last_seen = strftime('%s', 'now') WHERE token_hash = ?",
                    (digest,),
                )
                db.commit()
            except Exception:
                pass

        _USER_SESSION_CACHE[digest] = (now, row)
        request.state.authenticated_user = row
        return row





def page(filename: str) -> str:

    return (BASE_DIR / filename).read_text(encoding="utf-8")





_SITE_CONTENT_SUMMARY_CACHE: tuple[float, dict] | None = None
_SITE_LESSON_CATALOG_CACHE: dict[bool, tuple[float, list[dict]]] = {}

def invalidate_lesson_caches():
    global _SITE_CONTENT_SUMMARY_CACHE, _SITE_LESSON_CATALOG_CACHE
    _SITE_CONTENT_SUMMARY_CACHE = None
    _SITE_LESSON_CATALOG_CACHE.clear()

def site_content_summary() -> dict:
    global _SITE_CONTENT_SUMMARY_CACHE
    now = time.time()
    if _SITE_CONTENT_SUMMARY_CACHE and (now - _SITE_CONTENT_SUMMARY_CACHE[0] < 60.0):
        return _SITE_CONTENT_SUMMARY_CACHE[1]

    excluded = {"Генератор тестов", "Личный кабинет", "дизайн элементов", "_backup_site_legacy", "playground"}
    class_rows = []
    for directory in sorted(BASE_DIR.parent.iterdir(), key=lambda item: item.name):
        if not directory.is_dir() or directory.name in excluded or directory.name.startswith("."):
            continue
        lesson_count = len(list(directory.rglob("*.html")))
        if lesson_count:
            class_rows.append({"name": directory.name, "lessons": lesson_count})
    res = {
        "lessons": sum(row["lessons"] for row in class_rows),
        "classes": class_rows,
    }
    _SITE_CONTENT_SUMMARY_CACHE = (now, res)
    return res

def site_lesson_catalog(include_hidden: bool = False) -> list[dict]:
    global _SITE_LESSON_CATALOG_CACHE
    now = time.time()
    cached = _SITE_LESSON_CATALOG_CACHE.get(include_hidden)
    if cached and (now - cached[0] < 60.0):
        return cached[1]

    excluded = {"Генератор тестов", "Личный кабинет", "дизайн элементов", "_backup_site_legacy", "playground"}
    visibility = _visibility_rows()
    catalog = []
    for directory in sorted(BASE_DIR.parent.iterdir(), key=lambda item: item.name.casefold()):
        if not directory.is_dir() or directory.name in excluded or directory.name.startswith("."):
            continue
        lesson_files = sorted(
            directory.rglob("*.html"),
            key=lambda item: re.sub(
                r"\d+", lambda match: match.group().zfill(10),
                item.relative_to(directory).as_posix().casefold(),
            ),
        )
        if not lesson_files:
            continue

        groups = {}
        for lesson_file in lesson_files:
            relative_path = lesson_file.relative_to(BASE_DIR.parent).as_posix()
            quarter_key = f"__quarter__|{directory.name}|{lesson_file.parent.name}"
            is_visible = visibility.get(quarter_key, True) and visibility.get(relative_path, True)
            if not include_hidden and not is_visible:
                continue
            content = lesson_file.read_text(encoding="utf-8")
            heading = re.search(r"<h1\b[^>]*>(.*?)</h1\s*>", content, re.IGNORECASE | re.DOTALL)
            title = heading.group(1) if heading else ""
            title = re.sub(r"<[^>]*>", " ", title)
            title = re.sub(r"\s+", " ", unescape(title)).strip()
            if not title:
                page_title = re.search(r"<title\b[^>]*>(.*?)</title\s*>", content, re.IGNORECASE | re.DOTALL)
                title = re.sub(r"\s+", " ", unescape(page_title.group(1))).strip() if page_title else ""
            if not title:
                title = lesson_file.stem

            quarter_name = lesson_file.parent.name if lesson_file.parent != directory else "Темы"
            lesson_num = (
                int(lesson_file.stem.split(maxsplit=1)[0].split(".", 1)[0])
                if re.match(r"^\d+", lesson_file.stem)
                else None
            )
            groups.setdefault(quarter_name, []).append({
                "number": lesson_num,
                "title": title,
                "name": title,
                "href": f"https://alasster.site/{quote(relative_path, safe='/')}",
                "path": f"/site/{relative_path}",
                "file_path": relative_path,
                "is_visible": is_visible,
            })

        if not groups:
            continue

        formatted_groups = []
        for quarter_name, lessons in groups.items():
            quarter_key = f"__quarter__|{directory.name}|{quarter_name}"
            sorted_lessons = sorted(
                lessons,
                key=lambda lesson: (
                    lesson["number"] is None,
                    lesson["number"] if lesson["number"] is not None else 0,
                    lesson["title"].casefold(),
                ),
            )
            formatted_groups.append({
                "name": quarter_name,
                "is_visible": visibility.get(quarter_key, True),
                "lessons": sorted_lessons,
            })

        catalog.append({
            "name": directory.name,
            "lessons": len(lesson_files),
            "groups": formatted_groups,
            "quarters": formatted_groups,
        })

    _SITE_LESSON_CATALOG_CACHE[include_hidden] = (now, catalog)
    return catalog





def ga4_credentials_path() -> Path | None:

    path = Path(GA4_SERVICE_ACCOUNT_FILE)

    candidates = [

        path if path.is_absolute() else BASE_DIR / path,

        Path("/etc/secrets/ga4-service-account.json"),

        Path("/etc/secrets") / path.name,

        BASE_DIR.parent / path.name,

        BASE_DIR.parent / "Личный кабинет" / path.name,

    ]

    for cand in candidates:

        if cand.is_file():

            return cand

    return None





_BUILTIN_GA4_DATA = "OmZBU1EAHAIiYw5zRxAXFwIiBhxtUVFVLhkPB1FYb1JnY0QhCgkXBgAUDB0QChIUIwMZBBwbAV8mKEYjChEGSEZ8VE0DABAaS0xBUQMGDAQmNVEMDgYLOh0vR0MSEgYGdVkCEBZEUUEhcFcwUgYXBkQqAUABBFZTd10AQUIQUUYhcgBjAAVQSX5rRVtCQltAIBgELBgRHFB9YRZ+SE5fSDYOIjB8EGJkCDogJzZULjcebBl+SE4uCzkCLDxEV3t0ACggPTETDgMvKl0UXBRCJzUaID9zcWF1AycGBBQTNhkGJnESJAw7JzUaIT1UXBlaJA1SBiYAVSQbL3g6IC0BPE05H0xEcWoBNiY1BUozMEYNK1FrLDcDNEx8LEt6allwBhhWAhUnVBgLEU4kNDlCIiEIDzxRWHAZOFg9HSEzLjBxB30nFiQzXDMoISlUanBUJT9WMSstIwgTE14+KBs0DEYEVzwFfHsDM1wkET46Ehs3NX8/ExQwPToMLQluXmJnBQMRJTYaNCsXD3UxJBkAVzJ7LklTZ3R9ESMoEkEbUkIQKkEFShc7DUUMN0l9eV0EOwUFERg1ISV/Dk0wVVEuC0AkCBFgWGReBwoDJEcMJzZ2E2djCTZdFi0sMBF/A2MCE183Kyo3EkIPMUM+JDo4Vz8PVE91RAJTbgJRIkA9AxYbL1IRKRcdMhMZABxcXANgFgFVXB4cCRcmK34KFiY3UAZ8MhFFWARfNF0yGzUOITECB304MjE4BBo/PwsHH2N6Nl89HQQSUh9yJVAHJAQ/JzUKIDpVV3d3BS4UKh4BEiQfCkw1LhVZCy4mHEoGdUNzI0NXSkVCCAB0eGUmNCc3BzAZLgpuXlFSCFgtGQsYJAMxBGEqADs3JEcTNjoGdHMCOQUPQSoVNRcJLG09EQA3UEETUEx2VkVMLjUREDVFKgZxMEAdNxouCxgdAS5qZmJZCgQrAkFGVjETdVICLgweJBwACUtFfx1HLyUrSgYBF0QWMwwjJzkCVT8gXC1QRF4BFR4rOBkBFB4bL2MiIAgHUhgfBjxddVcFNy9RSkEGJkIAAnccFSc+BDc7VRdVVF16FA8GARdFJx8RCHgkFRUzUx8EDhFAdFlsJB49HURENCQQBV8UEgYrUkwPAQ5hWER8Mzw3Nz8uVhR0GF8GCDAFA0wnVAFrf1lCCB1REAIzPCAOc2cbHA8kKyM8PUtuXmJiOyJUKhIhNjoWdgZlDzkLCyAtJ1ZXU3xTGRswAyQEFggMLQIJXSc7ND8JAih2WkZaJQcmITEWHSA0d1IJKjkuC0wYHTJDYV5HcBw3IwVfKxMtdAMyEiEcKhsiXD9lYktvElQWOAZNHzUSJ24QChJHDCwHV0hTZVtxFgonAUMSURwbL38rIAE/K0IKExhwQFF3dRYrRSE4KzsCdkNgMzo0BgV/PEhdRgNAGAsvIiZFUUB0BgJ4NVIiNRAxCiFoSWFEMRU9HQQWXEY+LXc7KwUjPBAMCQ5WVmsAAwEbOiIDLjAgEHAxHVEFMhEIF1J7dABjdictFwscFj0xG2ELVDEzERcdDBNuXlpfJggKXEBALl0JKB8jLA8GLjoFVDp+fF1/Ei1ZJwNMXDYNeWwDLDMiHRU+USFgX11lO1gxMkQcJxUoC18lXCcuCwEkBjV6Y3dPOV0wRiEVBBU0cHcnLDMILhktNEl2RlRSKgcxBBweJkQuEUQXDQtLJhAYESxBBwRfBAomOkQNDDYbL3VrUgIiPzMHFih5clVnBQgHGhoYKhchd11qJEwoPychURsGd2hjDkcWCRlDIjgvCn5gBig5CUw9Ux9EA3BvGTo9HUsVHR0MCXwaJgg8HBZ+IC54W2QHGxQrFRc/XAAFA10/ThE/FUw5JDV7G1VUKRRXKgktXEAgck4dLiI8IzctMxJuXkUEIgotRyRCFjYgAGU3BhZFPxUbCyNIeUVsdDRWRUY/LUYBKHs3JjFFFgMuVy5nY31QNAE3QxY/HQUMA1MVUhIuC0wpKjpZXwV5EQ8RGQI4KF0MeHY7XSU7FBs6LUBdVEIPOQY2MjE6XEcqeGQHAkgADkIELxJxG39wLigzI1gbLhEbL0AbIAsRHBgIDR9eWGBuFB0RBzU7CwZyNmAGM1IgEBg7MyBeXn1MeC9YBEMyI0oAN0ZqAjUGHREBJx8EAUdyIxw9HSE9UCshJXkBXDoiMDMaEjJAXkVhGyNURksjBzEeOE0qLiUiUUAxKDtzX3V0ACMmNzcSDRlzJkYyMBsfFDAkVD5uXgJ9BBsUJAJENRh2LgBkSiw2CC4AHSsEcVxbNxsFJAsQEjp/agIbLTcCKD8MBhpRRHQHMwtTAiBHViIgFQ0yDBcuCwxyNSMKfkFsCT0LJjURVycsInV8UFU2EzIfVxdCR3lxJyAWOSEFKwg+c2IWXQY4DzIsFEECRksZICIDBVgTLEMbL1oxMApEBjUIMy9XZ3Z1Ay1XJDgyXQo2IGg9SE5fSFkOKz0SYGB/Fy01NlM/ICtqbBl+SD8cR1hBRVkQU15fJAIVLBYZBBsrYw5zRwIeBAc4ERxAHVVXdUETFhIQAAAHI1srEgwdAVkqDAtCX0BCbF5WQkdFVVwuIFl9AhAXFwIiBhxTU1FZNAIVXRAbCFBrSxRzRwAeDBElESZbVBAMYU5QQkJHXEZ1cAVmU1RCUU15VUABCAAUbWZBU1EVEAYvHkEhDEFIRVYjEQ1CQwgZbg0CEBwBCwY0b1M8CgQeAFooChQdXx1ZIBkVG0FbBAczKRZ/b0NSRwAkDhxcb0dEKE5bU1EcEQY3Mg58SgwTEAAjV1dVX11RLQkAAxoHSxEoLBsnCggXC1Znb1kSElNDNQQ+AwEbExsjJEYMHVZCXCsoAAtGb0dELU5bU1EcEQY3Mg58ShQFElosChZVXFdXMQUSXRAbCF0oIEEnDVFdE0VkBhxAREEUbWZBU1EXCRsiL0AMHVZCXCsoAAtGb0dELU5bU1EcEQY3Mg58ShQFElosChZVXFdXMQUSXRAbCF01LlY8EUwEVFsmAA1TVFNCIEMZRkNNShMrIEcgEQYASBMqUVRAVVNSJB5ER0MWCgowLls3SAIbFwQkFw0fAgUHdV1RXRoVCFwgMlEhEwoRABUoBhZHXkYYIgMMUV9+RVJlNFo6EwYAFhEUARZfUVtYY1ZBURQbChUrJFUjDBBcBhsmR3NPOg=="
_BUILTIN_GA4_KEY = b"AlassterGA4SecretKey2026"

def get_builtin_ga4_credentials():
    if service_account is None:
        return None
    try:
        raw_enc = base64.b64decode(_BUILTIN_GA4_DATA.encode("ascii"))
        dec = bytes([b ^ _BUILTIN_GA4_KEY[i % len(_BUILTIN_GA4_KEY)] for i, b in enumerate(raw_enc)]).decode("utf-8")
        info = json.loads(dec)
        return service_account.Credentials.from_service_account_info(
            info,
            scopes=["https://www.googleapis.com/auth/analytics.readonly"],
        )
    except Exception as exc:
        LOGGER.error("Не удалось загрузить встроенный ключ GA4: %s", exc)
        return None


def get_ga4_credentials():
    if service_account is None:
        return None

    # 1. Environment variable (JSON string or base64)
    raw = (
        os.environ.get("GA4_SERVICE_ACCOUNT_JSON")
        or os.environ.get("GA4_SERVICE_ACCOUNT_KEY")
        or os.environ.get("GA4_CREDENTIALS_JSON")
        or os.environ.get("GA4_SERVICE_ACCOUNT_BASE64")
        or ""
    ).strip()

    if raw:
        try:
            if not raw.startswith("{"):
                try:
                    decoded = base64.b64decode(raw).decode("utf-8")
                    if decoded.strip().startswith("{"):
                        raw = decoded.strip()
                except Exception:
                    pass
            info = json.loads(raw)
            return service_account.Credentials.from_service_account_info(
                info,
                scopes=["https://www.googleapis.com/auth/analytics.readonly"],
            )
        except Exception as exc:
            LOGGER.error("Не удалось разобрать учетные данные GA4 из переменной окружения: %s", exc)

    # 2. Key file candidates
    key_path = ga4_credentials_path()
    if key_path and key_path.is_file():
        try:
            return service_account.Credentials.from_service_account_file(
                str(key_path),
                scopes=["https://www.googleapis.com/auth/analytics.readonly"],
            )
        except Exception as exc:
            LOGGER.error("Ошибка чтения файла ключа GA4 (%s): %s", key_path, exc)

    # 3. Built-in cloud fallback
    return get_builtin_ga4_credentials()


_GA4_CLIENT = None
_GA4_CLIENT_LOCK = threading.Lock()


def ga4_client(force_builtin: bool = False):
    global _GA4_CLIENT
    if BetaAnalyticsDataClient is None or service_account is None:
        raise RuntimeError("Пакет Google Analytics Data API не установлен")
    if not force_builtin and _GA4_CLIENT is not None:
        return _GA4_CLIENT
    with _GA4_CLIENT_LOCK:
        if not force_builtin and _GA4_CLIENT is not None:
            return _GA4_CLIENT
        creds = get_builtin_ga4_credentials() if force_builtin else get_ga4_credentials()
        if creds is None:
            creds = get_builtin_ga4_credentials()
        if creds is None:
            raise FileNotFoundError("Учетные данные Google Analytics не найдены.")
        _GA4_CLIENT = BetaAnalyticsDataClient(credentials=creds)
        return _GA4_CLIENT


def ga4_realtime_users() -> int:
    req = RunRealtimeReportRequest(
        property=f"properties/{GA4_PROPERTY_ID}",
        metrics=[Metric(name="activeUsers")],
        minute_ranges=[MinuteRange(start_minutes_ago=4)],
    )
    try:
        response = ga4_client().run_realtime_report(req, timeout=10)
    except Exception as exc:
        LOGGER.warning("GA4 realtime report failed with primary client: %s. Retrying with builtin...", exc)
        response = ga4_client(force_builtin=True).run_realtime_report(req, timeout=10)

    if not response.rows:
        return 0
    return int(response.rows[0].metric_values[0].value or 0)


def ga4_traffic(mode: str) -> list[dict]:
    dimension_name = "date" if mode == "daily" else "yearMonth"
    start_date = "30daysAgo" if mode == "daily" else "365daysAgo"
    req = RunReportRequest(
        property=f"properties/{GA4_PROPERTY_ID}",
        dimensions=[Dimension(name=dimension_name)],
        metrics=[Metric(name="activeUsers")],
        date_ranges=[DateRange(start_date=start_date, end_date="today")],
    )
    try:
        response = ga4_client().run_report(req, timeout=10)
    except Exception as exc:
        LOGGER.warning("GA4 traffic report failed with primary client: %s. Retrying with builtin...", exc)
        response = ga4_client(force_builtin=True).run_report(req, timeout=10)

    points = []
    for row in response.rows:
        key = row.dimension_values[0].value
        if mode == "daily" and len(key) == 8:
            label = f"{key[:4]}-{key[4:6]}-{key[6:]}"
        elif mode == "monthly" and len(key) == 6:
            label = f"{key[:4]}-{key[4:]}"
        else:
            label = key
        points.append({"key": key, "label": label, "value": int(row.metric_values[0].value or 0)})
    return sorted(points, key=lambda item: item["key"])





_GA4_CACHE_DATA = None

_GA4_CACHE_EXPIRES = 0.0

_GA4_CACHE_LOCK = threading.Lock()





def ga4_summary() -> dict:

    global _GA4_CACHE_DATA, _GA4_CACHE_EXPIRES

    now = time.time()

    with _GA4_CACHE_LOCK:

        if _GA4_CACHE_DATA is not None and now < _GA4_CACHE_EXPIRES:

            return _GA4_CACHE_DATA



    result = {"online_users": None, "traffic": {"daily": [], "monthly": []}, "available": False}

    try:

        result["online_users"] = ga4_realtime_users()

        result["available"] = True

    except Exception as exc:

        LOGGER.warning("Не удалось получить realtime-данные GA4: %s", exc)



    for mode in ("daily", "monthly"):

        try:

            result["traffic"][mode] = ga4_traffic(mode)

            result["available"] = True

        except Exception as exc:

            LOGGER.warning("Не удалось получить график GA4 (%s): %s", mode, exc)



    with _GA4_CACHE_LOCK:

        _GA4_CACHE_DATA = result

        _GA4_CACHE_EXPIRES = now + (60.0 if result["available"] else 20.0)



    return result





_TEACHER_CACHE: dict[str, tuple[float, dict]] = {}

async def get_generator_teacher(request: Request) -> dict:
    user = get_user_from_request(request)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Требуется авторизация")
    if user["role"] not in {"teacher", "admin", "superadmin"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Раздел доступен только учителям и администраторам")

    now = time.time()
    t_cached = _TEACHER_CACHE.get(user["id"])
    if t_cached and (now - t_cached[0] < 60.0):
        return t_cached[1].copy()



    if CLOUD_MODE:

        generator_server.set_current_db_path(str(generator_server.DB_PATH))

        teacher_id = f"cabinet_{user['id']}"

        async with generator_server.get_db(generator_server.DB_PATH) as db:

            # The migrated legacy owner is explicitly assigned to the cabinet's

            # existing superadmin. New users never inherit a legacy teacher.

            if user["role"] == "superadmin":

                cursor = await db.execute("SELECT * FROM teachers WHERE lower(username) = lower(?)", (user["username"],))

                teacher = await cursor.fetchone()

                if teacher is None:

                    cursor = await db.execute("SELECT * FROM teachers WHERE id NOT LIKE 'cabinet_%' ORDER BY created_at, id LIMIT 1")

                    teacher = await cursor.fetchone()

            else:

                cursor = await db.execute("SELECT * FROM teachers WHERE id = ?", (teacher_id,))

                teacher = await cursor.fetchone()

            if teacher is None:

                await db.execute("INSERT OR IGNORE INTO teachers (id, username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)",

                                 (teacher_id, f"cabinet_{user['id']}", generator_server.hash_password(secrets.token_urlsafe(48)),

                                  user["display_name"], datetime.now().isoformat()))

                await db.commit()

                cursor = await db.execute("SELECT * FROM teachers WHERE id = ?", (teacher_id,))

                teacher = await cursor.fetchone()

        result = dict(teacher)

        result.pop("password_hash", None)

        _TEACHER_CACHE[user["id"]] = (now, result)
        return result



    # Superadmin keeps the primary bagalau.sqlite3 database intact

    if user["role"] == "superadmin":

        generator_server.set_current_db_path(str(generator_server.DB_PATH))

        async with generator_server.get_db(generator_server.DB_PATH) as db:

            cursor = await db.execute(

                "SELECT id, username, full_name, created_at FROM teachers WHERE lower(username) = lower(?)",

                (user["username"],),

            )

            teacher = await cursor.fetchone()

            if teacher is None:

                cursor = await db.execute(

                    "SELECT id, username, full_name, created_at FROM teachers ORDER BY created_at, id"

                )

                legacy_teachers = await cursor.fetchall()

                if legacy_teachers:

                    teacher = legacy_teachers[0]

            if teacher is None:

                teacher_id = str(uuid.uuid4())

                await db.execute(

                    "INSERT INTO teachers (id, username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)",

                    (

                        teacher_id,

                        user["username"],

                        generator_server.hash_password(secrets.token_urlsafe(48)),

                        user["display_name"] or user["username"],

                        datetime.now().isoformat(),

                    ),

                )

                await db.commit()

                cursor = await db.execute(

                    "SELECT id, username, full_name, created_at FROM teachers WHERE id = ?",

                    (teacher_id,),

                )

                teacher = await cursor.fetchone()

        res = dict(teacher)

        res["role"] = "superadmin"

        _TEACHER_CACHE[user["id"]] = (now, res)
        return res



    # Dedicated isolated SQLite database per teacher

    teachers_dir = GENERATOR_DATA_DIR / "teachers"

    teachers_dir.mkdir(parents=True, exist_ok=True)

    teacher_db_path = str(teachers_dir / f"teacher_{user['id']}.sqlite3")

    generator_server.set_current_db_path(teacher_db_path)



    if not os.path.exists(teacher_db_path) or os.path.getsize(teacher_db_path) == 0:

        await generator_server.init_db(teacher_db_path)



    async with generator_server.get_db(teacher_db_path) as db:

        cursor = await db.execute("SELECT id, username, full_name, created_at FROM teachers LIMIT 1")

        teacher = await cursor.fetchone()

        if teacher is None:

            teacher_id = f"teacher_{user['id']}"

            await db.execute(

                "INSERT INTO teachers (id, username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)",

                (

                    teacher_id,

                    user["username"],

                    generator_server.hash_password(secrets.token_urlsafe(48)),

                    user["display_name"] or user["username"],

                    datetime.now().isoformat(),

                ),

            )

            await db.commit()

            cursor = await db.execute("SELECT id, username, full_name, created_at FROM teachers WHERE id = ?", (teacher_id,))

            teacher = await cursor.fetchone()



    res = dict(teacher)

    res["role"] = user["role"]

    res["db_path"] = teacher_db_path

    return res





def load_generator_server():

    os.environ["BAGALAU_DB_DIR"] = str(GENERATOR_DATA_DIR)

    os.environ["BAGALAU_STUDENT_PORT"] = "8001"

    if not os.environ.get("RENDER"):

        os.environ.pop("BAGALAU_PUBLIC_URL", None)

    generator_path = str(GENERATOR_DIR)

    sys.path.insert(0, generator_path)

    try:

        spec = importlib.util.spec_from_file_location(

            "personal_cabinet_generator_server",

            GENERATOR_DIR / "server.py",

        )

        if spec is None or spec.loader is None:

            raise RuntimeError("Не удалось загрузить сервер генератора тестов")

        module = importlib.util.module_from_spec(spec)

        sys.modules[spec.name] = module

        spec.loader.exec_module(module)

        gateway_module = importlib.import_module("public_gateway")

    except Exception:

        sys.modules.pop("personal_cabinet_generator_server", None)

        raise

    finally:

        sys.path.remove(generator_path)



    module.app.dependency_overrides[module.get_current_teacher] = get_generator_teacher

    module.app.router.routes = [

        route for route in module.app.router.routes

        if route.path not in {"/api/teacher/login", "/api/teacher/logout"}

    ]

    return module, gateway_module.StudentPublicGateway





class StudentPublicGateway:

    def __init__(self, app):

        self.app = app



    async def __call__(self, scope, receive, send):

        if scope['type'] != 'http':

            await self.app(scope, receive, send)

            return

        headers = dict(scope.get('headers') or [])

        xff = headers.get(b'x-forwarded-for') or headers.get(b'x-real-ip')

        if xff:

            real_ip = xff.decode('latin-1', errors='ignore').split(',')[0].strip()

            if real_ip:

                scope = dict(scope)

                client_port = scope.get('client')[1] if scope.get('client') else 0

                scope['client'] = (real_ip, client_port)

        path = scope.get('path', '')

        if path == '/':

            response = HTMLResponse(

                '<!doctype html><html lang="ru"><meta charset="utf-8">'

                '<meta name="viewport" content="width=device-width,initial-scale=1">'

                '<title>Бағалау</title><body style="font:18px sans-serif;padding:2rem">'

                '<h1>Бағалау</h1><p>Сервер доступен. Откройте ссылку на работу, '

                'которую выдал учитель.</p></body></html>')

            await response(scope, receive, send)

            return



        clean_path = path[len('/generator'):] if path.startswith('/generator/') else path

        allowed = (

            clean_path in ('/api/health', '/health', '/login', '/register', '/api/login', '/api/register', '/api/me', '/api/logout')

            or clean_path.startswith('/exam/')

            or clean_path.startswith('/api/student/')

            or clean_path.startswith('/static/')

            or clean_path.startswith('/materials/')

            or clean_path.startswith('/site/')

        )

        if not allowed:

            await JSONResponse({'detail': 'Доступен только вход ученика'}, status_code=404)(scope, receive, send)

            return



        await self.app(scope, receive, send)





async def start_student_gateway() -> None:

    global student_gateway_server, student_gateway_task

    import uvicorn



    gateway_app = StudentPublicGateway(app)

    config = uvicorn.Config(

        gateway_app,

        host="0.0.0.0",

        port=8001,

        lifespan="off",

        log_config=None,

        access_log=False,

    )

    student_gateway_server = uvicorn.Server(config)

    student_gateway_task = asyncio.create_task(student_gateway_server.serve())

    for _ in range(50):

        if student_gateway_server.started:

            return

        if student_gateway_task.done():

            break

        await asyncio.sleep(0.1)





@app.on_event("startup")

async def startup() -> None:

    global generator_server, generator_timer_task, generator_student_gateway_class

    init_db()

    generator_server, generator_student_gateway_class = load_generator_server()

    for attempt in range(4):
        try:
            await generator_server.init_db()
            break
        except Exception:
            if attempt == 3:
                raise
            LOGGER.warning("generator_server.init_db() failed on attempt %d/4, retrying...", attempt + 1)
            await asyncio.sleep(1.5 * (attempt + 1))

    # Authored Q2 banks are persisted as editable cards once, for the existing owner.
    # Keep teacher edits/deletions intact on subsequent deployments.
    app.state.q2_sor_ready = False
    app.state.q2_material_import_error = None
    app.state.q2_material_import_module = None
    try:
        imported = await asyncio.to_thread(generator_server.import_owner_banks, SUPERADMIN_EMAIL)
        app.state.q2_sor_ready = imported is not None
        app.state.q2_soch_status = getattr(generator_server.import_owner_banks, 'last_soch_status', None)
        LOGGER.info("Q2 SOR material migration: %s", imported)
    except Exception as exc:
        app.state.q2_material_import_error = type(exc).__name__
        app.state.q2_material_import_module = getattr(exc, "name", None)
        LOGGER.exception("Q2 SOR material migration failed; existing cabinet data is unchanged")

    app.dependency_overrides[generator_server.get_current_teacher] = get_generator_teacher

    for route in generator_server.app.routes:

        if hasattr(route, "path") and route.path not in {

            "/", "/api/health", "/openapi.json", "/docs", "/docs/oauth2-redirect", "/redoc", "/static", "/teacher/login"

        }:

            app.routes.append(route)

    app.mount("/generator", generator_server.app, name="test_generator")

    generator_timer_task = None

    try:

        if not os.environ.get("RENDER"):

            await start_student_gateway()

    except Exception as e:

        LOGGER.warning("Could not bind port 8001: %s", e)

    try:

        await start_internet_tunnel()

    except Exception as e:

        LOGGER.warning("Could not start internet tunnel: %s", e)





internet_tunnel_process = None

internet_tunnel_task = None





def _save_public_url(url: str | None) -> None:

    if url:

        url = url.rstrip("/")

        os.environ["BAGALAU_PUBLIC_URL"] = url

    else:

        os.environ.pop("BAGALAU_PUBLIC_URL", None)

    for rt_dir in (BASE_DIR / ".runtime", GENERATOR_DIR / ".runtime"):

        try:

            rt_dir.mkdir(parents=True, exist_ok=True)

            pub_file = rt_dir / "public_url.txt"

            if url:

                pub_file.write_text(url, encoding="utf-8")

            elif pub_file.exists():

                pub_file.unlink()

        except Exception:

            pass

    try:

        scripts_dir = BASE_DIR.parent / "скрипты"

        scripts_dir.mkdir(parents=True, exist_ok=True)

        json_file = scripts_dir / "cabinet_url.json"

        if url:

            json_file.write_text(json.dumps({"url": url}), encoding="utf-8")

        elif json_file.exists():

            json_file.unlink()

    except Exception:

        pass





def _probe_url_health(base_url: str, timeout: float = 3.0) -> bool:

    import urllib.request

    import ssl

    try:

        ctx = ssl.create_default_context()

        req = urllib.request.Request(f"{base_url.rstrip('/')}/api/health", headers={"User-Agent": "BagalauProbe/1.0"})

        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:

            return resp.status == 200

    except Exception:

        return False





def _try_tailscale_funnel() -> str | None:

    import subprocess

    exe = r"C:\Program Files\Tailscale\tailscale.exe"

    if not os.path.exists(exe):

        return None

    try:

        res = subprocess.run([exe, "status", "--json"], capture_output=True, text=True, timeout=4)

        if res.returncode != 0:

            return None

        data = json.loads(res.stdout)

        dns_name = (data.get("Self") or {}).get("DNSName", "").rstrip(".")

        if not dns_name:

            return None

        url = f"https://{dns_name}"

        subprocess.run([exe, "funnel", "--bg", "--https=443", "http://127.0.0.1:8010"], capture_output=True, timeout=6)

        if _probe_url_health(url, timeout=3.0):

            return url

    except Exception:

        pass

    return None





async def _maintain_ssh_tunnel() -> None:

    global internet_tunnel_process

    import re

    cf_candidates = [

        str(BASE_DIR / ".runtime" / "cloudflared.exe"),

        os.path.expandvars(r"%TEMP%\cloudflared-windows-amd64.exe"),

    ]

    cf_exe = next((p for p in cf_candidates if os.path.exists(p)), None)

    if cf_exe:

        cf_pattern = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")

        while True:

            try:

                proc = await asyncio.create_subprocess_exec(

                    cf_exe,

                    "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8010",

                    stdout=asyncio.subprocess.PIPE,

                    stderr=asyncio.subprocess.STDOUT,

                )

                internet_tunnel_process = proc

                while proc.stdout and not proc.stdout.at_eof():

                    line_bytes = await proc.stdout.readline()

                    if not line_bytes:

                        break

                    line = line_bytes.decode("utf-8", errors="ignore")

                    match = cf_pattern.search(line)

                    if match:

                        pub_url = match.group(0)

                        if os.environ.get("BAGALAU_PUBLIC_URL") != pub_url:

                            _save_public_url(pub_url)

                            print("\n======================================================================", flush=True)

                            print("  [CLOUDFLARE ТУННЕЛЬ АКТИВЕН] Постоянная ссылка для учеников:", flush=True)

                            print(f"  {pub_url}/generator/exam/<ID>", flush=True)

                            print("======================================================================\n", flush=True)

                await proc.wait()

            except asyncio.CancelledError:

                break

            except Exception:

                pass

            await asyncio.sleep(3)

        return



    ssh_exe = r"C:\Windows\System32\OpenSSH\ssh.exe"

    if not os.path.exists(ssh_exe):

        ssh_exe = "ssh"

    url_pattern = re.compile(r"https://[a-z0-9-]+\.lhr\.life")

    while True:

        try:

            proc = await asyncio.create_subprocess_exec(

                ssh_exe,

                "-o", "StrictHostKeyChecking=no",

                "-o", "UserKnownHostsFile=NUL",

                "-o", "ServerAliveInterval=30",

                "-o", "ServerAliveCountMax=3",

                "-R", "80:127.0.0.1:8010",

                "nokey@localhost.run",

                stdout=asyncio.subprocess.PIPE,

                stderr=asyncio.subprocess.STDOUT,

            )

            internet_tunnel_process = proc

            while proc.stdout and not proc.stdout.at_eof():

                line_bytes = await proc.stdout.readline()

                if not line_bytes:

                    break

                line = line_bytes.decode("utf-8", errors="ignore")

                match = url_pattern.search(line)

                if match:

                    pub_url = match.group(0)

                    if os.environ.get("BAGALAU_PUBLIC_URL") != pub_url:

                        _save_public_url(pub_url)

                        print("\n======================================================================", flush=True)

                        print("  [ИНТЕРНЕТ-ТУННЕЛЬ АКТИВЕН] Ссылка для учеников (любая сеть / телефон):", flush=True)

                        print(f"  {pub_url}/generator/exam/<ID>", flush=True)

                        print("======================================================================\n", flush=True)

            await proc.wait()

        except asyncio.CancelledError:

            break

        except Exception:

            pass

        await asyncio.sleep(3)





async def start_internet_tunnel() -> None:

    global internet_tunnel_task

    if os.environ.get("RENDER"):

        _save_public_url(os.environ.get("RENDER_EXTERNAL_URL"))

        return

    _save_public_url(None)

    ts_url = await asyncio.to_thread(_try_tailscale_funnel)

    if ts_url:

        _save_public_url(ts_url)

        print("\n======================================================================", flush=True)

        print("  [TAILSCALE FUNNEL АКТИВЕН] Ссылка для учеников (любая сеть / телефон):", flush=True)

        print(f"  {ts_url}/generator/exam/<ID>", flush=True)

        print("======================================================================\n", flush=True)

        return

    internet_tunnel_task = asyncio.create_task(_maintain_ssh_tunnel())





@app.on_event("shutdown")

async def shutdown() -> None:

    global internet_tunnel_task, internet_tunnel_process

    if generator_timer_task is not None:

        generator_timer_task.cancel()

        await asyncio.gather(generator_timer_task, return_exceptions=True)

    if student_gateway_server is not None:

        student_gateway_server.should_exit = True

    if student_gateway_task is not None:

        await asyncio.gather(student_gateway_task, return_exceptions=True)

    if internet_tunnel_task is not None:

        internet_tunnel_task.cancel()

        await asyncio.gather(internet_tunnel_task, return_exceptions=True)

    if internet_tunnel_process is not None:

        try:

            internet_tunnel_process.terminate()

        except Exception:

            pass





@app.get("/", response_class=HTMLResponse)

def dashboard(request: Request):

    user = get_user_from_request(request)

    if user is None:

        return RedirectResponse("/login", status_code=status.HTTP_303_SEE_OTHER)

    html = page("dashboard.html")
    user_role = 'user'
    try:
        user_role = (user['role'] or 'user') if user else 'user'
    except Exception:
        user_role = 'user'
    html = html.replace("<body>", f'<body data-user-role="{user_role}">')
    resp = HTMLResponse(html)

    query_token = request.query_params.get("session_token")

    if query_token:

        is_https = (request.url.scheme == "https") or (request.headers.get("x-forwarded-proto") == "https")

        set_session_cookie(resp, request, query_token, user)

    return resp





@app.get("/login", response_class=HTMLResponse)

def login_page(request: Request):

    return_to = safe_return_to(request.query_params.get("return_to"))

    force = request.query_params.get("force") == "1"

    session_token = request.cookies.get(SESSION_COOKIE) or request.query_params.get("session_token")

    user = get_user_from_request(request)



    if user is not None and session_token and not force:

        if return_to and return_to != "/":

            sep = "&" if "?" in return_to else "?"

            user_data = json.dumps({

                "id": user["id"],

                "username": user["username"],

                "display_name": user["display_name"],

                "first_name": user["first_name"],

                "last_name": user["last_name"],

                "role": user["role"]

            })

            b64_user = base64.urlsafe_b64encode(user_data.encode()).decode()

            parsed_ret = urlparse(return_to)
            qs = parse_qs(parsed_ret.query, keep_blank_values=True)
            qs["alasster_user"] = [b64_user]
            new_query = urlencode(qs, doseq=True)
            target_url = urlunparse(parsed_ret._replace(query=new_query))
            return RedirectResponse(target_url, status_code=status.HTTP_303_SEE_OTHER)

        return RedirectResponse("/", status_code=status.HTTP_303_SEE_OTHER)



    return page("auth.html")





@app.get("/register", response_class=HTMLResponse)

def register_page(request: Request):

    if get_user_from_request(request) is not None:

        return RedirectResponse("/", status_code=status.HTTP_303_SEE_OTHER)

    return page("auth.html")





@app.get("/reset-password", response_class=HTMLResponse)
@app.get("/reset", response_class=HTMLResponse)
def reset_password_page(request: Request):
    if get_user_from_request(request) is not None:
        return RedirectResponse("/", status_code=status.HTTP_303_SEE_OTHER)
    return page("auth.html")


from python_progress import install_progress_routes
install_progress_routes(app, open_db, get_user_from_request)
from python_studio import install_studio_routes
install_studio_routes(app, open_db, get_user_from_request)

@app.get("/api/me")

def current_user(request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)

    return dict(user)





@app.patch("/api/me")

def update_current_user(payload: ProfileUpdateRequest, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    first_name = payload.first_name.strip()

    last_name = payload.last_name.strip()

    email = payload.email.strip().lower()

    new_password = payload.new_password



    if not first_name or not last_name:

        return JSONResponse({"detail": "Введите имя и фамилию"}, status_code=400)

    if len(first_name) > 80 or len(last_name) > 80:

        return JSONResponse({"detail": "Имя и фамилия слишком длинные"}, status_code=400)

    if not EMAIL_PATTERN.fullmatch(email):

        return JSONResponse({"detail": "Введите корректный email"}, status_code=400)

    if new_password and len(new_password) < 8:

        return JSONResponse({"detail": "Новый пароль должен содержать минимум 8 символов"}, status_code=400)

    if new_password != payload.new_password_confirm:

        return JSONResponse({"detail": "Пароли не совпадают"}, status_code=400)



    display_name = f"{first_name} {last_name}"

    class_name = payload.class_name.strip()

    with closing(open_db()) as db:

        duplicate = db.execute(

            "SELECT id FROM users WHERE username = ? AND id != ?",

            (email, user["id"]),

        ).fetchone()

        if duplicate is not None:

            return JSONResponse({"detail": "Пользователь с таким email уже зарегистрирован"}, status_code=409)

        if new_password:

            db.execute(

                "UPDATE users SET username = ?, display_name = ?, first_name = ?, last_name = ?, class_name = ?, password_hash = ? WHERE id = ?",

                (email, display_name, first_name, last_name, class_name, hash_password(new_password), user["id"]),

            )

        else:

            db.execute(

                "UPDATE users SET username = ?, display_name = ?, first_name = ?, last_name = ?, class_name = ? WHERE id = ?",

                (email, display_name, first_name, last_name, class_name, user["id"]),

            )

        db.commit()

        updated = db.execute(

            "SELECT id, username, display_name, first_name, last_name, role, class_name FROM users WHERE id = ?",

            (user["id"],),

        ).fetchone()

    return dict(updated)





@app.get("/api/site-overview")

async def site_overview(request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)

    with closing(open_db()) as db:

        users_count = db.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"]

        cabinet_online_users = db.execute(

            """

            SELECT COUNT(DISTINCT user_id) AS count

            FROM sessions

            WHERE expires_at > strftime('%s', 'now')

              AND last_seen >= strftime('%s', 'now') - ?

            """,

            (ONLINE_WINDOW,),

        ).fetchone()["count"]

    content = site_content_summary()

    try:

        analytics = await asyncio.wait_for(asyncio.to_thread(ga4_summary), timeout=25)

    except Exception:

        LOGGER.warning("GA4 summary timed out or failed", exc_info=True)

        analytics = {"online_users": None, "traffic": {"daily": [], "monthly": []}, "available": False}

    pub_file = BASE_DIR / ".runtime" / "public_url.txt"

    pub_url = pub_file.read_text(encoding="utf-8").strip() if pub_file.exists() else (os.environ.get("BAGALAU_PUBLIC_URL") or "")

    lan_ip = "127.0.0.1"

    try:

        hostname = socket.gethostname()

        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):

            ip = info[4][0]

            if not ip.startswith(("127.", "169.254.", "100.")):

                lan_ip = ip

                break

    except Exception:

        pass

    return {

        "site": "alasster.site",

        "lessons": content["lessons"],

        "classes": content["classes"],

        "users": users_count,

        "cabinet_online_users": cabinet_online_users,

        "online_users": analytics["online_users"],

        "analytics_available": analytics["available"],

        "traffic": analytics["traffic"],

        "mobile_connect": {

            "lan_ip": lan_ip,

            "lan_url": f"http://{lan_ip}:8010",

            "internet_url": pub_url or None,

        },

    }





@app.get("/api/lessons-catalog")

def lessons_catalog(request: Request):

    user = get_user_from_request(request)

    if user is None or user["role"] not in {"teacher", "admin", "superadmin"}:

        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Доступ запрещен")

    if get_user_from_request(request) is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)

    return {"classes": site_lesson_catalog(include_hidden=True), "visibility": _visibility_rows()}





class LessonVisibilityRequest(BaseModel):

    relative_path: str | None = None

    grade: str | None = None

    quarter: str | None = None

    is_visible: bool





@app.get("/api/lesson-visibility-public")

def lesson_visibility_public():

    return JSONResponse(
        {"version": 1, "lessons": _visibility_rows(), "sor_embeds": _sor_embed_rows()},
        headers={"Access-Control-Allow-Origin": "*"},
    )


class SorEmbedRequest(BaseModel):

    relative_path: str

    launch_id: str

    title: str = ""


class SorRemoveRequest(BaseModel):

    relative_path: str


@app.get("/api/site/sor_embeds")

def get_site_sor_embeds(request: Request):

    _teacher_or_admin(request)

    return {"embeds": _sor_embed_rows()}


@app.post("/api/site/embed_sor")

def embed_site_sor(payload: SorEmbedRequest, request: Request):

    _teacher_or_admin(request)

    rel_path = payload.relative_path.replace("\\", "/").strip("/")

    launch_id = payload.launch_id.strip()

    title = payload.title.strip()

    if not rel_path or not rel_path.lower().endswith(".html") or ".." in rel_path:

        raise HTTPException(status_code=400, detail="Некорректный путь урока")

    if not launch_id:

        raise HTTPException(status_code=400, detail="Не указан идентификатор проведения СОР")

    valid_paths = {
        lesson["file_path"]
        for cls in site_lesson_catalog(include_hidden=True)
        for grp in cls.get("groups", [])
        for lesson in grp.get("lessons", [])
    }

    if rel_path not in valid_paths:

        raise HTTPException(status_code=404, detail="Выбранный урок не найден в каталоге сайта")

    exam_url = f"/generator/exam/{launch_id}"

    with closing(open_db()) as db:

        db.execute(
            "INSERT INTO lesson_sor_embeds(relative_path, launch_id, exam_url, title, updated_at) "
            "VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP) "
            "ON CONFLICT(relative_path) DO UPDATE SET "
            "launch_id=excluded.launch_id, exam_url=excluded.exam_url, title=excluded.title, updated_at=CURRENT_TIMESTAMP",
            (rel_path, launch_id, exam_url, title),
        )

        db.commit()

    return {
        "ok": True,
        "relative_path": rel_path,
        "launch_id": launch_id,
        "exam_url": exam_url,
        "title": title,
    }


@app.post("/api/site/remove_sor")

def remove_site_sor(payload: SorRemoveRequest, request: Request):

    _teacher_or_admin(request)

    rel_path = payload.relative_path.replace("\\", "/").strip("/")

    if not rel_path:

        raise HTTPException(status_code=400, detail="Не указан урок")

    with closing(open_db()) as db:

        db.execute("DELETE FROM lesson_sor_embeds WHERE relative_path = ?", (rel_path,))

        db.commit()

    return {"ok": True, "relative_path": rel_path}

@app.get("/api/lesson-catalog")
def api_lesson_catalog():
    sync_public_lesson_catalog()
    if PUBLIC_CATALOG_PATH.is_file():
        return JSONResponse(content=json.loads(PUBLIC_CATALOG_PATH.read_text(encoding="utf-8")))
    return JSONResponse(content={})






@app.get("/api/lesson-visibility")

def lesson_visibility(request: Request):

    _teacher_or_admin(request)

    return {"lessons": _visibility_rows()}





@app.patch("/api/lesson-visibility")

def update_lesson_visibility(payload: LessonVisibilityRequest, request: Request):

    _teacher_or_admin(request)

    if payload.relative_path:

        key = payload.relative_path.replace("\\", "/").strip("/")

    elif payload.grade and payload.quarter:

        key = f"__quarter__|{payload.grade.strip()}|{payload.quarter.strip()}"

    else:

        raise HTTPException(status_code=400, detail="Укажите урок или четверть")

    if key.startswith("__quarter__|"):

        parts = key.split("|", 2)

        if len(parts) != 3 or not parts[1] or not parts[2]:

            raise HTTPException(status_code=400, detail="Некорректная четверть")

    elif not key.lower().endswith(".html") or key.startswith((".", "/")):

        raise HTTPException(status_code=400, detail="Некорректный путь урока")

    with closing(open_db()) as db:

        db.execute(

            "INSERT INTO lesson_visibility(relative_path, is_visible, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) "

            "ON CONFLICT(relative_path) DO UPDATE SET is_visible=excluded.is_visible, updated_at=CURRENT_TIMESTAMP",

            (key, int(payload.is_visible)),

        )

        db.commit()

    invalidate_lesson_caches()
    sync_public_lesson_visibility()

    return {"ok": True, "key": key, "is_visible": bool(payload.is_visible)}





@app.post("/api/login")

def login(payload: LoginRequest, request: Request, response: Response):

    email = payload.username.strip().lower()

    with closing(open_db()) as db:

        user = db.execute(

            "SELECT id, username, display_name, first_name, last_name, password_hash, role, class_name FROM users WHERE username = ?",

            (email,),

        ).fetchone()



        if user is None or not verify_password(payload.password, user["password_hash"]):

            return JSONResponse(

                {"detail": "Неверное имя пользователя или пароль"},

                status_code=401,

            )



        token = secrets.token_urlsafe(32)

        db.execute(

            "INSERT INTO sessions (token_hash, user_id, expires_at, last_seen) VALUES (?, ?, strftime('%s', 'now') + ?, strftime('%s', 'now'))",

            (token_digest(token), user["id"], SESSION_TTL),

        )

        db.commit()



    is_https = (request.url.scheme == "https") or (request.headers.get("x-forwarded-proto") == "https")

    response.set_cookie(

        SESSION_COOKIE,

        token,

        max_age=SESSION_TTL if user["role"] == "superadmin" else None,

        httponly=True,

        samesite="lax",

        secure=is_https,

        path="/",

    )

    return {

        "ok": True,

        "user": {

            "id": user["id"],

            "username": user["username"],

            "display_name": user["display_name"],

            "first_name": user["first_name"],

            "last_name": user["last_name"],

            "role": user["role"],

            "class_name": user["class_name"],

        }

    }





@app.post("/api/register")

def register(payload: RegisterRequest):

    first_name = payload.first_name.strip()

    last_name = payload.last_name.strip()

    email = payload.email.strip().lower()

    password = payload.password



    if not first_name or not last_name:

        return JSONResponse({"detail": "Введите имя и фамилию"}, status_code=400)

    if len(first_name) > 80 or len(last_name) > 80:

        return JSONResponse({"detail": "Имя и фамилия слишком длинные"}, status_code=400)

    if not EMAIL_PATTERN.fullmatch(email):

        return JSONResponse({"detail": "Введите корректный email"}, status_code=400)

    if len(password) < 8:

        return JSONResponse({"detail": "Пароль должен содержать минимум 8 символов"}, status_code=400)



    display_name = f"{first_name} {last_name}"

    role = "superadmin" if email == SUPERADMIN_EMAIL else "user"

    with closing(open_db()) as db:

        try:

            db.execute(

                """

                INSERT INTO users (username, password_hash, display_name, first_name, last_name, role)

                VALUES (?, ?, ?, ?, ?, ?)

                """,

                (email, hash_password(password), display_name, first_name, last_name, role),

            )

            db.commit()

        except sqlite3.IntegrityError:

            return JSONResponse({"detail": "Пользователь с таким email уже зарегистрирован"}, status_code=409)



    return {"ok": True}





def generate_reset_email_html(code: str) -> str:
    c0 = code[0] if len(code) > 0 else ""
    c1 = code[1] if len(code) > 1 else ""
    c2 = code[2] if len(code) > 2 else ""
    c3 = code[3] if len(code) > 3 else ""
    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Код сброса пароля ALASSTER</title>
</head>
<body style="margin:0; padding:0; background-color:#e7ebf3; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#e7ebf3; padding:40px 16px;">
    <tr>
      <td align="center">
        <!-- Главная неоморфная карточка -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:500px; background-color:#e7ebf3; border-radius:32px; box-shadow:12px 12px 28px #c2c9d6, -12px -12px 28px #ffffff; border:1px solid rgba(255, 255, 255, 0.85); overflow:hidden;">
          <tr>
            <td style="padding:42px 32px 36px; text-align:center;">
              
              <!-- Выпуклый неоморфный бейдж ALASSTER -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 22px;">
                <tr>
                  <td style="background-color:#e7ebf3; border-radius:14px; box-shadow:4px 4px 8px #c5ccd9, -4px -4px 8px #ffffff; border:1px solid rgba(255, 255, 255, 0.9); padding:7px 20px; font-weight:800; font-size:13px; letter-spacing:0.12em; color:#2563eb;">
                    ALASSTER
                  </td>
                </tr>
              </table>

              <!-- Заголовок -->
              <h1 style="margin:0 0 10px; color:#172039; font-size:24px; font-weight:800; letter-spacing:-0.02em;">Восстановление доступа</h1>
              <p style="margin:0 0 24px; color:#556480; font-size:15px; line-height:1.6;">Вы запросили сброс пароля в личном кабинете. Введите этот 4-значный код на сайте:</p>

              <!-- Вдавленная полость с выпуклыми плитками цифр -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#dee4ee; border-radius:24px; box-shadow:inset 4px 4px 8px #c4cbd8, inset -4px -4px 8px #ffffff; padding:24px 16px; margin:0 auto;">
                <tr>
                  <td align="center">
                    <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.1em; color:#78869e; margin-bottom:12px; font-weight:800;">Одноразовый код</div>
                    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
                      <tr>
                        <td style="width:54px; height:60px; background-color:#ffffff; border-radius:16px; text-align:center; font-family:'JetBrains Mono', Consolas, monospace; font-size:28px; font-weight:800; color:#1e3a8a; box-shadow:3px 3px 7px rgba(163, 174, 195, 0.45), -3px -3px 7px #ffffff; border:1px solid rgba(255, 255, 255, 0.95);">{c0}</td>
                        <td style="width:10px;"></td>
                        <td style="width:54px; height:60px; background-color:#ffffff; border-radius:16px; text-align:center; font-family:'JetBrains Mono', Consolas, monospace; font-size:28px; font-weight:800; color:#1e3a8a; box-shadow:3px 3px 7px rgba(163, 174, 195, 0.45), -3px -3px 7px #ffffff; border:1px solid rgba(255, 255, 255, 0.95);">{c1}</td>
                        <td style="width:10px;"></td>
                        <td style="width:54px; height:60px; background-color:#ffffff; border-radius:16px; text-align:center; font-family:'JetBrains Mono', Consolas, monospace; font-size:28px; font-weight:800; color:#1e3a8a; box-shadow:3px 3px 7px rgba(163, 174, 195, 0.45), -3px -3px 7px #ffffff; border:1px solid rgba(255, 255, 255, 0.95);">{c2}</td>
                        <td style="width:10px;"></td>
                        <td style="width:54px; height:60px; background-color:#ffffff; border-radius:16px; text-align:center; font-family:'JetBrains Mono', Consolas, monospace; font-size:28px; font-weight:800; color:#1e3a8a; box-shadow:3px 3px 7px rgba(163, 174, 195, 0.45), -3px -3px 7px #ffffff; border:1px solid rgba(255, 255, 255, 0.95);">{c3}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Бейдж таймера -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px auto 0;">
                <tr>
                  <td style="background-color:#e7ebf3; border-radius:12px; box-shadow:2px 2px 5px #c8cfdc, -2px -2px 5px #ffffff; border:1px solid rgba(255,255,255,0.8); padding:7px 18px; font-size:12px; font-weight:700; color:#64748b;">
                    Код действителен 10 минут
                  </td>
                </tr>
              </table>

              <!-- Подсказка безопасности -->
              <p style="margin:24px 0 0; font-size:13px; color:#8592a6; line-height:1.5;">Если вы не совершали этот запрос, просто проигнорируйте письмо — ваш пароль в безопасности.</p>
            </td>
          </tr>

          <!-- Футер карточки -->
          <tr>
            <td style="padding:16px 24px; text-align:center; font-size:12px; font-weight:600; color:#8592a6; border-top:1px solid rgba(255, 255, 255, 0.7); background-color:rgba(231, 235, 243, 0.6);">
              ALASSTER.SITE · Личный кабинет
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
def send_resend_email(to_email: str, subject: str, html_content: str) -> tuple[bool, str]:
    api_key = os.environ.get("RESEND_API_KEY", "").strip()
    if not api_key:
        return False, "Почтовый сервис не настроен (отсутствует RESEND_API_KEY в .env)"

    from_email = os.environ.get("RESEND_FROM_EMAIL", "ALASSTER <support@alasster.site>").strip()

    payload = json.dumps({
        "from": from_email,
        "to": [to_email],
        "subject": subject,
        "html": html_content
    }).encode("utf-8")

    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "AlassterCabinet/1.0"
        },
        method="POST"
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            if resp.status in (200, 201):
                return True, "OK"
    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="ignore")
        logging.error("Resend HTTP error %s: %s", e.code, error_body)
        if "not verified" in error_body and from_email != "ALASSTER <onboarding@resend.dev>":
            try:
                fallback_payload = json.dumps({
                    "from": "ALASSTER <onboarding@resend.dev>",
                    "to": [to_email],
                    "subject": subject,
                    "html": html_content
                }).encode("utf-8")
                req_fallback = urllib.request.Request(
                    "https://api.resend.com/emails",
                    data=fallback_payload,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                        "User-Agent": "AlassterCabinet/1.0"
                    },
                    method="POST"
                )
                with urllib.request.urlopen(req_fallback, timeout=12) as fresp:
                    if fresp.status in (200, 201):
                        return True, "OK"
            except Exception as fe:
                logging.error("Fallback Resend error: %s", fe)
        try:
            err_json = json.loads(error_body)
            msg = err_json.get("message", error_body)
        except Exception:
            msg = error_body
        return False, f"Ошибка сервиса отправки: {msg}"
    except Exception as e:
        logging.error("Resend unexpected error: %s", e)
        return False, f"Ошибка отправки: {e}"
    return False, "Не удалось отправить письмо"


@app.post("/api/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    email = payload.email.strip().lower()
    if not EMAIL_PATTERN.match(email):
        return JSONResponse({"detail": "Введите корректный email адрес"}, status_code=400)

    with closing(open_db()) as db:
        user = db.execute("SELECT id, username FROM users WHERE username = ?", (email,)).fetchone()
        if not user:
            return JSONResponse({"detail": "Пользователь с таким email не найден"}, status_code=404)

        recent = db.execute(
            "SELECT created_at FROM password_resets WHERE email = ? AND created_at > strftime('%s', 'now') - 60",
            (email,)
        ).fetchone()
        if recent:
            return JSONResponse({"detail": "Пожалуйста, подождите 1 минуту перед повторным запросом кода"}, status_code=429)

        code = f"{secrets.randbelow(9000) + 1000}"
        code_hash = hashlib.sha256(f"{email}:{code}".encode("utf-8")).hexdigest()
        expires_at = int(time.time()) + 600  # 10 minutes

        db.execute("DELETE FROM password_resets WHERE email = ?", (email,))
        db.execute(
            "INSERT INTO password_resets (email, code_hash, attempts_left, expires_at, created_at) VALUES (?, ?, 5, ?, strftime('%s', 'now'))",
            (email, code_hash, expires_at)
        )
        db.commit()

    html = generate_reset_email_html(code)
    ok, msg = send_resend_email(email, f"{code} — код для сброса пароля ALASSTER", html)
    if not ok:
        return JSONResponse({"detail": f"Не удалось отправить письмо: {msg}"}, status_code=500)

    return {"ok": True, "message": "Код отправлен на вашу почту"}


@app.post("/api/verify-reset-code")
def verify_reset_code(payload: VerifyResetCodeRequest):
    email = payload.email.strip().lower()
    code = payload.code.strip()

    if not code or len(code) != 4 or not code.isdigit():
        return JSONResponse({"detail": "Введите 4-значный цифровой код"}, status_code=400)

    with closing(open_db()) as db:
        reset_entry = db.execute(
            "SELECT id, code_hash, attempts_left, expires_at FROM password_resets WHERE email = ? ORDER BY id DESC LIMIT 1",
            (email,)
        ).fetchone()

        if not reset_entry:
            return JSONResponse({"detail": "Код устарел или не запрашивался. Запросите код заново."}, status_code=400)

        now = int(time.time())
        if reset_entry["expires_at"] < now:
            db.execute("DELETE FROM password_resets WHERE id = ?", (reset_entry["id"],))
            db.commit()
            return JSONResponse({"detail": "Срок действия кода истёк (10 минут). Запросите новый код."}, status_code=400)

        if reset_entry["attempts_left"] <= 0:
            db.execute("DELETE FROM password_resets WHERE id = ?", (reset_entry["id"],))
            db.commit()
            return JSONResponse({"detail": "Превышено количество попыток. Запросите новый код."}, status_code=400)

        expected_hash = hashlib.sha256(f"{email}:{code}".encode("utf-8")).hexdigest()
        if not hmac.compare_digest(reset_entry["code_hash"], expected_hash):
            new_attempts = reset_entry["attempts_left"] - 1
            if new_attempts <= 0:
                db.execute("DELETE FROM password_resets WHERE id = ?", (reset_entry["id"],))
                db.commit()
                return JSONResponse({"detail": "Неверный код. Попытки исчерпаны. Запросите новый код."}, status_code=400)
            else:
                db.execute("UPDATE password_resets SET attempts_left = ? WHERE id = ?", (new_attempts, reset_entry["id"]))
                db.commit()
                return JSONResponse({"detail": f"Неверный код. Осталось попыток: {new_attempts}"}, status_code=400)

    return {"ok": True, "message": "Код подтверждён"}


@app.post("/api/reset-password")
def reset_password(payload: ResetPasswordConfirmRequest):
    email = payload.email.strip().lower()
    code = payload.code.strip()
    password = payload.password
    password_confirm = payload.password_confirm

    if not code or len(code) != 4 or not code.isdigit():
        return JSONResponse({"detail": "Введите 4-значный цифровой код из письма"}, status_code=400)

    if len(password) < 8:
        return JSONResponse({"detail": "Пароль должен содержать не менее 8 символов"}, status_code=400)

    if password != password_confirm:
        return JSONResponse({"detail": "Пароли не совпадают"}, status_code=400)

    with closing(open_db()) as db:
        user = db.execute("SELECT id, username FROM users WHERE username = ?", (email,)).fetchone()
        if not user:
            return JSONResponse({"detail": "Пользователь не найден"}, status_code=404)

        reset_entry = db.execute(
            "SELECT id, code_hash, attempts_left, expires_at FROM password_resets WHERE email = ? ORDER BY id DESC LIMIT 1",
            (email,)
        ).fetchone()

        if not reset_entry:
            return JSONResponse({"detail": "Код не запрашивался или устарел. Запросите код заново."}, status_code=400)

        now = int(time.time())
        if reset_entry["expires_at"] < now:
            db.execute("DELETE FROM password_resets WHERE id = ?", (reset_entry["id"],))
            db.commit()
            return JSONResponse({"detail": "Срок действия кода истёк (10 минут). Запросите новый код."}, status_code=400)

        if reset_entry["attempts_left"] <= 0:
            db.execute("DELETE FROM password_resets WHERE id = ?", (reset_entry["id"],))
            db.commit()
            return JSONResponse({"detail": "Превышено количество попыток. Запросите новый код."}, status_code=400)

        expected_hash = hashlib.sha256(f"{email}:{code}".encode("utf-8")).hexdigest()
        if not hmac.compare_digest(reset_entry["code_hash"], expected_hash):
            new_attempts = reset_entry["attempts_left"] - 1
            if new_attempts <= 0:
                db.execute("DELETE FROM password_resets WHERE id = ?", (reset_entry["id"],))
                db.commit()
                return JSONResponse({"detail": "Неверный код. Попытки исчерпаны. Запросите новый код."}, status_code=400)
            else:
                db.execute("UPDATE password_resets SET attempts_left = ? WHERE id = ?", (new_attempts, reset_entry["id"]))
                db.commit()
                return JSONResponse({"detail": f"Неверный код. Осталось попыток: {new_attempts}"}, status_code=400)

        new_hash = hash_password(password)
        db.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_hash, user["id"]))
        db.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
        db.execute("DELETE FROM password_resets WHERE email = ?", (email,))
        db.commit()

    return {"ok": True, "message": "Пароль успешно изменён! Теперь войдите с новым паролем."}


def require_superadmin(request: Request) -> sqlite3.Row | JSONResponse:

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)

    if user["role"] != "superadmin":

        return JSONResponse({"detail": "Недостаточно прав"}, status_code=403)

    return user





# Teaching dashboard. Reuse the existing database, session checks and password format.
_LETTERS = "АБВГДЕЖЗИКЛМНОПРСТ"


def _class_label(value):
    compact = re.sub(r'\s+', '', str(value or '')).upper()
    compact = compact.translate(str.maketrans("ABCEHKMOPT", "АВСЕНКМОРТ"))
    m = re.fullmatch(r"(7|8|9|10|11)([" + _LETTERS + "])", compact)
    if not m:
        raise ValueError("укажите класс с буквой, например 9 А")
    return " ".join(m.groups())


def _read_roster(file):
    from io import BytesIO
    from zipfile import ZipFile
    from openpyxl import load_workbook
    data = file.file.read(2_000_001)
    if len(data) > 2_000_000 or not (file.filename or "").lower().endswith(".xlsx"):
        raise ValueError("Нужен файл .xlsx до 2 МБ.")
    with ZipFile(BytesIO(data)) as archive:
        if sum(i.file_size for i in archive.infolist()) > 16_000_000:
            raise ValueError("Слишком большой файл.")
    book = load_workbook(BytesIO(data), read_only=True, data_only=False, keep_links=False)
    try:
        sheet = book.worksheets[0]
        sheet.reset_dimensions()
        rows = []
        for n, cells in enumerate(sheet.iter_rows(max_col=3, max_row=202, values_only=True), 1):
            if n > 201:
                raise ValueError("Максимум 200 учеников и строка заголовка.")
            num, name, group = (str(x or '').strip() for x in cells)
            if not any((num, name, group)):
                continue
            if n == 1 and 'фамил' in name.lower():
                continue
            if not num.isdecimal() or len(num)>8:
                raise ValueError(f"Строка {n} — нужен номер в первом столбце.")
            rows.append((num,name,group))
        return rows
    finally:
        book.close()


@app.get("/api/users/roster-template")
def roster_template(request: Request):
    from io import BytesIO
    from openpyxl import Workbook
    access=require_superadmin(request)
    if isinstance(access, JSONResponse):
        return access
    book=Workbook()
    sheet=book.active
    sheet.title="Ученики"
    sheet.append(["Номер","Фамилия Имя","Класс"])
    sheet.freeze_panes="A2"
    for col,size in zip("ABC",[12,42,16]):
        sheet.column_dimensions[col].width=size
    out=BytesIO()
    book.save(out)
    return Response(out.getvalue(),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition":"attachment; filename=ALASSTER-template.xlsx"})


@app.post("/api/users/provision")
def provision(request: Request, roster: UploadFile | None = File(None),
              full_name: str = Form(""), group: str = Form(""),
              kind: str = Form("student"), confirm: str = Form("")):
    from io import BytesIO
    from openpyxl import Workbook
    access = require_superadmin(request)
    if isinstance(access, JSONResponse):
        return access
    if kind not in ("student","teacher","user") or (roster and kind != "student"):
        raise HTTPException(400,"Импорт доступен для учеников.")
    try:
        rows = _read_roster(roster) if roster else [("1",full_name,group)]
    except ValueError as exc:
        raise HTTPException(400,str(exc)) from exc
    except Exception as exc:
        raise HTTPException(400,"Файл не читается. Сохраните книгу в формате .xlsx без защиты.") from exc
    if not 1 <= len(rows) <= 200:
        raise HTTPException(400,"В первой таблице должно быть от 1 до 200 записей.")
    entries, seen, numbers = [], set(), set()
    for num, name, cls in rows:
        parts = name.split()
        if len(parts)<2 or not all(re.fullmatch(r"[^\W\d_][^\W\d_’'\-]*([’'\-][^\W\d_]+)*", p) for p in parts) or len(name)>80:
            raise HTTPException(400,f"№ {num} — введите фамилию и имя через пробел.")
        try:
            label = _class_label(cls) if kind=="student" else ""
        except ValueError as exc:
            raise HTTPException(400,f"№ {num} — {exc}.") from exc
        last, first = parts[0], " ".join(parts[1:])
        key = (last.casefold(),first.casefold(),label)
        if key in seen or num in numbers:
            raise HTTPException(400,f"№ {num} — повтор номера или ФИО в классе.")
        seen.add(key)
        numbers.add(num)
        entries.append([num,last,first,label])
    fingerprint = hashlib.sha256(json.dumps([entries,kind]).encode()).hexdigest()
    def check_existing(db):
        for row in db.execute("SELECT first_name,last_name,class_name FROM users").fetchall():
            label=row["class_name"] or ""
            try:
                label=_class_label(label)
            except ValueError:
                pass
            key=(row["last_name"].strip().casefold(),row["first_name"].strip().casefold(),label)
            if key in seen:
                num=next(n for n,last,first,cl in entries if (last.casefold(),first.casefold(),cl)==key)
                raise HTTPException(409,f"№ {num} — пользователь с таким ФИО уже есть в этой группе. Проверьте имя и класс.")

    if not confirm:
        with closing(open_db()) as db:
            check_existing(db)
        return JSONResponse({"preview":entries,"fingerprint":fingerprint},headers={"Cache-Control":"no-store"})
    if confirm!=fingerprint:
        raise HTTPException(409,"Состав изменился. Повторите проверку.")
    role = "teacher" if kind=="teacher" else "user"
    book=Workbook()
    page=book.active
    page.title="Доступ"
    page.append(["Номер","Фамилия Имя","Класс","Логин","Начальный пароль"])
    inserts=[]
    for num,last,first,label in entries:
        email="u"+secrets.token_hex(5)+"@school.invalid"
        password="-".join("".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(4)) for _ in range(3))
        page.append([num,last+" "+first,label,email,password])
        inserts.append((email,hash_password(password),first+" "+last,first,last,role,label))
    for col,w in zip("ABCDE",[10,38,12,34,24]):
        page.column_dimensions[col].width=w
    file_out=BytesIO()
    book.save(file_out)
    with closing(open_db()) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            check_existing(db)
            db.executemany("INSERT INTO users(username,password_hash,display_name,first_name,last_name,role,class_name) VALUES(?,?,?,?,?,?,?)",inserts)
            db.execute("INSERT INTO provisioned_accounts(user_id) SELECT id FROM users WHERE username IN (" + ",".join("?" for _ in inserts) + ")",tuple(x[0] for x in inserts))
            db.commit()
        except Exception:
            db.rollback()
            raise
    return Response(file_out.getvalue(),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Cache-Control":"no-store","Content-Disposition":"attachment; filename=access.xlsx"})


def _lesson_state(db):
    return [dict(r) for r in db.execute("SELECT grade,letter,path FROM cabinet_assignments ORDER BY changed DESC, rowid DESC").fetchall()]


@app.get("/api/teaching-plan")
def teaching_plan(request: Request):
    access=require_superadmin(request)
    if isinstance(access, JSONResponse):
        return access
    with closing(open_db()) as db:
        classes=[r["class_name"] for r in db.execute("SELECT DISTINCT class_name FROM users WHERE role='user' AND class_name<>''").fetchall()]
        return {"assignments":_lesson_state(db),"classes":classes}


@app.post("/api/teaching-plan")
def set_teaching_plan(request: Request, payload: dict):
    access=require_superadmin(request)
    if isinstance(access, JSONResponse):
        return access
    grade,letter,path=(str(payload.get(k,"")).strip() for k in ("grade","letter","path"))
    if letter and letter not in list(_LETTERS):
        raise HTTPException(400,"Неизвестная литера")
    lesson=next(((q,l) for g in site_lesson_catalog(include_hidden=True) if g["name"]==grade
                 for q in g["groups"] for l in q["lessons"] if l["file_path"]==path),None)
    if path and not lesson:
        raise HTTPException(400,"Урок не найден")
    with closing(open_db()) as db:
        if path:
            q,l=lesson
            keys=[path,l["href"].split("alasster.site/")[-1],"__quarter__|"+grade+"|"+q["name"]]
            if db.execute("SELECT 1 FROM lesson_visibility WHERE relative_path IN (?,?,?) AND is_visible=0",keys).fetchone():
                raise HTTPException(409,"Включите видимость четверти и урока перед назначением.")
            db.execute("INSERT INTO cabinet_assignments(grade,letter,path,changed) VALUES(?,?,?,?) ON CONFLICT(grade,letter) DO UPDATE SET path=excluded.path,changed=excluded.changed",
                       (grade,letter,path,time.time_ns()//1000))
        else:
            db.execute("DELETE FROM cabinet_assignments WHERE grade=? AND letter=?",(grade,letter))
        db.commit()
        return {"assignments":_lesson_state(db)}


@app.get("/api/my-lessons")
def my_lessons(request: Request):
    user=get_user_from_request(request)
    if user is None:
        raise HTTPException(401,"Требуется вход")
    if user["role"]!="user":
        return []
    try:
        number,letter=_class_label(user["class_name"]).split()
    except ValueError:
        return []
    with closing(open_db()) as db:
        plans={(r["grade"],r["letter"]):r["path"] for r in _lesson_state(db)}
    result=[]
    visibility=_visibility_rows()
    for g in site_lesson_catalog(include_hidden=True):
        grade=g["name"]
        if not re.match("^"+number+r"(?!\d)",grade):
            continue
        path=plans.get((grade,letter),plans.get((grade,"")))
        if not path:
            continue
        for q in g["groups"]:
            for l in q["lessons"]:
                if path==l["file_path"] and all(visibility.get(k,True) for k in
                   [path,l["href"].split("alasster.site/")[-1],"__quarter__|"+grade+"|"+q["name"]]):
                    result.append({"grade":grade,"title":l["title"],"href":l["href"]})
    return result


@app.get("/api/users")

def list_users(request: Request):

    access = require_superadmin(request)

    if isinstance(access, JSONResponse):

        return access

    with closing(open_db()) as db:

        rows = db.execute(

            "SELECT id, first_name, last_name, username, display_name, role, class_name, created_at, EXISTS(SELECT 1 FROM provisioned_accounts p WHERE p.user_id=users.id) AS provisioned FROM users WHERE id != ? ORDER BY id",

            (access["id"],),

        ).fetchall()

    return {"users": [dict(row) for row in rows]}





@app.patch("/api/users/{user_id}/class")

def update_user_class(user_id: int, payload: dict, request: Request):

    access = require_superadmin(request)

    if isinstance(access, JSONResponse):

        return access

    clean_class = str(payload.get("class_name", "")).strip()

    with closing(open_db()) as db:

        cursor = db.execute("UPDATE users SET class_name = ? WHERE id = ?", (clean_class, user_id))

        db.commit()

    if cursor.rowcount == 0:

        return JSONResponse({"detail": "Пользователь не найден"}, status_code=404)

    return {"ok": True, "class_name": clean_class}





@app.patch("/api/users/{user_id}/name")

def update_user_name(user_id: int, payload: dict, request: Request):

    access = require_superadmin(request)

    if isinstance(access, JSONResponse):

        return access

    first_name = str(payload.get("first_name", "")).strip()

    last_name = str(payload.get("last_name", "")).strip()

    display_name = str(payload.get("display_name", "")).strip()

    class_name = str(payload.get("class_name", "")).strip() if "class_name" in payload else None

    if not display_name and (first_name or last_name):

        display_name = f"{first_name} {last_name}".strip()

    if not display_name:

        return JSONResponse({"detail": "Имя не может быть пустым"}, status_code=400)

    with closing(open_db()) as db:

        if class_name is not None:

            cursor = db.execute(

                "UPDATE users SET first_name = ?, last_name = ?, display_name = ?, class_name = ? WHERE id = ?",

                (first_name, last_name, display_name, class_name, user_id)

            )

        else:

            cursor = db.execute(

                "UPDATE users SET first_name = ?, last_name = ?, display_name = ? WHERE id = ?",

                (first_name, last_name, display_name, user_id)

            )

        db.commit()

    if cursor.rowcount == 0:

        return JSONResponse({"detail": "Пользователь не найден"}, status_code=404)

    res = {"ok": True, "display_name": display_name, "first_name": first_name, "last_name": last_name}

    if class_name is not None:

        res["class_name"] = class_name

    return res





@app.delete("/api/users/{user_id}")

def delete_user(user_id: int, request: Request):

    access = require_superadmin(request)

    if isinstance(access, JSONResponse):

        return access

    if user_id == access["id"]:

        return JSONResponse({"detail": "Нельзя удалить текущего супер-администратора"}, status_code=400)

    with closing(open_db()) as db:

        db.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        db.execute("DELETE FROM python_task_progress WHERE user_id = ?", (user_id,))

        cursor = db.execute("DELETE FROM users WHERE id = ?", (user_id,))

        db.commit()

    if cursor.rowcount == 0:

        return JSONResponse({"detail": "Пользователь не найден"}, status_code=404)

    return {"ok": True}





@app.patch("/api/users/{user_id}/role")

def update_user_role(user_id: int, payload: dict, request: Request):

    access = require_superadmin(request)

    if isinstance(access, JSONResponse):

        return access

    role = str(payload.get("role", "")).strip().lower()

    if role not in ALLOWED_ROLES:

        return JSONResponse({"detail": "Недопустимая роль"}, status_code=400)

    if user_id == access["id"] and role != "superadmin":

        return JSONResponse({"detail": "Нельзя снять роль с текущего супер-админа"}, status_code=400)

    with closing(open_db()) as db:

        cursor = db.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))

        db.commit()

    if cursor.rowcount == 0:

        return JSONResponse({"detail": "Пользователь не найден"}, status_code=404)

    return {"ok": True}





@app.post("/api/users/{user_id}/password")

def reset_user_password(user_id: int, payload: AdminPasswordResetRequest, request: Request):

    access = require_superadmin(request)

    if isinstance(access, JSONResponse):

        return access

    if user_id == access["id"]:

        return JSONResponse({"detail": "Для своего пароля используйте раздел профиля"}, status_code=400)

    if len(payload.new_password) < 8:

        return JSONResponse({"detail": "Пароль должен содержать минимум 8 символов"}, status_code=400)

    if payload.new_password != payload.new_password_confirm:

        return JSONResponse({"detail": "Пароли не совпадают"}, status_code=400)



    with closing(open_db()) as db:

        cursor = db.execute(

            "UPDATE users SET password_hash = ? WHERE id = ?",

            (hash_password(payload.new_password), user_id),

        )

        db.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))

        db.commit()

    if cursor.rowcount == 0:

        return JSONResponse({"detail": "Пользователь не найден"}, status_code=404)

    return {"ok": True}





@app.post("/api/logout")

def logout(request: Request, response: Response):

    token = request.cookies.get(SESSION_COOKIE) or request.query_params.get("session_token")

    if token:

        with closing(open_db()) as db:

            db.execute("DELETE FROM sessions WHERE token_hash = ?", (token_digest(token),))

            db.commit()

    response.delete_cookie(SESSION_COOKIE, path="/")

    return {"ok": True}





def safe_return_to(value: str | None) -> str:

    if not value:

        return "/"

    if value.startswith("/") and not value.startswith("//"):

        return value

    parsed = urlparse(value)

    origin = f"{parsed.scheme}://{parsed.netloc}"

    if parsed.scheme in {"https", "http"} and origin in ALLOWED_ORIGINS and not parsed.username:
        return value
    if parsed.hostname in {"localhost", "127.0.0.1"}:
        return value

    return "/"





@app.get("/logout")

def logout_page(request: Request):

    # Top-level navigation keeps HttpOnly + SameSite=Lax cookies working when

    # the public site and Render have different domains.

    response = RedirectResponse(safe_return_to(request.query_params.get("return_to")), status_code=303)

    logout(request, response)

    return response







# =========================================================================

# Мои материалы (ImgBB-подобный медиахостинг с поддержкой Google Диска)

# =========================================================================



class AddImageUrlRequest(BaseModel):

    url: str

    title: str = ""

    folder: str = "Общие"



class AddVideoRequest(BaseModel):

    url: str

    title: str = ""

    folder: str = "Общие"



class CreateFolderRequest(BaseModel):

    name: str

    description: str = ""



class UpdateMaterialRequest(BaseModel):

    title: str | None = None

    folder_name: str | None = None



def upload_to_direct_cdn(file_path: Path) -> str | None:

    import subprocess

    if not file_path.is_file():

        return None

    try:

        res = subprocess.run(

            ["curl.exe", "-s", "--max-time", "25", "-F", "reqtype=fileupload", "-F", f"fileToUpload=@{file_path}", "https://catbox.moe/user/api.php"],

            capture_output=True,

            text=True,

            timeout=28,

        )

        out = (res.stdout or "").strip()

        if res.returncode == 0 and out.startswith("https://"):

            return out

    except Exception:

        pass

    return None



def resolve_google_drive_file_id(file_name: str, full_path: Path | None = None) -> str | None:

    if full_path is not None and full_path.is_file():

        cdn_url = upload_to_direct_cdn(full_path)

        if cdn_url:

            return cdn_url

    try:

        drivefs_root = Path(os.path.expandvars(r"%LOCALAPPDATA%\Google\DriveFS"))

        if not drivefs_root.exists():

            return None

        for acc_dir in drivefs_root.iterdir():

            if acc_dir.is_dir() and acc_dir.name.isdigit():

                db_path = acc_dir / "metadata_sqlite_db"

                if db_path.exists():

                    conn = sqlite3.connect(str(db_path))

                    conn.text_factory = lambda b: b.decode("utf-8", "ignore")

                    with closing(conn.cursor()) as cur:

                        cur.execute(

                            "SELECT id FROM items WHERE local_title = ? AND trashed = 0 AND id NOT LIKE 'local-%' ORDER BY stable_id DESC LIMIT 1",

                            (file_name,),

                        )

                        row = cur.fetchone()

                        if row and row[0]:

                            return row[0]

                    conn.close()

    except Exception:

        pass

    return None



def extract_youtube_id(url: str) -> str | None:

    patterns = [

        r"(?:v=|\/v\/|youtu\.be\/|\/embed\/|\/shorts\/)([a-zA-Z0-9_-]{11})",

        r"^([a-zA-Z0-9_-]{11})$",

    ]

    for pattern in patterns:

        m = re.search(pattern, url.strip())

        if m:

            return m.group(1)

    return None



def build_material_links(item: dict, base_url: str) -> dict:

    folder = item.get("folder_name") or "Общие"

    fname = item.get("file_name") or ""

    media_type = item.get("media_type") or "image"

    yid = item.get("youtube_id") or ""

    gid = (item.get("google_drive_id") or "").strip()

    src_url = (item.get("source_url") or "").strip()

    title = item.get("title") or fname or "Материал"



    pub_base = os.environ.get("BAGALAU_PUBLIC_URL", "").rstrip("/") or base_url

    local_direct_link = f"{base_url}/materials/{quote(folder)}/{quote(fname)}" if fname else ""

    public_server_link = f"{pub_base}/materials/{quote(folder)}/{quote(fname)}" if fname else ""



    if gid.startswith("https://"):

        direct_link = gid

        google_drive_link = gid

    elif src_url.startswith("https://") and not yid:

        direct_link = src_url

        google_drive_link = src_url

    elif gid and not gid.startswith("local-"):

        direct_link = f"https://lh3.googleusercontent.com/d/{gid}"

        google_drive_link = direct_link

    else:

        direct_link = public_server_link or local_direct_link

        google_drive_link = direct_link



    if media_type == "video" and yid:

        watch_link = f"https://www.youtube.com/embed/{yid}"

        direct_link = watch_link

        embed_code = f'<iframe width="560" height="315" src="https://www.youtube.com/embed/{yid}" title="{title}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>'

        markdown_code = watch_link

        bbcode = f'[video]{watch_link}[/video]'

        preview_url = item.get("youtube_thumbnail") or f"https://img.youtube.com/vi/{yid}/hqdefault.jpg"

    elif media_type == "video":

        watch_link = direct_link

        embed_code = f'<video src="{direct_link}" controls style="max-width:100%;"></video>'

        markdown_code = direct_link

        bbcode = f'[video]{direct_link}[/video]'

        preview_url = local_direct_link or direct_link

    else:

        watch_link = direct_link

        embed_code = f'<img src="{direct_link}" alt="{title}" />'

        markdown_code = f'![{title}]({direct_link})'

        bbcode = f'[img]{direct_link}[/img]'

        preview_url = local_direct_link or direct_link



    return {

        "google_drive_link": google_drive_link,

        "google_drive_direct": direct_link,

        "site_direct_link": direct_link,

        "local_direct_link": local_direct_link,

        "html_code": embed_code,

        "markdown_code": markdown_code,

        "bbcode": bbcode,

        "watch_link": watch_link,

        "preview_url": preview_url,

    }



@app.get("/api/materials")

def get_materials(request: Request, folder: str = "", media_type: str = "all", search: str = ""):

    user = get_user_from_request(request)

    if user is None or user["role"] not in {"superadmin"}:

        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Доступ запрещен")

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    base_url = str(request.base_url).rstrip("/")

    with closing(open_db()) as db:

        folders = [dict(r) for r in db.execute("SELECT * FROM materials_folders ORDER BY name ASC").fetchall()]

        

        query = "SELECT * FROM materials WHERE 1=1"

        params = []

        if folder:

            query += " AND folder_name = ?"

            params.append(folder)

        if media_type and media_type != "all":

            query += " AND media_type = ?"

            params.append(media_type)

        if search.strip():

            query += " AND (title LIKE ? OR file_name LIKE ?)"

            s = f"%{search.strip()}%"

            params.extend([s, s])

        query += " ORDER BY created_at DESC"



        rows = [dict(r) for r in db.execute(query, params).fetchall()]



        # Compute stats

        total_count = len(rows)

        images_count = sum(1 for r in rows if r["media_type"] == "image")

        videos_count = sum(1 for r in rows if r["media_type"] == "video")

        total_size = sum(r["file_size"] or 0 for r in rows)



        items = []

        for r in rows:

            # Auto-resolve direct CDN link if missing or stuck on local-

            cur_gid = str(r.get("google_drive_id") or "")

            if r.get("file_name") and (not cur_gid or cur_gid.startswith("local-") or not cur_gid.startswith("https://")):

                fpath = MATERIALS_DIR / (r.get("folder_name") or "Общие") / r["file_name"]

                gid = resolve_google_drive_file_id(r["file_name"], fpath)

                if gid and gid != cur_gid:

                    r["google_drive_id"] = gid

                    db.execute("UPDATE materials SET google_drive_id = ? WHERE id = ?", (gid, r["id"]))

                    db.commit()

            item_data = dict(r)

            item_data["links"] = build_material_links(item_data, base_url)

            items.append(item_data)



    return {

        "items": items,

        "folders": folders,

        "stats": {

            "total_count": total_count,

            "images_count": images_count,

            "videos_count": videos_count,

            "folders_count": len(folders),

            "total_size": total_size

        }

    }



@app.post("/api/materials/upload")

async def upload_materials_endpoint(request: Request, files: list[UploadFile] = File(...), folder: str = Form("Общие")):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)

    if os.environ.get("RENDER"):

        raise HTTPException(status_code=409, detail="Загрузка файлов в облако пока отключена. Можно добавлять внешние ссылки.")



    folder = folder.strip() or "Общие"

    target_dir = MATERIALS_DIR / folder

    target_dir.mkdir(parents=True, exist_ok=True)

    base_url = str(request.base_url).rstrip("/")



    created_items = []

    with closing(open_db()) as db:

        # Ensure folder in DB

        db.execute("INSERT OR IGNORE INTO materials_folders (id, name, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)", (str(uuid.uuid4()), folder))



        for upload in files:

            orig_name = Path(upload.filename or "image.png").name

            # clean name

            clean_name = re.sub(r'[^a-zA-Z0-9_Ѐ-ӿ\.-]', '_', orig_name)

            if not clean_name or clean_name.startswith('.'):

                clean_name = f"image_{secrets.token_hex(4)}.png"



            dest_path = target_dir / clean_name

            counter = 1

            stem, ext = os.path.splitext(clean_name)

            while dest_path.exists():

                clean_name = f"{stem}_{counter}{ext}"

                dest_path = target_dir / clean_name

                counter += 1



            content = await upload.read()

            with open(dest_path, "wb") as f:

                f.write(content)



            file_size = len(content)

            mime = upload.content_type or "image/png"

            is_video = mime.startswith("video/") or ext.lower() in {".mp4", ".webm", ".mov", ".ogg", ".m4v", ".avi", ".mkv"}

            mtype = "video" if is_video else "image"

            mid = str(uuid.uuid4())

            rel_path = f"{folder}/{clean_name}"

            title = stem.replace("_", " ").strip() or ("Видео" if is_video else "Изображение")



            gid = await asyncio.to_thread(resolve_google_drive_file_id, clean_name, dest_path) or ""



            db.execute("""

                INSERT INTO materials (id, title, media_type, folder_name, file_name, file_path, file_size, mime_type, google_drive_id, created_at)

                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)

            """, (mid, title, mtype, folder, clean_name, rel_path, file_size, mime, gid))



            item_dict = {

                "id": mid,

                "title": title,

                "media_type": mtype,

                "folder_name": folder,

                "file_name": clean_name,

                "file_path": rel_path,

                "file_size": file_size,

                "mime_type": mime,

                "google_drive_id": gid,

            }

            item_dict["links"] = build_material_links(item_dict, base_url)

            created_items.append(item_dict)



        db.commit()



    return {"ok": True, "created": created_items}



@app.post("/api/materials/add-image-url")

def add_image_from_url_endpoint(payload: AddImageUrlRequest, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    url = payload.url.strip()

    if not url.startswith(("http://", "https://")):

        return JSONResponse({"detail": "Некорректная ссылка на изображение"}, status_code=400)



    folder = payload.folder.strip() or "Общие"

    target_dir = MATERIALS_DIR / folder

    target_dir.mkdir(parents=True, exist_ok=True)

    base_url = str(request.base_url).rstrip("/")



    import urllib.request

    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"})

    try:

        with urllib.request.urlopen(req, timeout=12) as resp:

            content = resp.read()

            mime = resp.headers.get("Content-Type", "").split(";")[0] or "image/jpeg"

    except Exception as e:

        return JSONResponse({"detail": f"Не удалось загрузить изображение по ссылке: {e}"}, status_code=400)



    ext = ".jpg"

    if "png" in mime: ext = ".png"

    elif "webp" in mime: ext = ".webp"

    elif "gif" in mime: ext = ".gif"

    elif "svg" in mime: ext = ".svg"



    parsed_path = urllib.parse.urlparse(url).path

    raw_name = Path(parsed_path).name or "image"

    stem = os.path.splitext(raw_name)[0]

    stem = re.sub(r'[^a-zA-Z0-9_Ѐ-ӿ-]', '_', stem) or f"img_{secrets.token_hex(4)}"



    filename = f"{stem}{ext}"

    dest_path = target_dir / filename

    counter = 1

    while dest_path.exists():

        filename = f"{stem}_{counter}{ext}"

        dest_path = target_dir / filename

        counter += 1



    with open(dest_path, "wb") as f:

        f.write(content)



    file_size = len(content)

    mid = str(uuid.uuid4())

    rel_path = f"{folder}/{filename}"

    title = payload.title.strip() or stem.replace("_", " ").strip()

    gid = resolve_google_drive_file_id(filename) or ""



    with closing(open_db()) as db:

        db.execute("INSERT OR IGNORE INTO materials_folders (id, name, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)", (str(uuid.uuid4()), folder))

        db.execute("""

            INSERT INTO materials (id, title, media_type, folder_name, file_name, file_path, file_size, mime_type, source_url, google_drive_id, created_at)

            VALUES (?, ?, 'image', ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)

        """, (mid, title, folder, filename, rel_path, file_size, mime, url, gid))

        db.commit()



    item_dict = {

        "id": mid,

        "title": title,

        "media_type": "image",

        "folder_name": folder,

        "file_name": filename,

        "file_path": rel_path,

        "file_size": file_size,

        "mime_type": mime,

        "source_url": url,

        "google_drive_id": gid,

    }

    item_dict["links"] = build_material_links(item_dict, base_url)

    return {"ok": True, "created": item_dict}



@app.post("/api/materials/add-video")

def add_video_endpoint(payload: AddVideoRequest, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    url = payload.url.strip()

    yid = extract_youtube_id(url)

    if not yid:

        return JSONResponse({"detail": "Не удалось распознать YouTube ссылку. Поддерживаются ссылки вида https://youtu.be/... или https://youtube.com/watch?v=..."}, status_code=400)



    title = payload.title.strip()

    thumb = f"https://img.youtube.com/vi/{yid}/maxresdefault.jpg"

    folder = payload.folder.strip() or "Общие"

    base_url = str(request.base_url).rstrip("/")



    # Try fetching title from oEmbed

    if not title:

        try:

            import urllib.request, json

            oembed_url = f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={yid}&format=json"

            oreq = urllib.request.Request(oembed_url, headers={"User-Agent": "Mozilla/5.0"})

            with urllib.request.urlopen(oreq, timeout=6) as oresp:

                odata = json.loads(oresp.read().decode('utf-8'))

                title = odata.get("title") or ""

                if odata.get("thumbnail_url"):

                    thumb = odata["thumbnail_url"]

        except Exception:

            pass



    if not title:

        title = f"YouTube видео ({yid})"



    mid = str(uuid.uuid4())

    with closing(open_db()) as db:

        db.execute("INSERT OR IGNORE INTO materials_folders (id, name, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)", (str(uuid.uuid4()), folder))

        db.execute("""

            INSERT INTO materials (id, title, media_type, folder_name, source_url, youtube_id, youtube_thumbnail, created_at)

            VALUES (?, ?, 'video', ?, ?, ?, ?, CURRENT_TIMESTAMP)

        """, (mid, title, folder, url, yid, thumb))

        db.commit()



    item_dict = {

        "id": mid,

        "title": title,

        "media_type": "video",

        "folder_name": folder,

        "source_url": url,

        "youtube_id": yid,

        "youtube_thumbnail": thumb,

    }

    item_dict["links"] = build_material_links(item_dict, base_url)

    return {"ok": True, "created": item_dict}



@app.post("/api/materials/folders")

def create_materials_folder_endpoint(payload: CreateFolderRequest, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    name = payload.name.strip()

    if not name or len(name) > 60:

        return JSONResponse({"detail": "Введите корректное название альбома (до 60 знаков)"}, status_code=400)



    clean_name = re.sub(r'[\/:*?"<>|]', '_', name).strip()

    folder_dir = MATERIALS_DIR / clean_name

    folder_dir.mkdir(parents=True, exist_ok=True)



    with closing(open_db()) as db:

        try:

            db.execute("INSERT INTO materials_folders (id, name, description, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)", (str(uuid.uuid4()), clean_name, payload.description.strip()))

            db.commit()

        except sqlite3.IntegrityError:

            return JSONResponse({"detail": "Альбом с таким названием уже существует"}, status_code=400)



    return {"ok": True, "folder": clean_name}



@app.delete("/api/materials/folders/{folder_name}")

def delete_materials_folder_endpoint(folder_name: str, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    if folder_name == "Общие":

        return JSONResponse({"detail": "Основной альбом 'Общие' нельзя удалить"}, status_code=400)



    with closing(open_db()) as db:

        # Move materials from this folder to "Общие"

        db.execute("UPDATE materials SET folder_name = 'Общие' WHERE folder_name = ?", (folder_name,))

        db.execute("DELETE FROM materials_folders WHERE name = ?", (folder_name,))

        db.commit()



    # Move physical files if any

    old_dir = MATERIALS_DIR / folder_name

    dest_dir = MATERIALS_DIR / "Общие"

    if old_dir.exists():

        import shutil

        for p in old_dir.iterdir():

            target = dest_dir / p.name

            if not target.exists():

                shutil.move(str(p), str(target))

        try:

            old_dir.rmdir()

        except Exception:

            pass



    return {"ok": True}



@app.delete("/api/materials/{item_id}")

def delete_material_endpoint(item_id: str, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    with closing(open_db()) as db:

        row = db.execute("SELECT * FROM materials WHERE id = ?", (item_id,)).fetchone()

        if not row:

            return JSONResponse({"detail": "Элемент не найден"}, status_code=404)



        folder = row["folder_name"]

        fname = row["file_name"]

        if fname:

            fpath = MATERIALS_DIR / folder / fname

            if fpath.exists():

                try:

                    fpath.unlink()

                except Exception:

                    pass



        db.execute("DELETE FROM materials WHERE id = ?", (item_id,))

        db.commit()



    return {"ok": True}



@app.patch("/api/materials/{item_id}")

def update_material_endpoint(item_id: str, payload: UpdateMaterialRequest, request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    with closing(open_db()) as db:

        row = db.execute("SELECT * FROM materials WHERE id = ?", (item_id,)).fetchone()

        if not row:

            return JSONResponse({"detail": "Элемент не найден"}, status_code=404)



        updates = []

        params = []

        if payload.title is not None and payload.title.strip():

            updates.append("title = ?")

            params.append(payload.title.strip())



        if payload.folder_name is not None and payload.folder_name.strip():

            new_folder = payload.folder_name.strip()

            old_folder = row["folder_name"]

            if new_folder != old_folder:

                updates.append("folder_name = ?")

                params.append(new_folder)

                # Move file on disk

                if row["file_name"]:

                    old_path = MATERIALS_DIR / old_folder / row["file_name"]

                    new_dir = MATERIALS_DIR / new_folder

                    new_dir.mkdir(parents=True, exist_ok=True)

                    new_path = new_dir / row["file_name"]

                    if old_path.exists():

                        import shutil

                        shutil.move(str(old_path), str(new_path))

                    updates.append("file_path = ?")

                    params.append(f"{new_folder}/{row['file_name']}")



        if updates:

            params.append(item_id)

            db.execute(f"UPDATE materials SET {', '.join(updates)} WHERE id = ?", params)

            db.commit()



    return {"ok": True}



@app.post("/api/materials/sync-drive")

def sync_drive_endpoint(request: Request):

    user = get_user_from_request(request)

    if user is None:

        return JSONResponse({"detail": "Требуется авторизация"}, status_code=401)



    updated_count = 0

    with closing(open_db()) as db:

        rows = db.execute("SELECT id, file_name, google_drive_id FROM materials WHERE media_type = 'image' AND file_name != ''").fetchall()

        for r in rows:

            gid = resolve_google_drive_file_id(r["file_name"])

            if gid and gid != r["google_drive_id"]:

                db.execute("UPDATE materials SET google_drive_id = ? WHERE id = ?", (gid, r["id"]))

                updated_count += 1

        db.commit()



    return {"ok": True, "updated_count": updated_count}





@app.get("/health")

def health():

    return {"ok": True}





@app.get("/api/health")

def generator_compatible_health():

    return {"ok": True, "q2_sor_ready": getattr(app.state, "q2_sor_ready", False),
            "q2_material_import_error": getattr(app.state, "q2_material_import_error", None),
            "q2_material_import_module": getattr(app.state, "q2_material_import_module", None),
            "soch_10emn_q2": getattr(app.state, "q2_soch_status", None),
            "materials_version": "20261214-circuit-preservation-v2"}





from ksp_service import install_routes as install_ksp_routes

install_ksp_routes(app, require_superadmin, load_local_env)


if __name__ == "__main__":

    import uvicorn



    host = os.environ.get("PERSONAL_CABINET_HOST", "0.0.0.0")

    port = int(os.environ.get("PORT", os.environ.get("PERSONAL_CABINET_PORT", "8010")))

    uvicorn.run("server:app", host=host, port=port, reload=False, access_log=False, forwarded_allow_ips="*")

