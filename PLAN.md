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

Open the first question from the started host lobby. Load the student-safe active question snapshot on demand and submit one selected choice through the existing Supabase RPC. The transaction checks membership and the open question, and the unique constraint protects against concurrent duplicate votes. Reconcile a failed response with the saved submitted status. Restore the receipt after refresh. The limit is one vote per participant identity. A fresh browser profile creates a separate identity.

## Step 7 · Live question updates

Use the existing private Realtime question topic for ordered transitions and completion. Advance with the host’s expected session version under the same database lock that coordinates with votes. Connected students load an authorized snapshot when a newer version arrives, and clear selections when the active question changes. Rejoin channels and load the current snapshot after an interruption. Remove channels when leaving or completing the lobby. Broadcast only the version because channel authorization is cached while connected. [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)

## Step 8 · Live results and history

Use the private host-only results topic to signal committed votes, and refresh the owner-checked snapshot on a broadcast or reconnection. Include roster and question changes so the response rate and active question stay current. Calculate answer shares from votes for the selected question and its response rate from the session roster. Read completed and expired history from the saved quiz, sessions, participants, and votes. Keep results private to the owning host. Verify independent browser delivery, reconnection, persistence after signing in again, and denial for students and other hosts.

## Step 9 · Premium UI and testing

Unify the landing, host workspace, and student screens around the shared color, type, and component styles. Give hosts a projector view with readable live charts and keyboard exit. Check the hosted workflow across Chrome, Firefox, and WebKit, with native Safari smoke checks where available. Verify both color modes, reduced motion, responsive layouts, and saved history. Capture production-preview screenshots, compare the landing bundle, and scan source, build output, and Git history for credentials.

## Step 10 · Public deployment

Publish the separate repository and deploy to free GitHub Pages with GitHub Actions. Verify direct links, production Auth callbacks, private Realtime, and browser sessions. Document the confirmed deployment and mail delivery status. Prepare screenshots, a three-minute demonstration, and the physical two-laptop checklist for the project owner.
