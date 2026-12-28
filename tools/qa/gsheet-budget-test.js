// 구글 실행 시간 나눠 쓰기(tools/gsheet-push/Code.gs, 2026-12-24) — 가짜 시계로 붙여 넣은 날부터 8일을 통째로 돌린다.
//   걸리는 시간은 2026-12-24 운영 함수 기록에서 어림한 값(COST). 확인: 어느 24시간을 잘라도 84분 이하 · 정산 하루 6번 · 채우기 2~3일 · 낮 예약표 간격이 예전보다 느려지지 않음.
//   사용: node tools/qa/gsheet-budget-test.js <저장소> [다른 Code.gs — 숫자만 보여 줌]
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..'), alt = process.argv[3];
const src = fs.readFileSync(alt || path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8');
let bad = 0; const ok = (c, m, x) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m + (c || x === undefined ? '' : ' — ' + JSON.stringify(x))); if (!c) bad++; };
const MIN = 6e4, HR = 36e5, K = s => Date.parse(s + '+09:00');
const DAY_WAS = 18;   // 2026-12-24 운영: 낮(07~23시) 예약표를 실제로 읽은 간격의 평균(분)
function sim(o) {
  const C = Object.assign({ drive: 2500, ask: 2500, read: 37000, neu: 20000, neuPair: 6000, settle: 50000, month2: 62000, csDay: 5500, csOne: 12000, clean: 9700 }, o.cost), props = Object.assign({ SYNC_SECRET: 's', RESV_TARGETS: 'prod', SETTLE_TARGETS: 'prod', RESV_ONE: '0' }, o.props), W = { now: K(o.from) }, runs = [], reads = [], settles = [], skips = [];
  if (props.RESV_ONE === '0') delete props.RESV_ONE;
  class FD extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } }
  const G = { console: { log() {}, error() {} }, Date: FD, Utilities: { sleep() {} }, ScriptApp: { getProjectTriggers: () => [] },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) } };
  G.globalThis = G; vm.createContext(G); vm.runInContext(src, G);
  const t = ms => { W.now += ms; };
  // 예약표: 낮에는 늘 바뀌고(5분마다 수정 시각이 다름) 새벽 1 · 5 · 6시는 덜 바뀜
  G.planOf_ = () => ({ q: '', fields: '', today: '', gDays: 7 }); G.twoOf_ = () => (o.two ? { old: { id: 'a', name: '2026' }, neu: { id: 'b', name: '2027' }, from: '2027-01-01' } : null);
  G.gfetch_ = () => { t(C.drive); const h = new Date(W.now + 9 * HR).getUTCHours(); return { files: [{ id: 'f', modifiedTime: String(Math.floor(W.now / ([1, 5, 6].includes(h) ? 30 * MIN : 5 * MIN))) }] }; };
  let last = ''; G.post_ = (u, s, b) => { if (b.step === 'file') { t(C.ask); return b.files[0].modifiedTime === last ? { status: 'nochange' } : { status: 'need', file: { id: 'f' }, _: (last = b.files[0].modifiedTime) }; } if (b.step === 'salt') return { salt: 'x' }; if (b.step === 'fail') { skips.push([W.now, b.code]); return {}; } return { status: 'ok' }; };
  G.pair_ = () => null; if (o.pair) { G.resvAsk_ = () => ({}); G.pair_ = () => { t(C.read * 0.75 + C.neuPair); return [{ api: {}, ms: 1, kb: 1 }, { api: {}, ms: 1, kb: 1 }]; }; }   // 두 파일 동시에: 긴 쪽 + 둘째 해석
  G.resvRead_ = (f, pl, from) => { t(from ? C.neu : C.read * 0.75);   // from = 새해 파일(두 번째)
    return { api: {}, ms: 1, kb: 1 }; }; G.resvParse_ = () => ({ stays: {}, hid: [] }); G.resvOver_ = () => ''; G.postRaw_ = () => { t(C.read * 0.25); reads.push(W.now); return { status: 'ok' }; };
  // 정산 · 지난 달 채우기
  let sn = 0; G.settleRead_ = (a, span) => { t(span ? C.month2 : C.settle); if (!span) settles.push(W.now); return { file: { id: 'f', modifiedTime: String(sn++) }, months: span || [], ms: 1, kb: 1 }; };
  G.settleMerge_ = r => ({ cells: 1, months: r.months, note: '', E: {}, mod: () => '' }); G.stPayload_ = () => ({ parts: [] }); G.stMac_ = () => 0; G.stTextN_ = () => 0;
  // 청소 정산: 처음 달은 날짜마다 csDay, 정기는 한 번 csOne
  const csLeft = { '2026-12': 26, '2026-11': 30, '2026-10': 31, '2026-09': 30 };
  G.csMonth_ = (ym, tg, s, left) => { t(2000); if (!csLeft[ym]) { t(C.csOne); return { done: true, note: '' }; } while (csLeft[ym] && left()) { csLeft[ym]--; t(C.csDay); } return { done: !csLeft[ym], note: '' }; };
  const run = (at, k, f) => { W.now = at; const a = W.now; f(); if (W.now > a) runs.push([a, W.now - a, k]); if (W.now - a > 6 * MIN) ok(false, '한 실행 6분 안', [k, W.now - a]); };
  let rest = 0; const end = K(o.to), ev = [];
  for (let x = K(o.from); x < end; x += 5 * MIN) { const h = new Date(x + 9 * HR).getUTCHours(), m = new Date(x).getUTCMinutes(); ev.push([x + 200e3, 'resv']); if (h >= 9 && h < 11 || h >= 7 && h < 22 && m === 0) ev.push([x + 50e3, 'clean']); if (h === 0 && m <= 10) ev.push([x + 50e3, 'clean']); if (m === 15) ev.push([x + 180e3, 'settle']); if (o.papa && h === 7 && m === 5) ev.push([x + 60e3, 'papa']); }
  (o.press || []).forEach(p => ev.push([K(p[0]), p[1]]));
  ev.sort((a, b) => a[0] - b[0]).forEach(([x, k]) => run(x, k, () => { if (k === 'resv') { const before = props.RESV_LAST; G.syncResv(); } else if (k === 'clean') { t(C.clean); G.useAdd_('clean', C.clean); } else if (k === 'papa') { if (G.use24_() >= 83 || G.use24_('papa') >= 3) { rest++; return; } t(o.papa); G.useAdd_('papa', o.papa); } else if (k === 'settle') G.syncSettle(); else G[k](); }));
  const all = (o.past || []).concat(runs), worst = [0, 0]; for (const [a] of runs) { const z = all.reduce((s, [b, ms]) => s + (b > a - 24 * HR && b <= a ? ms : 0), 0) / MIN; if (z > worst[0]) { worst[0] = z; worst[1] = a; } }
  const kh = x => new Date(x + 9 * HR).getUTCHours(), kd = x => new Date(x + 9 * HR).toISOString().slice(0, 10), days = [...new Set(runs.map(r => kd(r[0])))];
  const gaps = (f, d) => { const g = []; for (let i = 1; i < reads.length; i++) if (f(kh(reads[i - 1])) && f(kh(reads[i])) && kd(reads[i]) === kd(reads[i - 1]) && (!d || kd(reads[i]) === d)) g.push((reads[i] - reads[i - 1]) / MIN); return g; }, avg = g => Math.round(g.reduce((a, b) => a + b, 0) / (g.length || 1) * 10) / 10, dayH = h => h >= 7;
  const table = days.map(d => ({ d, 합: Math.round(runs.filter(r => kd(r[0]) === d).reduce((s, r) => s + r[1], 0) / MIN), 낮간격: avg(gaps(dayH, d)), 최대: Math.round(Math.max(0, ...gaps(dayH, d))), 정산: settles.filter(x => kd(x) === d).length }));
  return { worst: Math.round(worst[0] * 10) / 10, at: new Date(worst[1] + 9 * HR).toISOString().slice(5, 16), table, day: avg(gaps(dayH)), night: avg(gaps(h => h < 6)), max: Math.round(Math.max(0, ...gaps(() => true)) * 10) / 10, over20: gaps(dayH).filter(g => g > 21).length, nGap: gaps(dayH).length, settles, skips, rest, papaRuns: runs.filter(r => r[2] === 'papa').length, props, G, W, runs, csLeft };
}
// 붙여 넣기 전 24시간: 12/24 운영과 같게(예약표 76분 · 청소표 6분 = 하루 82~83분)를 시간마다 고르게
const past = at => { const a = []; for (let i = 24; i > 0; i--) a.push([K(at) - i * HR, 82 / 24 * MIN, 'past']); return a; };
const T0 = '2026-12-26T10:00:00', hrs = 10, props = { USE_DAY: JSON.stringify({ d: '2026-12-26', clean: 6 * MIN * hrs / 24, resv: 76 * MIN * hrs / 24, settle: 0 }) };
const base = { from: T0, to: '2027-01-03T00:00:00', props, past: past(T0), press: [['2026-12-26T10:07:00', 'syncSettleNow'], ['2026-12-26T10:12:00', 'settleYear']] };
const show = (n, r) => { console.log(`       ${n}: 가장 많은 24시간 ${r.worst}분(${r.at}) · 낮 간격 평균 ${r.day}분 · 새벽 ${r.night}분 · 가장 긴 간격 ${r.max}분 · 낮에 20분을 넘은 간격 ${r.over20}/${r.nGap}번 · 건너뜀 ${r.skips.length}`); r.table.forEach(x => console.log('         ' + JSON.stringify(x))); };
const r = sim(base); show('평소 + 채우기', r);
if (alt) process.exit(0);
const full = r.table.slice(1, -1), yr = JSON.parse(r.props.SETTLE_YEAR || '{}');
ok(r.worst <= 84, '붙여 넣은 날부터 8일, 어느 24시간을 잘라도 84분 이하(채우기 포함)', r.worst);
ok(full.every(x => x.정산 === 6) && !r.skips.length, '정산 하루 6번 모두 · 건너뜀 0', full);
ok(yr.q && !yr.q.length && r.props.CS_QUEUE === '', '채우기(지난 달 정산 · 청소 정산) 모두 끝남', [yr.q, r.props.CS_QUEUE, r.csLeft]);
ok(r.table.every(x => x.낮간격 <= DAY_WAS), `낮 예약표 간격: 전 평균 ${DAY_WAS}분 → 날마다 그 이하(채우는 날 포함)`, r.table);
// PAPA(결정 545)를 켜면: 하루 1번(07시), 한 번 8초로 넉넉히 — 실제는 약 3초(2026-12-28 papaDry 2.9초 · papaTestOnce 3.2초)
const pp = sim(Object.assign({}, base, { papa: 8000, props: Object.assign({ PAPA_TARGETS: 'prod' }, props) })); show('PAPA 켬', pp);
ok(pp.worst <= 84.5 && !pp.skips.length && pp.table.slice(1, -1).every(x => x.정산 === 6 && x.낮간격 <= DAY_WAS), 'PAPA를 켜도 24시간 84.5분 이하 · 정산 6번 · 낮 예약표 간격 그대로 18분 이하', [pp.worst, pp.table]);
console.log(`       PAPA 읽음 ${pp.papaRuns}번 · 한도 때문에 쉼 ${pp.rest}번`);
// 실제로 두 배(16초) 걸려도: 예약표 간격 · 정산은 그대로이고 PAPA가 쉰다
const p2 = sim(Object.assign({}, base, { papa: 16000, props: Object.assign({ PAPA_TARGETS: 'prod' }, props) })); show('PAPA 한 번 16초', p2); console.log(`       PAPA 읽음 ${p2.papaRuns}번 · 한도 때문에 쉼 ${p2.rest}번`);
ok(p2.worst <= 85 && !p2.skips.length && p2.table.slice(1, -1).every(x => x.정산 === 6 && x.낮간격 <= DAY_WAS), 'PAPA가 두 배 걸려도 예약표 낮 간격 · 정산은 그대로(한도가 차면 PAPA가 쉼)', [p2.worst, p2.table]);
// 읽기가 1.3배 느려져도(새해 파일 등) 한도는 지키고, 예약표가 느려질 뿐 멈춤(30분)으로 보이지 않는다
const s = sim(Object.assign({}, base, { cost: { read: 50000 }, props: Object.assign({}, props) })); show('읽기 1.3배', s);
ok(s.worst <= 87 && s.max <= 30.5 && s.table.slice(1, -1).every(x => x.정산 >= 5), '읽기가 갑자기 1.3배 느려져도 87분 이하 · 가장 긴 간격 30분 이하 · 정산 5번 이상', [s.worst, s.max]);
// 두 해 예약표를 함께 읽는 기간(새해 파일이 생긴 뒤 ~ 2/14, 정산은 ~ 3/31). 둘째 파일을 여는 시간은 아직 잰 적이 없어 +20초 · +25초 두 가지로 본다
//   지켜야 할 것: 정산 6번(이틀째부터) · 어느 24시간도 86분 이하. 대신 낮 예약표 간격이 늘어난다
for (const [neu, settle, pair] of [[20000, 72000], [25000, 78000], [6000, 58000, true]]) { const h = Math.floor(K('2027-01-01T00:00:00') / HR), even = m => JSON.stringify(Object.fromEntries(Array.from({ length: 24 }, (_, i) => [h - 1 - i, m / 24 * MIN])));
  const z = sim({ from: '2027-01-01T00:00:00', to: '2027-01-09T00:00:00', two: true, pair, cost: { neu, settle }, past: past('2027-01-01T00:00:00').map(x => [x[0], 78 / 24 * MIN, x[2]]), props: { USE24_ON: '1', RESV_ONE: '42000', CS_QUEUE: '', CS_QVER: 'c3', USE24_resv: even(64), USE24_clean: even(7), USE24_settle: even(7) } }); show(`두 해 파일(${pair ? '동시에 읽기, ' : ''}둘째 +${neu / 1000}초)`, z);
  ok(z.worst <= 86 && z.max <= 30.5 && z.table.slice(1).every(x => x.정산 === 6), `두 해 파일을 함께 읽어도(${pair ? '동시에 읽기, ' : ''}+${neu / 1000}초) 24시간 86분 이하 · 정산 6번(이틀째부터) · 가장 긴 간격 30분 이하`, [z.worst, z.max, z.table.map(x => x.정산)]); }
