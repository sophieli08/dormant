-- Plans are a suggestion, not a rule:
--   1. The host can move a plan to another spot until it starts (move_plan). Answers stay (it's the
--      same time), and the plan shows "Moved from Van Pelt" (plans.moved_from_spot, the old spot's
--      name: a second link to spots would make the app's plans → spots lookups ambiguous).
--   2. More room around the plan's time: sessions up to 2 hours before or after it (was 1) count in
--      the recap and tag plan mates. So starting early ("Start early" opens 2 hours before) or
--      staying late still counts as being at the plan.
-- (Renaming needs nothing new: hosts could already update a plan's title.)

-- ---------- 1. moving a plan ----------

alter table public.plans add column if not exists moved_from_spot text;

create or replace function public.move_plan(plan_id uuid, spot_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p public.plans;
begin
  select * into p from public.plans where id = move_plan.plan_id;
  if p.id is null or p.host_id <> me then
    raise exception 'Only the host can change this plan';
  end if;
  if p.starts_at <= now() then
    raise exception 'This plan already started';
  end if;
  -- a spot on everyone's list, or one of your own (your friends on the plan can see those)
  if not exists (
    select 1 from public.spots s
     where s.id = move_plan.spot_id and not s.archived and (s.created_by is null or s.created_by = me)
  ) then
    raise exception 'Pick a spot';
  end if;
  if move_plan.spot_id = p.spot_id then
    return;
  end if;
  update public.plans
     set spot_id = move_plan.spot_id,
         moved_from_spot = (select s.short_name from public.spots s where s.id = p.spot_id)
   where id = p.id;
end;
$$;

revoke execute on function public.move_plan(uuid, uuid) from public, anon;
grant execute on function public.move_plan(uuid, uuid) to authenticated;

-- ---------- 2. two hours either side ----------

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
                 'minutes', coalesce(round(sum(public.session_hours(s)) * 60), 0)::int,
                 'focus_blocks', coalesce(sum(case when s.mode = 'focus'
                   then floor(public.session_hours(s) * 60 / greatest(s.focus_minutes + s.break_minutes, 1)) else 0 end), 0)::int,
                 'timelapses', coalesce(json_agg(json_build_object('session_id', s.id, 'frames', s.timelapse_frames))
                   filter (where s.timelapse_frames is not null), '[]'::json)
               ) as person
          from public.plan_guests g
          join public.profiles pr on pr.id = g.user_id
          left join public.study_sessions s
            on s.user_id = g.user_id and s.spot_id = p.spot_id and s.ended_at is not null
           and s.started_at < p.ends_at + interval '2 hours'
           and s.ended_at > p.starts_at - interval '2 hours'
         where g.plan_id = p.id and g.status in ('going', 'maybe')
         group by g.user_id, pr.full_name, pr.avatar_url
      ) people
  ), '[]'::json);
end;
$$;
revoke execute on function public.get_plan_recap(uuid) from public, anon;
grant execute on function public.get_plan_recap(uuid) to authenticated;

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
     and p.starts_at < coalesce(s.ended_at, now()) + interval '2 hours'
     and p.ends_at > s.started_at - interval '2 hours'
     and public.sessions_overlap(s, other)
     and public.same_place(s.spot_id, other.spot_id)
     and public.are_friends(s.user_id, g.user_id)
  on conflict (session_id, user_id) do nothing;
$$;

revoke execute on function public.tag_plan_mates(public.study_sessions) from public, anon, authenticated;
