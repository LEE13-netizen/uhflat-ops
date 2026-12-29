// 정산 시뮬레이션(대표 결정 613) — 597 도구의 자료 만들기(settle-fuzz-lib.js)를 불러 쓰고, 597이 덜 본 쪽만 새로 짠다. 자료는 모두 지어낸 값
//   쓰는 법: node sim.js <저장소> <xlsx 모듈> <묶음> <시작 씨앗> <몇 번> [--sec 초] [--show N]
//   year 해 넘김(예약표 두 파일을 진짜 Code.gs settleMerge_로 합침 · 1/1 하루 파일 · 12월만/1월만) / wreck 예약표 · 파일이 여러 꼴로 망가짐(중복 · 환불 빠짐 · 줄/날짜/동/달이 날아감)
//   mask 틀림끼리 서로 가림 / seq 직원 순서(파일 더함 · 두 번 · 다른 달 · 잠김 · 윙스 · 예약표 바뀜, 매번 새 화면과 견줌) / big 큰 금액 · 0원 · 환불 / deep 한 달 큰 자료
//   정답지는 엔진을 부르지 않는다: 예약마다 「예약표에 센 금액 합」과 「파일에서 받아야 할 금액」만 견준다
const [, , ROOT, XM, SUITE, FROM, COUNT] = process.argv, opt = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; }, fs = require('fs'), vm = require('vm'), path = require('path');
const X = require(XM), F = require(path.resolve(ROOT, 'tools/qa/settle-fuzz-lib.js'))(ROOT, X), SHOW = +opt('--show') || 0, SEC = +opt('--sec') || 1e9;
const { rng, gen, ERR, filesOf, sheetOf, bookOf, add, asOf, mkFile, tableOf, cellsTo } = F, L = F.L;
let w = F.world(); const R = { suite: SUITE, cases: 0, runs: 0, viol: {}, err: {}, status: {} }, S0 = [], t0 = Date.now(), J = JSON.stringify;
const note = (k, seed, t) => { const v = R.viol[k] = R.viol[k] || { n: 0, seeds: [] }; v.n++; if (v.seeds.length < 12) v.seeds.push(seed); if (S0.length < SHOW) S0.push(`[${k}] 씨앗 ${seed} — ${t}`); };
const cnt = (a, b) => { const o = R.err[a] = R.err[a] || {}; o[b] = (o[b] || 0) + 1; };
const chKey = c => w.OPS.Settle.recon.findChannelDef(c) || c, l4 = v => String(v || '').replace(/[^A-Za-z0-9]/g, '').slice(-4);
const day = (f, s, W, p) => { R.runs++; return (W || w).SettleDaily.run(f, 0, s, p || null); };
const month = (f, s, M, W, p) => { R.runs++; const q = W || w, l = q.SettleMonth.load(f, s, p || null, 0); return l.errors.length || l.ask ? { l, status: l.ask ? '물음' : '오류', problems: [], J: { why: l.errors.join() } } : Object.assign({ l }, q.SettleMonth.month(M, 0)); };

// ---- 정답지 ----
const HB = ['FFFF00', 'EAD1DC'], sold = x => typeof x.amt === 'number' && (x.memo || x.color && !HB.includes(x.color));
const okRow = t => t.st !== 'cxl' && typeof t.amt === 'number' && t.no;
// 예약표에 센 금액 ↔ 파일에서 받을 금액이 돈으로 맞나(끝수 1원 · 익스 0.02%는 엔진 기준이라 봐줌 — 결정 517 · 601)
function moneyOk(b) {
  const S = b.cells.filter(sold).reduce((q, x) => q + x.amt, 0), live = b.rows.filter(okRow); if (b.rows.some(t => t.st !== 'cxl' && !okRow(t))) return null;
  if (!live.length) return S === 0; const raw = live.reduce((q, t) => q + t.amt, 0);
  if (b.ch === '부킹닷컴') return Math.abs(S - live.reduce((q, t) => q + Math.round(t.amt * (1 - F.rateBk(t.booked) / 100)), 0)) <= 1.01 + (b.cells.length - 1) + (live.length - 1);
  if (b.ch === '익스피디아') return [18, 25].some(p => Math.abs(S - raw * (1 - p / 100)) <= Math.max(2, Math.abs(raw) * 0.0002 + 1) + b.cells.length + live.length);
  if (b.ch === '웹베즈') return Math.abs(S - raw) <= 1.01; return Math.abs(S - raw) < 0.01;
}
const isFile = b => b.kind !== 'direct' && b.kind !== 'nonplat';
const wrongOf = c => c.bk.filter(b => isFile(b) && moneyOk(b) === false);
const brief = b => `${b.p || b.ch}(${b.kind}) ${b.no} ${b.bld} ${b.ci}~${b.co} 정답 ${b.total}${b.mut ? ' [' + b.mut + ']' : ''} 칸 ${b.cells.map(x => x.bld[0] + x.room + '@' + x.d + 'x' + x.n + '=' + x.amt + (x.memo ? '' : '(메모없음)')).join(' ')} 줄 ${b.rows.map(t => t.no + '=' + t.amt + (t.st === 'cxl' ? '취소' : '')).join(' ')}`;
const txt = (c, y) => `${c.M} ${(c.mut || []).join(' + ')} · ${c.bk.filter(b => b.mut).concat(c.bk.filter(b => !b.mut).slice(0, c.bk.length < 7 ? 9 : 0)).map(brief).join(' ;; ')} ||| 일일 ${y.r && y.r.status} ${y.r && y.r.J && y.r.J.why} ${J(((y.r || {}).problems || []).map(p => [p.date, p.roomText, l4(p.resNo), p.sheetAmount, p.platformAmount, p.status, String(p.reason).slice(0, 90)]))} · 월 ${y.m && y.m.status} ${y.m && y.m.J && y.m.J.why} ${J(((y.m || {}).problems || []).map(p => [p.checkin, p.rooms, l4(p.resNo), p.sheet, p.plat, p.label, String(p.why).slice(0, 90)]))}`.slice(0, 3000);

