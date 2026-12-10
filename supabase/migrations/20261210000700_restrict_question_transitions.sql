begin;

do $$
begin
  if to_regnamespace('kanban_private') is not null
    or to_regprocedure('public.advance_poll_question(uuid,bigint)') is null then
    raise exception 'Apply this migration only after live questions in the Classroom Poll project';
  end if;
end;
$$;

-- All client question transitions go through the ordered, version-checked RPC.
revoke execute on function public.set_poll_question(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
