-- Per-user permissions, step 3b: the API role loses SELECT on the wage columns.
-- Apply ONLY AFTER the new app (explicit column lists + rate_rows/worker_rates) is live: the old app selects * and breaks.
-- Rollback: 031_rollback.sql (run it BEFORE reverting the app).

revoke select on public.attendance, public.production_logs, public.workers from anon, authenticated;
grant select (id, work_date, worker_id, start_time, end_time, hours, worker_name_snapshot,
              src_version, src_updated_at, legacy_data, imported_at) on public.attendance to authenticated;
grant select (id, work_date, worker_id, stage_id, model_id, model_legacy_text, order_no, start_time, end_time, pieces, rejected, hours,
              worker_name_snapshot, stage_name_snapshot, model_name_snapshot, stage_order_snapshot, stage_price_snapshot,
              src_version, src_updated_at, legacy_data, imported_at) on public.production_logs to authenticated;
grant select (id, code, name, dept, active_status, src_version, src_updated_at, legacy_data, imported_at) on public.workers to authenticated;

