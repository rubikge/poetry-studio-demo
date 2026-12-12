# Agent Guidelines & Engineering Rules (`agent.md`)

This file defines the mandatory architectural rules, component reuse standards, and styling conventions for any AI agent (Antigravity, Cursor, Devin, Claude Code, GitHub Copilot, etc.) operating in this repository.

---

## 1. Tech Stack & Architectural Structure

The project is built on **React 19**, **Vite**, **Tailwind CSS v4**, **shadcn/ui**, **React Router v7**, and **assistant-ui**.

### Project File Organization
```
├── public/                 # Static public assets (unbundled, served directly)
│   ├── favicon.svg         # Browser tab favicon
│   ├── icons.svg           # Global SVG sprite
│   └── images/             # Unprocessed images & banners (e.g. /images/workspace-banner.svg)
├── src/
│   ├── assets/             # Bundled assets (imported in JSX, hashed on build)
│   │   ├── hero-illustration.svg
│   │   ├── logo.svg        # Brand vector logo
│   │   ├── react.svg
│   │   └── vite.svg
│   ├── components/
│   │   ├── assistant-ui/   # Conversational AI primitives (AssistantChat.jsx)
│   │   └── ui/             # Pre-installed shadcn/ui components (Button, Badge, Card, Dialog, Input)
│   ├── layouts/
│   │   ├── PublicLayout.jsx# Marketing/Landing layout with brand logo & "Open App" button
│   │   └── AppLayout.jsx   # SaaS/Workspace layout with brand logo & active navigation links
│   ├── pages/
│   │   ├── LandingPage.jsx   # Public landing page with hero graphic & Open App CTA
│   │   ├── DashboardPage.jsx # App overview with workspace banner & metric cards
│   │   └── ComponentsPage.jsx# Interactive UI kit showcase (educational reference bench)
│   ├── lib/
│   │   └── utils.js        # `cn` utility re-exported for shadcn class merging
│   ├── App.jsx             # React Router routing configuration
│   ├── index.css           # Tailwind v4 @import, design tokens & OKLCH color variables
│   └── main.jsx            # Application entry point
├── components.json         # shadcn/ui CLI configuration
├── jsconfig.json           # Path alias (@/* -> src/*)
├── package.json            # Scripts and dependencies
└── vite.config.js          # Vite configuration with React and Tailwind plugins
```

### Decoupled Two-Tier Layout Architecture
- **Public Layout (`/`) — `src/layouts/PublicLayout.jsx`:**
  - Used for public landing pages, pitch decks, feature showcases, and marketing waitlists.
  - Hosts `src/pages/LandingPage.jsx`.
- **App Layout (`/app/*`) — `src/layouts/AppLayout.jsx`:**
  - Used for authenticated workspace, internal SaaS views, and core user workflows.
  - Houses the top navigation bar (or future sidebar), active route highlighting via `NavLink`, and routes to `src/pages/DashboardPage.jsx` and `src/pages/ComponentsPage.jsx`.
- **Routing (`src/App.jsx`):**
  - All routes must be registered declaratively inside `src/App.jsx`. Use nested routes with `<Outlet />`.

### Asset Conventions: Bundled vs. Public
- **Use `src/assets/`** for brand logos, UI icons, and illustrations imported directly into JSX (`import logo from "@/assets/logo.svg"`). Vite optimizes, hashes, and type-checks these assets during build.
- **Use `public/` (e.g., `public/images/`)** for static files referenced via absolute URLs (`<img src="/images/workspace-banner.svg" />`).
- **Data references:** In mock databases, states, or API schemas, always store image references as standard string URLs/paths (e.g., `avatar_url: "/images/avatar.png"` or `cover_url: "@/assets/cover.svg"`).

---

## 2. Component Reuse Standards (Zero Reinvention)

> [!IMPORTANT]
> **Strict Rule:** Never invent raw, unstyled HTML elements (`<button className="...">`, `<input className="...">`, custom modal divs, custom badge pills, or custom card containers) directly inside pages when a corresponding component already exists in `src/components/ui/`.
> 
> Creating raw elements duplicates styles, fragments the design language, and prevents global visual updates. Always import from `@/components/ui/*`.

