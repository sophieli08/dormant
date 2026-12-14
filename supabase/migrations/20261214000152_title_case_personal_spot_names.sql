-- Spots students added before the app started capitalizing names: "van pelt 3rd floor" becomes
-- "Van Pelt 3rd Floor", the same way titleCaseName (src/lib/format.ts) does it for new spots.
create function pg_temp.title_case_name(name text) returns text language sql immutable as $$
  select string_agg(
           case when piece ~ '^[\s/(-]+$' or piece <> lower(piece) then piece
                when n > 1 and piece in ('a','an','and','at','by','for','in','of','on','or','the','to') then piece
                else upper(left(piece, 1)) || substr(piece, 2) end,
           '' order by n)
    from regexp_matches(regexp_replace(btrim(name), '\s+', ' ', 'g'), '[^\s/(-]+|[\s/(-]+', 'g')
         with ordinality as m(parts, n),
         lateral (select parts[1] as piece) p;
$$;

update public.spots
   set name = pg_temp.title_case_name(name),
       short_name = pg_temp.title_case_name(short_name)
 where created_by is not null and not is_dorm
   and (name <> pg_temp.title_case_name(name) or short_name <> pg_temp.title_case_name(short_name));
