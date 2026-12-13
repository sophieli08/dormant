-- Full spot details are for public places, the owner, and the team reviewing a submitted pitch.
drop policy "Users can read public spots, their own, and their friends'" on public.spots;
create policy "Read public spots, own spots and submitted pitches" on public.spots
  for select to authenticated using (
    is_public or created_by = (select auth.uid())
    or ((select public.am_developer()) and id in (select p.spot_id from public.spot_pitches p))
  );

-- PostgREST embeds this projection in sessions and stops using the existing spot_id foreign keys.
-- The view deliberately reads the underlying rows with its owner's privileges. Only the columns
-- below are exposed, and private rows have no identifying details for a friend.
create view public.session_spots with (security_barrier = true) as
select s.id, s.is_public, s.is_dorm,
       case when s.is_public and s.school_id <> (select public.my_school())
              then s.short_name || ', ' || sc.short_name
            when s.is_public or s.created_by = (select auth.uid()) then s.name
            when s.is_dorm then 'their dorm' else 'a personal spot' end as name,
       case when s.is_public and s.school_id <> (select public.my_school())
              then s.short_name || ', ' || sc.short_name
            when s.is_public or s.created_by = (select auth.uid()) then s.short_name
            when s.is_dorm then 'their dorm' else 'a personal spot' end as short_name,
       case when s.is_public or s.created_by = (select auth.uid()) then s.image_url end as image_url,
       case when s.is_public or s.created_by = (select auth.uid()) then s.latitude end as latitude,
       case when s.is_public or s.created_by = (select auth.uid()) then s.longitude end as longitude
  from public.spots s join public.schools sc on sc.id = s.school_id
 where s.is_public or s.created_by = (select auth.uid()) or s.created_by in (select public.my_friend_ids());
revoke all on public.session_spots from public, anon, authenticated;
grant select on public.session_spots to authenticated;

-- A group member may be studying at a personal spot whose owner isn't your friend.
create or replace function public.group_spot_name(spot uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select s.name from public.session_spots s where s.id = spot), 'a personal spot');
$$;

