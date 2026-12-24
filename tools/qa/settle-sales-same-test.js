// 보관함 「월 매출」 = 정산 「월 정산」 = 시트 합계 (2026-12-24 대표 지적 "시트랑 너무달라") — 지어낸 예약표만, 실제 금액 · 손님 정보 없음
//   시트 월 집계표처럼 달성매출 = SUM(그 달 칸), 판매가능 · 판매완료 = COUNTA … COUNTIF 칸을 만들고, 기대값은 이 파일이 칸을 직접 더해 낸다(엔진과 따로).
//   실제 길 그대로: 시트 API 모양 → Settle.gs(구글 쪽) → 서버 검사 → 화면 합계(settle/sheet-mode.js) · 보관함(js/sales.js fromSync · month)
//   쓰는 법: node settle-sales-same-test.js <저장소> <xlsx 모듈>
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require(path.join(__dirname, 'settle-case-lib.js'))(ROOT, X);
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), AG = 'EA9999', BK = '6D9EEB', memo = L.memo;
const colL = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const FORM = '{"객실보수","VIP","none","miss"}';
// 월 집계표 칸(달성매출 · 판매가능 · 판매완료)을 시트마다 붙인다. 값 = 여기서 직접 센 것
function withBook(api, yms, tweak) {
  const want = {};
  api.sheets.forEach(sh => {
    const b = /본관/.test(sh.properties.title) ? 'main' : 'annex', R = sh.data[0].rowData, v = (r, c) => ((R[r] || { values: [] }).values[c] || {});
    const num = x => (x.effectiveValue || {}).numberValue, str = x => (x.effectiveValue || {}).stringValue;
    const cols = R[3].values.map((x, c) => [c, num(x)]).filter(([, n]) => n > 4e4).map(([c, n]) => [c, new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 7)]);
    let first = 5, last = 5, end = 0; R.forEach((r, i) => { if (i >= 5 && /^\d{3,4}$/.test(String(num(v(i, 3)) ?? '')) && !end) last = i; r.values.forEach(x => { if (/매출 미반영/.test(str(x) || '')) end = i; }); });
    const nRooms = last - first + 1, base = R.length + 1, w = Math.max(...R.map(r => r.values.length));
    while (R.length < base + 6) R.push({ values: Array.from({ length: w }, () => ({})) });
    yms.forEach(ym => {
      const cs = cols.filter(([, m]) => m === ym).map(([c]) => c); if (!cs.length) return;
      let sum = 0, off = 0, un = 0;
      cs.forEach(c => { for (let r = first; r < end; r++) sum += num(v(r, c)) || 0; for (let r = first; r <= last; r++) { const t = (str(v(r, c)) || '').toLowerCase(); if (t === '객실보수' || t === 'vip') off++; if (t === 'none' || t === 'miss') un++; } });
      const rng = `$${colL(cs[0])}$${first + 1}:$${colL(cs[cs.length - 1])}$`, c0 = cs[2], cell = (r, val, f) => { R[r].values[c0] = { effectiveValue: { numberValue: val }, userEnteredValue: { formulaValue: '=' + f } }; };
      const rev = tweak ? tweak(sum, b, ym) : sum, avail = nRooms * cs.length - off, sold = avail - un;
      cell(base, rev, `sum(${rng}${end})`); cell(base + 1, avail, `counta($D$${first + 1}:$D$${last + 1})*${cs.length}-SUMPRODUCT(COUNTIF(${rng}${last + 1},{"객실보수","VIP"}))`);
      cell(base + 2, sold, `counta($D$${first + 1}:$D$${last + 1})*${cs.length}-SUMPRODUCT(COUNTIF(${rng}${last + 1},${FORM}))`);
      (want[ym] = want[ym] || {})[b] = { sum, avail, sold };
    });
  });
  return want;
}
const scr = () => { const c = vm.createContext({ console }); c.window = c; ['settle/bld.js', 'settle/sheet-mode.js', 'settle/ledger.js', 'settle/daymon.js', 'js/sales.js'].forEach(f => vm.runInContext(rd(f), c)); return c; };
const NOW = Date.UTC(2026, 11, 24, 0, 0), SYN = Date.UTC(2026, 11, 23, 23, 18);
function run(book, o) {
  o = o || {}; const yms = ['2026-11', '2026-12'], api = L.api(Object.assign({ start: '2026-11-01', days: 70 }, book)); if (o.edit) o.edit(api); const want = withBook(api, yms, o.tweak);
  const cg = vm.createContext({ console }); vm.runInContext(rd('tools/gsheet-push/Settle.gs'), cg); const E = cg.ST_(cg.stWb_(api)); E.loadSheet(null, '예약표');
  let raw = JSON.parse(JSON.stringify(cg.stPayload_(E, { mac: cg.stMac_(L.SALT), months: yms }).parts));
  const cs = vm.createContext({ console }); vm.runInContext(rd('supabase/functions/_shared/settle-sync-core.js'), cs); raw.forEach(p => cs.OPS.SettleSyncCore.checkPart(JSON.parse(JSON.stringify(p)), NOW));
  const parts = raw.map(p => ({ ym: p.ym, bld: p.bld, payload: Object.assign(p.payload, o.hid === null ? {} : { hid: (o.hid || {})[p.bld] || { rooms: [], n: 0, skip: '' } }), synced: o.synced || SYN })), w = scr(), SL = w.OPS.Sales;
  const S = ym => { const D = SL.fromSync(parts, ym, NOW); return D ? SL.month(D, ym, '2026-12-24') : null; };
  return { api, want, parts, w, SL, S, mon: (ym, b) => w.SettleSheet.amounts(parts, ym, b || 'all').total };
}
const cut = v => Math.round(v);
// 한 달을 세 곳에서 견준다: 보관함 = 월 정산 = 시트(합 · 동별, 원 단위로 한 번만 반올림)
function same(name, T, ym) {
  const s = T.S(ym), W = T.want[ym], tot = (W.main.sum + W.annex.sum), bad = [];
  if (cut(s.total) !== cut(tot)) bad.push(`합계 ${s.total} ≠ 시트 ${tot}`); if (s.total !== T.mon(ym)) bad.push(`보관함 ${s.total} ≠ 월 정산 ${T.mon(ym)}`);
  ['main', 'annex'].forEach(b => { const k = T.SL.bldKpi(s, b); if (cut(k.total) !== cut(W[b].sum)) bad.push(`${b} ${k.total} ≠ ${W[b].sum}`); if (k.sold !== W[b].sold || k.avail !== W[b].avail) bad.push(`${b} 판매 ${k.sold}/${k.avail} ≠ ${W[b].sold}/${W[b].avail}`); if (s.byB[b].chk.gap && Math.abs(s.byB[b].chk.gap) >= 0.5) bad.push(b + ' 차이 ' + s.byB[b].chk.gap); });
  if (s.notes.some(n => /시트 달성매출/.test(n.t))) bad.push('차이 알림이 나옴: ' + s.notes.map(n => n.t).join(' / '));
  ok(!bad.length, `${name} — 보관함 = 월 정산 = 시트${bad.length ? ' · ' + bad.join(' · ') : ''}`);
}
const A = no => memo(String(1800000000 + no));
const base = [[501, '2026-12-03', 1, 100000, AG, A(1)]], ann = [[301, '2026-12-04', 1, 90000, BK, memo('4123450001', '부킹닷컴')]];
const one = (name, main, misc, annex) => same(name, run({ main: base.concat(main), annex: annex || ann, misc: misc || {} }), '2026-12');

