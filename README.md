# Clause — The Future of Web Creation

Clause turns a messy client message into a clear, editable project brief.

Paste an email or chat message. Clause shows what is **confirmed**, **unclear**, **missing** or **conflicting**, and writes the questions to ask the client.

## The problem

Clients often send messages like *"I need a modern website, quickly, budget is flexible."*
If work starts from this, it leads to wrong quotes, extra changes and missed deadlines. Clause finds these gaps before the work starts.

## Features

### Analysis
- Paste a message, or import a `.txt`, `.md` or `.eml` file. Press `Ctrl/Cmd + Enter` to analyze.
- Every point found is marked **Confirmed**, **Unclear**, **Missing** or **Conflict**.
- Found details are highlighted in the original message. Click a highlight to jump to its review card.
- Flags vague words such as "modern", "simple" or "premium".
- Catches contradictions:
  - Page count does not match the listed pages
  - One-page site with too many heavy features
  - "No rush" together with a firm date
  - Flexible and fixed budget, or two different budgets
  - A feature that is both requested and excluded

### Readiness score
Six key decisions are checked: pages, features, deadline, budget, content and decision maker.

| Confirmed | Result |
|---|---|
| 5 or 6 | Quote-ready |
| 3 or 4 | Nearly there |
| 0 to 2 | Not quote-ready yet |

### Editing
- **Review cards:** rename, change status, dismiss, filter, or add your own.
- **Brief:** edit the project name, summary and fields.
- **Deliverables:** add, edit, tick or remove.
- **Client questions:** add, edit, reorder, remove, copy, or filter by priority.

### Client reply
Paste the client's answer. Clause updates the brief, lists what changed, shows what is still open and reports new conflicts.

### Export and share
- Copy as Markdown, WhatsApp message or email
- Download a `.md` file
- Print or save as PDF
- Share a link. The brief is compressed inside the link itself.

### Saved briefs
- Every analysis and edit is saved automatically.
- Search, sort (recent or readiness), open, duplicate or delete.
- Export all briefs to JSON and import them again.
- If the database cannot be reached, briefs are still kept in the browser.

### Templates
Six example client requests with search and filters. Preview, copy or open any of them in the workspace.

### Interface
- Landing page with a live preview
- Resizable three-panel workspace (tabs on mobile)
- Dark and light themes
- Smooth animations

## How it works

1. The built-in **rule-based engine** (`src/lib/engine.ts`) splits the message into sentences.
2. It uses patterns to pick out pages, features, budget, deadline and more, keeping the exact quote.
3. It finds gaps and conflicts, then builds the brief and questions.
4. If a Gemini API key is set, Gemini can add up to 3 extra questions.

The main analysis needs **no AI key**. If the server request fails, the same engine runs in the browser.

## Tech stack

| Part | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Animation and icons | Framer Motion, Lucide |
| Database | PostgreSQL with Drizzle ORM |
| Link sharing | lz-string |
| AI (optional) | Google Gemini API |

## Run locally

You need **Node.js 20.9 or newer** and **PostgreSQL**.

```bash
git clone https://github.com/tanveera-o1/clause_webapp.git
cd clause_webapp
npm install
cp .env.example .env
```

Set these in `.env`:

```env
DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/app_db
GEMINI_API_KEY=your_key_here   # optional
```

Create the table and start the app:

```bash
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url="YOUR_DATABASE_URL"
npm run dev
```

Open `http://localhost:3000`.

## Scripts

| Command | Use |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm start` | Run the production build |
| `npm run lint` | Check code style |
| `npm run typecheck` | Check TypeScript types |

## Deployment

1. Create a hosted PostgreSQL database.
2. Run the `drizzle-kit push` command above with its URL.
3. Add `DATABASE_URL` to your host **before building**. The build fails without it.
4. Add `GEMINI_API_KEY` if you want the AI questions.

## Pages

| Route | Page |
|---|---|
| `/` | Landing |
| `/workspace` | Analyze and edit |
| `/templates` | Example requests |
| `/history` | Saved briefs |

## API

| Method and route | Use |
|---|---|
| `POST /api/analyze` | Analyze a message (max 20,000 characters) |
| `POST /api/reconcile` | Merge a client reply |
| `GET`, `POST /api/briefs` | List or save briefs |
| `GET`, `DELETE /api/briefs/[id]` | Read or delete one brief |
| `GET /api/health` | Check the database connection |

## Project structure

```
src/
├── app/         Routes and API
├── views/       Page screens
├── components/  UI parts
├── lib/         Engine, reply merging, storage, helpers
└── db/          Database connection and schema
```

## Limitations

- **No login.** Everyone using the same deployment can see and delete all saved briefs. Do not enter private client data.
- The engine is mainly built for **English** messages about **website projects**.
- It is rule-based, so unusual wording can be missed. Check the brief before sending a quote.
- A refresh clears the open workspace. Your work stays in Saved briefs.
