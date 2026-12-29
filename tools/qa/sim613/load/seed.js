// 본보기 DB(ops) → 가짜 호텔 자료를 넣은 ops_seed. 업무 · 채팅 · 인수인계처럼 모양이 복잡한 것은 앱의 엔진을 그 직원 계정으로 불러 만든다.
const W = require('./world.js'), start = require('./server.js'), fs = require('fs'), os = require('os'), path = require('path');
const NM = process.env.SIM_NM || '/tmp/claude-0/s/577859236258/scratchpad/npm/node_modules', { Client } = require(NM + '/pg');
const pgdir = process.env.SIM_PG || '/tmp/pglocal-sim613', pgport = +(process.env.SIM_PGPORT || 55613);
const setClock = require('./clock.js');
(async () => {
  const adm = new Client({ host: pgdir, port: pgport, user: 'postgres', database: 'postgres' }); await adm.connect();
  setClock(pgdir, Date.parse(W.TODAY + 'T07:30:00+09:00'));
  await adm.query('drop database if exists ops_seed'); await adm.query('create database ops_seed template ops');
  const c = new Client({ host: pgdir, port: pgport, user: 'postgres', database: 'ops_seed' }); await c.connect();
  await c.query('set session_replication_role = replica');
  const D = Object.fromEntries((await c.query('select code, id from departments')).rows.map(r => [r.code, r.id]));
  for (const u of W.USERS) { await c.query('insert into auth.users (id, email, raw_app_meta_data) values ($1,$2,$3)', [u.id, u.email, u.app]);
    if (!u.shared) await c.query(`insert into profiles (user_id, branch_id, login_id, auth_email, name, title, dept_id, role, active, must_change_pin, pending, lead, home_b, clean_name, approved_at) values ($1,'SEOCHO',$2,$3,$2,$4,$5,$6,true,false,false,$7,$8,$9,now())`, [u.id, u.name, u.email, u.title, D[u.dept], u.role, !!u.lead, u.b || null, u.dept === 'HK' ? u.name : null]);
    await c.query(`insert into staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO',$1,$2,'ko')`, [u.id, 99]).catch(e => console.log(e.message)); }
  const { rows, seed } = W.docs(fs.mkdtempSync(os.tmpdir() + '/sim613-'));
  for (const [col, id, data] of rows) await c.query(`insert into ops_docs (branch_id, col, id, data) values ('SEOCHO',$1,$2,$3)`, [col, id, data]);
  let n = 0; const S = seed.stayIndex.main.rooms;
  for (const k in S) for (const [a, b] of S[k]) { n++; if (b < W.plus(W.TODAY, -20) || a > W.plus(W.TODAY, 30)) continue;
    await c.query(`insert into guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, src, platform, msg_id, msg_kind, co_at) values ('SEOCHO',$1,$2,$3,$4,$5,$6,$7,'sheet',$8,null,null,$9) on conflict do nothing`,
      [k, a, b, n % 17 ? W.NAMES[n % W.NAMES.length] : null, n % 11 ? 'T' + (900000 + n) : null, n % 3 ? '0100000' + String(n % 10000).padStart(4, '0') : null, n % 3 ? 'resv' : null, W.PLAT[n % W.PLAT.length], b < W.TODAY ? b + 'T02:00:00Z' : null]).catch(e => console.log('guest', e.message)); }
  await c.query(`insert into app_settings (branch_id, idle_logout_min) values ('SEOCHO', 1440) on conflict (branch_id) do update set idle_logout_min = 1440`).catch(e => console.log(e.message));
  await c.query(`update sync_state set last_ok_at = now(), last_try_at = now(), last_change_at = now(), last_code = 'ok', file_name = '가짜' where source in ('clean','resv')`);
  await c.query(`insert into clean_room_ref (branch_id, room_id, u) select 'SEOCHO', k, row_number() over (order by k) from ops_docs o, lateral jsonb_object_keys(o.data->'rooms') k where o.col='property' and o.id='main' on conflict do nothing`);
  await c.end();
  // 앱 엔진으로 만드는 것
  const srv = await start({ port: 9614, db: 'ops_seed', pgdir, pgport }); W.USERS.forEach(u => srv.users.set(u.id, u));
  const { chromium } = require('playwright'); const b = await chromium.launch(); const { open } = require('./page.js');
  const as = async (key, f, a) => { const p = await open(b, srv, 9614, W.USERS.find(u => u.key === key), { time: W.TODAY + 'T07:40:00+09:00', w: 1440, h: 900 }); const r = await p.page.evaluate(f, a).catch(e => 'ERR ' + e.message); console.log(key, JSON.stringify(r), p.log.slice(0, 5)); await p.ctx.close(); };
  await as('fo', async () => { const by = { role: 'FO', name: OPS.Auth.name, uid: OPS.Auth.uid }, C = OPS.Core; const o = [];
    const mk = async x => { try { await C.createTask(x, by); o.push(1); } catch (e) { o.push(e.message); } };
    await mk({ kind: 'repair', toDept: 'FM', title: '1203 변기 물이 안 내려감', room: '1203', building: 'main', roomId: 'main-1203', priority: '일반' });
    await mk({ kind: 'repair', toDept: 'FM', title: '1507 천장에서 물 샘', room: '1507', building: 'main', roomId: 'main-1507', priority: '긴급' });
    await mk({ kind: 'repair', toDept: 'FM', title: '803 에어컨 소음 아주 긴 설명을 붙여 카드가 잘 접히는지 보려고 쓰는 가짜 글입니다 손님은 저녁에 돌아오신다고 하셨고 그때까지 봐 달라고 하셨어요', room: '803', building: 'annex', roomId: 'annex-803', priority: '주의' });
    await mk({ kind: 'request', toDept: 'HK', title: '902 이불 추가 요청', room: '902', building: 'main', roomId: 'main-902', priority: '일반' });
    await mk({ kind: 'issue', toDept: 'FO', title: '1012 소음 불만', room: '1012', building: 'main', roomId: 'main-1012', priority: '주의' });
    for (const [i, t] of ['1203호 생수 3병 부탁해요', '902호 수건 2장 1507호 휴지 1개', '1713 에어컨이 안 나와요', '오늘 단체 손님 도착이 늦어진답니다', 'Room 1003 needs two towels please'].entries()) { const r = await OPS.SB.rpc('chat_send', { p_body: t, p_client_id: 'seedseed-' + i }); o.push(r.error ? r.error.message : 'c'); }
    return o; });
  console.log('서버 오류', srv.errs); await b.close(); await srv.close(); await adm.end();
})().catch(e => { console.error(e); process.exit(1); });
