-- 마이그레이션 뒤: 실시간(발행 목록의 표만) → NOTIFY
create function public.sim_rt() returns trigger language plpgsql security definer as $$
declare r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end; k jsonb := '{}'; c text;
begin foreach c in array tg_argv loop k := k || jsonb_build_object(c, r -> c); end loop;
  perform pg_notify('sim_rt', jsonb_build_object('t', tg_table_name, 'op', tg_op, 'k', k)::text); return null; end $$;
do $$ declare t record; pk text; begin
  for t in select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' loop
    select string_agg(quote_literal(a.attname), ',') into pk from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = ('public.' || t.tablename)::regclass and i.indisprimary;
    execute format('create trigger zz_sim_rt after insert or update or delete on public.%I for each row execute function public.sim_rt(%s)', t.tablename, pk);
  end loop; end $$;
