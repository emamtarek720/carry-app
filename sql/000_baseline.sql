-- CARRY baseline: the live schema of carry-test as of 2026-12-18 (migrations 20261208125519 .. 20261214171338 folded into their final state).
-- Used to build the staging project. Not applied to carry-test.

create table public.departments (
  name          text primary key check (btrim(name) <> ''),
  display_order integer not null default 0,
  created_at    timestamptz not null default now(),
  id            text not null unique default replace(gen_random_uuid()::text, '-', '')
);

create table public.clients (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  name text not null, phone text, notes text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);

create table public.models (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  code text, name text not null,
  client_id text references public.clients(id), client_legacy_text text,
  price_per_piece numeric(12,2) not null default 0,
  zipper_color text check (zipper_color is null or zipper_color in ('أحمر','أسود')),
  image_asset_id text, src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);

create table public.workers (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  code text, name text not null,
  dept text constraint workers_dept_fk references public.departments(name) on update cascade on delete restrict,
  hourly_rate numeric(10,2) not null default 0,
  active_status text check (active_status is null or active_status in ('شغال','متوقف')),
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index workers_dept_idx on public.workers (dept);

create table public.stages (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  display_order integer not null default 0, name text not null,
  dept text constraint stages_dept_fk references public.departments(name) on update cascade on delete restrict,
  price_per_piece numeric(10,2) not null default 0,
  model_id text references public.models(id), model_legacy_text text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now(),
  is_support boolean not null default false
);
create index stages_dept_idx on public.stages (dept);

create table public.production_logs (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  work_date date not null,
  worker_id text not null references public.workers(id),
  stage_id text not null references public.stages(id),
  model_id text references public.models(id), model_legacy_text text, order_no text,
  start_time time not null, end_time time not null,
  pieces numeric(12,2) not null default 0, rejected numeric(12,2) not null default 0,
  hours numeric(6,2), hourly_rate_snapshot numeric(10,2),
  worker_name_snapshot text, stage_name_snapshot text, model_name_snapshot text,
  stage_order_snapshot integer, stage_price_snapshot numeric(10,2),
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index production_logs_work_date_idx on public.production_logs (work_date);
create index production_logs_worker_idx on public.production_logs (worker_id);
create index production_logs_stage_idx on public.production_logs (stage_id);

create table public.deliveries (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  delivery_date date not null default current_date,
  model_id text not null references public.models(id),
  client_id text not null references public.clients(id),
  quantity numeric(12,2) not null check (quantity > 0),
  delivery_note_no text, order_no text, notes text,
  unit_price_snapshot numeric(12,2), amount_snapshot numeric(14,2),
  client_name_snapshot text, model_name_snapshot text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index deliveries_date_idx on public.deliveries (delivery_date);
create index deliveries_client_idx on public.deliveries (client_id);

create table public.payments (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  payment_date date not null default current_date,
  client_id text not null references public.clients(id),
  amount numeric(14,2) not null check (amount > 0),
  method text constraint payments_method_check check (method is null or method in ('نقدي', 'تحويل بنكي', 'شيك', 'أخرى', 'رصيد افتتاحي')),
  reference_no text, notes text, client_name_snapshot text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index payments_date_idx on public.payments (payment_date);
create index payments_client_idx on public.payments (client_id);

create table public.materials (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  model_id text not null references public.models(id),
  name text not null, quantity_per_piece numeric(14,4) not null default 0,
  unit text, notes text, image_asset_id text, model_name_snapshot text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index materials_model_idx on public.materials (model_id);

create table public.orders (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  order_no text not null, order_date date not null default current_date,
  client_id text not null references public.clients(id),
  model_id text not null references public.models(id),
  quantity numeric(12,2) not null check (quantity > 0),
  due_date date,
  status text not null default 'استلام أوردر' constraint orders_status_check check (status in ('استلام أوردر', 'قص', 'تشغيل على المكن', 'تشطيب', 'منتهي', 'ملغي')),
  notes text, client_name_snapshot text, model_name_snapshot text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create unique index orders_order_no_uq on public.orders (lower(order_no));
create index orders_status_idx on public.orders (status);

create table public.receipts (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  order_id text not null references public.orders(id),
  material_id text not null references public.materials(id),
  order_no_snapshot text, material_name_snapshot text, unit_snapshot text,
  quantity numeric(14,4) not null check (quantity > 0),
  receipt_date date not null, notes text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index receipts_order_idx on public.receipts (order_id);

create table public.attendance (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  work_date date not null,
  worker_id text not null references public.workers(id),
  start_time time not null, end_time time not null,
  hours numeric(6,2) not null, hourly_rate_snapshot numeric(12,2) not null,
  worker_name_snapshot text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index attendance_date_idx on public.attendance (work_date);
create index attendance_worker_idx on public.attendance (worker_id);

create table public.expenses (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  expense_date date not null default current_date,
  category text, description text,
  amount numeric(12,2) not null check (amount > 0),
  worker_id text references public.workers(id),
  client_id text references public.clients(id),
  worker_name_snapshot text, client_name_snapshot text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (expense_date);
create index expenses_worker_idx on public.expenses (worker_id) where worker_id is not null;
create index expenses_client_idx on public.expenses (client_id) where client_id is not null;

create table public.assets (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  code text, name text not null, category text, purchase_date date,
  cost numeric(14,2) not null default 0,
  status text check (status is null or status in ('شغال','صيانة','خارج الخدمة','مباع')),
  notes text, image_asset_id text,
  src_version integer, src_updated_at timestamptz,
  legacy_data jsonb not null default '{}'::jsonb, imported_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null constraint user_roles_role_check check (role in ('owner','manager','accountant','supervisor','viewer')),
  created_at timestamptz not null default now()
);

create or replace function public.app_role() returns text
language sql stable security definer set search_path = ''
as $$ select role from public.user_roles where user_id = auth.uid() $$;
revoke execute on function public.app_role() from public, anon;
grant execute on function public.app_role() to authenticated;

create or replace function public.carry_hours(s time, e time) returns numeric
language sql immutable set search_path = ''
as $$ select round((extract(epoch from (e - s)) / 3600.0 + case when e < s then 24 else 0 end)::numeric, 2) $$;

create or replace function public.carry_attendance_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare w record;
begin
  if tg_op = 'INSERT' or new.worker_id is distinct from old.worker_id then
    select name, hourly_rate into w from public.workers where id = new.worker_id;
    if not found then raise exception 'العامل مش موجود'; end if;
    new.worker_name_snapshot := w.name;
    new.hourly_rate_snapshot := w.hourly_rate;
  else
    new.worker_name_snapshot := old.worker_name_snapshot;
    new.hourly_rate_snapshot := old.hourly_rate_snapshot;
  end if;
  new.hours := public.carry_hours(new.start_time, new.end_time);
  if new.hours <= 0 then raise exception 'وقت الانصراف لازم يكون بعد وقت الحضور'; end if;
  return new;
end $$;
create trigger attendance_bi before insert or update on public.attendance for each row execute function public.carry_attendance_bi();

create or replace function public.carry_logs_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare w record; s record; m record;
begin
  if tg_op = 'INSERT' or new.worker_id is distinct from old.worker_id then
    select name, hourly_rate into w from public.workers where id = new.worker_id;
    if not found then raise exception 'العامل مش موجود'; end if;
    new.worker_name_snapshot := w.name;
    new.hourly_rate_snapshot := w.hourly_rate;
  else
    new.worker_name_snapshot := old.worker_name_snapshot;
    new.hourly_rate_snapshot := old.hourly_rate_snapshot;
  end if;
  if tg_op = 'INSERT' or new.stage_id is distinct from old.stage_id then
    select name, display_order, price_per_piece, model_id into s from public.stages where id = new.stage_id;
    if not found then raise exception 'المرحلة مش موجودة'; end if;
    new.stage_name_snapshot  := s.name;
    new.stage_order_snapshot := s.display_order;
    new.stage_price_snapshot := s.price_per_piece;
    if s.model_id is not null then new.model_id := s.model_id; end if;
  else
    new.stage_name_snapshot  := old.stage_name_snapshot;
    new.stage_order_snapshot := old.stage_order_snapshot;
    new.stage_price_snapshot := old.stage_price_snapshot;
  end if;
  if new.model_id is not null then
    select name into m from public.models where id = new.model_id;
    new.model_name_snapshot := m.name;
  end if;
  new.order_no := nullif(btrim(new.order_no), '');
  if new.pieces < 0 or new.rejected < 0 then raise exception 'العدد ميبقاش بالسالب'; end if;
  new.hours := public.carry_hours(new.start_time, new.end_time);
  if new.hours <= 0 then raise exception 'وقت الخروج لازم يكون بعد وقت الدخول'; end if;
  return new;
end $$;
create trigger production_logs_bi before insert or update on public.production_logs for each row execute function public.carry_logs_bi();

create or replace function public.carry_orders_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare mx int; c record; m record;
begin
  if tg_op = 'INSERT' then
    if new.order_no is null or btrim(new.order_no) = '' then
      perform pg_advisory_xact_lock(hashtext('carry_order_no'));
      select coalesce(max((substring(order_no from '(\d+)\s*$'))::int), 0) into mx from public.orders;
      new.order_no := 'MO-' || lpad((mx + 1)::text, 3, '0');
    end if;
    if new.status is null then new.status := 'استلام أوردر'; end if;
  else
    new.order_no := old.order_no;  -- the number never changes after creation
  end if;
  if tg_op = 'INSERT' or new.client_id is distinct from old.client_id then
    select name into c from public.clients where id = new.client_id;
    new.client_name_snapshot := c.name;
  end if;
  if tg_op = 'INSERT' or new.model_id is distinct from old.model_id then
    select name into m from public.models where id = new.model_id;
    new.model_name_snapshot := m.name;
  end if;
  return new;
end $$;
create trigger orders_bi before insert or update on public.orders for each row execute function public.carry_orders_bi();

create or replace function public.carry_receipts_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare o record; mt record;
begin
  select order_no, model_id into o from public.orders where id = new.order_id;
  if not found then raise exception 'أمر التصنيع مش موجود'; end if;
  select name, unit, model_id into mt from public.materials where id = new.material_id;
  if not found then raise exception 'الخامة مش موجودة'; end if;
  if mt.model_id <> o.model_id then raise exception 'الخامة دي مش من لوازم موديل الأمر'; end if;
  new.order_no_snapshot := o.order_no;
  new.material_name_snapshot := mt.name;
  new.unit_snapshot := mt.unit;
  return new;
end $$;
create trigger receipts_bi before insert or update on public.receipts for each row execute function public.carry_receipts_bi();

create or replace function public.carry_deliveries_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare m record; c record;
begin
  if tg_op = 'INSERT' or new.model_id is distinct from old.model_id then
    select name, price_per_piece into m from public.models where id = new.model_id;
    if not found then raise exception 'الموديل مش موجود'; end if;
    new.model_name_snapshot := m.name;
    new.unit_price_snapshot := m.price_per_piece;
  else
    new.model_name_snapshot := old.model_name_snapshot;
    new.unit_price_snapshot := old.unit_price_snapshot;
  end if;
  select name into c from public.clients where id = new.client_id;
  new.client_name_snapshot := c.name;
  new.order_no := nullif(btrim(new.order_no), '');
  new.amount_snapshot := round(new.quantity * coalesce(new.unit_price_snapshot, 0), 2);
  return new;
end $$;
create trigger deliveries_bi before insert or update on public.deliveries for each row execute function public.carry_deliveries_bi();

create or replace function public.carry_payments_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare c record;
begin
  select name into c from public.clients where id = new.client_id;
  new.client_name_snapshot := c.name;
  return new;
end $$;
create trigger payments_bi before insert or update on public.payments for each row execute function public.carry_payments_bi();

create or replace function public.carry_expenses_bi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare w record; c record;
begin
  if new.category in ('تسوية خزنة', 'مسحوبات صاحب المصنع') then
    new.worker_id := null; new.client_id := null;
  end if;
  if new.category = 'سلف عمالة' and new.worker_id is null then raise exception 'اختار العامل اللي واخد السلفة'; end if;
  if new.worker_id is not null then
    new.client_id := null;
    select name into w from public.workers where id = new.worker_id;
    new.worker_name_snapshot := w.name;
  else
    new.worker_name_snapshot := null;
  end if;
  if new.client_id is not null then
    select name into c from public.clients where id = new.client_id;
    new.client_name_snapshot := c.name;
  else
    new.client_name_snapshot := null;
  end if;
  return new;
end $$;
create trigger expenses_bi before insert or update on public.expenses for each row execute function public.carry_expenses_bi();

create or replace function public.carry_stages_order() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.dept = 'بنك' then new.is_support := true; end if;
    if new.display_order > 0 then
      update public.stages set display_order = display_order + 1
       where model_id is not distinct from new.model_id and display_order >= new.display_order;
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.display_order > 0 then
      update public.stages set display_order = display_order - 1
       where model_id is not distinct from old.model_id and display_order > old.display_order and id <> old.id;
    end if;
    return old;
  end if;
  if new.model_id is distinct from old.model_id then
    if old.display_order > 0 then
      update public.stages set display_order = display_order - 1
       where model_id is not distinct from old.model_id and display_order > old.display_order and id <> old.id;
    end if;
    if new.display_order > 0 then
      update public.stages set display_order = display_order + 1
       where model_id is not distinct from new.model_id and display_order >= new.display_order and id <> new.id;
    end if;
  elsif new.display_order <> old.display_order then
    if old.display_order <= 0 then
      update public.stages set display_order = display_order + 1
       where model_id is not distinct from new.model_id and display_order >= new.display_order and id <> new.id;
    elsif new.display_order <= 0 then
      update public.stages set display_order = display_order - 1
       where model_id is not distinct from new.model_id and display_order > old.display_order and id <> new.id;
    elsif new.display_order < old.display_order then
      update public.stages set display_order = display_order + 1
       where model_id is not distinct from new.model_id and display_order >= new.display_order and display_order < old.display_order and id <> new.id;
    else
      update public.stages set display_order = display_order - 1
       where model_id is not distinct from new.model_id and display_order > old.display_order and display_order <= new.display_order and id <> new.id;
    end if;
  end if;
  return new;
end $$;
create trigger stages_order before insert or update or delete on public.stages for each row execute function public.carry_stages_order();

create or replace function public.order_delivered()
returns table (order_no text, qty numeric)
language sql stable security definer set search_path = ''
as $$
  select lower(btrim(d.order_no)) as order_no, sum(d.quantity) as qty
  from public.deliveries d
  where d.order_no is not null and btrim(d.order_no) <> '' and public.app_role() is not null
  group by lower(btrim(d.order_no))
$$;
revoke execute on function public.order_delivered() from public, anon;
grant execute on function public.order_delivered() to authenticated;

revoke execute on function public.carry_attendance_bi(), public.carry_logs_bi(), public.carry_orders_bi(), public.carry_receipts_bi(),
  public.carry_deliveries_bi(), public.carry_payments_bi(), public.carry_expenses_bi(), public.carry_stages_order() from public, anon, authenticated;

-- RLS + v2 policies (identical to live)
alter table public.user_roles enable row level security;
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.app_role()) in ('owner','manager'));
create policy user_roles_owner_insert on public.user_roles for insert to authenticated with check ((select public.app_role()) = 'owner');
create policy user_roles_owner_update on public.user_roles for update to authenticated using ((select public.app_role()) = 'owner') with check ((select public.app_role()) = 'owner');
create policy user_roles_owner_delete on public.user_roles for delete to authenticated using ((select public.app_role()) = 'owner');

do $$
declare r record; del text[];
begin
  for r in select * from (values
    ('clients',         array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','accountant']),
    ('models',          array['owner','manager','accountant','supervisor','viewer'], array['owner','manager']),
    ('workers',         array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','accountant']),
    ('stages',          array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','supervisor']),
    ('production_logs', array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','supervisor']),
    ('materials',       array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','supervisor']),
    ('orders',          array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','accountant']),
    ('receipts',        array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','supervisor']),
    ('attendance',      array['owner','manager','accountant','supervisor','viewer'], array['owner','manager','accountant','supervisor']),
    ('deliveries',      array['owner','manager','accountant','viewer'],              array['owner','manager','accountant']),
    ('payments',        array['owner','manager','accountant','viewer'],              array['owner','manager','accountant']),
    ('expenses',        array['owner','manager','accountant','viewer'],              array['owner','manager','accountant']),
    ('assets',          array['owner','manager','accountant','viewer'],              array['owner','manager'])
  ) as v(tbl, rd, wr) loop
    del := array(select x from unnest(r.wr) x where x <> 'supervisor');
    execute format('alter table public.%I enable row level security', r.tbl);
    execute format('create policy read_v2 on public.%I for select to authenticated using ((select public.app_role()) = any (%L::text[]))', r.tbl, r.rd);
    execute format('create policy insert_v2 on public.%I for insert to authenticated with check ((select public.app_role()) = any (%L::text[]))', r.tbl, r.wr);
    execute format('create policy update_v2 on public.%I for update to authenticated using ((select public.app_role()) = any (%L::text[])) with check ((select public.app_role()) = any (%L::text[]))', r.tbl, r.wr, r.wr);
    execute format('create policy delete_v2 on public.%I for delete to authenticated using ((select public.app_role()) = any (%L::text[]))', r.tbl, del);
  end loop;
end $$;

alter table public.departments enable row level security;
create policy read_v2 on public.departments for select to authenticated
  using ((select public.app_role()) = any (array['owner','manager','accountant','supervisor','viewer']));
create policy insert_v2 on public.departments for insert to authenticated with check ((select public.app_role()) = any (array['owner','manager']));
create policy update_v2 on public.departments for update to authenticated using ((select public.app_role()) = any (array['owner','manager'])) with check ((select public.app_role()) = any (array['owner','manager']));
create policy delete_v2 on public.departments for delete to authenticated using ((select public.app_role()) = any (array['owner','manager']));
