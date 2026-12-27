// 매일 밤 OPS 완료 → 그날 청소표 완료 칸(대표 결정 506 = 가, docs/청소표-장부채움-506-설계메모.md) — Code.gs ledTick_ · ledTry · ledUndo를 값이 남는 가짜 구글로, 서버 쪽은 진짜 clean-sync-core로 돌린다. 값은 모두 가짜.
//   확인: 빈 완료 칸에만 · 사람이 적은 칸은 그대로 · 비번 · 연락처 · 담당 · 메모는 읽지도 쓰지도 않음 · 줄이 바뀌어도 맞는 호수에 · 이상하면 멈춤 · 꺼짐이 기본 · 되돌리기
//   사용: node tools/qa/gsheet-ledger-test.js <저장소>
const fs = require('fs'), path = require('path'), ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const src = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8');
const C = require(path.join(ROOT, 'supabase/functions/_shared/clean-sync-core.js'));
let fail = 0; const ok = (c, m, x) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m + (!c && x !== undefined ? '\n       ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) fail++; };
const M = '청소표(본관)', A = '청소표(신관)', K = s => Date.parse(s + '+09:00'), clone = x => JSON.parse(JSON.stringify(x));
const colN = L => [...L].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const D = '2026-12-28', SER = 46384;
const HM = ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'], HA = ['', '', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'];
// 호수 · 청소 · 메모 · 완료
const mainR = [[208, '객실청소', '', ''], [1203, '재실청소', '12~18', ''], [1204, '전체재실', '', '완료'], [1507, '재실청소', '', '청소x'], [1810, '객실청소', '', ''], [1111, '재실청소', '', ''], [1112, '재실청소', '', '완료']];
const annexR = [[307, '객실청소', '', ''], [308, '객실청소', '', '완료 작4'], [309, '전체재실', '', ' '], [310, '재실청소', '', ''], [402, '객실청소', '', ''], [402, '객실청소', '', '']];
// OPS 완료: 본관 208(빈칸 → 씀) · 1203(씀) · 1204(이미 완료) · 1507(다른 글) · 1810(종류 다름) · 999(줄 없음) / 신관 307(씀) · 308(완료 작4) · 309(띄어쓰기 = 사람이 적음) · 402(두 줄)
const DONE = { 'b1-208': '객실청소', 'b1-1203': '재실청소', 'b1-1204': '전체재실', 'b1-1507': '재실청소', 'b1-1810': '재실청소', 'b1-999': '객실청소', 'b2-307': '객실청소', 'b2-308': '객실청소', 'b2-309': '전체재실', 'b2-402': '객실청소' };
function sheet() {
  const t = { [M]: {}, [A]: {} };
  HM.forEach((x, i) => { if (x) t[M][colL(i + 1) + 12] = x; }); HA.forEach((x, i) => { if (x) t[A][colL(i + 1) + 12] = x; });
  t[M].C2 = SER; t[A].B2 = SER;
  mainR.forEach((x, i) => { const r = 13 + i; Object.assign(t[M], { ['F' + r]: x[0], ['G' + r]: 'B', ['H' + r]: x[1], ['K' + r]: '가짜담당', ['M' + r]: '010-9999-0001' }); if (x[2]) t[M]['I' + r] = x[2]; if (x[3]) t[M]['J' + r] = x[3]; });
  annexR.forEach((x, i) => { const r = 13 + i; Object.assign(t[A], { ['D' + r]: x[0], ['E' + r]: '7788*', ['F' + r]: 'SD', ['G' + r]: x[1], ['J' + r]: '가짜담당', ['L' + r]: '010-9999-0002' }); if (x[2]) t[A]['H' + r] = x[2]; if (x[3]) t[A]['I' + r] = x[3]; });
  return t;
}
function swap(t, tab, r1, r2) { const g = t[tab], cols = new Set(Object.keys(g).map(k => k.replace(/\d+$/, ''))); cols.forEach(L => { const a = g[L + r1], b = g[L + r2]; delete g[L + r1]; delete g[L + r2]; if (b !== undefined) g[L + r1] = b; if (a !== undefined) g[L + r2] = a; }); }   // 사람이 정렬
function world(o) {
  o = Object.assign({ now: D + 'T23:12:00', mode: 'on', done: DONE }, o);
  const W = { o, now: K(o.now), props: { SYNC_SECRET: 's'.repeat(64), OPS_TARGETS: 'prod' }, log: [], reads: [], writes: [], notes: [], ops: [], n: 0 };
  const F = W.F = { TOP: { name: '청소표', dir: 1, parents: ['DRV'] }, TESTD: { name: '시험', dir: 1, parents: ['TOP'] }, D12: { name: '12월', dir: 1, parents: ['TOP'] },
    T0: { name: '자동 생성 시험 2026-12-14', parents: ['TESTD'], createdTime: '2026-12-13T00:00:00Z' }, Y25: { name: '1228 청소표', parents: ['D12'], createdTime: '2025-12-27T15:00:00Z', modifiedTime: '2025-12-28T15:00:00Z', t: sheet() },
    S: { name: '1228 청소표', parents: ['D12'], createdTime: '2026-12-27T14:46:00Z', modifiedTime: '2026-12-28T13:00:00Z', t: sheet() } };
  if (o.files) o.files(F);
  const res = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body || {}) }), parse = a => { const m = /^'([^']+)'!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a); return { t: m[1], c1: colN(m[2]), r1: +m[3], c2: colN(m[4] || m[2]), r2: +(m[5] || m[3]) }; };
  function google(url, q) {
    const du = decodeURIComponent(url), body = q.payload ? JSON.parse(q.payload) : null; let m;
    if (/drive\/v3\/files\?/.test(url)) { const s = decodeURIComponent(/[?&]q=([^&]*)/.exec(url)[1]), nm = [...s.matchAll(/name = '([^']+)'/g)].map(x => x[1]), has = [...s.matchAll(/name contains '([^']+)'/g)].map(x => x[1]);
      return res(200, { files: Object.entries(F).filter(([, f]) => !f.dir && !f.trashed && (nm.includes(f.name) || has.some(h => f.name.includes(h)))).map(([id, f]) => ({ id, name: f.name, parents: f.parents, createdTime: f.createdTime, modifiedTime: f.modifiedTime })) }); }
    if ((m = /files\/([^/?]+)\/copy/.exec(url))) { W.writes.push('copy ' + m[1]); F.CP = { name: body.name, parents: body.parents, createdTime: new Date(W.now).toISOString(), t: clone(F[m[1]].t) }; return res(200, { id: o.copyId || 'CP' }); }
    if ((m = /files\/([^/?]+)\?/.exec(url)) && !q.method) return res(200, { parents: (F[m[1]] || {}).parents || [] });
    if ((m = /spreadsheets\/([^/?:]+)\/values:(\w+)/.exec(url))) {
      const f = F[m[1]]; W.n++; if (o.at && o.at[W.n]) { const r = o.at[W.n](f, W); if (r) return res(r, {}); }
      if (m[2] === 'batchGet') return res(200, { valueRanges: [...du.matchAll(/ranges=([^&]+)/g)].map(x => { W.reads.push(x[1]); const g = parse(x[1]), out = []; for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) { const v = f.t[g.t][colL(c) + r]; row.push(v === undefined ? '' : v); } while (row.length && row[row.length - 1] === '') row.pop(); out.push(row); } while (out.length && !out[out.length - 1].length) out.pop(); return out.length ? { values: out } : {}; }) });
      if (m[2] === 'batchUpdate') { if (o.before) o.before(f); body.data.forEach(d => { W.writes.push(m[1] + ' ' + d.range + ' = ' + d.values[0][0]); const g = parse(d.range), k = colL(g.c1) + g.r1; if (d.values[0][0] === '') delete f.t[g.t][k]; else f.t[g.t][k] = d.values[0][0]; }); if (o.after) { const a = o.after; o.after = null; a(f); } return res(200, {}); }
    }
    throw new Error('가짜 구글에 없는 부름 ' + du);
  }
  function server(b) {   // index.ts의 ledger 단계와 같은 순서(실제 함수는 gsheet-fn-smoke가 봄)
    W.ops.push(b); if (b.step === 'ledgered') { W.notes.push(C.ledgerNote(b)); return { status: 'ok' }; }
    const mode = b.try === true ? 'try' : C.ledgerMode(o.mode); if (mode === 'off' || !b.files) return { status: 'ok', mode };
    if (!C.ledgerDateOk(b.date, W.now)) return { code: 400 };
    const f = C.ledgerFile(b.files, b.chains, 'TOP', b.date); if (!f.ok) return { status: 'held', mode, code: f.code }; if (o.db) return { status: 'retry', mode, code: 'db' };
    const inp = { prop: { buildings: [{ id: 'b1', name: '본관' }, { id: 'b2', name: '신관' }], rooms: Object.fromEntries(Object.keys(o.done).map(k => [k, { b: k.slice(0, 2), no: k.slice(3) }])) }, svc: Object.fromEntries(Object.entries(o.done).map(([k, v]) => [b.date + '__' + k, v]).concat([['2026-12-26__b1-1111', '재실청소']])) };
    return { status: 'go', mode, date: b.date, fileId: f.id, done: C.ledgerDone(inp, b.date) };
  }
  const env = { PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in W.props ? W.props[k] : null), setProperty: (k, v) => { W.props[k] = String(v); } }) }, CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) }, LockService: {}, ScriptApp: { getOAuthToken: () => 'g' }, Utilities: {}, console: { log: x => W.log.push(String(x)), error: x => W.log.push(String(x)) },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } }, UrlFetchApp: { fetch: (url, q) => /supabase\.co/.test(url) ? (r => res(typeof r.code === 'number' ? r.code : 200, r))(server(JSON.parse(q.payload))) : google(url, q || {}) } };
  const api = new Function(...Object.keys(env), src + '\nreturn { ledTick_, ledTry, ledUndo };')(...Object.values(env));
  W.tick = () => api.ledTick_(W.props.SYNC_SECRET); W.try_ = api.ledTry; W.undo = api.ledUndo; W.mv = W.F.S.t; return W;
}
const diff = (a, b) => [M, A].flatMap(t => [...new Set(Object.keys(a[t]).concat(Object.keys(b[t])))].filter(k => a[t][k] !== b[t][k]).map(k => (t === M ? 'm' : 'n') + k)).sort().join(), note = W => W.notes[W.notes.length - 1] || {};
const T0 = sheet();

