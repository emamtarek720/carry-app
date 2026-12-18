-- Task 1 test: run inside a transaction that is rolled back. Returns rows of failed checks (none = pass).
begin;
create temp table t1_res(name text, ok boolean) on commit drop;
grant all on t1_res to authenticated;
create or replace function pg_temp.as_user(email text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users u where u.email = as_user.email), 'role', 'authenticated')::text, true); end $$;

select pg_temp.as_user('owner@carry.test');
insert into t1_res values ('owner payments.delete', public.has_perm('payments','delete'));
insert into t1_res values ('owner users all', public.has_perm('anything','delete'));
select pg_temp.as_user('accountant@carry.test');
insert into t1_res values ('accountant attendance.delete', public.has_perm('attendance','delete'));
insert into t1_res values ('accountant production.add = false', not public.has_perm('production','add'));
select pg_temp.as_user('supervisor@carry.test');
insert into t1_res values ('supervisor stages.add', public.has_perm('stages','add'));
insert into t1_res values ('supervisor payments.view = false', not public.has_perm('payments','view'));
insert into t1_res values ('supervisor can_read production_logs', public.can_read('production_logs'));
insert into t1_res values ('supervisor can_read assets = false', not public.can_read('assets'));
select pg_temp.as_user('viewer@carry.test');
insert into t1_res values ('viewer expenses.view', public.has_perm('expenses','view'));
update public.user_permissions set can_add = true where user_id = (select id from auth.users where email = 'viewer@carry.test');
insert into t1_res values ('viewer read_only beats ticked add', not public.has_perm('expenses','add'));
-- templates exist for every non-owner role
insert into t1_res select 'template rows ' || r, (select count(*) from public.permission_templates where role = r) > 0 from unnest(array['manager','accountant','supervisor','viewer']) r;
-- audit line written for the update above
insert into t1_res values ('audit written', (select count(*) from public.permission_audit) > 0);
-- non-owner cannot write permissions (RLS)
select pg_temp.as_user('manager@carry.test');
set local role authenticated;
do $$ begin
  begin
    insert into public.user_permissions(user_id, resource, can_view) values ((select auth.uid()), 'payments', true)
      on conflict (user_id, resource) do update set can_delete = true;
    insert into t1_res values ('manager write perms blocked', false);
  exception when others then insert into t1_res values ('manager write perms blocked', true);
  end;
end $$;
-- a user sees only own permission rows
insert into t1_res values ('manager sees own rows only', (select count(distinct user_id) from public.user_permissions) = 1);
reset role;
-- last owner protected: two owners on staging, remove one ok, removing the last fails
do $$ begin
  delete from public.user_roles where user_id = (select id from auth.users where email = 'owner@carry.test');
  begin
    update public.user_roles set role = 'manager' where role = 'owner';
    insert into t1_res values ('last owner protected', false);
  exception when others then insert into t1_res values ('last owner protected', true);
  end;
end $$;
select name from t1_res where not coalesce(ok, false)
union all select 'CHECKS=' || count(*) from t1_res;
rollback;
