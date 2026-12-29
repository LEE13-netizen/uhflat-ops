// 가짜 직원 n명(역할 비율: 프론트 35% · 룸메이드 35% · 하우스맨 8% · 키핑 부서장 2 · 시설 12% · OWNER는 본보기 자료의 1명)
const uid = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0');
const kindOf = i => i === 2 || i === 3 ? 'hkhead' : i % 20 < 8 ? 'fo' : i % 20 < 15 ? 'maid' : i % 20 < 17 ? 'house' : 'fm';
exports.staff = n => [...Array(n)].map((_, i) => { i++; const k = kindOf(i), dept = { fo: 'FO', maid: 'HK', house: 'HK', hkhead: 'HK', fm: 'FM', owner: 'MG' }[k], b = dept === 'HK' ? (i % 2 ? 'main' : 'annex') : null;
  return { i, k, dept, b, id: uid(i), name: '부하' + String(i).padStart(3, '0'), role: k === 'owner' ? 'super_admin' : k === 'hkhead' ? 'dept_admin' : 'staff', title: k === 'house' ? '하우스맨' : k === 'maid' ? '룸메이드' : k === 'hkhead' ? '키핑 부서장' : '매니저' }; });
exports.put = async (c, L) => { const D = Object.fromEntries((await c.query('select code, id from departments')).rows.map(r => [r.code, r.id])); await c.query('set session_replication_role = replica');
  for (const u of L) { await c.query(`insert into auth.users (id, email, raw_app_meta_data) values ($1,$2,'{}') on conflict do nothing`, [u.id, 'l' + u.i + '@staff.uhc.internal']);
    await c.query(`insert into profiles (user_id, branch_id, login_id, auth_email, name, title, dept_id, role, active, must_change_pin, pending, lead, home_b, clean_name, approved_at) values ($1,'SEOCHO',$2,$3,$2,$4,$5,$6,true,false,false,false,$7,$8,now()) on conflict do nothing`, [u.id, u.name, 'l' + u.i + '@staff.uhc.internal', u.title, D[u.dept], u.role, u.b, u.k === 'maid' ? u.name : null]);
    await c.query(`insert into staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO',$1,99,'ko')`, [u.id]); }
  // 오늘 · 어제 담당을 메이드에게 고르게
  const M = { main: L.filter(u => u.k === 'maid' && u.b === 'main').slice(0, 14), annex: L.filter(u => u.k === 'maid' && u.b === 'annex').slice(0, 14) };
  for (const r of (await c.query(`select id, data from ops_docs where col = 'roomDays'`)).rows) { const a = {}; let n = 0; for (const k in r.data.rooms) if (r.data.rooms[k].clean) { const m = M[k.split('-')[0]]; a[k] = m[n++ % m.length].name; } await c.query(`update ops_docs set data = data || jsonb_build_object('assign', $2::jsonb) where col = 'roomDays' and id = $1`, [r.id, JSON.stringify(a)]); }
  await c.query('set session_replication_role = origin'); };
