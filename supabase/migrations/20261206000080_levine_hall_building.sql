-- Levine Hall becomes a building, like Towne: spots can be put inside it ("Where in Levine Hall?"),
-- with Levine Hall itself as the first one.
update public.spots set building = 'Levine Hall' where name = 'Levine Hall' and created_by is null;
