-- Accounts without a profile photo or a college house go through onboarding the next time they
-- open dormant, so they can add them (each step can still be skipped). Once they finish,
-- onboarded_at is set again and it doesn't come back.
update public.profiles p set onboarded_at = null
 where p.onboarded_at is not null
   and (p.avatar_url is null
        or not exists (select 1 from public.spots s where s.created_by = p.id and s.is_dorm and not s.archived));
