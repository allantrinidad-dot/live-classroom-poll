begin;

do $$
begin
  if to_regnamespace('kanban_private') is not null or to_regnamespace('poll_private') is null then
    raise exception 'Apply live questions only to the Classroom Poll project';
  end if;
end;
$$;

create function poll_private.question_progress(target_quiz uuid, active_position integer)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'number', case when active_position is not null then count(*) filter (where q.position <= active_position) end,
    'total', count(*)
  )
  from public.questions q
  where q.quiz_id = target_quiz;
$$;

revoke execute on function poll_private.question_progress(uuid, integer) from public, anon, authenticated;

create function public.advance_poll_question(target_session uuid, expected_version bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_session public.sessions;
  next_question uuid;
begin
  if not poll_private.owns_session(target_session) then
    raise exception 'Session unavailable' using errcode = '42501';
  end if;

  select * into current_session from public.sessions where id = target_session for update;
  if not found or current_session.status = 'closed' or current_session.expires_at <= clock_timestamp() then
    raise exception 'Session is closed or expired' using errcode = '55000';
  end if;
  if current_session.opened_at is null then
    raise exception 'Start the session before opening a question' using errcode = '55000';
  end if;
  if current_session.state_version is distinct from expected_version then
    raise exception 'The active question changed. Check the current question before advancing.' using errcode = '40001';
  end if;

  select q.id into next_question
  from public.questions q
  where q.quiz_id = current_session.quiz_id
    and (current_session.active_question_id is null
      or q.position > (select position from public.questions where id = current_session.active_question_id))
  order by q.position
  limit 1;

  if next_question is null then
    raise exception 'There is no next question' using errcode = 'PT409';
  end if;

  perform public.set_poll_question(target_session, next_question);
end;
$$;

revoke execute on function public.advance_poll_question(uuid, bigint) from public, anon, authenticated;
grant execute on function public.advance_poll_question(uuid, bigint) to authenticated;

create or replace function public.get_poll_question(target_session uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'status', case when s.expires_at <= statement_timestamp() then 'closed' else s.status end,
    'version', s.state_version,
    'expires_at', s.expires_at,
    'progress', poll_private.question_progress(s.quiz_id, q.position),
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

create or replace function public.get_host_lobby(target_session uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not poll_private.owns_session(target_session) then return null; end if;

  return (
    select jsonb_build_object(
      'id', s.id, 'quiz_id', s.quiz_id, 'quiz_title', q.title, 'join_code', s.join_code,
      'status', s.status, 'opened_at', s.opened_at, 'expires_at', s.expires_at, 'closed_at', s.closed_at,
      'version', s.state_version,
      'progress', poll_private.question_progress(s.quiz_id, active.position),
      'active_prompt', active.prompt,
      'participants', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'joined_at', p.joined_at)
          order by p.joined_at, p.id)
        from public.participants p where p.session_id = s.id
      ), '[]'::jsonb)
    )
    from public.sessions s join public.quizzes q on q.id = s.quiz_id
    left join public.questions active on active.id = s.active_question_id
    where s.id = target_session
  );
end;
$$;

create or replace function public.get_student_lobby(target_session uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'participant_id', p.id, 'nickname', p.nickname, 'status', s.status,
    'opened_at', s.opened_at, 'expires_at', s.expires_at, 'version', s.state_version,
    'poll', public.get_poll_question(target_session)
  )
  from public.sessions s join public.participants p on p.session_id = s.id
  where s.id = target_session and p.auth_user_id = (select auth.uid()) and poll_private.is_student();
$$;

notify pgrst, 'reload schema';
commit;
