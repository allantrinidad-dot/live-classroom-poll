begin;

-- This is a separate project. Refuse to run over a Kanban installation.
do $$
begin
  if to_regclass('public.boards') is not null or to_regnamespace('kanban_private') is not null then
    raise exception 'Apply the Classroom Poll schema to its own Supabase project';
  end if;
end;
$$;

create schema poll_private;
revoke all on schema poll_private from public, anon, authenticated;
grant usage on schema poll_private to authenticated;

create table public.host_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80)
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.host_profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  frozen_at timestamptz
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 500),
  position integer not null check (position >= 0),
  unique (quiz_id, id),
  unique (quiz_id, position) deferrable initially immediate
);

create table public.answer_choices (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 240),
  position integer not null check (position >= 0),
  is_correct boolean not null default false,
  unique (question_id, id),
  unique (question_id, position) deferrable initially immediate
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  join_code text not null check (join_code ~ '^[2-9A-HJ-NP-Z]{6}$'),
  status text not null default 'lobby' check (status in ('lobby', 'open', 'closed')),
  active_question_id uuid,
  state_version bigint not null default 0 check (state_version >= 0),
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  expires_at timestamptz not null default (now() + interval '8 hours'),
  closed_at timestamptz,
  check ((status = 'open') = (active_question_id is not null)),
  check ((status = 'closed') = (closed_at is not null)),
  check (status <> 'open' or opened_at is not null),
  check (expires_at > created_at),
  unique (id, quiz_id),
  foreign key (quiz_id, active_question_id) references public.questions(quiz_id, id)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete set null,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 40),
  joined_at timestamptz not null default now(),
  unique (session_id, id),
  unique (session_id, auth_user_id)
);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  quiz_id uuid not null,
  participant_id uuid not null,
  question_id uuid not null,
  choice_id uuid not null,
  created_at timestamptz not null default now(),
  unique (session_id, participant_id, question_id),
  foreign key (session_id, quiz_id) references public.sessions(id, quiz_id) on delete cascade,
  foreign key (session_id, participant_id) references public.participants(session_id, id) on delete cascade,
  foreign key (quiz_id, question_id) references public.questions(quiz_id, id),
  foreign key (question_id, choice_id) references public.answer_choices(question_id, id)
);

create index quizzes_host_idx on public.quizzes (host_id);
create index sessions_quiz_idx on public.sessions (quiz_id);
create unique index sessions_join_code_idx on public.sessions (join_code) where status <> 'closed';
create index participants_identity_idx on public.participants (auth_user_id);
create index votes_results_idx on public.votes (session_id, question_id, choice_id);

-- A separate counter row serializes join attempts from the same anonymous identity.
create table poll_private.join_attempts (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  attempt_count integer not null check (attempt_count between 1 and 12)
);

create function poll_private.is_verified_host()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = (select auth.uid())
      and not is_anonymous and email_confirmed_at is not null
  );
$$;

create function poll_private.owns_quiz(target_quiz uuid, draft_only boolean default false)
returns boolean language sql stable security definer set search_path = ''
as $$
  select poll_private.is_verified_host() and exists (
    select 1 from public.quizzes
    where id = target_quiz and host_id = (select auth.uid())
      and (not draft_only or frozen_at is null)
  );
$$;

create function poll_private.owns_question(target_question uuid, draft_only boolean default false)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.questions
    where id = target_question and poll_private.owns_quiz(quiz_id, draft_only)
  );
$$;

-- Editing a draft and launching it take the same quiz row lock.
create function poll_private.lock_quiz_draft()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  target_quiz uuid;
  frozen timestamptz;
begin
  if tg_table_name = 'questions' then
    target_quiz := case when tg_op = 'DELETE' then old.quiz_id else new.quiz_id end;
  else
    select quiz_id into target_quiz from public.questions
    where id = case when tg_op = 'DELETE' then old.question_id else new.question_id end;
  end if;

  select frozen_at into frozen from public.quizzes where id = target_quiz for update;
  if frozen is not null then
    raise exception 'A quiz used in a session is immutable' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger check_question_draft
before insert or update or delete on public.questions
for each row execute function poll_private.lock_quiz_draft();
create trigger check_choice_draft
before insert or update or delete on public.answer_choices
for each row execute function poll_private.lock_quiz_draft();

create function poll_private.touch_quiz()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger touch_quiz_updated_at before update on public.quizzes
for each row execute function poll_private.touch_quiz();

revoke execute on all functions in schema poll_private from public, anon, authenticated;
grant execute on function poll_private.is_verified_host(),
  poll_private.owns_quiz(uuid, boolean), poll_private.owns_question(uuid, boolean) to authenticated;

alter table public.host_profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.answer_choices enable row level security;
alter table public.sessions enable row level security;
alter table public.participants enable row level security;
alter table public.votes enable row level security;
alter table poll_private.join_attempts enable row level security;

revoke all on public.host_profiles, public.quizzes, public.questions, public.answer_choices,
  public.sessions, public.participants, public.votes, poll_private.join_attempts from public, anon, authenticated;
grant select on public.host_profiles, public.quizzes, public.questions, public.answer_choices,
  public.sessions to authenticated;
grant insert (title), update (title), delete on public.quizzes to authenticated;
grant insert (quiz_id, prompt, position), update (prompt, position), delete on public.questions to authenticated;
grant insert (question_id, label, position, is_correct), update (label, position, is_correct), delete
  on public.answer_choices to authenticated;

create policy read_own_profile on public.host_profiles for select to authenticated
using (id = (select auth.uid()) and (select poll_private.is_verified_host()));
create policy read_own_quiz on public.quizzes for select to authenticated
using (host_id = (select auth.uid()) and (select poll_private.is_verified_host()));
create policy create_own_quiz on public.quizzes for insert to authenticated
with check (host_id = (select auth.uid()) and (select poll_private.is_verified_host()));
create policy edit_own_draft on public.quizzes for update to authenticated
using (host_id = (select auth.uid()) and frozen_at is null and (select poll_private.is_verified_host()))
with check (host_id = (select auth.uid()) and frozen_at is null and (select poll_private.is_verified_host()));
create policy delete_own_draft on public.quizzes for delete to authenticated
using (host_id = (select auth.uid()) and frozen_at is null and (select poll_private.is_verified_host()));

create policy read_own_questions on public.questions for select to authenticated
using (poll_private.owns_quiz(quiz_id));
create policy edit_own_draft_questions on public.questions for all to authenticated
using (poll_private.owns_quiz(quiz_id, true)) with check (poll_private.owns_quiz(quiz_id, true));
create policy read_own_choices on public.answer_choices for select to authenticated
using (poll_private.owns_question(question_id));
create policy edit_own_draft_choices on public.answer_choices for all to authenticated
using (poll_private.owns_question(question_id, true)) with check (poll_private.owns_question(question_id, true));

create policy read_own_sessions on public.sessions for select to authenticated
using (poll_private.owns_quiz(quiz_id));

commit;
