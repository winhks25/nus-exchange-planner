-- Real university identities with synthetic demo programmes and course mappings.
-- These are NOT verified NUS exchange agreements. See data/demo-universities.json.
-- Additive and repeatable. Run explicitly, never as an automatic production migration.
-- 10 faculties, 50 degrees, 100 universities, 500 NUS modules, 5,950 mappings.
-- Each university maps 10..109 distinct modules. Display names omit demo labels; this remains fictional data.
begin;
set local lock_timeout = '5s';
-- Serialize concurrent runs, including the mapping insert (which has no pair unique key).
select pg_advisory_xact_lock(20261217, 1050100);

create temporary table mock_degrees (
  ordinal integer primary key, faculty text, name text
) on commit drop;
insert into mock_degrees values
(0, 'Computing', 'Computer Science (Honours)'),
(1, 'Computing', 'Information Systems (Honours)'),
(2, 'Computing', 'Business Analytics (Honours)'),
(3, 'Computing', 'Information Security (Honours)'),
(4, 'Computing', 'Artificial Intelligence (Honours)'),
(5, 'Engineering', 'Mechanical Engineering (Honours)'),
(6, 'Engineering', 'Electrical Engineering (Honours)'),
(7, 'Engineering', 'Civil Engineering (Honours)'),
(8, 'Engineering', 'Chemical Engineering (Honours)'),
(9, 'Engineering', 'Biomedical Engineering (Honours)'),
(10, 'Science', 'Mathematics (Honours)'),
(11, 'Science', 'Physics (Honours)'),
(12, 'Science', 'Chemistry (Honours)'),
(13, 'Science', 'Life Sciences (Honours)'),
(14, 'Science', 'Statistics (Honours)'),
(15, 'Arts and Social Sciences', 'Economics (Honours)'),
(16, 'Arts and Social Sciences', 'Psychology (Honours)'),
(17, 'Arts and Social Sciences', 'Sociology (Honours)'),
(18, 'Arts and Social Sciences', 'Political Science (Honours)'),
(19, 'Arts and Social Sciences', 'Geography (Honours)'),
(20, 'Business', 'Business Administration (Honours)'),
(21, 'Business', 'Accountancy (Honours)'),
(22, 'Business', 'Finance (Honours)'),
(23, 'Business', 'Marketing (Honours)'),
(24, 'Business', 'Supply Chain Management (Honours)'),
(25, 'Design and Environment', 'Architecture (Honours)'),
(26, 'Design and Environment', 'Industrial Design (Honours)'),
(27, 'Design and Environment', 'Landscape Architecture (Honours)'),
(28, 'Design and Environment', 'Urban Planning (Honours)'),
(29, 'Design and Environment', 'Real Estate (Honours)'),
(30, 'Law', 'Law (Honours)'),
(31, 'Law', 'Business Law (Honours)'),
(32, 'Law', 'International Law (Honours)'),
(33, 'Law', 'Environmental Law (Honours)'),
(34, 'Law', 'Legal Studies (Honours)'),
(35, 'Medicine and Health', 'Medicine (Honours)'),
(36, 'Medicine and Health', 'Nursing (Honours)'),
(37, 'Medicine and Health', 'Public Health (Honours)'),
(38, 'Medicine and Health', 'Pharmacy (Honours)'),
(39, 'Medicine and Health', 'Nutrition (Honours)'),
(40, 'Music and Performing Arts', 'Music Performance (Honours)'),
(41, 'Music and Performing Arts', 'Composition (Honours)'),
(42, 'Music and Performing Arts', 'Music Education (Honours)'),
(43, 'Music and Performing Arts', 'Theatre Studies (Honours)'),
(44, 'Music and Performing Arts', 'Dance Studies (Honours)'),
(45, 'Interdisciplinary Studies', 'Environmental Studies (Honours)'),
(46, 'Interdisciplinary Studies', 'Data Science (Honours)'),
(47, 'Interdisciplinary Studies', 'Global Studies (Honours)'),
(48, 'Interdisciplinary Studies', 'Digital Humanities (Honours)'),
(49, 'Interdisciplinary Studies', 'Sustainability Studies (Honours)');

