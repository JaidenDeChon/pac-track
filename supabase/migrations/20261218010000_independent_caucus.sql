-- Independents: votes with party is compared with the party they caucus with.

-- Party the member caucuses with, when it differs from `party` (congress-legislators `caucus`).
alter table public.terms add column caucus public.party_code;

-- Party whose majority each vote was compared with.
alter table public.person_vote_stats add column compared_party public.party_code;
-- True when compared_party is the caucus of an independent; shown with an asterisk.
alter table public.person_vote_stats add column by_caucus boolean not null default false;
