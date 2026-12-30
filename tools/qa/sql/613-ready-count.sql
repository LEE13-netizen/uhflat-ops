-- 읽기만 · 건수만(호수 · 이름 · 메모 없음). 613 「입실 가능」 규칙 확인용. 화면 규칙의 근사(연장 · 노쇼 · 숨긴 행 보정은 안 함)
with p as (select (now() at time zone 'Asia/Seoul')::date t),
rd as (select o.id::date d, r.key rid, r.value ->> 'stay' stay, o.data -> 'cleanSheet' ->> r.key kind
         from public.ops_docs o, p, jsonb_each(case when jsonb_typeof(o.data -> 'rooms') = 'object' then o.data -> 'rooms' else '{}'::jsonb end) r
        where o.col = 'roomDays' and o.id ~ '^\d{4}-\d\d-\d\d$' and o.id between (p.t - 21)::text and p.t::text and r.key ~ '^(main|annex)-\d{3,4}$'),
sv as (select split_part(o.id, '__', 1)::date d, split_part(o.id, '__', 2) rid,
              (o.data #>> '{co,at}')::numeric co, (o.data #>> '{ci,at}')::numeric ci, (o.data #>> '{start,at}')::numeric st, (o.data #>> '{cleaned,at}')::numeric cl, (o.data #>> '{done,at}')::numeric dn,
              o.data #>> '{done,kind}' dk, case when o.data #>> '{rmChg,live}' = 'true' then (o.data #>> '{rmChg,at}')::numeric end rc, coalesce(jsonb_typeof(o.data -> 'ext'), 'null') <> 'null' ext
         from public.ops_docs o, p where o.col = 'roomSvc' and o.id ~ '^\d{4}-\d\d-\d\d__(main|annex)-\d{3,4}$' and o.id between (p.t - 21)::text and (p.t + 1)::text),
sh as (select distinct c.date d, c.bld || '-' || (x ->> 0) rid from public.settle_clean_day c, p, jsonb_array_elements(case when jsonb_typeof(c.payload -> 'list') = 'array' then c.payload -> 'list' else '[]'::jsonb end) x
        where c.date between p.t - 21 and p.t - 1 and x ->> 6 = '1' and x ->> 2 = '청소' and x ->> 4 not in ('noshow', 'x', 'neg')),
j as (select rd.d, rd.rid, split_part(rd.rid, '-', 1) b, rd.stay, rd.kind, sv.co, sv.ci, sv.rc, sv.ext, sh.rid is not null sheet, (sv.ci is not null or sv.rc is not null) used, sv.dn,
             (sv.dn is not null and (sv.co <= sv.dn or case when coalesce(sv.dk, '') <> '' then sv.dk not in ('재실청소', '전체재실') else sv.co is not null or sv.cl is not null end)) od,
             (sv.st is not null and (sv.dn is null or sv.st > sv.dn or sv.dk not in ('재실청소', '전체재실')) or sv.cl is not null) begun
        from rd left join sv on sv.d = rd.d and sv.rid = rd.rid left join sh on sh.d = rd.d and sh.rid = rd.rid),
rate as (select d, b, count(*) filter (where co is not null and not ext) n, count(*) filter (where co is not null and not ext and coalesce(od, false)) ok from j group by 1, 2),
base as (select x.t, j.rid, j.b, j.stay, j.kind, j.co, j.od, j.ci, j.rc from j join (select t from p union all select t - 1 from p) x on j.d = x.t where j.stay in ('공실', '입실') and not (j.stay = '입실' and j.ci is not null)),
v as (select a.t, a.rid, y.d,
             case when (y.sheet or y.kind = '준비완료') and not y.used then 'clean' when coalesce(y.od, false) and (y.stay like '퇴실%' or y.co is not null or y.stay <> '연박') then 'clean'
                  when y.used and not (y.stay like '퇴실%' or y.co is not null) then case when y.rc is not null then 'sure' else 'ask' end
                  when y.stay like '퇴실%' or y.co is not null then case when y.used or y.ext and y.co is null then 'ask' when coalesce(y.begun, false) then 'sure'
                       when y.co is not null then case when r.n > 0 and r.ok * 5 >= r.n * 4 then 'sure' else 'ask' end when r.n > 0 and r.ok * 5 >= r.n * 4 then 'ask' else 'blank' end
                  when y.stay = '연박' then 'ask' end verdict
        from base a join j y on y.rid = a.rid and y.d between a.t - 7 and a.t - 1 left join rate r on r.d = a.t - 1 and r.b = a.b),
hit as (select distinct on (t, rid) t, rid, d, verdict from v where verdict is not null and verdict <> 'blank' order by t, rid, d desc),
res as (select a.t, a.b, a.stay, case when a.od then 'clean' when a.ci is not null or a.rc is not null or a.co is not null then 'sure' when a.kind = '준비완료' then 'clean'
               when h.verdict = 'sure' and exists (select 1 from v z where z.t = a.t and z.rid = a.rid and z.verdict = 'blank' and z.d > h.d) then 'ask' else coalesce(h.verdict, 'clean') end r
          from base a left join hit h on h.t = a.t and h.rid = a.rid)
select '1 하루 기록' part, d::text "날짜", b "동", count(*) filter (where stay like '퇴실%') "퇴실 방", count(*) filter (where stay like '퇴실%' and co is not null) "퇴실 완료 누름", count(*) filter (where stay like '퇴실%' and od) "OPS 퇴실청소 완료",
       count(*) filter (where stay like '퇴실%' and sheet) "청소표 완료", count(*) filter (where stay like '퇴실%' and dn is not null and not od) "재실 완료만 있음" from j group by d, b
union all
select '2 규칙 적용(' || stay || ')', t::text, b, count(*), count(*) filter (where r = 'sure'), count(*) filter (where r = 'ask'), count(*) filter (where r = 'clean'), 0 from res group by t, b, stay
order by 1, 2, 3;
