import json
import logging
import os
import re
import sqlite3
from typing import Any

import httpx

from database import utc_now

logger = logging.getLogger("surgeons_verse.agent")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
VALID_STATUSES = ("idea", "draft", "finished")
VALID_THINKING_LEVELS = ("LOW", "MEDIUM", "HIGH", "XHIGH")

_BASE_TOOL_FUNCTIONS: list[dict[str, Any]] = [
    {
        "name": "list_poems",
        "description": (
            "List the user's poems in the active language archive with id, title, status, "
            "tags, short snippet, and revision count."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "status": {
                    "type": "STRING",
                    "enum": ["all", "idea", "draft", "finished"],
                    "description": "Filter by lifecycle status or 'all'.",
                }
            },
        },
    },
    {
        "name": "search_poems",
        "description": (
            "Search the user's poem archive by keyword across title, body, "
            "and tags, optionally filtered by status. Also registers matching poems as clickable links."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {
                    "type": "STRING",
                    "description": "Keyword, theme, or phrase to search for.",
                },
                "status": {
                    "type": "STRING",
                    "enum": ["all", "idea", "draft", "finished"],
                    "description": "Optional status filter.",
                },
            },
        },
    },
    {
        "name": "get_poem",
        "description": (
            "Fetch the full text and metadata of a specific poem by poem_id, "
            "and register it as a clickable link in the UI."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "poem_id": {
                    "type": "INTEGER",
                    "description": "ID of the poem to retrieve.",
                }
            },
            "required": ["poem_id"],
        },
    },
    {
        "name": "get_poem_revisions",
        "description": (
            "Fetch the version history (revisions) of a specific poem to compare "
            "earlier drafts and see how the lines evolved."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "poem_id": {
                    "type": "INTEGER",
                    "description": "ID of the poem whose revision history to read.",
                }
            },
            "required": ["poem_id"],
        },
    },
    {
        "name": "create_poem",
        "description": (
            "Create a new poem or idea in the user's archive and save initial v1 revision. "
            "Preserve the user's exact words verbatim unless they explicitly asked otherwise."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "title": {
                    "type": "STRING",
                    "description": "Concise title derived from the user's input.",
                },
                "body": {
                    "type": "STRING",
                    "description": "Poem lines or raw idea text.",
                },
                "status": {
                    "type": "STRING",
                    "enum": ["idea", "draft", "finished"],
                    "description": "Lifecycle status (default 'idea').",
                },
                "tags": {
                    "type": "STRING",
                    "description": "Comma-separated tags.",
                },
                "change_note": {
                    "type": "STRING",
                    "description": "Short note for the initial v1 revision.",
                },
            },
            "required": ["title", "body"],
        },
    },
    {
        "name": "update_poem",
        "description": (
            "Update an existing poem safely: snapshots the current version into "
            "poem_revisions before saving changes. Call ONLY when the user explicitly "
            "asks to save, retitle, retag, or change the status/text of a poem."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "poem_id": {
                    "type": "INTEGER",
                    "description": "ID of the poem to update.",
                },
                "title": {"type": "STRING", "description": "Updated title."},
                "body": {"type": "STRING", "description": "Updated poem text."},
                "status": {
                    "type": "STRING",
                    "enum": ["idea", "draft", "finished"],
                    "description": "Updated status.",
                },
                "tags": {"type": "STRING", "description": "Updated comma-separated tags."},
                "change_note": {
                    "type": "STRING",
                    "description": "Note explaining the change for version history.",
                },
            },
            "required": ["poem_id"],
        },
    },
    {
        "name": "lookup_wikipedia",
        "description": (
            "Look up literary terms, poetic meters, historical facts, or authors on Wikipedia "
            "when factual background enriches the answer."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {
                    "type": "STRING",
                    "description": "Search topic or literary term.",
                },
                "lang": {
                    "type": "STRING",
                    "enum": ["en", "ru"],
                    "description": "Wikipedia language edition ('en' or 'ru').",
                },
            },
            "required": ["query"],
        },
    },
]

_ANALYZE_VERSE_FUNCTION: dict[str, Any] = {
    "name": "analyze_verse",
    "description": (
        "Analyze verse lines algorithmically: counts stanzas, syllables per line, "
        "last words, and 3-letter line endings to verify meter and rhyme positions."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "text": {
                "type": "STRING",
                "description": "Poem or stanza text to analyze.",
            }
        },
        "required": ["text"],
    },
}

ARCHIVE_TOOLS: list[dict[str, Any]] = [{"functionDeclarations": _BASE_TOOL_FUNCTIONS}]
ADVISOR_TOOLS: list[dict[str, Any]] = [
    {"functionDeclarations": [*_BASE_TOOL_FUNCTIONS, _ANALYZE_VERSE_FUNCTION]}
]


