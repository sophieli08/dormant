-- Include the latest message’s share flag so the inbox can distinguish a tag from a direct share.
drop function if exists public.my_conversations();

create function public.my_conversations()
returns table (
  friend_id uuid, last_kind text, last_body text, last_from_me boolean, last_at timestamptz, unread integer, last_unsent boolean,
  friend_name text, friend_username text, friend_avatar_url text, last_shared boolean
)
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select m.*, case when m.sender_id = (select auth.uid()) then m.recipient_id else m.sender_id end as other
      from public.messages m
     where (select auth.uid()) in (m.sender_id, m.recipient_id)
  ),
  latest as (
    select distinct on (other) other, kind, body, sender_id, created_at, unsent_at, shared
      from mine
     order by other, created_at desc
  )
  select l.other,
         l.kind,
         l.body,
         l.sender_id = (select auth.uid()),
         l.created_at,
         (select count(*)::integer
            from mine x
           where x.other = l.other
             and x.recipient_id = (select auth.uid())
             and x.unsent_at is null
             and x.created_at > coalesce(
               (select r.read_at from public.message_reads r
                 where r.user_id = (select auth.uid()) and r.friend_id = l.other),
               '-infinity'::timestamptz)),
         l.unsent_at is not null,
         p.full_name,
         p.username,
         p.avatar_url,
         l.shared
    from latest l
    left join public.profiles p on p.id = l.other
   order by l.created_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;
