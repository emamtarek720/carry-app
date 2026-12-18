-- Per-user permissions, step 2: every data table's policies call has_perm / can_read instead of role lists.
-- One transaction: drop v2, create v3. Rollback: 020_rollback.sql.
do $$
declare t text; res text;
begin
  foreach t in array array['clients','models','workers','stages','production_logs','materials','orders','receipts',
                           'attendance','deliveries','payments','expenses','assets','departments'] loop
    res := case t when 'production_logs' then 'production' else t end;
    execute format('drop policy if exists read_v2 on public.%I', t);
    execute format('drop policy if exists insert_v2 on public.%I', t);
    execute format('drop policy if exists update_v2 on public.%I', t);
    execute format('drop policy if exists delete_v2 on public.%I', t);
    execute format('create policy read_v3 on public.%I for select to authenticated using ((select public.can_read(%L)))', t, t);
    execute format('create policy insert_v3 on public.%I for insert to authenticated with check ((select public.has_perm(%L, ''add'')))', t, res);
    execute format('create policy update_v3 on public.%I for update to authenticated using ((select public.has_perm(%L, ''edit''))) with check ((select public.has_perm(%L, ''edit'')))', t, res, res);
    execute format('create policy delete_v3 on public.%I for delete to authenticated using ((select public.has_perm(%L, ''delete'')))', t, res);
  end loop;
end $$;
