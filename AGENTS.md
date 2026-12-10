# Project 2 · Live Classroom Poll and Quiz

Build this app in its own React, Vite, and Supabase Free project. Track work on the Project 2 planning board. Move the current card to In Progress, implement one step, review the diff, run the required checks, commit, and move that card to Done after verification. Keep private credentials out of Git, the frontend bundle, logs, and screenshots. Only the Project 2 URL and publishable key belong in browser configuration.

## Project requirements

- Hosts sign in, create quizzes, arrange questions and answer choices, and run sessions with six-character join codes.
- Students join with a nickname and code. A temporary Supabase identity supports voting without student registration or email collection.
- Students receive the active question and vote once per question. The app validates the choice and voting window on the server.
- Host results appear as live bar charts, and finished sessions and results remain available to the owning host.
- Use Supabase Realtime for question transitions and result updates. Recover from disconnects without scheduled polling or full-page refreshes.
- Make host and student interfaces responsive and keyboard accessible. Verify the end-to-end workflow in a host browser and a separate student browser.
- Use free services. Keep Project 1 in its own repository, deployment, and Supabase project.

## Database schema

| Entity | Fields and constraints |
| --- | --- |
| `host_profiles` | `id` primary key referencing `auth.users.id`, `display_name`. Host access requires a verified non-anonymous account. |
| `quizzes` | `id`, `host_id` referencing the host profile, `title`, `description`, `created_at`, `updated_at`, `frozen_at`. |
| `questions` | `id`, `quiz_id`, `prompt`, `position`. Positions are unique within each quiz. |
| `answer_choices` | `id`, `question_id`, `label`, `position`, `is_correct`. Positions are unique within a question. Keep correctness private until an authorized reveal. |
| `sessions` | `id`, `quiz_id`, `join_code`, `status`, `active_question_id`, `state_version`, `created_at`, `opened_at`, `expires_at`, `closed_at`. Six-character codes are unique across unclosed sessions. The active question must come from the session quiz. |
| `participants` | `id`, `session_id`, `auth_user_id`, `nickname`, `joined_at`. Each Auth identity has at most one participant row per session. Removing an anonymous Auth user clears the identity reference and preserves the vote history. |
| `votes` | `id`, `session_id`, `quiz_id`, `participant_id`, `question_id`, `choice_id`, `created_at`. One vote per session, participant, and question. Composite constraints tie the participant to the session and the choice to its question. |

Use foreign keys, length and state checks, and indexes for ownership, lookup, voting, and ordered traversal. Pin sessions to quiz content by locking edits once a quiz has launched. To change a launched quiz, create a new draft from it. Enable Row Level Security on all application tables and test policies with two hosts, a joined student, and an outsider before relying on them.

The seven application tables use RLS. Keep participant identities and votes behind narrow RPCs. Keep join attempt counters in the private schema. Use the local PostgreSQL regression suite when changing policies or transactions. See [PLAN.md](PLAN.md) for authentication, voting, and Realtime boundaries.
