# 🌙 DormVibe: Boarding School Evening Activity Coordinator
## Comprehensive Project Roadmap & Architecture Specification

> **Mission:** Transform downtime into memorable evenings. A student-first platform where boarding school mates propose evening ideas, set quorum thresholds, vote on preferred start times, and automatically launch activities once enough students commit.

---

## 📌 Table of Contents
1. [Phase 1: Idea Expression & Landing Page Experience](#phase-1-idea-expression--landing-page-experience)
2. [Phase 2: Functional Scope & User Journey](#phase-2-functional-scope--user-journey)
3. [Phase 3: Database & Data Structure Architecture](#phase-3-database--data-structure-architecture)
4. [Phase 4: LLM & AI Feature Integration](#phase-4-llm--ai-feature-integration)
5. [Implementation Roadmap](#implementation-roadmap)

---

## Phase 1: Idea Expression & Landing Page Experience

### The Core Problem in Boarding Schools
In boarding school environments, evenings after classes are often fragmented:
- **Dilemma 1:** *"I want to play Catan or jam on guitar, but I don't know who is free without knocking on 20 dormitory doors."*
- **Dilemma 2:** *"Someone proposes a movie night, but nobody commits until they know if others are coming (chicken-and-egg problem)."*
- **Dilemma 3:** *"Curfew and quiet hours are strict (e.g. 22:30), so coordination delays ruin the chance to organize."*

### Landing Page Value Proposition
The landing page directly communicates the solution:
- **"Propose Anything":** Board games, music jam, blitz chess, movie stream, exam study group, night workout, or pizza run.
- **"Set Minimum Quorum":** Say *"We need at least 4 people for this game"* — no one is pressured to start until the threshold is met.
- **"Flexible Time Polling":** Propose 20:00 vs 20:45 before curfew, letting the group converge on the best slot.
- **"Auto-Launch & Room Allocation":** When quorum is reached, the activity is locked in, participants get notified, and the dorm common room or lounge is reserved.
- **"Neo-Brutalist / Pixel Aesthetic":** Evoking warm, nostalgic retro dormitory terminal vibes with sharp borders, pixel fonts (`Press Start 2P`, `VT323`, `Pixelify Sans`), and earthy boarding school tones.

---

## Phase 2: Functional Scope & User Journey

### 1. User Roles
- **Mate / Student:** Proposes activities, votes on time slots, RSVPs (join/leave), chats in activity threads.
- **Activity Host (Proposer):** Can edit activity details, cancel proposal, pick final venue/time if quorum reached.
- **Dorm Prefect / House Tutor:** Oversees safety, curfew adherence, approves restricted spaces (e.g. chemistry lab, roof terrace, gym after hours).

### 2. Activity Lifecycle State Machine
```
[DRAFT / PROPOSAL]
       │
       ▼
[GATHERING_QUORUM]  ◄─── Students RSVP & Vote on Time Slots
       │
       ├─ If threshold met (e.g. 4/4) ───► [QUORUM_REACHED]
       │                                         │
       │                                         ▼
       │                                   [APPROVED / SCHEDULED]
       │                                         │
       │                                         ▼
       │                                   [IN_PROGRESS] (e.g. 20:30)
       │                                         │
       │                                         ▼
       │                                   [COMPLETED]
       │
       └─ If curfew arrives or expired ──► [EXPIRED / CANCELLED]
```

### 3. Core Functional Modules
1. **Activity Creation Modal:**
   - Title & Category (`Board Games`, `Music & Jam`, `Sports & Fitness`, `Study & Code`, `Chill & Snacks`, `Movie`).
   - Quorum Settings: `Min Participants` (required to start) and `Max Capacity` (optional ceiling).
   - Time Proposals: Multiple time choices (e.g. `19:30`, `20:15`, `21:00`).
   - Suggested Location (e.g., `West Wing Common Room`, `Library Study Pod B`, `Music Room 1`).
   - Equipment Needed (`"Bring your acoustic guitar"`, `"Need 2 more PS5 controllers"`).
2. **Interactive Quorum & RSVP Mechanism:**
   - Real-time progress bar (e.g., `3/4 Joined - 1 More Needed!`).
   - One-click `Join / Leave`.
   - Notification toast when quorum triggers automatically.
3. **Time Polling Matrix:**
   - Attendees select which time slots work for them; the system displays the winning slot with the most overlapping participants.
4. **House Curfew Guardrail:**
   - Strict time limits: activities cannot start after 22:00 or run past 22:30 unless tagged as quiet in-room study.

---

## Phase 3: Database & Data Structure Architecture

Below is the production-ready PostgreSQL / Supabase relational schema designed for this platform:

```sql
-- 1. Dormitory Houses / Wings
CREATE TABLE houses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL, -- e.g. "West Wing Dormitory"
    curfew_time TIME NOT NULL DEFAULT '22:30:00',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Locations / Common Rooms
CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    house_id UUID REFERENCES houses(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL, -- e.g. "Common Room 2B", "Music Lounge"
    capacity INT DEFAULT 12,
    has_projector BOOLEAN DEFAULT FALSE,
    has_sound_system BOOLEAN DEFAULT FALSE,
    requires_prefect_approval BOOLEAN DEFAULT FALSE
);

-- 3. Users / Students
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    house_id UUID REFERENCES houses(id),
    room_number VARCHAR(20) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    nickname VARCHAR(60),
    avatar_url TEXT,
    role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'prefect', 'housemaster')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Activity Proposals
CREATE TABLE activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id UUID REFERENCES users(id) ON DELETE CASCADE,
    house_id UUID REFERENCES houses(id) ON DELETE CASCADE,
    location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- 'board_games', 'music', 'gaming', 'study', 'sports', 'movie'
    min_participants INT NOT NULL DEFAULT 2,
    max_participants INT,
    status VARCHAR(30) DEFAULT 'gathering_quorum' CHECK (
        status IN ('gathering_quorum', 'quorum_reached', 'approved', 'in_progress', 'completed', 'cancelled')
    ),
    scheduled_start TIMESTAMPTZ,
    scheduled_end TIMESTAMPTZ,
    equipment_needed TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Proposed Time Slots (for polling)
CREATE TABLE activity_time_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id UUID REFERENCES activities(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    votes_count INT DEFAULT 0
);

-- 6. Participant RSVPs & Time Votes
CREATE TABLE activity_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id UUID REFERENCES activities(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    preferred_slot_id UUID REFERENCES activity_time_slots(id) ON DELETE SET NULL,
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    is_confirmed BOOLEAN DEFAULT TRUE,
    UNIQUE(activity_id, user_id)
);

-- 7. Activity Discussion / Comments
CREATE TABLE activity_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id UUID REFERENCES activities(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### JSON Document Representation (Frontend / REST API)
```json
{
  "id": "act_8f7b2c",
  "title": "Settlers of Catan & Hot Cocoa",
  "category": "board_games",
  "creator": {
    "name": "Alex Vance",
    "room": "Room 304",
    "avatar": "/images/avatars/alex.png"
  },
  "quorum": {
    "min": 4,
    "max": 6,
    "current_count": 4,
    "is_reached": true
  },
  "status": "quorum_reached",
  "proposed_times": [
    { "slot_id": "ts_1", "time": "20:30", "votes": 4 },
    { "slot_id": "ts_2", "time": "21:00", "votes": 2 }
  ],
  "location": {
    "name": "Common Room 2B",
    "prefect_approved": true
  },
  "equipment_needed": ["Catan 5-6 Player Extension", "Electric Kettle"]
}
```

---

## Phase 4: LLM & AI Feature Integration

Integrating conversational and autonomous AI capabilities via the pre-installed **assistant-ui** engine and LLM APIs transforms the app into an intelligent evening coordinator:

### 1. 🤖 "AI Dorm Concierge / Evening Spark"
- **Problem:** Students are tired after evening prep/study and don't know what to propose.
- **LLM Capability:** Students can prompt: *"There are 5 of us in Floor 2, we have 45 minutes before quiet hours, and we like fast card games or team trivia. What should we play?"*
- **Action:** The LLM generates tailored activity suggestions with rules synopsis, estimated duration, and auto-populates the proposal form with one click.

### 2. ⚖️ "Smart Quorum & Schedule Conflict Resolver"
- **Problem:** Overlapping activities split the dorm mates (e.g. Chess tournament vs. Smash Bros at the same time).
- **LLM Capability:** Detects attendee overlaps and recommends merged events or optimized start times:
  > *"Hey! 3 people who signed up for Catan also want to join the Blitz Chess round. If we move Chess to 19:45 and Catan to 20:45, everyone can attend both before the 22:30 curfew."*

### 3. 📜 "Interactive Board Game Rulebook Arbitrator"
- **Problem:** Halfway through an evening game, arguments break out over complex rules.
- **LLM Capability:** Integrated in-room AI referee that answers instant rule disputes (e.g. *"Can the Robber steal in Catan if the 7 is rolled on a turn where..."*).

### 4. 📢 "Nightly Dorm Vibe Digest & Announcements"
- **Problem:** Dorm prefects or housemasters need to know what's happening to ensure common rooms are opened.
- **LLM Capability:** At 19:00, the AI compiles a brief, lively evening bulletin in student slang or house tradition:
  > *"Tonight in West Wing: 4-player Catan kicks off in Room 2B at 20:30, Acoustic Jam is 1 guitarist short in the Music Lounge, and cocoa study session opens at 21:00."*

---

## Implementation Roadmap

| Stage | Focus Area | Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Stage 1** | **Landing Page** | Neo-brutalist pixel landing page expressing the idea, live card teasers, retro banner, CTA into app | 🚀 **Completed** |
| **Stage 2** | **Project Plan & Docs** | Comprehensive roadmap, functional spec, database design, and LLM features | 🚀 **Completed** |
| **Stage 3** | **Interactive Evening Dashboard** | Live activity board (`/app/dashboard`), quorum tracker, filter by category, time slot voting | 🛠️ Next |
| **Stage 4** | **Create Proposal Flow** | Modal/dialog to propose new evening activities with quorum min/max, room selector, and time choices | 🛠️ Next |
| **Stage 5** | **AI Assistant Integration** | Connect `assistant-ui` on the dashboard for AI Activity Spark and rule arbitration | 🛠️ Next |