// ---- 어느 결과에나 지켜야 할 것: 숫자가 깨지지 않음 · 전체 = 본관 + 신관 + 동 모름 · 일별 합 = 예약표 합 ----
function badNum(o, p, dep) { if (dep > 7) return ''; if (typeof o === 'number') return Number.isFinite(o) ? '' : p; if (typeof o === 'string') return /\bNaN\b|undefined|\[object|Invalid Date|Infinity/.test(o) ? p + '=' + o.slice(0, 60) : ''; if (o && typeof o === 'object') { if (Array.isArray(o)) { for (let i = 0; i < o.length && i < 400; i++) { const x = badNum(o[i], p + '[]', dep + 1); if (x) return x; } return ''; } for (const k of Object.keys(o)) { if (k === 'book' || k === 'rows') continue; const x = badNum(o[k], p + '.' + k, dep + 1); if (x) return x; } } return ''; }
const cv = (o, f) => Object.values(o || {}).reduce((q, d) => q + Object.values(d).reduce((v, e) => v + (e[f] || 0), 0), 0), near = (a, b, t) => Math.abs(a - b) <= (t || 0.02);
function inv(c, y, seed) {
  const { r, m } = y; if (r && !r.errors.length && !r.ask && !r.outRange) {
    const b = badNum({ s: r.status, p: r.problems, d: r.byDate, b: r.byDateB, c: r.channels, t: r.totals, J: r.J, n: r.notices, i: r.items }, 'r', 0); if (b) note('숫자 · 글이 깨짐(일일) ' + b.replace(/[\d]+/g, 'n').slice(0, 60), seed, b + txt(c, y));
    if (r.byDateB) ['sheet', 'platform'].forEach(f => { const a = cv(r.byDate, f), t = ['main', 'annex', 'none'].reduce((q, k) => q + cv(r.byDateB[k], f), 0); if (!near(a, t, 1.5)) note('일일: 전체 ≠ 본관 + 신관 + 동 모름(' + f + ')', seed, a + ' ≠ ' + t + ' ' + txt(c, y)); });
    if (r.range && r.book && c.bk) { const inR = d => d >= r.range.from && d <= r.range.to, t = c.bk.reduce((q, k) => q + k.cells.filter(x => sold(x) && inR(x.d)).reduce((v, x) => v + x.amt, 0), 0) + c.misc.main.concat(c.misc.annex).filter(x => inR(x[0])).reduce((q, x) => q + x[1], 0); if (!c.noSum && !near(cv(r.byDate, 'sheet'), t)) note('일일: 날짜별 예약표 합 ≠ 예약표 칸 합', seed, cv(r.byDate, 'sheet') + ' ≠ ' + t + ' ' + txt(c, y)); }
    if (r.status === '정상 완료') { const led = w.SettleLedger.sheetByCheckin(r.book, r.range.from, r.range.to, chKey); const D = w.SettleDaily.daysOf(r).filter(s => s.k === 'left' || s.k === 'pre'); if (D.length && !D.every(s => /직접|방법/.test(s.why.join()))) note('일일 「정상 완료」인데 날짜는 ' + D[0].k + ': ' + D[0].why.join().replace(/\d[\d,./]*/g, 'n').slice(0, 60), seed, txt(c, y)); }
  }
  if (m && m.channels) {
    const b = badNum({ s: m.status, p: m.problems, c: m.channels, t: m.totals, J: m.J, l: m.lacks, i: m.items }, 'm', 0); if (b) note('숫자 · 글이 깨짐(월) ' + b.replace(/[\d]+/g, 'n').slice(0, 60), seed, b + txt(c, y));
    ['sheet_total', 'platform_total'].forEach(f => { const a = m.channels.reduce((q, x) => q + x[f], 0), t = ['main', 'annex', 'none'].reduce((q, k) => q + (m.channelsB[k] || []).reduce((v, x) => v + x[f], 0), 0); if (!near(a, t, 1)) note('월: 전체 ≠ 본관 + 신관 + 동 모름(' + f + ')', seed, a + ' ≠ ' + t); });
    if (m.book) { const A = w.SettleSheet.amounts(m.book, m.M, 'all'), P = A.rows.reduce((q, x) => q + x.total, 0) + A.misc.total, D = Object.values(A.dayTotal).reduce((q, x) => q + x, 0), B2 = w.SettleSheet.amounts(m.book, m.M, 'main').total + w.SettleSheet.amounts(m.book, m.M, 'annex').total;
      const two = m.book.some(p => p.ym === m.M && p.bld === 'main') && m.book.some(p => p.ym === m.M && p.bld === 'annex'); if (!near(A.total, P) || !near(A.total, D) || two && !near(A.total, B2)) note('월: 합계 · 플랫폼별 · 날짜별 · 동별 합이 서로 다름', seed, [A.total, P, D, B2].join(' · ')); ['all', 'main', 'annex'].forEach(k => { const E = w.SettleDayMon.explain(w.SettleSheet.visible(m.book), m.M, k, w.SettleSheet.amounts(m.book, m.M, k).total, chKey); if (E && E.rest) note('일자별 합 ↔ 월 합 차이가 설명 안 됨', seed, k + J(E)); }); }
  }
}
// 돈이 틀린 예약이 있는데 「정상 완료」면 안 되고, 하나도 안 틀렸으면 「정상 완료」여야 한다
const inM = (b, M) => b.cells.concat(b.rows.length ? [{ d: b.ci, n: b.n || 1 }] : []).some(x => x.d.slice(0, 7) === M);
function judge(c, y, seed, o) {
  o = o || {}; inv(c, y, seed); const W = wrongOf(c), { r, m } = y, tg = (c.mut || []).slice().sort().join(' + ') || '없음';
  if (r) { if (r.errors.length && !o.err) { note('일일 읽기 오류: ' + r.errors[0].replace(/[\d-]+/g, 'n').slice(0, 60), seed, txt(c, y)); } const inR = b => r.range && b.cells.concat([{ d: b.ci }]).some(x => x.d >= r.range.from && x.d <= r.range.to), WD = W.filter(inR); cnt(tg, '일일 ' + (WD.length ? '틀림 있음 → ' : '틀림 없음 → ') + r.status);
    if (WD.length && r.status === '정상 완료') note('★일일: 틀렸는데 정상 완료 — ' + tg, seed, txt(c, y)); if (!W.length && !c.soft && !o.wait && r.status === '불일치 있음' && r.problems.some(p => !p.soft)) note('일일 헛경고(빨강) — ' + tg + ' : ' + String(r.problems.find(p => !p.soft).status), seed, txt(c, y)); if (!W.length && !c.soft && !o.wait && r.status !== '정상 완료' && !r.problems.length) note('일일: 맞는데 확인 대기 — ' + tg + ' : ' + String(r.J && r.J.why).replace(/\([^)]*\)/g, '').replace(/\d[\d,./]*/g, 'n').slice(0, 60), seed, txt(c, y)); }
  if (m) { const WM = W.filter(b => inM(b, m.M || c.M)); cnt(tg, '월 ' + (WM.length ? '틀림 있음 → ' : '틀림 없음 → ') + m.status); if (WM.length && m.status === '정상 완료') note('★월: 틀렸는데 정상 완료 — ' + tg, seed, txt(c, y)); if (!W.length && !c.soft && !o.wait && m.status === '불일치 있음' && m.problems.some(p => !p.soft)) note('월 헛경고(빨강) — ' + tg + ' : ' + String(m.problems.find(p => !p.soft).label), seed, txt(c, y)); if (!W.length && !c.soft && !o.wait && m.status !== '정상 완료' && !m.problems.length) note('월: 맞는데 확인 대기 — ' + tg + ' : ' + String(m.J && m.J.why).replace(/\([^)]*\)/g, '').replace(/\d[\d,./]*/g, 'n').slice(0, 60), seed, txt(c, y)); }
}
const both = (c, f, s) => ({ r: day(f, s), m: month(f, s, c.M) });