// ---- ① 밤 23:10: 빈칸에만 ----
{ const W = world(), y25 = JSON.stringify(W.F.Y25), l = W.tick(), n = note(W);
  ok(diff(T0, W.mv) === 'mJ13,mJ14,nI13' && W.mv[M].J13 === '완료' && W.mv[A].I13 === '완료', '빈 완료 칸 3곳(본208 · 본1203 · 신307)에만 「완료」, 나머지는 한 칸도 그대로: ' + diff(T0, W.mv), l);
  ok(n.wrote_ === 'm208,m1203,n307' && n.both === 2 && n.text_ === 'm1507,n309' && n.kind_ === 'm1810' && n.norow_ === 'm999' && n.twice_ === 'n402' && n.sheetonly_ === 'm1112', '못 쓴 방은 까닭별로: 다른 글(띄어쓰기 포함) · 종류 다름 · 줄 없음 · 두 줄 · 표에만 완료', n);
  ok(n.ops === 10 && n.rows === 13 && n.blank === 2 && n.stay === 1 && n.code === 'ok' && n.mode === 'on' && n.when === 'pm', '건수: 줄 13 · OPS 완료 10(12/26 기록은 안 셈) · 둘 다 빔 2 · 채운 것 중 재실 · 전체 1(결정 525로 청소비에 들어갈 수 있는 방)', n);
  const allow = /^'청소표\((본관|신관)\)'!(A12:T12|C2|B2|F13:F300|H13:H300|J13:J300|D13:D300|G13:G300|I13:I300)$/;
  ok(W.reads.every(r => allow.test(r)) && !W.reads.some(r => /본관.*!(I|K|M|N)13|신관.*!(E|H|J|L|M)13/.test(r)), '읽는 칸 = 날짜 · 머리글 · 호수 · 청소 · 완료뿐(비번 · 연락처 · 담당 · 메모는 안 읽음)', [...new Set(W.reads)].join(' '));
  ok(!/7788|010-|가짜담당|12~18|청소x|작4/.test(JSON.stringify(W.ops) + JSON.stringify(W.notes) + W.log.join() + l), '서버 · 실행 기록에 칸 글 없음(건수 · 호수만)');
  ok(JSON.stringify(W.F.Y25) === y25, '지난해 같은 이름 파일은 건드리지 않음');
  const w = W.writes.length; W.now += 3e5; ok(W.tick() === '' && W.writes.length === w, '같은 밤 다음 실행은 아무것도 안 함'); }
