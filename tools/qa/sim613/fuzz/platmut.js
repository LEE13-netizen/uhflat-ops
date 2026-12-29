// 플랫폼 파일 망가뜨리기: 틀린 곳 없는 자료(정상 완료) → 파일 하나를 한 군데만 바꿈 → 같은 뜻이면 그대로, 다른 뜻이면 「정상 완료」가 아니어야 함
//   node platmut.js <시작 씨앗> <개수>
const path = require('path'), ROOT = path.resolve(__dirname, '../../../..'), X = require(path.join(ROOT, 'web/vendor/xlsx-0.20.3.full.min.js'));
const F = require(path.join(ROOT, 'tools/qa/settle-fuzz-lib.js'))(ROOT, X), { rng, gen, sheetOf, bookOf, FMT, asOf, tableOf } = F, w = F.world();
const FW = s => String(s).replace(/[!-~]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0)), won = n => Number(n).toLocaleString('en-US');
const AMT = /^(총 결제금액|입금가|입금 예정 금액|실결제금액|요금|예약 금액|Total Price|WRBTR|Total|Net Fare|총지불금액|판매가\(KRW\)|금액)$/;
const col = (t, re) => t[0].map((h, i) => re.test(String(h)) ? i : -1).filter(i => i >= 0);
const CI = /^(체크인|체크인 날짜|입실일시|입실 일시|StayDateFrom|Check In Date|ARRIVAL|Check-In|Check In|시작일)$/;
const amtC = (t, p) => p === '아고다' ? null : col(t, AMT)[0], ciC = t => col(t, CI)[0];
const serial = s => Math.round((Date.parse(String(s).slice(0, 10) + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const row = (t, r) => { const L = t.live && t.live.length ? t.live : [1]; return L[Math.floor(r() * L.length)]; };   // 취소 아닌 줄만
// same = 뜻이 같음, diff = 뜻이 다름
const M = {
  '금액 "1,234" 글자': ['same', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[i][c] = won(t[i][c]); return 1; }],
  '금액 "₩1,234"': ['same', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[i][c] = '₩' + won(t[i][c]); return 1; }],
  '금액 "1234원"': ['same', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[i][c] = t[i][c] + '원'; return 1; }],
  '금액 "KRW 1,234.00"': ['same', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number' || t[i][c] % 1) return; t[i][c] = 'KRW ' + won(t[i][c]) + '.00'; return 1; }],
  '금액 전각': ['same', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[i][c] = FW(t[i][c]); return 1; }],
  '금액 빈칸': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; t[row(t, r)][c] = null; return 1; }],
  '금액 10배': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (!t[i][c]) return; t[i][c] = +t[i][c] * 10; return 1; }],
  '금액 음수': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (!(t[i][c] > 0)) return; t[i][c] = -t[i][c]; return 1; }],
  '금액 "(1234)" 회계 음수': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (!(t[i][c] > 0)) return; t[i][c] = '(' + won(t[i][c]) + ')'; return 1; }],
  '금액 #REF!': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; t[row(t, r)][c] = '#REF!'; return 1; }],
  '번호 지수 글자(1.23E+15)': ['diff', (t, p, r) => { const i = row(t, r); if (!/^\d{8,}$/.test(String(t[i][0]))) return; t[i][0] = (+t[i][0]).toExponential(2).replace('e', 'E'); return 1; }],
  '번호 숫자로': ['same', (t, p, r) => { const i = row(t, r); if (!/^[1-9]\d{7,14}$/.test(String(t[i][0]))) return; t[i][0] = +t[i][0]; return 1; }],
  '번호 앞뒤 빈칸 · 숨은 글자': ['same', (t, p, r) => { const i = row(t, r); t[i][0] = '\u200b ' + t[i][0] + '\u00a0'; return 1; }],
  '번호 빈칸': ['diff', (t, p, r) => { t[row(t, r)][0] = null; return 1; }],
  '체크인 엑셀 숫자': ['same', (t, p, r) => { const c = ciC(t); if (c == null) return; const i = row(t, r); if (!/^\d{4}-\d\d-\d\d/.test(String(t[i][c]))) return; t[i][c] = serial(t[i][c]); return 1; }],
  '체크인 2026.12.05.': ['same', (t, p, r) => { const c = ciC(t); if (c == null) return; const i = row(t, r); if (!/^\d{4}-\d\d-\d\d/.test(String(t[i][c]))) return; t[i][c] = String(t[i][c]).replace(/^(\d{4})-(\d\d)-(\d\d)/, '$1. $2. $3.'); return 1; }],
  '체크인 2월 30일': ['diff', (t, p, r) => { const c = ciC(t); if (c == null) return; t[row(t, r)][c] = '2027-02-30'; return 1; }],
  '체크인 25시': ['same', (t, p, r) => { const c = ciC(t); if (c == null) return; const i = row(t, r); if (!/^\d{4}-\d\d-\d\d$/.test(String(t[i][c]))) return; t[i][c] += ' 25:61'; return 1; }],
  '체크인 하루 뒤': ['diff', (t, p, r) => { const c = ciC(t); if (c == null) return; const i = row(t, r); if (!/^\d{4}-\d\d-\d\d/.test(String(t[i][c]))) return; t[i][c] = F.add(String(t[i][c]).slice(0, 10), 1) + String(t[i][c]).slice(10); return 1; }],
  '체크인 빈칸': ['diff', (t, p, r) => { const c = ciC(t); if (c == null) return; t[row(t, r)][c] = null; return 1; }],
  '같은 줄 두 번': ['same', (t, p, r) => { t.push(t[row(t, r)].slice()); return 1; }],
  '줄 하나 빠짐': ['diff', (t, p, r) => { if (t.length < 2) return; t.splice(row(t, r), 1); return 1; }],
  '칸 순서 뒤집기': ['same', t => { t.forEach((x, i) => { const L = t[0].length, y = x.slice(); while (y.length < L) y.push(null); t[i] = y; }); t.forEach(x => x.reverse()); return 1; }],
  '빈 줄 끼움': ['same', (t, p, r) => { t.splice(row(t, r), 0, [], []); return 1; }],
  '위에 제목 두 줄': ['same', t => { t.unshift(['예약 내역'], ['내려받은 날', '2026-12-30']); return 1; }],
  '합계 줄 붙음': ['same', (t, p) => { const c = amtC(t, p), s = c == null ? 0 : t.slice(1).reduce((a, x) => a + (+x[c] || 0), 0), x = t[0].map(() => null); x[0] = '합계'; if (c != null) x[c] = s; t.push(x); return 1; }],
  '머리글 줄바꿈 · 빈칸': ['same', t => { t[0] = t[0].map(h => ' ' + String(h).replace(' ', '\n') + ' '); return 1; }],
  '금액 머리글 바뀜': ['diff', (t, p) => { const c = amtC(t, p); if (c == null) return; t[0][c] = '정산금'; return 1; }],
  '번호 머리글 바뀜': ['diff', t => { t[0][0] = '관리키'; return 1; }],
  '번호 머리글 바뀜 + 금액 10배': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[0][0] = '관리키'; t[i][c] *= 10; return 1; }],
  '금액 머리글 "정산금" + 금액 10배': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[0][c] = '정산금'; t[i][c] *= 10; return 1; }],
  '번호 빈칸 + 금액 10배': ['diff', (t, p, r) => { const c = amtC(t, p); if (c == null) return; const i = row(t, r); if (typeof t[i][c] !== 'number') return; t[i][0] = null; t[i][c] *= 10; return 1; }],
  '파일이 앞 절반만': ['diff', t => { const n = t.live.filter(i => i >= Math.ceil(t.length / 2)).length; if (!n) return; t.length = Math.ceil(t.length / 2); return 1; }],
  '머리글만': ['diff', t => { if (t.length < 2) return; t.length = 1; return 1; }],
  '빈 시트': ['diff', t => { t.length = 0; return 1; }],
};
const calc = (c, files, s) => { const r = w.SettleDaily.run(files, 0, s), l = w.SettleMonth.load(files, s, null, 0), m = l.errors.length || l.ask ? null : w.SettleMonth.month(c.M, 0); return { d: r.status, e: [...(r.errors || []), ...(l.errors || [])], ask: !!(r.ask || l.ask), m: m ? m.status : '읽기 거절', np: r.problems ? r.problems.length : 0, nm: m ? m.problems.length : 0 }; };
const R = {}, ex = {}; let used = 0, skip = 0; const [, , FROM, N] = process.argv;
const files = (c) => { const by = {}; c.bk.forEach(b => b.rows.forEach(t => (by[b.p] = by[b.p] || []).push(t))); const r = rng(c.seed ^ 77); return Object.keys(by).map(p => { const t = tableOf(p, by[p], r).map(x => x.slice()); t.live = by[p].map((x, i) => x.st !== 'cxl' && x.amt ? i + 1 : 0).filter(Boolean); return { p, t }; }).filter(x => x.t.live.length); };
for (let seed = +FROM; seed < +FROM + +N; seed++) {
  const c = gen(seed, {}), s = sheetOf(bookOf(c), c.months), T0 = files(c), mk = x => F.mkFile(asOf(x.p).replace(/ /g, ''), x.t, 'xlsx');
  const b = calc(c, T0.map(mk), s); if (b.d !== '정상 완료' || b.m !== '정상 완료') { skip++; continue; } used++;
  for (const k in M) { const r = rng(seed * 31 + k.length), T = T0.map(x => ({ p: x.p, t: Object.assign(x.t.map(y => y.slice()), { live: x.t.live }) })), i = Math.floor(r() * T.length); if (!M[k][1](T[i].t, T[i].p, r)) continue;
    let y, key; try { y = calc(c, T.map(mk), s); } catch (e) { y = { d: '오류', m: String(e.message).slice(0, 90), e: [] }; }
    const ok = y.d === '정상 완료' && y.m === '정상 완료';
    key = y.d === '오류' ? '멈춤(오류)' : M[k][0] === 'same' ? (ok ? '맞음(그대로)' : y.e.length || y.ask ? '읽기 거절' : '헛경고') : ok ? '★놓침(정상 완료)' : y.e.length || y.ask ? '맞음(거절)' : y.d === '정상 완료' || y.m === '정상 완료' ? '한쪽만 잡음' : '맞음(잡음)';
    const o = R[k] = R[k] || {}; o[key] = (o[key] || 0) + 1; const xk = k + '|' + key; if (!/^맞음/.test(key)) { const e = ex[xk] = ex[xk] || { p: {}, seed, y: JSON.stringify(y).slice(0, 260) }; e.p[T[i].p] = (e.p[T[i].p] || 0) + 1; } }
}
console.log(JSON.stringify({ used, skip, R, ex }));
