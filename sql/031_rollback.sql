-- Rollback of 031: give back table-level SELECT so the old app (select *) works again.
grant select on public.attendance, public.production_logs, public.workers to authenticated;