// ---- ② 꺼짐 · 세기만 · 시각 ----
{ const W = world({ mode: undefined }); ok(W.tick() === '' && !W.reads.length && !W.writes.length && W.ops.length === 1, '스위치 없음 = 꺼짐(구글을 읽지도 않음)'); W.now += 3e5; W.tick(); ok(W.ops.length === 1, '꺼져 있으면 한 때(23:10 · 08:30)에 한 번만 물음');
  const d = world({ mode: 'dry' }); const l = d.tick(); ok(!d.writes.length && diff(T0, d.mv) === '' && note(d).wrote_ === 'm208,m1203,n307' && note(d).stay === 1 && note(d).mode === 'dry' && /장부\(dry\)/.test(l), '세기만: 쓰지 않고 「썼다면」만', l);
  ok(!Object.keys(d.props).some(k => /^LED_2/.test(k)), '세기만일 때는 "우리가 쓴 칸" 기록을 남기지 않음');
  ok(['23:05', '22:59', '00:10', '08:25', '09:00', '12:00'].every(t => { const x = world({ now: D + 'T' + t + ':00' }); return x.tick() === '' && !x.ops.length; }), '23:10~23:59 · 08:30~08:59 밖에는 서버도 안 부름');
  ok(C.ledgerMode('ON') === 'off' && C.ledgerMode('') === 'off' && !C.ledgerDateOk('2026-12-26', K(D + 'T23:12:00')), '스위치 글자가 정확히 on · dry일 때만, 날짜는 오늘 · 어제만'); }
