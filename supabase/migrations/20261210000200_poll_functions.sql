begin;

create function poll_private.is_student()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from auth.users where id = (select auth.uid()) and is_anonymous);
$$;

create function poll_private.owns_session(target_session uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.sessions where id = target_session and poll_private.owns_quiz(quiz_id)
  );
$$;

create function poll_private.is_active_participant(target_session uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select poll_private.is_student() and exists (
    select 1 from public.participants p join public.sessions s on s.id = p.session_id
    where s.id = target_session and p.auth_user_id = (select auth.uid())
      and s.status <> 'closed' and s.expires_at > statement_timestamp()
  );
$$;

create function poll_private.generate_join_code()
returns text language sql volatile set search_path = ''
as $$
  -- A UUID's first six bytes have no version or variant bits.
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
    get_byte(random_bytes.value, byte_number) % 32 + 1, 1), '' order by byte_number)
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as value) random_bytes
  cross join generate_series(0, 5) as byte_number;
$$;

create function public.save_host_profile(host_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if not poll_private.is_verified_host() then
    raise exception 'A verified host account is required' using errcode = '42501';
  end if;
  insert into public.host_profiles (id, display_name) values (caller, btrim(host_name))
  on conflict (id) do update set display_name = excluded.display_name;
  return caller;
end;
$$;

create function public.start_poll_session(target_quiz uuid)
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
    select 1 from public.questions q where q.quiz_id = target_quiz and
      (select count(*) from public.answer_choices c where c.question_id = q.id) < 2
  ) then
    raise exception 'Add at least one question and two choices per question' using errcode = '22023';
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

create function public.set_poll_question(target_session uuid, target_question uuid)
returns public.sessions language plpgsql security definer set search_path = ''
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
  if target_question is not null and not exists (
    select 1 from public.questions where id = target_question and quiz_id = current_session.quiz_id
  ) then
    raise exception 'Question does not belong to this quiz' using errcode = '22023';
  end if;
  if current_session.active_question_id is not distinct from target_question then
    return current_session;
  end if;

  update public.sessions
  set active_question_id = target_question,
      status = case when target_question is null then 'lobby' else 'open' end,
      opened_at = case when target_question is null then opened_at else coalesce(opened_at, clock_timestamp()) end,
      state_version = state_version + 1
  where id = target_session returning * into current_session;
  return current_session;
end;
$$;

create function public.close_poll_session(target_session uuid)
returns public.sessions language plpgsql security definer set search_path = ''
as $$
declare
  current_session public.sessions;
begin
  if not poll_private.owns_session(target_session) then
    raise exception 'Session unavailable' using errcode = '42501';
  end if;
  update public.sessions
  set status = 'closed', active_question_id = null, closed_at = clock_timestamp(), state_version = state_version + 1
  where id = target_session and status <> 'closed' returning * into current_session;
  if not found then
    select * into current_session from public.sessions where id = target_session;
  end if;
  return current_session;
end;
$$;

