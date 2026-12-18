-- Per-user permissions, step 3a: wage RPCs. Safe with the old app (adds functions only). Apply BEFORE the new app goes live.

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
