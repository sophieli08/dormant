-- Task 4: Penn emails only + auto-create profiles
-- Also turn on Authentication → Sign In / Providers → Email → "Confirm email" in the dashboard.

-- Block non-Penn emails on the server, on signup and on email change.
-- Note: Supabase Auth hides this message and returns "Database error saving new user";
-- src/lib/auth.tsx translates that back into a readable error.
create or replace function public.enforce_penn_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is null or new.email !~* '@([a-z0-9-]+\.)*upenn\.edu$' then
    raise exception 'Please sign up with your Penn email (@upenn.edu)';
  end if;
  return new;
end;
$$;

create trigger enforce_penn_email
before insert or update of email on auth.users
for each row execute function public.enforce_penn_email();

-- Create a profile row for every new user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- trigger functions shouldn't be callable through the API
revoke execute on function public.enforce_penn_email() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