one('① 정상', []);
one('② 연박 3박(3으로 안 나뉘는 금액)', [[502, '2026-12-05', 3, 100000, AG, A(2)], [503, '2026-12-05', 7, 1000001, AG, A(3)]]);
one('③ 객실 이동(같은 예약번호, 앞뒤 밤이 다른 방)', [[502, '2026-12-05', 1, 80000, AG, A(4)], [503, '2026-12-06', 2, 160000, AG, A(4)]]);
one('④ 취소(금액을 지운 칸 · 0원 칸) · none · 객실보수', [[502, '2026-12-05', 1, 0, AG, A(5)], [503, '2026-12-05', 1, 'none', null, ''], [504, '2026-12-05', 1, '객실보수', null, '']]);
one('⑤ 부분 환불(음수 칸)', [[502, '2026-12-05', 1, 150000, AG, A(6)], [502, '2026-12-06', 1, -50000, AG, A(6)]]);
one('⑥ 추가 결제(「매출 반영」 줄, 본관 · 신관 따로)', [], { main: [['2026-12-05', 30000]], annex: [['2026-12-05', 20000], ['2026-12-31', 7000]] });
{ const T = run({ main: base.concat([[502, '2026-11-30', 1, 70000, AG, A(7)], [502, '2026-12-01', 2, 140000, AG, A(7)]]), annex: ann.concat([[302, '2026-11-29', 2, 111111, AG, A(8)]]) });
  same('⑨ 월말 · 월초(달마다 나눠 적은 예약) 12월', T, '2026-12'); same('⑨ 같은 예약표 11월', T, '2026-11'); }