### Pre-Installed Components & Usage:

1. **Button (`@/components/ui/button`)**
   ```jsx
   import { Button } from "@/components/ui/button"

   // Variants: "default" | "secondary" | "outline" | "ghost" | "destructive" | "link"
   // Sizes: "xs" | "sm" | "default" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg"
   // Router integration via asChild:
   <Button asChild size="sm">
     <Link to="/app/dashboard">Open App</Link>
   </Button>
   ```

2. **Badge (`@/components/ui/badge`)**
   ```jsx
   import { Badge } from "@/components/ui/badge"

   // Variants: "default" | "secondary" | "outline" | "destructive" | "ghost" | "link"
   <Badge variant="secondary">v0.1.0 Ready</Badge>
   ```

3. **Card (`@/components/ui/card`)**
   ```jsx
   import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"

   <Card>
     <CardHeader>
       <CardTitle>Metric Overview</CardTitle>
       <CardDescription>Real-time analytics</CardDescription>
     </CardHeader>
     <CardContent>...</CardContent>
     <CardFooter>...</CardFooter>
   </Card>
   ```

4. **Input (`@/components/ui/input`)**
   ```jsx
   import { Input } from "@/components/ui/input"

   <Input type="text" placeholder="Enter task name..." value={text} onChange={...} />
   ```

5. **Dialog (`@/components/ui/dialog`)**
   ```jsx
   import {
     Dialog,
     DialogTrigger,
     DialogContent,
     DialogHeader,
     DialogTitle,
     DialogDescription,
     DialogFooter,
     DialogClose,
   } from "@/components/ui/dialog"

   <Dialog open={isOpen} onOpenChange={setIsOpen}>
     <DialogTrigger asChild>
       <Button variant="outline">Open Settings</Button>
     </DialogTrigger>
     <DialogContent>
       <DialogHeader>
         <DialogTitle>Project Settings</DialogTitle>
         <DialogDescription>Configure workspace preferences.</DialogDescription>
       </DialogHeader>
       {/* Modal content */}
       <DialogFooter>
         <DialogClose asChild>
           <Button variant="outline">Cancel</Button>
         </DialogClose>
         <Button onClick={handleSave}>Save</Button>
       </DialogFooter>
     </DialogContent>
   </Dialog>
   ```

6. **AI Assistant Chat (`@/components/assistant-ui/AssistantChat`)**
   ```jsx
   import AssistantChat from "@/components/assistant-ui/AssistantChat"

   // Production-grade conversational AI interface with multimodal attachments & streaming
   <AssistantChat />
   ```

### Adding New UI Primitives
If a feature requires a component not yet present in `src/components/ui/`:
- Add it using the official shadcn CLI:
  ```bash
  npx shadcn add dropdown-menu
  npx shadcn add tabs
  npx shadcn add sheet
  npx shadcn add avatar
  npx shadcn add select
  npx shadcn add table
  npx shadcn add tooltip
  ```
- Or create a single reusable primitive inside `src/components/ui/` using `class-variance-authority` (cva) and `cn` from `@/lib/utils`.
- Never copy-paste raw UI blocks across different pages.

---

## 3. Color Theme & Styling System

The application uses **Tailwind CSS v4** with CSS-first configuration and OKLCH color variables defined in `src/index.css`.

### The Single Point of Truth Principle
- **Global Theme & Colors:** Defined strictly in `src/index.css` under `:root` and `.dark`.
- **Component Styling & Variants:** Defined strictly in `src/components/ui/*.jsx` via `cva`.
- **Never use hardcoded arbitrary colors** (e.g. `bg-[#2563eb]`, `text-[#0f172a]`, `style={{ color: '...' }}`) inside pages or layouts.
- Always use semantic Tailwind utility classes:
  - `bg-background`, `text-foreground`
  - `bg-card`, `text-card-foreground`
  - `bg-popover`, `text-popover-foreground`
  - `bg-primary`, `text-primary-foreground`
  - `bg-secondary`, `text-secondary-foreground`
  - `bg-muted`, `text-muted-foreground`
  - `bg-accent`, `text-accent-foreground`
  - `bg-destructive`, `text-destructive`
  - `border-border`, `border-input`, `ring-ring`

