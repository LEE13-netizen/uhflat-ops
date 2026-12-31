// 예약표 연동 해 넘김 시험(재검수 467, 2026-12-23) — 서버 판단 함수(resv-sync-core)만, 가짜 자료. 실행: node gsheet-yearroll-test.js <저장소 뿌리>
//   막을 것: ① 새해 파일이 비어도 12월 · 손님 줄이 사라지지 않음 ② 두 파일에 같은 밤이 있어도 한 번만 · 해 넘긴 숙박은 한 숙박(입실일 그대로) ③ 새 파일을 못 읽으면 알림 ④ 연도 계산
const fs = require('fs'), ROOT = require('path').resolve(process.argv[2] || '.'); global.window = global;
require(ROOT + '/js/seocho-ct.js'); require(ROOT + '/js/rooms.js'); require(process.env.CORE || ROOT + '/supabase/functions/_shared/resv-sync-core.js');
// CORE.pickFile = 지금 스위치 그대로(결정 624: 2026년 예약표만). C = 스위치를 끈 때(새해 예약표로 넘어가는 규칙) — 켜면 이 규칙이 그대로 돌아야 하므로 시험은 모두 남긴다
const CORE = OPS.ResvSyncCore, CT = OPS.SeochoCT, RM = OPS.Rooms, C = Object.assign({}, CORE, { pickFile: (f, n) => CORE.pickFile(f, n, 0) }), BM = { main: 'main', annex: 'annex' };
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };
const t = (name, f) => { try { f(); } catch (e) { ok(false, name + ' — 오류 ' + e.message); } };
const at = s => Date.parse(s + '+09:00'), F = (id, name, m) => ({ id, name, modifiedTime: m });
const F26 = m => F('f26', '01. 2026 [가짜] 예약표', m || '2026-12-31T10:00:00.000Z'), F27 = m => F('f27', '01. 2027 [가짜] 예약표', m || '2026-12-31T11:00:00.000Z');
const roles = p => p.ok ? p.parts.map(x => x.role + ':' + x.file.id).join() : p.code;

