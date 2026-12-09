# Live Classroom Poll and Quiz plan

## Step 1 · Project setup

Create the independent Git repository, install the React and Vite stack, adapt the Supabase Auth foundation from Kanban, and verify the development and production previews. Document the schema, access model, and Realtime design in this step. The [planning board](https://allantrinidad-dot.github.io/kanban-board/boards/?id=ef9920fc-a57e-436e-b5fb-9bc8b368187a) tracks each milestone.

## Step 2 · Database and security

Create the [proposed schema](AGENTS.md#proposed-database-schema) in a separate Supabase project with repeatable migrations. Default to denied access. Host policies check verified permanent identity and ownership through the quiz. Student policies allow only the student’s own participant details and their permitted session view. Keep codes, future questions, answers, raw votes, and result history outside unrestricted reads. Expose narrow database functions for joining, loading the public question view, and voting. Test host isolation, student scope, cross-session references, and unauthorized calls.

## Step 3 · Host authentication

Use Supabase Auth with PKCE and configured confirmation and password recovery redirects. Verify the session server-side before rendering host routes, and enforce permanent, verified identity and ownership in database policies and functions. Scope login persistence to the Project 2 app. Add loading, error, and sign-out states. Verify account setup, session restoration, callbacks, and denied access. Anonymous student identities gain no host access.

## Step 4 · Quiz creation

Let the owning host create quizzes and order questions and choices. Validate required fields and answer counts. Preserve the meaning of saved sessions by freezing quiz content once used, with a copy-to-draft workflow for edits.

## Step 5 · Session and join codes

Generate six-character codes server-side with collision retries against an active-code uniqueness constraint. Normalize input, expire codes when sessions close, and throttle attempts. Join through a database function that checks the active session and binds a short-lived student identity to one participant row. Use a nickname only. Enable abuse protection for anonymous sign-ins. Closing a session prevents new joins and votes.

## Step 6 · Student voting

Validate the identity, membership, active question, and matching option in a database transaction. Enforce the session, participant, and question uniqueness constraint and use a session row lock to serialize votes with question changes. Return confirmation for an accepted vote and a clear response to a duplicate or closed question. Preserve votes as source data for results. The guarantee is one vote per participant identity. A fresh browser identity cannot be reliably tied to the same person without registration.

## Step 7 · Live question updates

Use Supabase Realtime private Broadcast topics for question changes. Authorize reads from `realtime.messages` by host ownership or active participant membership. Use session IDs rather than join codes in topic names. Broadcast a minimal state version and event type from committed database changes. The client subscribes, loads its authorized snapshot, and reconciles any newer event received during the fetch. Reconnect by resubscribing and fetching the current snapshot once. Remove channels on navigation or sign-out and ignore stale versions. No timer-based polling or full-page refresh is required. Keep sensitive data out of broadcasts because authorization is cached while connected. [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)

## Step 8 · Live results and history

Use a separate host-only results topic. Broadcast a change notification after accepted votes, then fetch aggregate counts through an owner-checked function and update the chart. Authorized student result views can use a separate release action and their permitted view. Keep completed sessions and results available to the owning host. Use separate browsers to verify updates, disconnection recovery, and student and outsider restrictions.

## Step 9 · Premium UI and testing

Review desktop, tablet, mobile, keyboard navigation, reduced motion, validation, error states, and recovery from network failures. Run database and browser regressions and verify concurrent voting and host navigation.

## Step 10 · Public deployment

Choose free hosting, configure production Auth callbacks, and verify a live host-to-student session across two devices. Document setup, screenshots, limitations, and a demonstration guide.