one('⑩ 중복(같은 예약번호가 같은 밤 두 방) — 시트처럼 둘 다 더함(지우는 보정 없음)', [[502, '2026-12-05', 1, 80000, AG, A(9)], [503, '2026-12-05', 1, 80000, AG, A(9)]]);
one('⑪ 소수점 금액 25칸 — 합계에서 한 번만 반올림', Array.from({ length: 25 }, (_, i) => [502 + i % 3, '2026-12-' + String(5 + Math.floor(i / 3)).padStart(2, '0'), 1, 100000 / 3 + i / 7, AG, A(20 + i)]));
one('⑪-2 합계가 .5원으로 끝남 + 3박으로 나눈 소수(끝자리 오차로 1원 틀리지 않음)', [[502, '2026-12-05', 3, 100000.5, AG, A(50)], [503, '2026-12-05', 7, 77777, AG, A(51)], [504, '2026-12-05', 6, 33333, AG, A(52)]]);
one('⑫ 빈 칸과 0원(메모만 있는 칸 · 0원 연박 칸)', [[502, '2026-12-05', 1, null, AG, A(60)], [503, '2026-12-05', 2, 0, AG, A(61)]]);
console.log('       ⑦ 할인 · ⑧ 수수료: 해당 없음 — 예약표에는 따로 칸이 없고 할인 · 수수료를 뺀 마지막 금액 한 칸만 적는다(칸 값이 곧 매출)');

// 기타 결제 줄(「매출 반영」 여러 줄 · 플랫폼 색으로 적은 줄): 빠지거나 두 번 들어가지 않고, 어느 쪽으로 나눠 세도 총액 = 시트 (2026-12-24 대표 "기타 금액까지 전체 반영해서 오차없이 떨어지게")
const rgb = h => ({ red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4, 6), 16) / 255 });
const putMisc = L3 => api => api.sheets.forEach(sh => { const b = /본관/.test(sh.properties.title) ? 'main' : 'annex', R = sh.data[0].rowData, ms = R.findIndex(r => r.values.some(x => (x.effectiveValue || {}).stringValue === '매출 반영'));
  (L3[b] || []).forEach(([row, d, a, color]) => { const c = 10 + (Date.parse(d) - Date.parse('2026-11-01')) / 864e5; R[ms + row].values[c] = Object.assign({ effectiveValue: { numberValue: a }, note: '시험 결제' }, color ? { userEnteredFormat: { backgroundColor: rgb(color) } } : {}); }); });