// ---- 파일 고르기 · 날짜 경계 ----
t('고르기', () => {
  const both = [F27(), F26()], pk = (fs, d) => C.pickFile(fs, at(d));
  ok(['2026-12-31T23:59:00', '2027-01-01T00:01:00', '2027-01-02T12:00:00', '2027-02-28T23:59:00'].every(d => { const p = pk(both, d); return p.file.id === 'f26' && roles(p) === 'old:f26,new:f27'; }), '12/31 23:59 · 1/1 00:01 · 1/2 · 2/28: 두 해 파일(앞 해 = 기본)');
  ok(roles(pk(both, '2027-03-01T00:00:00')) === 'old:f27' && roles(pk(both, '2026-12-19T23:59:00')) === 'old:f26' && roles(pk(both, '2026-06-10T00:00:00')) === 'old:f26', '3/1부터 새해 파일만 · 12/19까지 올해 파일만');
  ok(['2027-01-01T00:01:00', '2027-01-12T09:00:00', '2027-03-05T09:00:00'].every(d => { const p = pk([F26()], d); return p.ok && p.file.id === 'f26' && p.py === 2026; }), '새해 파일이 아직 없음: 멈추지 않고 앞 해 파일로 계속');
  ok(pk([F26(), F('x', '01. 2027 [가짜] 예약표', 'a'), F('y', '02. 2027 다른 예약표', 'b')], '2027-01-05T09:00:00').parts[1].file.id === 'x', '새해 파일이 둘: 앞 해와 이름이 해만 다른 것');
  const p2 = pk([F26(), F('y', '02. 2027 다른 예약표', 'b'), F('z', '03. 2027 또 예약표', 'b')], '2027-01-05T09:00:00'); ok(p2.ok && roles(p2) === 'old:f26' && /2개라/.test(p2.warn[0]), '새해 파일을 못 고르면 앞 해 파일로 계속 + 알림');
  const p3 = pk([F26(), F('n', '2027 서초 예약표 최종', 'b')], '2027-01-05T09:00:00'); ok(p3.ok && /정한 꼴/.test(p3.warn[0]), '새해 파일 이름이 꼴과 다름 → 알림');
  ok(!pk([F26(), F('n', '01. 2027 [가짜] 예약표의 사본', 'b')], '2027-01-05T09:00:00').warn.length, '사본은 새 파일로 보지 않음');
  ok(pk([], '2027-01-05T09:00:00').code === 'nofile' && pk([F26(), F('q', '02. 2026 나 예약표', '')], '2027-01-05T09:00:00').code === 'dup', '아무 파일도 없음 = nofile · 앞 해 파일이 둘 = dup');
  const P = pk(both, '2027-01-01T00:01:00'); ok(P.tag2 !== P.tag && P.tag2.length <= 40 && P.tag2.startsWith('2026-12-31T11'), '바뀜 표식: 둘 중 늦은 시각 + 새 파일 표시(40자 안)');
});
t('오래됨', () => {
  const p1 = C.pickFile([F26('2027-01-03T00:00:00Z')], at('2027-01-05T09:00:00')), p2 = C.pickFile([F26('2027-01-04T12:00:00Z')], at('2027-01-05T09:00:00')), p3 = C.pickFile([F26('2027-01-04T12:00:00Z'), F27()], at('2027-01-05T09:00:00'));
  ok(/48시간째/.test(C.staleMsg(p1, at('2027-01-05T09:00:00'))) && C.staleMsg(p2, at('2027-01-05T09:00:00')) === '', '앞 해 파일이 24시간 넘게 그대로면 알림(본사가 다른 파일로 옮겼을 수 있음)');
  ok(/옮겼는지/.test(C.staleMsg(p3, at('2027-01-05T09:00:00'), false)) && C.staleMsg(p3, at('2027-01-05T09:00:00'), true) === '' && C.staleMsg(C.pickFile([F26('2026-12-01T00:00:00Z')], at('2026-12-31T23:00:00')), at('2026-12-31T23:00:00')) === '', '새 파일이 있으면 6시간 · 두 파일을 함께 읽으면 필요 없음 · 해가 바뀌기 전엔 없음');
});

// ---- 지금 쓰는 예약표의 해(대표 결정 624) ----
t('한 해만', () => {
  const both = [F27('2027-01-01T01:00:00Z'), F26('2027-01-01T00:00:00Z')], pk = (fs, d) => CORE.pickFile(fs, at(d)), D = ['2026-12-20T00:01:00', '2026-12-31T23:59:00', '2027-01-01T00:01:00', '2027-02-15T12:00:00', '2027-02-28T23:59:00', '2027-03-01T00:01:00', '2027-07-01T09:00:00', '2027-12-31T23:00:00'];
  ok(CORE.BOOK_YEAR === 2026 && D.every(d => { const p = pk(both, d); return p.ok && roles(p) === 'old:f26' && p.py === 2026 && p.hold === 2026 && !p.warn.length && !p.tag2; }), '624: 12/20 ~ 이듬해 12/31 여덟 시각 모두 2026 파일 하나만 — 새해 파일은 목록에 있어도 고르지 않음 · 화면 경고 0');
  ok(D.every(d => JSON.stringify(pk(both, d)) === JSON.stringify(pk([F26('2027-01-01T00:00:00Z')], d))), '624: 새해 파일이 있을 때와 없을 때의 답이 글자까지 같음(이름에 「사본」을 붙인 것과 같음)');
  ok(pk([F27()], '2027-01-05T09:00:00').code === 'nofile' && /2026년 예약표를 찾지 못했습니다/.test(pk([F27()], '2027-01-05T09:00:00').msg) && pk([F26(), F('q', '02. 2026 나 예약표', '')], '2027-01-05T09:00:00').code === 'dup', '624: 2026 파일이 없으면 멈춘 새해 파일로 바꾸지 않고 알림 · 둘이면 알림');
  ok(roles(CORE.pickFile([F27(), F('f28', '01. 2028 [가짜] 예약표', '')], at('2028-01-05T09:00:00'))) === 'old:f27,new:f28', '624: 2028년에는 저절로 해 넘김 규칙으로(스위치를 잊어도 영영 묶이지 않음)');
  const st = (m, d) => CORE.staleMsg(pk([F26(m), F27()], d), at(d)); ok(st('2027-01-04T01:00:00Z', '2027-01-05T09:00:00') === '' && /^2026년 예약표가 48시간째.*옮겨 적기 시작했으면/.test(st('2027-01-03T00:00:00Z', '2027-01-05T09:00:00')) && st('2026-12-01T00:00:00Z', '2026-12-31T23:00:00') === '', '624: 24시간 안에 고쳤으면 "바뀌지 않음" 경고 없음 · 새해 파일이 더 최근이어도 6시간 기준을 쓰지 않음 · 이틀 멈추면 알림');
});

