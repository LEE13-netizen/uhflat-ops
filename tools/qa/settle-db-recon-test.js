// WINGS 명단 ↔ OPS 전체 고객 목록 대조 계산(settle/db-recon.js) — 가짜 자료만
//   2026-12-09 대표 결정 138 = 가(시안대로) · 4단계 "DB 명단 대조" · 132 = 가(예약표 파일 없이 대조)
const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
require(path.join(ROOT, 'settle', 'db-recon.js'));
const D = globalThis.SettleDbRecon;
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };

const w = (resNo, dong, room, ci, co, status, partner) => ({ resNo, dong, room, wingsRoom: (dong === 'annex' ? '3' : '') + room, name: 'W' + resNo, ci, co, status: status || 'RS', partner: partner || '아고다' });
const g = (room, ci, out, last4, state, platform, extra) => Object.assign({ room, ci, out, nights: 0, platform: platform || '아고다', state: state || 'future', sheetPos: null, resLast4: last4, src: 'sheet' }, extra || {});

// 1) 모두 맞음
{
  const W = [w('A0001234', 'main', '518', '2026-12-20', '2026-12-22'), w('B0005678', 'annex', '305', '2026-12-05', '2026-12-06')];
  const L = [g('main-518', '2026-12-20', '2026-12-22', '1234'), g('annex-305', '2026-12-05', '2026-12-06', '5678')];
  const r = D.compare(W, L, { full: false });
  rec('1 모두 맞으면 불일치 0', r.probs.length === 0 && r.nPairs === 2 && r.nWLive === 2 && r.nL === 2, JSON.stringify({ p: r.probs.length, pairs: r.nPairs, nL: r.nL }));
}
// 2) 시안 네 줄: 누락 · 박수 · 객실 · 상태
{
  const W = [
    w('X0001234', 'main', '518', '2026-12-20', '2026-12-21'),             // 예약표에 없음
    w('X0005678', 'main', '1203', '2026-12-01', '2026-12-03'),            // WINGS 2박
    w('X0009012', 'annex', '305', '2026-12-05', '2026-12-06'),            // WINGS 305호
    w('X0003456', 'main', '710', '2026-12-11', '2026-12-12', '취소'),     // WINGS 취소
  ];
  const L = [
    g('main-1203', '2026-12-01', '2026-12-04', '5678', 'future', '아고다', { sheetPos: '본관 412' }),
    g('annex-306', '2026-12-05', '2026-12-06', '9012', 'future', '아고다', { sheetPos: '신관 88' }),
    g('main-710', '2026-12-11', '2026-12-12', '3456', 'stay'),
  ];
  const r = D.compare(W, L, {});
  const by = k => r.probs.filter(p => p.kind === k);
  rec('2-1 묶음 순서 = 누락 → 날짜 · 박수 → 객실 → 상태', r.probs.map(p => p.kind).join(',') === '0,1,2,3', r.probs.map(p => D.kindName(p.kind)).join(' / '));
  rec('2-2 누락: 518호 · OPS 손님 목록에 없음 ← WINGS 있음 · 뒤 4자리', by(0)[0].room === '518호' && by(0)[0].lines[0].s === 'OPS 손님 목록에 없음' && by(0)[0].last4 === '1234', JSON.stringify(by(0)[0].lines));
  rec('2-3 박수: 예약표 3박 ← WINGS 2박 · 고칠 곳 시트 위치', by(1)[0].lines[0].f === '박수' && by(1)[0].lines[0].s === '3박' && by(1)[0].lines[0].w === '2박' && by(1)[0].fix === '예약표 본관 412행', JSON.stringify(by(1)[0]));
  rec('2-4 객실(뒤 4자리로 짝): 호수 신관 306호 ← 신관 305호', by(2)[0].lines[0].f === '호수' && by(2)[0].lines[0].s === '신관 306호' && by(2)[0].lines[0].w === '신관 305호' && by(2)[0].fix === '예약표 신관 88행', JSON.stringify(by(2)[0].lines));
  rec('2-5 상태: 예약표 투숙 ← WINGS 취소', by(3)[0].lines[0].s === '투숙' && by(3)[0].lines[0].w === '취소', JSON.stringify(by(3)[0].lines));
  rec('2-6 개수 표시', r.counts.map(c => c.name + ' ' + c.n).join(' · ') === '누락 1 · 날짜 · 박수 1 · 객실 1 · 상태 1', r.counts.map(c => c.name + c.n).join(','));
}
// 3) 예약표엔 있는데 WINGS 없음(범위 안만) · 취소 · 사라짐은 알리지 않음
{
  const W = [w('Y0000001', 'main', '401', '2026-12-10', '2026-12-11'), w('Y0000002', 'main', '402', '2026-12-20', '2026-12-21'), w('Y0000003', 'main', '403', '2026-12-15', '2026-12-16', 'CANCEL')];
  const L = [g('main-401', '2026-12-10', '2026-12-11', '0001'), g('main-402', '2026-12-20', '2026-12-21', '0002'),
    g('main-404', '2026-12-12', '2026-12-13', '9999'),               // WINGS 없음 → 알림
    g('main-405', '2026-12-13', '2026-12-14', '8888', 'gone'),       // 예약표에서 사라짐 → 알리지 않음
    g('main-406', '2026-12-25', '2026-12-26', '7777')];              // WINGS 범위 밖 → 알리지 않음
  const r = D.compare(W, L, {});
  rec('3-1 WINGS 취소 줄이 목록에 없어도 누락 아님', !r.probs.some(p => p.room === '403호'), r.probs.map(p => p.room).join(','));
  rec('3-2 예약표엔 있는데 WINGS 없음 = 범위 안 1건만', r.probs.length === 1 && r.probs[0].room === '404호' && r.probs[0].lines[0].w === 'WINGS 없음', r.probs.map(p => p.room + ':' + p.lines[0].s).join(','));
}
// 4b) 2026-12-21 운영 「DB 명단」(대표 지적 807 · 808 · 1406 · 1609, 가짜 값으로 재현)
{
  const W = [w('M0000808', 'main', '808', '2026-12-22', '2026-12-23'),                       // 예약표 연동이 앞 연박과 한 줄(12/19~24)로 합침
    w('M0001406', 'main', '1406', '2026-12-22', '2026-12-23'),                                // 같은 방 · 입실일에 '사라짐' 줄이 남고 살아 있는 줄은 12/20~24
    w('M0003307', 'annex', '33073507', '2026-12-22', '2026-12-24'),                           // 윙스 객실 칸에 방 두 개("3307, 3507")
    w('M0000807', 'main', '807', '2026-12-22', '2026-12-24')];                                // 손님 목록에 없음(메모 빈 칸)
  const L = [g('main-808', '2026-12-19', '2026-12-24', '1111'), g('main-1406', '2026-12-20', '2026-12-24', '2222'), g('main-1406', '2026-12-22', '2026-12-23', '1406', 'gone'),
    g('annex-307', '2026-12-22', '2026-12-24', '3307'), g('annex-507', '2026-12-22', '2026-12-24', '3307')];
  const r = D.compare(W, L, {});
  const at = room => r.probs.filter(p => p.room === room);
  rec('4b-1 연박으로 합쳐진 예약표 줄이 WINGS 기간을 덮으면 문제 아님(808)', !at('808호').length && r.nCovered >= 1, r.probs.map(p => p.room + ':' + p.lines.map(l => l.s).join('/')).join(' | '));
  rec('4b-2 같은 방 · 입실일의 사라진 줄보다 살아 있는 연박 줄 먼저 — "사라짐 ↔ 예약" 안 뜸(1406)', !at('1406호').length, JSON.stringify(at('1406호').map(p => p.lines)));
  rec('4b-3 윙스 객실 칸이 호수 꼴 아님 → 호수로 안 씀 · 예약번호 뒤 4자리로 두 방 모두 짝(호수 불일치 · 예약표에만 없음)', !r.probs.some(p => /3307350|윙스 객실 배정 전/.test(p.room) || p.lines.some(l => l.f === '호수')) && !r.probs.some(p => /307호|507호/.test(p.room)),
    r.probs.map(p => p.room + ':' + p.lines.map(l => l.f + l.s + '/' + l.w).join(',')).join(' | '));
  rec('4b-4 손님 목록에 없는 예약 = "OPS 손님 목록에 없음" + 메모 확인 안내(807)', at('807호').length === 1 && /메모/.test(at('807호')[0].fix), JSON.stringify(at('807호')[0] || {}).slice(0, 160));
}

