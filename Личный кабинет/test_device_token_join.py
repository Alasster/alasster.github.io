"""Tests for browser/device token uniqueness in student_join (replacing IP blocking)."""
import asyncio
import json
import os
import sqlite3
import sys
import tempfile
import unittest
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).parent
GEN_DIR = ROOT / "generator"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(GEN_DIR) not in sys.path:
    sys.path.insert(0, str(GEN_DIR))


class DeviceTokenJoinTests(unittest.TestCase):
    def setUp(self):
        self._orig_env = {
            k: os.environ.get(k)
            for k in ("BAGALAU_DB_DIR", "TURSO_GENERATOR_URL", "TURSO_GENERATOR_TOKEN")
        }
        os.environ.pop("TURSO_GENERATOR_URL", None)
        os.environ.pop("TURSO_GENERATOR_TOKEN", None)
        self.tmpdir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        os.environ["BAGALAU_DB_DIR"] = self.tmpdir.name

        import database as gen_db
        import server as gen_server
        self.gen_db = gen_db
        self.gen_server = gen_server
        self.db_path = os.path.join(self.tmpdir.name, "bagalau.sqlite3")
        gen_db.DB_DIR = self.tmpdir.name
        gen_db.DB_PATH = self.db_path
        gen_db.set_current_db_path(self.db_path)

        asyncio.run(gen_db.init_db(self.db_path))

        # Seed a test launch "ТЕСТ 9 класс А"
        self.launch_id = "test-launch-9a-" + uuid.uuid4().hex[:8]
        con = sqlite3.connect(self.db_path)
        teacher_id = con.execute("SELECT id FROM teachers LIMIT 1").fetchone()[0]
        now = datetime.now().isoformat()
        tasks_json = json.dumps([
            {"id": "t1", "variant": "1", "order_index": 0, "question_type": "short_text", "question_text": "2+2?", "max_score": 1},
            {"id": "t2", "variant": "2", "order_index": 0, "question_type": "short_text", "question_text": "3+3?", "max_score": 1},
        ], ensure_ascii=False)
        con.execute(
            """
            INSERT INTO tests (id, teacher_id, title, exam_type, subject, grade_level, quarter, created_at, updated_at)
            VALUES (?, ?, ?, 'СОР', 'Информатика', '9', 2, ?, ?)
            """,
            ("test-1", teacher_id, "ТЕСТ 9 класс А", now, now),
        )
        con.execute(
            """
            INSERT INTO launches (
                id, test_id, teacher_id, title, allowed_classes_json,
                duration_minutes, manual_approval, status, snapshot_tasks_json, created_at
            ) VALUES (?, ?, ?, ?, ?, 40, 0, 'active', ?, ?)
            """,
            (
                self.launch_id, "test-1", teacher_id, "ТЕСТ 9 класс А",
                json.dumps(["9 класс А", "9 класс Б"], ensure_ascii=False), tasks_json, now,
            ),
        )
        con.commit()
        con.close()

        from fastapi.testclient import TestClient
        self.TestClient = TestClient

    def tearDown(self):
        self.gen_db.set_current_db_path(None)
        for k, v in self._orig_env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        self.tmpdir.cleanup()

    def test_same_ip_different_browsers_join_without_approval(self):
        # Two separate browser clients (separate cookie jars) sharing the same IP ("testclient")
        with self.TestClient(self.gen_server.app) as c1, self.TestClient(self.gen_server.app) as c2:
            r1 = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r1.status_code, 200, r1.text)
            d1 = r1.json()
            self.assertEqual(d1["status"], "approved")
            self.assertTrue(d1.get("device_token"))
            self.assertIn("bagalau_device_id", c1.cookies)
            set_cookies = r1.headers.get_list("set-cookie")
            for name in ("bagalau_student_token", "bagalau_join_guard", "bagalau_device_id"):
                matching = [h for h in set_cookies if h.startswith(f"{name}=")]
                self.assertEqual(len(matching), 1, set_cookies)
                self.assertNotIn("max-age=", matching[0].lower())
                self.assertNotIn("expires=", matching[0].lower())

            r2 = c2.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Петров Пётр",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r2.status_code, 200, r2.text)
            d2 = r2.json()
            self.assertEqual(d2["status"], "approved")
            self.assertTrue(d2.get("device_token"))
            self.assertNotEqual(d1["device_token"], d2["device_token"])

        con = sqlite3.connect(self.db_path)
        rows = con.execute(
            "SELECT student_name, status, is_duplicate_flag, ip_address, device_token FROM student_attempts WHERE launch_id = ?",
            (self.launch_id,),
        ).fetchall()
        con.close()
        self.assertEqual(len(rows), 2)
        for _, status, is_dup, ip_addr, dev_tok in rows:
            self.assertEqual(status, "approved")
            self.assertEqual(is_dup, 0)
            self.assertIsNone(ip_addr)
            self.assertTrue(dev_tok)

    def test_same_browser_different_student_requires_approval(self):
        with self.TestClient(self.gen_server.app) as c1:
            r1 = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r1.status_code, 200)
            dev_tok = r1.json()["device_token"]

            # Even if cookies are cleared, X-Device-Token from localStorage catches the duplicate browser
            c1.cookies.clear()
            r2 = c1.post(
                f"/api/student/join/{self.launch_id}",
                headers={"X-Device-Token": dev_tok},
                json={
                    "student_name": "Сидоров Сидор",
                    "student_class": "9 класс А",
                    "variant": "2",
                },
            )
            self.assertEqual(r2.status_code, 200, r2.text)
            self.assertEqual(r2.json()["status"], "waiting_approval")

    def test_incognito_same_identity_requires_approval(self):
        with self.TestClient(self.gen_server.app) as c1, self.TestClient(self.gen_server.app) as c2:
            r1 = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r1.status_code, 200)
            self.assertEqual(r1.json()["status"], "approved")

            r2 = c2.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "2",
            })
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(r2.json()["status"], "waiting_approval")

    def test_removed_attempt_does_not_block_same_device(self):
        with self.TestClient(self.gen_server.app) as c1:
            r1 = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r1.status_code, 200)
            att_id = r1.json()["attempt_id"]

            con = sqlite3.connect(self.db_path)
            con.execute("UPDATE student_attempts SET status = 'removed' WHERE id = ?", (att_id,))
            con.commit()
            con.close()

            r2 = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(r2.json()["status"], "approved")

    def test_migration_preserves_existing_attempts_and_answers(self):
        legacy_db = os.path.join(self.tmpdir.name, "legacy.sqlite3")
        con = sqlite3.connect(legacy_db)
        con.executescript("""
            CREATE TABLE student_attempts (
                id TEXT PRIMARY KEY,
                launch_id TEXT NOT NULL,
                student_name TEXT NOT NULL,
                student_class TEXT NOT NULL,
                attempt_token TEXT UNIQUE NOT NULL,
                status TEXT NOT NULL DEFAULT 'submitted',
                server_deadline TEXT,
                ip_address TEXT,
                created_at TEXT NOT NULL
            );
            CREATE TABLE student_answers (
                id TEXT PRIMARY KEY,
                attempt_id TEXT NOT NULL,
                task_id TEXT NOT NULL,
                answer_json TEXT,
                final_score REAL
            );
            INSERT INTO student_attempts VALUES (
                'att-old', 'launch-old', 'Старый Ученик', '9 класс А', 'tok-old', 'submitted', NULL, '176.110.124.46', '2026-01-01T10:00:00'
            );
            INSERT INTO student_answers VALUES (
                'ans-old', 'att-old', 'task-1', '"42"', 2.0
            );
        """)
        con.commit()
        con.close()

        asyncio.run(self.gen_db.init_db(legacy_db))

        con = sqlite3.connect(legacy_db)
        cols = [r[1] for r in con.execute("PRAGMA table_info(student_attempts)").fetchall()]
        self.assertIn("device_token", cols)
        att = con.execute("SELECT student_name, status FROM student_attempts WHERE id = 'att-old'").fetchone()
        ans = con.execute("SELECT answer_json, final_score FROM student_answers WHERE id = 'ans-old'").fetchone()
        con.close()
        self.assertEqual(att, ("Старый Ученик", "submitted"))
        self.assertEqual(ans, ('"42"', 2.0))

    def test_submitted_9a_allows_9b_immediately_and_same_class_after_10_min(self):
        with self.TestClient(self.gen_server.app) as c1:
            # 9A joins and submits
            r1 = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r1.status_code, 200)
            att1_id = r1.json()["attempt_id"]

            # While 9A is still active (not submitted), 9B on the same browser requires approval
            r_active = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Смирнов Олег",
                "student_class": "9 класс Б",
                "variant": "1",
            })
            self.assertEqual(r_active.status_code, 200)
            self.assertEqual(r_active.json()["status"], "waiting_approval")

            # Clean up pending 9B attempt and mark 9A as submitted just now
            con = sqlite3.connect(self.db_path)
            con.execute("UPDATE student_attempts SET status = 'removed' WHERE id = ?", (r_active.json()["attempt_id"],))
            con.execute(
                "UPDATE student_attempts SET status = 'submitted', submitted_at = ? WHERE id = ?",
                (datetime.now(timezone.utc).isoformat(), att1_id),
            )
            con.commit()
            con.close()

            # Same class (9A) within 10 minutes still requires approval
            r_same_soon = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Козлов Денис",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(r_same_soon.status_code, 200)
            self.assertEqual(r_same_soon.json()["status"], "waiting_approval")

            # Remove that attempt and restore 9A cookies on client, then 9B joins right away
            con = sqlite3.connect(self.db_path)
            con.execute("UPDATE student_attempts SET status = 'removed' WHERE id = ?", (r_same_soon.json()["attempt_id"],))
            con.commit()
            con.close()
            c1.cookies.set("bagalau_join_guard", r1.json()["attempt_token"], path=f"/api/student/join/{self.launch_id}")

            r_9b = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Петров Пётр",
                "student_class": "9 класс Б",
                "variant": "1",
            })
            self.assertEqual(r_9b.status_code, 200)
            self.assertEqual(r_9b.json()["status"], "approved")

            # Mark 9B submitted 11 minutes ago -> another 9B student enters immediately without approval
            old_ts = (datetime.now(timezone.utc) - timedelta(minutes=11)).isoformat()
            con = sqlite3.connect(self.db_path)
            con.execute(
                "UPDATE student_attempts SET status = 'submitted', created_at = ?, started_at = ?, submitted_at = ? WHERE id = ?",
                (old_ts, old_ts, old_ts, r_9b.json()["attempt_id"]),
            )
            con.commit()
            con.close()

            r_9b_next = c1.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Орлов Артём",
                "student_class": "9 класс Б",
                "variant": "1",
            })
            self.assertEqual(r_9b_next.status_code, 200)
            self.assertEqual(r_9b_next.json()["status"], "approved")

    def test_teacher_can_switch_student_variant_while_waiting_only(self):
        with self.TestClient(self.gen_server.app) as student_client, self.TestClient(self.gen_server.app) as teacher_client:
            # Teacher logs in
            login = teacher_client.post("/api/teacher/login", json={
                "username": "teacher",
                "password": "bagalau2026",
            })
            self.assertEqual(login.status_code, 200, login.text)

            # Student joins with Variant 1 (approved / waiting to start)
            joined = student_client.post(f"/api/student/join/{self.launch_id}", json={
                "student_name": "Иванов Иван",
                "student_class": "9 класс А",
                "variant": "1",
            })
            self.assertEqual(joined.status_code, 200)
            att_id = joined.json()["attempt_id"]
            att_tok = joined.json()["attempt_token"]

            # Teacher switches student to Variant 2 while waiting
            res = teacher_client.post(
                f"/api/launches/{self.launch_id}/students/{att_id}/action",
                json={"action": "set_variant", "variant": "2"},
            )
            self.assertEqual(res.status_code, 200, res.text)
            self.assertEqual(res.json().get("variant"), "2")

            # Student fetches attempt -> gets Variant 2 + Variant 2 bg_color + Variant 2 task
            att = student_client.get("/api/student/attempt", headers={"X-Attempt-Token": att_tok})
            self.assertEqual(att.status_code, 200)
            att_data = att.json()
            self.assertEqual(att_data["variant"], "2")
            self.assertEqual(att_data["bg_color"], att_data["bg_color_v2"])
            self.assertEqual([t["id"] for t in att_data["tasks"]], ["t2"])

            # Once student starts exam (in_progress), changing variant is rejected
            started = student_client.post("/api/student/start", headers={"X-Attempt-Token": att_tok})
            self.assertEqual(started.status_code, 200)
            res_after = teacher_client.post(
                f"/api/launches/{self.launch_id}/students/{att_id}/action",
                json={"action": "set_variant", "variant": "1"},
            )
            self.assertEqual(res_after.status_code, 400)

    def test_ui_hides_workplace_column_and_token_text(self):
        teacher_html = (GEN_DIR / "templates" / "teacher.html").read_text(encoding="utf-8")
        teacher_js = (GEN_DIR / "static" / "js" / "teacher.js").read_text(encoding="utf-8")
        dashboard_html = (ROOT / "dashboard.html").read_text(encoding="utf-8")
        cabinet_gen_js = (ROOT / "static" / "test-generator.js").read_text(encoding="utf-8")
        self.assertNotIn("Рабочее место", teacher_html)
        self.assertNotIn("Рабочее место (ПК / Сеть)", dashboard_html)
        self.assertNotIn("device_label", teacher_js)
        self.assertNotIn("device_label", cabinet_gen_js)
        self.assertNotIn("device_token", teacher_js)
        self.assertNotIn("device_token", cabinet_gen_js)


if __name__ == "__main__":
    unittest.main()
