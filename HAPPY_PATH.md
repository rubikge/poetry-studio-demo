# Happy Path & API Contract — Surgeon's Verse

## Demo Scenario (6 Steps)
1. **Pitch from `LandingPage.jsx` (`/`):** Switch between `EN` and `RU` in the top bar — the entire story, UI, portrait, voice dictation language, and sample poet archive switch seamlessly (**Lewis Carroll** in `EN`, **Alexander Pushkin** in `RU`, paired with Dr. Yuri's story).
2. **Enter the Studio (`/app/dashboard`):** Click **Open Studio** (**Открыть кабинет**) to enter the locked 3-panel fullscreen workspace: **Archive (left)** | **Poem Editor (center)** | **Collapsible Voice-First Assistant (right)** — each scrolling independently inside its own frame.
3. **Unified Voice-First Assistant (Hero Speak Button + Live Confirmation):**
   - Below the text input sits the prominent **Speak** (**Говорить**) button with hint *"Just press to dictate a new poem or ask me to organize your archive"*.
   - Press **Speak** and dictate aloud: words stream live into a chat bubble and auto-stop after a brief pause (or on **Stop**), presenting an editable **Confirm & Send** card right inside the chat. Confirming lets the assistant save a new poem (`create_poem`), update the open draft, or organize tags/statuses.
4. **Default Open-Poem Context, Multi-Select & Inline Chat History:**
   - By default, the right Assistant sees whichever poem is currently open in the center Editor (`Open: «Title» ×` chip). Click `×` to mute it or tick multiple poems in the left Archive and click **Ask assistant** to attach several poems at once.
   - Use the **Chats** dropdown in the right Assistant header to switch between persistent cross-archive chat sessions (`+` for a new chat), and use the collapse button to fold the right panel into a slim rail whenever you want maximum editor space.
   - Keep **Creative advisor** **OFF** by default (100% human authorship), or flip the right-aligned toggle **ON** to get brief meter/rhyme/couplet ideas for the open poem.
5. **Auto-Tags, Autosave & Visual Diff History:**
   - Tags appear as removable pills with automatic theme suggestions in the active system language (`EN` or `RU`).
   - Edits autosave after 1.2s and create idle checkpoints every 15s. Open **History** for green/red line-by-line diffs and 1-click **Restore** + **Undo rollback**.
6. **`F5` Reload Persistence:** Refresh the browser (`F5`) and verify poems, tags, revisions, and chat sessions persist in `backend/data/app.db`.

## SQLite Tables (`backend/data/app.db`)
- `users(id, username, display_name, role_bio, password_hash, created_at)`
- `poems(id, user_id, locale, title, body, status, tags, created_at, updated_at)`
- `poem_revisions(id, poem_id, version_num, title, body, status, change_note, created_at)`
- `chat_sessions(id, user_id, locale, title, created_at, updated_at)`
- `chat_messages(id, user_id, session_id, role, mode, content, links_json, tool_steps_json, created_at)`
- `waitlist(id, name, email, note, created_at)`