// ---- ③ 이상하면 한 칸도 쓰지 않음 ----
for (const [nm, o, code] of [
  ['날짜 칸이 다른 날', { files: F => { F.S.t[A].B2 = SER - 1; } }, 'date'], ['칸 자리가 바뀜(담당 앞에 칸 하나)', { files: F => { F.S.t[M].J12 = '특이'; } }, 'cols'], ['청소 머리글이 다름', { files: F => { F.S.t[A].G12 = '종류'; } }, 'cols'],
  ['같은 이름 표가 둘', { files: F => { F.S2 = Object.assign(clone(F.S)); } }, 'dup'], ['표가 폴더 밖', { files: F => { F.D12.parents = ['ELSE']; } }, 'nofile'],
  ['OPS 완료 방의 20% 넘게 줄이 없음', { done: Object.assign({}, DONE, { 'b1-701': '객실청소', 'b1-702': '객실청소', 'b1-703': '객실청소', 'b1-704': '객실청소' }) }, 'many']]) {
  const W = world(o); const b = clone(W.F.S.t); W.tick(); ok(!W.writes.length && diff(b, W.mv) === '' && note(W).code === code && !note(W).wrote, nm + ' → 멈춤 ' + code, note(W)); }
{ const W = world({ files: F => { F.S.modifiedTime = '2026-12-28T14:10:00Z'; } }), l = W.tick(); ok(!W.writes.length && /고치는 중/.test(l) && !W.notes.length, '2분 전에 고친 표 → 쓰지 않고 다음 실행에'); W.now += 6e5; W.tick(); ok(note(W).wrote === 3, '…10분 뒤에는 씀');
  const q = world({ db: 1 }); ok(/다시/.test(q.tick()) && !q.reads.length, '서버가 자료를 못 줌 → 다음 실행에 다시'); }
// ---- ④ 쓰는 사이에 사람이 손댐 ----
{ let W = world({ at: { 3: f => { swap(f.t, M, 13, 17); } } }); W.tick(); ok(W.mv[M].F17 === 208 && W.mv[M].J17 === '완료' && W.mv[M].J13 === undefined && note(W).wrote === 3, '읽은 뒤 정렬 → 다시 읽은 자리로 맞는 방에 씀');
  W = world({ at: { 3: f => { f.t[M].J13 = '완료 직접'; } } }); W.tick(); ok(W.mv[M].J13 === '완료 직접' && note(W).wrote_ === 'm1203,n307', '읽은 뒤 사람이 적음 → 그 칸은 덮지 않음');
  W = world({ before: f => { if (!W.sw) { W.sw = 1; swap(f.t, M, 13, 16); } } }); W.tick(); ok(W.mv[M].F13 === 1507 && W.mv[M].J13 === '청소x' && W.mv[M].F16 === 208 && W.mv[M].J16 === undefined && note(W).code === 'moved' && note(W).missed_ === 'm208', '쓰는 순간 정렬 → 잘못 들어간 방(1507)은 쓰기 전 글로 되돌리고 "확인 못 함 208"', note(W));
  W = world({ after: f => { f.t[M].J18 = '완료'; } }); W.tick(); ok(W.mv[M].J18 === '완료' && note(W).code === 'ok' && note(W).wrote === 3, '확인하는 사이 사람이 다른 방(1111)에 직접 적은 「완료」는 지우지 않음', note(W));
  W = world({ at: { 5: () => 500 } }); W.tick(); ok(note(W).code === 'google' && diff(T0, W.mv) === '', '쓰기 거절 → 한 칸도 안 바뀜, 구글 오류로 알림', note(W));
  W = world({ now: D + 'T23:12:00', at: { 6: f => { f.t[M].C2 = 1; } } }); W.tick(); ok(note(W).code === 'script' && note(W).missed === 3 && Object.keys(JSON.parse(W.props['LED_' + D])).length === 3, '쓴 뒤 다시 읽지 못함 → "확인 못 함" + 되돌리기 기록에는 남김', note(W)); }
