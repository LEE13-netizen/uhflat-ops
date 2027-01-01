// 새 예약표로 옮긴 것 알아보기(대표 결정 637 C · DB 규칙 0124) — 판정(resv-sync-core BOOK)을 하루하루 흉내 낸 자료로. 지어낸 자료만, 시각은 정해 둔 값. 실행: node tools/qa/sheet-move-test.js <저장소>
//   막을 것: 복사본(복사 직후 몇 분 고쳐진 것 포함) · 본사 새해 파일 · 다른 지점으로 저절로 바뀜 / 쓰던 파일이 사라졌을 때 저절로 넘어감 / 진짜 옮겼는데 끝내 모름
//   DB의 세는 법(gsheet_book_seen)은 seen()이 흉내 낸다 — 진짜 SQL은 tools/qa/sql/0124-resv-book-test.sql
const path = require('path'), ROOT = path.resolve(process.argv[2] || '.'), fs = require('fs');
global.window = global; require(ROOT + '/js/seocho-ct.js'); const F = ROOT + '/supabase/functions/_shared/resv-sync-core.js'; require(F); const CORE = OPS.ResvSyncCore;
let fail = 0, n = 0; const ok = (c, m, x) => { n++; console.log((c ? '[PASS] ' : '[FAIL] ') + m + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 300))); if (!c) fail++; };
const at = s => Date.parse(s + '+09:00'), iso = t => new Date(t).toISOString(), M = 60e3, H = 60 * M;
// files = { id: { edits: [시각…], same: 내용이 같은가 { rooms, nights }, born } } · pin 'A'. 5분마다 묻고, 살펴보기는 그 자리에서 끝난 것으로 친다
function run(files, from, to, o = {}) {
  const C = o.core || CORE, db = {}, out = { moved: null, peeks: 0, sure: 0 }; const modOf = (id, t) => { let m = null; for (const e of files[id].edits) if (e <= t) m = e; else break; return m; };
  for (let t = from; t <= to; t += (o.step || 10) * M) {
    if (files.A.gone && t >= files.A.gone) { const L = seen(''); const p = C.peekOf(L, t, true); if (p) { db[p.id].peekAt = iso(t); db[p.id].peekMod = p.mod; out.peeks++; } out.goneCands = L.length; continue; }
    const base = modOf('A', t); if (C.quietH(iso(base), t) < C.BOOK.WATCH_H) continue;
    const L = seen(iso(base)); if (!C.isQuiet(iso(base), t)) continue;
    const s = C.sureOf(L, t); if (s) { out.moved = s.id; out.at = t; return out; }
    const p = C.peekOf(L, t, false); if (p) { const c = db[p.id], w = files[p.id].same; c.peekAt = iso(t); c.peekMod = p.mod; c.rooms = w.rooms; c.nights = w.nights; c.fail = w.fail; out.peeks++; }
    function seen(b) { Object.keys(files).forEach(id => { if (id === 'A') return; const m = modOf(id, t); if (!m || (files[id].born || 0) > t) return; const mod = iso(m), c = db[id] = db[id] || { id, mod, base: b, mods: 0 };
      if (c.base !== b) { c.mods = 0; c.first = c.last = null; } else if (c.mod !== mod) { c.mods++; c.first = c.first || mod; c.last = mod; } c.mod = mod; c.base = b; c.noAuto = files[id].noAuto; }); return Object.values(db); }
  } return out; }
