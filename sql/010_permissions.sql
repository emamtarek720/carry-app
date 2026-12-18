-- Per-user permissions, step 1: tables, functions, templates, seed. Policies are NOT changed here (020 does that).
-- Owner always has everything. read_only users can only view, whatever their boxes say.

alter table public.user_roles add column if not exists read_only boolean not null default false;
update public.user_roles set read_only = true where role = 'viewer';

create table public.permission_resources (
  resource text primary key,
  label text not null,
  actions text[] not null,          -- which of view/add/edit/delete make sense for this page
  display_order integer not null
);
insert into public.permission_resources values
  ('attendance',   'الحضور',             '{view,add,edit,delete}', 1),
  ('production',   'الإنتاج',            '{view,add,edit,delete}', 2),
  ('orders',       'أوامر التصنيع',       '{view,add,edit,delete}', 3),
  ('receipts',     'استلام خامات العميل', '{view,add,edit,delete}', 4),
  ('payments',     'الوارد (دفعات العملاء)', '{view,add,edit,delete}', 5),
  ('expenses',     'الصادر (المصروفات)',  '{view,add,edit,delete}', 6),
  ('deliveries',   'التسليمات',          '{view,add,edit,delete}', 7),
  ('reports',      'التقارير والخزنة وكشوف الحسابات', '{view}', 8),
  ('money_figures','الأجور وأسعار المراحل', '{view}', 9),
  ('workers',      'العمال',             '{view,add,edit,delete}', 10),
  ('departments',  'الأقسام',            '{view,add,edit,delete}', 11),
  ('stages',       'المراحل',            '{view,add,edit,delete}', 12),
  ('models',       'الموديلات',          '{view,add,edit,delete}', 13),
  ('materials',    'اللوازم',            '{view,add,edit,delete}', 14),
  ('clients',      'العملاء',            '{view,add,edit,delete}', 15),
  ('assets',       'الأصول',             '{view,add,edit,delete}', 16);

create table public.user_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  resource text not null references public.permission_resources(resource),
  can_view boolean not null default false,
  can_add boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, resource)
);

create table public.permission_templates (
  role text not null check (role in ('manager','accountant','supervisor','viewer')),
  resource text not null references public.permission_resources(resource),
  can_view boolean not null, can_add boolean not null, can_edit boolean not null, can_delete boolean not null,
  primary key (role, resource)
);
-- Templates = exactly today's role rights (policies v2 + the app's CAN map).
insert into public.permission_templates
select 'manager', resource, true, 'add' = any(actions), 'edit' = any(actions), 'delete' = any(actions) from public.permission_resources;
insert into public.permission_templates
select 'viewer', resource, true, false, false, false from public.permission_resources;
insert into public.permission_templates (role, resource, can_view, can_add, can_edit, can_delete)
select 'accountant', r.resource, true, w, w, w
from public.permission_resources r,
     lateral (select r.resource in ('clients','workers','orders','attendance','deliveries','payments','expenses') as w) x;
insert into public.permission_templates (role, resource, can_view, can_add, can_edit, can_delete)
select 'supervisor', r.resource, true, w, w, false
from public.permission_resources r,
     lateral (select r.resource in ('stages','production','materials','receipts','attendance') as w) x
where r.resource in ('attendance','production','orders','receipts','workers','departments','stages','models','materials','clients');