// ---- 두 해 합치기 ----
const cell = (s, e, o) => Object.assign({ s, e, ch: '아고다', ext: false, txt: '', z: false, a: 1, cci: '', cco: '', ids: [], bf: '', bl: '' }, o);
const S = (rooms, tab) => { const o = { main: { borders: true, rooms: {} } }; Object.entries(rooms).forEach(([no, L], i) => { o.main.rooms[no] = { dong: 'A', label: 'T', cells: Object.fromEntries(L.map(c => [c.s, c])), rows: { [tab]: i + 5 } }; }); return o; };
// 채우기: 20방이 12월 · 1월 내내(달마다 나뉜 칸)
const fill = (n, m, from) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(301 + i), m.map(k => { const last = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5), 0)).toISOString().slice(0, 10); return cell(from && from[k] || k + '-01', last, { ids: ['b' + i] }); })]));
const mg = (old, neu, now, o) => C.mergeYears(Object.assign({ old, neu, oldHid: { '2026(본관)': { rows: [6], filter: false } }, newHid: { '2027(본관)': { rows: [7], filter: false } }, newYear: 2027, oldMod: '2027-01-01T00:00:00Z', newMod: '2027-01-01T01:00:00Z', nowMs: at(now), CT }, o));
const overlap = st => { let n = 0; Object.values(st.main.rooms).forEach(R => { const d = {}; Object.values(R.cells).forEach(c => { for (let x = c.s; x <= c.e; x = C.addDays(x, 1)) { if (d[x]) n++; d[x] = 1; } }); }); return n; };
const spans = (st, no) => JSON.stringify(RM.spansFrom(st, BM, '2026-11-01', '2027-03-31')['main-' + no] || []);
const guests = (st, T) => RM.guestRows(st, BM, T, C.addDays(T, 7));
const g = name => ({ g: { name, resNo: 'TT' + name.length + '000', phones: [] } });

