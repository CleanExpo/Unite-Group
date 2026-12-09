-- Rollback for 20261209090000_portal_proposals.sql (UNI-3828). FOUNDER-GATED, like the migration.
-- Refuses to run while any proposal has been accepted: an accepted proposal is a client's signed agreement, so export
-- it first (select * from public.portal_proposals where status = 'accepted', plus its events) and decide with Phill.
-- Drops only what the migration created. Proven by scripts/portal-proposal-db-proof.sh on a throwaway database.

do $$
begin
  if to_regclass('public.portal_proposals') is not null
     and exists (select 1 from public.portal_proposals where status = 'accepted') then
    raise exception 'portal_proposals_rollback_refused: accepted proposals exist; export them first';
  end if;
end $$;

drop table if exists public.portal_proposal_events;
drop table if exists public.portal_proposals;
drop function if exists public.portal_accept_proposal(uuid, integer, text, text);
drop function if exists public.portal_mark_proposal_viewed(uuid);
drop function if exists public.portal_proposals_guard();
drop function if exists public.portal_proposals_log();
drop function if exists public.portal_proposal_events_append_only();