create table public.permission_audit (
  id bigint generated always as identity primary key,
  changed_by uuid,
  user_id uuid,
  resource text,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

-- has_perm: owner -> true; no role -> false; read_only -> only view; else the user's box.
create or replace function public.has_perm(p_resource text, p_action text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when ur.role is null then false
    when ur.role = 'owner' then true
    when ur.read_only and p_action <> 'view' then false
    else coalesce((
      select case p_action when 'view' then up.can_view when 'add' then up.can_add
                           when 'edit' then up.can_edit when 'delete' then up.can_delete else false end
      from public.user_permissions up where up.user_id = ur.user_id and up.resource = p_resource), false)
  end
  from (select auth.uid() as uid) a left join public.user_roles ur on ur.user_id = a.uid
$$;

-- can_read: a table is readable when the user can view any page that needs it.
create or replace function public.can_read(p_table text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from unnest(case p_table
      when 'production_logs' then array['production','orders','reports']
      when 'attendance'      then array['attendance','production','reports']
      when 'orders'          then array['orders','production','receipts','deliveries','reports']
      when 'receipts'        then array['receipts','orders']
      when 'payments'        then array['payments','reports']
      when 'expenses'        then array['expenses','reports']
      when 'deliveries'      then array['deliveries','reports']
      when 'assets'          then array['assets','reports']
      when 'workers'         then array['workers','attendance','production','orders','reports','expenses']
      when 'stages'          then array['stages','production','orders','reports']
      when 'models'          then array['models','production','orders','receipts','deliveries','materials','stages','reports']
      when 'materials'       then array['materials','orders','receipts']
      when 'clients'         then array['clients','orders','payments','expenses','deliveries','models','reports']
      when 'departments'     then array['departments','workers','stages']
      else array[]::text[] end) r
    where public.has_perm(r, 'view'))
$$;

-- apply_template: replace a user's boxes with a role's template (owner gets no rows: he bypasses).
create or replace function public.apply_template(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and (select role from public.user_roles where user_id = auth.uid()) is distinct from 'owner' then
    raise exception 'الصلاحيات لصاحب المصنع بس';
  end if;
  delete from public.user_permissions where user_id = p_user;
  insert into public.user_permissions (user_id, resource, can_view, can_add, can_edit, can_delete)
  select p_user, resource, can_view, can_add, can_edit, can_delete from public.permission_templates where role = p_role;
  update public.user_roles set read_only = (p_role = 'viewer') where user_id = p_user;
end $$;

create or replace function public.carry_perm_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.permission_audit (changed_by, user_id, resource, before, after)
  values (auth.uid(), coalesce(new.user_id, old.user_id), coalesce(new.resource, old.resource),
          case when tg_op = 'INSERT' then null else to_jsonb(old) - 'updated_at' end,
          case when tg_op = 'DELETE' then null else to_jsonb(new) - 'updated_at' end);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger user_permissions_audit after insert or update or delete on public.user_permissions
  for each row execute function public.carry_perm_audit();

-- the last owner can never be removed or demoted
create or replace function public.carry_protect_last_owner() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role is distinct from 'owner')
     and (select count(*) from public.user_roles where role = 'owner') <= 1 then
    raise exception 'لازم يفضل صاحب مصنع واحد على الأقل';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger user_roles_last_owner before update or delete on public.user_roles
  for each row execute function public.carry_protect_last_owner();

revoke execute on function public.has_perm(text, text), public.can_read(text) from public, anon;
grant execute on function public.has_perm(text, text), public.can_read(text) to authenticated;
revoke execute on function public.apply_template(uuid, text) from public, anon;
grant execute on function public.apply_template(uuid, text) to authenticated;
revoke execute on function public.carry_perm_audit(), public.carry_protect_last_owner() from public, anon, authenticated;

alter table public.permission_resources enable row level security;
alter table public.permission_templates enable row level security;
alter table public.user_permissions enable row level security;
alter table public.permission_audit enable row level security;
create policy read_all on public.permission_resources for select to authenticated using (true);
create policy read_all on public.permission_templates for select to authenticated using (true);
create policy perms_read on public.user_permissions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.app_role()) = 'owner');
create policy perms_owner_insert on public.user_permissions for insert to authenticated with check ((select public.app_role()) = 'owner');
create policy perms_owner_update on public.user_permissions for update to authenticated
  using ((select public.app_role()) = 'owner') with check ((select public.app_role()) = 'owner');
create policy perms_owner_delete on public.user_permissions for delete to authenticated using ((select public.app_role()) = 'owner');
create policy audit_owner_read on public.permission_audit for select to authenticated using ((select public.app_role()) = 'owner');

-- seed every existing non-owner user from his current role
select public.apply_template(user_id, role) from public.user_roles where role <> 'owner';
