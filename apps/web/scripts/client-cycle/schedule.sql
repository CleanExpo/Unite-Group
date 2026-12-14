-- Apply only on the isolated pilot branch with Supabase Cron enabled.
-- The same name updates the existing job if the installer runs twice.
select cron.schedule('private-founder-cycle-v1','*/15 * * * *','select public.cycle_pilot_tick()');
