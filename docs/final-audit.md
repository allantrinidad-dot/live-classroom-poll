# Classroom Poll production quality audit

The audit compared the public build before and after the December 10, 2026 update. Browser tests used disposable confirmed hosts and independent anonymous student sessions.

## Improvements

- Kept the editor and projector mounted during same-account token refreshes. A new account or failed verification still goes through the host authorization guard.
- Avoided a profile lookup when a refreshed host session contains the same identity and display name.
- Coalesced bursts of Realtime notifications into one result read and a follow-up when needed. There are no scheduled polling requests. The existing one-time session expiry check remains.
- Added a student retry button for failed snapshot reads and focused the completion heading so screen-reader users hear the transition.
- Aligned the mobile host navigation’s visual order with its keyboard order.

## Professor’s requirements and observed evidence

| Requirement | Verification |
| --- | --- |
| Confirmed host sign-in and quiz management | Real hosts tested their own quiz editing and ordering. Anonymous identities and non-owners were denied private content. |
| Session codes, anonymous joining, and voting | Independent students joined from the deployed links. SQL and browser checks covered duplicate votes and concurrent writes. |
| Private live questions and results | Browser checks covered advancing, vote updates, reconnection, and completion without page reloads. Outsiders and students could not subscribe to the host results topic. |
| Projector mode and saved history | Browser verification exercised viewing results, exiting with Escape, and returning to saved results after signing in again. A physical projector run remains pending. |
| Final submission | See the [demonstration guide](DEMO.md), [physical checklist](TWO-LAPTOP-TEST.md), and [completed planning board](https://allantrinidad-dot.github.io/kanban-board/boards/?id=ef9920fc-a57e-436e-b5fb-9bc8b368187a). |

A real host token refresh kept presentation mode visible during server verification. In a controlled local test, eight simultaneous refresh events produced two serial authorized reads, with no additional read during the sampled idle interval. The hosted workflow was checked separately.

## Production checks

| Lighthouse route | Mobile before → after | Desktop before → after |
| --- | --- | --- |
| Home | 100 / 100 / 100 / 100 → 100 / 100 / 100 / 100 | 100 / 100 / 100 / 100 → 100 / 100 / 100 / 100 |
| Join | 99 / 100 / 100 / 100 → 99 / 100 / 100 / 100 | 100 / 100 / 100 / 100 → 100 / 100 / 100 / 100 |

The score order is Performance, Accessibility, Best Practices, and SEO. These are public-page lab measurements. Authenticated screens were checked separately in browsers.

- Chrome, Firefox, and Playwright WebKit passed the public workflow with independent anonymous students and separate confirmed hosts. The native Safari smoke check navigated to the student join page and verified its validation.
- Twelve isolated PostgreSQL regressions, lint, and the Pages production build passed. Browser tests covered quiz CRUD, failed saves, concurrent and duplicate votes, lost responses, restored receipts, and Auth and authorization boundaries.
- Sampled Axe scans found zero violations. The checks included light and dark layouts, reduced motion, completion focus, and the projector keyboard exit.
- The secret scan covered tracked source, Git history, and 30 deployed assets. It found no private credential matches. The published bundle contains the expected Supabase URL and publishable key.

## Updated production screenshots

[Desktop landing](final-audit/desktop-landing.png) · [Desktop host sign-in](final-audit/desktop-host-sign-in.png) · [Desktop projector](final-audit/desktop-projector.png) · [Tablet quiz editor](final-audit/tablet-quiz-editor.png) · [Tablet session history](final-audit/tablet-session-history.png) · [Mobile ballot](final-audit/mobile-student-ballot.png)

## Remaining checks

The physical two-laptop and projector checks require owner confirmation. The previous production inbox test confirmed email confirmation and password recovery. Wider delivery still requires an authorized SMTP sender. The code changes use the existing authentication provider and database policies.
