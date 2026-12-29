// 월 경계 이음 고침 후보 b — 앱 파일은 바꾸지 않고 끼워 넣어 지금 판과 비교하는 도구(결정 613, 적용은 대표 승인 뒤).
//   세기: node tools/qa/sim613/sync/fix-link.js <예약표.xlsx 또는 stays.json> 2027-01-01 [2026-12-01 …]
//         stays.json = readStays 결과(또는 { stays } 꼴, 칸마다 s · e · ch · ext · txt · cci · cco · ids). 건수만 나온다. ROOMS=1이면 끊기는 방 번호도(값은 없음)
//   끼우기: require('./fix-link.js').patch(seocho-ct.js 글, 'b') → 고친 글(파일에 쓰지 않음)
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '../../../..');
const OLD = 'return b.s.slice(8) === "01" && (!b.ch || !a.ch || b.ch === a.ch) && !monthSplitApart(a, b);';
// ↓ 후보 b: 1일 칸 · 「연장」 없음(위에서 이미 걸러짐) · 양쪽 예약번호와 성함을 읽음 · 번호 · 성함 · 전화 · 메신저가 하나도 안 겹침 · 메모 날짜가 1일을 넘어 이어지지 않음 → 다른 손님
const FN = `function otherGuest(a, b) {
if (b.s.slice(8) !== "01" || b.ext || a.txt || b.txt || !a.ids || !b.ids) return false;
DATEconst no = x => x.ids.some(k => k[0] === "b"), ph = x => x.ids.some(k => k[0] === "p" || k[0] === "m");
return (no(a) && no(b)EXTRA) && COND;
}
`;
// d = b에서 메모 날짜 조건 둘을 뺌(날짜가 1일을 넘는 것은 방 이동의 흔적일 수 있음 — Ops 11 실제 자료) · e = d + 번호가 한쪽 없어도 양쪽 전화/메신저가 있고 다르면 끊음
const DATE = 'if (a.cco && a.cco > b.s || b.cci && b.cci < b.s) return false;\n', EXTRA = ' || ph(a) && ph(b)';
const COND = { a: 'namesDiffer(a, b) && !sameBooking(a, b)', b: 'namesDiffer(a, b) && !sameIds(a, b).length', c: '!sameBooking(a, b)' }; COND.d = COND.e = COND.b; COND.f = COND.b + ' && !(a.g && b.g && a.g.resNo && a.g.resNo === b.g.resNo)';   // f = d + 번호 지문이 안 나와도 스크립트가 꺼낸 예약번호(칸의 g.resNo, 오늘~+7일에 걸친 칸에만 있음)가 있으면 「번호 있음」으로
function patch(t, v) { const H = 'function isLinked(a, b) {'; if (t.split(OLD).length !== 2 || t.split(H).length !== 2) throw Error('끼울 자리가 없음 — seocho-ct.js가 바뀌었습니다'); return t.replace(H, () => (v === 'f' ? FN.replace('x.ids.some(k => k[0] === "b"), ph', 'x.ids.some(k => k[0] === "b") || !!(x.g && x.g.resNo), ph') : FN).replace('DATE', /[def]/.test(v || 'b') ? '' : DATE).replace('EXTRA', v === 'e' ? EXTRA : '').replace('COND', COND[v || 'b']) + H).replace(OLD, () => 'if (otherGuest(a, b)) return false;\n' + OLD); }
// ⑧의 것(금액이 숫자가 아닌 칸 = 공실): 후보 — 글자 칸이라도 메모에 예약번호나 「플랫폼 - 직원」 머리줄이 있으면 손님 칸. txt는 비워(표기 칸이 아님) 손님 정보도 붙는다. 「객실보수」처럼 메모에 예약이 없는 글자 칸은 그대로 공실
const OCC = 'const occ = x.t === "n" || OCC_TXT.test(s(x.v));', TXT = 'txt: x.t === "n" ? "" : s(x.v),', KEY = 'const cm = (x.c || []).map(k => k.t || "").join("\\n");';
function patchOcc(t) { [OCC, TXT].forEach(k => { if (t.split(k).length !== 2) throw Error('끼울 자리가 없음: ' + k); }); const i = t.indexOf(OCC), j = t.indexOf(KEY, i); if (j < 0 || j > i + 200) throw Error('메모 자리'); return t.slice(0, i) + KEY + '\nconst occTxt = OCC_TXT.test(s(x.v)), memoRes = x.t !== "n" && !occTxt && !!s(x.v) && (idKeys(cm).ids.some(k => k[0] === "b") || cm.split("\\n").some(l => l.length <= 30 && / - /.test(l) && CH_RE.test(l)));\nconst occ = x.t === "n" || occTxt || memoRes;' + t.slice(i + OCC.length, j) + t.slice(j + KEY.length).replace(TXT, 'txt: x.t === "n" || memoRes ? "" : s(x.v),'); }
module.exports = { patch, patchOcc };
if (require.main === module) {
  const [, , file, ...days] = process.argv; if (!file || !days.length) { console.log('node fix-link.js <예약표.xlsx|stays.json> 2027-01-01'); process.exit(2); }
  const src = fs.readFileSync(path.join(ROOT, 'js/seocho-ct.js'), 'utf8'), XL = require(path.join(ROOT, 'web/vendor/xlsx-0.20.3.full.min.js'));
  const load = t => { const c = vm.createContext({ console, XLSX: XL }); c.globalThis = c; vm.runInContext(t.replace('stayStart: stayStart,', 'stayStart: stayStart, _p: { cellAt, isLinked, namesDiffer, sameIds, sameBooking },'), c); return c.OPS.SeochoCT; };
  const now = load(src), fix = load(patch(src, process.env.PATCH_V || 'b')); let S;
  if (/\.json$/i.test(file)) { S = JSON.parse(fs.readFileSync(file, 'utf8')); S = S.stays || S; } else S = now.readStays(XL.read(fs.readFileSync(file)));
  days.forEach(D => { const n = {}, cut = {}, add = (k, r) => { n[k] = (n[k] || 0) + 1; }; ['main', 'annex'].forEach(b => S[b] && Object.entries(S[b].rooms).forEach(([no, R]) => { const c = now._p.cellAt(R, D), a = now._p.cellAt(R, now.addDays(D, -1)); if (!c || !a || c === a || c.s !== D) return; const L0 = now._p.isLinked(a, c), L1 = fix._p.isLinked(a, c), P = now._p, bk = x => (x.ids || []).some(k => k[0] === 'b');
      const why = P.sameBooking(a, c) ? '예약번호 같음' : c.ext ? '「연장」 글자' : a.txt || c.txt ? '표기 칸' : !bk(a) || !bk(c) ? (P.sameIds(a, c).length ? '번호 한쪽 없음 · 성함/연락처 같음' : '번호 한쪽 없음 · 같은 것 없음') : P.sameIds(a, c).length ? '번호 다름 · ' + P.sameIds(a, c).join('/') + ' 같음' : P.namesDiffer(a, c) ? '번호 · 성함 모두 다름' : '번호 다름 · 성함 한쪽 못 읽음';
      add((L0 ? '이어짐' : '끊김') + ' → ' + (L1 ? '이어짐' : '끊김') + ' | ' + why); if (L0 !== L1) (cut[b] = cut[b] || []).push(no); })); console.log(D, '이 날 칸이 나뉜 방', Object.values(n).reduce((x, y) => x + y, 0)); Object.keys(n).sort().forEach(k => console.log('  ' + n[k] + '\t' + k)); console.log('  후보가 새로 끊는 방', Object.values(cut).reduce((x, y) => x + y.length, 0) + (process.env.ROOMS ? ' ' + JSON.stringify(cut) : '')); });
}
