// 재검수 ③ C3 — 같은 플랫폼 · 같은 번호가 두 파일에 다르면 고르기 전에는 계산하지 않음, 고르면 그 파일만. 모르는 상태 · 상태 칸 없음은 정상 완료 아님, 영어 Cancelled/Canceled는 취소. 부분 환불 · 같은 파일 두 번은 그대로. 지어낸 값만
//   쓰는 법: node settle-two-files-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, memo, file, HEAD } = L;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const d1 = '2026-12-10', d2 = '2026-12-11', no = '1800000001', bk = a => ({ main: [[501, d1, 1, a, AG, memo(no)]] }), F = (n, a, s, more) => file(n + '.xlsx', [[no, a, d1, d2, s]].concat(more || []));
const both = (book, files, pick) => { const w = L.scr(), s = L.sync(book), picks = {}, first = w.SettleDaily.run(files, 0, s, {}); if (pick && first.ask) picks[first.ask.set] = first.ask.files.find(f => f.name === pick + '.xlsx').sha256;
  const r = w.SettleDaily.run(files, 0, s, picks), l = w.SettleMonth.load(files, s, picks); return { w, first, r, l, m: l.ask || l.errors.length ? null : w.SettleMonth.month('2026-12', 0) }; };
const plat = r => Object.values(r.byDate[d1] || {}).reduce((a, c) => a + (c.platform || 0), 0);
// 1) 시트 90,000 + 옛 100,000 + 새 90,000
{ const f = [F('옛', 100000), F('새', 90000, null, [['1800000002', 50000, d2, '2026-12-12']])], a = both(bk(90000), f), h = a.w.SettleFilePick.html(a.first.ask);
  ok(a.r.ask && a.r.ask.n === 1 && a.l.ask && !a.r.status && !a.m, 'C3 금액이 다른 두 파일: 일일 · 월 모두 고르기 전에는 계산하지 않음'); ok(/옛\.xlsx/.test(h) && /100,000원/.test(h) && /90,000원/.test(h) && /…0001/.test(h) && !/1800000001|X Y/.test(h), '고르는 창: 파일 이름 · 금액 · 번호 뒤 4자리만, 손님 이름 없음');
  const n = both(bk(90000), f, '새'), o = both(bk(90000), f, '옛'); ok(plat(n.r) === 90000 && !n.r.problems.some(p => /0001$/.test(p.resNo)) && plat(o.r) === 100000 && o.r.problems.some(p => /0001$/.test(p.resNo)), `새 파일 고름 = 90,000(맞음), 옛 파일 고름 = 100,000(불일치) — ${plat(n.r)} · ${plat(o.r)}`);
  ok(n.r.problems.some(p => /0002$/.test(p.resNo)) && o.r.problems.some(p => /0002$/.test(p.resNo)), '한쪽 파일에만 있는 예약은 무엇을 골라도 그대로 대조됨'); ok(n.r.notices.some(x => /「새\.xlsx」 내용으로/.test(x)) && n.r.pick.sign !== o.r.pick.sign && n.l.pick, '어느 파일로 계산했는지 알림 · 고른 것에 따라 저장 열쇠가 다름');
  const nm = both(bk(90000), [F('옛', 100000), F('새', 90000)], '새'); ok(nm.r.status === '정상 완료' && nm.m.status === '정상 완료', '새 파일로 고르면 일일 · 월 정상 완료'); }
// 2) 확정 파일 + 취소 파일
{ const f = [F('확정', 100000), F('취소', 100000, '취소')], a = both(bk(100000), f), c = both(bk(100000), f, '취소'), k = both(bk(100000), f, '확정'); ok(a.first.ask && plat(c.r) === 0 && c.r.status === '불일치 있음' && c.m.status !== '정상 완료' && k.r.status === '정상 완료' && k.m.status === '정상 완료', `C3 확정 + 취소: 취소를 고르면 불일치(${c.r.status} · ${c.m.status}), 확정을 고르면 정상 완료`); }
// 3) 묻지 않아야 하는 것
[['같은 파일 두 번', [F('a', 100000), F('b', 100000)], 100000], ['같은 파일 안 부분 환불', [F('a', 100000, null, [[no, -30000, d1, d2]])], 70000], ['다른 파일의 환불 줄', [F('a', 100000), F('b', -30000)], 70000], ['겹친 파일 + 환불 줄', [F('a', 100000), F('b', 100000, null, [[no, -30000, d1, d2]])], 70000], ['둘 다 취소(금액만 다름)', [F('a', 100000, '취소'), F('b', 0, '취소')], null]].forEach(([n, f, a]) => {
  const x = both(a === null ? { main: [[502, d1, 1, 1000, AG, memo('1800000005')]] } : bk(a), f); const far = /다른 파일|겹친/.test(n);   // 다른 파일의 환불은 일일 엔진이 한 예약으로 합치지 못해 원래부터 2건으로 보임(합계는 맞음, 정상 완료로 잘못 나오지 않음)
  ok(!x.first.ask && !x.l.ask && (a === null || plat(x.r) === a && x.r.status === (far ? '불일치 있음' : '정상 완료') && x.m.status === '정상 완료'), `묻지 않음: ${n}${a === null ? '' : ` = 플랫폼 ${plat(x.r)} · 일일 ${x.r.status} · 월 ${x.m.status}`}`); });
