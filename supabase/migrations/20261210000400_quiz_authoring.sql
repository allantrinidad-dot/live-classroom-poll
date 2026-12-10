begin;

do $$
begin
  if to_regnamespace('kanban_private') is not null or to_regnamespace('poll_private') is null then
    raise exception 'Apply quiz authoring only to the separate Classroom Poll project';
  end if;
end;
$$;

alter table public.quizzes add column description text not null default ''
  check (char_length(description) <= 2000);
grant insert (description), update (description) on public.quizzes to authenticated;

-- Complete question writes go through atomic functions. Existing read policies remain in effect.
revoke insert (quiz_id, prompt, position), update (prompt, position), delete
  on public.questions from authenticated;
revoke insert (question_id, label, position, is_correct), update (label, position, is_correct), delete
  on public.answer_choices from authenticated;

create function poll_private.lock_owned_quiz(target_quiz uuid, draft_only boolean)
returns public.quizzes language plpgsql security definer set search_path = ''
as $$
declare
  quiz public.quizzes;
begin
  if not poll_private.is_verified_host() then
    raise exception 'Quiz unavailable' using errcode = '42501';
  end if;

  select * into quiz from public.quizzes where id = target_quiz and host_id = auth.uid() for update;
  if not found then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  if draft_only and quiz.frozen_at is not null then
    raise exception 'Quiz is locked because it has session history' using errcode = '55000';
  end if;
  return quiz;
end;
$$;

create function public.save_quiz_question(
  target_quiz uuid, question_prompt text, choice_labels text[], correct_index integer, target_question uuid default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  cleaned_prompt text := regexp_replace(question_prompt, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  cleaned_choices text[];
  saved_id uuid;
begin
  perform poll_private.lock_owned_quiz(target_quiz, true);

  if cleaned_prompt is null or char_length(cleaned_prompt) not between 1 and 500 then
    raise exception 'Enter a question with 1 to 500 characters' using errcode = '22023';
  end if;
  if array_ndims(choice_labels) is distinct from 1 or cardinality(choice_labels) not between 2 and 6 then
    raise exception 'Enter two to six answer choices' using errcode = '22023';
  end if;

  select array_agg(regexp_replace(label, '^[[:space:]]+|[[:space:]]+$', '', 'g') order by ordinal)
    into cleaned_choices from unnest(choice_labels) with ordinality as choices(label, ordinal);
  if exists (select 1 from unnest(cleaned_choices) label where label is null or char_length(label) not between 1 and 240) then
    raise exception 'Each answer choice must have 1 to 240 characters' using errcode = '22023';
  end if;
  if (select count(distinct lower(label)) from unnest(cleaned_choices) label) <> cardinality(cleaned_choices) then
    raise exception 'Answer choices must be different' using errcode = '22023';
  end if;
  if correct_index is null or correct_index < 0 or correct_index >= cardinality(cleaned_choices) then
    raise exception 'Select a correct answer' using errcode = '22023';
  end if;

  if target_question is null then
    insert into public.questions (quiz_id, prompt, position)
    values (target_quiz, cleaned_prompt, (
      select coalesce(max(position) + 1, 0) from public.questions where quiz_id = target_quiz
    )) returning id into saved_id;
  else
    update public.questions set prompt = cleaned_prompt
    where id = target_question and quiz_id = target_quiz returning id into saved_id;
    if not found then raise exception 'Question unavailable' using errcode = 'P0002'; end if;
    delete from public.answer_choices where question_id = saved_id;
  end if;

  insert into public.answer_choices (question_id, label, position, is_correct)
  select saved_id, label, (ordinal - 1)::integer, ordinal - 1 = correct_index
  from unnest(cleaned_choices) with ordinality as choices(label, ordinal);

  update public.quizzes set updated_at = clock_timestamp() where id = target_quiz;
  return saved_id;
end;
$$;

create function public.delete_quiz_question(target_quiz uuid, target_question uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform poll_private.lock_owned_quiz(target_quiz, true);
  delete from public.questions where id = target_question and quiz_id = target_quiz;
  if not found then raise exception 'Question unavailable' using errcode = 'P0002'; end if;
  update public.quizzes set updated_at = clock_timestamp() where id = target_quiz;
end;
$$;

create function public.reorder_quiz_questions(target_quiz uuid, expected_ids uuid[], ordered_ids uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_ids uuid[];
begin
  perform poll_private.lock_owned_quiz(target_quiz, true);
  select coalesce(array_agg(id order by position), '{}'::uuid[]) into current_ids
  from public.questions where quiz_id = target_quiz;
  if current_ids is distinct from expected_ids then
    raise exception 'Question order changed. Reload the quiz before reordering.' using errcode = '40001';
  end if;
  if ordered_ids is null or cardinality(ordered_ids) <> cardinality(current_ids) or not (ordered_ids @> current_ids) then
    raise exception 'Provide each question exactly once' using errcode = '22023';
  end if;

  update public.questions q set position = (ordering.ordinal - 1)::integer
  from unnest(ordered_ids) with ordinality as ordering(id, ordinal)
  where q.id = ordering.id and q.quiz_id = target_quiz;
  update public.quizzes set updated_at = clock_timestamp() where id = target_quiz;
end;
$$;

create function public.duplicate_host_quiz(target_quiz uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  original public.quizzes;
  new_quiz uuid;
  question record;
begin
  original := poll_private.lock_owned_quiz(target_quiz, false);
  insert into public.quizzes (host_id, title, description)
  values (auth.uid(), left(original.title, 153) || ' (copy)', original.description)
  returning id into new_quiz;

  for question in
    select q.prompt, array_agg(c.label order by c.position) as labels,
      array_position(array_agg(c.is_correct order by c.position), true) - 1 as correct_index,
      count(*) filter (where c.is_correct) as correct_count
    from public.questions q left join public.answer_choices c on c.question_id = q.id
    where q.quiz_id = target_quiz
    group by q.id order by q.position
  loop
    if question.correct_count <> 1 then
      raise exception 'This quiz contains a question without exactly one correct answer' using errcode = '22023';
    end if;
    perform public.save_quiz_question(new_quiz, question.prompt, question.labels, question.correct_index);
  end loop;
  return new_quiz;
end;
$$;

revoke execute on function poll_private.lock_owned_quiz(uuid, boolean)
  from public, anon, authenticated;
revoke execute on function public.save_quiz_question(uuid, text, text[], integer, uuid),
  public.delete_quiz_question(uuid, uuid), public.reorder_quiz_questions(uuid, uuid[], uuid[]),
  public.duplicate_host_quiz(uuid) from public, anon, authenticated;
grant execute on function public.save_quiz_question(uuid, text, text[], integer, uuid),
  public.delete_quiz_question(uuid, uuid), public.reorder_quiz_questions(uuid, uuid[], uuid[]),
  public.duplicate_host_quiz(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
