-- The orange topic color (#C26B3C) is now red (#C0392B), the same red as Delete account.
-- New topics get the red from the app (TOPIC_COLORS in api.ts); this recolors existing ones.
update public.topics set color = '#C0392B' where upper(color) = '#C26B3C';
