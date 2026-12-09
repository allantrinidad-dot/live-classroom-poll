begin;

create function poll_private.can_receive_poll_event(topic_name text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  target_session uuid;
begin
  if topic_name is null or topic_name !~
    '^poll:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(question|results)$' then
    return false;
  end if;

  target_session := split_part(topic_name, ':', 2)::uuid;
  return poll_private.owns_session(target_session) or (
    split_part(topic_name, ':', 3) = 'question' and poll_private.is_active_participant(target_session)
  );
end;
$$;

revoke execute on function poll_private.can_receive_poll_event(text) from public, anon, authenticated;
grant execute on function poll_private.can_receive_poll_event(text) to authenticated;

create policy receive_private_poll_events on realtime.messages for select to authenticated
using (extension = 'broadcast' and poll_private.can_receive_poll_event(realtime.topic()));

create function poll_private.signal_poll_question()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('version', new.state_version), 'question_changed',
    'poll:' || new.id::text || ':question', true
  );
  return new;
end;
$$;

create function poll_private.signal_poll_results()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'results_changed', 'poll:' || new.session_id::text || ':results', true);
  return new;
end;
$$;

revoke execute on function poll_private.signal_poll_question(), poll_private.signal_poll_results()
from public, anon, authenticated;

create trigger broadcast_question_change after update of state_version on public.sessions
for each row when (new.state_version is distinct from old.state_version)
execute function poll_private.signal_poll_question();

create trigger broadcast_vote_change after insert on public.votes
for each row execute function poll_private.signal_poll_results();

commit;
