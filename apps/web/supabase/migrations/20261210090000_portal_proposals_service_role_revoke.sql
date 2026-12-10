-- UNI-3828 follow-up: take the platform default grants back from service_role on the client proposal tables.
-- FOUNDER-GATED, like 20261209090000_portal_proposals.sql: validate on a Supabase database branch, never apply to prod
-- directly. Safe to run whether or not that migration has been applied already, and safe to run twice.
--
-- A Supabase project's default privileges give every new public table and function that postgres creates to anon,
-- authenticated and service_role in full. 20261209090000 revoked tables from public, anon and authenticated only, so
-- service_role kept INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER on both tables, which made its column
-- grants meaningless, and kept EXECUTE on the five proposal functions. This takes all of that back and re-states the
-- intended service_role rights: SELECT on both tables, plus the named insert and update columns on portal_proposals.
-- Accepted rows stay immutable: no table may be deleted from or truncated by an API role, and history is append-only.
-- Proven by scripts/portal-proposal-db-proof.sh on a throwaway database that models the platform defaults.

revoke all on table public.portal_proposals, public.portal_proposal_events from service_role;
grant select on table public.portal_proposals, public.portal_proposal_events to service_role;
grant insert (tenant_slug, slug, founder_id, scope, presentation, valid_until, schema_version)
  on table public.portal_proposals to service_role;
grant update (scope, presentation, valid_until, schema_version, status, sow_url, sow_recorded_at, first_invoice_ref,
  first_invoice_recorded_at, updated_at) on table public.portal_proposals to service_role;

revoke all on function public.portal_accept_proposal(uuid, integer, text, text) from service_role;
revoke all on function public.portal_mark_proposal_viewed(uuid) from service_role;
revoke all on function public.portal_proposals_guard(), public.portal_proposals_log(),
  public.portal_proposal_events_append_only() from service_role;