create function public.join_poll_session(code text, student_nickname text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  attempt_time timestamptz := clock_timestamp();
  normalized_code text := upper(btrim(code));
  normalized_nickname text := btrim(student_nickname);
  target_session uuid;
  participant uuid;
begin
  if not poll_private.is_student() then
    raise exception 'A student session is required' using errcode = '42501';
  end if;
  if normalized_nickname is null or char_length(normalized_nickname) not between 1 and 40 then
    raise exception 'Nickname must be 1 to 40 characters' using errcode = '22023';
  end if;
  if normalized_code is null or normalized_code !~ '^[2-9A-HJ-NP-Z]{6}$' then
    return null;
  end if;

  insert into poll_private.join_attempts as attempts (auth_user_id, window_start, attempt_count)
  values (caller, attempt_time, 1)
  on conflict (auth_user_id) do update
  set window_start = case when attempts.window_start <= attempt_time - interval '1 minute'
      then attempt_time else attempts.window_start end,
      attempt_count = case when attempts.window_start <= attempt_time - interval '1 minute'
      then 1 else attempts.attempt_count + 1 end
  where attempts.window_start <= attempt_time - interval '1 minute' or attempts.attempt_count < 12;
  -- Use the same response for throttled and invalid codes.
  if not found then return null; end if;

  select id into target_session from public.sessions
  where join_code = normalized_code and status <> 'closed' and expires_at > clock_timestamp()
  for share;
  if not found then return null; end if;

  insert into public.participants (session_id, auth_user_id, nickname)
  values (target_session, caller, normalized_nickname)
  on conflict (session_id, auth_user_id) do nothing
  returning id into participant;
  if not found then
    select id into participant from public.participants where session_id = target_session and auth_user_id = caller;
  end if;
  return jsonb_build_object('session_id', target_session, 'participant_id', participant);
end;
$$;

create function public.get_poll_question(target_session uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'status', case when s.expires_at <= statement_timestamp() then 'closed' else s.status end,
    'version', s.state_version,
    'expires_at', s.expires_at,
    'question', case when s.status = 'open' and s.expires_at > statement_timestamp()
      then jsonb_build_object('id', q.id, 'prompt', q.prompt, 'choices', (
        select jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label) order by c.position)
        from public.answer_choices c where c.question_id = q.id
      )) end,
    'has_voted', exists (
      select 1 from public.votes where session_id = s.id and participant_id = p.id and question_id = s.active_question_id
    )
  )
  from public.sessions s join public.participants p on p.session_id = s.id
  left join public.questions q on q.id = s.active_question_id
  where s.id = target_session and p.auth_user_id = (select auth.uid()) and poll_private.is_student();
$$;

create function public.cast_poll_vote(target_session uuid, target_question uuid, target_choice uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  current_session public.sessions;
  participant uuid;
  vote_id uuid;
begin
  if not poll_private.is_student() then
    raise exception 'A student session is required' using errcode = '42501';
  end if;
  select id into participant from public.participants
  where session_id = target_session and auth_user_id = auth.uid();
  if not found then
    raise exception 'Join this session before voting' using errcode = '42501';
  end if;

  -- Votes coexist under shared locks. Host actions take an exclusive row lock.
  select * into current_session from public.sessions where id = target_session for share;
  if not found or current_session.status <> 'open'
    or current_session.active_question_id is distinct from target_question
    or current_session.expires_at <= clock_timestamp() then
    raise exception 'This question is not open for voting' using errcode = '55000';
  end if;
  if not exists (select 1 from public.answer_choices where id = target_choice and question_id = target_question) then
    raise exception 'Choose an answer for the active question' using errcode = '22023';
  end if;

  insert into public.votes (session_id, quiz_id, participant_id, question_id, choice_id)
  values (target_session, current_session.quiz_id, participant, target_question, target_choice)
  on conflict (session_id, participant_id, question_id) do nothing
  returning id into vote_id;
  if not found then
    raise exception 'You already voted on this question' using errcode = '23505';
  end if;
  return vote_id;
end;
$$;

create function public.get_poll_results(target_session uuid)
returns table (question_id uuid, prompt text, choice_id uuid, label text, vote_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not poll_private.owns_session(target_session) then
    raise exception 'Session results are unavailable' using errcode = '42501';
  end if;
  return query
    select q.id, q.prompt, c.id, c.label, count(v.id)
    from public.sessions s join public.questions q on q.quiz_id = s.quiz_id
    join public.answer_choices c on c.question_id = q.id
    left join public.votes v on v.session_id = s.id and v.question_id = q.id and v.choice_id = c.id
    where s.id = target_session
    group by q.id, c.id order by q.position, c.position;
end;
$$;

revoke execute on function poll_private.is_student(), poll_private.owns_session(uuid),
  poll_private.is_active_participant(uuid), poll_private.generate_join_code()
  from public, anon, authenticated;

revoke execute on function public.save_host_profile(text), public.start_poll_session(uuid),
  public.set_poll_question(uuid, uuid), public.close_poll_session(uuid), public.join_poll_session(text, text),
  public.get_poll_question(uuid), public.cast_poll_vote(uuid, uuid, uuid), public.get_poll_results(uuid)
  from public, anon, authenticated;
grant execute on function public.save_host_profile(text), public.start_poll_session(uuid),
  public.set_poll_question(uuid, uuid), public.close_poll_session(uuid), public.join_poll_session(text, text),
  public.get_poll_question(uuid), public.cast_poll_vote(uuid, uuid, uuid), public.get_poll_results(uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
