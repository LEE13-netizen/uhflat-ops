// 붙여 넣기 두 곳(재고 시트 · 도어락 비번) + PAPA 줄 + 결제 문구: 정답이 있는 글을 망가뜨려 "틀린 값인데 그대로 받음"을 찾는다
//   쓰는 법: node paste.js <처음 씨앗> <끝 씨앗>
const L = require('./lib.js'); L.app(); const O = global.OPS, [a, b] = [+process.argv[2] || 1, +process.argv[3] || 2000], out = {}; let n = 0;
const note = (k, s, x) => { const o = out[k] = out[k] || { n: 0, s: [], x: '' }; o.n++; if (o.s.length < 3) o.s.push(s); if (!o.x || String(x).length < o.x.length) o.x = String(x).slice(0, 260); };
const IT = [['dcs', '이불 커버 S'], ['dcq', '이불 커버 Q'], ['mcs', '매트 커버 S'], ['mcq', '매트 커버 Q'], ['pds', '패드 S'], ['pdq', '패드 Q'], ['pc', '베개피'], ['large', '바스 타올'], ['small', '페이스 타올'], ['dfs', '이불솜 S'], ['dfq', '이불솜 Q']].map(([id, name]) => ({ id, name }));
function stock(s) {
  const r = L.rng(s), v = {}, W = {}; IT.forEach(x => { v[x.id] = r.i(0, 1500); });
  const head = ['품목', '전일 재고', '입고', '폐기', '현재 장부재고', '재고(전체 실사)'], rows = r.shuf(IT).map(x => [x.name, r.i(0, 900), r.i(0, 90), r.i(0, 9), v[x.id], r.i(0, 1500)]);
  let T = [head].concat(rows).map(q => q.map(String)); if (r.p(0.4)) T.push(['합계'].concat([1, 2, 3, 4].map(i => String(rows.reduce((t, q) => t + q[i], 0))), ['']));
  const i = r.i(1, rows.length), c = 4, id = IT.find(x => x.name === T[i][0]).id, was = T[i][c];
  const M = { 그대로: () => {}, 쉼표: () => { T.forEach((q, k) => { if (k) q[c] = (+q[c]).toLocaleString('en-US'); }); }, 장: () => { T[i][c] += '장'; }, 음수: () => { T[i][c] = '-5'; W[id] = 'X'; }, 괄호음수: () => { T[i][c] = '(5)'; W[id] = 'X'; }, 소수: () => { T[i][c] = '12.5'; W[id] = 'X'; }, 지수: () => { T[i][c] = '1.2E+03'; W[id] = 'X'; }, 전각: () => { T[i][c] = L.FW(was); W[id] = 'X?'; }, 빈칸: () => { T[i][c] = ''; W[id] = 'X'; }, 큰수: () => { T[i][c] = '1234567'; W[id] = 'X'; }, 유럽식: () => { T[i][c] = '1.234'; W[id] = 'X'; }, 쉼표잘못: () => { T[i][c] = '1,2,3'; W[id] = 'X'; }, 줄빠짐: () => { T.splice(i, 1); W[id] = 'X'; }, 줄두번: () => { T.push(T[i].slice()); W[id] = 'X?'; }, 칸순서: () => { T = T.map(q => [q[0], q[4], q[5], q[1], q[2], q[3]].filter(z => z !== undefined)); }, 머리글없음: () => { T.shift(); W.all = 'X'; }, 가로세로: () => { const m = Math.max(...T.map(q => q.length)); T = Array.from({ length: m }, (_, k) => T.map(q => q[k] || '')); }, 이름자모: () => { T[i][0] = L.NFD(T[i][0]); W[id] = 'X?'; }, 이름띄어쓰기: () => { T[i][0] = T[i][0].replace(/ /g, '  '); }, 숨은글자: () => { T[i][0] += '\u200b'; W[id] = 'X?'; }, 비슷한품목: () => { T.push(['바스 타올(신규)', '1', '2', '3', '777', '']); W.all = 'X?'; }, 두동표: () => { T = T.map(q => q.concat(q.slice(1))); W.all = 'X'; } };
  const k = r.pick(Object.keys(M)); M[k](); n++;
  const R = O.Stock.readSheet(T.map(q => q.map(z => (/[\t\n"]/.test(z) ? '"' + z.replace(/"/g, '""') + '"' : z)).join('\t')).join(r.p(0.5) ? '\r\n' : '\n'), IT), same = R.ok && IT.every(x => R.vals[x.id] === v[x.id]);
  const need = Object.values(W)[0];
  if (R.ok && !same) note('재고 붙여 넣기: 틀린 수를 받음 — ' + k, s, JSON.stringify(IT.filter(x => R.vals[x.id] !== v[x.id]).map(x => [x.name, R.vals[x.id], v[x.id]])));
  if (!R.ok && !need) note('재고 붙여 넣기: 맞는 표를 거절 — ' + k, s, R.errs[0]);
  if (R.ok && need === 'X') note('재고 붙여 넣기: 거절해야 하는데 받음 — ' + k, s, T[i] && T[i].join('|'));
}
const RM = {}; for (let i = 0; i < 20; i++) { RM['main-' + (1001 + i)] = { b: 'main', no: String(1001 + i) }; RM['annex-' + (301 + i)] = { b: 'annex', no: String(301 + i) }; RM['annex-' + (1001 + i)] = { b: 'annex', no: String(1001 + i) }; }
function door(s) {
  const r = L.rng(s ^ 0xd00), ids = r.shuf(Object.keys(RM).filter(k => k.startsWith('annex'))).slice(0, r.i(1, 25)), pw = {}; ids.forEach(k => { pw[k] = r.pick(['', '0', '00']) + r.i(10, 999999) + r.pick(['', '*', '#']); });
  let R = ids.map(k => [RM[k].no, pw[k]]), W = null; const i = r.i(0, R.length - 1), id = ids[i];
  const M = { 그대로: () => {}, 호붙음: () => { R[i][0] += '호'; }, 가운데칸: () => { R = R.map(q => [q[0], 'SD 2인', q[1]]); }, 앞뒤빈칸: () => { R[i][1] = ' ' + R[i][1] + ' '; }, 전각비번: () => { R[i][1] = L.FW(R[i][1]); W = id; }, 전각호수: () => { R[i][0] = L.FW(R[i][0]); W = id; }, 지수: () => { R[i][1] = '1.23E+05'; W = id; }, 천단위: () => { R[i][1] = '123,456'; W = id; }, 소수점: () => { R[i][1] = '1234.0'; W = id; }, 글섞임: () => { R[i][1] += ' 입니다'; W = id; }, 순서반대: () => { R = R.map(q => [q[1], q[0]]); W = 'all'; }, 비번뒤에메모칸: () => { R = R.map(q => [q[0], q[1], '3']); W = 'all'; }, 비번없음: () => { R[i][1] = ''; W = id; }, 두번같음: () => { R.push(R[i].slice()); }, 두번다름: () => { R.push([R[i][0], '9999']); W = id; }, 없는호수: () => { R.push(['9999', '1234']); } };
  const k = r.pick(Object.keys(M)); M[k](); n++;
  const t = R.map(q => q.join(r.p(0.8) ? '\t' : ' ')).join('\n'), P = O.DoorPw.parse(t, 'annex', RM, {}), got = {}; P.rows.forEach(x => { got[x.id] = x.pw; });
  ids.forEach(z => { const g = got[z], bad = W === 'all' || W === z; if (g !== undefined && g !== pw[z]) note('비번 붙여 넣기: 틀린 번호를 받음 — ' + k, s, z + ' ' + g + ' ≠ ' + pw[z] + ' 줄 ' + JSON.stringify(R[ids.indexOf(z)])); if (g === undefined && !bad) note('비번 붙여 넣기: 맞는 줄이 빠짐 — ' + k, s, JSON.stringify(R[ids.indexOf(z)]) + JSON.stringify(P.bad.slice(0, 2))); if (g === undefined && !P.bad.length) note('비번 붙여 넣기: 말없이 빠짐 — ' + k, s, z); });
}
function papa(s) {
  const r = L.rng(s ^ 0x9a9a), H = r.i(6, 22), M = r.pick([0, 10, 15, 30, 45]), D = L.add('2026-12-30', r.i(-10, 300)), hh = String(H).padStart(2, '0'), mm = String(M).padStart(2, '0'); n++;
  const tt = { '14:05': hh + ':' + mm, '1405': hh + mm, 숫자1405: H * 100 + M, 소수: (H * 60 + M) / 1440, '오후 2:05': (H >= 12 ? '오후 ' + (H > 12 ? H - 12 : 12) : '오전 ' + H) + ':' + mm, '2:05 PM': (H > 12 ? H - 12 : H) + ':' + mm + (H >= 12 ? ' PM' : ' AM'), '14시 5분': H + '시 ' + M + '분' };
  Object.entries(tt).forEach(([k, v]) => { const x = O.PapaCore.time(v); if (x.t !== hh + ':' + mm) note('PAPA 시각을 다르게 읽음 — ' + k, s, JSON.stringify(v) + ' → ' + JSON.stringify(x)); });
  const dd = { 일련번호: L.ser(D), 점: D.replace(/-/g, '. '), 월일: +D.slice(5, 7) + '/' + +D.slice(8), 한글: +D.slice(5, 7) + '월 ' + +D.slice(8) + '일', 두자리해: D.slice(2).replace(/-/g, '.') };
  Object.entries(dd).forEach(([k, v]) => { const x = O.PapaCore.date(v, L.add(D, -r.i(0, 90)), true); if (x.d !== D) note('PAPA 날짜를 다르게 읽음 — ' + k, s, JSON.stringify(v) + ' → ' + JSON.stringify(x) + ' 정답 ' + D); });
  ['2026-02-30', '13/45', '25:00', '99:99', '2/30'].forEach(v => { const x = O.PapaCore.date(v, '2026-12-30', true), y = O.PapaCore.time(v); if (x.d) note('PAPA 없는 날짜를 받음', s, v + ' → ' + x.d); if (/:/.test(v) && y.t) note('PAPA 없는 시각을 받음', s, v + ' → ' + y.t); });
}
function invoice(s) {
  const I = O.Invoice && O.Invoice.parse; if (!I) return; const r = L.rng(s ^ 0x1f0), amt = r.i(1, 9999999), usd = r.i(100, 999999) / 100; n++;
  const C = [['총 결제금액 ' + amt.toLocaleString('en-US') + '원', 'KRW', amt], ['Total: USD ' + usd.toLocaleString('en-US', { minimumFractionDigits: 2 }), 'USD', usd], ['합계 ₩' + amt.toLocaleString('en-US') + '\n예약번호 ' + r.i(1e9, 9e9), 'KRW', amt], ['결제일 2026-12-30\n결제금액 ' + amt + '원\n연락처 010-1234-5678', 'KRW', amt], ['Total €' + usd.toFixed(2).replace('.', ','), 'EUR', usd], ['총액 ' + L.FW(amt) + '원', 'KRW', amt]];
  C.forEach(([t, c, v], k) => { const x = I(t); if (x.amount != null && Math.abs(x.amount - v) > 0.001) note('인보이스 결제 문구: 금액을 다르게 읽음 ' + k, s, JSON.stringify(t) + ' → ' + JSON.stringify(x)); else if (x.amount == null) note('인보이스 결제 문구: 못 읽음 ' + k, s, JSON.stringify(t)); });
}
for (let s = a; s <= b; s++) { stock(s); door(s); papa(s); invoice(s); }
console.log('자료', n); Object.entries(out).sort().forEach(([k, v]) => console.log(k, '×' + v.n, '씨앗', v.s.join(','), v.x));
