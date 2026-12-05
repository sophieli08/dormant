-- Stop guessing who studied together (or who's studying):
--   1. Plans tag by themselves only when both sessions are AT THE PLAN'S PLACE (its spot, or another
--      room of its building, like Van Pelt's floors), overlapping, around the plan's time. Before, the
--      two sessions only had to be in the same building as each other, so two people each in their
--      own Hill dorm room after skipping a Van Pelt plan got tagged (20261204000061).
--   2. A tag copies onto the tagged friend's session (mirror tags, and a tag waiting for a friend
--      who locks in later) only if that session is in the same place. Before, any session at the
--      same time counted, so a friend who locked in at Huntsman got "with Sophie" from Sophie's Van
--      Pelt session (20261204000055).
--   3. "N studying" at a spot leaves out paused sessions (someone on a lunch break isn't studying).
--   4. A plan's recap counts each session only inside the plan's window (2 hours either side), not
--      a whole 8-hour day that happened to touch it.

-- ---------- 1. plan tags: at the plan's place ----------

create or replace function public.tag_plan_mates(s public.study_sessions)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.session_mates (session_id, user_id)
  select distinct s.id, other.user_id
    from public.plan_guests me
    join public.plans p on p.id = me.plan_id
    join public.plan_guests g on g.plan_id = p.id and g.user_id <> s.user_id and g.status in ('going', 'maybe')
    join public.study_sessions other on other.user_id = g.user_id
   where me.user_id = s.user_id
     and me.status in ('going', 'maybe')
     and public.same_place(p.spot_id, s.spot_id)
     and public.same_place(p.spot_id, other.spot_id)
     and p.starts_at < coalesce(s.ended_at, now()) + interval '2 hours'
     and p.ends_at > s.started_at - interval '2 hours'
     and public.sessions_overlap(s, other)
     and public.are_friends(s.user_id, g.user_id)
  on conflict (session_id, user_id) do nothing;
$$;

revoke execute on function public.tag_plan_mates(public.study_sessions) from public, anon, authenticated;

-- ---------- 2. tags copy over only in the same place ----------

create or replace function public.mirror_session_mate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.session_mates (session_id, user_id, mirror_of)
  select theirs.id, mine.user_id, new.id
    from public.study_sessions mine
    join public.study_sessions theirs on theirs.user_id = new.user_id and theirs.id <> mine.id
   where mine.id = new.session_id
     and public.sessions_overlap(mine, theirs)
     and public.same_place(mine.spot_id, theirs.spot_id)
  on conflict (session_id, user_id) do nothing;
  return null;
end;
$$;

create or replace function public.session_mates_on_session()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.session_mates (session_id, user_id, mirror_of)
    select new.id, theirs.user_id, m.id
      from public.session_mates m
      join public.study_sessions theirs on theirs.id = m.session_id
     where m.user_id = new.user_id
       and m.mirror_of is null
       and theirs.user_id <> new.user_id
       and public.sessions_overlap(new, theirs)
       and public.same_place(new.spot_id, theirs.spot_id)
    on conflict (session_id, user_id) do nothing;
  end if;
  perform public.tag_plan_mates(new);
  return null;
end;
$$;

revoke execute on function public.mirror_session_mate() from public, anon, authenticated;
revoke execute on function public.session_mates_on_session() from public, anon, authenticated;

-- ---------- 3. paused isn't studying ----------

create or replace function public.studying_count(spot uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select count(*)::int
    from public.study_sessions ss
   where ss.spot_id = spot
     and ss.ended_at is null
     and ss.paused_at is null
     and ss.started_at > now() - interval '12 hours';
$$;

revoke execute on function public.studying_count(uuid) from public, anon;
grant execute on function public.studying_count(uuid) to authenticated;

-- ---------- 4. the recap counts the plan's window only ----------

create or replace function public.get_plan_recap(plan_id uuid)
returns json
language plpgsql stable security definer set search_path = ''
as $$
declare
  p public.plans;
begin
  if not public.can_see_plan(get_plan_recap.plan_id) then
    raise exception 'Plan not found';
  end if;
  select * into p from public.plans where id = get_plan_recap.plan_id;

  return coalesce((
    select json_agg(person order by (person->>'minutes')::int desc)
      from (
        select json_build_object(
                 'id', g.user_id,
                 'name', pr.full_name,
                 'avatar_url', pr.avatar_url,
                 'minutes', coalesce(round(sum(w.hours) * 60), 0)::int,
                 'focus_blocks', coalesce(sum(case when w.mode = 'focus'
                   then floor(w.hours * 60 / greatest(w.focus_minutes + w.break_minutes, 1)) else 0 end), 0)::int,
                 'timelapses', coalesce(json_agg(json_build_object('session_id', w.id, 'frames', w.timelapse_frames))
                   filter (where w.timelapse_frames is not null), '[]'::json)
               ) as person
          from public.plan_guests g
          join public.profiles pr on pr.id = g.user_id
          left join lateral (
            -- the part of each session inside the window: its studied time, but never more than
            -- the time it actually spent between 2 hours before and 2 hours after the plan
            select s.id, s.mode, s.focus_minutes, s.break_minutes, s.timelapse_frames,
                   least(public.session_hours(s),
                         greatest(extract(epoch from least(s.ended_at, p.ends_at + interval '2 hours')
                                                    - greatest(s.started_at, p.starts_at - interval '2 hours')), 0) / 3600.0) as hours
              from public.study_sessions s
             where s.user_id = g.user_id and s.spot_id = p.spot_id and s.ended_at is not null
               and s.started_at < p.ends_at + interval '2 hours'
               and s.ended_at > p.starts_at - interval '2 hours'
          ) w on true
         where g.plan_id = p.id and g.status in ('going', 'maybe')
         group by g.user_id, pr.full_name, pr.avatar_url
      ) people
  ), '[]'::json);
end;
$$;
revoke execute on function public.get_plan_recap(uuid) from public, anon;
grant execute on function public.get_plan_recap(uuid) to authenticated;