// ---- 망가뜨리기 ---- 칸 · 줄만 바꾼다(정답지는 위에서 다시 센다). soft = 돈이 아니라 자리 · 글자가 달라짐(헛경고 검사 뺌)
const cand = (c, f) => c.bk.filter(b => isFile(b) && !b.gone && !b.anchor && (!f || f(b))), hit = (b, k) => { b.mut = (b.mut ? b.mut + '+' : '') + k; };
const lose = (c, f) => { let n = 0; c.bk.forEach(b => { const k = b.cells.length; b.cells = b.cells.filter(x => !f(x, b)); if (b.cells.length < k) { n++; hit(b, '칸 사라짐'); } }); c.extra = c.extra.filter(x => !f(x, x)); return n; };
const MUT = {
  '환불 줄이 파일에만(예약표는 환불 전 금액)': (c, r) => { const b = r.pick(cand(c, b => b.cells.length && b.rows.length === 1 && okRow(b.rows[0]) && !/부킹|익스/.test(b.ch))); if (!b) return; const v = r.int(5, 30) * 1000; b.rows.push(Object.assign({}, b.rows[0], { amt: -Math.min(v, b.rows[0].amt - 1000) })); hit(b, '환불 미반영'); },
  '환불 줄이 파일에서 빠짐(예약표는 환불 뺀 금액)': (c, r) => { const b = r.pick(cand(c, b => b.rows.some(t => t.amt < 0))); if (!b) return; b.rows = b.rows.filter(t => t.amt >= 0); hit(b, '환불 줄 빠짐'); },
  '전액 환불인데 예약표에 남음': (c, r) => { const b = r.pick(cand(c, b => b.cells.length && b.rows.length === 1 && okRow(b.rows[0]) && !/부킹|익스/.test(b.ch))); if (!b) return; b.rows.push(Object.assign({}, b.rows[0], { amt: -b.rows[0].amt })); hit(b, '전액 환불'); },
  '전액 환불하고 예약표도 비움': (c, r) => { const b = r.pick(cand(c, b => b.cells.length && b.rows.length === 1 && okRow(b.rows[0]) && !/부킹|익스/.test(b.ch))); if (!b) return; b.rows.push(Object.assign({}, b.rows[0], { amt: -b.rows[0].amt })); b.cells = []; c.soft = true; hit(b, '전액 환불 · 칸 비움'); },
  '파일에 같은 줄이 두 번': (c, r) => { const b = r.pick(cand(c, b => b.cells.length && b.rows.length === 1)); if (!b) return; b.rows.push(Object.assign({}, b.rows[0])); hit(b, '파일 줄 두 번'); },
  '예약표에 두 번(다른 방)': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1)); if (!b) return; const x = b.cells[0]; b.cells.push(Object.assign({}, x, { room: c.roomFor(b.bld, x.d, add(x.d, x.n), [x.room]) })); hit(b, '두 방 중복'); },
  '예약표에 두 번(다른 동)': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1)); if (!b) return; const x = b.cells[0], o = b.bld === 'main' ? 'annex' : 'main'; b.cells.push(Object.assign({}, x, { bld: o, room: c.roomFor(o, x.d, add(x.d, x.n)) })); hit(b, '두 동 중복'); },
  '예약표에 세 번': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1)); if (!b) return; const x = b.cells[0]; for (let i = 0; i < 2; i++) b.cells.push(Object.assign({}, x, { room: c.roomFor(b.bld, x.d, add(x.d, x.n), b.cells.map(q => q.room)) })); hit(b, '세 번'); },
  '다음 주에 또 적힘': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && add(b.co, 9) < c.months[2] + '-01' && b.ci.slice(0, 7) === c.M)); if (!b) return; const x = b.cells[0], d = add(x.d, 7); b.cells.push(Object.assign({}, x, { d, n: 1, room: c.roomFor(b.bld, d, add(d, 1)) })); hit(b, '다음 주에 또'); },
  '중복 칸의 번호가 없음': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && b.cells[0].memo)); if (!b) return; const x = b.cells[0]; b.cells.push(Object.assign({}, x, { room: c.roomFor(b.bld, x.d, add(x.d, x.n), [x.room]), memo: x.memo.replace('예약 번호\n' + b.no + '\n', '') })); hit(b, '번호 없는 중복'); },
  '중복 칸이 색만': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && b.cells[0].color && !HB.includes(b.cells[0].color))); if (!b) return; const x = b.cells[0]; b.cells.push(Object.assign({}, x, { room: c.roomFor(b.bld, x.d, add(x.d, x.n), [x.room]), memo: null })); hit(b, '색만 중복'); },
  '예약표 한 줄(방)이 날아감': (c, r) => { const x = r.pick([].concat(...cand(c).map(b => b.cells))); if (x) lose(c, q => q.bld === x.bld && q.room === x.room); },
  '예약표 며칠이 날아감': (c, r) => { const d = c.M + '-' + String(r.int(2, 24)).padStart(2, '0'), e = add(d, r.int(1, 6)); lose(c, q => q.d >= d && q.d < e); },
  '예약표 한 동이 날아감': (c, r) => { const b = r.pick(['main', 'annex']); lose(c, q => q.bld === b && q.d.slice(0, 7) === c.M); },
  '예약표 한 달이 날아감': c => { lose(c, q => q.d.slice(0, 7) === c.M); },
  '금액만 날아감(메모 · 색은 남음)': (c, r) => { const L = r.shuf(cand(c, b => b.cells.length)).slice(0, r.int(1, 3)); L.forEach(b => { b.cells.forEach(x => { x.amt = null; }); hit(b, '금액 빈칸'); }); },
  '금액이 0으로': (c, r) => { const b = r.pick(cand(c, b => b.cells.length)); if (!b) return; b.cells.forEach(x => { x.amt = 0; }); hit(b, '금액 0'); },
  '메모가 모두 날아감(색 · 금액은 남음)': (c, r) => { const b0 = r.pick(['main', 'annex']); c.bk.forEach(b => b.cells.forEach(x => { if (x.bld === b0 && x.memo) { x.memo = null; if (!b.mut) hit(b, '메모 사라짐'); } })); c.soft = true; },
  '색이 모두 날아감(메모 · 금액은 남음)': (c, r) => { const b0 = r.pick(['main', 'annex']); c.bk.forEach(b => b.cells.forEach(x => { if (x.bld === b0) { x.color = null; if (!b.mut) hit(b, '색 사라짐'); } })); c.soft = true; },
  '열이 하루 밀림': (c, r) => { const b0 = r.pick(['main', 'annex']), d0 = c.M + '-' + String(r.int(5, 20)).padStart(2, '0'); let k = 0; c.bk.forEach(b => b.cells.forEach(x => { if (x.bld === b0 && x.d >= d0 && add(x.d, x.n + 1) <= F.ymAdd(c.M, 1) + '-01') { x.d = add(x.d, 1); x.room = c.roomFor(b0, x.d, add(x.d, x.n)); k++; if (!b.mut) hit(b, '하루 밀림'); } })); c.soft = true; c.shift = k; },
  '파일 끝이 잘림': (c, r) => { const p = r.pick(c.plats), L = c.bk.filter(b => b.p === p && b.rows.length); r.shuf(L).slice(0, Math.max(1, Math.ceil(L.length * 0.3))).forEach(b => { b.rows = []; hit(b, '파일에서 잘림'); }); },
  '파일 금액이 모두 수수료 뺀 값': (c, r) => { const L = cand(c, b => /부킹|익스/.test(b.ch) && b.rows.length); L.forEach(b => { b.rows.forEach(t => { t.amt = Math.round(t.amt * 0.82); }); hit(b, '이미 뺀 값'); }); },
  '예약표에 수수료를 안 뺌': (c, r) => { const b = r.pick(cand(c, b => /부킹|익스/.test(b.ch) && b.cells.length === 1 && b.rows.length === 1)); if (!b) return; b.cells[0].amt = b.rows[0].amt; hit(b, '수수료 안 뺌'); },
  '예약표에 수수료를 두 번 뺌': (c, r) => { const b = r.pick(cand(c, b => /부킹|익스/.test(b.ch) && b.cells.length === 1 && b.rows.length === 1)); if (!b) return; b.cells[0].amt = Math.round(b.cells[0].amt * 0.82); hit(b, '수수료 두 번'); },
  '취소 위약금을 예약표에 적음': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && b.rows.length === 1 && !F.FMT[b.p].noState && b.kind !== 'rebook')); if (!b) return; b.rows[0].st = 'cxl'; b.cells[0].amt = Math.round(b.raw / 2); hit(b, '위약금'); },
  '없는 예약이 예약표에': (c, r) => { const p = r.pick(c.plats), b = c.mk(p, 'one'); b.rows = []; c.bk.push(b); hit(b, '유령 예약'); },
  '조기 퇴실인데 예약표만 줄임': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && b.n >= 2 && b.rows.length === 1)); if (!b) return; const x = b.cells[0]; x.amt = Math.round(x.amt / x.n) * (x.n - 1); x.n--; hit(b, '조기 퇴실 금액 줄임'); },
  '연장을 예약표만 늘림': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && b.rows.length === 1 && add(b.co, 1) <= F.ymAdd(c.M, 1) + '-01')); if (!b) return; const x = b.cells[0], u = Math.round(x.amt / x.n); x.n++; x.amt += u; x.room = c.roomFor(b.bld, x.d, add(x.d, x.n), [x.room]); hit(b, '연장'); },
  '연장을 번호 없는 새 칸으로': (c, r) => { const b = r.pick(cand(c, b => b.cells.length === 1 && b.rows.length === 1 && add(b.co, 1) <= F.ymAdd(c.M, 1) + '-01')); if (!b) return; const x = b.cells[0]; b.cells.push({ bld: x.bld, room: c.roomFor(b.bld, b.co, add(b.co, 1)), d: b.co, n: 1, amt: Math.round(x.amt / x.n), color: x.color, memo: `${b.word} - 시험\n연장` }); hit(b, '번호 없는 연장'); }
};
const MN = Object.keys(MUT);
const apply = (c, L, r) => { c.mut = []; L.forEach(k => { const n0 = J(c.bk.map(b => [b.cells, b.rows])); MUT[k](c, r); if (J(c.bk.map(b => [b.cells, b.rows])) !== n0) c.mut.push(k); }); return c; };
const wreck = seed => { const r = rng(seed ^ 0x613613), k = seed % 5 < 3 ? 1 : r.int(2, 3), L = [MN[Math.floor(seed / 5) % MN.length]]; while (L.length < k) L.push(r.pick(MN)); const c = apply(gen(seed, { n: r.int(4, 9), direct: r.p(0.8) ? 0 : 1, nonplat: r.p(0.8) ? 0 : 1 }), L, r); if (!c.mut.length) { R.skip = (R.skip || 0) + 1; return; } const s = sheetOf(bookOf(c), c.months), y = both(c, filesOf(c, 'fast'), s); judge(c, y, seed); };