// 같은 예약표를 엑셀 파일로 올린 길(js/sales.js fromWorkbook). hidRows = 숨긴 방
function asFile(T, hidRows) { const hex = c => [c.red, c.green, c.blue].map(v => Math.round((v || 0) * 255).toString(16).padStart(2, '0')).join('').toUpperCase(), wb = { SheetNames: [], Sheets: {} };
  T.api.sheets.forEach(sh => { const ws = { '!merges': sh.merges.map(m => ({ s: { r: m.startRowIndex, c: m.startColumnIndex }, e: { r: m.endRowIndex - 1, c: m.endColumnIndex - 1 } })), '!rows': [] }; let C = 0; const R = sh.data[0].rowData;
    R.forEach((r, i) => { r.values.forEach((x, c) => { C = Math.max(C, c); const e = x.effectiveValue || {}, bg = (x.userEnteredFormat || {}).backgroundColor; if (e.numberValue == null && e.stringValue == null && !bg) return;
      const o = e.numberValue != null ? { t: 'n', v: e.numberValue } : e.stringValue != null ? { t: 's', v: e.stringValue } : { t: 'z' }; if (bg) o.s = { patternType: 'solid', fgColor: { rgb: hex(bg) } }; if (x.note) o.c = [{ t: x.note }]; const f = (x.userEnteredValue || {}).formulaValue; if (f) o.f = f.slice(1); ws[X.utils.encode_cell({ r: i, c })] = o; });
      const no = String(((r.values[3] || {}).effectiveValue || {}).numberValue || ''); if (((hidRows || {})[/본관/.test(sh.properties.title) ? 'main' : 'annex'] || []).includes(no)) ws['!rows'][i] = { hidden: true }; });
    ws['!ref'] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: R.length - 1, c: C } }); wb.SheetNames.push(sh.properties.title); wb.Sheets[sh.properties.title] = ws; });
  const F = T.SL.fromWorkbook(wb, X); return ym => T.SL.month(Object.assign({ id: ym, ym }, F.months[ym]), ym, '2026-12-24'); }
{ const T = run({ main: base, annex: ann }, { edit: putMisc({ main: [[0, '2026-12-05', 30000], [1, '2026-12-05', 4000], [2, '2026-12-06', 555.5], [1, '2026-12-07', 12000, AG], [0, '2026-12-31', -1000]], annex: [[0, '2026-12-05', 20000], [2, '2026-12-05', 700, BK], [1, '2026-12-01', 60]] }) });
  same('기타 결제 여러 줄 · 플랫폼 색 줄 · 음수', T, '2026-12'); const s = T.S('2026-12'), f = asFile(T)('2026-12'), one = b => [s.byB[b].misc, f.byB[b].misc + (b === 'main' ? 12000 : 700)];
  ok(one('main').every(v => v === 45555.5) && one('annex').every(v => v === 20760), '기타 결제가 동마다 한 번씩만(본관 5칸 · 신관 3칸) — ' + JSON.stringify([one('main'), one('annex')]));
  ok(cut(f.total) === cut(s.total) && f.rows.find(r => r.k === '아고다').main === 112000 && ['main', 'annex'].every(b => cut(T.SL.bldKpi(f, b).total) === cut(T.want['2026-12'][b].sum)), '올린 파일 길: 플랫폼 색 줄을 플랫폼으로 옮겨도 총액 = 시트 = 연동');
  T.parts.forEach(p => { if (p.ym === '2026-12' && p.bld === 'annex') delete p.payload.book.days; }); ok(cut(T.S('2026-12').total) === cut(s.total), '동별 장부 칸이 없어도 총액은 그대로(나누지 못한 기타 결제로 따로 보임)'); }

{ const none = T => T.S('2026-12').notes.filter(n => /나누지 못한 기타 결제/.test(n.t)).length, m = i => 100000 / 3 + i / 7, T = run({ main: base.concat([[502, '2026-12-05', 7, 77777.7, AG, A(94)]]), annex: ann }, { edit: putMisc({ main: Array.from({ length: 9 }, (_, i) => [i % 3, '2026-12-' + (10 + i), m(i)]), annex: Array.from({ length: 9 }, (_, i) => [i % 3, '2026-12-' + (10 + i), m(i + 9)]) }) });
  const D = T.SL.fromSync(T.parts, '2026-12', NOW), tiny = Object.assign({}, D, { miscNone: 0.000001 }), big = Object.assign({}, D, { miscNone: 700 }), cnt = d => T.SL.month(d, '2026-12', '2026-12-24').notes.filter(n => /나누지 못한 기타 결제/.test(n.t)).length;
  ok(none(T) === 0 && cnt(tiny) === 0 && cnt(big) === 1 && T.S('2026-12').total === T.mon('2026-12'), '소수 금액이 섞인 두 동: 「나누지 못한 기타 결제」 경고 0줄(끝자리 오차는 알리지 않음, 진짜 700원은 알림) — 남은 값 ' + (D.miscNone || 0)); }

