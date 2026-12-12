-- Photos for Georgia Tech's spots: freely licensed photos from Wikimedia Commons, copied to R2
-- (spot-photos/gt-*.jpg) once rather than loaded from Wikimedia. image_credit is shown under the
-- photo: CC BY and CC BY-SA ask for the photographer and license to be named.
--   gt-library.jpg         commons.wikimedia.org/wiki/File:The_Georgia_Tech_Library.jpg
--   gt-crosland-tower.jpg  commons.wikimedia.org/wiki/File:Crosland_Tower,_Georgia_Tech.jpg
--   gt-clough.jpg          commons.wikimedia.org/wiki/File:G._Wayne_Clough_Undergraduate_Learning_Commons_-_Georgia_Institute_of_Technology_-_DSC00776.JPG
--   gt-clough-inside.jpg   commons.wikimedia.org/wiki/File:Clough_Commons_interior,_May_2021_1.jpg
--   gt-student-center.jpg  commons.wikimedia.org/wiki/File:Georgia_Tech_Student_Center_and_Campanile.jpg
--   gt-scheller.jpg        commons.wikimedia.org/wiki/File:College_of_Management_(NW_corner)_6256c.jpg

update public.spots s set image_url = v.file, image_credit = v.credit
from (values
  ('Price Gilbert Memorial Library', 'gt-library.jpg', 'Jwright322, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Crosland Tower', 'gt-crosland-tower.jpg', 'JJonahJackalope, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Crosland Terrace', 'gt-crosland-tower.jpg', 'JJonahJackalope, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Clough Undergraduate Learning Commons', 'gt-clough.jpg', 'Daderot, CC0, via Wikimedia Commons'),
  ('Clough Rooftop', 'gt-clough.jpg', 'Daderot, CC0, via Wikimedia Commons'),
  ('Kaldi''s Coffee at Clough', 'gt-clough-inside.jpg', 'Thomson200, CC0, via Wikimedia Commons'),
  ('John Lewis Student Center', 'gt-student-center.jpg', 'Disavian, CC BY-SA 3.0, via Wikimedia Commons'),
  ('Dancing Goats Coffee Bar', 'gt-student-center.jpg', 'Disavian, CC BY-SA 3.0, via Wikimedia Commons'),
  ('Scheller College of Business', 'gt-scheller.jpg', 'James Emery, CC BY 2.0, via Wikimedia Commons'),
  ('Kaldi''s Coffee at Tech Square', 'gt-scheller.jpg', 'James Emery, CC BY 2.0, via Wikimedia Commons')
) as v(name, file, credit)
where s.school_id = 'gatech' and s.is_public and s.name = v.name;