// ---- ⑤ 다음 날 08:30: 늦은 완료를 채우고, 되돌린 완료는 우리가 쓴 칸만 비움 ----
{ const W = world(); W.tick(); W.mv[M].J14 = '완료 확인'; W.now = K('2026-12-29T08:32:00'); W.o.done = Object.assign({}, DONE, { 'b1-1111': '재실청소' }); delete W.o.done['b1-208']; delete W.o.done['b1-1203']; delete W.o.done['b1-1204'];
  W.tick(); const n = note(W); ok(W.mv[M].J18 === '완료' && W.mv[M].J13 === undefined && W.mv[M].J14 === '완료 확인' && W.mv[M].J15 === '완료' && n.cleared_ === 'm208' && n.wrote_ === 'm1111' && n.when === 'am' && n.ledger === D, '늦은 1111 채움 · 되돌린 208 비움 · 사람이 고친 1203 · 사람이 적은 1204는 그대로', n);
  const b = clone(W.mv); W.undo(); ok(diff(b, W.mv) === 'mJ18,nI13' && /비움 2 \//.test(W.log[W.log.length - 1]), '되돌리기: 우리가 쓴 「완료」 그대로인 칸만 비움', W.log[W.log.length - 1]);
  const w = W.writes.length; W.undo(); ok(W.writes.length === w || /비움 0/.test(W.log[W.log.length - 1]), '되돌리기를 또 눌러도 더 바뀌는 것 없음', W.log[W.log.length - 1]); }
// ---- ⑥ 복사본 연습 ----
{ const W = world({ mode: undefined, now: D + 'T19:30:00' }); W.try_(); const l = W.log[W.log.length - 1];
  ok(diff(T0, W.mv) === '' && W.writes.every(x => /^copy S$|^CP /.test(x)) && W.F.CP.parents[0] === 'TESTD' && diff(T0, W.F.CP.t) === 'mJ13,mJ14,nI13', '연습: 실제 표는 읽고 복사만, 시험 폴더 복사본에만 씀(스위치 꺼짐과 상관없이)', W.writes.join());
  ok(/채움 3\(그중 재실 · 전체 1\) /.test(l) && /완료 칸 0 · 다른 칸 0/.test(l) && !/^\d{4} 청소표$/.test(W.F.CP.name) && !W.notes.length, '연습 결과 한 묶음: 채운 방 · 달라진 다른 칸 0', l);
  ok(!W.reads.some(r => /신관.*!E|본관.*!M|신관.*!L/.test(r)) && !/7788|010-|가짜담당/.test(l), '연습도 비번 · 연락처 칸은 읽지 않음'); }
{ const W = world({ mode: 'on', now: D + 'T19:30:00', copyId: 'S' }); W.try_(); ok(W.writes.join() === 'copy S' && diff(T0, W.mv) === '' && /멈춤/.test(W.log[W.log.length - 1]), '연습: 복사가 실제 표 번호를 돌려주면 스위치가 켜져 있어도 한 칸도 쓰지 않음'); }
{ const body = n => { const i = src.indexOf('function ' + n + '('); return src.slice(i, src.indexOf('\nfunction ', i + 5)); }, who = f => [...src.matchAll(/^function (\w+)\(/gm)].map(x => x[1]).filter(n => n !== f && body(n).includes(f + '(')).join();
  ok(who('ledPut_') === 'ledRun_' && who('ledRun_') === 'ledTick_,ledTry,ledUndo' && (body('ledTry').match(/ledRun_\(id, /g) || []).length === 1 && !/ledRun_\((?!id, )|ledPut_|ledKeep_/.test(body('ledTry')), '연습(ledTry)이 쓰는 길은 복사본 번호(id)를 받은 ledRun_ 하나뿐: ' + who('ledPut_') + ' ← ' + who('ledRun_')); }
console.log(fail ? `SOME FAIL (${fail})` : 'ALL PASS'); process.exit(fail ? 1 : 0);
