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

1. Create a dedicated Project 2 project on Supabase Free when you are ready to connect it.
2. Run `cp .env.example .env.local` in this repository.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from that project's Connect panel. Restart Vite.
4. Confirm that the preview reports the client is configured. Hosted authentication and database checks belong to the later steps.

Vite includes all `VITE_` variables in browser code. Enter only the Project 2 URL and publishable key. Keep secret keys, service-role keys, and database credentials outside frontend configuration. Git ignores `.env.local`.

The Supabase PKCE client, session subscription pattern, theme, and loading skeleton are adapted from Project 1. Authentication forms, schema migrations, Realtime, quiz and voting screens, and deployment are future milestones. The example results are sample content.

[Project requirements and schema](AGENTS.md) · [Implementation plan](PLAN.md) · [Task prompts](PROMPTS.md)
