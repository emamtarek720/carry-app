-- Schema fingerprint of public: one md5 per kind; equal on two projects = same schema.
select kind, count(*) n, md5(string_agg(x, '|' order by x)) h from (
  select 'col' kind, table_name||'.'||column_name||':'||data_type||':'||coalesce(column_default,'')||':'||is_nullable x
    from information_schema.columns where table_schema = 'public'
  union all select 'con', conrelid::regclass||':'||conname||':'||pg_get_constraintdef(oid)
    from pg_constraint where connamespace = 'public'::regnamespace
  union all select 'idx', indexdef from pg_indexes where schemaname = 'public'
  union all select 'fn', p.proname||':'||md5(pg_get_functiondef(p.oid))||':'||coalesce(array_to_string(p.proacl,','),'')
    from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all select 'trg', tgrelid::regclass||':'||pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'auth.%' and tgrelid::regclass::text not like 'storage.%' and tgrelid::regclass::text not like 'realtime.%'
  union all select 'pol', tablename||':'||policyname||':'||cmd||':'||coalesce(qual,'')||':'||coalesce(with_check,'')
    from pg_policies where schemaname = 'public'
  union all select 'rls', relname||':'||relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
) s group by kind order by kind;
