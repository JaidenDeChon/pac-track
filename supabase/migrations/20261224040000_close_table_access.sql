-- Puts access to older tables back to what their migrations describe.
--
-- Supabase grants every new table and view in public to anon and authenticated
-- in full. The initial schema revoked that for the tables it made; these came
-- later and granted their access on top of the default instead. Row-level
-- security still decided which rows were reachable, but it does not limit
-- columns: the evidence and admin notes on merged donor pairs could be read with
-- the public key, and a report of a bad merge could be sent with its review
-- fields already filled in. Nothing the site reads changes.

revoke all on
  public.link_doubts, public.donor_matches, public.donor_canonical, public.donor_match_events,
  public.donor_match_reports, public.zcta_districts, public.district_plan_changes,
  public.donor_entities, public.recipient_donor_entity_totals, public.donor_match_review, public.ingest_freshness
from anon, authenticated;

grant select on
  public.link_doubts, public.donor_canonical, public.zcta_districts, public.district_plan_changes,
  public.donor_entities, public.recipient_donor_entity_totals, public.ingest_freshness
to anon, authenticated;
grant update on public.link_doubts to authenticated;

-- 20261220010000_donor_matches.sql, Access.
grant select (id, donor_a, donor_b, confidence, method, status, created_at, updated_at)
  on public.donor_matches to anon, authenticated;
grant select (evidence, note, decided_by, decided_at) on public.donor_matches to authenticated;
grant insert (donor_a, donor_b, status, note), update (status, note) on public.donor_matches to authenticated;
grant select on public.donor_match_events, public.donor_match_review to authenticated;
grant insert (match_id, message, contact_email, page_url) on public.donor_match_reports to anon, authenticated;
grant select, update (status, review_note) on public.donor_match_reports to authenticated;

-- New tables and views start closed; a migration grants the access it means to give.
alter default privileges in schema public revoke all on tables from anon, authenticated;
