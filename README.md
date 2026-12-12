# Surgeon's Verse — Dad's Poetry Studio (Teacher Demo MVP)

A full-stack poetry archive and creative workspace built strictly by TLF-11 Specialism rules:
- **`frontend/`**: React + Vite + Tailwind CSS + reusable `@/components/ui/*` kit (radically redesigned into a warm editorial literary aesthetic).
- **`backend/`**: Hand-crafted Python FastAPI + raw `sqlite3` (`data/app.db`, auto-initialized on startup and gitignored).

## Quick Start

### 1. Backend (`:8000`)
```zsh
cd backend
.venv/bin/uvicorn main:app --reload --port 8000
```
Swagger UI: `http://localhost:8000/docs`

### 2. Frontend (`:5173`)
```zsh
cd frontend
npm run dev -- --port 5173
```
Web App: `http://localhost:5173`

## Customizing Real Dad Assets Later
1. Replace `frontend/public/images/father-portrait.jpg` with your father's photo (and optionally `notebook-desk.jpg`).
2. Replace poems in `backend/seed_poems.json`, delete `backend/data/app.db`, and restart `uvicorn` to re-seed with real poems.
3. AI Agent mode: copy `backend/.env.example` to `backend/.env` and set `GEMINI_API_KEY` (configured for `GEMINI_MODEL=gemini-4-hydrogen` with `GEMINI_THINKING_LEVEL=LOW`).