// ---- 서로 가림: 같은 날 · 같은 플랫폼 · 같은 금액 · 같은 이름을 일부러 많이 두고, 한쪽 틀림이 다른 쪽을 덮게 ----
const flat = (c, r, same) => { const V = r.int(50, 150) * 1000; c.bk.forEach(b => { if (!isFile(b) || b.gone || b.cells.length !== 1 || b.rows.length !== 1 || /부킹|익스/.test(b.ch)) return; const a = V * b.n; b.raw = b.total = a; b.rows[0].amt = a; b.cells[0].amt = a; if (same && r.p(0.7)) { const n0 = b.name; b.name = c.bk[0].name; b.rows.forEach(t => { t.name = b.name; }); b.cells.forEach(x => { if (x.memo) x.memo = x.memo.replace(n0, b.name); }); } }); };
const mask = seed => { const r = rng(seed ^ 0xa5c3), p = r.pick(['아고다', '야놀자', '여기어때', '네이버', '트립닷컴', '디다트래블', '트래블로카', 'FLAT 자체예약', '에어비앤비', '웹베즈']), d = r.int(5, 20), c = gen(seed, { n: 0, plats: r.p(0.7) ? [p] : [p, r.pick(F.PLAT.filter(q => asOf(q) !== asOf(p)))], direct: 0, nonplat: 0 });
  const n = r.int(3, 6), nn = r.pick([1, 1, 2]); for (let i = 0; i < n; i++) { const b = c.mk(r.p(0.85) ? p : r.pick(c.plats), 'one', { ci: c.M + '-' + String(d + (r.p(0.75) ? 0 : r.int(0, 2))).padStart(2, '0'), n: nn, bld: r.p(0.7) ? 'main' : 'annex' }); c.bk.push(b); } flat(c, r, r.p(0.5));
  const A = cand(c, b => b.cells.length === 1 && b.rows.length === 1), a = A[0], b = A[1], e = A[2]; c.mut = [];
  const how = ['한 예약 빠짐 + 다른 예약 두 번', '한 예약 빠짐 + 다른 예약 금액에 얹음', '번호를 옆 예약 것으로 복사', '한 예약 빠짐 + 유령 예약 같은 금액', '파일에서 하나 취소 + 예약표에 하나 빠짐', '서로 번호 바뀜', '세 예약 돌려 바뀜', '빠진 만큼 다른 동에 두 번', '한 예약 빠짐 + 기타 결제로 같은 금액', '한 칸에 두 예약 금액', '없음'][seed % 11], cp = (q, x) => ({ bld: x.bld, room: x.room, d: x.d, n: x.n, amt: q.cells[0].amt, color: q.cells[0].color, memo: q.cells[0].memo });
  if (A.length < 3) return; c.mut = [how]; const xa = a.cells[0], xb = b.cells[0];
  if (/두 번$/.test(how) && !/동/.test(how)) { b.cells.push(cp(b, xa)); a.cells = []; hit(a, '빠짐'); hit(b, '두 번'); }
  else if (/얹음/.test(how)) { xb.amt += xa.amt; a.cells = []; hit(a, '빠짐'); hit(b, '얹음'); }
  else if (/복사/.test(how)) { xa.memo = xb.memo; hit(a, '옆 번호'); c.soft = true; }   // 돈은 맞고 글자만 — 못 찾아도 되는 것이 아니라 따로 셈
  else if (/유령/.test(how)) { const g = c.mk(a.p, 'one', { ci: a.ci, n: a.n, bld: a.bld }); g.rows = []; g.cells = [Object.assign(cp(g, xa), { amt: xa.amt })]; a.cells = []; c.bk.push(g); hit(a, '빠짐'); hit(g, '유령'); }
  else if (/취소/.test(how)) { if (F.FMT[a.p].noState) return; a.rows[0].st = 'cxl'; b.cells = []; hit(a, '취소'); hit(b, '빠짐'); }
  else if (/서로 번호/.test(how)) { const t = xa.memo; xa.memo = xb.memo; xb.memo = t; hit(a, '번호 바뀜'); hit(b, '번호 바뀜'); c.soft = true; c.noSum = false; }
  else if (/돌려/.test(how)) { const xe = e.cells[0], t = xa.memo; xa.memo = xb.memo; xb.memo = xe.memo; xe.memo = t; [a, b, e].forEach(q => hit(q, '번호 돌림')); c.soft = true; }
  else if (/다른 동/.test(how)) { const o = b.bld === 'main' ? 'annex' : 'main'; b.cells.push(Object.assign(cp(b, xb), { bld: o, room: c.roomFor(o, b.ci, b.co) })); a.cells = []; hit(a, '빠짐'); hit(b, '다른 동에도'); }
  else if (/기타 결제/.test(how)) { c.misc[a.bld].push([a.ci, xa.amt]); a.cells = []; hit(a, '빠짐'); }
  else if (/한 칸에/.test(how)) { xb.amt += xa.amt; xb.memo += '\n' + xa.memo; a.cells = []; hit(a, '합쳐 적음'); hit(b, '합쳐 적음'); c.soft = true; }
  else c.mut = [];
  const s = sheetOf(bookOf(c), c.months), y = both(c, filesOf(c, 'fast'), s); judge(c, y, seed);
  // 번호만 바뀐 것: 금액이 같으면 돈은 맞지만, 금액이 다른데 정상 완료면 놓침
  if (/번호/.test(how)) { const G = [a, b, e].slice(0, /돌려/.test(how) ? 3 : 2), dif = new Set(G.map(q => q.total)).size > 1 || new Set(G.map(q => q.ch)).size > 1 || new Set(G.map(q => q.ci)).size > 1; cnt(how + (dif ? ' · 금액이나 날짜 다름' : ' · 금액 · 날짜 같음'), '일일 ' + y.r.status + ' / 월 ' + y.m.status); if (dif && (y.r.status === '정상 완료' || y.m.status === '정상 완료') && new Set(G.map(q => q.total)).size > 1) note('★번호가 바뀌어 예약마다 금액이 틀린데 정상 완료 — ' + how, seed, txt(c, y)); } };

