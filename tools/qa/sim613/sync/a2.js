// A2: 며칠에 걸친 연동 + 손님 정보 저장(로컬 PostgreSQL). node a2.js <서버번호> <시작 씨앗> <횟수> [자세히]
const L = require('./lib.js'), Wd = require('./world.js'), P = require('../db/pg.js'), { rng, add, C, RM, CT, gs, diff } = L;
const NY = '2027-01-01', FN = y => '01. ' + y + ' [가짜] 예약표', iso = ms => new Date(ms).toISOString(), at = s => Date.parse(s + '+09:00');
const [, , SV, S0, N, VERB] = process.argv; const log = (...a) => VERB && console.log(...a);
const LO = -(+process.env.WIN || 45);   // WIN=75: 읽는 앞 날짜를 넓힌 후보(서버 PLAN.win)
if (process.env.WIN) L.C.PLAN.win[0] = LO;
const parse = (W, rooms, y, T, from) => JSON.parse(JSON.stringify(gs.resvParse_(Wd.render(W, rooms, y, from && add(T, LO) < from ? from : add(T, LO), add(T, 91), { from, gapCols: +process.env.GAP || 0 }), T, 7, true)));
async function sync(c, X, now, stepErr) {
  await P.svc(c); const T = C.kstDate(now); const files = X.files(), pick = C.pickFile(files, now); if (!pick.ok) return { st: 'pick ' + pick.code };
  const st = (await c.query("select file_id,file_modified,hold_at from public.sync_state where source='resv'")).rows[0]; const two = pick.parts.length > 1, tag = two ? pick.tag2 : pick.tag;
  if (st && st.file_id === pick.file.id && st.file_modified === tag && !X.force) return { st: 'nochange' };
  const drop = {}; let stays = C.clean(parse(X.W, X.old || X.W.rooms, 2026, T).stays, drop), hid = C.cleanHid({}), warn = pick.warn.slice(), own = null;
  if (two) { const n = parse(X.W, X.neu(), 2027, T, NY); const m = C.mergeYears({ old: stays, neu: C.clean(n.stays, drop), oldHid: {}, newHid: {}, newYear: 2027, oldMod: files[0].modifiedTime, newMod: files[1].modifiedTime, nowMs: now, CT }); stays = m.stays; warn.push(...m.warn); own = m.own; }
  if (C.noPast(stays, now)) return { st: 'nopast' };
  const inp = (await c.query('select public.gsheet_resv_input($1) j', [T])).rows[0].j, days = C.daysFromInput(inp.days), S = inp.settings || {};
  OPS.CTX = { stayCycle: +S.stayCycle || 3, forceDays: +S.forceDays || 7 }; let yRooms = null, held = null;
  if (!(days[T] && days[T].rooms)) { const Y = add(T, -1), yi = (await c.query('select public.gsheet_resv_input($1) j', [Y])).rows[0].j, yd = C.daysFromInput(yi.days)[Y]; yRooms = yd && yd.rooms && Object.keys(yd.rooms).length ? yd.rooms : null; }
  if (!(days[T] && days[T].rooms) && !yRooms) { const h = (await c.query("select hold_at,hold_diff from public.sync_state where source='resv'")).rows[0]; if (h && h.hold_at) held = { diff: h.hold_diff }; }
  const res = C.compute({ stays, hid, nowMs: now, prop: inp.prop, days, busy: inp.busy, yRooms, held, yr: null, file: { id: pick.file.id, name: pick.file.name, modified: tag }, ROOMS: RM, CT });
  const p = Object.assign({}, res.apply, { ms: 1, why: 'push' }); let g = null; const seen = p.hold ? null : res.seen;
  if (!(two && p.hold)) { if (X.err === 'guest') { X.err = ''; p.file.modified += '|g'; } else g = (await c.query('select public.guest_put_sync($1,$2,$3) j', [JSON.stringify(res.guests), 'SEOCHO', seen && JSON.stringify(seen)])).rows[0].j; }
  if (p.hold) p.file.modified += '|h';
  const ar = (await c.query('select public.gsheet_apply_resv($1) j', [JSON.stringify(p)])).rows[0].j;
  return { st: ar.hold ? 'hold' : 'ok', g, res, own, warn, T };
}
const EDITS = ['extend', 'short', 'move', 'mid', 'cancel', 'revive', 'swap', 'walk', 'note', 'ci', 'co', 'first', 'lock', 'rename', 'resdate', 'none'];
async function one(c, seed) {
  const r = rng(seed); L.resetG(); const bad = [], hist = []; const B = (k, ...a) => bad.push([k, ...a]);
  let now = at(r.pick(['2026-12-31T22:10:00', '2026-12-31T23:49:00', '2026-12-30T20:00:00', '2027-01-01T08:00:00', '2027-02-27T21:00:00', '2027-01-31T20:00:00', '2026-12-30T09:00:00']));
  let T = C.kstDate(now); const W = Wd.makeWorld(r, { T, nMain: r.i(3, 6), nAnnex: r.i(3, 6), det: 1, gap: r.pick([0.2, 0.5]), cross: 0.02, back: 50, fwd: 40 }); W.B.forEach(b => { b.style = 'b'; });
  const X = { W, mo: now - 60e3, mn: 0, newAt: r.p(0.35) ? now + r.i(1, 40) * 3600e3 : 0, files() { const f = [{ id: 'f26', name: FN(2026), modifiedTime: iso(X.mo) }]; if (X.mn) f.push({ id: 'f27', name: FN(2027), modifiedTime: iso(X.mn) }); return f; }, neu: () => X.frozen ? X.W.rooms : X.W.rooms };
  P.clock(+SV, now + 30e3); await P.who(c, null); await c.query("truncate public.guest_info, public.ops_docs, public.guest_view_log, private.biz_audit, public.sync_runs, private.gsheet_seen; update public.sync_state set pending=null,hold_at=null,hold_diff=null,file_id=null,file_modified=null");
  const ids = Object.keys(W.rooms), free = (id, s, e, me) => !W.rooms[id].some(b => b !== me && b.s <= e && s <= b.e), dead = [], sheetOnly = {}; const noteOf = new Map();
  const u = P.U.FO1, asFO = f => P.who(c, u).then(f);
  let steps = r.i(6, 14), syncs = 0;
  for (let k = 0; k < steps; k++) {
    now += r.pick([5, 10, 15, 60, 240, 600, 1200]) * 60e3; T = C.kstDate(now); P.clock(+SV, now + 30e3);
    if (X.newAt && !X.mn && now > X.newAt && now >= at('2026-12-28T00:00:00') && T < '2027-03-01') X.mn = now;
    for (let e = r.i(0, 3); e > 0; e--) {
      const op = r.pick(EDITS), id = r.pick(ids), li = W.rooms[id], cur = li.find(b => b.s <= T && T <= b.e), fut = li.filter(b => b.s > T && b.s <= add(T, 9)), b = r.p(0.5) ? cur : r.pick(fut); let did = '';
      const touch = () => { X.mo = now; if (X.mn) X.mn = now; };
      if (op === 'extend' && b) { const e2 = add(b.e, r.i(1, 3)); if (free(id, b.s, e2, b)) { if (r.p(0.5) && !b.ext) { b.ext = add(b.e, 1); b.extNo = 1; } b.e = e2; did = 1; } }
      if (op === 'short' && b && b.e > b.s && b.e > T) { b.e = add(b.e, -1); if (b.ext && b.ext > b.e) b.ext = null; did = 1; }
      if (op === 'move' && fut[0] && !fut[0].mvd) { const q = fut[0], to = r.pick(ids); if (to !== id && free(to, q.s, q.e)) { li.splice(li.indexOf(q), 1); q.room = to; W.rooms[to].push(q); W.rooms[to].sort((a, z) => a.s < z.s ? -1 : 1); did = 'to ' + to; } }
      if (op === 'mid' && cur && cur.s < T) { const to = r.pick(ids); if (to !== id && free(to, T, cur.e)) { const q = Object.assign({}, cur, { s: T, room: to, ext: null, from: cur }); cur.e = add(T, -1); if (cur.ext && cur.ext > cur.e) cur.ext = null; W.rooms[to].push(q); W.B.push(q); W.rooms[to].sort((a, z) => a.s < z.s ? -1 : 1); did = 'to ' + to; } }
      if (op === 'cancel' && b) { li.splice(li.indexOf(b), 1); dead.push(b); did = 1; }
      if (op === 'revive' && dead.length) { const q = dead.pop(); if (free(q.room, q.s, q.e)) { W.rooms[q.room].push(q); W.rooms[q.room].sort((a, z) => a.s < z.s ? -1 : 1); did = q.room; } }
      if (op === 'swap' && fut[0]) { const to = r.pick(ids), q = fut[0], z = W.rooms[to].find(x => x.s === q.s); if (z && to !== id && free(to, q.s, q.e, z) && free(id, z.s, z.e, q)) { li[li.indexOf(q)] = z; W.rooms[to][W.rooms[to].indexOf(z)] = q; q.room = to; z.room = id; did = 'with ' + to; } }
      if (op === 'walk' && free(id, T, add(T, 1))) { const ch = r.pick(L.CHS), q = { room: id, s: T, e: add(T, r.i(0, 1)), ch, g: L.guest(r), style: 'b', amt: 1000, resNo: L.resno(r, ch), mk: true, second: 'same' }; li.push(q); W.B.push(q); li.sort((a, z) => a.s < z.s ? -1 : 1); did = 1; }
      if (op === 'rename' && b) { b.g = Object.assign({}, b.g, { name: L.guest(r).name }); did = 1; }
      if (op === 'resdate' && fut[0]) { const q = fut[0], s2 = add(q.s, r.pick([-1, 1, 2])), e2 = add(q.e, 2); if (s2 > T && free(id, s2, e2, q)) { q.s = s2; q.e = e2; if (q.ext) q.ext = null; did = s2; } }
      if (did) touch();
      if (op === 'note' && b) { await P.who(c, u); try { const g = (await c.query('select public.guest_get($1,$2) j', [id, b.s < T ? T : b.s])).rows[0].j; const row = g && (g.row || g); if (row && row.ci === b.s) { const t = 'N' + b.g.id + '_' + k; await c.query('select public.guest_note_set($1,$2,$3,$4)', [id, b.s, t, row.version]); noteOf.set(b, t); did = t; } } catch (x) { log('note err', x.message); } }
      if (op === 'ci' && cur && cur.s === T) { await P.who(c, u); await c.query("select public.ops_merge('roomSvc',$1,$2)", [T + '__' + id, JSON.stringify({ date: T, roomId: id, ci: { at: now, by: 'x' }, log: [{ at: now, act: '입실', by: 'x' }] })]); did = 1; }
      if (op === 'co') { const q = li.find(x => add(x.e, 1) === T); if (q) { await P.who(c, u); await c.query("select public.ops_merge('roomSvc',$1,$2)", [T + '__' + id, JSON.stringify({ date: T, roomId: id, co: { at: now, by: 'x' }, log: [{ at: now, act: '퇴실 완료', by: 'x' }] })]); did = 1; } }
      if (did) hist.push([iso(now + 9 * 3600e3).slice(5, 16), op, id, did, b ? b.g.id + ':' + b.s + '~' + b.e : ''].join(' '));
    }
    X.err = r.p(0.04) ? 'guest' : ''; const R = await sync(c, X, now); syncs++; hist.push(iso(now + 9 * 3600e3).slice(5, 16) + ' SYNC ' + R.st + ' ' + JSON.stringify(R.g || {}).slice(0, 140)); if (R.st !== 'ok' || !R.g) continue;
    await P.who(c, null); const a0 = +(await c.query('select count(*) n from private.biz_audit')).rows[0].n;
    if (r.p(0.4)) { X.force = 1; const R2 = await sync(c, X, now); X.force = 0; await P.who(c, null); const a1 = +(await c.query("select count(*) n from private.biz_audit where col is distinct from 'stayIndex'")).rows[0].n, a2 = +(await c.query("select count(*) n from private.biz_audit where id > (select coalesce(max(id),0) from (select id from private.biz_audit order by id limit $1) z) and tbl='public.guest_info'", [a0])).rows[0].n; if (R2.g && (R2.g.changed || R2.g.gone || R2.g.goneCur || R2.g.moved || a2)) B('멱등', JSON.stringify(R2.g), a2); }
    // ---- 검사 ----
    const rows = (await c.query('select room_id,ci_date ci,plan_out o,name,res_no,note,gone_at,co_at,src from public.guest_info')).rows, live = rows.filter(x => !x.gone_at);
    await P.who(c, u); const board = (await c.query('select public.guest_board($1) j', [T])).rows[0].j.rows;
    const ml = new Set(); for (const id of ids) { const q = W.rooms[id]; for (let i = 1; i < q.length; i++) if (q[i].s.slice(8) === '01' && add(q[i - 1].e, 1) === q[i].s && (q[i].ch === q[i - 1].ch || q[i - 1].ext || q[i - 1].second === 'none' || q[i - 1].from === q[i] || q[i].from)) ml.add(id); }
    const nm = s => String(s || '').replace(/\s/g, '');
    for (const id of ids) { if (ml.has(id)) continue; const t = Wd.truth(W, id, T), day = R.res.apply.days[T][id]; if (day && day.stay !== t.stay) B('상태', id, t.stay + '→' + day.stay);
      const cov = live.filter(x => x.room_id === id && x.ci <= T && T < x.o); if (cov.length > 1) B('겹침', id, cov.map(x => x.ci + '~' + x.o + x.name).join(','));
      if (t.t && !cov.length) B('줄없음', id, t.t.g.name + t.t.s); if (t.t && cov[0] && nm(cov[0].name) !== nm(t.t.g.name)) B('이름', id, cov[0].name + '≠' + t.t.g.name, t.t.s); if (!t.t && cov.length) B('유령', id, JSON.stringify(cov[0]));
      const bi = board.filter(x => x.room === id && x.k === 'in'); if (t.t && t.t.s < T && t.t.s >= add(T, -40) && !(bi[0] && nm(bi[0].name) === nm(t.t.g.name))) B('판', id, JSON.stringify(bi), t.t.g.name); if (!t.t && bi.length) B('판유령', id, JSON.stringify(bi)); }
    for (const x of live) { if (ml.has(x.room_id) || x.ci > add(T, 7) || x.o <= T) continue; if (!W.rooms[x.room_id].some(b => b.s === x.ci) && x.ci >= add(T, -44)) B('취소줄 남음', x.room_id, x.ci, x.name); }
    for (const [b, t] of noteOf) { if (!W.rooms[b.room] || !W.rooms[b.room].includes(b) || ml.has(b.room) || b.e < T || b.s > add(T, 7)) continue; const on = rows.filter(x => x.note && x.note.includes(t)); if (!on.length) B('메모 사라짐', b.room, t); else if (!on.some(x => !x.gone_at && x.room_id === b.room && x.ci === b.s)) B('메모 다른 줄', b.room, b.s, t, JSON.stringify(on)); }
    if (bad.length) break;
  }
  return { bad, hist, syncs, W };
}
module.exports = { sync, parse };
if (require.main === module) (async () => { const c = await P.open(+SV); await P.users(c); const cnt = {}, ex = {}; let n = 0, sy = 0; const t0 = Date.now();
  for (let s = +S0; s < +S0 + +N && require('../lim.js').ok(s - +S0); s++) { let R; try { R = await one(c, s); } catch (e) { await c.query('rollback').catch(() => {}); R = { bad: [['THROW', e.message.slice(0, 120), (e.where || e.stack || '').slice(0, 200)]], hist: [], syncs: 0 }; } n++; sy += R.syncs; if (VERB) { console.log(R.hist.join('\n')); console.log(R.bad); }
    const seen = new Set(); R.bad.forEach(b => { const k = b[0] === 'THROW' ? b[0] + b[1] : b[0]; if (seen.has(k)) return; seen.add(k); cnt[k] = (cnt[k] || 0) + 1; ex[k] = ex[k] || []; if (ex[k].length < 6) ex[k].push(s); }); }
  console.log(JSON.stringify({ timelines: n, syncs: sy, ms: Date.now() - t0 })); for (const k in cnt) console.log(cnt[k], k, ex[k].join(',')); process.exit(); })();