create temporary table mock_universities (
  ordinal integer primary key, continent text, country text, city text, name text, website text
) on commit drop;
insert into mock_universities values
(0, 'Asia', 'Japan', 'Tokyo', 'The University of Tokyo', 'https://u-tokyo.ac.jp/'),
(1, 'Asia', 'Japan', 'Kyoto', 'Doshisha University', 'https://doshisha.ac.jp/'),
(2, 'Asia', 'South Korea', 'Seoul', 'Seoul National University', 'https://snu.ac.kr/'),
(3, 'Asia', 'South Korea', 'Busan', 'Pusan National University', 'https://pusan.ac.kr/'),
(4, 'Asia', 'China', 'Beijing', 'Peking University', 'https://pku.edu.cn/'),
(5, 'Asia', 'China', 'Shanghai', 'Fudan University', 'https://fudan.edu.cn/'),
(6, 'Asia', 'Taiwan', 'Taipei', 'National Taiwan University', 'https://ntu.edu.tw/'),
(7, 'Asia', 'Taiwan', 'Kaohsiung', 'National Sun Yat-sen University', 'https://nsysu.edu.tw/'),
(8, 'Asia', 'India', 'Mumbai', 'Indian Institute of Technology Bombay', 'https://iitb.ac.in/'),
(9, 'Asia', 'India', 'Bengaluru', 'Indian Institute of Science', 'https://iisc.ac.in/'),
(10, 'Asia', 'Thailand', 'Bangkok', 'Chulalongkorn University', 'https://chula.ac.th/'),
(11, 'Asia', 'Thailand', 'Chiang Mai', 'Chiang Mai University', 'https://cmu.ac.th/'),
(12, 'Asia', 'Malaysia', 'Kuala Lumpur', 'Universiti Malaya', 'https://um.edu.my/'),
(13, 'Asia', 'Malaysia', 'George Town', 'Universiti Sains Malaysia', 'https://usm.my/'),
(14, 'Asia', 'Indonesia', 'Depok', 'Universitas Indonesia', 'https://ui.ac.id/'),
(15, 'Asia', 'Indonesia', 'Bandung', 'Institut Teknologi Bandung', 'https://itb.ac.id/'),
(16, 'Asia', 'Vietnam', 'Hanoi', 'Hanoi University of Science and Technology', 'https://hust.edu.vn/'),
(17, 'Asia', 'Vietnam', 'Ho Chi Minh City', 'Vietnam National University, Ho Chi Minh City', 'https://vnuhcm.edu.vn/'),
(18, 'Asia', 'Philippines', 'Manila', 'University of the Philippines Manila', 'https://upm.edu.ph/'),
(19, 'Asia', 'Philippines', 'Cebu City', 'University of San Carlos', 'https://usc.edu.ph/'),
(20, 'Europe', 'United Kingdom', 'London', 'Imperial College London', 'https://imperial.ac.uk/'),
(21, 'Europe', 'United Kingdom', 'Edinburgh', 'The University of Edinburgh', 'https://ed.ac.uk/'),
(22, 'Europe', 'France', 'Paris', 'Sorbonne University', 'https://sorbonne-universite.fr/'),
(23, 'Europe', 'France', 'Villeurbanne', 'Claude Bernard University Lyon 1', 'https://univ-lyon1.fr/'),
(24, 'Europe', 'Germany', 'Berlin', 'Humboldt University of Berlin', 'https://hu-berlin.de/'),
(25, 'Europe', 'Germany', 'Munich', 'Technical University of Munich', 'https://tum.de/'),
(26, 'Europe', 'Italy', 'Rome', 'Sapienza University of Rome', 'https://uniroma1.it/'),
(27, 'Europe', 'Italy', 'Milan', 'Politecnico di Milano', 'https://polimi.it/'),
(28, 'Europe', 'Spain', 'Madrid', 'Complutense University of Madrid', 'https://ucm.es/'),
(29, 'Europe', 'Spain', 'Barcelona', 'University of Barcelona', 'https://ub.edu/'),
(30, 'Europe', 'Netherlands', 'Amsterdam', 'University of Amsterdam', 'https://uva.nl/'),
(31, 'Europe', 'Netherlands', 'Delft', 'Delft University of Technology', 'https://tudelft.nl/'),
(32, 'Europe', 'Sweden', 'Stockholm', 'Stockholm University', 'https://su.se/'),
(33, 'Europe', 'Sweden', 'Lund', 'Lund University', 'https://lu.se/'),
(34, 'Europe', 'Norway', 'Oslo', 'University of Oslo', 'https://uio.no/'),
(35, 'Europe', 'Norway', 'Bergen', 'University of Bergen', 'https://uib.no/'),
(36, 'Europe', 'Denmark', 'Copenhagen', 'University of Copenhagen', 'https://ku.dk/'),
(37, 'Europe', 'Denmark', 'Aarhus', 'Aarhus University', 'https://au.dk/'),
(38, 'Europe', 'Finland', 'Helsinki', 'University of Helsinki', 'https://helsinki.fi/'),
(39, 'Europe', 'Finland', 'Turku', 'University of Turku', 'https://utu.fi/'),
(40, 'Europe', 'Switzerland', 'Zurich', 'ETH Zurich', 'https://ethz.ch/'),
(41, 'Europe', 'Switzerland', 'Geneva', 'University of Geneva', 'https://unige.ch/'),
(42, 'Europe', 'Austria', 'Vienna', 'University of Vienna', 'https://univie.ac.at/'),
(43, 'Europe', 'Austria', 'Graz', 'University of Graz', 'https://uni-graz.at/'),
(44, 'Europe', 'Portugal', 'Lisbon', 'University of Lisbon', 'https://ulisboa.pt/'),
(45, 'Europe', 'Portugal', 'Porto', 'University of Porto', 'https://up.pt/'),
(46, 'Europe', 'Poland', 'Warsaw', 'University of Warsaw', 'https://uw.edu.pl/'),
(47, 'Europe', 'Poland', 'Krakow', 'Jagiellonian University', 'https://uj.edu.pl/'),
(48, 'North America', 'United States', 'Boston', 'Boston University', 'https://bu.edu/'),
(49, 'North America', 'United States', 'Seattle', 'University of Washington', 'https://washington.edu/'),
(50, 'North America', 'Canada', 'Toronto', 'Toronto Metropolitan University', 'https://torontomu.ca/'),
(51, 'North America', 'Canada', 'Vancouver', 'The University of British Columbia', 'https://ubc.ca/'),
(52, 'North America', 'Mexico', 'Mexico City', 'National Autonomous University of Mexico', 'https://unam.mx/'),
(53, 'North America', 'Mexico', 'Monterrey', 'Tecnologico de Monterrey', 'https://tec.mx/'),
(54, 'North America', 'Costa Rica', 'San Pedro', 'University of Costa Rica', 'https://ucr.ac.cr/'),
(55, 'North America', 'Costa Rica', 'Cartago', 'Costa Rica Institute of Technology', 'https://tec.ac.cr/'),
(56, 'North America', 'Jamaica', 'Kingston', 'University of the West Indies, Mona', 'https://mona.uwi.edu/'),
(57, 'North America', 'Jamaica', 'Mandeville', 'Northern Caribbean University', 'https://ncu.edu.jm/'),
(58, 'North America', 'Panama', 'Panama City', 'University of Panama', 'https://up.ac.pa/'),
(59, 'North America', 'Panama', 'David', 'Autonomous University of Chiriqui', 'https://unachi.ac.pa/'),
(60, 'South America', 'Brazil', 'Sao Paulo', 'University of Sao Paulo', 'https://usp.br/'),
(61, 'South America', 'Brazil', 'Rio de Janeiro', 'Federal University of Rio de Janeiro', 'https://ufrj.br/'),
(62, 'South America', 'Argentina', 'Buenos Aires', 'University of Buenos Aires', 'https://uba.ar/'),
(63, 'South America', 'Argentina', 'Cordoba', 'National University of Cordoba', 'https://unc.edu.ar/'),
(64, 'South America', 'Chile', 'Santiago', 'University of Chile', 'https://uchile.cl/'),
(65, 'South America', 'Chile', 'Valparaiso', 'Pontifical Catholic University of Valparaiso', 'https://pucv.cl/'),
(66, 'South America', 'Colombia', 'Bogota', 'National University of Colombia', 'https://unal.edu.co/'),
(67, 'South America', 'Colombia', 'Medellin', 'University of Antioquia', 'https://udea.edu.co/'),
(68, 'South America', 'Peru', 'Lima', 'National University of San Marcos', 'https://unmsm.edu.pe/'),
(69, 'South America', 'Peru', 'Arequipa', 'National University of San Agustin', 'https://unsa.edu.pe/'),
(70, 'South America', 'Ecuador', 'Quito', 'Central University of Ecuador', 'https://uce.edu.ec/'),
(71, 'South America', 'Ecuador', 'Guayaquil', 'University of Guayaquil', 'https://ug.edu.ec/'),
(72, 'Africa', 'South Africa', 'Cape Town', 'University of Cape Town', 'https://uct.ac.za/'),
(73, 'Africa', 'South Africa', 'Johannesburg', 'University of the Witwatersrand', 'https://wits.ac.za/'),
(74, 'Africa', 'Egypt', 'Giza', 'Cairo University', 'https://cu.edu.eg/'),
(75, 'Africa', 'Egypt', 'Alexandria', 'Alexandria University', 'https://alexu.edu.eg/'),
(76, 'Africa', 'Morocco', 'Rabat', 'Mohammed V University', 'https://um5.ac.ma/'),
(77, 'Africa', 'Morocco', 'Casablanca', 'Hassan II University of Casablanca', 'https://univh2c.ma/'),
(78, 'Africa', 'Kenya', 'Nairobi', 'University of Nairobi', 'https://uonbi.ac.ke/'),
(79, 'Africa', 'Kenya', 'Mombasa', 'Technical University of Mombasa', 'https://tum.ac.ke/'),
(80, 'Africa', 'Ghana', 'Legon', 'University of Ghana', 'https://ug.edu.gh/'),
(81, 'Africa', 'Ghana', 'Kumasi', 'Kwame Nkrumah University of Science and Technology', 'https://knust.edu.gh/'),
(82, 'Africa', 'Nigeria', 'Lagos', 'University of Lagos', 'https://unilag.edu.ng/'),
(83, 'Africa', 'Nigeria', 'Abuja', 'University of Abuja', 'https://uniabuja.edu.ng/'),
(84, 'Africa', 'Tunisia', 'Tunis', 'University of Tunis', 'https://utunis.rnu.tn/'),
(85, 'Africa', 'Tunisia', 'Sfax', 'University of Sfax', 'https://uss.rnu.tn/'),
(86, 'Africa', 'Tanzania', 'Dar es Salaam', 'University of Dar es Salaam', 'https://udsm.ac.tz/'),
(87, 'Africa', 'Tanzania', 'Arusha', 'Nelson Mandela African Institution of Science and Technology', 'https://nm-aist.ac.tz/'),
(88, 'Oceania', 'Australia', 'Sydney', 'The University of Sydney', 'https://sydney.edu.au/'),
(89, 'Oceania', 'Australia', 'Melbourne', 'The University of Melbourne', 'https://unimelb.edu.au/'),
(90, 'Oceania', 'New Zealand', 'Auckland', 'University of Auckland', 'https://auckland.ac.nz/'),
(91, 'Oceania', 'New Zealand', 'Wellington', 'Victoria University of Wellington', 'https://wgtn.ac.nz/'),
(92, 'Oceania', 'Fiji', 'Suva', 'The University of the South Pacific', 'https://usp.ac.fj/'),
(93, 'Oceania', 'Fiji', 'Nasinu', 'Fiji National University', 'https://fnu.ac.fj/'),
(94, 'Oceania', 'Papua New Guinea', 'Port Moresby', 'University of Papua New Guinea', 'https://upng.ac.pg/'),
(95, 'Oceania', 'Papua New Guinea', 'Lae', 'Papua New Guinea University of Technology', 'https://unitech.ac.pg/'),
(96, 'Oceania', 'Samoa', 'Apia', 'National University of Samoa', 'https://nus.edu.ws/'),
(97, 'Oceania', 'Samoa', 'Apia', 'Oceania University of Medicine', 'https://oum.edu.ws/'),
(98, 'Oceania', 'Tonga', 'Nuku''alofa', 'Tonga National University', 'https://tnu.edu.to/'),
(99, 'Oceania', 'Tonga', 'Nuku''alofa', 'Christ''s University in Pacific', 'https://cup.edu.to/');