t('겹친 밤', () => {   // 앞 해 파일의 한 칸이 12/30 ~ 1/2, 새 파일에도 1/1 ~ 1/2
  const o = S(Object.assign(fill(20, ['2026-12', '2027-01']), { 501: [cell('2026-12-30', '2027-01-02', Object.assign({ ids: ['bX'] }, g('김가짜')))] }), '2026(본관)');
  const n = S(Object.assign(fill(20, ['2027-01']), { 501: [cell('2027-01-01', '2027-01-02', Object.assign({ ids: ['bX'] }, g('김가짜')))] }), '2027(본관)');
  const m = mg(o, n, '2027-01-01T00:01:00');
  ok(m.own.main['2026-12'] === 'old' && m.own.main['2027-01'] === 'new' && overlap(m.stays) === 0, '②같은 밤이 두 파일에 있어도 겹침 0(12월 = 앞 해, 1월 = 새해)');
  ok(spans(m.stays, 501) === '[["2026-12-30","2027-01-03"]]', '②해를 넘긴 숙박 = 한 숙박, 입실일 12/30 그대로 ' + spans(m.stays, 501));
  const G = guests(m.stays, '2027-01-01').filter(x => x.room === 'main-501'); ok(G.length === 1 && G[0].ci === '2026-12-30' && G[0].out === '2027-01-03', '②손님 줄 1개 · 입실일 12/30(특이사항이 붙은 줄이 그대로)');
  ok(RM.stayKeys(m.stays, BM, '2027-01-01', '2027-01-08').some(k => k[0] === 'main-501' && k[1] === '2026-12-30'), '①읽은 숙박 목록(p_seen)에 12/30 입실 줄이 있음 → 사라짐 표시 안 됨');
  const d = RM.dayFrom(m.stays, '2027-01-01', null, BM, {}, {})['main-501']; ok(d.stay === '연박', '②1/1 상태 = 연박(입실 아님)');
  // 예전 제안(#798 mergeStays: 빠진 칸만 채우기)이면 겹침
  const nv = JSON.parse(JSON.stringify(n)); Object.entries(o.main.rooms).forEach(([no, R]) => { const r = nv.main.rooms[no]; Object.entries(R.cells).forEach(([k, c]) => { if (!r.cells[k]) r.cells[k] = c; }); });
  ok(overlap(nv) === 2, '②(대조) 빈칸만 채우는 방식이면 같은 밤 2박이 두 번 잡힘');
});
t('새 파일이 빔', () => {
  const o = S(fill(20, ['2026-12', '2027-01']), '2026(본관)');
  for (const [nm, n] of [['빔', S({}, 'x')], ['방만 있고 칸 없음', S(fill(20, []), '2027(본관)')], ['12월 칸이 빈 채 1월 일부만', S(fill(5, ['2027-01']), '2027(본관)')]]) {
    const m = mg(o, n, '2027-01-02T09:00:00'), c = C.compute({ stays: m.stays, hid: m.hid, nowMs: at('2027-01-02T09:00:00'), days: {}, ROOMS: RM, CT });
    ok(m.own.main['2027-01'] === 'old' && c.seen.keys.length === 20 && c.seen.keys.every(k => k[1] === '2026-12-01') && Object.values(c.apply.days['2027-01-02']).filter(x => x.stay === '연박').length === 20 && JSON.stringify(m.hid) === '{"2026(본관)":{"rows":[6],"filter":false}}', '①새해 파일 ' + nm + ': 20실 연박 · 입실일 · 읽은 목록 그대로(앞 해 파일)');
    ok(nm[0] === '1' ? /덜 채워져/.test(m.warn[0]) : !m.warn.length, '③' + nm + ': ' + (m.warn[0] || '알림 없음(아직 빈 새 파일은 정상)'));
  }
});
t('주인 고르기', () => {
  const o = S(fill(20, ['2026-12', '2027-01', '2027-02']), '2026(본관)'), live = { oldMod: '2027-01-04T20:00:00Z', newMod: '2027-01-04T21:00:00Z' };
  ok(mg(o, S(fill(18, ['2027-01']), 't'), '2027-01-05T09:00:00', live).own.main['2027-01'] === 'old' && mg(o, S(fill(19, ['2027-01']), 't'), '2027-01-05T09:00:00', live).own.main['2027-01'] === 'new', '1월: 새 파일이 95% 이상이면 새 파일, 90%면 앞 해 파일');
  const mv = { oldMod: '2027-01-03T00:00:00Z', newMod: '2027-01-05T00:00:00Z' };
  ok(mg(o, S(fill(12, ['2027-01']), 't'), '2027-01-05T09:00:00', mv).own.main['2027-01'] === 'new' && mg(o, S(fill(9, ['2027-01']), 't'), '2027-01-05T09:00:00', mv).own.main['2027-01'] === 'old', '앞 해 파일이 하루 넘게 그대로고 새 파일은 바뀌는 중: 50% 이상이면 새 파일');
  ok(mg(o, S(fill(20, ['2026-12', '2027-01'], { '2026-12': '2026-12-20' }), 't'), '2026-12-31T23:59:00').own.main['2026-12'] === 'old', '④12월은 새 파일에 칸이 있어도 늘 앞 해 파일');
  const m = mg(o, S(fill(20, ['2027-01']), 't'), '2027-01-20T09:00:00'); ok(m.own.main['2027-02'] === 'old' && overlap(m.stays) === 0 && spans(m.stays, 301) === '[["2026-12-01","2027-03-01"]]', '1월만 새 파일 · 2월은 앞 해: 두 번 바뀌어도 한 숙박');
  const m2 = mg(o, S(fill(19, ['2027-01', '2027-02']), 't'), '2027-02-15T09:00:00'); ok(m2.stays.main.rooms['301'].cells['2027-02-01'] && Object.keys(m2.hid).sort().join() === '2026(본관),2027(본관)' && m2.stays.main.rooms['301'].rows.t !== undefined, '2/15: 새 파일이 원본 · 숨긴 행 판정에 두 탭');
});
t('숨긴 방', () => {   // 새 파일의 탭 이름이 앞 해 그대로이고, 새 파일에만 있는 방의 줄 번호가 앞 해 파일의 숨긴 줄과 같음
  const T = '2026(본관)', o = S(fill(20, ['2026-12', '2027-01', '2027-02']), T), n = S(Object.assign({ 999: [cell('2027-01-01', '2027-01-31')] }, fill(20, ['2027-01'])), T);
  const m = mg(o, n, '2026-12-31T12:00:00', { oldHid: { [T]: { rows: [6, n.main.rooms['999'].rows[T] + 1], filter: false } }, newHid: { [T]: { rows: [], filter: false } } }); RM.hiddenFrom(m.hid, m.stays);
  ok(m.stays.main.rooms['999'] && m.stays.main.rooms['999'].hid === false && m.stays.main.rooms['301'].hid === true, '새 파일에만 있는 방은 앞 해 파일의 줄 번호로 "숨긴 방"이 되지 않음(앞 해 파일의 진짜 숨긴 방은 그대로)');
});
t('이어 묵는 손님', () => {
  const base = fill(20, ['2026-12', '2027-01']), old = x => S(Object.assign({}, base, x), '2026(본관)'), neu = x => S(Object.assign(fill(20, ['2027-01']), x), '2027(본관)');
  const o = old({ 501: [cell('2026-12-28', '2026-12-31', { ids: ['bK'] }), cell('2027-01-01', '2027-01-05', { ids: ['bK'] })] });
  const a = mg(o, neu({ 501: [] }), '2027-01-02T09:00:00'); ok(spans(a.stays, 501) === '[["2026-12-28","2027-01-06"]]' && a.warn.some(w => /1실: 해를 넘겨/.test(w)), '①새 파일에 없는 이어 묵는 손님: 앞 해 퇴실일까지 유지 + 알림');
  const b = mg(o, neu({ 501: [], 502: [cell('2027-01-01', '2027-01-05', { ids: ['bK'] })] }), '2027-01-02T09:00:00'); ok(spans(b.stays, 501) === '[["2026-12-28","2027-01-01"]]' && !b.warn.length, '같은 예약이 새 파일의 다른 방: 옛 방은 12/31까지(되살리지 않음)');
  const c = mg(o, neu({ 501: [cell('2027-01-03', '2027-01-04', { ch: '부킹', ids: ['bZ'] })] }), '2027-01-02T09:00:00'); ok(overlap(c.stays) === 0 && spans(c.stays, 501) === '[["2026-12-28","2027-01-03"],["2027-01-03","2027-01-05"]]', '새 파일의 다음 손님이 있으면 그 전날까지만 ' + spans(c.stays, 501));
  const e = mg(old({ 501: [cell('2026-12-28', '2026-12-31')] }), neu({ 501: [] }), '2027-01-02T09:00:00'); ok(spans(e.stays, 501) === '[["2026-12-28","2027-01-01"]]' && !e.warn.length, '12/31까지 묵은 손님은 그대로 퇴실(잘못 늘리지 않음)');
  const w = mg(old({ 501: [cell('2027-01-01', '2027-01-05', { ids: ['bQ'] })] }), neu({ 501: [] }), '2027-01-02T08:00:00'); ok(w.warn.some(x => /1실: 두 예약표가 다릅니다/.test(x)), '③앞 해 파일을 아직 고치는 중인데 오늘 손님이 앞 해 파일에만 있음 → 알림');
  const f = mg(old({ 501: [cell('2026-12-28', '2026-12-31')] }), neu({ 501: [cell('2027-01-01', '2027-01-02', { ch: '부킹' })] }), '2027-01-01T09:00:00'); ok(spans(f.stays, 501) === '[["2026-12-28","2027-01-01"],["2027-01-01","2027-01-03"]]', '1/1에 다른 채널 새 손님 = 두 숙박');
  const h = mg(old({ 501: [cell('2027-01-10', '2027-01-12', { ids: ['bC'] })] }), neu({ 501: [] }), '2027-01-02T09:00:00'); ok(spans(h.stays, 501) === '[]', '새 파일에서 취소된 1월 예약은 앞 해 파일로 되살아나지 않음');
});
// ---- 월 경계(결정 613): 1일 칸의 번호 · 성함 · 연락처가 모두 다르면 다른 손님 ----
t('월 경계', () => {
  const A = { ids: ['bA', 'nK', 'pP'], g: { name: '가손님', resNo: 'AA00001', phones: [] } }, Z = { ids: ['bB', 'nL', 'pQ'], g: { name: '나손님', resNo: 'BB00002', phones: [] } };
  const mk = (a, b, y) => S({ 501: [cell(y ? '2026-11-28' : '2026-12-29', y ? '2026-11-30' : '2026-12-31', a), cell(y ? '2026-12-01' : '2027-01-01', y ? '2026-12-03' : '2027-01-03', b)] }, 't');
  const day = (st, T) => RM.dayFrom(st, T, { main: {}, annex: {} }, BM, {}, {})['main-501'], T = '2027-01-01', two = '[["2026-12-29","2027-01-01"],["2027-01-01","2027-01-04"]]', one = '[["2026-12-29","2027-01-04"]]';
  const d = day(mk(A, Z), T); ok(spans(mk(A, Z), 501) === two && d.stay === '퇴실·입실' && d.clean === '객실청소' && d.cut === 1, '모두 다른 손님: 12/31에서 끊김 · 객실청소 · [연박 맞음]으로 되돌릴 수 있게 cut 표시');
  ok(JSON.stringify(guests(mk(A, Z), T).map(x => x.ci + x.name)) === '["2026-12-29가손님","2027-01-01나손님"]', '손님 줄도 둘(성함이 섞이지 않음)');
  ok(spans(mk(Object.assign({}, A, { cci: '2026-12-29', cco: '2027-01-03' }), Object.assign({}, Z, { cci: '2026-12-30' })), 501) === two, '메모 날짜가 1일을 넘어도 끊음(방을 옮긴 손님의 흔적)');
  ok([[A, { ids: ['bA', 'nL'] }, '번호 같음'], [A, { ids: ['bB', 'nK'] }, '성함 같음'], [A, { ids: ['bB', 'nL', 'pP'] }, '전화 같음'], [A, Object.assign({ ext: true }, Z), '연장 글자'], [A, { ids: ['nL'] }, '번호 한쪽 없음'], [A, { ids: ['bB'] }, '성함 못 읽음'], [A, {}, '메모 없음']].every(([a, b, m]) => { const r = spans(mk(a, b), 501) === one && !day(mk(a, b), T).cut; if (!r) console.log('  · ' + m); return r; }), '하나라도 같거나 모르면 지금처럼 이음(번호 · 성함 · 전화 · 연장 · 한쪽 없음 7가지)');
  ok(spans(mk(A, Z, 1), 501) === '[["2026-11-28","2026-12-04"]]' && !day(mk(A, Z, 1), '2026-12-01').cut, '2027-01-01 전의 월 경계(12/1)는 예전 그대로 — 지난 숙박을 바꾸지 않음');
  ok(!day(mk(Object.assign({}, A, { ch: '부킹' }), Z), T).cut, '플랫폼이 달라 원래 끊기던 방에는 확인 표시를 더하지 않음');
});
t('표기 글', () => { const long = '하자발생 도어락 수리 예정 1월 3일까지 판매 금지', o = C.clean({ main: { rooms: { 501: { dong: 'A', label: 'T', cells: { '2027-01-01': { s: '2027-01-01', e: '2027-01-02', ch: '', ext: false, txt: long, z: false, a: null, cci: '', cco: '', ids: [] } }, rows: {} } } } }, {}); ok(o.main.rooms[501].cells['2027-01-01'].txt === long.slice(0, 20), '표기 칸의 긴 글은 20자로 자르고 예약표 전체를 거절하지 않음'); });

