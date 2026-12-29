// Temporary (screenshots): saved public rows for one ZIP code in Texas and one in Arizona.
const people = [
  ['ted-cruz', 'Ted Cruz', 'upper', 'tx', null, 'REP', '2025-01-03', '2031-01-03'],
  ['john-cornyn', 'John Cornyn', 'upper', 'tx', null, 'REP', '2021-01-03', '2027-01-03'],
  ['lizzie-fletcher', 'Lizzie Fletcher', 'lower', 'tx', '07', 'DEM', '2025-01-03', '2027-01-03'],
  ['christian-menefee', 'Christian D. Menefee', 'lower', 'tx', '18', 'DEM', '2026-02-02', '2027-01-03'],
  ['ruben-gallego', 'Ruben Gallego', 'upper', 'az', null, 'DEM', '2025-01-03', '2031-01-03'],
  ['mark-kelly', 'Mark Kelly', 'upper', 'az', null, 'DEM', '2023-01-03', '2029-01-03'],
  ['yassamin-ansari', 'Yassamin Ansari', 'lower', 'az', '03', 'DEM', '2025-01-03', '2027-01-03']
]
const races = [['tx', 'lower', '07', 'house-07'], ['tx', 'lower', '18', 'house-18'], ['tx', 'upper', null, 'senate'], ['az', 'lower', '03', 'house-03']]
const zips = [['77002', 'tx', '18', 0.8726], ['77002', 'tx', '07', 0.1274], ['85003', 'az', '03', 1]]
const URL = 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt'
const q = v => v === null ? 'null' : `'${v}'`
console.log(['begin;',
  ...people.map(([slug, name, chamber, state, district, party, start, end]) => `with p as (insert into public.people (slug, full_name, first_name, last_name) values ('${slug}', '${name}', '${name.split(' ')[0]}', '${name.split(' ').at(-1)}') returning id) insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) select id, 'us', '${chamber}', '${state}', ${q(district)}, '${party}', '${start}', '${end}' from p;`),
  ...races.map(([state, chamber, district, office]) => `insert into public.races (jurisdiction, state, chamber, district, year, election_type, office_slug) values ('us', '${state}', '${chamber}', ${q(district)}, 2026, 'general', '${office}');`),
  ...zips.map(([zcta, state, district, share]) => `insert into public.zcta_districts (congress, zcta, state, district, land_share, as_of, source_url) values (119, '${zcta}', '${state}', '${district}', ${share}, '2024-10-24', '${URL}');`),
  'commit;'].join('\n'))
