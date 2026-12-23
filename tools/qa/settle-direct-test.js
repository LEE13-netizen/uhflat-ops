// 결정 477 = 가 — 대조 방법이 없는 플랫폼(에어비앤비 · 쿠팡 · B2B) 예약: 직접 확인 전 = 확인 남음, 확인 = 정리됨, 취소하면 다시 남음, 예약표 금액이 바뀌면 다시 확인. 일일 · 월 같은 규칙. 지어낸 값만
//   쓰는 법: node settle-direct-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, COL, memo, file } = L;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const D1 = '2026-12-10', D2 = '2026-12-11', ag = [file('아고다.xlsx', [['1800000001', 100000, D1, D2]])];
const bk = (ch, amt, extra) => ({ main: [[501, D1, 1, 100000, AG, memo('1800000001')], [502, D1, 1, amt || 88000, COL[ch] || null, ch + ' - 시험\n\n예약 번호\nZZ12345678']].concat(extra || []) });
const run = (book, files) => { const w = L.scr(), s = L.sync(book), r = w.SettleDaily.run(files || ag, 0, s), l = w.SettleMonth.load(files || ag, s), m = w.SettleMonth.month('2026-12', 0), K = c => w.OPS.Settle.recon.findChannelDef(c) || c, SD = w.SettleDirect;
  return { w, s, r, m, SD, dd: SD.list(r.book, { from: r.range.from, to: r.range.to }, K), dm: SD.list(m.book, { ym: '2026-12' }, K), day: (iss, d, b) => w.SettleDayState.of({ d: d || D1, r, bld: b || 'all', issues: iss, direct: SD.state(SD.list(r.book, { from: r.range.from, to: r.range.to }, K), iss) }) }; };
const iss = (b, cause, at, amt, id) => ({ id: id || cause + at, kind: 'daily', occurred_on: b.d, room: b.room, res_last4: b.l4 || null, amount_before: amt === undefined ? b.amt : amt, cause, created_at: '2026-12-20T0' + at + ':00:00Z' });
{ const { SD } = run(bk('에어비앤비')); ok(['에어비앤비', '쿠팡', 'B2B'].every(SD.noMethod) && !['아고다', '부킹닷컴', '네이버', 'FLAT 자체예약', '웹베즈', '현장결제', 'VIP', '기타 결제', '채널 미확인', '(채널 없음)', ''].some(SD.noMethod), '대조 방법 없음 = 에어비앤비 · 쿠팡 · B2B만(현장결제 · VIP · 채널 모름은 아님)'); }
['에어비앤비', '쿠팡', 'B2B'].forEach(ch => { const x = run(bk(ch)), b = x.dd[0], A = [iss(b, '직접 확인: ' + ch, 1)], C = A.concat(iss(b, '직접 확인 취소: ' + ch, 2)), R = C.concat(iss(b, '직접 확인: ' + ch, 3)), t = i => x.day(i).text;
  ok(x.dd.length === 1 && b.amt === 88000 && b.room === '502' && JSON.stringify(x.dm) === JSON.stringify(x.dd), `${ch}: 일일 · 월이 같은 예약 1건(502 · 88,000)`);
  ok(t([]) === '확인 남음 1건' && t(A) === '특이사항 정리됨' && t(C) === '확인 남음 1건' && t(R) === '특이사항 정리됨' && !/파일 없음/.test(x.day([]).why.join()), `${ch}: 확인 전 ${t([])} → 확인 ${t(A)} → 취소 ${t(C)} → 다시 확인 ${t(R)}`);
  ok(x.m.status === '정상 완료' && !x.m.lack.some(g => g.ch === ch) && x.r.status === '정상 완료' && !x.r.skipped.length, `${ch}: 월 엔진 쪽은 자료 부족으로 막지 않음(화면이 직접 확인 수로 막음)`); });
{ const x = run(bk('에어비앤비')), y = run(bk('에어비앤비', 95000)), A = [iss(x.dd[0], '직접 확인: 에어비앤비', 1)], j = y.SD.state(y.dd, A)[0].s; ok(j.k === 'changed' && y.day(A).text === '확인 남음 1건' && /88,000원 → 95,000원/.test(y.SD.html(y.SD.state(y.dd, A), '에어비앤비', 'x', {}, null)), '확인 뒤 예약표 금액이 88,000 → 95,000으로 바뀌면 다시 확인');
  ok(x.day([iss(x.dd[0], '에어비앤비 금액 다름 — 90,000으로 들어옴', 1)]).text === '특이사항 정리됨', '[금액이 다름]으로 적은 특이사항도 처리된 것');
  ok(x.day([Object.assign(iss(x.dd[0], '직접 확인: 에어비앤비', 1), { room: '503' })]).k === 'left' && x.day([Object.assign(iss(x.dd[0], '직접 확인: 에어비앤비', 1), { occurred_on: D2 })]).k === 'left', '다른 방 · 다른 날의 확인은 쓰지 않음');
  const s1 = x.SD.sign(x.SD.state(x.dd, [])), s2 = x.SD.sign(x.SD.state(x.dd, A)), s3 = x.SD.sign(x.SD.state(x.dd, A.concat(iss(x.dd[0], '직접 확인 취소: 에어비앤비', 2)))); ok(new Set([s1, s2, s3].map(String)).size === 3 && !x.SD.sign([]).length, '저장 열쇠: 확인 전 · 확인 · 취소가 서로 다른 실행, 해당 예약이 없으면 전과 같은 열쇠'); }
