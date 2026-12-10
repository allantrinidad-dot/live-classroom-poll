begin;

do $$
begin
  if to_regnamespace('kanban_private') is not null or to_regnamespace('poll_private') is null then
    raise exception 'Apply session management only to the Classroom Poll project';
  end if;
end;
$$;

-- Check legacy quiz content as well as questions saved through the authoring RPC.
create or replace function public.start_poll_session(target_quiz uuid)
returns public.sessions language plpgsql security definer set search_path = ''
as $$
declare
  new_session public.sessions;
begin
  if not poll_private.owns_quiz(target_quiz) then
    raise exception 'Quiz unavailable' using errcode = '42501';
  end if;

  perform 1 from public.quizzes where id = target_quiz and host_id = auth.uid() for update;
  if not found then
    raise exception 'Quiz unavailable' using errcode = '42501';
  end if;
  if not exists (select 1 from public.questions where quiz_id = target_quiz) or exists (
    select 1 from public.questions q
    left join public.answer_choices c on c.question_id = q.id
    where q.quiz_id = target_quiz
    group by q.id
    having q.prompt !~ '[^[:space:]]'
      or count(c.id) not between 2 and 6
      or count(c.id) filter (where c.is_correct) <> 1
      or count(distinct lower(regexp_replace(c.label, '^[[:space:]]+|[[:space:]]+$', '', 'g'))) <> count(c.id)
      or bool_or(c.label !~ '[^[:space:]]')
  ) then
    raise exception 'Add at least one complete question before launching' using errcode = '22023';
  end if;

  update public.quizzes set frozen_at = clock_timestamp() where id = target_quiz and frozen_at is null;

  for attempt in 1..12 loop
    insert into public.sessions (quiz_id, join_code)
    values (target_quiz, poll_private.generate_join_code())
    on conflict (join_code) where status <> 'closed' do nothing
    returning * into new_session;
    if found then return new_session; end if;
  end loop;
  raise exception 'Unable to allocate a session code. Try again.' using errcode = 'P0001';
end;
$$;

-- Start attendance without selecting a question. Voting remains unavailable until
-- the host opens a question through the later question controls.
create function public.begin_poll_session(target_session uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_session public.sessions;
begin
  if not poll_private.owns_session(target_session) then
    raise exception 'Session unavailable' using errcode = '42501';
  end if;

  select * into current_session from public.sessions where id = target_session for update;
  if not found or current_session.status = 'closed' or current_session.expires_at <= clock_timestamp() then
    raise exception 'Session is closed or expired' using errcode = '55000';
  end if;

  update public.sessions set opened_at = clock_timestamp()
  where id = target_session and opened_at is null;
end;
$$;

create function public.get_host_lobby(target_session uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not poll_private.owns_session(target_session) then return null; end if;

  return (
    select jsonb_build_object(
      'id', s.id, 'quiz_id', s.quiz_id, 'quiz_title', q.title, 'join_code', s.join_code,
      'status', s.status, 'opened_at', s.opened_at, 'expires_at', s.expires_at, 'closed_at', s.closed_at,
      'participants', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'joined_at', p.joined_at)
          order by p.joined_at, p.id)
        from public.participants p where p.session_id = s.id
      ), '[]'::jsonb)
    )
    from public.sessions s join public.quizzes q on q.id = s.quiz_id
    where s.id = target_session
  );
end;
$$;

create function public.get_student_lobby(target_session uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'participant_id', p.id, 'nickname', p.nickname, 'status', s.status,
    'opened_at', s.opened_at, 'expires_at', s.expires_at
  )
  from public.sessions s join public.participants p on p.session_id = s.id
  where s.id = target_session and p.auth_user_id = (select auth.uid()) and poll_private.is_student();
$$;

revoke execute on function public.begin_poll_session(uuid), public.get_host_lobby(uuid),
  public.get_student_lobby(uuid) from public, anon, authenticated;
grant execute on function public.begin_poll_session(uuid), public.get_host_lobby(uuid),
  public.get_student_lobby(uuid) to authenticated;

create or replace function poll_private.can_receive_poll_event(topic_name text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  target_session uuid;
begin
  if topic_name is null or topic_name !~
    '^poll:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(question|results|lobby|roster)$' then
    return false;
  end if;

  target_session := split_part(topic_name, ':', 2)::uuid;
  return poll_private.owns_session(target_session) or (
    split_part(topic_name, ':', 3) in ('question', 'lobby') and poll_private.is_active_participant(target_session)
  );
end;
$$;

create function poll_private.signal_lobby_roster()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'roster_changed', 'poll:' || new.session_id::text || ':roster', true);
  return new;
end;
$$;

create function poll_private.signal_lobby_state()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'lobby_changed', 'poll:' || new.id::text || ':lobby', true);
  return new;
end;
$$;

revoke execute on function poll_private.signal_lobby_roster(), poll_private.signal_lobby_state()
  from public, anon, authenticated;

create trigger broadcast_lobby_roster after insert on public.participants
for each row execute function poll_private.signal_lobby_roster();

create trigger broadcast_lobby_state after update of opened_at, status on public.sessions
for each row when (new.opened_at is distinct from old.opened_at or (new.status = 'closed') <> (old.status = 'closed'))
execute function poll_private.signal_lobby_state();

notify pgrst, 'reload schema';
commit;
