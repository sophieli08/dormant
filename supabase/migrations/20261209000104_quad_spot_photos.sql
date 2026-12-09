-- Photos for the Quad's three houses (added in 20261209000103_quad_and_kcech_spots.sql).
-- Fisher Hassenfeld's is fisherhassenfeld.jpg: fisher.jpg is Fisher Fine Arts Library's.
update public.spots set image_url = 'riepe.jpg'            where is_public and name = 'Riepe College House';
update public.spots set image_url = 'fisherhassenfeld.jpg' where is_public and name = 'Fisher Hassenfeld College House';
update public.spots set image_url = 'ware.jpg'             where is_public and name = 'Ware College House';