// 월 경계: 11/30부터 3박 → 12월에도 묵는 예약. 11월 자료가 없는 화면에서도 같은 금액
{ const x = run(bk('에어비앤비', 88000, [[503, '2026-11-30', 3, 300000, COL['에어비앤비'], '에어비앤비 - 시험\n\n예약 번호\nYY12340000']])), b = x.dm.find(z => z.room === '503'), K = c => c, late = x.SD.list(x.s.parts.filter(p => p.ym !== '2026-11'), { ym: '2026-12' }, K).find(z => z.room === '503');
  ok(b && b.d === '2026-11-30' && b.amt === 300000 && late.amt === 300000 && late.l4 === b.l4 && x.SD.list(x.s.parts, { ym: '2027-01' }, K).length === 0, '월 경계 예약: 체크인 11/30 · 전체 300,000, 11월 자료를 안 읽어도 같은 금액 · 1월에는 없음'); }
{ const x = run({ main: [[501, D1, 1, 100000, AG, memo('1800000001')], [503, D1, 1, 77000, null, '현장결제 - 시험']] }); ok(!x.dd.length && x.day([]).text === '일치', '대조 방법 없는 예약이 없는 날은 그대로 일치'); }
{ const x = run(Object.assign(bk('에어비앤비'), { annex: [[301, D1, 1, 50000, AG, memo('1800000002')]] }), [file('아고다.xlsx', [['1800000001', 100000, D1, D2], ['1800000002', 50000, D1, D2]])]); ok(x.day([], D1, 'annex').text === '일치' && x.day([], D1, 'main').k === 'left', '신관만 보면 일치, 본관은 확인 남음'); }
{ const x = run(bk('에어비앤비'), [file('아고다.xlsx', [['1800000001', 90000, D1, D2]])]); const t = x.day([]); ok(t.n === 2 && x.day([iss(x.dd[0], '직접 확인: 에어비앤비', 1)]).n === 1, '불일치가 함께 있으면 직접 확인해도 불일치는 남음(' + t.text + ')'); }
// ---------- 파일 없이 · 파일 기간 밖(Ops 11기 2026-12-23): 그날이 대조 방법 없는 예약뿐일 때만 ----------
{ const Z = '2026-12-20', ab = (r, d, ch, n) => [r, d, 1, 88000, COL[ch] || null, ch + ' - 시험\n\n예약 번호\nZZ1234567' + n], NOW = Date.now;
  const go = (rows, o) => { o = o || {}; const w = L.scr(), s = L.sync(Object.assign({ main: [[501, D1, 1, 100000, AG, memo('1800000001')], [504, D2, 1, 100000, AG, memo('1800000003')]].concat(rows) }, o.annex ? { annex: o.annex } : {})), t = NOW(); s.parts.forEach(p => { p.synced = t - (o.old || 1) * 3600e3; }); if (o.drop) s.parts = s.parts.filter(o.drop); if (o.off) s.ok = false;
    const K = c => w.OPS.Settle.recon.findChannelDef(c) || c, r = o.file ? w.SettleDaily.run([file('아고다.xlsx', [['1800000001', 100000, D1, D2], ['1800000003', 100000, D2, '2026-12-12']])], 0, s) : null, B = o.bld || 'all';
    if (r && o.bad) r.lines.unread = 1;
    return (d, f) => { const iss0 = f ? w.SettleDirect.list(s.parts, { from: d, to: d }, K).map((b, i) => iss(b, '직접 확인: ' + b.ch, 1, b.amt, 'i' + i)) : [], led = w.SettleLedger.sheetByCheckin(s.parts, d, d, K, B), S = w.SettleDirect.solo({ sync: s, from: d, to: d, led, bld: B, chKey: K, issues: iss0, today: o.today || '2026-12-31' }); return w.SettleDayState.of({ d, r, bld: B, issues: iss0, solo: S[d], direct: [] }).text; }; };
  const two = (n, f, d, a, b) => { const x = f(d || Z), y = f(d || Z, 1); ok(x === a && y === b, `${n}: 확인 전 「${x}」 → 확인 뒤 「${y}」`); };
  ['에어비앤비', '쿠팡', 'B2B'].forEach(ch => two(`파일 없이 ${ch}만`, go([ab(502, Z, ch, 1)]), Z, '확인 남음 1건', '특이사항 정리됨'));
  two('파일 기간 밖 날', go([ab(502, Z, '에어비앤비', 1)], { file: 1 }), Z, '확인 남음 1건', '특이사항 정리됨');
  two('현장결제 · VIP가 함께', go([ab(502, Z, '에어비앤비', 1), [503, Z, 1, 77000, COL['현장결제'], '현장결제 - 시험'], [505, Z, 1, 66000, COL['VIP'], 'VIP - 시험']]), Z, '확인 남음 1건', '특이사항 정리됨');
  two('두 예약', go([ab(502, Z, '에어비앤비', 1), ab(503, Z, '쿠팡', 2)]), Z, '확인 남음 2건', '특이사항 정리됨');
  two('대조할 수 있는 예약(아고다)이 하나라도', go([ab(502, Z, '에어비앤비', 1), [503, Z, 1, 90000, AG, memo('1800000009')]]), Z, '대조 전', '대조 전');
  two('대조할 수 있는 예약이 있고 파일 기간 밖', go([ab(502, Z, '에어비앤비', 1), [503, Z, 1, 90000, AG, memo('1800000009')]], { file: 1 }), Z, '대조 전', '대조 전');
  two('채널을 모르는 예약이 함께', go([ab(502, Z, '에어비앤비', 1), [503, Z, 1, 90000, null, '김시험']]), Z, '대조 전', '대조 전');
  two('현장결제만 있는 날', go([[503, Z, 1, 77000, COL['현장결제'], '현장결제 - 시험']]), Z, '대조 전', '대조 전');
  two('다른 동에 아고다 · 전체', go([ab(502, Z, '에어비앤비', 1)], { annex: [[301, Z, 1, 90000, AG, memo('1800000009')]] }), Z, '대조 전', '대조 전');
  two('다른 동에 아고다 · 본관만', go([ab(502, Z, '에어비앤비', 1)], { annex: [[301, Z, 1, 90000, AG, memo('1800000009')]], bld: 'main' }), Z, '확인 남음 1건', '특이사항 정리됨');
  two('연동 자료가 오래됨(27시간)', go([ab(502, Z, '에어비앤비', 1)], { old: 27 }), Z, '대조 전', '대조 전');
  two('신관 자료 없음', go([ab(502, Z, '에어비앤비', 1)], { drop: p => p.bld !== 'annex' }), Z, '대조 전', '대조 전');
  two('연동 못 읽음', go([ab(502, Z, '에어비앤비', 1)], { off: 1 }), Z, '대조 전', '대조 전');
  two('아직 오지 않은 날', go([ab(502, Z, '에어비앤비', 1)], { today: '2026-12-19' }), Z, '대조 전', '대조 전');
  two('올린 파일에 못 읽은 줄', go([ab(502, Z, '에어비앤비', 1)], { file: 1, bad: 1 }), Z, '대조 전', '대조 전'); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
