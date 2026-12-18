-- Task 2: old (v2 policy role lists, copied from 000_baseline.sql) vs new (has_perm/can_read)
-- for every role x 14 tables x 4 commands. Returns mismatches + TOTAL (expect TOTAL=280 and nothing else).
begin;
create temp table t2_out(tbl text, cmd text, role text, allowed boolean, now_allowed boolean) on commit drop;
do $$
declare r record; c text; ro text; uid uuid; res text; old_ok boolean; v boolean; del text[];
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
    ('assets',          array['owner','manager','accountant','viewer'],              array['owner','manager']),
    ('departments',     array['owner','manager','accountant','supervisor','viewer'], array['owner','manager'])
  ) as v(tbl, rd, wr) loop
    del := case when r.tbl = 'departments' then r.wr else array(select x from unnest(r.wr) x where x <> 'supervisor') end;
    res := case r.tbl when 'production_logs' then 'production' else r.tbl end;
    foreach ro in array array['owner','manager','accountant','supervisor','viewer'] loop
      select u.id into uid from auth.users u join public.user_roles x on x.user_id = u.id where u.email = ro || '@carry.test';
      perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
      foreach c in array array['select','insert','update','delete'] loop
        old_ok := ro = any (case c when 'select' then r.rd when 'delete' then del else r.wr end);
        v := case c when 'select' then public.can_read(r.tbl)
                    when 'insert' then public.has_perm(res, 'add')
                    when 'update' then public.has_perm(res, 'edit')
                    else public.has_perm(res, 'delete') end;
        insert into t2_out values (r.tbl, c, ro, old_ok, v);
      end loop;
    end loop;
  end loop;
end $$;
select tbl, cmd, role, allowed, now_allowed from t2_out where allowed is distinct from now_allowed
union all select 'TOTAL=' || count(*), '', '', null, null from t2_out;
rollback;
