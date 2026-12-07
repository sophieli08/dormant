-- Reactions in a group chat show up live for everyone in it. The table was sent out as row changes
-- but the app never listened, and a removed reaction can't go out that way (Realtime sends a
-- deleted row to everyone, without its group). Now the group's private channel
-- (group-live:<group id>, members only) announces "reaction" whenever one is added, changed or
-- removed.

create or replace function public.group_reaction_live()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r public.group_message_reactions := case when tg_op = 'DELETE' then old else new end;
begin
  begin
    perform realtime.send(jsonb_build_object('message_id', r.message_id), 'reaction', 'group-live:' || r.group_id::text, true);
  exception when others then
    null;
  end;
  return null;
end;
$$;

revoke execute on function public.group_reaction_live() from public, anon, authenticated;

drop trigger if exists group_reaction_live on public.group_message_reactions;
create trigger group_reaction_live after insert or update or delete on public.group_message_reactions
  for each row execute function public.group_reaction_live();

do $$
begin
  if exists (select 1 from pg_publication_tables
              where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_message_reactions') then
    alter publication supabase_realtime drop table public.group_message_reactions;
  end if;
end;
$$;