const every = (a, b, gap) => { const L = []; for (let t = a; t < b; t += gap * M) L.push(t); return L; };
const D = at('2027-01-10T00:00:00'), work = (from, to, gap = 15) => every(from, to, gap), OKS = { rooms: 100, nights: 97 };
// ---- 정해진 경우 ----
{ let r = run({ A: { edits: work(D, D + 72 * H) }, G: { edits: [D + 18 * H + 20 * M, D + 18 * H + 24 * M, D + 18 * H + 27 * M], born: D + 18 * H, same: { rooms: 100, nights: 100 } } }, D, D + 72 * H);
  ok(!r.moved && !r.peeks, '① 쓰던 예약표가 멀쩡하면 내용이 똑같은 복사본은 읽어 보지도 않음(후보 아님)', r);
  r = run({ A: { edits: work(D, D + 72 * H) }, G: { edits: work(D + 5 * H, D + 72 * H, 7), same: { rooms: 100, nights: 100 } } }, D, D + 72 * H); ok(!r.moved && !r.peeks, '① 복사본을 하루 종일 고쳐도(실험) 쓰던 예약표가 살아 있으면 그대로', r);
  r = run({ A: { edits: work(D, D + 10 * H), gone: D + 12 * H }, G: { edits: work(D, D + 72 * H, 20), same: { rooms: 100, nights: 100 } } }, D, D + 72 * H); ok(!r.moved && r.peeks > 0 && r.goneCands === 1, '② 쓰던 예약표가 사라지면 저절로 바꾸지 않고, 살펴본 결과만 사람에게 보임', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, G: { edits: every(D + 18 * H + 20 * M, D + 18 * H + 28 * M, 1), born: D + 18 * H, same: { rooms: 100, nights: 100 } } }, D, D + 40 * H); ok(!r.moved && !r.peeks, '③ 쓰던 예약표가 조용해도, 복사 직후 7분 동안 여러 번 고쳐진 것은 옮긴 것이 아님', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, B: { edits: [D - 300 * H, D + 11 * H, D + 11 * H + 20 * M, D + 11 * H + 40 * M, D + 12 * H], same: OKS } }, D, D + 40 * H); ok(!r.moved, '본사 파일이 오래 멈췄다가 1시간 동안 4번 고쳐짐: 2시간이 안 됨', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, B: { edits: [D - 300 * H].concat(work(D + 10 * H, D + 40 * H)), same: OKS } }, D, D + 40 * H); ok(r.moved === 'B' && r.at - (D + 10 * H) < 7 * H, '진짜로 옮김(10시부터 새 파일에 적음): 7시간 안에 알아봄 · ' + ((r.at - D) / H).toFixed(1) + '시', r);
  const night = D + 23 * H; r = run({ A: { edits: work(D, night) }, B: { edits: work(night, D + 60 * H), same: OKS } }, D, D + 60 * H); ok(r.moved === 'B' && new Date(r.at + 9 * H).getUTCHours() >= 12 && r.at - night < 15 * H, '밤 11시에 옮김: 다음 날 낮 1시쯤 알아봄', [iso(r.at + 9 * H)]);
  r = run({ A: { edits: work(D, D + 10 * H) }, O: { edits: work(D, D + 40 * H, 9), same: { rooms: 0, nights: 0 } } }, D, D + 40 * H); ok(!r.moved && r.peeks >= 1 && r.peeks <= 30, '다른 지점 예약표(호수 0%)가 바쁘게 고쳐져도 바꾸지 않음 · 읽어 보기는 1시간에 한 번', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, B: { edits: work(D + 10 * H, D + 40 * H), same: { rooms: 100, nights: 80 } } }, D, D + 40 * H); ok(!r.moved, '호수는 같지만 예약이 80%만 같음(오래전 복사본): 바꾸지 않음', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, B: { edits: work(D + 10 * H, D + 40 * H), same: OKS }, C: { edits: work(D + 10 * H, D + 40 * H, 20), same: OKS } }, D, D + 40 * H); ok(!r.moved, '똑같아 보이는 파일이 둘: 정하지 않음(사람이 고름)', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, B: { edits: work(D + 10 * H, D + 40 * H), same: OKS, noAuto: true } }, D, D + 40 * H); ok(!r.moved, '되돌린 적이 있는 파일: 저절로 다시 바꾸지 않음', r);
  r = run({ A: { edits: work(D, D + 10 * H) }, B: { edits: work(D + 10 * H, D + 40 * H), same: { fail: 'head' } } }, D, D + 40 * H); ok(!r.moved, '읽지 못하는 파일(탭 이름 다름): 바꾸지 않음', r);
  r = run({ A: { edits: work(D, D + 10 * H).concat(every(D + 13 * H, D + 60 * H, 300)) }, B: { edits: work(D + 10 * H, D + 60 * H), same: OKS } }, D, D + 60 * H); ok(!r.moved, '두 예약표에 함께 적는 중(쓰던 것도 5시간마다): 바꾸지 않음', r); }
{ const no = ['테트리스 실험 사본 (연동 안 됨)', '예약표 실험 (연동 안 됨)', '01. 2027 [가짜] 예약표 (연동안됨)', '01. 2026 [가짜] 예약표  - 복사본', '01. 2026 [가짜] 예약표의 사본'.normalize('NFD'), 'Copy of 01. 2026 [가짜] 예약표', 'ㅁㅁㅁㅁㅁ', '2027 객실 현황', '예약표 백업 1월', '예약표 양식'], yes = ['01. 2027 [가짜] 예약표', '[가짜] 27년 예약표', '01. 2027 [가짜] 예약표(최종)', '01. 2027 [가짜] 예약표'.normalize('NFD')];
  ok(no.every(x => !CORE.candName(x)) && yes.every(x => CORE.candName(x)), '이름: 실험 사본 · 「연동 안 됨」 · 복사본 · 뜻 없는 이름은 몇 시간을 고쳐도 후보가 아님', [no.filter(CORE.candName), yes.filter(x => !CORE.candName(x))]); }