// 한도에 걸리면: 정산은 건너뛰고 까닭을 서버에 알림
{ const h = Math.floor(K('2026-12-28T08:00:00') / HR), b = {}; for (let i = 1; i < 24; i++) b[h - i] = 4 * MIN; const z = sim({ from: '2026-12-28T08:15:00', to: '2026-12-28T08:25:00', props: { USE24_ON: '1', USE24_resv: JSON.stringify(b), CS_QUEUE: '', CS_QVER: 'c3' } });
  ok(!z.settles.length && z.skips.length === 1 && z.skips[0][1] === 'budget' && /건너뜀 — 지난 24시간 실행 9\d분/.test(z.props.SETTLE_LAST), '84분을 넘으면 정산 건너뜀 · 서버에 까닭(budget)', [z.skips, z.props.SETTLE_LAST]); }
// 화면: 정한 시각이 지났는데 자료가 안 들어왔으면 까닭 한 줄(settle/sheet-mode.js missed)
{ const w = {}; w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/sheet-mode.js'), 'utf8'), w); const M = w.SettleSheet, at = K('2026-12-24T08:19:00'), st = (code, t, msg) => ({ last_code: code, last_msg: msg || '', last_try_at: new Date(K(t)).toISOString(), last_ok_at: new Date(at).toISOString() });
  ok(M.missed(K('2026-12-24T20:19:00'), null, K('2026-12-24T22:59:00')) === '' && M.missed(K('2026-12-24T20:19:00'), null, K('2026-12-24T23:30:00')) === '', '화면: 제때 들어왔거나 아직 올 시간이면 아무 말 없음');
  ok(M.missed(at, st('budget', '2026-12-24T23:18:00'), K('2026-12-24T23:19:00')) === '오늘 23시 연동을 건너뜀(구글 실행 한도)' && M.missed(at, st('budget', '2026-12-24T23:18:00'), K('2026-12-25T01:00:00')) === '어제 23시 연동을 건너뜀(구글 실행 한도)', '화면: 한도로 건너뛴 까닭(바로 · 자정 뒤에는 어제로)', M.missed(at, st('budget', '2026-12-24T23:18:00'), K('2026-12-25T01:00:00')));
  ok(/^오늘 11시 연동 실패\(구글 시트 읽기 실패\)$/.test(M.missed(at, st('gapi', '2026-12-24T11:18:00', '구글 시트 읽기 실패'), K('2026-12-24T11:30:00'))) && /^오늘 11시에 새 자료가 안 들어옴/.test(M.missed(at, null, K('2026-12-24T12:10:00'))) && /건너뜀.*다음 받기 내일 08:00쯤/.test(M.stampHtml(at, true, K('2026-12-24T23:19:00'), st('budget', '2026-12-24T23:18:00'))), '화면: 실패 까닭 · 까닭을 모르면 모른다고 · 기준 시각 줄에 함께'); }
console.log(bad ? 'SOME FAIL' : 'ALL PASS'); process.exit(bad ? 1 : 0);
