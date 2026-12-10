# Project 2 prompts

## Step 1 · Project setup

Start Live Classroom Poll and Quiz in a separate Git repository. Reuse the React, Vite, Supabase client, session handling, and reusable UI from Project 1. Create the project documents and environment template. Plan secure hosts, quizzes, sessions, participants, voting, and Supabase Realtime. Mark the Project setup card In Progress, verify the preview, lint, and production build, commit, then mark it Done. Stop after setup.

## Step 2 · Database and security

Build and verify the schema in a dedicated Supabase Free project. Enforce verified host ownership and anonymous participant membership, validate session and question state on every vote, and use a unique constraint to make duplicate voting safe under concurrency. Prepare private Realtime notifications with no private payloads. Run database regressions, lint, and the production build, then commit the verified work. Complete hosted verification before moving the card to Done.

## Step 3 · Host authentication

Adapt Project 1’s auth forms and PKCE flow for the separate Classroom Poll project. Add protected host routes, verification and recovery callbacks, persistent sessions, and sign-out. Keep anonymous identities out of host routes. Verify actual confirmation and recovery email with an eligible team mailbox, recheck the hosted access settings, and run database, browser, accessibility, lint, and build checks before marking the task Done.

## Step 4 · Quiz creation and management

Add a protected quiz dashboard and editor for titles, descriptions, ordered multiple-choice questions, correct answers, and a student-style preview. Save whole questions atomically. Support duplicate drafts and confirmed deletion. Keep quizzes with session history locked. Verify hosted isolation using two real hosts and an anonymous student, then run database, accessibility, lint, and build checks before marking the task Done.

## Step 5 · Session management and student join codes

Launch a protected host lobby from a valid quiz and add a nickname-only student join page. Use secure six-character codes, anonymous Auth, private roster and status notifications, and persistent membership across refreshes. Verify permissions, concurrent joins, clipboard actions, and closed session behavior across separate real browser sessions. Leave voting for Step 6 and mark the card Done after verification.

## Step 6 · Student voting

Show the active question to joined anonymous students and save one answer through the existing Supabase vote function. Restore submitted status after refresh and handle duplicate, closed, and failed submissions. Test simultaneous real student votes and verify answer keys and results remain private. Leave automatic question updates and results views for later milestones.

## Step 7 · Live question updates

Add ordered host advancement and session completion, and deliver the active question to joined students through the private Supabase topic. Show progress and reset the ballot for every new question. Test stale host tabs, connection interruption, automatic catch-up, and vote history using a real host and separate anonymous student sessions. Run the regressions before marking the task Done.

## Step 8 · Live results and history

Show the owning host live vote totals, answer shares, and response rates. Add question review and a history of completed and expired sessions. Use private Realtime notices and an authorized snapshot to recover from interruptions. Verify concurrent votes, owner-only access, automatic updates, and persisted results across reload and sign-in before marking the card Done.

## Step 9 · Premium interface and comprehensive testing

Redesign the public, host, and student screens as a single product. Add a projector view that continues using the private results feed. Verify accessibility, layouts, and browser compatibility while exercising the real Supabase workflow. Capture screenshots and record measured performance, credential scan results, and any remaining checks.

## Step 10 · Public deployment and verification

Push the complete repository to GitHub and deploy to free Pages with automated checks. Verify production links, Auth redirects, and the hosted host-to-student workflow. Scan source, Git history, and the public bundle for secrets. Capture live screenshots and prepare the demo and physical checklist, recording only evidence actually observed.

## Milestone template

Move the matching card to In Progress. Implement only the named milestone in PLAN.md. Review the changes, test the affected behavior and permissions, commit, and move the card to Done after verification.
