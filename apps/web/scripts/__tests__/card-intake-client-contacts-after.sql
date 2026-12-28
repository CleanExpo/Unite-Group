alter table public.contacts add column if not exists source varchar;
alter table public.contacts enable row level security;
alter table public.contacts force row level security;
create policy contacts_select on public.contacts for select using (founder_id = auth.uid());
create policy contacts_insert on public.contacts for insert with check (founder_id = auth.uid());
create policy contacts_update on public.contacts for update using (founder_id = auth.uid()) with check (founder_id = auth.uid());
create policy contacts_delete on public.contacts for delete using (founder_id = auth.uid());
