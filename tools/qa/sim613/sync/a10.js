// A10: 새해 파일의 1월이 멈춘 때 — 새해 파일을 읽던 OPS가 이름 바꾸기(「사본」)로 앞 해 파일로 돌아오는지, 되돌리면 어떻게 되는지. 가짜 자료. PATCH_V=0 node a10.js <서버> <씨앗> <횟수> [자세히]
const L = require('./lib.js'), Wd = require('./world.js'), P = require('../db/pg.js'), { sync } = require('./a2.js'), { rng, add, C } = L;
const [, , SV, S0, N, VERB] = process.argv, FN = y => '01. ' + y + ' [가짜] 예약표', iso = ms => new Date(ms).toISOString(), at = s => Date.parse(s + '+09:00'), Y1 = '2027-01-01';
const nm = s => String(s || '').replace(/\s/g, ''), cnt = {}, ex = {}, tot = { diff: 0, notes: 0, rooms: 0, flip: 0, holds: 0 };
async function one(c, seed) {
  const r = rng(seed); L.resetG(); const bad = [], B = (k, ...a) => bad.push([k, ...a]);
  let now = at(r.pick(['2026-12-31T08:00:00', '2026-12-31T23:20:00', '2027-01-01T08:00:00', '2027-01-02T08:00:00'])), T = C.kstDate(now);
  const W = Wd.makeWorld(r, { T, nMain: 25, nAnnex: 35, det: 1, gap: 0.25, cross: 0, back: 50, fwd: 50, nomemo: 0 }); W.B.forEach(b => { b.style = 'b'; });
  const S = { mode: 'both', frozen: structuredClone(W.rooms), mo: now - 9e5, mn: now - 6e5 };
  const X = { W, files: () => { const f = [{ id: 'f26', name: FN(2026), modifiedTime: iso(S.mo) }]; f.push({ id: 'f27', name: FN(2027) + (S.mode === 'copy' ? ' 사본' : ''), modifiedTime: iso(S.mn) }); return f; }, neu: () => S.frozen };
  P.clock(+SV, now + 3e4); await P.who(c, null); await c.query("truncate public.guest_info, public.ops_docs, public.guest_view_log, private.biz_audit, public.sync_runs, private.gsheet_seen; update public.sync_state set pending=null,hold_at=null,hold_diff=null,file_id=null,file_modified=null");
  const go = async min => { now += min * 6e4; T = C.kstDate(now); P.clock(+SV, now + 3e4); const R = await sync(c, X, now); if (R.st === 'hold') tot.holds++; if (VERB) console.log(iso(now + 324e5).slice(5, 16), S.mode, R.st, JSON.stringify(R.own), JSON.stringify(R.g || {}).slice(0, 150)); return R; };
  const rows = async () => { await P.who(c, null); return (await c.query('select id,room_id,ci_date ci,plan_out o,name,res_no,phone1,phone2,msg_id,note,gone_at from public.guest_info')).rows; };
  let R = await go(0); if (R.st !== 'ok' || !R.own) return { bad: [['시작 ' + R.st]] }; if (R.own.main['2027-01'] !== 'new' || R.own.annex['2027-01'] !== 'new') return { bad: [['시작이 새 파일 아님']] };
  // 특이사항: 1월에 묵거나 올 손님 6명
  const ids = Object.keys(W.rooms), J = W.B.filter(b => b.e >= Y1 && b.s >= T && b.s <= add(T, 6)), noteOf = new Map(); const note = async (b, rows0) => { const x = rows0.find(z => !z.gone_at && z.res_no === b.resNo && nm(z.name) === nm(b.g.name)); if (!x) return; const t = 'N' + b.g.id; await c.query('update public.guest_info set note=$1, note_at=now() where id=$2', [t, x.id]); noteOf.set(b, t); };
  let rs = await rows(); for (let i = 0; i < 6 && J.length; i++) await note(r.pick(J), rs);
  // 앞 해 파일만 고침(1월): 밤 수는 거의 그대로 — 방 이동 · 맞바꿈 · 세 방 돌리기 · 취소 뒤 새 예약 · 새 예약 · 하루 늘림
  const free = (id, s, e, me = []) => !W.rooms[id].some(b => !me.includes(b) && b.s <= e && s <= b.e), srt = id => W.rooms[id].sort((a, z) => a.s < z.s ? -1 : 1);
  const lo = T > Y1 ? T : Y1, F = () => W.B.filter(b => (W.rooms[b.room] || []).includes(b) && b.s >= lo && b.s <= add(lo, r.p(0.7) ? 5 : 25)); let ed = 0;
  for (let k = 0; k < 60 && ed < 14; k++) { const f = F(), b = r.pick(f); if (!b) break; const op = r.pick(['move', 'swap', 'repl', 'new', 'ext']);
    if (op === 'move') { const to = r.pick(ids); if (to !== b.room && free(to, b.s, b.e)) { const L0 = W.rooms[b.room]; L0.splice(L0.indexOf(b), 1); b.room = to; W.rooms[to].push(b); srt(to); ed++; } }
    if (op === 'swap') { const z = r.pick(f.filter(x => x.s === b.s && x.room !== b.room)); if (z && free(z.room, b.s, b.e, [z]) && free(b.room, z.s, z.e, [b])) { const p = b.room, q = z.room; W.rooms[p][W.rooms[p].indexOf(b)] = z; W.rooms[q][W.rooms[q].indexOf(z)] = b; b.room = q; z.room = p; ed++; } }
    if (op === 'repl' && !noteOf.has(b)) { const ch = r.pick(L.CHS), q = { room: b.room, s: b.s, e: b.e, ch, g: L.guest(r), style: 'b', amt: 1000, resNo: L.resno(r, ch), mk: true, second: 'same' }; W.rooms[b.room][W.rooms[b.room].indexOf(b)] = q; W.B.push(q); ed++; }
    if (op === 'new') { const id = r.pick(ids), s = add(lo, r.i(0, 7)); if (free(id, s, s)) { const ch = r.pick(L.CHS), q = { room: id, s, e: s, ch, g: L.guest(r), style: 'b', amt: 1000, resNo: L.resno(r, ch), mk: true, second: 'same' }; W.rooms[id].push(q); W.B.push(q); srt(id); ed++; } }
    if (op === 'ext' && !b.ext && free(b.room, b.s, add(b.e, 1), [b])) { b.e = add(b.e, 1); ed++; } }
  tot.diff += ed; S.mo = now + 5 * 6e4;
  R = await go(20); if (R.st !== 'ok') return { bad: [['둘째 ' + R.st]] }; const stuck = R.own.main['2027-01'] === 'new' && R.own.annex['2027-01'] === 'new'; if (!stuck) { tot.flip++; return { bad }; }
  // 검사: OPS = 진실(앞 해 파일)?
  const check = async (tag, truthRooms, R) => { const rs = await rows(), live = rs.filter(x => !x.gone_at), WW = { rooms: truthRooms }; tot.rooms += ids.length; const E = [];
    const TB = Object.values(truthRooms).flat(), pastOK = x => x.ci < add(T, -40) || x.o <= T;
    for (const id of ids) { for (const d of [T, add(T, 1)]) { const t = Wd.truth(WW, id, d), y = R.res.apply.days[d][id]; if (y && y.stay !== t.stay) { const li = truthRooms[id], j = li.find(b => b.s === Y1), a = li.find(b => add(b.e, 1) === Y1); if (d === Y1 && j && a) continue; E.push(['상태', id, d, t.stay + '→' + y.stay]); } } }
    for (const b of TB) { if (b.e < T || b.s > add(T, 6) || b.s < add(T, -40)) continue; const x = live.find(z => z.room_id === b.room && z.ci === b.s); if (!x || nm(x.name) !== nm(b.g.name)) { E.push(['손님 줄', b.room, b.s, x ? 'name' : 'none']); continue; } if ((b.g.tel || b.g.phone) && !x.phone1 && !x.msg_id) E.push(['연락처 없음', b.room]); }
    for (const x of live) { if (pastOK(x) || x.ci > add(T, 6)) continue; if (!TB.some(b => b.room === x.room_id && b.s === x.ci)) E.push(['없는 예약이 살아 있음', x.room_id, x.ci]); }
    for (const [b, t] of noteOf) { const b2 = TB.find(q => q.g.id === b.g.id); if (!b2 || b2.e < T || b2.s > add(T, 6)) continue; tot.notes++; const on = rs.filter(x => (x.note || '').includes(t)); if (!on.length) E.push(['특이사항 사라짐', t]); else if (!on.some(x => !x.gone_at && x.room_id === b2.room && x.ci === b2.s)) E.push(['특이사항 다른 줄', t, b2.room + b2.s, JSON.stringify(on.map(x => [x.room_id, x.ci, !!x.gone_at]))]); }
    E.forEach(e => B(tag + ' ' + e[0], ...e.slice(1))); return rs; };
  await check('①멈춘 1월(새 파일과 같아야)', S.frozen, R);
  rs = await rows(); for (let i = 0; i < 2 && J.length; i++) { const b = r.pick(J); if (!noteOf.has(b)) await note(b, rs); }   // 옛 1월이 보이는 동안 적은 글
  S.mode = 'copy'; R = await go(15); if (R.st !== 'ok') B('②이름 바꾼 뒤 ' + R.st); else { await check('②「사본」', W.rooms, R); }
  X.force = 1; const R2 = await go(1); X.force = 0; if (R2.g && (R2.g.changed || R2.g.gone || R2.g.goneCur || R2.g.moved)) B('②다시 읽으면 바뀜', JSON.stringify(R2.g));
  S.mode = 'both'; R = await go(15); if (R.st !== 'ok') B('③되돌린 뒤 ' + R.st); else await check('③이름 되돌림(멈춘 파일로 돌아감)', S.frozen, R);
  S.mode = 'copy'; R = await go(15); if (R.st !== 'ok') B('④다시 「사본」 ' + R.st); else await check('④다시 「사본」', W.rooms, R);
  S.frozen = structuredClone(W.rooms); S.mn = now + 6e4; S.mode = 'both'; R = await go(15); if (R.st !== 'ok') B('⑤맞춘 뒤 되돌림 ' + R.st); else await check('⑤본사가 1월을 맞춘 뒤 되돌림', W.rooms, R);
  return { bad };
}
(async () => { const c = await P.open(+SV); await P.users(c); let n = 0; const t0 = Date.now(), lim = (+process.env.SEC || 50) * 1000;
  for (let s = +S0; s < +S0 + +N && Date.now() - t0 < lim; s++) { let R; try { R = await one(c, s); } catch (e) { await c.query('rollback').catch(() => {}); R = { bad: [['THROW ' + e.message.slice(0, 90), (e.stack || '').split('\n')[1]]] }; } n++; const seen = new Set(); R.bad.forEach(b => { cnt[b[0]] = cnt[b[0]] || [0, 0]; cnt[b[0]][1]++; if (!seen.has(b[0])) { seen.add(b[0]); cnt[b[0]][0]++; (ex[b[0]] = ex[b[0]] || []).length < 3 && ex[b[0]].push(s + ':' + b.slice(1).join(' ')); } }); }
  console.log(JSON.stringify({ n, tot, ms: Date.now() - t0 })); for (const k in cnt) console.log(cnt[k].join('판/') + '건', k, '|', ex[k].join(' ; ').slice(0, 260)); process.exit(); })();
