-- Log in with your username or your Penn email.
-- Supabase can only log in with an email, so the app first asks this function for the email
-- that goes with a username. It answers ONLY if the password is right too, so nobody can
-- look up someone's Penn email from their username. Wrong guesses are limited.

create extension if not exists pgcrypto with schema extensions;

-- Recent failed username logins (only the function below reads or writes this)
create table if not exists public.login_attempts (
  username text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists login_attempts_username_time on public.login_attempts (username, attempted_at);
alter table public.login_attempts enable row level security; -- no policies: the app can't touch it
revoke all on public.login_attempts from anon, authenticated;

-- The email for this username and password, or null if they don't match.
-- After 10 wrong tries for a username in 15 minutes, it refuses until things cool down.
create or replace function public.email_for_login(p_username text, p_password text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := lower(ltrim(trim(p_username), '@'));
  v_email text;
  v_hash text;
begin
  delete from public.login_attempts where attempted_at < now() - interval '1 day'; -- tidy up

  if (select count(*) from public.login_attempts
       where username = v_name and attempted_at > now() - interval '15 minutes') >= 10 then
    raise exception 'Too many attempts. Wait a few minutes and try again.';
  end if;

  select u.email, u.encrypted_password into v_email, v_hash
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.username = v_name;

  -- passwords are stored as bcrypt hashes; crypt() with the hash as salt checks one
  if v_hash is not null and v_hash = extensions.crypt(p_password, v_hash) then
    delete from public.login_attempts where username = v_name;
    return v_email;
  end if;

  insert into public.login_attempts (username) values (v_name);
  return null;
end;
$$;

revoke execute on function public.email_for_login(text, text) from public;
grant execute on function public.email_for_login(text, text) to anon, authenticated;
