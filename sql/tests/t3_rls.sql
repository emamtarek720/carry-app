-- Task 3 test: real RLS as role authenticated. Returns failed checks + CHECKS=n. Rolled back.
begin;
create temp table t3(name text, ok boolean) on commit drop;
grant all on t3 to authenticated;
create or replace function pg_temp.as_user(email text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users u where u.email = as_user.email), 'role', 'authenticated')::text, true); end $$;

-- supervisor: reads logs, cannot add payments, sees no payments
select pg_temp.as_user('supervisor@carry.test');
set local role authenticated;
insert into t3 values ('supervisor reads production_logs', (select count(*) from public.production_logs) > 0);
insert into t3 values ('supervisor sees 0 payments', (select count(*) from public.payments) = 0);
do $$ begin
  begin insert into public.payments(client_id, amount) values ('naseeg-x', 1); insert into t3 values ('supervisor add payment blocked', false);
  exception when others then insert into t3 values ('supervisor add payment blocked', true); end;
end $$;
reset role;

-- viewer: update changes nothing
select pg_temp.as_user('viewer@carry.test');
set local role authenticated;
with u as (update public.orders set notes = 'x' returning 1) insert into t3 select 'viewer update orders = 0 rows', count(*) = 0 from u;
insert into t3 values ('viewer reads payments', (select count(*) from public.payments) > 0);
reset role;

-- custom user: manager narrowed to orders.view only -> order data readable (dependencies), money and edits not
delete from public.user_permissions where user_id = (select id from auth.users where email = 'manager@carry.test');
insert into public.user_permissions(user_id, resource, can_view) values ((select id from auth.users where email = 'manager@carry.test'), 'orders', true);
select pg_temp.as_user('manager@carry.test');
set local role authenticated;
insert into t3 values ('orders-only reads production_logs', (select count(*) from public.production_logs) > 0);
insert into t3 values ('orders-only reads stages', (select count(*) from public.stages) > 0);
insert into t3 values ('orders-only sees 0 payments', (select count(*) from public.payments) = 0);
insert into t3 values ('orders-only sees 0 attendance', (select count(*) from public.attendance) = 0);
with u as (update public.orders set notes = 'x' returning 1) insert into t3 select 'orders-only update = 0 rows', count(*) = 0 from u;
reset role;

-- owner: full
select pg_temp.as_user('emamtarek720@gmail.com');
set local role authenticated;
with u as (update public.orders set notes = notes returning 1) insert into t3 select 'owner update orders', count(*) = 6 from u;
insert into t3 values ('owner reads payments', (select count(*) from public.payments) = 10);
reset role;

select name from t3 where not coalesce(ok, false) union all select 'CHECKS=' || count(*) from t3;
rollback;
