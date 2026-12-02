-- Usernames: you sign up with your Penn email but pick any free username (not your name),
-- and friends find you by it. Stored lowercase: 3–20 letters, numbers, "_" or ".",
-- starting with a letter or number. Each username belongs to one person.

alter table public.profiles add column if not exists username text;

alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles
  add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9][a-z0-9_.]{2,19}$');

-- one person per username (null = hasn't picked one yet; the app asks them to)
create unique index if not exists profiles_username_key on public.profiles (username);

grant update (username) on public.profiles to authenticated;

-- Is this username free? Callable before logging in, so the sign-up form can check as you type.
create or replace function public.username_available(name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select lower(name) ~ '^[a-z0-9][a-z0-9_.]{2,19}$'
     and not exists (select 1 from public.profiles where username = lower(name));
$$;

revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Same as in 20261130000003, plus the username from the sign-up form. If it was taken in the
-- meantime (or isn't valid), the account is still created without one, and the app asks
-- them to pick another after they log in. Sign-up never fails because of the username.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_username text := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));
begin
  if v_username is not null and v_username !~ '^[a-z0-9][a-z0-9_.]{2,19}$' then
    v_username := null;
  end if;
  begin
    insert into public.profiles (id, full_name, username) values (new.id, v_name, v_username);
  exception when unique_violation then
    insert into public.profiles (id, full_name, username) values (new.id, v_name, null);
  end;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