// ---- 멈춤 장치 ----
t('멈춤', () => {
  const o = S(fill(20, ['2026-12', '2027-01']), 't'), only27 = S(fill(20, ['2027-01']), 't'), P = (d, st) => C.noPast(st, at(d));
  ok(P('2027-01-01T00:01:00', only27) && P('2027-02-14T12:00:00', only27) && !P('2027-02-15T12:00:00', only27) && !P('2027-01-01T00:01:00', o) && !P('2026-12-31T23:59:00', o), '①12월 칸이 하나도 없는 자료는 1/1 ~ 2/14에 저장하지 않음(입실일이 1/1로 바뀌는 것 막기)');
  const now = at('2027-01-03T09:00:00'), Y = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['main-' + (301 + i), { stay: '연박' }]));
  const run = (st, yRooms) => C.compute({ stays: st, hid: {}, nowMs: now, days: {}, yRooms, ROOMS: RM, CT }).apply;
  ok(run(S(fill(4, ['2026-12', '2027-01']), 't'), Y).hold === true && run(o, Y).hold === false && run(o, null).hold === false, '①멈춤이 자정을 넘겨 오늘 판이 없어도 어제 판과 비교해 크게 줄면 멈춤');
  const hd = { before: { stay: 20 }, after: { stay: 4 }, lost: 0 }, few = S(fill(4, ['2026-12', '2027-01']), 't'), ap = x => C.compute(Object.assign({ stays: few, hid: {}, nowMs: now, days: {}, ROOMS: RM, CT }, x)).apply;
  ok(ap({ held: { diff: hd } }).hold === true && ap({ held: { diff: hd } }).diff.before.stay === 20 && ap({ held: { diff: null } }).diff === null && ap({}).hold === false, 'D4 비교할 판이 없는데 멈춰 있으면 계속 멈춤(앞 숫자 유지) · 멈춘 적 없으면 그대로 반영');
  ok(JSON.stringify(C.compute({ stays: o, hid: {}, nowMs: now, days: {}, yr: { src: 2026, warn: ['가'] }, ROOMS: RM, CT }).apply.stayIndex.yr) === '{"src":2026,"warn":["가"]}', '③화면 알림이 숙박 기간 문서에 함께 저장됨');
});
console.log(fail ? '해 넘김 시험: 실패 ' + fail : '해 넘김 시험: 통과'); process.exit(fail ? 1 : 0);