insert into public.faculties (name)
select distinct faculty from mock_degrees
on conflict (name) do nothing;

insert into public.degrees (name, faculty, full_title)
select name, faculty, name from mock_degrees
on conflict (name) do nothing;

insert into public.degree_faculties (degree_id, faculty_id)
select d.id, f.id from mock_degrees md
join public.degrees d on d.name = md.name
join public.faculties f on f.name = md.faculty
on conflict do nothing;

create temporary table mock_modules on commit drop as
select md.ordinal as degree_ordinal, module_index,
       'MCK' || (1000 + md.ordinal * 10 + module_index)::text as code,
       md.name || ' / ' || (array[
         'Foundations', 'Methods', 'Theory', 'Practice', 'Research',
         'Analysis', 'Applications', 'Systems', 'Seminar', 'Project'
       ])[module_index + 1] as name,
       md.faculty, md.name as degree_name
from mock_degrees md cross join generate_series(0, 9) as module_index;

-- Support both the historical local migrations and the simplified hosted schema.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'nus_modules'
               and column_name = 'offering_faculty') then
    insert into public.nus_modules (code, name, offering_faculty, faculty_id, verified_units)
    select m.code, m.name, m.faculty, f.id, 4
    from mock_modules m join public.faculties f on f.name = m.faculty
    on conflict (code) do nothing;
  else
    insert into public.nus_modules (code, name, faculty, faculty_id, units)
    select m.code, m.name, m.faculty, f.id, 4
    from mock_modules m join public.faculties f on f.name = m.faculty
    on conflict (code) do nothing;
  end if;
