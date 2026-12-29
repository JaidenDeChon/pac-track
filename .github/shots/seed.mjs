// Temporary (screenshots): a few saved public rows, North Dakota's only House seat and one PAC's gifts. No individual donors.
const PAC = 'a23460f8-e29a-4ffc-a098-2e929f09c141', DONOR = '46ddf1e6-9284-4a0b-a33e-8668691f53a1'
const RACE = '5234d58d-d023-4e7c-af4f-1fe9dc60e3e9'
const people = [
  ['acac5532-730d-4459-a2d5-f1b9c6e999db', 'julie-fedorchak', 'Julie Fedorchak', 'nd', 'at-large', 7500, 3, '2025-09-30', '2026-06-26', '1998957'],
  ['408dd86c-2ce3-49ed-965d-ddf35ec6ed00', 'jack-bergman', 'Jack Bergman', 'mi', '01', 2500, 1, '2026-03-24', '2026-03-24', '1969375'],
  ['52f76eae-25ba-40f4-90df-3d04aadcd545', 'diana-harshbarger', 'Diana Harshbarger', 'tn', '01', 2000, 2, '2025-06-12', '2025-09-30', '1922166'],
  ['1e1887b2-bb22-45d5-a340-f72b03a0ab12', 'michael-guest', 'Michael Guest', 'ms', '03', 1000, 1, '2025-09-30', '2025-09-30', '1922166']
]
const challengers = [['62ef7930-e2e3-4027-909a-1986b1381266', 'trygve-hammer', 'Trygve Hammer', 'DEM'], ['6e08eece-a7e9-49c1-88ee-0b6be67c2e84', 'charles-tuttle', 'Charles Tuttle', 'IND']]
const person = (id, slug, name) => `insert into public.people (id, slug, full_name, first_name, last_name) values ('${id}', '${slug}', '${name}', '${name.split(' ')[0]}', '${name.split(' ').at(-1)}');`
const out = [`begin;`,
  `insert into public.committees (id, fec_id, slug, name, committee_type, designation, org_type, connected_org, state, as_of) values ('${PAC}', 'C00393298', 'herbalife-international-inc-pac', 'HERBALIFE INTERNATIONAL INC. PAC', 'Q', 'B', 'C', 'HERBALIFE INTERNATIONAL INC.', 'dc', '2026-12-29');`,
  `insert into public.donors (id, slug, kind, name, committee_id) values ('${DONOR}', 'herbalife-international-inc-pac', 'committee', 'HERBALIFE INTERNATIONAL INC. PAC', '${PAC}');`,
  `insert into public.races (id, jurisdiction, state, chamber, district, year, election_type, office_slug) values ('${RACE}', 'us', 'nd', 'lower', 'at-large', 2026, 'general', 'house-at-large');`]
for (const [id, slug, name, state, district, direct, count, first, last, filing] of people) {
  out.push(person(id, slug, name),
    `insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values ('${id}', 'us', 'lower', '${state}', '${district}', 'REP', '2025-01-03', '2027-01-03');`,
    `insert into public.recipient_donor_totals (person_id, donor_id, jurisdiction, cycle, direct, direct_count, first_on, last_on, as_of, source_filing_id) values ('${id}', '${DONOR}', 'us', 2026, ${direct}, ${count}, '${first}', '${last}', '2026-12-20', '${filing}');`)
}
out.push(`insert into public.candidacies (race_id, person_id, party, status) values ('${RACE}', '${people[0][0]}', 'REP', 'incumbent');`)
for (const [id, slug, name, party] of challengers) out.push(person(id, slug, name), `insert into public.candidacies (race_id, person_id, party, status) values ('${RACE}', '${id}', '${party}', 'challenger');`)
console.log([...out, 'commit;'].join('\n'))