// 숨긴 객실 줄(2026-12-24 대표 결정 497 = 나): OPS = 시트 달성매출 − 숨긴 줄, 나머지 0원
{ const M = base.concat([[502, '2026-12-05', 2, 200000, AG, A(90)], [504, '2026-12-08', 1, 5000, null, ''], [502, '2026-11-29', 4, 400000, AG, A(91)], [505, '2026-12-09', 1, 0, AG, A(92)], [506, '2026-12-09', 1, 0, AG, A(93)]]), bk = { main: M, annex: ann, misc: { main: [['2026-12-05', 30000]] } }, H = { main: { rooms: ['502'], n: 1, skip: '' } };
  const T = run(bk, { hid: H }), s = T.S('2026-12'), c = s.byB.main.chk, h = s.byB.main.hid, W = T.want['2026-12'];
  ok(h.amt === 400000 && c.rev === W.main.sum && c.hb === 5000 && c.cross === -200000 && c.gap === -195000 && !c.rest && s.total === T.mon('2026-12') && s.total === 100000 + 30000 + 90000, '숨긴 줄을 뺀 나머지 차이는 다른 까닭으로 원 단위까지 풀림 — ' + JSON.stringify([h.amt, c]));
  const f = asFile(T, { main: ['502'] })('2026-11'), s11 = T.S('2026-11'); ok(s11.byB.main.rooms === 0 && f.byB.main.rooms === 0 && f.byB.main.hid.amt === 400000, '올린 파일 길도 같은 방을 뺌');
  const T2 = run({ main: base.concat([[502, '2026-12-05', 2, 200000, AG, A(90)]]), annex: ann.concat([[302, '2026-12-05', 3, 100000, BK, memo('4123450009', '부킹닷컴')]]) }, { hid: { main: H.main, annex: { rooms: ['3302'], n: 1, skip: '' } } }), s2 = T2.S('2026-12'), W2 = T2.want['2026-12'];
  ok(cut(s2.total) === cut(W2.main.sum + W2.annex.sum - 300000) && ['main', 'annex'].every(b => Math.abs(s2.byB[b].chk.gap) < 0.01) && s2.notes.filter(n => /숨긴 객실 줄 .*제외\((502|302)호\)/.test(n.t)).length === 2 && !s2.notes.some(n => /다릅니다/.test(n.t)), '숨긴 줄만 다르면 「시트 − 숨긴 줄 = OPS」 나머지 0원(본관 · 신관)');
  const x = T2.w.SettleDayMon.explain(T2.parts, '2026-12', 'all', T2.mon('2026-12')); ok(x.hid === 300000 && !x.rest, '월 정산 「일일 합계 ↔ 월 합계」 줄: 숨긴 줄만큼 풀림(설명 안 됨 0) — ' + T2.w.SettleDayMon.line(x));
  const T3 = run(bk, { hid: null }), s3 = T3.S('2026-12'); ok(s3.byB.main.hid.state === 'wait' && s3.byB.main.chk.gap === -195000 && s3.notes.some(n => /본관 숨긴 객실 줄 확인 전/.test(n.t)), '숨긴 줄 자료가 없으면 빼지 않고 「확인 전」 — ' + s3.byB.main.chk.gap);
  const T4 = run(bk, { hid: { main: { rooms: [], n: 3, skip: 'filter' } } }), s4 = T4.S('2026-12'); ok(s4.total === s3.total && s4.notes.some(n => n.lv === 'warn' && /본관 시트에 숨긴 객실 줄 3개가 있지만 매출에서 빼지 않았습니다 — 걸러 보기/.test(n.t)), '필터가 켜진 시트: 빼지 않고 까닭을 알림'); }

// 연박을 밤으로 나눈 값의 합 = 원래 칸(모든 박수 · 금액)
{ const bad = []; const cells = [[2, 100001], [3, 100000], [7, 999999], [11, 123457.5], [13, 1]].map(([n, a], i) => [501 + i, '2026-12-05', n, a, AG, A(70 + i)]), T = run({ main: cells, annex: ann });
  const P = T.parts.find(p => p.ym === '2026-12' && p.bld === 'main').payload; cells.forEach(([no, , n, a]) => { const ns = P.nights.filter(x => x[1] === no && x[2] === 'sold'), s = T.w.SettleSheet.trim(ns.reduce((x, y) => x + y[3], 0)); if (ns.length !== n || s !== a) bad.push([no, n, a, s].join('/')); });
  ok(!bad.length, '연박 금액을 밤마다 나눈 합 = 원래 칸(2 · 3 · 7 · 11 · 13박)' + (bad.length ? ' — ' + bad.join(', ') : '')); }