def _normalize_locale(locale: str | None) -> str:
    return "ru" if str(locale or "").strip().lower().startswith("ru") else "en"


def _register_link(state: dict[str, Any], poem: dict[str, Any]) -> None:
    poem_id = poem["id"]
    if any(item["poem_id"] == poem_id for item in state["collected_links"]):
        return
    state["collected_links"].append(
        {
            "poem_id": poem_id,
            "title": poem["title"],
            "status": poem["status"],
        }
    )


def _tool_list_poems(
    conn: sqlite3.Connection, user_id: int, locale: str, args: dict[str, Any]
) -> tuple[dict[str, Any], str]:
    status = str(args.get("status", "all")).strip().lower()
    sql = """
        SELECT p.id, p.title, p.body, p.status, p.tags, p.updated_at,
               (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
        FROM poems p
        WHERE p.user_id = ? AND p.locale = ?
    """
    params: list[Any] = [user_id, locale]
    if status in VALID_STATUSES:
        sql += " AND p.status = ?"
        params.append(status)
    sql += " ORDER BY p.updated_at DESC, p.id DESC"
    rows = conn.execute(sql, tuple(params)).fetchall()
    poems = [
        {
            "id": r["id"],
            "title": r["title"],
            "status": r["status"],
            "tags": r["tags"],
            "snippet": r["body"][:160],
            "revision_count": r["revision_count"],
            "updated_at": r["updated_at"],
        }
        for r in rows
    ]
    return {"count": len(poems), "poems": poems}, f"Listed {len(poems)} poem(s)"


def _tool_search_poems(
    conn: sqlite3.Connection,
    user_id: int,
    locale: str,
    state: dict[str, Any],
    args: dict[str, Any],
) -> tuple[dict[str, Any], str]:
    query = str(args.get("query", "")).strip()
    status = str(args.get("status", "all")).strip().lower()
    sql = """
        SELECT p.id, p.title, p.body, p.status, p.tags, p.updated_at,
               (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
        FROM poems p
        WHERE p.user_id = ? AND p.locale = ?
    """
    params: list[Any] = [user_id, locale]
    if status in VALID_STATUSES:
        sql += " AND p.status = ?"
        params.append(status)
    sql += " ORDER BY p.updated_at DESC, p.id DESC"
    rows = conn.execute(sql, tuple(params)).fetchall()

    tokens = [t for t in re.findall(r"[a-zа-яё0-9]+", query.lower()) if len(t) >= 2]
    scored: list[tuple[int, dict[str, Any]]] = []
    for row in rows:
        item = dict(row)
        haystack = f"{item['title']} {item['body']} {item['tags']} {item['status']}".lower()
        score = 0
        for tok in tokens:
            if tok in item["title"].lower():
                score += 4
            elif tok in haystack:
                score += 2
        if not tokens:
            score = 1
        if score > 0:
            scored.append((score, item))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    matches = [item for _, item in scored[:6]]
    for item in matches:
        _register_link(state, item)

    label = query or status
    return (
        {
            "query": query,
            "count": len(matches),
            "matches": [
                {
                    "id": p["id"],
                    "title": p["title"],
                    "status": p["status"],
                    "tags": p["tags"],
                    "snippet": p["body"][:220],
                    "revision_count": p["revision_count"],
                }
                for p in matches
            ],
        },
        f"Found {len(matches)} match(es) for '{label}'",
    )


def _tool_get_poem(
    conn: sqlite3.Connection, user_id: int, state: dict[str, Any], args: dict[str, Any]
) -> tuple[dict[str, Any], str]:
    try:
        poem_id = int(args["poem_id"])
    except (KeyError, TypeError, ValueError):
        return {"error": "Invalid poem_id"}, "Invalid poem_id"

    row = conn.execute(
        """
        SELECT p.id, p.locale, p.title, p.body, p.status, p.tags, p.created_at, p.updated_at,
               (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
        FROM poems p
        WHERE p.id = ? AND p.user_id = ?
        """,
        (poem_id, user_id),
    ).fetchone()
    if not row:
        return {"error": f"Poem {poem_id} not found"}, f"Poem #{poem_id} not found"

    poem = dict(row)
    _register_link(state, poem)
    return poem, f"Loaded «{poem['title']}»"


