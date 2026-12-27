// 링크페이(2026-12-27 대표 답 544): 플랫 자체예약 · 공홈 파일에 없음 → 파일과 비교하지 않고 [직접 확인함], 스테이션과 다른 줄. 스테이션 결과는 그대로. 지어낸 자료
//   쓰는 법: node settle-linkpay-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { memo, AG } = L, C = '00FFFF', D = '2026-11-05', E = '2026-11-06', J = JSON.stringify;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const H = ['예약번호', '투숙자명', '객실-상품', '체크인', '체크아웃', '판매가(KRW)', '상태'], flat = (...r) => L.file('공홈.xlsx', r.map(([no, a]) => ({ raw: [no, '가', '[본관] 디럭스', D + ' 15:00', E + ' 11:00', a, '이용완료'] })), H), ag = L.file('아고다.xlsx', [['1800000001', 100000, D, E]]);
const run = (main, files) => { const w = L.scr(), s = L.sync({ start: '2026-10-25', days: 75, main: [[501, D, 1, 100000, AG, memo('1800000001')]].concat(main) }, ['2026-10', '2026-11', '2026-12']), K = c => w.OPS.Settle.recon.findChannelDef(c) || c, r = w.SettleDaily.run(files.concat([ag]), 0, s), w2 = L.scr(); w2.SettleMonth.load(files.concat([ag]), s); const m = w2.SettleMonth.month('2026-11', 0);
  const list = iss => w.SettleDirect.state(w.SettleDirect.list(r.book, { from: D, to: D }, K), iss), day = iss => w.SettleDayState.of({ d: D, r, bld: 'all', issues: iss, direct: list(iss) }), dm = w2.SettleDirect.list(m.book, { ym: '2026-11' }, K), led = w.SettleLedger.rows(r.byDate, [D], r.fileChs);
  return { w, r, m, list, day, dm, led, why: w.SettleSelfCheck.check(s.parts, '2026-11', { from: D, to: D }).items.map(x => x.why) }; };
const st = [502, D, 1, 70000, C, memo('48123', '스테이션')], lk = [503, D, 1, 80000, C, memo('48200', '링크페이')], F = flat(['48123', 70000]), ch = (r, c) => r.channels.find(x => x.channel === c);
const a = run([st], [F]), b = run([st, lk], [F]);
ok([a, b].every(x => x.r.status === '정상 완료' && x.m.status === '정상 완료' && !x.r.problems.length && !x.m.problems.length) && J(ch(a.r, 'FLAT 자체예약')) === J(ch(b.r, 'FLAT 자체예약')) && J(ch(a.m, 'FLAT 자체예약')) === J(ch(b.m, 'FLAT 자체예약')) && a.day([]).text === '일치', '스테이션 결과는 링크페이가 있어도 그대로(일일 · 월 맞음, 차이 0)');
const p = b.list([])[0]; ok(b.dm.length === 1 && b.dm[0].ch === '링크페이' && p.ch === '링크페이' && p.room === '503' && p.amt === 80000 && b.day([]).text === '직접 확인 1건', '링크페이는 「파일에 없음」이 아니라 직접 확인 1건(일일 · 월 같음)');
ok(b.led.map(x => x.ch).join() === '아고다,FLAT 자체예약,링크페이' && b.led[2].sheet === 80000 && b.led[2].diff == null && b.w.SettleLedger.colorOf('링크페이') === '#00FFFF', '표: 스테이션 바로 다음 줄 「링크페이」 · 하늘색 · 예약표 금액에 들어가고 차이에는 없음');
const iss = [{ id: 'x', kind: 'daily', occurred_on: D, room: '503', res_last4: p.l4 || null, amount_before: 80000, cause: '직접 확인: 링크페이', created_at: '2026-11-06T01:00:00Z' }]; ok(b.day(iss).text === '특이사항 정리됨', '[직접 확인함] 1번이면 그날이 끝남');
{ const z = run([st, lk], []); ok(z.r.skipped.map(x => x.channel).join() === '스테이션' && z.m.lack.map(x => x.ch).join() === 'FLAT 자체예약', '플랫 파일이 없을 때: 기다리는 파일은 스테이션 것만'); }
{ const z = run([[502, D, 1, 70000, C, '예약 번호\n48123']], [F]), y = run([[502, D, 1, 70000, C, null]], [F]); ok(/하늘색 칸 — 메모에 스테이션 \/ 링크페이를 적어 주세요/.test(z.why.join()) && /하늘색 칸/.test(y.why.join()) && !z.dm.length && !a.why.length && !b.why.length, '하늘색인데 메모에 이름이 없으면 짐작하지 않고 고칠 곳을 알림(' + z.why.concat(y.why).join(' / ') + ')'); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
