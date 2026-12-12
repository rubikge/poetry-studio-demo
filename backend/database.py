import hashlib
import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("DATA_DIR", str(BASE_DIR / "data")))
DB_PATH = DATA_DIR / "app.db"
SEED_PATH = BASE_DIR / "seed_poems.json"


def utc_now() -> str:
    """Return an ISO-8601 UTC timestamp rounded to seconds."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def hash_password(password: str, salt: str | None = None) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 with a random salt."""
    if salt is None:
        salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        120_000,
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2 hash."""
    if "$" not in stored_hash:
        return False
    salt, _ = stored_hash.split("$", 1)
    return secrets.compare_digest(hash_password(password, salt), stored_hash)


def get_conn() -> sqlite3.Connection:
    """Open a raw sqlite3 connection with Row factory and foreign keys enabled."""
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _insert_seed_poem(conn: sqlite3.Connection, user_id: int, poem_spec: dict, now: str) -> None:
    p_cur = conn.execute(
        """
        INSERT INTO poems (user_id, locale, title, body, status, tags, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user_id,
            poem_spec.get("locale", "en"),
            poem_spec["title"],
            poem_spec["body"],
            poem_spec.get("status", "draft"),
            poem_spec.get("tags", ""),
            now,
            now,
        ),
    )
    poem_id = p_cur.lastrowid

    for rev in poem_spec.get("revisions", []):
        conn.execute(
            """
            INSERT INTO poem_revisions (
                poem_id, version_num, title, body, status, change_note, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                poem_id,
                rev["version_num"],
                rev["title"],
                rev["body"],
                rev.get("status", "draft"),
                rev.get("change_note", "Earlier draft"),
                now,
            ),
        )


def init_db() -> None:
    """Create all tables on startup if missing, migrate columns, and seed initial data."""
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                display_name TEXT NOT NULL,
                role_bio TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS poems (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                locale TEXT NOT NULL DEFAULT 'ru',
                title TEXT NOT NULL,
                body TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'idea',
                tags TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS poem_revisions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                poem_id INTEGER NOT NULL,
                version_num INTEGER NOT NULL,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                status TEXT NOT NULL,
                change_note TEXT NOT NULL DEFAULT 'Saved revision',
                created_at TEXT NOT NULL,
                FOREIGN KEY (poem_id) REFERENCES poems(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS chat_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                locale TEXT NOT NULL DEFAULT 'en',
                title TEXT NOT NULL DEFAULT 'New chat',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                session_id INTEGER,
                role TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'assistant',
                content TEXT NOT NULL,
                links_json TEXT NOT NULL DEFAULT '[]',
                tool_steps_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS waitlist (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            """
        )

        poem_cols = {row["name"] for row in conn.execute("PRAGMA table_info(poems)").fetchall()}
        if "locale" not in poem_cols:
            conn.execute("ALTER TABLE poems ADD COLUMN locale TEXT NOT NULL DEFAULT 'ru'")

        msg_cols = {row["name"] for row in conn.execute("PRAGMA table_info(chat_messages)").fetchall()}
        if "tool_steps_json" not in msg_cols:
            conn.execute("ALTER TABLE chat_messages ADD COLUMN tool_steps_json TEXT NOT NULL DEFAULT '[]'")
        if "session_id" not in msg_cols:
            conn.execute("ALTER TABLE chat_messages ADD COLUMN session_id INTEGER")

        existing_users = conn.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
        if existing_users == 0 and SEED_PATH.is_file():
            _seed_from_json(conn)

        # Remove demo guest user if left over from an earlier database
        conn.execute("DELETE FROM users WHERE username = 'guest'")

        # Ensure Dr. Yuri naming and clean bio
        conn.execute(
            """
            UPDATE users
            SET display_name = 'Dr. Yuri (Dad)',
                role_bio = ''
            WHERE username = 'dad'
            """
        )

        # Seed English Lewis Carroll archive into existing DB if missing
        dad_row = conn.execute("SELECT id FROM users WHERE username = 'dad'").fetchone()
        if dad_row and SEED_PATH.is_file():
            en_count = conn.execute(
                "SELECT COUNT(*) AS cnt FROM poems WHERE user_id = ? AND locale = 'en'",
                (dad_row["id"],),
            ).fetchone()["cnt"]
            if en_count == 0:
                payload = json.loads(SEED_PATH.read_text(encoding="utf-8"))
                now = utc_now()
                for user_spec in payload.get("users", []):
                    if user_spec.get("username") == "dad":
                        for poem_spec in user_spec.get("poems", []):
                            if poem_spec.get("locale") == "en":
                                _insert_seed_poem(conn, dad_row["id"], poem_spec, now)

        # Remove legacy generic welcome stubs without a session
        conn.execute(
            """
            DELETE FROM chat_messages
            WHERE session_id IS NULL
              AND role = 'assistant'
              AND (
                content LIKE 'Welcome to your poetry studio%'
                OR content LIKE 'Добро пожаловать в кабинет стихов%'
              )
            """
        )

        # Migrate any remaining orphan messages into a default session per user
        orphan_users = conn.execute(
            "SELECT DISTINCT user_id FROM chat_messages WHERE session_id IS NULL"
        ).fetchall()
        for urow in orphan_users:
            uid = urow["user_id"]
            now = utc_now()
            first_msg = conn.execute(
                """
                SELECT content FROM chat_messages
                WHERE user_id = ? AND session_id IS NULL AND role = 'user'
                ORDER BY id ASC LIMIT 1
                """,
                (uid,),
            ).fetchone()
            title = (
                (first_msg["content"][:44] + ("..." if len(first_msg["content"]) > 44 else ""))
                if first_msg
                else "Прежний диалог"
            )
            s_cur = conn.execute(
                """
                INSERT INTO chat_sessions (user_id, locale, title, created_at, updated_at)
                VALUES (?, 'ru', ?, ?, ?)
                """,
                (uid, title, now, now),
            )
            conn.execute(
                "UPDATE chat_messages SET session_id = ? WHERE user_id = ? AND session_id IS NULL",
                (s_cur.lastrowid, uid),
            )

        conn.commit()
    finally:
        conn.close()


def _seed_from_json(conn: sqlite3.Connection) -> None:
    """Load initial demo user and bilingual sample poems from seed_poems.json."""
    payload = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    now = utc_now()

    for user_spec in payload.get("users", []):
        cur = conn.execute(
            """
            INSERT INTO users (username, display_name, role_bio, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                user_spec["username"],
                user_spec["display_name"],
                user_spec.get("role_bio", ""),
                hash_password(user_spec["password"]),
                now,
            ),
        )
        user_id = cur.lastrowid

        for poem_spec in user_spec.get("poems", []):
            _insert_seed_poem(conn, user_id, poem_spec, now)
