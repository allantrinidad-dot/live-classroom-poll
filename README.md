# Live Classroom Poll and Quiz

A separate classroom polling app built with React, Vite, and Supabase. The Step 1 local preview includes a responsive landing page, an illustrative results chart, saved light and dark themes, and a Supabase session foundation.

## Run locally

Use the Node version declared in `package.json`.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The page runs without any environment file and displays its setup status.

```sh
npm run lint
npm run build
npm run preview
```

The preview command serves the output from `npm run build`.

## Step 1 verification

Dependency installation, lint, and production build passed. Local development and production previews returned HTTP 200 in Chrome. Both were checked at 1440, 768, and 375 pixels, with keyboard skip navigation and theme persistence after refresh. Axe reported zero violations in the tested light and dark views, and the browser console reported zero errors.

## Configure a separate Supabase project

1. Create a dedicated project named `live-classroom-poll` in a Supabase Free organization. Save the database password privately.
2. Run `cp .env.example .env.local` in this repository.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from that project's Connect panel. Restart Vite.
4. In the new project's SQL Editor, run each [migration](supabase/migrations) once in filename order. Copy the full file, including its transaction. The first migration refuses a database with the Kanban schema.
5. In the new project's Auth settings, enable anonymous sign-ins and configure abuse protection before opening student access. Keep host email confirmation enabled. In Realtime Settings, disable **Allow public access** so subscriptions require authorization.
6. Run `npm run check:supabase`. It checks Auth and verifies that unsigned requests cannot read host profiles. It prints status only. Confirm anonymous sign-in is enabled before verifying student joins with a separate browser.

Vite includes all `VITE_` variables in browser code. Enter only the Project 2 URL and publishable key. Keep secret keys, service-role keys, and database credentials outside frontend configuration. Git ignores `.env.local`.

The Supabase PKCE client, session subscription pattern, theme, and loading skeleton are adapted from Project 1. The landing page still uses sample results. Host sign-in forms, quiz and voting screens, Realtime subscribers, and public deployment are later milestones.

## Database verification

`npm run test:db` uses `POLL_TEST_DATABASE_URL` from your shell. Point it at a disposable local PostgreSQL server with an administrator account. The runner creates a new randomly named test database, uses separate client connections, and removes that database on completion. Auth and Realtime interfaces use local SQL test substitutes. Hosted Auth and WebSocket delivery require a separate hosted test.

Local PostgreSQL verification passed for all seven RLS-protected tables, separate host and student identities, duplicate votes from simultaneous connections, a vote that waited for session closure, and a fresh connection reading saved totals. Lint and the production build also passed.

Hosted verification confirmed Auth HTTP 200, email confirmation enabled, and denied unsigned access to all seven tables. A disposable anonymous Auth session was denied host profiles and private results. A rollback-only SQL smoke test exercised owner access, student joins and voting, duplicate rejection, result isolation, and session closure. Realtime rejected a public subscription and an unsigned subscription to a private results topic. Successful event delivery to application subscribers remains part of the live update milestones.

The SQL API covers profile registration, owner-only draft changes, session creation and question transitions, nickname joins, voting, and owner-only aggregate results. Join codes expire after eight hours or when the host closes the session. Successful votes remain in session history when an anonymous Auth identity is removed.

The question topic is `poll:<session-id>:question`. The host-only results topic is `poll:<session-id>:results`. Each event signals a change, and future clients will read their authorized snapshot after joining or reconnecting. The [implementation plan](PLAN.md) describes access checks and reconnection behavior.

[Project requirements and schema](AGENTS.md) · [Implementation plan](PLAN.md) · [Task prompts](PROMPTS.md)