def _tool_get_poem_revisions(
    conn: sqlite3.Connection, user_id: int, state: dict[str, Any], args: dict[str, Any]
) -> tuple[dict[str, Any], str]:
    try:
        poem_id = int(args["poem_id"])
    except (KeyError, TypeError, ValueError):
        return {"error": "Invalid poem_id"}, "Invalid poem_id"

    owner = conn.execute(
        "SELECT id, title, status FROM poems WHERE id = ? AND user_id = ?",
        (poem_id, user_id),
    ).fetchone()
    if not owner:
        return {"error": f"Poem {poem_id} not found"}, f"Poem #{poem_id} not found"

    _register_link(state, dict(owner))
    rows = conn.execute(
        """
        SELECT version_num, title, body, status, change_note, created_at
        FROM poem_revisions
        WHERE poem_id = ?
        ORDER BY version_num ASC, id ASC
        """,
        (poem_id,),
    ).fetchall()
    revisions = [dict(r) for r in rows]
    return (
        {"poem_id": poem_id, "title": owner["title"], "revisions": revisions},
        f"Loaded {len(revisions)} revision(s) for «{owner['title']}»",
    )


def _tool_create_poem(
    conn: sqlite3.Connection,
    user_id: int,
    locale: str,
    state: dict[str, Any],
    args: dict[str, Any],
) -> tuple[dict[str, Any], str]:
    title = str(args.get("title", "")).strip()
    body = str(args.get("body", "")).strip()
    if not title:
        first_line = body.splitlines()[0].strip() if body else ("Новая заметка" if locale == "ru" else "New note")
        title = first_line[:48] + ("..." if len(first_line) > 48 else "")
    status = str(args.get("status", "idea")).strip().lower()
    if status not in VALID_STATUSES:
        status = "idea"
    tags = str(args.get("tags", "")).strip()
    default_note = "Создано через ассистента" if locale == "ru" else "Created via assistant"
    change_note = str(args.get("change_note", default_note)).strip() or default_note

    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO poems (user_id, locale, title, body, status, tags, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (user_id, locale, title, body, status, tags, now, now),
    )
    poem_id = cur.lastrowid
    conn.execute(
        """
        INSERT INTO poem_revisions (poem_id, version_num, title, body, status, change_note, created_at)
        VALUES (?, 1, ?, ?, ?, ?, ?)
        """,
        (poem_id, title, body, status, change_note, now),
    )
    row = conn.execute(
        """
        SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
        FROM poems p WHERE p.id = ?
        """,
        (poem_id,),
    ).fetchone()
    created = dict(row)
    state["created_poem"] = created
    _register_link(state, created)
    return created, f"Saved «{created['title']}» (#{poem_id})"


def _tool_update_poem(
    conn: sqlite3.Connection, user_id: int, state: dict[str, Any], args: dict[str, Any]
) -> tuple[dict[str, Any], str]:
    try:
        poem_id = int(args["poem_id"])
    except (KeyError, TypeError, ValueError):
        return {"error": "Invalid poem_id"}, "Invalid poem_id"

    existing = conn.execute(
        "SELECT * FROM poems WHERE id = ? AND user_id = ?",
        (poem_id, user_id),
    ).fetchone()
    if not existing:
        return {"error": f"Poem {poem_id} not found"}, f"Poem #{poem_id} not found"

    new_title = str(args["title"]).strip() if args.get("title") is not None else existing["title"]
    if not new_title:
        new_title = existing["title"]
    new_body = str(args["body"]) if args.get("body") is not None else existing["body"]
    raw_status = str(args["status"]).strip().lower() if args.get("status") is not None else existing["status"]
    new_status = raw_status if raw_status in VALID_STATUSES else existing["status"]
    new_tags = str(args["tags"]).strip() if args.get("tags") is not None else existing["tags"]
    change_note = str(args.get("change_note", "Updated via assistant")).strip() or "Updated via assistant"

    changed = (
        new_title != existing["title"]
        or new_body != existing["body"]
        or new_status != existing["status"]
    )
    now = utc_now()
    if changed:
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
                change_note,
                now,
            ),
        )

    conn.execute(
        """
        UPDATE poems
        SET title = ?, body = ?, status = ?, tags = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
        """,
        (new_title, new_body, new_status, new_tags, now, poem_id, user_id),
    )
    row = conn.execute(
        """
        SELECT p.*, (SELECT COUNT(*) FROM poem_revisions r WHERE r.poem_id = p.id) AS revision_count
        FROM poems p WHERE p.id = ?
        """,
        (poem_id,),
    ).fetchone()
    updated = dict(row)
    state["updated_poem"] = updated
    _register_link(state, updated)
    return updated, f"Updated «{updated['title']}» (revision saved)"


