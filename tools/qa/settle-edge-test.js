// 숙박이 예약표 자료 없는 달에 걸친 예약 = 「대조 못 함」(settle/judge.js edge, 일일 · 월 같은 함수). 자료가 다 있거나, 있는 달 안에서 틀린 것은 그대로 불일치. 지어낸 자료
//   쓰는 법: node settle-edge-test.js <저장소> <xlsx>
const path = require('path'), ROOT = process.argv[2] || path.resolve(__dirname, '../..'), X = require(process.argv[3] || ROOT + '/web/vendor/xlsx-0.20.3.full.min.js'), L = require('./settle-case-lib.js')(ROOT, X), { memo, AG } = L;
let fail = 0; const ok = (c, m, n) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m + (c || n === undefined ? '' : ' — ' + JSON.stringify(n))); };
const C = '00FFFF', st = memo('48123', '스테이션'), H = ['예약번호', '투숙자명', '객실-상품', '체크인', '체크아웃', '판매가(KRW)', '상태'], M3 = ['2026-10', '2026-11', '2026-12'], M1 = ['2026-11'], pre = ['2026-10-30', '2026-11-03'], post = ['2026-11-29', '2026-12-03'];
const run = (cells, stay, months, amt) => { const s = L.sync({ start: '2026-10-20', days: 60, main: [[501, '2026-11-05', 1, 100000, AG, memo('1800000001')]].concat(cells) }, months), F = () => [L.file('공홈.xlsx', [{ raw: ['48123', '가', '[본관] 디럭스', stay[0] + ' 15:00', stay[1] + ' 11:00', amt || 280000, '이용완료'] }], H), L.file('아고다.xlsx', [['1800000001', 100000, '2026-11-05', '2026-11-06']])];
  const w = L.scr(), d = w.SettleDaily.run(F(), 0, s), w2 = L.scr(), l = w2.SettleMonth.load(F(), s), m = l.errors.length ? null : w2.SettleMonth.month('2026-11', 0), P = a => a.filter(p => /FLAT|스테이션/.test(p.channel || p.ch || '')).map(p => p.status);
  return { w, d, m, dp: P(d.problems), mp: m ? P(m.problems) : ['오류'], edge: (d.edge || []).length, lk: m ? m.lacks.map(x => x.kind) : [] }; };
