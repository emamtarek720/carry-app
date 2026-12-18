-- Task 4 test: wage columns. Returns failed checks + CHECKS=n. Rolled back.
begin;
create temp table t4(name text, ok boolean) on commit drop;
grant all on t4 to authenticated;
create or replace function pg_temp.as_user(email text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users u where u.email = as_user.email), 'role', 'authenticated')::text, true); end $$;

select pg_temp.as_user('supervisor@carry.test');
set local role authenticated;
do $$ begin
  begin perform hourly_rate_snapshot from public.production_logs limit 1; insert into t4 values ('supervisor wage column denied', false);
  exception when insufficient_privilege then insert into t4 values ('supervisor wage column denied', true); end;
  begin perform hourly_rate from public.workers limit 1; insert into t4 values ('supervisor worker rate denied', false);
  exception when insufficient_privilege then insert into t4 values ('supervisor worker rate denied', true); end;
end $$;
insert into t4 values ('supervisor rate_rows empty', (select count(*) from public.rate_rows('production_logs')) = 0);
insert into t4 values ('supervisor worker_rates empty', (select count(*) from public.worker_rates()) = 0);
insert into t4 values ('supervisor still reads other log columns', (select count(*) from (select id, pieces, stage_price_snapshot from public.production_logs) x) > 0);
reset role;

select pg_temp.as_user('accountant@carry.test');
set local role authenticated;
insert into t4 values ('accountant rate_rows logs', (select count(*) from public.rate_rows('production_logs')) = 14);
insert into t4 values ('accountant rate_rows attendance range', (select count(*) from public.rate_rows('attendance', '2026-12-10', '2026-12-10')) = 1);
insert into t4 values ('accountant worker_rates', (select count(*) from public.worker_rates()) = 47);
-- writes still work (trigger fills the wage snapshot)
with i as (insert into public.attendance(work_date, worker_id, start_time, end_time) values ('2026-12-17', 'tx7pmrzke313ihupq9nj', '08:00', '16:00') returning id)
insert into t4 select 'accountant inserts attendance', count(*) = 1 from i;
reset role;
insert into t4 values ('snapshot filled by trigger', (select hourly_rate_snapshot from public.attendance where work_date = '2026-12-17') = 63);

select name from t4 where not coalesce(ok, false) union all select 'CHECKS=' || count(*) from t4;
rollback;
