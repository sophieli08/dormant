-- Logging in with a username checks the password here (email_for_login, 20261201000016), which
-- Supabase Auth's own limits don't cover. The only limit was 10 wrong tries per username in 15
-- minutes, so anyone could try one common password against every username, and anyone could keep
-- someone locked out by guessing wrong 10 times every 15 minutes. Now wrong tries are also counted
-- by where they come from (the connection's IP address):
--   - 10 per username from one address in 15 minutes (a person mistyping)
--   - 30 from one address in 15 minutes, whatever the usernames (trying everyone)
--   - 50 per username in an hour from anywhere (many addresses guessing one person)
-- A locked username can still log in with its Penn email, which this doesn't touch, and the
-- message says so.

alter table public.login_attempts add column if not exists ip text;
create index if not exists login_attempts_ip_time on public.login_attempts (ip, attempted_at);

-- The caller's address. Supabase sits behind Cloudflare, which sets cf-connecting-ip itself (a
-- caller can't fake it); otherwise the first x-forwarded-for entry.
create or replace function public.request_ip()
returns text
language sql stable set search_path = ''
as $$
  select coalesce(
    nullif(h ->> 'cf-connecting-ip', ''),
    nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''),
    'unknown'
  )
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json as h) r;
$$;
revoke execute on function public.request_ip() from public, anon, authenticated;

create or replace function public.email_for_login(p_username text, p_password text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := lower(ltrim(trim(p_username), '@'));
  v_ip text := public.request_ip();
  v_email text;
  v_hash text;
begin
  delete from public.login_attempts where attempted_at < now() - interval '1 day'; -- tidy up

  -- checked before the password, so a locked-out guesser doesn't cost a password check either
  if (select count(*) from public.login_attempts
       where ip = v_ip and attempted_at > now() - interval '15 minutes') >= 30
  or (select count(*) from public.login_attempts
       where username = v_name and ip = v_ip and attempted_at > now() - interval '15 minutes') >= 10 then
    raise exception 'Too many attempts. Wait a few minutes and try again.';
  end if;
  if (select count(*) from public.login_attempts
       where username = v_name and attempted_at > now() - interval '1 hour') >= 50 then
    raise exception 'Too many attempts for this username. Log in with your Penn email instead, or try again later.';
  end if;

  select u.email, u.encrypted_password into v_email, v_hash
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.username = v_name;

  -- passwords are stored as bcrypt hashes; crypt() with the hash as salt checks one
  if v_hash is not null and v_hash = extensions.crypt(p_password, v_hash) then
    delete from public.login_attempts where username = v_name and ip = v_ip;
    return v_email;
  end if;

  insert into public.login_attempts (username, ip) values (v_name, v_ip);
  return null;
end;
$$;

revoke execute on function public.email_for_login(text, text) from public;
grant execute on function public.email_for_login(text, text) to anon, authenticated;