end $$;

insert into public.degree_modules (degree_id, module_code, requirement_type)
select d.id, m.code, case when module_index < 6 then 'core' else 'elective' end
from mock_modules m join public.degrees d on d.name = m.degree_name
on conflict do nothing;

insert into public.partner_universities (name, country, city, continent, website)
select name, country, city, continent, website
from mock_universities
on conflict (name) do nothing;

-- Explicit synthetic university-wide availability for all ten mock faculties.
insert into public.faculty_partner_universities (faculty_id, partner_university_id)
select f.id, u.id
from (select distinct faculty from mock_degrees) md
join public.faculties f on f.name = md.faculty
cross join mock_universities mu
join public.partner_universities u
  on u.name = mu.name
on conflict do nothing;

-- Rotate the degree and module selection to vary coverage within every degree,
-- as well as the total per university. Each partner course maps to one NUS course.
create temporary table mock_mappings on commit drop as
select u.id as university_id, m.code as nus_code,
       'MCK' || (2000 + n)::text as partner_code, m.name, m.faculty
from mock_universities mu
join public.partner_universities u
  on u.name = mu.name
cross join lateral generate_series(0, mu.ordinal + 9) as n
join mock_modules m on m.degree_ordinal = (n + mu.ordinal * 7) % 50
  and m.module_index = (n / 50 + mu.ordinal) % 10;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'pu_modules'
               and column_name = 'verified_units') then
    insert into public.pu_modules (code, name, partner_university_id, verified_units)
    select partner_code, name || ' (exchange)', university_id, 4 from mock_mappings
    on conflict (partner_university_id, code) do nothing;
  else
    insert into public.pu_modules (code, name, partner_university_id, pu_units)
    select partner_code, name || ' (exchange)', university_id, 4 from mock_mappings
    on conflict (partner_university_id, code) do nothing;
  end if;
end $$;

insert into public.module_mappings (nus_module_code, pu_module_id)
select m.nus_code, p.id
from mock_mappings m
join public.pu_modules p on p.partner_university_id = m.university_id
  and p.code = m.partner_code
where not exists (
  select 1 from public.module_mappings mm
  where mm.nus_module_code = m.nus_code and mm.pu_module_id = p.id
);
commit;
