import json
import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from agent import (
    build_idea_from_dictation,
    format_dictated_stanza,
    handle_agent_turn,
    suggest_poem_tags,
    transcribe_audio_clip,
)
from database import get_conn, hash_password, init_db, utc_now, verify_password

load_dotenv(Path(__file__).resolve().parent / ".env", override=False)
init_db()

app = FastAPI(title="Surgeon's Verse — Poetry Studio API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _norm_locale(locale: str | None) -> str:
    return "ru" if str(locale or "").strip().lower().startswith("ru") else "en"


class RegisterIn(BaseModel):
    username: str
    display_name: str
    password: str
    role_bio: str = ""


class LoginIn(BaseModel):
    username: str
    password: str


class PoemIn(BaseModel):
    user_id: int
    locale: Literal["en", "ru"] = "en"
    title: str
    body: str = ""
    status: Literal["idea", "draft", "finished"] = "idea"
    tags: str = ""
    change_note: str = "Updated poem"
    create_revision: bool = True


class RestoreIn(BaseModel):
    user_id: int


class CheckpointIn(BaseModel):
    user_id: int
    change_note: str = "Auto-saved checkpoint"


class SuggestTagsIn(BaseModel):
    title: str = ""
    body: str = ""
    existing_tags: list[str] = []
    locale: Literal["en", "ru"] = "en"


class FormatStanzaIn(BaseModel):
    text: str
    lang: str = "en-US"


class TranscribeAudioIn(BaseModel):
    audio_base64: str
    mime_type: str = "audio/webm"
    lang: str = "en-US"
    mode: Literal["chat", "stanza"] = "chat"


class VoiceIdeaIn(BaseModel):
    user_id: int
    text: str
    locale: Literal["en", "ru"] = "en"


class SessionCreateIn(BaseModel):
    user_id: int
    locale: Literal["en", "ru"] = "en"
    title: str = ""


class AgentChatIn(BaseModel):
    user_id: int
    message: str
    mode: Literal["assistant", "rhyme_advisor"] = "assistant"
    locale: Literal["en", "ru"] = "en"
    session_id: int | None = None
    focused_poem_ids: list[int] = []
    open_poem_id: int | None = None
    active_poem_id: int | None = None


class WaitlistIn(BaseModel):
    name: str
    email: str
    note: str = ""


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "surgeons-verse-api",
        "ai_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "model": os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen",
        "fast_model": os.getenv("GEMINI_FAST_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite",
        "thinking_level": os.getenv("GEMINI_THINKING_LEVEL", "LOW").strip().upper() or "LOW",
    }


@app.get("/api/users/demo")
def list_demo_users():
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT id, username, display_name, role_bio FROM users ORDER BY id ASC"
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterIn):
    username = payload.username.strip().lower()
    if len(username) < 2 or len(payload.password) < 3:
        raise HTTPException(status_code=400, detail="Username >= 2 chars and password >= 3 chars required")
    conn = get_conn()
    try:
        existing = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Username already exists")
        now = utc_now()
        cur = conn.execute(
            """
            INSERT INTO users (username, display_name, role_bio, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                username,
                payload.display_name.strip() or username,
                payload.role_bio.strip(),
                hash_password(payload.password),
                now,
            ),
        )
        user_id = cur.lastrowid
        conn.commit()
        user_row = conn.execute(
            "SELECT id, username, display_name, role_bio FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return dict(user_row)
    finally:
        conn.close()


@app.post("/api/auth/login")
def login(payload: LoginIn):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT id, username, display_name, role_bio, password_hash FROM users WHERE username = ?",
            (payload.username.strip().lower(),),
        ).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid username or password")
        return {
            "id": row["id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "role_bio": row["role_bio"],
        }
    finally:
        conn.close()


@app.get("/api/poems/featured")
def get_featured_poem(locale: str = Query("en")):
    loc = _norm_locale(locale)
    conn = get_conn()
    try:
        row = conn.execute(
            """
            SELECT p.id, p.locale, p.title, p.body, p.status, u.display_name AS author_name
            FROM poems p
            JOIN users u ON u.id = p.user_id
            WHERE p.status = 'finished' AND p.locale = ?
            ORDER BY p.id ASC
            LIMIT 1
            """,
            (loc,),
        ).fetchone()
        if not row:
            if loc == "ru":
                return {
                    "locale": "ru",
                    "title": "Я вас любил...",
                    "body": "Я вас любил: любовь еще, быть может,\nВ душе моей угасла не совсем;\nНо пусть она вас больше не тревожит;\nЯ не хочу печалить вас ничем.",
                    "status": "finished",
                    "author_name": "Dr. Yuri (Dad)",
                }
            return {
                "locale": "en",
                "title": "Jabberwocky",
                "body": "'Twas brillig, and the slithy toves\nDid gyre and gimble in the wabe:\nAll mimsy were the borogoves,\nAnd the mome raths outgrabe.",
                "status": "finished",
                "author_name": "Dr. Yuri (Dad)",
            }
        return dict(row)
    finally:
        conn.close()


@app.get("/api/poems")
def list_poems(
    user_id: int = Query(...),
    status: str = Query("all"),
    q: str = Query(""),
    locale: str = Query("en"),
):
    loc = _norm_locale(locale)
    conn = get_conn()
    try:
        sql = """
            SELECT p.id, p.user_id, p.locale, p.title, p.body, p.status, p.tags, p.created_at, p.updated_at,
                   (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
            FROM poems p
            WHERE p.user_id = ? AND p.locale = ?
        """
        params: list[object] = [user_id, loc]
        if status in ("idea", "draft", "finished"):
            sql += " AND p.status = ?"
            params.append(status)
        if q.strip():
            like = f"%{q.strip()}%"
            sql += " AND (p.title LIKE ? OR p.body LIKE ? OR p.tags LIKE ?)"
            params.extend([like, like, like])
        sql += " ORDER BY p.updated_at DESC, p.id DESC"
        rows = conn.execute(sql, tuple(params)).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@app.post("/api/poems", status_code=201)
def create_poem(payload: PoemIn):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Poem title is required")
    conn = get_conn()
    try:
        now = utc_now()
        cur = conn.execute(
            """
            INSERT INTO poems (user_id, locale, title, body, status, tags, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.user_id,
                payload.locale,
                title,
                payload.body,
                payload.status,
                payload.tags.strip(),
                now,
                now,
            ),
        )
        poem_id = cur.lastrowid
        conn.execute(
            """
            INSERT INTO poem_revisions (poem_id, version_num, title, body, status, change_note, created_at)
            VALUES (?, 1, ?, ?, ?, ?, ?)
            """,
            (
                poem_id,
                title,
                payload.body,
                payload.status,
                payload.change_note.strip() or "Initial version",
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
            FROM poems p WHERE p.id = ?
            """,
            (poem_id,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.get("/api/poems/{poem_id}")
def get_poem(poem_id: int, user_id: int = Query(...)):
    conn = get_conn()
    try:
        row = conn.execute(
            """
            SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
            FROM poems p
            WHERE p.id = ? AND p.user_id = ?
            """,
            (poem_id, user_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Poem not found for this user")
        return dict(row)
    finally:
        conn.close()


@app.put("/api/poems/{poem_id}")
def update_poem(poem_id: int, payload: PoemIn):
    conn = get_conn()
    try:
        existing = conn.execute(
            "SELECT * FROM poems WHERE id = ? AND user_id = ?",
            (poem_id, payload.user_id),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Poem not found for this user")

        new_title = payload.title.strip() or existing["title"]
        changed = (
            new_title != existing["title"]
            or payload.body != existing["body"]
            or payload.status != existing["status"]
        )
        now = utc_now()

        if changed and payload.create_revision:
            latest = conn.execute(
                """
                SELECT title, body, status
                FROM poem_revisions
                WHERE poem_id = ?
                ORDER BY version_num DESC, id DESC
                LIMIT 1
                """,
                (poem_id,),
            ).fetchone()
            same_as_latest = (
                latest is not None
                and latest["title"] == existing["title"]
                and latest["body"] == existing["body"]
                and latest["status"] == existing["status"]
            )
            if not same_as_latest:
                max_ver = conn.execute(
                    "SELECT COALESCE(MAX(version_num), 0) AS mv FROM poem_revisions WHERE poem_id = ?",
                    (poem_id,),
                ).fetchone()["mv"]
                conn.execute(
                    """
                    INSERT INTO poem_revisions (poem_id, version_num, title, body, status, change_note, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        poem_id,
                        max_ver + 1,
                        existing["title"],
                        existing["body"],
                        existing["status"],
                        payload.change_note.strip() or f"Snapshot before edit (v{max_ver + 1})",
                        now,
                    ),
                )

        conn.execute(
            """
            UPDATE poems
            SET title = ?, body = ?, status = ?, tags = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                new_title,
                payload.body,
                payload.status,
                payload.tags.strip(),
                now,
                poem_id,
                payload.user_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
            FROM poems p WHERE p.id = ?
            """,
            (poem_id,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.delete("/api/poems/{poem_id}")
def delete_poem(poem_id: int, user_id: int = Query(...)):
    conn = get_conn()
    try:
        cur = conn.execute(
            "DELETE FROM poems WHERE id = ? AND user_id = ?",
            (poem_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Poem not found for this user")
        return {"deleted": True, "id": poem_id}
    finally:
        conn.close()


@app.get("/api/poems/{poem_id}/revisions")
def list_revisions(poem_id: int, user_id: int = Query(...)):
    conn = get_conn()
    try:
        owner = conn.execute(
            "SELECT id FROM poems WHERE id = ? AND user_id = ?",
            (poem_id, user_id),
        ).fetchone()
        if not owner:
            raise HTTPException(status_code=404, detail="Poem not found for this user")
        rows = conn.execute(
            """
            SELECT id, poem_id, version_num, title, body, status, change_note, created_at
            FROM poem_revisions
            WHERE poem_id = ?
            ORDER BY version_num DESC, id DESC
            """,
            (poem_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@app.post("/api/poems/{poem_id}/restore/{rev_id}")
def restore_revision(poem_id: int, rev_id: int, payload: RestoreIn):
    conn = get_conn()
    try:
        existing = conn.execute(
            "SELECT * FROM poems WHERE id = ? AND user_id = ?",
            (poem_id, payload.user_id),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Poem not found for this user")

        target_rev = conn.execute(
            "SELECT * FROM poem_revisions WHERE id = ? AND poem_id = ?",
            (rev_id, poem_id),
        ).fetchone()
        if not target_rev:
            raise HTTPException(status_code=404, detail="Revision not found")

        now = utc_now()
        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version_num), 0) AS mv FROM poem_revisions WHERE poem_id = ?",
            (poem_id,),
        ).fetchone()["mv"]

        conn.execute(
            """
            INSERT INTO poem_revisions (poem_id, version_num, title, body, status, change_note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                poem_id,
                max_ver + 1,
                existing["title"],
                existing["body"],
                existing["status"],
                f"Auto-saved before restoring v{target_rev['version_num']}",
                now,
            ),
        )

        conn.execute(
            """
            UPDATE poems
            SET title = ?, body = ?, status = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                target_rev["title"],
                target_rev["body"],
                target_rev["status"],
                now,
                poem_id,
                payload.user_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
            FROM poems p WHERE p.id = ?
            """,
            (poem_id,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.post("/api/poems/{poem_id}/checkpoint")
def checkpoint_poem(poem_id: int, payload: CheckpointIn):
    conn = get_conn()
    try:
        current = conn.execute(
            "SELECT * FROM poems WHERE id = ? AND user_id = ?",
            (poem_id, payload.user_id),
        ).fetchone()
        if not current:
            raise HTTPException(status_code=404, detail="Poem not found for this user")

        latest = conn.execute(
            """
            SELECT title, body, status
            FROM poem_revisions
            WHERE poem_id = ?
            ORDER BY version_num DESC, id DESC
            LIMIT 1
            """,
            (poem_id,),
        ).fetchone()

        created = False
        if (
            latest is None
            or latest["title"] != current["title"]
            or latest["body"] != current["body"]
            or latest["status"] != current["status"]
        ):
            max_ver = conn.execute(
                "SELECT COALESCE(MAX(version_num), 0) AS mv FROM poem_revisions WHERE poem_id = ?",
                (poem_id,),
            ).fetchone()["mv"]
            now = utc_now()
            conn.execute(
                """
                INSERT INTO poem_revisions (poem_id, version_num, title, body, status, change_note, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    poem_id,
                    max_ver + 1,
                    current["title"],
                    current["body"],
                    current["status"],
                    payload.change_note.strip() or "Auto-saved checkpoint",
                    now,
                ),
            )
            conn.commit()
            created = True

        rev_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM poem_revisions WHERE poem_id = ?",
            (poem_id,),
        ).fetchone()["cnt"]
        return {"created": created, "revision_count": rev_count}
    finally:
        conn.close()


@app.post("/api/poems/suggest-tags")
async def suggest_tags_endpoint(payload: SuggestTagsIn):
    tags = await suggest_poem_tags(
        title=payload.title,
        body=payload.body,
        existing_tags=payload.existing_tags,
        locale=payload.locale,
    )
    return {"tags": tags}


@app.post("/api/voice/format-stanza")
async def format_stanza_endpoint(payload: FormatStanzaIn):
    formatted = await format_dictated_stanza(text=payload.text, lang=payload.lang)
    return {"text": formatted}


@app.post("/api/voice/transcribe")
async def transcribe_voice_endpoint(payload: TranscribeAudioIn):
    text = await transcribe_audio_clip(
        audio_base64=payload.audio_base64,
        mime_type=payload.mime_type,
        lang=payload.lang,
        mode=payload.mode,
    )
    return {"text": text}


@app.post("/api/voice/create-idea", status_code=201)
async def create_voice_idea(payload: VoiceIdeaIn):
    raw_text = payload.text.strip()
    if not raw_text:
        raise HTTPException(status_code=400, detail="Dictated text cannot be empty")
    loc = _norm_locale(payload.locale)
    structured = await build_idea_from_dictation(text=raw_text, locale=loc)

    conn = get_conn()
    try:
        user_exists = conn.execute("SELECT id FROM users WHERE id = ?", (payload.user_id,)).fetchone()
        if not user_exists:
            raise HTTPException(status_code=404, detail="User not found")

        now = utc_now()
        change_note = "Голосовая идея" if loc == "ru" else "Voice idea"
        cur = conn.execute(
            """
            INSERT INTO poems (user_id, locale, title, body, status, tags, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'idea', ?, ?, ?)
            """,
            (
                payload.user_id,
                loc,
                structured["title"],
                structured["body"],
                structured["tags"],
                now,
                now,
            ),
        )
        poem_id = cur.lastrowid
        conn.execute(
            """
            INSERT INTO poem_revisions (poem_id, version_num, title, body, status, change_note, created_at)
            VALUES (?, 1, ?, ?, 'idea', ?, ?)
            """,
            (
                poem_id,
                structured["title"],
                structured["body"],
                change_note,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
            FROM poems p WHERE p.id = ?
            """,
            (poem_id,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.get("/api/agent/sessions")
def list_agent_sessions(user_id: int = Query(...), locale: str = Query("en")):
    loc = _norm_locale(locale)
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT s.id, s.user_id, s.locale, s.title, s.created_at, s.updated_at,
                   (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) AS message_count,
                   COALESCE(
                       (SELECT m.content FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC LIMIT 1),
                       ''
                   ) AS preview
            FROM chat_sessions s
            WHERE s.user_id = ? AND s.locale = ?
            ORDER BY s.updated_at DESC, s.id DESC
            """,
            (user_id, loc),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["preview"] = item["preview"][:90]
            out.append(item)
        return out
    finally:
        conn.close()


@app.post("/api/agent/sessions", status_code=201)
def create_agent_session(payload: SessionCreateIn):
    loc = _norm_locale(payload.locale)
    default_title = "Новый чат" if loc == "ru" else "New chat"
    title = payload.title.strip() or default_title
    conn = get_conn()
    try:
        user_exists = conn.execute("SELECT id FROM users WHERE id = ?", (payload.user_id,)).fetchone()
        if not user_exists:
            raise HTTPException(status_code=404, detail="User not found")
        now = utc_now()
        cur = conn.execute(
            """
            INSERT INTO chat_sessions (user_id, locale, title, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (payload.user_id, loc, title, now, now),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT id, user_id, locale, title, created_at, updated_at,
                   0 AS message_count, '' AS preview
            FROM chat_sessions WHERE id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@app.delete("/api/agent/sessions/{session_id}")
def delete_agent_session(session_id: int, user_id: int = Query(...)):
    conn = get_conn()
    try:
        owner = conn.execute(
            "SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?",
            (session_id, user_id),
        ).fetchone()
        if not owner:
            raise HTTPException(status_code=404, detail="Chat session not found")
        conn.execute("DELETE FROM chat_messages WHERE session_id = ?", (session_id,))
        conn.execute("DELETE FROM chat_sessions WHERE id = ? AND user_id = ?", (session_id, user_id))
        conn.commit()
        return {"deleted": True, "id": session_id}
    finally:
        conn.close()


@app.get("/api/agent/history")
def agent_history(
    user_id: int = Query(...),
    session_id: int | None = Query(None),
    locale: str = Query("en"),
):
    loc = _norm_locale(locale)
    conn = get_conn()
    try:
        target_session_id = session_id
        if target_session_id is not None:
            owner = conn.execute(
                "SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?",
                (target_session_id, user_id),
            ).fetchone()
            if not owner:
                raise HTTPException(status_code=404, detail="Chat session not found")
        else:
            latest = conn.execute(
                """
                SELECT id FROM chat_sessions
                WHERE user_id = ? AND locale = ?
                ORDER BY updated_at DESC, id DESC
                LIMIT 1
                """,
                (user_id, loc),
            ).fetchone()
            if not latest:
                return []
            target_session_id = latest["id"]

        rows = conn.execute(
            """
            SELECT id, session_id, role, mode, content, links_json, tool_steps_json, created_at
            FROM chat_messages
            WHERE user_id = ? AND session_id = ?
            ORDER BY id ASC
            """,
            (user_id, target_session_id),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["links"] = json.loads(item.pop("links_json") or "[]")
            item["tool_steps"] = json.loads(item.pop("tool_steps_json") or "[]")
            out.append(item)
        return out
    finally:
        conn.close()


@app.post("/api/agent/chat")
async def agent_chat(payload: AgentChatIn):
    text = payload.message.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    loc = _norm_locale(payload.locale)
    conn = get_conn()
    try:
        user_exists = conn.execute("SELECT id FROM users WHERE id = ?", (payload.user_id,)).fetchone()
        if not user_exists:
            raise HTTPException(status_code=404, detail="User not found")

        now = utc_now()
        auto_title = text[:48] + ("..." if len(text) > 48 else "")
        sid = payload.session_id
        session_title = auto_title

        if sid is not None:
            sess = conn.execute(
                "SELECT id, title FROM chat_sessions WHERE id = ? AND user_id = ?",
                (sid, payload.user_id),
            ).fetchone()
            if sess is None:
                sid = None
            else:
                session_title = sess["title"]
                if session_title in ("New chat", "Новый чат", ""):
                    session_title = auto_title
                    conn.execute(
                        "UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ?",
                        (session_title, now, sid),
                    )

        if sid is None:
            s_cur = conn.execute(
                """
                INSERT INTO chat_sessions (user_id, locale, title, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (payload.user_id, loc, auto_title, now, now),
            )
            sid = s_cur.lastrowid
            session_title = auto_title

        recent_rows = conn.execute(
            """
            SELECT role, content
            FROM chat_messages
            WHERE user_id = ? AND session_id = ?
            ORDER BY id DESC
            LIMIT 10
            """,
            (payload.user_id, sid),
        ).fetchall()
        recent_history = [dict(r) for r in reversed(recent_rows)]

        conn.execute(
            """
            INSERT INTO chat_messages (user_id, session_id, role, mode, content, links_json, created_at)
            VALUES (?, ?, 'user', ?, ?, '[]', ?)
            """,
            (payload.user_id, sid, payload.mode, text, now),
        )

        focused_ids = list(payload.focused_poem_ids or [])
        if not focused_ids and payload.active_poem_id is not None:
            focused_ids = [payload.active_poem_id]

        result = await handle_agent_turn(
            conn=conn,
            user_id=payload.user_id,
            message=text,
            mode=payload.mode,
            locale=loc,
            focused_poem_ids=focused_ids,
            open_poem_id=payload.open_poem_id,
            history=recent_history,
        )

        links_json = json.dumps(result["links"], ensure_ascii=False)
        tool_steps_json = json.dumps(result.get("tool_steps", []), ensure_ascii=False)
        conn.execute(
            """
            INSERT INTO chat_messages (user_id, session_id, role, mode, content, links_json, tool_steps_json, created_at)
            VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?)
            """,
            (payload.user_id, sid, payload.mode, result["reply"], links_json, tool_steps_json, now),
        )
        conn.execute(
            "UPDATE chat_sessions SET updated_at = ? WHERE id = ?",
            (now, sid),
        )
        conn.commit()
        return {
            **result,
            "session_id": sid,
            "session_title": session_title,
        }
    finally:
        conn.close()


@app.post("/api/waitlist", status_code=201)
def join_waitlist(payload: WaitlistIn):
    if not payload.name.strip() or "@" not in payload.email:
        raise HTTPException(status_code=400, detail="Valid name and email are required")
    conn = get_conn()
    try:
        now = utc_now()
        cur = conn.execute(
            "INSERT INTO waitlist (name, email, note, created_at) VALUES (?, ?, ?, ?)",
            (payload.name.strip(), payload.email.strip(), payload.note.strip(), now),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "message": "You have been added to the Surgeon's Verse waitlist.",
        }
    finally:
        conn.close()


@app.get("/api/waitlist")
def list_waitlist():
    conn = get_conn()
    try:
        rows = conn.execute("SELECT id, name, email, note, created_at FROM waitlist ORDER BY id DESC").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


DIST_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if DIST_DIR.exists():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")

        file_path = (DIST_DIR / full_path).resolve()
        if full_path and file_path.is_file() and DIST_DIR.resolve() in file_path.parents:
            return FileResponse(file_path)

        return FileResponse(DIST_DIR / "index.html")