// ---- 내용 견주기 ----
{ const nos = Array.from({ length: 30 }, (_, i) => String(501 + i)), prop = { rooms: Object.fromEntries(nos.flatMap(x => [['main-' + x, {}], ['annex-' + x, {}]])) }, NOW = at('2027-01-10T15:00:00'), sp = i => [['2027-01-0' + (5 + i % 4), '2027-01-' + (12 + i % 9)], ['2027-01-' + (21 + i % 3), '2027-01-28']];
  const stay = Object.fromEntries(nos.flatMap((x, i) => [['main-' + x, sp(i).map(c => c.slice())], ['annex-' + x, sp(i + 1).map(c => c.slice())]])), back = d => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10), book = (k = 0) => ({ main: Object.fromEntries(nos.map((x, i) => [x, sp(i).map(c => [c[0], back(c[1])])])), annex: Object.fromEntries(nos.map((x, i) => [x, sp(i + 1 + k).map(c => [c[0], back(c[1])])])) }), m = (r, p = prop) => CORE.matchBook(r, p, stay, null, NOW);
  ok(JSON.stringify(m(book())) === '{"rooms":100,"nights":100}', '같은 내용 = 100 · 100', m(book()));
  const split = book(); split.main['501'] = [['2027-01-05', '2027-01-08'], ['2027-01-09', '2027-01-11'], ['2027-01-21', '2027-01-27']]; ok(m(split).nights === 100, '같은 숙박을 두 칸으로 나눠 적어도 같음', m(split));
  const jan = book(); Object.values(jan).forEach(R => Object.keys(R).forEach(k => { R[k] = R[k].filter(c => c[0] >= '2027-01-06'); })); ok(m(jan).nights < 95, '지난 예약이 빠진 덜 채운 파일은 걸림', m(jan));
  const far = { main: Object.fromEntries(Object.entries(book().main).map(([k, v]) => [String(+k + 400), v])), annex: book().annex }; ok(m(far).rooms === 0, '한 동 호수가 다르면 0%(낮은 쪽)', m(far));
  ok(m({ main: book().main }).rooms === 0, '한 동 탭이 없으면 0%'); ok(m(null) === null && CORE.matchBook(book(), {}, stay, null, NOW) === null && m({ main: { '501': 'x', '__proto__': 1, '502': [['가', '나'], null, 5] }, annex: [] }).nights === 0, '이상한 모양은 오류 없이 0 또는 못 견줌'); }