def _count_syllables(line: str) -> int:
    if re.search(r"[а-яёА-ЯЁ]", line):
        return len(re.findall(r"[аеёиоуыэюяАЕЁИОУЫЭЮЯ]", line))
    return len(re.findall(r"[aeiouyAEIOUY]+", line))


def _tool_analyze_verse(args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    text = str(args.get("text", "")).strip()
    if not text:
        return {"error": "Empty text"}, "Empty text for analysis"

    stanzas = [s.strip() for s in re.split(r"\n\s*\n", text) if s.strip()]
    lines_out: list[dict[str, Any]] = []
    line_num = 0
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        line_num += 1
        words = re.findall(r"[A-Za-zА-Яа-яЁё]+", line)
        last_word = words[-1].lower() if words else ""
        lines_out.append(
            {
                "line_number": line_num,
                "text": line,
                "syllables": _count_syllables(line),
                "last_word": last_word,
                "ending_3": last_word[-3:] if last_word else "",
            }
        )
    return (
        {
            "stanza_count": len(stanzas),
            "line_count": len(lines_out),
            "lines": lines_out,
        },
        f"Analyzed {len(lines_out)} line(s) across {len(stanzas)} stanza(s)",
    )


async def _tool_lookup_wikipedia(args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    query = str(args.get("query", "")).strip()
    if not query:
        return {"error": "Empty Wikipedia query"}, "Empty Wikipedia query"
    lang = str(args.get("lang", "en")).strip().lower()
    if lang not in ("ru", "en"):
        lang = "en"

    api_url = f"https://{lang}.wikipedia.org/w/api.php"
    headers = {"User-Agent": "SurgeonsVersePoetryStudio/1.0 (educational poetry agent)"}

    try:
        async with httpx.AsyncClient(timeout=5.0, headers=headers) as client:
            search_resp = await client.get(
                api_url,
                params={
                    "action": "query",
                    "list": "search",
                    "srsearch": query,
                    "srlimit": 3,
                    "format": "json",
                },
            )
            search_resp.raise_for_status()
            hits = search_resp.json().get("query", {}).get("search", [])
            if not hits:
                return (
                    {"query": query, "lang": lang, "results": []},
                    f"Wikipedia ({lang}): no results for '{query}'",
                )

            top_hit = hits[0]
            page_id = top_hit["pageid"]
            extract_resp = await client.get(
                api_url,
                params={
                    "action": "query",
                    "prop": "extracts",
                    "exintro": 1,
                    "explaintext": 1,
                    "exchars": 900,
                    "pageids": page_id,
                    "format": "json",
                },
            )
            extract_resp.raise_for_status()
            pages = extract_resp.json().get("query", {}).get("pages", {})
            top_extract = pages.get(str(page_id), {}).get("extract", "")

            return (
                {
                    "query": query,
                    "lang": lang,
                    "results": [
                        {"title": h["title"], "pageid": h["pageid"]} for h in hits
                    ],
                    "top_title": top_hit["title"],
                    "top_extract": top_extract,
                },
                f"Wikipedia ({lang}): loaded «{top_hit['title']}»",
            )
    except Exception as exc:
        logger.warning("Wikipedia lookup failed for %r (%s): %s", query, lang, exc)
        return {"error": str(exc)}, f"Wikipedia request failed: {exc}"


async def _execute_tool(
    conn: sqlite3.Connection,
    user_id: int,
    locale: str,
    state: dict[str, Any],
    name: str,
    args: dict[str, Any],
) -> tuple[dict[str, Any], str]:
    if name == "list_poems":
        return _tool_list_poems(conn, user_id, locale, args)
    if name == "search_poems":
        return _tool_search_poems(conn, user_id, locale, state, args)
    if name == "get_poem":
        return _tool_get_poem(conn, user_id, state, args)
    if name == "get_poem_revisions":
        return _tool_get_poem_revisions(conn, user_id, state, args)
    if name == "create_poem":
        return _tool_create_poem(conn, user_id, locale, state, args)
    if name == "update_poem":
        return _tool_update_poem(conn, user_id, state, args)
    if name == "analyze_verse":
        return _tool_analyze_verse(args)
    if name == "lookup_wikipedia":
        return await _tool_lookup_wikipedia(args)
    return {"error": f"Unknown tool: {name}"}, f"Unknown tool: {name}"


def _build_system_instruction(
    mode: str,
    locale: str,
    attached_poems: list[dict[str, Any]],
) -> str:
    language_rule = (
        "Active interface language: Russian. Reply in natural Russian unless the user clearly writes in English."
        if locale == "ru"
        else "Active interface language: English. Reply in natural English unless the user clearly writes in Russian."
    )

    if attached_poems:
        items_desc = "\n".join(
            f"  - poem_id={p['id']} | title={p['title']!r} | status={p['status']} | tags={p['tags']!r}\n"
            f"    text:\n{p['body']}"
            for p in attached_poems
        )
        attached_ctx = (
            f"Explicitly attached poem(s) for this turn ({len(attached_poems)}):\n"
            f"{items_desc}\n"
            "Focus your response on these attached poem(s) when relevant, and call get_poem_revisions "
            "if the user asks about their version history."
        )
    else:
        attached_ctx = (
            "No specific poem is attached — assist across the general archive "
            "using search_poems, list_poems, get_poem, or get_poem_revisions."
        )

    if mode == "rhyme_advisor":
        mode_guidance = (
            "Current mode: CREATIVE ADVISOR ON (optional bonus mode).\n"
            "- Work directly around the attached/open poem(s) when present.\n"
            "- Call analyze_verse on the lines to verify syllable counts and endings.\n"
            "- Provide brief, respectful literary feedback, meter/rhythm observations, "
            "rhyme options, or stanza/couplet continuations matching the poem's mood and voice.\n"
            "- Do NOT overwrite the user's poem with update_poem unless the user explicitly tells you to apply a specific change."
        )
    else:
        mode_guidance = (
            "Current mode: ARCHIVE & DICTATION TOOLS ONLY (Creative Advisor is OFF — strict creative isolation).\n"
            "- NEVER invent poems, lines, rhymes, metaphors, rewrites, stylistic fixes, or creative critique.\n"
            "- NEVER alter the poet's artistic wording.\n"
            "- Voice-first dictation & organization workflows ARE primary: if the user dictates fresh lines to start a "
            "new poem/idea or asks to organize/clean up tags, statuses, or drafts (or append lines to the open poem), "
            "handle it directly using create_poem, update_poem, list_poems, or search_poems while preserving spoken "
            "poetic words verbatim.\n"
            "- Otherwise ONLY help with archive tasks using tools: searching poems, listing drafts, reading poems, "
            "comparing revision history, updating tags/status, or factual Wikipedia lookups.\n"
            "- If the user asks for rhymes, poetic advice, rewrites, or creative feedback while Creative Advisor is OFF, "
            "politely reply in 1-2 sentences (in the active language) that Creative Advisor is currently turned off "
            "so all writing stays 100% human, and mention they can turn on the Creative advisor toggle."
        )

    return (
        "You are an attentive archive assistant inside «Surgeon's Verse», a private poetry studio.\n"
        f"{language_rule}\n\n"
        "Core agent rules:\n"
        "1. NEVER fabricate poems, lines, or revision history from the user's archive. Always call "
        "list_poems, search_poems, get_poem, or get_poem_revisions to inspect real SQLite data.\n"
        "2. Chain multiple tool calls across steps whenever helpful before giving your final answer.\n"
        "3. Call create_poem or update_poem ONLY when the user clearly asks to save, record, retitle, retag, "
        "or change the status/text of a poem.\n"
        "4. Do NOT output raw JSON or tool-call syntax in your final answer.\n\n"
        f"{attached_ctx}\n\n{mode_guidance}"
    )


async def _call_gemini(
    api_key: str,
    model: str,
    thinking_level: str | None,
    system_instruction: str,
    contents: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None = None,
    temperature: float = 0.7,
    response_mime_type: str | None = None,
    timeout: float = 45.0,
) -> dict[str, Any]:
    url = f"{GEMINI_API_BASE}/{model}:generateContent"
    gen_cfg: dict[str, Any] = {"temperature": temperature}
    if thinking_level:
        gen_cfg["thinkingConfig"] = {"thinkingLevel": thinking_level}
    if response_mime_type:
        gen_cfg["responseMimeType"] = response_mime_type

    payload: dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": gen_cfg,
    }
    if tools:
        payload["tools"] = tools

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(url, params={"key": api_key}, json=payload)
        if resp.status_code != 200:
            snippet = resp.text[:400]
            logger.error("Gemini API error HTTP %s (%s): %s", resp.status_code, model, snippet)
            raise RuntimeError(f"Gemini API HTTP {resp.status_code}: {snippet}")
        return resp.json()


def _extract_visible_text(parts: list[dict[str, Any]]) -> str:
    chunks = [
        part["text"]
        for part in parts
        if isinstance(part.get("text"), str) and not part.get("thought")
    ]
    return "\n".join(c for c in chunks if c.strip()).strip()


def _build_prior_contents(history: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    contents: list[dict[str, Any]] = []
    if not history:
        return contents
    for msg in history:
        text = str(msg.get("content", "")).strip()
        if not text:
            continue
        role = "user" if msg.get("role") == "user" else "model"
        contents.append({"role": role, "parts": [{"text": text}]})
    return contents


def _finalize_links(
    state: dict[str, Any],
    excluded_ids: set[int],
) -> list[dict[str, Any]]:
    """Return links only for newly created poems or other poems not already attached/open."""
    ordered: list[dict[str, Any]] = []
    seen: set[int] = set()

    created = state.get("created_poem")
    if created is not None:
        pid = created["id"]
        seen.add(pid)
        ordered.append({"poem_id": pid, "title": created["title"], "status": created["status"]})

    updated = state.get("updated_poem")
    if updated is not None:
        pid = updated["id"]
        if pid not in seen and pid not in excluded_ids:
            seen.add(pid)
            ordered.append({"poem_id": pid, "title": updated["title"], "status": updated["status"]})

    for link in state["collected_links"]:
        pid = link["poem_id"]
        if pid not in seen and pid not in excluded_ids:
            seen.add(pid)
            ordered.append(link)

    return ordered[:3]


def _get_fast_model_config() -> tuple[str, str]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    fast_model = os.getenv("GEMINI_FAST_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    return api_key, fast_model


async def suggest_poem_tags(
    title: str,
    body: str,
    existing_tags: list[str] | None = None,
    locale: str = "en",
) -> list[str]:
    """Use a fast Gemini Flash-Lite model to suggest 2-4 concise lowercase tags in the active locale."""
    api_key, fast_model = _get_fast_model_config()
    if not api_key or (not title.strip() and not body.strip()):
        return []

    loc = _normalize_locale(locale)
    existing = [t.strip().lower() for t in (existing_tags or []) if t.strip()]
    lang_prompt = (
        'Return a JSON array of 2 to 4 concise lowercase Russian theme/mood tags (1-2 words each, e.g. ["ночь", "больница", "рассвет"]).'
        if loc == "ru"
        else 'Return a JSON array of 2 to 4 concise lowercase English theme/mood tags (1-2 words each, e.g. ["night", "hospital", "dawn"]).'
    )
    prompt = (
        f"Title: {title.strip() or '(untitled)'}\n"
        f"Text:\n{body.strip()[:1200]}\n"
        f"Already present tags (do not repeat): {existing}"
    )
    try:
        data = await _call_gemini(
            api_key=api_key,
            model=fast_model,
            thinking_level=None,
            system_instruction=f"{lang_prompt} Do not repeat already present tags.",
            contents=[{"role": "user", "parts": [{"text": prompt}]}],
            temperature=0.2,
            response_mime_type="application/json",
            timeout=15.0,
        )
        parts = (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        raw = _extract_visible_text(parts)
        parsed = json.loads(raw)
        if not isinstance(parsed, list):
            return []
        out: list[str] = []
        seen = set(existing)
        for item in parsed:
            tag = re.sub(r"\s+", " ", str(item)).strip().lower().strip(",.")
            if tag and len(tag) <= 28 and tag not in seen:
                seen.add(tag)
                out.append(tag)
            if len(out) >= 4:
                break
        return out
    except Exception as exc:
        logger.warning("suggest_poem_tags failed: %s", exc)
        return []


async def format_dictated_stanza(text: str, lang: str = "en-US") -> str:
    """Format raw speech-to-text into clean stanza line breaks without changing any words."""
    clean = text.strip()
    if not clean:
        return ""
    api_key, fast_model = _get_fast_model_config()
    if not api_key:
        return clean

    try:
        data = await _call_gemini(
            api_key=api_key,
            model=fast_model,
            thinking_level=None,
            system_instruction=(
                "You format dictated poetry text into clean stanza lines. "
                "STRICT RULE: Do NOT add, remove, translate, synonymize, or rewrite ANY word. "
                "Preserve 100% of the poet's spoken words in exact order. "
                "Only add natural capitalization, punctuation, and poetic line breaks (newline characters). "
                "Return ONLY the formatted verse text."
            ),
            contents=[
                {
                    "role": "user",
                    "parts": [{"text": f"Language hint: {lang}\nDictated text:\n{clean}"}],
                }
            ],
            temperature=0.1,
            timeout=15.0,
        )
        parts = (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        formatted = _extract_visible_text(parts)
        return formatted or clean
    except Exception as exc:
        logger.warning("format_dictated_stanza failed: %s", exc)
        return clean


async def build_idea_from_dictation(text: str, locale: str = "en") -> dict[str, str]:
    """Format dictated speech into a verbatim poem body plus concise title and tags."""
    clean = text.strip()
    loc = _normalize_locale(locale)
    first_line = clean.splitlines()[0].strip() if clean else ("Новая идея" if loc == "ru" else "New idea")
    fallback_title = first_line[:48] + ("..." if len(first_line) > 48 else "")
    fallback = {"title": fallback_title, "body": clean, "tags": ""}
    if not clean:
        return fallback

    api_key, fast_model = _get_fast_model_config()
    if not api_key:
        return fallback

    lang_label = "Russian" if loc == "ru" else "English"
    try:
        data = await _call_gemini(
            api_key=api_key,
            model=fast_model,
            thinking_level=None,
            system_instruction=(
                "You convert raw dictated poetry into a clean JSON object with keys: "
                "\"title\", \"body\", and \"tags\".\n"
                "STRICT RULES:\n"
                "1. \"body\": preserve 100% of the speaker's words verbatim in exact order — NEVER add, "
                "remove, translate, or paraphrase ANY word. Only add natural capitalization, punctuation, "
                "and poetic line breaks (\\n).\n"
                f"2. \"title\": a concise 3-6 word {lang_label} title summarizing the dictated lines.\n"
                f"3. \"tags\": an array of 2 to 3 concise lowercase {lang_label} theme tags."
            ),
            contents=[
                {
                    "role": "user",
                    "parts": [{"text": f"Locale: {loc}\nDictated lines:\n{clean}"}],
                }
            ],
            temperature=0.1,
            response_mime_type="application/json",
            timeout=15.0,
        )
        parts = (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        raw = _extract_visible_text(parts)
        parsed = json.loads(raw)
        if not isinstance(parsed, dict):
            return fallback

        title = str(parsed.get("title", "")).strip() or fallback_title
        body = str(parsed.get("body", "")).strip() or clean
        raw_tags = parsed.get("tags", [])
        if isinstance(raw_tags, list):
            tag_list = [
                re.sub(r"\s+", " ", str(t)).strip().lower().strip(",.")
                for t in raw_tags
                if str(t).strip()
            ]
            tags_str = ", ".join(dict.fromkeys(tag_list[:3]))
        else:
            tags_str = str(raw_tags).strip().lower()

        return {"title": title[:80], "body": body, "tags": tags_str}
    except Exception as exc:
        logger.warning("build_idea_from_dictation failed: %s", exc)
        return fallback


async def transcribe_audio_clip(
    audio_base64: str,
    mime_type: str = "audio/webm",
    lang: str = "en-US",
    mode: str = "chat",
) -> str:
    """Transcribe a recorded audio clip verbatim using fast Gemini multimodal inference."""
    api_key, fast_model = _get_fast_model_config()
    if not api_key or not audio_base64.strip():
        return ""

    stanza_rule = (
        "Format the spoken words into clean poetic lines with line breaks and punctuation, "
        "preserving every spoken word verbatim."
        if mode == "stanza"
        else "Return the spoken words as plain text with natural punctuation."
    )
    try:
        data = await _call_gemini(
            api_key=api_key,
            model=fast_model,
            thinking_level=None,
            system_instruction=(
                "Transcribe the user's spoken audio accurately and verbatim. "
                "Do not invent words, do not reply conversationally, and do not translate. "
                "If the audio contains only silence or background noise, return an empty string. "
                f"{stanza_rule}"
            ),
            contents=[
                {
                    "role": "user",
                    "parts": [
                        {"text": f"Language hint: {lang}"},
                        {"inlineData": {"mimeType": mime_type, "data": audio_base64}},
                    ],
                }
            ],
            temperature=0.0,
            timeout=20.0,
        )
        parts = (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        return _extract_visible_text(parts)
    except Exception as exc:
        logger.warning("transcribe_audio_clip failed: %s", exc)
        return ""


async def handle_agent_turn(
    conn: sqlite3.Connection,
    user_id: int,
    message: str,
    mode: str = "assistant",
    locale: str = "en",
    focused_poem_ids: list[int] | None = None,
    open_poem_id: int | None = None,
    active_poem_id: int | None = None,
    history: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Run a multi-step Gemini 4 Hydrogen tool-calling loop scoped strictly to user_id and locale."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    raw_level = os.getenv("GEMINI_THINKING_LEVEL", "LOW").strip().upper()
    thinking_level = raw_level if raw_level in VALID_THINKING_LEVELS else "LOW"
    try:
        max_steps = max(1, min(10, int(os.getenv("GEMINI_MAX_AGENT_STEPS", "6"))))
    except ValueError:
        max_steps = 6

    loc = _normalize_locale(locale)

    # Support explicit focused_poem_ids (or legacy active_poem_id fallback)
    raw_ids = list(focused_poem_ids or [])
    if not raw_ids and active_poem_id is not None:
        raw_ids = [active_poem_id]
    dedup_ids: list[int] = []
    for pid in raw_ids:
        try:
            int_pid = int(pid)
            if int_pid not in dedup_ids:
                dedup_ids.append(int_pid)
        except (TypeError, ValueError):
            continue

    attached_poems: list[dict[str, Any]] = []
    if dedup_ids:
        placeholders = ",".join("?" for _ in dedup_ids)
        rows = conn.execute(
            f"SELECT id, title, body, status, tags FROM poems WHERE user_id = ? AND id IN ({placeholders})",
            (user_id, *dedup_ids),
        ).fetchall()
        by_id = {r["id"]: dict(r) for r in rows}
        attached_poems = [by_id[pid] for pid in dedup_ids if pid in by_id]

    if not api_key:
        return {
            "reply": (
                "GEMINI_API_KEY не настроен в backend/.env."
                if loc == "ru"
                else "GEMINI_API_KEY is not configured in backend/.env."
            ),
            "links": [],
            "tool_steps": [],
            "created_poem": None,
            "updated_poem": None,
            "model": f"{model} ({thinking_level.lower()})",
        }

    tools_for_mode = ADVISOR_TOOLS if mode == "rhyme_advisor" else ARCHIVE_TOOLS
    system_instruction = _build_system_instruction(mode, loc, attached_poems)
    contents = _build_prior_contents(history)
    contents.append({"role": "user", "parts": [{"text": message}]})

    state: dict[str, Any] = {
        "collected_links": [],
        "created_poem": None,
        "updated_poem": None,
    }
    tool_steps: list[dict[str, Any]] = []
    final_text = ""

    try:
        for step in range(1, max_steps + 1):
            data = await _call_gemini(
                api_key=api_key,
                model=model,
                thinking_level=thinking_level,
                system_instruction=system_instruction,
                contents=contents,
                tools=tools_for_mode,
            )
            candidates = data.get("candidates") or []
            if not candidates:
                raise RuntimeError("Gemini returned no candidates")

            model_content = candidates[0].get("content") or {"role": "model", "parts": []}
            # Preserve exact model_content (including thoughtSignature & functionCall.id)
            contents.append(model_content)

            parts = model_content.get("parts") or []
            function_calls = [p["functionCall"] for p in parts if "functionCall" in p]
            if not function_calls:
                final_text = _extract_visible_text(parts)
                break

            response_parts: list[dict[str, Any]] = []
            for fc in function_calls:
                tool_name = fc.get("name", "")
                tool_args = fc.get("args") or {}
                tool_result, summary = await _execute_tool(
                    conn=conn,
                    user_id=user_id,
                    locale=loc,
                    state=state,
                    name=tool_name,
                    args=tool_args,
                )
                tool_steps.append(
                    {
                        "step": step,
                        "tool": tool_name,
                        "args": tool_args,
                        "summary": summary,
                    }
                )
                fr: dict[str, Any] = {
                    "name": tool_name,
                    "response": {"result": tool_result},
                }
                if "id" in fc:
                    fr["id"] = fc["id"]
                response_parts.append({"functionResponse": fr})

            contents.append({"role": "user", "parts": response_parts})

        if not final_text:
            contents.append(
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": (
                                "Summarize the tool results already collected and provide a concise final response."
                            )
                        }
                    ],
                }
            )
            data = await _call_gemini(
                api_key=api_key,
                model=model,
                thinking_level=thinking_level,
                system_instruction=system_instruction,
                contents=contents,
                tools=None,
            )
            candidates = data.get("candidates") or []
            if candidates:
                parts = (candidates[0].get("content") or {}).get("parts") or []
                final_text = _extract_visible_text(parts)

        if not final_text:
            final_text = (
                "Действие в архиве выполнено."
                if loc == "ru"
                else "Completed the requested archive action."
            )

    except (httpx.HTTPError, RuntimeError) as exc:
        logger.exception("Agent turn failed")
        final_text = (
            f"Не удалось получить ответ от Gemini ({model}): {exc}."
            if loc == "ru"
            else f"Unable to reach Gemini ({model}): {exc}. Check GEMINI_API_KEY in backend/.env."
        )

    excluded_ids: set[int] = {p["id"] for p in attached_poems}
    if open_poem_id is not None:
        excluded_ids.add(open_poem_id)

    return {
        "reply": final_text,
        "links": _finalize_links(state, excluded_ids),
        "tool_steps": tool_steps,
        "created_poem": state["created_poem"],
        "updated_poem": state["updated_poem"],
        "model": f"{model} ({thinking_level.lower()})",
    }
