-- The weekly recap without emojis: "Last week: 40h together. Angela won with 13h 59m, Sophie’s up
-- 9h 43m. 6-day streak." (was "... 13h 59m 👑, ... 🔥 6-day streak"). Recaps already posted are
-- rewritten the same way. Otherwise the same as 20261205000069_group_links_and_life.sql.
create or replace function public.post_weekly_recaps()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  this_week timestamp := date_trunc('week', now() at time zone 'America/New_York'); -- Monday
  g uuid;
  total int;
  winner record;
  riser record;
  streak int;
  line text;
  posted int := 0;
begin
  for g in
    select x.id from public.groups x
     where (select count(*) from public.group_members m where m.group_id = x.id and m.status = 'member') >= 2
       and not exists (
         select 1 from public.group_messages r
          where r.group_id = x.id and r.kind = 'recap' and r.created_at >= (this_week at time zone 'America/New_York'))
  loop
    select coalesce(sum(h.minutes), 0) into total from public.group_minutes_between(g, this_week - interval '7 days', this_week) h;
    continue when total = 0;

    select h.user_id, h.minutes into winner
      from public.group_minutes_between(g, this_week - interval '7 days', this_week) h
     order by h.minutes desc, h.user_id limit 1;

    select a.user_id, a.minutes - coalesce(b.minutes, 0) as up into riser
      from public.group_minutes_between(g, this_week - interval '7 days', this_week) a
      left join public.group_minutes_between(g, this_week - interval '14 days', this_week - interval '7 days') b on b.user_id = a.user_id
     where a.user_id <> winner.user_id and a.minutes - coalesce(b.minutes, 0) >= 30
     order by up desc, a.user_id limit 1;

    streak := (public.group_streak_of(g)->>'days')::int;

    line := 'Last week: '
         || case when total >= 600 then round(total / 60.0) || 'h' else public.short_duration(total) end
         || ' together. ' || public.first_names(array[winner.user_id]) || ' won with ' || public.short_duration(winner.minutes)
         || coalesce(', ' || public.first_names(array[riser.user_id]) || '’s up ' || public.short_duration(riser.up), '')
         || '.'
         || case when streak >= 2 then ' ' || streak || '-day streak.' else '' end;

    insert into public.group_messages (group_id, sender_id, kind, body) values (g, null, 'recap', line);
    posted := posted + 1;
  end loop;
  return posted;
end;
$$;

update public.group_messages set body =
  regexp_replace(replace(replace(body, ' 👑', ''), ' 🔥 ', ' '), '-day streak$', '-day streak.')
 where kind = 'recap' and (body like '%👑%' or body like '%🔥%');
