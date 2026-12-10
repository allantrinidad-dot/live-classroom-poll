begin;

do $$
begin
  if to_regnamespace('kanban_private') is not null
    or to_regprocedure('public.advance_poll_question(uuid,bigint)') is null then
    raise exception 'Apply results and history only to the Classroom Poll project after live questions';
  end if;
end;
$$;

create function public.get_host_results(target_session uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not poll_private.owns_session(target_session) then
    raise exception 'Session results are unavailable' using errcode = '42501';
  end if;

  return (
    with tallies as (
      select question_id, choice_id, count(*) as votes
      from public.votes where session_id = target_session
      group by question_id, choice_id
    ), question_results as (
      select q.id, q.prompt, q.position, sum(coalesce(t.votes, 0)) as submitted_votes,
        jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'votes', coalesce(t.votes, 0))
          order by c.position) as choices
      from public.sessions s join public.questions q on q.quiz_id = s.quiz_id
      join public.answer_choices c on c.question_id = q.id
      left join tallies t on t.question_id = q.id and t.choice_id = c.id
      where s.id = target_session
      group by q.id
    )
    select jsonb_build_object(
      'quiz_title', quiz.title, 'status', s.status, 'version', s.state_version,
      'created_at', s.created_at, 'opened_at', s.opened_at, 'expires_at', s.expires_at,
      'closed_at', s.closed_at, 'active_question_id', s.active_question_id,
      'participant_count', (select count(*) from public.participants where session_id = s.id),
      'submitted_votes', (select coalesce(sum(submitted_votes), 0) from question_results),
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object('id', id, 'prompt', prompt, 'choices', choices,
          'submitted_votes', submitted_votes) order by position)
        from question_results
      ), '[]'::jsonb)
    )
    from public.sessions s join public.quizzes quiz on quiz.id = s.quiz_id
    where s.id = target_session
  );
end;
$$;

create function public.list_host_session_history(before_ended_at timestamptz default null, before_id uuid default null)
returns table (id uuid, quiz_title text, created_at timestamptz, ended_at timestamptz,
  status text, participant_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not poll_private.is_verified_host() then
    raise exception 'Session history is unavailable' using errcode = '42501';
  end if;
  if (before_ended_at is null) <> (before_id is null) then
    raise exception 'Invalid history cursor' using errcode = '22023';
  end if;

  return query
    with page as (
      select s.id, q.title, s.created_at, coalesce(s.closed_at, s.expires_at) as ended,
        case when s.status = 'closed' then 'closed' else 'expired' end as final_status
      from public.sessions s join public.quizzes q on q.id = s.quiz_id
      where q.host_id = (select auth.uid())
        and (s.status = 'closed' or s.expires_at <= statement_timestamp())
        and (before_id is null or (coalesce(s.closed_at, s.expires_at), s.id) < (before_ended_at, before_id))
      order by ended desc, s.id desc
      limit 21
    )
    select page.id, page.title, page.created_at, page.ended, page.final_status,
      (select count(*) from public.participants p where p.session_id = page.id)
    from page order by page.ended desc, page.id desc;
end;
$$;

revoke execute on function public.get_host_results(uuid),
  public.list_host_session_history(timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.get_host_results(uuid),
  public.list_host_session_history(timestamptz, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
