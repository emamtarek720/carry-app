-- Rollback of 020: back to the v2 role-list policies (identical to live before the change).
do $$
declare t text;
begin
  foreach t in array array['clients','models','workers','stages','production_logs','materials','orders','receipts',
                           'attendance','deliveries','payments','expenses','assets','departments'] loop
    execute format('drop policy if exists read_v3 on public.%I', t);
    execute format('drop policy if exists insert_v3 on public.%I', t);
    execute format('drop policy if exists update_v3 on public.%I', t);
    execute format('drop policy if exists delete_v3 on public.%I', t);
  end loop;
end $$;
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
    execute format('create policy read_v2 on public.%I for select to authenticated using ((select public.app_role()) = any (%L::text[]))', r.tbl, r.rd);
    execute format('create policy insert_v2 on public.%I for insert to authenticated with check ((select public.app_role()) = any (%L::text[]))', r.tbl, r.wr);
    execute format('create policy update_v2 on public.%I for update to authenticated using ((select public.app_role()) = any (%L::text[])) with check ((select public.app_role()) = any (%L::text[]))', r.tbl, r.wr, r.wr);
    execute format('create policy delete_v2 on public.%I for delete to authenticated using ((select public.app_role()) = any (%L::text[]))', r.tbl, del);
  end loop;
end $$;

create policy read_v2 on public.departments for select to authenticated
  using ((select public.app_role()) = any (array['owner','manager','accountant','supervisor','viewer']));
create policy insert_v2 on public.departments for insert to authenticated with check ((select public.app_role()) = any (array['owner','manager']));
create policy update_v2 on public.departments for update to authenticated using ((select public.app_role()) = any (array['owner','manager'])) with check ((select public.app_role()) = any (array['owner','manager']));
create policy delete_v2 on public.departments for delete to authenticated using ((select public.app_role()) = any (array['owner','manager']));
