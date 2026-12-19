-- Doubts about a link between an outside ID (such as an FEC candidate ID) and
-- a person. The link stays in place; the doubt is recorded beside it so the
-- person's page can say what is uncertain, and an admin can settle it.
--
-- reason
--   party_differs            the filing lists another major party than the
--                            person's other records (a possible namesake)
--   listed_on_thin_evidence  joined from the hand-checked list on limited evidence
--
-- note is the reader-facing sentence, in neutral terms. Ingest writes and
-- refreshes open doubts; an admin sets status to 'confirmed' (the link is
-- right) or 'wrong' (the link should be split), and ingest leaves those alone.
create table public.link_doubts (
  scheme text not null,
  value text not null,
  person_id uuid not null references public.people (id) on delete cascade,
  reason text not null check (reason in ('party_differs', 'listed_on_thin_evidence')),
  note text not null check (note <> ''),
  source text not null,
  as_of date not null,
  status text not null default 'open' check (status in ('open', 'confirmed', 'wrong')),
  reviewed_by uuid,
  reviewed_on date,
  primary key (scheme, value, reason),
  foreign key (scheme, value) references public.person_ids (scheme, value) on delete cascade on update cascade
);
create index link_doubts_person_idx on public.link_doubts (person_id);

comment on table public.link_doubts is
  'Doubts about an ID-to-person link, shown on the person''s page until an admin settles them.';
comment on column public.link_doubts.note is
  'Reader-facing sentence saying what is uncertain about the link, in neutral terms.';

alter table public.link_doubts enable row level security;
grant select on public.link_doubts to anon, authenticated;
grant update on public.link_doubts to authenticated;
create policy "public read" on public.link_doubts for select to anon, authenticated using (true);
create policy "admin update" on public.link_doubts for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