// 4c) 2026-12-21 거짓 경고 거르기 — 예약표 칸 그대로의 정산 연동 자료(sheetBookings)로 한 번 더(목록은 오늘 + 7일 · 메모 있는 칸 · 연박 합침)
{
  const parts = [{ ym: '2026-12', bld: 'main', payload: { nights: [['2026-12-29', 708, 'sold', 1, '아고다', 0, '2026-12-29', 2, 't1'], ['2026-12-30', 708, 'sold', 1, '아고다', 0, '2026-12-29', 2, 't1'],
      ['2026-12-21', 1203, 'sold', 1, '아고다', 0, '2026-12-21', 1, 't2']] } },
    { ym: '2026-12', bld: 'annex', payload: { nights: [['2026-12-22', 31206, 'sold', 1, '아고다', 0, '2026-12-22', 2, 't3']] } }];
  const SB = D.sheetBookings(parts);
  rec('4c-1 정산 연동 자료 → 예약 칸(방 · 입실 · 퇴실, 신관 앞 3 떼기)', SB.length === 3 && SB.some(b => b.room === 'main-708' && b.ci === '2026-12-29' && b.co === '2026-12-31') && SB.some(b => b.room === 'annex-1206' && b.co === '2026-12-24'), JSON.stringify(SB));
  const W = [w('Q0000708', 'main', '708', '2026-12-29', '2026-12-31'),          // 목록 범위 밖(오늘 + 7일 뒤) — 예약표 칸엔 있음
    w('Q0001203', 'main', '1203', '2026-12-21', '2026-12-22'),                   // 목록은 연박 합쳐 3박 — 예약표 칸은 1박(WINGS와 같음)
    w('Q0001206', 'annex', '1206', '2026-12-22', '2026-12-24'),                  // 목록 줄 없음(메모 빈 칸) — 예약표 칸엔 있음
    w('Q0000999', 'main', '999', '2026-12-22', '2026-12-23')];                   // 예약표 칸에도 없음 = 진짜 누락
  const L = [g('main-1203', '2026-12-21', '2026-12-24', '1203')];
  const off = D.compare(W, L, {}), on = D.compare(W, L, { sheet: SB, sheetFrom: '2026-12-01', sheetTo: '2026-12-31' });
  rec('4c-2 정산 연동 자료 없이: 거짓 경고 3건 + 진짜 1건 = 4건(지금 화면)', off.probs.length === 4, off.probs.map(p => p.room + ':' + p.lines.map(l => l.f || l.s).join('/')).join(' | '));
  rec('4c-3 정산 연동 자료로: 진짜 누락(999호) 1건만 남음 · 거른 수 3', on.probs.length === 1 && on.probs[0].room === '999호' && on.nQuiet === 3 && on.sheetUsed, on.probs.map(p => p.room).join(',') + ' · 거름 ' + on.nQuiet);
  const real = D.compare([w('Q0001203', 'main', '1203', '2026-12-21', '2026-12-23')], L, { sheet: SB, sheetFrom: '2026-12-01', sheetTo: '2026-12-31' });
  rec('4c-4 예약표 칸 날짜가 WINGS와 다르면(예약표 1박 ↔ WINGS 2박) 그대로 경고', real.probs.length === 1 && real.probs[0].kind === 1, JSON.stringify(real.probs.map(p => p.lines)));
}

