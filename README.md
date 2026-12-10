# Live Classroom Poll and Quiz

A classroom polling app built with React, Vite, and Supabase. Hosts create quizzes, share a six-character join code, advance questions live, project results, and reopen completed sessions. Students join with a nickname and vote from their own browser.

[Live website](https://allantrinidad-dot.github.io/live-classroom-poll/) · [GitHub repository](https://github.com/allantrinidad-dot/live-classroom-poll) · [Project 2 Kanban board](https://allantrinidad-dot.github.io/kanban-board/boards/?id=ef9920fc-a57e-436e-b5fb-9bc8b368187a)

[Three-minute demo](docs/DEMO.md) · [Physical two-laptop checklist](docs/TWO-LAPTOP-TEST.md) · [Final production quality audit](docs/final-audit.md)

## Run locally

Use the Node version declared in `package.json`.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The landing page runs without an environment file. Host authentication needs the Classroom Poll Supabase configuration.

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

## Database schema

| Table | Purpose |
| --- | --- |
| `host_profiles` | Display name linked to a verified Supabase Auth identity |
| `quizzes` | Host-owned quiz title, description, and edit lock |
| `questions` | Quiz prompt and position |
| `answer_choices` | Choice label, position, and private correctness flag |
| `sessions` | Quiz, join code, active question, state version, and opening, expiry, and closing timestamps |
| `participants` | Session membership, nickname, and anonymous Auth identity |
| `votes` | Saved choice per participant and question, enforced by a unique constraint |

All seven tables use Row Level Security. Private Realtime topics send committed change notifications. Clients read the data their current identity is authorized to access. See the [full schema and requirements](AGENTS.md).

## GitHub Pages and production email

Push to `main` to run lint, the PostgreSQL regressions, and the Pages build, then deploy with GitHub Actions. Configure the Pages publishing source as **GitHub Actions**. Set repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using the Classroom Poll project's public connection settings. `npm run build:pages` builds the project-site base path and emits static entry points for direct links and refreshes. Quiz, lobby, and results links use an ID in the query string.

In the Classroom Poll project's **Authentication → URL Configuration**, use `https://allantrinidad-dot.github.io/live-classroom-poll/` as the **Site URL** and allow these exact redirects alongside the local URLs below.

- `https://allantrinidad-dot.github.io/live-classroom-poll/auth/confirm/`
- `https://allantrinidad-dot.github.io/live-classroom-poll/auth/recover/`

Supabase's built-in mailer is limited to eligible project-team addresses. For wider delivery, an authorized domain owner can connect a free transactional sender such as [Brevo with custom SMTP](https://developers.brevo.com/docs/supabase-smtp-integration). Verify the sender domain, disable link tracking for Auth messages, and enter SMTP credentials directly in Supabase's dashboard. Keep email confirmation enabled. [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp)

## Host authentication

The host routes are `/host/sign-up`, `/host/sign-in`, `/host/forgot-password`, `/host/dashboard`, and `/host/sign-out`. The first verified visit to the dashboard saves the host profile through the owner-checked database function. The app checks the Supabase user before rendering the dashboard. Anonymous identities cannot use host routes or write host profiles.

For the local account email test, run Vite with the same origin used by the Supabase redirect allowlist.

```sh
npm run dev -- --host localhost --port 5191 --strictPort
```

In the Classroom Poll project's **Authentication → URL Configuration**, add these exact **Redirect URLs** and keep email confirmation enabled.

- `http://localhost:5191/auth/confirm`
- `http://localhost:5191/auth/recover`

Open [host sign-up](http://localhost:5191/host/sign-up) with a new address that belongs to the Supabase project team. Open the confirmation link in the same browser and visit the host dashboard. To test recovery, sign out, request a reset link from host sign-in, and use the same browser to set a new password. Sign in with the new password. Supabase’s built-in sender only delivers to eligible team addresses and allows two emails per hour for the project. [Supabase email testing](https://supabase.com/docs/guides/auth/testing-auth-flows)

The Supabase PKCE client, auth forms, session handling, theme, and loading skeleton are adapted from Project 1. Host sessions have their own storage key. Student sign-in uses separate storage. Recovery exchanges clear callback codes from the address bar and keep the dashboard locked until recovery ends. The landing chart uses sample results. The host results dashboard uses saved session data.

### Step 3 verification

The project owner confirmed receipt of the real confirmation and recovery emails and completed both links in the local app. Browser regressions used simulated host Auth responses to verify password validation, sign-in, session refresh, logout, callback errors, and recovery across tabs. A real anonymous identity was denied protected host routes and host profile creation. Hosted checks confirmed that anonymous sign-in and email confirmation are enabled and public Realtime channels are disabled. Chrome layouts passed at 1440, 768, and 375 pixels. Axe found zero violations across nine sampled views.

## Create and manage quizzes

Apply the [quiz authoring migration](supabase/migrations/20261210000400_quiz_authoring.sql) after the Step 2 migrations. A verified host can create a quiz from **Your quizzes**, then open it to change its title and description or edit its questions. A complete question has two to six distinct nonempty choices and one correct answer. The preview shows the question and choices as students will see them. The arrow buttons move a question up or down and save its position in Supabase.

Duplicating a quiz creates a separate editable draft with its questions, correct answers, and order. Quiz and question deletion require confirmation. A quiz with session history stays locked for editing and deletion. Its sessions and results stay with the original quiz. Duplicating an older quiz requires valid questions.

Supabase authorizes draft writes using verified host ownership. Question creation and edits save the question and all choices in one transaction. A separate host cannot see or edit the quiz, and an anonymous student cannot read quiz content or answer keys. Stale reordering shows an error and offers a reload.

### Step 4 verification

Two separate confirmed Supabase hosts exercised quiz creation, updates, copying, deletion, and saved question order. A hosted anonymous student was denied private quiz and answer access. Browser tests verified recovery from a simulated save failure and responsive layouts at desktop, tablet, and mobile widths. Axe reported zero violations on the sampled dashboard, editor, question form, and preview. Isolated PostgreSQL tests verified that locked quizzes retain their original sessions and that copies are independent drafts.

## Launch and join a classroom session

Apply the [session lobby migration](supabase/migrations/20261210000500_session_lobby.sql) after quiz authoring. Open a quiz with at least one complete question and select **Launch session**. The lobby shows a six-character code, a copyable invitation link, and the participant list. **Start session** changes the waiting status. **Open first question** makes the first ballot available. **Next question** advances in saved order. **Finish quiz** ends joining and voting while preserving the roster and recorded votes. Reopen a lobby from the quiz’s **Sessions** section.

Students open `/join` or the invitation link and enter the code and a nickname. Supabase uses an anonymous browser identity and keeps it separate from the host login. Refreshing the student lobby restores the nickname and membership. A fresh browser profile creates a separate student identity. The code is usable for up to eight hours and only while the session remains open for joining.

Roster and lobby status updates use private Realtime topics. The host receives roster changes, and joined students receive session status changes. Notifications contain no nicknames, quiz content, or answer keys. When the connection is unavailable, use the refresh control in the lobby. Use the public site to generate a student invitation that works on another device.

## Student voting

After the host starts the lobby and opens a question, the ballot appears automatically. Students choose one answer and select **Submit vote**. The ballot supports keyboard selection. **Vote recorded** appears after Supabase saves the vote. Refreshing restores that receipt for the active question through the existing anonymous session.

Supabase checks student membership, the open question, and the submitted choice. A unique constraint enforces one vote per participant and question. If the response is lost, the app checks whether Supabase saved the vote before offering a retry. Students can see the active question and their submitted status. Correct answers and host results remain private.

### Step 6 verification

A confirmed host and two independent anonymous browser sessions verified concurrent votes, the rapid-submission guard, and saved receipts after refresh. Browser checks covered a failed write that could be retried and a successful write whose response was lost. Hosted requests rejected duplicate, closed, inactive, and unauthorized votes. Chrome layouts passed at 375, 768, and 1440 pixels. Axe found zero violations in the sampled light and dark ballots and the receipt.

## Live question updates

Apply the [live questions migration](supabase/migrations/20261210000600_live_questions.sql) after the session lobby migration, then apply the [ordered transition permissions migration](supabase/migrations/20261210000700_restrict_question_transitions.sql). The host’s question controls follow the quiz’s saved order. Each advance checks the session version in the database, so two host tabs acting on the same question cannot skip the next one.

Students receive a private Realtime notification and load their current authorized ballot without refreshing the page. A new question clears the previous selection, and the last recorded vote remains saved. **Finish quiz** closes the ballot and automatically displays **Quiz complete** to joined students. If a browser loses its connection, voting pauses while the app reconnects and loads the latest state. The browser fetches on events and reconnection, with a one-time check at session expiry.

### Step 7 verification

A real host and two separate anonymous students used the production preview with hosted Supabase. Both students received questions and completion without refreshing. One student caught up after its WebSocket was interrupted. Chromium layout checks and Axe scans ran on the sampled host and student screens.

## Live results and session history

Apply the [results and history migration](supabase/migrations/20261210000800_results_history.sql) after the live question and transition migrations. Choose **View live results** in a host session lobby. The results page follows the active question by default. Use the **Question** menu to review another question. **Submitted votes** counts votes across the session. **Response rate** divides responses for the selected question by the total number of participants who joined. Each bar shows its answer’s share of votes for that question. A question with zero votes displays zero for every answer.

The owning host receives private Realtime notices for committed votes, joins, and question changes. The chart loads an authorized aggregate snapshot on those events and when Realtime reconnects. During an interruption it keeps the last saved totals visible. Students and other hosts cannot read the results or subscribe to the results topic.

Use **Session history** from the host dashboard to find closed or expired sessions by date, quiz title, and participant count. Open a session to review its saved answers question by question. PostgreSQL retains votes and the frozen quiz content used to calculate the totals.

### Step 8 verification

A hosted production-preview run used a confirmed owner, a separate confirmed host, and two independent anonymous students. It verified zero-vote results, per-vote updates, concurrent voting, reconnect catch-up, private access, and saved history after reloading and signing in again. Chrome layouts passed at 320, 375, 768, and 1440 pixels. Four Axe scans of the results and history in light and dark modes found zero violations.

## Project results in the classroom

Open **View live results** in the host lobby and choose **Present results**. This enlarges answer labels and bars and hides the workspace navigation. The same private live subscription continues updating results. Press Escape or choose **Exit presentation** to return to the host view. Keep the host lobby open in a separate tab if you want to advance questions while projecting the chart.

## Deployed screenshots

These captures are from GitHub Pages with demo quiz and student data.

| View | Captures |
| --- | --- |
| Desktop | [Landing page](docs/screenshots/live/desktop-landing.png) · [Host sign-in in dark mode](docs/screenshots/live/desktop-host-sign-in.png) · [Live projector view](docs/screenshots/live/desktop-projector.png) |
| Tablet | [Quiz editor](docs/screenshots/live/tablet-quiz-editor.png) · [Session history in dark mode](docs/screenshots/live/tablet-session-history.png) |
| Mobile | [Student ballot](docs/screenshots/live/mobile-student-ballot.png) |

The [local production-preview captures](docs/screenshots) document the Step 9 design.

### Step 9 verification

The landing page loads independently of Supabase and the host and student workspaces. Its initial production JavaScript fell from 140.63 kB gzip in Step 8 to 74.24 kB gzip. Measurements use local production builds.

Browser verification uses a local production preview connected to hosted Supabase. Real confirmed hosts and independent anonymous students cover live questions and results, concurrent voting, reconnection, private access, and history after reload and sign-in. Chrome, Firefox, and Playwright WebKit cover the hosted workflow. Native Safari covers landing navigation and student form validation. Checks include keyboard controls, saved color modes, reduced motion, and responsive layouts.

The hosted Auth settings were checked again. Local browser tests simulate email callback responses. The Step 3 live email check used localhost. The production inbox check is reported below.

## Production verification

GitHub Actions built and deployed the public site successfully. Direct routes and refreshes worked for public and protected screens. Production tests in Chrome covered quiz authoring. Chrome, Firefox, and Playwright WebKit covered invitation links in independent browsers, private live questions and chart updates, concurrent and duplicate votes, reconnect catch-up, presenter mode, and results after reloading and signing back in. Layout checks covered desktop, tablet, and mobile widths. Sampled Axe scans found zero violations. Local and CI PostgreSQL regressions passed all 12 tests, alongside lint and the production build.

The project owner confirmed receipt of both the production confirmation and password recovery emails and verified that both public links worked. Wider email delivery still requires an authorized SMTP sender and verified domain. The source, Git history, and deployed assets were scanned for private credentials. The public bundle contains the expected Supabase URL and browser publishable key.

The physical two-laptop and projector runs are pending owner confirmation. The [physical checklist](docs/TWO-LAPTOP-TEST.md) records those steps separately from browser tests.

## Database verification

`npm run test:db` uses `POLL_TEST_DATABASE_URL` from your shell. Point it at a disposable local PostgreSQL server with an administrator account. The runner creates a new randomly named test database, uses separate client connections, and removes that database on completion. Auth and Realtime interfaces use local SQL test substitutes. Hosted Auth and WebSocket delivery require a separate hosted test.

Local PostgreSQL verification passed for all seven RLS-protected tables, separate host and student identities, duplicate votes from simultaneous connections, a vote that waited for session closure, and a fresh connection reading saved totals. Lint and the production build also passed.

Hosted verification confirmed Auth HTTP 200, email confirmation enabled, and denied unsigned access to all seven tables. A disposable anonymous Auth session was denied host profiles and private results. A rollback-only SQL smoke test exercised owner access, student joins and voting, duplicate rejection, result isolation, and session closure. Realtime rejected a public subscription and an unsigned subscription to a private results topic. Hosted lobby events deliver roster and session-status changes. Live question and results notices use private topics.

The SQL API covers profile registration, owner-only draft changes, session creation and question transitions, nickname joins, voting, and owner-only aggregate results. Join codes expire after eight hours or when the host closes the session. Successful votes remain in session history when an anonymous Auth identity is removed.

The private question topic is `poll:<session-id>:question`. Its broadcasts carry the new session version. Only the owner and active participants can subscribe, and the app reads the authorized snapshot after an event or reconnection. The separate host-only topic `poll:<session-id>:results` signals committed votes with an empty payload. The [implementation plan](PLAN.md) describes access checks and reconnection behavior.

[Project requirements and schema](AGENTS.md) · [Implementation plan](PLAN.md) · [Task prompts](PROMPTS.md)

## Codex development notes

Codex implemented the React interface, reused the Project 1 authentication foundation in this separate project, wrote the SQL migrations and regression tests, integrated private Realtime, refined the responsive interfaces, and prepared the Pages workflow and verification guides. The project owner controls Supabase and eligible inbox access. Physical classroom results are recorded only after the owner completes the checklist.
