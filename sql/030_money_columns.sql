-- Per-user permissions, step 3: wages are readable only with the money_figures permission.
-- The API role loses SELECT on the wage columns; the app reads them through rate_rows / worker_rates.
-- INSERT/UPDATE privileges are untouched (the server triggers fill the snapshots anyway).

revoke select on public.attendance, public.production_logs, public.workers from anon, authenticated;
grant select (id, work_date, worker_id, start_time, end_time, hours, worker_name_snapshot,
              src_version, src_updated_at, legacy_data, imported_at) on public.attendance to authenticated;
grant select (id, work_date, worker_id, stage_id, model_id, model_legacy_text, order_no, start_time, end_time, pieces, rejected, hours,
              worker_name_snapshot, stage_name_snapshot, model_name_snapshot, stage_order_snapshot, stage_price_snapshot,
              src_version, src_updated_at, legacy_data, imported_at) on public.production_logs to authenticated;
grant select (id, code, name, dept, active_status, src_version, src_updated_at, legacy_data, imported_at) on public.workers to authenticated;

-- hourly rate of each attendance / production row (optionally in a date range); empty without money_figures
create or replace function public.rate_rows(p_table text, p_from date default null, p_to date default null)
returns table (id text, rate numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_perm('money_figures', 'view') then return; end if;
  if p_table = 'attendance' and public.can_read('attendance') then
    return query select a.id, a.hourly_rate_snapshot from public.attendance a
      where (p_from is null or a.work_date >= p_from) and (p_to is null or a.work_date <= p_to);
  elsif p_table = 'production_logs' and public.can_read('production_logs') then
    return query select l.id, l.hourly_rate_snapshot from public.production_logs l
      where (p_from is null or l.work_date >= p_from) and (p_to is null or l.work_date <= p_to);
  end if;
end $$;

-- workers' hourly rates: for money_figures, or for whoever may edit workers (he types the rate)
create or replace function public.worker_rates()
returns table (id text, hourly_rate numeric)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.hourly_rate from public.workers w
  where public.has_perm('money_figures', 'view') or public.has_perm('workers', 'edit')
$$;

revoke execute on function public.rate_rows(text, date, date), public.worker_rates() from public, anon;
grant execute on function public.rate_rows(text, date, date), public.worker_rates() to authenticated;