### Updating the Color Theme Consistently
When modifying the brand palette or theme colors:
1. **Always update BOTH `:root` (light mode) AND `.dark` (dark mode)** in `src/index.css`.
2. Keep color variables balanced and accessible:
   - In `:root`: `--primary` is typically a rich, readable hue (`oklch(50.68% 0.13506 259.37)`) with light foreground (`oklch(0.985 0 0)`).
   - In `.dark`: `--primary` should be a luminous, vibrant counterpart (`oklch(62% 0.16 259.37)`) ensuring high contrast against dark backgrounds (`oklch(0.145 0 0)` and `oklch(0.205 0 0)`).
   - Ensure `--ring`, `--sidebar-primary`, and `--sidebar-ring` match or complement `--primary`.
3. To alter global border roundness, update `--radius` in `src/index.css` (e.g., `0.5rem`, `0.75rem`, `1rem`). All `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl` values scale automatically.
4. To modify component-level visual treatment (e.g., button hover effects, borders, active states), update the `cva` definitions inside `src/components/ui/*.jsx`. Changing it there updates every page across the entire application instantly.

---

## 4. Operational AI Workflow & Guardrails

When fulfilling user requests or extending this application:

1. **Understand Current Context First:**
   - Review `README.md` to understand the student's product vision and current stage.
   - Inspect existing files in `src/` before creating new ones.
2. **Execute in Small, Atomic Stages:**
   - Do not perform massive multi-file rewrites in a single turn.
   - Make focused, scoped changes (1–2 files at a time).
3. **Preserve Human-Centric Architecture:**
   - Write clear, idiomatic JavaScript/JSX with concise comments.
   - Retain existing comments and pedagogical explanations.
4. **Mandatory Verification:**
   - After code modifications, always verify compilation and linting:
     ```bash
     npm run build
     npm run lint
     ```
   - Ensure 0 build errors and 0 lint warnings before completing the turn.

---

## 5. Strict Guardrail: Zero Development Leakage in User-Facing Interfaces

> [!CAUTION]
> **Strict Rule:** Never render internal scaffolding, developer notes, repository file paths, framework tech stacks, or starter CLI commands into user-facing production UI or public views.

### Prohibited in User-Facing Views (Landing Page, App Dashboard, Modals, Footers):
1. **Framework & Scaffolding Boilerplate:**
   - Never write badges, subtitles, or footer captions like:
     - `Built with React 19, Tailwind CSS v4, and shadcn/ui`
     - `Tech Stack: Vite + React 19 / Tailwind CSS v4 engine active`
     - `Powered by assistant-ui with useLocalRuntime`
2. **Internal Repository File Pointers:**
   - Never direct end users to internal markdown files:
     - `Read complete architectural specification in PROJECT_PLAN.md`
     - `Create new views in src/pages and link them in the top navigation`
     - `Feel free to adapt or delete this file (src/pages/ComponentsPage.jsx)`
3. **CLI Commands & Developer Setup Steps:**
   - Never expose terminal commands in user dashboards:
     - `Run npx shadcn add <component> whenever new primitives are needed`
     - `Run npm run build`
4. **Dev Health / Meta Metrics in Production Cards:**
   - Never use stats like `"HMR active, 0 lint warnings"`, `"UI Components: 5 Ready"`.

### Required Practice:
- **Full Domain Immersion:** All titles, copy, stats, footers, sample cards, and AI chat suggestions must reflect the actual product domain (e.g. DormVibe evening activities, quorum tracking, dormitory curfew policies, common room sign-outs).
- **Separation of Concerns:** Technical specifications and architecture notes belong strictly in internal documentation files (`PROJECT_PLAN.md`, `README.md`, `agent.md`) or code comments—never in visual JSX elements.