// 4) 상태: 노쇼 · 사라짐은 서로 같은 쪽(묵지 않음), 플랫폼은 아는 채널끼리만
{
  const W = [w('Z0000001', 'main', '501', '2026-12-01', '2026-12-02', 'No Show'), w('Z0000002', 'main', '502', '2026-12-01', '2026-12-02', 'RS', '(서초) 부킹닷컴'),
    w('Z0000003', 'main', '503', '2026-12-01', '2026-12-02', 'RS', '모르는거래처')];
  const L = [g('main-501', '2026-12-01', '2026-12-02', '0001', 'gone'), g('main-502', '2026-12-01', '2026-12-02', '0002', 'future', '아고다'), g('main-503', '2026-12-01', '2026-12-02', '0003', 'future', '아고다')];
  const r = D.compare(W, L, {});
  rec('4-1 노쇼 ↔ 사라짐 = 불일치 아님', !r.probs.some(p => p.room === '501호'), r.probs.map(p => p.room).join(','));
  rec('4-2 플랫폼: 부킹 ↔ 아고다 = 불일치, 모르는 거래처는 비교 안 함', r.probs.length === 1 && r.probs[0].room === '502호' && r.probs[0].kind === 4, r.probs.map(p => p.room + ':' + D.kindName(p.kind)).join(','));
}
// 5) 날짜 바뀜(뒤 4자리 + ±7일) · 동 모르는 id
{
  const W = [w('Q0004321', 'main', '601', '2026-12-03', '2026-12-05')];
  const L = [g('main-601', '2026-12-04', '2026-12-06', '4321')];
  const r = D.compare(W, L, {});
  rec('5-1 입실일 다름(하루) = 날짜 · 박수 1줄(입실일)', r.probs.length === 1 && r.probs[0].kind === 1 && r.probs[0].lines[0].f === '입실일', JSON.stringify(r.probs[0] && r.probs[0].lines));
  const r2 = D.compare([w('Q1', 'main', '601', '2026-12-03', '2026-12-05')], [g('b1-601', '2026-12-03', '2026-12-05', '')], {});
  rec('5-2 동 id를 모르면 호수 · 입실일로 맞춤', r2.probs.length === 0, String(r2.probs.length));
  const r3 = D.compare([w('Q0004321', 'main', '601', '2026-12-03', '2026-12-05')], [g('main-601', '2026-12-20', '2026-12-22', '4321')], {});
  rec('5-3 뒤 4자리가 같아도 7일 넘게 떨어지면 다른 예약(WINGS 줄 = 누락, 범위 밖 목록 줄은 알리지 않음)', r3.probs.length === 1 && r3.probs[0].kind === 0 && r3.nPairs === 0, r3.probs.map(p => p.lines[0].s).join(','));
}
// 6) 나눠 부르기(62일) · 개인정보: 결과 줄(펼치기 전)에 이름 · 전체 예약번호 없음
{
  const c = D.chunks('2026-12-01', '2026-12-31');
  rec('6-1 한 달 = 1번(앞뒤 7일 포함)', c.length === 1 && c[0][0] === '2026-11-24' && c[0][1] === '2027-01-07', JSON.stringify(c));
  const c2 = D.chunks('2026-10-01', '2027-01-31');
  rec('6-2 넉 달 = 62일씩 나눔(서버 한도) · 빈틈 없음', c2.length === 3 && c2.every(x => (Date.parse(x[1]) - Date.parse(x[0])) / 864e5 <= 62) && c2.every((x, i) => i === 0 || x[0] > c2[i - 1][1]) && c2[c2.length - 1][1] === '2027-02-07', JSON.stringify(c2));
  const W = [w('SECRET99991234', 'main', '518', '2026-12-20', '2026-12-21')];
  const r = D.compare(W, [g('main-518', '2026-12-20', '2026-12-23', '1234', 'future', '아고다', { name: 'SecretName', resKey: 'SECRET99991234' })], { full: true });
  const txt = JSON.stringify(r.probs.map(p => ({ room: p.room, ci: p.ci, last4: p.last4, lines: p.lines, fix: p.fix, id: p.id })));
  rec('6-3 결과 줄 · id에 이름 · 전체 예약번호 없음(뒤 4자리만)', !/SecretName|WSECRET|SECRET9999/.test(txt) && /1234/.test(txt), txt.slice(0, 160));
}
const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
