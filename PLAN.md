# Live Classroom Poll and Quiz plan

## Step 1 · Project setup

Create the independent Git repository, install the React and Vite stack, adapt the Supabase Auth foundation from Kanban, and verify the development and production previews. Document the schema, access model, and Realtime design in this step. The [planning board](https://allantrinidad-dot.github.io/kanban-board/boards/?id=ef9920fc-a57e-436e-b5fb-9bc8b368187a) tracks each milestone.

## Step 2 · Database and security

Apply the [database schema](AGENTS.md#database-schema) in a separate Supabase project. Host policies check verified permanent identity and ownership through the quiz. Student RPCs bind the caller’s anonymous Auth identity to a participant, expose only the open question and choice labels, and reject ineligible votes. Codes, future questions, answer keys, raw votes, and result history are private. Local regressions cover authorization and competing transactions. Hosted setup and Realtime transport require the separate Supabase project.

## Step 3 · Host authentication

Use Supabase Auth with PKCE for host sign-up, sign-in, email confirmation, recovery, and sign-out. Verify the Supabase user and email confirmation before rendering the dashboard, then create the host profile through the existing RPC if needed. Keep host storage separate from future student sign-in. Recovery sessions open the reset screen and remain excluded from the dashboard after refresh. Verify hosted email delivery with an eligible team mailbox and recheck anonymous access, email confirmation, and private Realtime settings.

## Step 4 · Quiz creation

Hosts create and manage quizzes from their protected dashboard. Draft metadata and question previews are available in the editor. Atomic authoring functions validate two to six distinct choices and exactly one correct answer, enforce position updates, and reject stale ordering. Freeze quizzes that have session history. Duplicate usable quiz content into an independent draft without copying sessions or votes.

## Step 5 · Session and join codes

Launch a lobby from an owned quiz with complete questions. Generate six-character codes server-side with collision retries and database uniqueness for unclosed sessions. Bind the anonymous Auth identity to one participant per session, with a separate browser storage key from hosts. Use private Realtime events for roster updates and start or close notifications. Closing or expiring a session blocks new joins. Starting the lobby records attendance status and leaves the active question empty for the voting milestone.

## Step 6 · Student voting

Validate the identity, membership, active question, and matching option in a database transaction. Enforce the session, participant, and question uniqueness constraint and use a shared session row lock so votes can proceed together while question transitions and closure wait. Return confirmation for an accepted vote and a clear response to a duplicate or closed question. Preserve votes as source data for results. The guarantee is one vote per participant identity. A fresh browser identity cannot be reliably tied to the same person without registration.

## Step 7 · Live question updates

Use Supabase Realtime private Broadcast topics for question changes. Authorize reads from `realtime.messages` by host ownership or active participant membership. Use session IDs rather than join codes in topic names. Broadcast a minimal state version and event type from committed database changes. The client subscribes, loads its authorized snapshot, and reconciles any newer event received during the fetch. Reconnect by resubscribing and fetching the current snapshot once. Remove channels on navigation or sign-out and ignore stale versions. No timer-based polling or full-page refresh is required. Keep sensitive data out of broadcasts because authorization is cached while connected. [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)

## Step 8 · Live results and history

Use a separate host-only results topic. Broadcast a change notification after accepted votes, then fetch aggregate counts through an owner-checked function and update the chart. Authorized student result views can use a separate release action and their permitted view. Keep completed sessions and results available to the owning host. Use separate browsers to verify updates, disconnection recovery, and student and outsider restrictions.

## Step 9 · Premium UI and testing

Review desktop, tablet, mobile, keyboard navigation, reduced motion, validation, error states, and recovery from network failures. Run database and browser regressions and verify concurrent voting and host navigation.

## Step 10 · Public deployment

Choose free hosting, configure production Auth callbacks, and verify a live host-to-student session across two devices. Document setup, screenshots, limitations, and a demonstration guide.
