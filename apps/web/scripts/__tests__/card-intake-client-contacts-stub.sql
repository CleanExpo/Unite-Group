-- public.contacts as production has it, for the throwaway proof. The CREATE TABLE itself is cut out of
-- supabase/migrations/20260309000000_nexus_schema.sql by verify-card-intake-client-sql.sh (not retyped here), which also checks the status check
-- is exactly lead/prospect/client/churned/archived. This file adds only what that migration needs around it: the businesses table it
-- references, the `source` column that 20260629990000_contacts_drift_baseline.sql records as added to production out of band, and the
-- founder-only row level security of 20260309000001_rls_policies.sql plus 20260618020000 (force RLS).
create table if not exists public.businesses (id uuid primary key);