// ---- 무작위: 30일씩. 옮기지 않은 달에는 절대 바뀌지 않고, 옮긴 달에는 하루 반 안에 새 파일로 ----
function many(core, N) {
  let sd = 637; const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a), res = { wrong: 0, move: 0, got: 0, late: 0, runs: N, max: 0 };
  for (let k = 0; k < N; k++) {
    const end = D + 8 * 24 * H, mv = rnd() < 0.4 ? D + R(1, 5) * 24 * H : 0, A = [], B = [], G = []; const day = t => { const h = new Date(t + 9 * H).getUTCHours(); return h >= 10 && h < 23; };
    // 운영 기록과 같은 간격: 낮 5~70분 · 밤 20~230분
    for (let t = D - H; t < (mv || end); t += (day(t) ? R(5, 70) : R(20, 230)) * M) A.push(t);
    B.push(D - R(100, 400) * H); if (!mv) for (let j = 0; j < 3; j++) { let t = D + R(0, 7.5) * 24 * H; for (let q = 0; q < R(1, 12); q++) { B.push(t); t += R(1, 15) * M; } } else for (let t = mv + R(0, 30) * M; t < end; t += (day(t) ? R(5, 70) : R(20, 230)) * M) B.push(t);
    // 복사본: 몇 분만 고친 것과 몇 시간씩 실험한 것(595)이 섞임 · 옮긴 뒤에 생긴 것도
    const g0 = D + R(0, 6) * 24 * H, ex = rnd() < 0.5, gn = ex ? R(10, 40) : R(1, 15); for (let t = g0, q = 0; q < gn; q++) { G.push(t); t += R(1, ex ? 30 : 12) * M; } B.sort((a, b) => a - b);
    const r = run({ A: { edits: A }, B: { edits: B, same: OKS }, G: { edits: G, born: g0, same: { rooms: 100, nights: 100 } } }, D, end, { core });
    if (r.moved && (!mv || r.moved !== 'B' || r.at < mv)) res.wrong++; if (mv) { res.move++; if (r.moved === 'B') { res.got++; res.max = Math.max(res.max, (r.at - mv) / H); if (r.at - mv > 36 * H) res.late++; } } }
  return res; }
{ const r = many(CORE, 400); ok(r.wrong === 0, '무작위 ' + r.runs + '주(8일씩): 옮기지 않았는데 바뀐 것 0', r); ok(r.got === r.move && !r.late, '무작위: 진짜로 옮긴 ' + r.move + '번을 모두 알아봄 · 가장 늦은 것 ' + r.max.toFixed(1) + '시간', r); }
// ---- 일부러 낸 고장을 잡는가 ----
{ const src = fs.readFileSync(F, 'utf8'), mut = (a, b) => { if (src.split(a).length !== 2) throw new Error('고장 자리 없음: ' + a); const G = { OPS: { SeochoCT: OPS.SeochoCT } }; new Function('window', 'globalThis', src.replace(a, b))(G, G); return G.OPS.ResvSyncCore; };
  for (const [nm, a, b] of [['조용함을 보지 않음', 'quietH(mod, nowMs) >= QUIET_H && dayHours(m, nowMs) >= QUIET_DAY_H', 'true'], ['2시간을 보지 않음', 'b - a >= BOOK.SPAN_H * HOUR', 'true']]) { const r = many(mut(a, b), 400); ok(r.wrong > 0, '고장 「' + nm + '」이면 잘못 바꿈 ' + r.wrong + '번(그래서 위 시험이 잡음)', r); } }
console.log(fail ? '새 예약표 알아보기 시험: 실패 ' + fail : '새 예약표 알아보기 시험: 통과 ' + n); process.exit(fail ? 1 : 0);