const c = (d, n, a) => [502, d, n, a, C, st], see = r => ({ d: r.dp, ds: r.d.status, m: r.mp, ms: r.m && r.m.J.status, edge: r.edge, lk: r.lk });
// 다섯 꼴 × (석 달 자료 / 11월만)
{ const a = [c('2026-10-30', 4, 280000)], x = run(a, pre, M3), y = run(a, pre, M1); ok(!x.dp.length && x.mp[0] === 'SPLIT_ERR', '지난달부터 한 칸 · 자료 있음: 달로 나누지 않은 것만 월에서 알림(그대로)', see(x)); ok(!y.dp.length && !y.mp.length && y.lk[0] === 'sheet' && y.m.J.status === '확인 대기', '지난달부터 한 칸 · 지난달 자료 없음: 대조 못 함', see(y)); }
{ const a = [c('2026-10-30', 2, 280000), c('2026-11-01', 2, 0)], x = run(a, pre, M3), y = run(a, pre, M1); ok(x.mp[0] === 'SPLIT_ERR', '지난달부터 두 칸 · 자료 있음: 그대로', see(x)); ok(!y.dp.length && !y.mp.length && y.lk[0] === 'edge' && y.m.J.status === '확인 대기' && y.d.status === '확인 대기', '지난달부터 두 칸 · 지난달 자료 없음: 「체크인 날짜 불일치」가 아니라 대조 못 함', see(y)); }
{ const a = [c('2026-11-29', 4, 280000)], x = run(a, post, M3), y = run(a, post, M1); ok(x.mp[0] === 'SPLIT_ERR' && y.mp[0] === 'SPLIT_ERR', '다음 달까지 한 칸: 전액을 한 달에 적은 것은 자료와 상관없이 알 수 있으므로 그대로 알림', [see(x), see(y)]); }
{ const a = [c('2026-11-29', 2, 280000), c('2026-12-01', 2, 0)], x = run(a, post, M3), y = run(a, post, M1); ok(!x.dp.length && x.mp[0] === 'SPLIT_ERR', '다음 달까지 두 칸(금액은 앞 칸) · 자료 있음: 그대로', see(x)); ok(!y.dp.length && y.edge === 1 && y.mp[0] === 'SPLIT_ERR', '〃 · 다음 달 자료 없음: 일일은 「숙박 기간 다름」이 아니라 대조 못 함', see(y)); }
{ const a = [c('2026-11-29', 2, 140000), c('2026-12-01', 2, 140000)], x = run(a, post, M3), y = run(a, post, M1); ok(!x.dp.length && !x.mp.length && x.d.status === '정상 완료' && x.m.J.status === '정상 완료', '다음 달까지 두 칸(금액 나눔) · 자료 있음: 정상 완료', see(x));
  ok(!y.dp.length && !y.mp.length && y.edge === 1 && y.lk.join() === 'edge' && y.d.status === '확인 대기' && y.m.J.status === '확인 대기', '〃 · 다음 달 자료 없음: 일일 · 월 모두 대조 못 함, 정상 완료도 불일치도 아님', see(y));
  const e = y.d.edge[0]; ok(e.sheet === 140000 && e.plat === 280000 && /12월 예약표 자료가 없습니다/.test(e.why) && e.l4 === '8123', '까닭 · 양쪽 금액 · 뒤 4자리가 보임', e);
  const r = y.w.SettleLedger.rows(y.d.byDate, ['2026-11-29'], y.d.fileChs)[0]; y.w.SettleExplain.mark(r, y.d.items.filter(i => i.d === '2026-11-29').map(i => [i.k, i.v, i.p])); ok(r.diff === 0 && r.lackS === 140000 && r.lackP === 280000 && r.state === 'lack', '표: 양쪽 금액이 모두 「대조 못 함」 칸으로, 차이 0 · 설명 안 됨 없음', r);
  const D = y.w.SettleDayState.of({ d: '2026-11-29', r: y.d, bld: 'all', issues: [], extra: [] }); ok(D.k === 'pre' && /대조 못 함\(12월 예약표 자료 없음\)/.test(D.why.join()), '날짜 상태 = 대조 전(확인 남음 아님)', [D.k, D.why]);
  ok(y.m.J.wait.some(t => t.t === '대조 못 한 예약 1건(12월 예약표 자료 없음)') && !y.m.J.wait.some(t => /플랫폼 파일을 함께/.test(t.fix)), '월 판정 까닭 = 12월 예약표(플랫폼 파일을 올리라고 하지 않음)', y.m.J.wait);
  ok(y.m.lack.length === 1 && y.m.lack[0].n === 1 && y.m.lack[0].kind === 'edge', '같은 예약을 두 번 세지 않음', y.m.lack); }
// 자료가 없는 달을 핑계로 진짜 틀린 것을 숨기지 않는다
{ const y = run([c('2026-11-29', 1, 140000)], post, M1); ok(y.dp.length === 1 && !y.edge && y.mp.length === 1 && !y.lk.includes('edge'), '칸이 11월 마지막 밤까지 이어지지 않으면(11/30이 빔) 불일치 그대로', see(y)); }
{ const y = run([c('2026-11-29', 2, 300000)], post, M1); ok(y.dp.length === 1 && !y.edge && y.mp.length === 1, '가진 칸의 금액이 이미 총액보다 많으면 불일치 그대로', see(y)); }
{ const y = run([c('2026-11-28', 3, 140000)], post, M1); ok(y.dp.length === 1 && !y.edge && y.mp.length === 1, '체크인 날짜가 다르면 불일치 그대로', see(y)); }
{ const y = run([c('2026-11-10', 2, 140000)], ['2026-11-10', '2026-11-14'], M1); ok(y.dp.length === 1 && !y.edge && y.mp.length === 1, '숙박이 모두 11월 안이면 불일치 그대로', see(y)); }
{ const y = run([c('2026-11-29', 2, 140000), [503, '2026-12-10', 1, 90000, AG, memo('1800000002')]], post, M3); ok(y.dp.length === 1 && !y.edge && y.mp.length === 1, '12월 자료가 있는데 이어지는 칸이 없으면 불일치 그대로', see(y)); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