-- Knowing a private spot ID must not let someone poll its occupancy when sharing is off.
create or replace function public.studying_count(spot uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from public.study_sessions ss
   where ss.spot_id = spot
     and exists (select 1 from public.spots s where s.id = spot and (s.is_public or s.created_by = (select auth.uid())))
     and ss.ended_at is null and ss.paused_at is null and ss.started_at > now() - interval '12 hours';
$$;

-- A building name can occur on multiple campuses. Direct callers can compare places they can read.
create or replace function public.same_place(a uuid, b uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select a = b or exists (
    select 1 from public.spots x join public.spots y on y.school_id = x.school_id and y.building = x.building
     where x.id = a and y.id = b
  );
$$;

-- Use the same labels for favorite spots, calendar days and the monthly breakdown.
CREATE OR REPLACE FUNCTION public.get_all_time_summary(who uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  local_tz text := public.tz_of(person); -- their school's clock
  first_local timestamp;
begin
  select min(s.started_at at time zone local_tz) into first_local
    from public.study_sessions s where s.user_id = person and s.ended_at is not null;

  return (
    with done as (
      select s.*, public.session_hours(s) as hours
        from public.study_sessions s
       where s.user_id = person and s.ended_at is not null
    ),
    days as (
      select distinct (started_at at time zone local_tz)::date as day from done
    ),
    runs as (
      select count(*) as len
        from (select day, day - (row_number() over (order by day))::int as grp from days) g
       group by grp
    ),
    fav as (
      select coalesce(sp.short_name, 'a personal spot') as name, sp.image_url, round(sum(h.hours), 4) as hours
        from public.study_sessions s
        cross join lateral public.session_spot_hours(s) h
        left join public.session_spots sp on sp.id = h.spot_id
       where s.user_id = person and s.ended_at is not null
       group by h.spot_id, sp.short_name, sp.image_url
       order by sum(h.hours) desc
       limit 1
    )
    select json_build_object(
      'since_label', case
        when first_local is null then 'No sessions yet'
        when extract(year from first_local) = extract(year from now() at time zone local_tz)
          then 'Since ' || to_char(first_local, 'FMMonth')
        else 'Since ' || to_char(first_local, 'FMMonth YYYY') end,
      'total_hours', coalesce((select round(sum(hours), 4) from done), 0),
      'sessions', (select count(*) from done),
      'longest_streak_days', coalesce((select max(len) from runs), 0),
      'longest_session_hours', coalesce((select round(max(hours), 4) from done), 0),
      'average_session_hours', coalesce((select round(avg(hours), 4) from done), 0),
      'favorite_spot', (select json_build_object('name', name, 'image_url', image_url, 'hours', hours) from fav)
    )
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_month_summary(who uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  local_tz text := public.tz_of(person); -- their school's clock
  month_start timestamp := date_trunc('month', now() at time zone local_tz);
  month_end timestamp := month_start + interval '1 month';
  prev_start timestamp := month_start - interval '1 month';
  total numeric := public.hours_between(person, month_start, month_end);
  prev numeric := public.hours_between(person, prev_start, month_start);
begin
  return json_build_object(
    'month_label', to_char(month_start, 'FMMonth'),
    'compare_label', 'vs ' || to_char(prev_start, 'FMMonth'),
    'total_hours', round(total, 4),
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else null end,
    'first_weekday', extract(isodow from month_start)::int - 1,  -- 0 = Monday
    'days', (
      select json_agg(round(public.hours_between(person, d, d + interval '1 day'), 4) order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'day_spots', (
      -- null on days under a minute, so the calendar and the spot always agree
      select json_agg(case when round(public.hours_between(person, d, d + interval '1 day') * 60) = 0 then null else (
        select coalesce(sp.short_name, 'a personal spot')
          from public.study_sessions s
          cross join lateral public.session_spot_hours(s) h
          left join public.session_spots sp on sp.id = h.spot_id
         where s.user_id = person and s.ended_at is not null
           and s.started_at >= (d)::timestamp at time zone local_tz
           and s.started_at < (d + interval '1 day')::timestamp at time zone local_tz
         group by sp.short_name
         order by sum(h.hours) desc
         limit 1
      ) end order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'by_spot', coalesce((
      select json_agg(json_build_object('name', name, 'hours', hours) order by hours desc)
        from (
          select coalesce(sp.short_name, 'a personal spot') as name, round(sum(h.hours), 4) as hours
            from public.study_sessions s
            cross join lateral public.session_spot_hours(s) h
            left join public.session_spots sp on sp.id = h.spot_id
           where s.user_id = person and s.ended_at is not null
             and s.started_at >= (month_start)::timestamp at time zone local_tz
             and s.started_at < (month_end)::timestamp at time zone local_tz
           group by sp.short_name
          having round(sum(h.hours) * 60) > 0  -- leave out spots under a minute
        ) x
    ), '[]'::json)
  );
end;
$function$;

-- Tag notifications use the shared label. Reviewers still see the name of a submitted pitch.
create or replace function public.my_notifications(max_rows integer default 40)
returns table (
  id text, kind text, session_id uuid, comment_id uuid, body text, emoji text, created_at timestamptz, unread boolean,
  actor_id uuid, actor_name text, actor_avatar_url text, post_owner_id uuid, post_owner_name text,
  minutes integer, claim text
)
language sql stable security invoker set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  seen as (
    select coalesce((select r.read_at from public.comment_reads r where r.user_id = (select id from me)), '-infinity'::timestamptz) as at
  ),
  comment_notes as (
    select c.id, c.session_id, c.body, c.created_at, c.user_id as actor_id, s.user_id as owner_id,
           case
             when exists (select 1 from public.post_comments t
                           where t.id in (c.reply_to_id, c.parent_id) and t.user_id = (select id from me)) then 'reply'
             when s.user_id = (select id from me) then 'comment'
             when c.parent_id is null and exists (
               select 1 from public.post_comments mine
                where mine.session_id = c.session_id and mine.user_id = (select id from me) and mine.created_at < c.created_at
             ) then 'also'
           end as kind
      from public.post_comments c
      join public.study_sessions s on s.id = c.session_id
     where c.user_id <> (select id from me)
       and c.created_at > now() - interval '60 days'
  ),
  notes as (
    select 'c:' || n.id as id, n.kind, n.session_id, n.id as comment_id, n.body, null::text as emoji, n.created_at, n.actor_id, n.owner_id,
           null::integer as minutes, null::text as claim
      from comment_notes n where n.kind is not null
    union all
    select 'l:' || l.comment_id || ':' || l.user_id, 'comment_like', c.session_id, c.id, c.body, null, l.created_at, l.user_id, s.user_id, null, null
      from public.comment_likes l
      join public.post_comments c on c.id = l.comment_id
      join public.study_sessions s on s.id = c.session_id
     where c.user_id = (select id from me) and l.user_id <> (select id from me)
       and l.created_at > now() - interval '60 days'
    union all
    select 'r:' || r.session_id || ':' || r.user_id || ':' || r.emoji, 'reaction', r.session_id, null, null, r.emoji, r.created_at, r.user_id, s.user_id, null, null
      from public.post_reactions r
      join public.study_sessions s on s.id = r.session_id
     where s.user_id = (select id from me) and r.user_id <> (select id from me)
       and r.created_at > now() - interval '60 days'
    union all
    -- friend requests to you: waiting for you, or you accepted (then "You're now friends")
    select 'f:' || f.user_id || ':' || f.friend_id,
           case when f.status = 'pending' then 'friend_request' else 'now_friends' end,
           null, null, null, null, coalesce(case when f.status = 'accepted' then f.accepted_at end, f.created_at), f.user_id, null, null, null
      from public.friendships f
     where f.friend_id = (select id from me)
    union all
    -- your requests that were accepted
    select 'a:' || f.user_id || ':' || f.friend_id, 'friend_accepted', null, null, null, null, f.accepted_at, f.friend_id, null, null, null
      from public.friendships f
     where f.user_id = (select id from me) and f.status = 'accepted' and f.accepted_at is not null
    union all
    -- a friend tagged you on their session (not the mirror copies on your own sessions)
    select 'm:' || m.id, 'tagged',
           case when s.timelapse_frames is not null and s.ended_at is not null then s.id end,
           null, sp.name, null, m.created_at, s.user_id, s.user_id,
           case when s.ended_at is not null then round(public.session_hours(s) * 60)::integer end,
           case
             -- you timed yourself there too: it's in your hours
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)
                             and public.same_place(o.spot_id, s.spot_id)) then 'counted'
             -- you were timing yourself somewhere else then: adding theirs would count it twice
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)) then 'elsewhere'
             when s.ended_at is null then 'running'
             when s.ended_at >= now() - interval '7 days' then 'can_add'
           end
      from public.session_mates m
      join public.study_sessions s on s.id = m.session_id
      left join public.session_spots sp on sp.id = s.spot_id
     where m.user_id = (select id from me) and m.mirror_of is null and s.user_id <> (select id from me)
    union all
    -- the team hears about everyone who signs up after them
    select 'j:' || p.id, 'joined', null, null, null, null, p.created_at, p.id, null, null, null
      from public.profiles p
      join public.profiles mine on mine.id = (select id from me) and mine.is_developer
     where p.id <> mine.id and p.created_at > mine.created_at
    union all
    -- someone invited you to a group (still waiting: Join / Decline)
    select 'g:' || gm.group_id, 'group_invite', null, null, g.name, null, gm.invited_at, gm.invited_by, null, null, null
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.user_id = (select id from me) and gm.status = 'invited' and gm.invited_by is not null
    union all
    -- someone asked to join your group with its link (Let in / No)
    select 'q:' || gm.group_id || ':' || gm.user_id, 'group_request', null, null, g.name, null, gm.invited_at, gm.user_id, null, null, null
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.status = 'requested' and g.owner_id = (select id from me)
    union all
    -- someone pitched one of their own spots for everyone's list: Sophie reviews them
    select 'p:' || sp.id, 'spot_pitch', null, null, s.name, null, sp.created_at, sp.user_id, null, null, null
      from public.spot_pitches sp
      left join public.spots s on s.id = sp.spot_id
      join public.profiles mine on mine.id = (select id from me) and mine.is_developer and mine.username = 'sophie'
     where sp.user_id <> mine.id
  )
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at,
         n.kind <> 'now_friends' and n.created_at > (select at from seen),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name, n.minutes, n.claim
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;
