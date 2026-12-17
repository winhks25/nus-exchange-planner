-- Restore memberships omitted from the Singapore catalog import.
-- Match reviewed programmes by name because IDs differ between projects.
-- Safe to rerun; future programmes are not automatically assigned a faculty.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

insert into public.faculties (name)
values ('School of Computing')
on conflict (name) do nothing;

update public.degrees
set faculty = 'School of Computing'
where name in (
  'Artificial Intelligence',
  'Business Analytics',
  'Business Artificial Intelligence Systems',
  'Computer Science',
  'Information Systems',
  'Information Security'
) and (faculty is null or btrim(faculty) = '');

insert into public.degree_faculties (degree_id, faculty_id)
select d.id, f.id
from public.degrees d
cross join public.faculties f
where f.name = 'School of Computing'
  and d.name in (
    'Artificial Intelligence',
    'Business Analytics',
    'Business Artificial Intelligence Systems',
    'Computer Science',
    'Information Systems',
    'Information Security'
  )
on conflict (degree_id, faculty_id) do nothing;

commit;
