-- "Seen" compares when someone read a chat with when the last message was sent. Messages get the
-- server's clock; read markers got the reader's phone clock, so a phone running a little behind
-- could leave "Sent" showing even after they'd read it. Now read markers get the server's clock too.

create or replace function public.read_at_now()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.read_at := now();
  return new;
end;
$$;

drop trigger if exists read_at_now on public.message_reads;
create trigger read_at_now before insert or update on public.message_reads
  for each row execute function public.read_at_now();

drop trigger if exists read_at_now on public.group_reads;
create trigger read_at_now before insert or update on public.group_reads
  for each row execute function public.read_at_now();