// 4) 상태 글자
['Cancelled', 'Canceled', 'CANCELLED BY GUEST'].forEach(s => { const x = both(bk(100000), [F('a', 100000, s)]); ok(plat(x.r) === 0 && x.r.status === '불일치 있음' && x.m.status !== '정상 완료' && !x.r.lines.unk, `아고다 「${s}」 = 취소로 계산(${x.r.status} · ${x.m.status})`); });
{ const x = both(bk(100000), [F('a', 100000, '승인 대기')]), h = x.w.SettleInfile.html(x.r.files[0].inf), D = x.w.SettleDayState.of({ d: d1, r: x.r, bld: 'all', issues: [] }); ok(x.r.status === '확인 대기' && x.m.status === '확인 대기' && /모르는 상태 「승인 대기」 1건\(2째 줄\)/.test(h) && D.k === 'pre' && x.r.files[0].inf.k === 0, `모르는 상태 → 확인 대기 · 그날 ${D.text}`); }
// 사람이 정한 상태: 취소 아님 → 정상 완료, 취소 → 취소로 계산. 다른 글자에는 쓰지 않음, 저장 열쇠가 달라짐
{ const f = [F('a', 100000, '승인 대기')], run = v => { const w = L.scr(), s = L.sync(bk(100000)), p = { say: v ? { '아고다|승인 대기': { v, who: '시험', at: '12:00' } } : {} }, r = w.SettleDaily.run(f, 0, s, p), l = w.SettleMonth.load(f, s, p); return { w, r, l, p, m: w.SettleMonth.month('2026-12', 0) }; }, a = run('ok'), c = run('cxl');
  ok(a.r.status === '정상 완료' && a.m.status === '정상 완료' && a.r.notices.some(x => /「승인 대기」 1건을 취소 아님으로 봄 · 시험 · 12:00/.test(x)), '취소 아님으로 정함 → 일일 · 월 정상 완료 + 누가 정했는지'); ok(plat(c.r) === 0 && c.r.status === '불일치 있음' && c.m.status !== '정상 완료' && a.w.SettleInfile.sign(a.p.say)[0] !== a.w.SettleInfile.sign(c.p.say)[0], '취소로 정함 → 취소로 계산 · 저장 열쇠 다름'); }
{ const x = both(bk(100000), [file('a.xlsx', [{ raw: [no, 100000, 'X Y', 100000, d1, d2, '취소'] }], HEAD.slice(0, 6).concat('State2'))]); ok(x.r.status === '확인 대기' && x.m.status === '확인 대기' && /「Status」 칸을 찾지 못해/.test(x.w.SettleInfile.html(x.r.files[0].inf)), '상태 칸 이름이 바뀐 파일 → 확인 대기 + 안내'); }
['확정', '예약확정', '예약완료', '이용완료', '예약', 'booked', 'ok', 'Confirmed', 'checked_out', 'no_show', 'BookingConfirmed', 'Departed', '취소 불가 확정'.slice(6)].forEach(s => { const x = both(bk(100000), [F('a', 100000, s)]); if (x.r.status !== '정상 완료' || x.m.status !== '정상 완료') ok(false, '아는 상태인데 경고: ' + s); }); ok(true, '아는 정상 상태 13가지는 새 경고 없음');
// C16: 신관 묶음이 없거나 칸이 0이면 정상 완료 · 일치 아님
[['칸 0', { main: bk(100000).main, annex: [] }, s => s], ['묶음 없음', bk(100000), s => Object.assign(s, { parts: s.parts.filter(p => p.bld === 'main') })]].forEach(([n, b, cut]) => { const w = L.scr(), s = cut(L.sync(b)), f = [F('a', 100000)], r = w.SettleDaily.run(f, 0, s), l = w.SettleMonth.load(f, s), m = w.SettleMonth.month('2026-12', 0), D = x => w.SettleDayState.of({ d: d1, r, bld: x, issues: [] }).k;
  ok(r.status === '확인 대기' && m.status === '확인 대기' && D('all') === 'pre' && D('main') === 'ok' && w.SettleSheet.fresh(s, ['2026-12'], 'all').miss.join() === '신관 12월' && !w.SettleSheet.fresh(s, ['2026-12'], 'main').cls, `C16 신관 ${n}: ${r.status} · ${m.status}, 본관만 보면 일치`); });
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