// ---- 해 넘김 ---- 진짜 Code.gs settleMerge_ + Settle.gs로 앞 해 · 새해 예약표를 합쳐 만든 묶음이, 한 파일로 만든 묶음과 같은 판정을 내나
let YG = null, YMAC = null; const yg = () => { if (!YG) { YG = vm.createContext({ console: { log() {} }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) } }); vm.runInContext(fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Settle.gs'), 'utf8'), YG); YMAC = YG.stMac_(L.SALT); } return YG; };
const cut = (B, f) => ({ main: B.main.filter(f), annex: B.annex.filter(f), misc: { main: B.misc.main.filter(x => f([0, x[0]])), annex: B.misc.annex.filter(x => f([0, x[0]])) } });
function twoFiles(c, how) {   // how: 새해(1월 칸은 새 파일에만) · 둘다(앞 해에도 1월이 똑같이) · 앞 해에 1월 옛 값 · 새 파일 비어 있음 · 새 파일 반만
  const G = yg(), B = bookOf(c), Y = '2027-01-01', o = cut(B, x => x[1] < Y), n = cut(B, x => x[1] >= Y); let old = o, neu = n;
  if (how !== '새해에만') old = B; if (how === '앞 해에 옛 금액') { old = JSON.parse(J(B)); ['main', 'annex'].forEach(b => old[b].forEach(x => { if (x[1] >= Y && typeof x[3] === 'number') x[3] += 7000; })); } if (how === '새 파일 비어 있음') neu = { main: [], annex: [], misc: { main: [], annex: [] } }; if (how === '새 파일에 일부만') neu = cut(n, (x, i) => (x[0] + +x[1].slice(-2)) % 3 === 0);
  const mk = (b, start, days) => L.api(Object.assign({}, b, { start, days })), end = F.diff(Y, F.ymAdd('2027-01', 2) + '-01'), r = { file: { modifiedTime: '2026-12-31T10:00:00Z' }, api: mk(old, c.start, F.diff(c.start, F.ymAdd('2027-01', 2) + '-01')), neu: { file: { modifiedTime: '2026-12-31T12:00:00Z' }, api: mk(neu, Y, end) }, y1: Y, months: c.months };
  const x = G.settleMerge_(r), parts = JSON.parse(J(G.stPayload_(x.E, { mac: YMAC, months: x.months }).parts)); return { ok: true, salt: L.SALT, parts, note: x.note }; }
const dig = ({ r, m }) => ({ 판정: [r && r.status, m && m.status], 일일줄: ((r && r.problems) || []).map(p => J([p.date, String(p.room || ''), l4(p.resNo), Math.round(p.sheetAmount || 0), Math.round(p.platformAmount || 0), !!p.soft, p.status])).sort(), 월줄: ((m && m.problems) || []).map(p => J([p.checkin, String(p.rooms || ''), l4(p.resNo), Math.round(p.sheet), Math.round(p.plat), p.label])).sort(), 금액: [r && Math.round(cv(r.byDate, 'sheet') * 100), r && Math.round(cv(r.byDate, 'platform') * 100), m && m.channels ? m.channels.map(x => [x.channel, Math.round(x.sheet_total * 100), Math.round(x.platform_total * 100)]) : null] });
const cmp = (name, a, b, seed, c) => { const A = dig(a), B = dig(b); for (const k of Object.keys(A)) if (J(A[k]) !== J(B[k])) { note(`${name}: ${k}이 다름`, seed, J(A[k]).slice(0, 700) + ' ≠ ' + J(B[k]).slice(0, 700) + ' ||| ' + txt(c, b)); return false; } return true; };
const EN = Object.keys(ERR).filter(e => !/날짜 이상|번호 빈칸|금액 빈칸|외화|모름/.test(e));
const year = seed => { const r = rng(seed ^ 0x2027), M = seed % 2 ? '2026-12' : '2027-01', e = seed % 3 === 0 ? [r.pick(EN)] : [], c = gen(seed, { M, n: r.int(4, 9), kinds: ['one', 'one', 'multi', 'cross', 'cross', 'rates', 'prev', 'prev', 'rooms', 'move', 'parts', 'rebook', 'refund'], errs: e, direct: 0, nonplat: 0, noAnchor: seed % 7 === 0 }), how = ['새해에만', '둘 다 똑같이', '앞 해에 옛 금액', '새 파일 비어 있음', '새 파일에 일부만'][Math.floor(seed / 2) % 5];
  c.mut = [M + ' ' + how + (e.length ? ' · ' + e[0] : '')]; const E = c.bk.filter(b => b.err.length);
  const s1 = sheetOf(bookOf(c), c.months); let s2; try { s2 = twoFiles(c, how); } catch (x) { note('두 파일 합치기가 멈춤: ' + x.message.slice(0, 60), seed, x.stack.slice(0, 300)); return; }
  const f = filesOf(c, 'fast'), a = both(c, f, s1), b = both(c, f, s2); if (/예약표 자료 없음/.test((b.r.J || {}).why + (b.m.J || {}).why)) cnt('해 넘김: 그 동 · 그 달에 유상 칸이 하나도 없어 「자료 없음」(판정은 확인 대기 쪽)', how); else cmp('예약표 두 파일 ≠ 한 파일(' + how + ')', a, b, seed, c); inv(c, b, seed);
  // 1/1 하루 파일 · 12월 파일만 · 1월 파일만
  const D = [['1/1 하루 파일', t => t.ci === '2027-01-01'], ['12/31 하루 파일', t => t.ci === '2026-12-31'], ['12월 체크인만', t => t.ci.slice(0, 7) === '2026-12'], ['1월 체크인만', t => t.ci.slice(0, 7) === '2027-01']];
  D.forEach(([n, g]) => { const fs1 = filesOf(c, 'fast', g); if (!fs1.length) return; const on = E.filter(b => b.rows.some(g) && !b.monthOnly), one = /하루/.test(n), y = { r: day(fs1, s2) }; if (y.r.errors.length) { note(n + ' 오류: ' + y.r.errors[0].slice(0, 50), seed, txt(c, y)); return; } inv(c, y, seed);
    if (on.some(b => moneyOk(b) === false || !b.soft) && y.r.status === '정상 완료') note('★' + n + ': 틀렸는데 정상 완료 — ' + on.map(b => b.err.join() + '[' + b.ch + ']').join(), seed, txt(c, y));
    if (!E.length && y.r.problems.some(p => !p.soft)) note(n + ': 헛경고(빨강) ' + y.r.problems.find(p => !p.soft).status, seed, txt(c, y));
    if (!one) { const mm = n.slice(0, 2) === '12' ? '2026-12' : '2027-01'; if (c.months.includes(mm)) { const z = { r: y.r, m: month(fs1, s2, mm) }; inv(c, z, seed); if (z.m.status === '정상 완료' && on.some(b => moneyOk(b) === false && inM(b, mm))) note('★' + n + ' 월 정산: 틀렸는데 정상 완료 — ' + on.map(b => b.err.join() + '[' + b.ch + ']').join(), seed, txt(c, z)); if (!E.length && z.m.problems.some(p => !p.soft)) note(n + ' 월 정산(' + (mm === c.M ? '보는 달' : '옆 달') + '): 헛경고(빨강) ' + z.m.problems.find(p => !p.soft).label, seed, txt(c, z)); cnt('해 넘김 ' + n, '월 ' + (E.length ? '틀림 심음 ' : '맞음 ') + z.m.status); } } cnt('해 넘김 ' + n, '일일 ' + (E.length ? '틀림 심음 ' : '맞음 ') + y.r.status); }); };

// ---- 직원 순서: 한 화면에서 이어서 한 것 = 새 화면에서 마지막 상태로 한 번에 한 것 ----
const lockF = f => { const cf = X.CFB.utils.cfb_new(); X.CFB.utils.cfb_add(cf, '/EncryptedPackage', Buffer.alloc(64, 7)); X.CFB.utils.cfb_add(cf, '/EncryptionInfo', Buffer.alloc(64, 5)); return { name: '잠김 ' + f.name, bytes: new Uint8Array(X.CFB.write(cf, { type: 'buffer' })), sha256: 'lock' + f.sha256 }; };
const seq = seed => { const r = rng(seed ^ 0x5e9), c = gen(seed, { n: r.int(4, 8), errs: r.p(0.5) ? [] : [r.pick(EN)], direct: r.int(0, 2), nonplat: 0, plats: r.shuf(F.PLAT).filter((p, i, a) => a.findIndex(q => asOf(q) === asOf(p)) === i).slice(0, 3) }), c2 = gen(seed ^ 0x7777, { n: 3, M: F.ymAdd(c.M, r.pick([-1, 1])), plats: c.plats.slice(0, 1), direct: 0, nonplat: 0 });
  c.mut = c.bk.filter(b => b.err.length).map(b => b.err.join()); let s = sheetOf(bookOf(c), c.months); const all = filesOf(c, 'fast'), other = filesOf(c2, 'fast'); let F0 = [], hist = [], b0 = null;
  const W2 = seed % 4 === 0 ? F.world() : null, steps = r.int(4, 7);
  for (let i = 0; i < steps; i++) { const left = all.filter(f => !F0.includes(f)), op = r.pick(['파일 더함', '파일 더함', '파일 더함', '같은 파일 또', '다른 달 파일', '파일 뺌', '잠긴 파일', '예약표 금액 바뀜', '예약표 되돌림', '신관 자료 늦음', '순서 섞음', '모르는 파일']); hist.push(op);
    if (op === '파일 더함') { if (left.length) F0 = F0.concat(left[0]); } else if (op === '같은 파일 또') { if (F0.length) F0 = F0.concat(Object.assign({}, r.pick(F0), { name: '사본.xlsx' })); } else if (op === '다른 달 파일') F0 = F0.concat(other[0]); else if (op === '파일 뺌') F0 = F0.slice(0, -1); else if (op === '잠긴 파일') { if (all[0]) F0 = F0.concat(lockF(all[0])); }
    else if (op === '예약표 금액 바뀜') { const b = r.pick(cand(c, b => b.cells.length && typeof b.cells[0].amt === 'number')); if (b && !b0) { b0 = [b.cells[0], b.cells[0].amt]; b.cells[0].amt += r.pick([1000, -1000, 50000]); s = sheetOf(bookOf(c), c.months); } } else if (op === '예약표 되돌림') { if (b0) { b0[0].amt = b0[1]; b0 = null; s = sheetOf(bookOf(c), c.months); } } else if (op === '신관 자료 늦음') s = Object.assign({}, s, { parts: s.parts.filter(p => p.bld === 'main' || p.ym !== c.M) }); else if (op === '순서 섞음') F0 = r.shuf(F0); else if (op === '모르는 파일') F0 = F0.concat(mkFile('메모장', [['가', '나'], ['1', '2']], 'fast'));
    if (r.p(0.3)) w.SettleBld && w.SettleBld.set && (() => { try { w.SettleBld.set(r.pick(['all', 'main', 'annex']), true); } catch (e) {} })();
    let y; try { y = { r: day(F0, s) }; y.m = month(F0, s, c.M); } catch (e) { note('직원 순서 중 멈춤: ' + e.message.slice(0, 70), seed, hist.join(' → ') + ' ' + e.stack.slice(0, 400)); return; } if (!F0.length) continue; c.noSum = true; inv(c, y, seed);
    if (y.r.status === '정상 완료') { const need = new Set(c.bk.filter(b => isFile(b) && b.cells.some(sold) && b.ci >= y.r.range.from && b.ci <= y.r.range.to && !b.gone).map(b => b.ch.replace(/ /g, ''))), has = F0.map(f => f.name); [...need].forEach(p => { if (!all.some(f => F0.some(q => q.sha256 === f.sha256) && f.name.startsWith(p)) && !(p === '에어비앤비')) note('파일을 빠뜨렸는데 정상 완료', seed, p + ' ' + has.join() + hist.join(' → ') + txt(c, y)); }); if (wrongOf(c).some(b => b.ci >= y.r.range.from && b.ci <= y.r.range.to)) note('★직원 순서: 틀렸는데 일일 정상 완료', seed, hist.join(' → ') + txt(c, y)); if (F0.some(f => /잠김|메모장/.test(f.name))) note('★못 읽은 파일이 있는데 일일 정상 완료', seed, hist.join(' → ')); }
    if (y.m.status === '정상 완료' && F0.some(f => /잠김|메모장/.test(f.name))) note('★못 읽은 파일이 있는데 월 정상 완료', seed, hist.join(' → '));
    if (i === steps - 1) { const q = W2 || F.world(), z = { r: day(F0, s, q), m: month(F0, s, c.M, q) }; cmp('이어서 한 것 ≠ 새 화면', z, y, seed, c); const F1 = r.shuf(F0), v = { r: day(F1, s), m: month(F1, s, c.M) }; if (!v.r.ask && !y.r.ask) cmp('올린 순서만 바꿈', y, v, seed, c); } } };

// ---- 큰 금액 · 0원 · 소수 · 환불 ----
const big = seed => { const r = rng(seed ^ 0xb16), c = gen(seed, { n: r.int(3, 7), kinds: ['one', 'multi', 'cross', 'refund', 'rooms', 'rooms2', 'move', 'parts', 'prev'], direct: 0, nonplat: 0 }), how = ['0원 숙박(파일 · 예약표 모두 0)', '0원인데 예약표에 금액', '파일은 금액, 예약표 0', '백 배 큰 금액', '천만 원대', '원 아래 소수', '무료 숙박을 "무료"로', '마이너스 예약표 금액', '0원 숙박 예약표 빈칸'][seed % 9]; c.mut = [how];
  const b = r.pick(cand(c, b => b.cells.length === 1 && b.rows.length === 1 && !/부킹|익스/.test(b.ch))); if (!b) return; const x = b.cells[0], t = b.rows[0]; hit(b, how);
  if (/모두 0/.test(how)) { x.amt = 0; t.amt = 0; } else if (/^0원인데/.test(how)) t.amt = 0; else if (/예약표 0$/.test(how)) x.amt = 0; else if (/백 배/.test(how)) x.amt *= 100; else if (/천만/.test(how)) { x.amt = t.amt = r.int(1e7, 9.9e8); } else if (/소수/.test(how)) { t.amt = t.amt + r.pick([0.5, 0.25, 0.49, 0.999]); x.amt = r.p(0.5) ? t.amt : Math.round(t.amt); if (x.amt !== t.amt) c.soft = true; } else if (/"무료"/.test(how)) { x.amt = '무료'; t.amt = 0; c.soft = true; } else if (/마이너스/.test(how)) x.amt = -x.amt; else { x.amt = null; t.amt = 0; c.soft = true; }
  const s = sheetOf(bookOf(c), c.months), y = both(c, filesOf(c, 'fast'), s); if (/소수/.test(how) && c.soft) { inv(c, y, seed); cnt(how, y.r.status + ' / ' + y.m.status); return; } judge(c, y, seed); };

// ---- 큰 한 달: 예약 120~260건, 틀림 0~6 ----
const deep = seed => { const r = rng(seed ^ 0xdee9), k = seed % 3 ? r.int(1, 6) : 0, c = apply(gen(seed, { n: r.int(120, 260), rooms: 90, plats: r.shuf(F.PLAT).filter((p, i, a) => a.findIndex(q => asOf(q) === asOf(p)) === i).slice(0, r.int(5, 9)), direct: r.int(0, 4), nonplat: r.int(0, 4) }), Array.from({ length: k }, () => r.pick(MN.filter(m => !/한 달|한 동|모두/.test(m)))), r), s = sheetOf(bookOf(c), c.months), y = both(c, filesOf(c, 'fast'), s); judge(c, y, seed);
  wrongOf(c).filter(b => inM(b, c.M) && b.ci.slice(0, 7) === c.M).forEach(b => { const v = (y.r.miss || []).concat(y.m.miss || []).some(p => b.cells.some(x => p.d === x.d)) || y.r.problems.concat(y.m.problems).some(p => l4(p.resNo) === l4(b.no) || b.cells.some(x => (p.date || p.checkin) === x.d && String(p.room || p.rooms).split(/\s*·\s*/).map(q => q.replace(/\D/g, '')).includes((x.bld === 'annex' ? '3' : '') + x.room))); cnt('큰 달: 틀린 예약', v ? '보임' : '안 보임'); if (!v) note('큰 달: 틀린 예약이 목록에 없음 — ' + b.mut, seed, brief(b) + ' ' + y.r.status + ' ' + y.r.J.why); }); };

// ---- 특이사항을 적은 뒤 · 직접 확인한 뒤 금액이 또 바뀜 ----
const iss = (p, i) => ({ id: 'n' + i, kind: 'daily', occurred_on: p.date, room: w.SettleIssues.roomKey(p.roomText || p.room || ''), res_last4: w.SettleIssues.last4(p.resNo) || null, amount_before: p.sheetAmount, amount_after: null, cause: '시험', created_at: '2027-02-01T00:00:0' + (i % 10) + 'Z' });
const after = seed => { const r = rng(seed ^ 0xaf7), c = gen(seed, { n: r.int(3, 6), errs: ['금액 다름'], direct: 0, nonplat: 0 }), f = filesOf(c, 'fast'), y = day(f, sheetOf(bookOf(c), c.months)), P = y.problems.filter(p => !p.fromMonth); if (!P.length) return; const I = P.map(iss), dv = (q, d, L) => w.SettleDayState.of({ d, r: q, bld: 'all', issues: L, led: null, direct: [] }), D = P[0].date, s0 = dv(y, D, I); if (s0.k !== 'done') return cnt('특이사항 뒤 바뀜', '처음부터 ' + s0.k);
  const b = c.bk.find(b => b.err.length), x = b.cells.find(q => typeof q.amt === 'number' && q.amt > 0); if (!x) return; x.amt += r.pick([13000, 250000, -7000]); if (moneyOk(b) !== false) return; const y2 = day(f, sheetOf(bookOf(c), c.months)), s1 = dv(y2, D, I); cnt('특이사항 뒤 바뀜', '틀린 금액이 또 바뀐 뒤 날짜 상태 ' + s1.k); if (s1.k === 'done' || s1.k === 'ok') note('특이사항을 적은 뒤 예약표 금액이 또 달라졌는데 「정리됨」 그대로', seed, brief(b) + ' ' + J(I.map(q => [q.occurred_on, q.room, q.amount_before])) + ' → ' + J(y2.problems.map(p => [p.date, p.roomText, p.sheetAmount, p.platformAmount])));
  // 다른 예약에 새로 생긴 틀림이 옛 특이사항에 덮이면 안 됨
  const o = r.pick(cand(c, q => !q.err.length && q.cells.length === 1 && q.ci === b.ci)); if (o) { o.cells[0].amt += 9000; const y3 = day(f, sheetOf(bookOf(c), c.months)), s3 = dv(y3, D, I); if (s3.k === 'done') note('★같은 날 다른 예약의 새 틀림이 옛 특이사항에 덮임', seed, brief(b) + ' ;; ' + brief(o)); cnt('특이사항 뒤 바뀜', '다른 예약 새 틀림 ' + s3.k); } };

const plan = { after, year, wreck, mask, seq, big, deep };
for (let i = 0, seed = +FROM; i < +COUNT && Date.now() - t0 < SEC * 1000; i++, seed++) { F.clearReg(); R.cases++; try { plan[SUITE](seed); } catch (e) { note('시험이 멈춤: ' + String(e && e.message || e).slice(0, 80), seed, String(e && e.stack || '').split('\n').slice(0, 5).join(' ')); } }
R.sec = Math.round((Date.now() - t0) / 100) / 10; S0.forEach(x => console.error(x)); console.log(J(R));