// 다를 때는 숨기지 않고, 왜 다른지가 원 단위까지 맞는다
const noteOf = (T, ym) => T.S(ym).notes.filter(n => /시트 달성매출/.test(n.t)), chk = (T, ym, b) => T.S(ym).byB[b].chk;
{ const T = run({ main: base, annex: ann }, { tweak: (v, b, ym) => (b === 'main' && ym === '2026-12' ? v + 1 : v) }), n = noteOf(T, '2026-12');
  ok(n.length === 1 && n[0].lv === 'hot' && /본관 .*\+1원 다릅니다/.test(n[0].t) && T.S('2026-12').total === T.mon('2026-12'), '시트 칸이 1원만 달라도 「1원 다릅니다」(맞추는 보정 없음) — ' + ((n[0] || {}).t || '없음')); }
{ const T = run({ main: base.concat([[502, '2026-11-29', 4, 400000, AG, A(80)]]), annex: ann }), a = chk(T, '2026-11', 'main'), b = chk(T, '2026-12', 'main');
  ok(a.gap === 200000 && a.cross === 200000 && b.gap === -200000 && b.cross === -200000 && !a.rest && !b.rest && /달을 넘는 칸 1개/.test(noteOf(T, '2026-11')[0].t), '달을 넘겨 한 칸에 적은 4박: 11월 +, 12월 − 같은 금액으로 풀이 · 설명 안 됨 0원'); }
{ const T = run({ main: base.concat([[502, '2026-12-08', 1, 55000, null, '']]), annex: ann }), c = chk(T, '2026-12', 'main');
  ok(c.gap === 55000 && c.hb === 55000 && c.hbN === 1 && !c.rest && /플랫폼을 알 수 없는 칸 1개/.test(noteOf(T, '2026-12')[0].t), '색도 메모도 없는 금액 칸: 빠진 만큼과 까닭을 보임'); }
{ const T = run({ main: base.concat([[502, '2026-12-08', 1, '55,000', AG, A(81)]]), annex: ann });
  ok(T.S('2026-12').notes.some(n => n.lv === 'hot' && /글자로 적힌 금액 1칸/.test(n.t)), '글자로 적힌 금액 칸을 알림'); }

// 기준 시각 · 한 동만 있음 · 자료 없음
{ const T = run({ main: base, annex: ann }); let D = T.SL.fromSync(T.parts, '2026-12', NOW); ok(D.at === SYN && !D.old && !D.warn, '기준 시각 = 두 동 중 이른 반영 시각 · 제때면 경고 없음');
  D = T.SL.fromSync(T.parts, '2026-12', NOW + 48 * 3600e3); ok(D.old && /새 반영이 없습니다/.test(D.warn), '26시간 넘게 새 반영이 없으면 경고');
  D = T.SL.fromSync(T.parts.filter(p => p.bld === 'main'), '2026-12', NOW); ok(D.miss.join() === '신관 12월' && !D.annex && T.SL.month(D, '2026-12', '2026-12-24').notes.some(n => n.lv === 'hot' && /신관 12월 예약표 자료가 없습니다/.test(n.t)), '한 동 자료가 없으면 빠졌다고 크게 알림(옛 파일과 섞지 않음)');
  ok(T.SL.fromSync(T.parts, '2026-09', NOW) === null && T.SL.fromSync([], '2026-12', NOW) === null, '연동 자료가 없는 달 = 없음(올린 파일로)'); }
// 월 집계표 칸을 못 읽으면 지어내지 않는다
{ const T = run({ main: base, annex: ann }); T.parts.forEach(p => { p.payload.book.months = {}; }); const S = T.S('2026-12'); ok(S.book === null && T.SL.bldKpi(S, 'main').sold === 0 && S.notes.some(n => /달성매출 칸을 읽지 못했습니다/.test(n.t)), '월 집계표 칸이 없으면 OCC · ADR을 만들지 않고 「시트에서 확인」'); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
