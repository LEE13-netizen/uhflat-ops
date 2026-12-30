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
// 7) 2026-12-22(대표 "208호가 0329 인데 예약번호가 8913" · "302호도 8926이 시트안에 들어가있지도 않은데"): 비교 번호 = 윙스 「OTA번호」, 윙스 자체 번호 아님
{
  const ow = (resNo, ota, room, ci, co) => Object.assign(w(resNo, 'main', room, ci, co), { ota });
  // 7-1 방을 옮긴(룸체인지) 예약: 윙스 자체 번호(…8913)로는 못 맞추고 OTA번호(…0329)로 맞춤 → 호수 다름 한 줄
  const W1 = [ow('WS0008913', '1500000329', '208', '2026-12-22', '2026-12-24')];
  const L1 = [g('main-210', '2026-12-22', '2026-12-24', '0329', 'future', '아고다', { resKey: '1500000329' })];
  const r1 = D.compare(W1, L1, { full: true });
  rec('7-1 OTA번호로 짝(룸체인지) — 누락 2줄이 아니라 호수 1줄 · 화면 번호 = OTA번호 · 예약표 번호', r1.probs.length === 1 && r1.probs[0].kind === 2 && r1.probs[0].wNo === '1500000329' && r1.probs[0].lNo === '1500000329' && r1.stat.ota === 1,
    JSON.stringify(r1.probs.map(p => [p.room, D.kindName(p.kind), p.wNo, p.lNo])) + ' ' + JSON.stringify(r1.stat));
  // 7-2 OTA번호 없으면(옛 동작) 같은 경우가 누락 두 줄 — 고치기 전 거짓 경고의 꼴
  const r2 = D.compare([w('WS0008913', 'main', '208', '2026-12-22', '2026-12-24')], L1, { full: true });
  rec('7-2 (비교) OTA번호가 없으면 윙스 자체 번호라 못 맞춤 = 누락 2줄', r2.probs.length === 2 && r2.probs.every(p => p.kind === 0), r2.probs.map(p => p.lines[0].s).join(','));
  // 7-3 같은 방 · 입실일은 번호가 달라도 맞고(방 · 입실일만으로 셈), 끝자리 표시는 OTA
  const r3 = D.compare([ow('WS0008926', '9988770001', '302', '2026-12-22', '2026-12-23')], [g('main-302', '2026-12-22', '2026-12-24', '0001', 'future', '아고다')], {});
  rec('7-3 같은 방 · 입실일 = OTA번호 같으면 OTA 근거, 끝자리 = OTA번호 끝(…0001), 예약표 쪽은 끝 4자리(상세 등급 아님)', r3.stat.ota === 1 && r3.probs.length === 1 && r3.probs[0].last4 === '0001' && r3.probs[0].lNo === '…0001' && r3.probs[0].wNo === '9988770001',
    JSON.stringify(r3.probs.map(p => [p.last4, p.wNo, p.lNo, p.lines.map(x => x.f)])));
  // 7-4 접미번호 "-1" · 앞 글자 붙은 OTA번호 → 열쇠
  const k1 = D.otaKeys('1234567890-1'), k2 = D.otaKeys('AGODA-1234567890');
  rec('7-4 OTA 접미번호 · 앞 글자는 떼고 맞춤(옛 야간 검수와 같은 규칙)', k1[0] === '1234567890' && k2.includes('1234567890') && D.resKeysOf({ ota: '', resNo: 'W-01' })[0] === 'W01', JSON.stringify([k1, k2]));
  // 7-5 윙스 파일에서 OTA번호 칸 읽기(가짜 파일)
  let XLSX = null; for (const c of [process.env.XLSX_PATH, path.join(process.cwd(), 'node_modules', 'xlsx'), 'xlsx']) { if (XLSX || !c) continue; try { XLSX = require(c); } catch (e) {} }
  if (XLSX) {
    const mk = head => { const ws = XLSX.utils.aoa_to_sheet([['전체 고객 목록'], [], head, ['RS', 'WS0008913', '208', '1500000329-1'], ['RS', 'WS0008914', '209', '']]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'a'); return wb; };
    const rows = [{ resNo: 'WS0008913' }, { resNo: 'WS0008914' }], a = D.addOta(rows, mk(['상태', '예약번호', '객실번호', 'OTA번호']), XLSX);
    const rows2 = [{ resNo: 'WS0008913' }], b = D.addOta(rows2, mk(['Status', 'Rsvn No', 'Room No', 'OTA No']), XLSX), c = D.addOta([{ resNo: 'X' }], mk(['상태', '예약번호', '객실번호', '메모']), XLSX);
    rec('7-5 윙스 파일 「OTA번호」 · 「OTA No」 칸 읽기 · 빈 칸 = 없음 · 칸이 없으면 has=false', a.has && a.n === 1 && rows[0].ota === '1500000329-1' && rows[1].ota === '' && b.has && rows2[0].ota === '1500000329-1' && !c.has, JSON.stringify([a, b, c]));
    // 7-6 숫자 칸의 긴 OTA번호(12 · 13 · 16자리) — 글자 그대로("1.23457E+11" 아님). 칸 서식 General = 엑셀이 지수로 보이는 꼴
    const ws6 = XLSX.utils.aoa_to_sheet([['상태', '예약번호', '객실번호', 'OTA번호'], ['RS', 'WS1', '208', 123456789012], ['RS', 'WS2', '209', 7123456789012], ['RS', 'WS3', '210', 1234567890123456]]);
    for (const c of ['D2', 'D3', 'D4']) { ws6[c].z = 'General'; delete ws6[c].w; }
    const wb6 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb6, ws6, 'a');
    const wb6r = XLSX.read(XLSX.write(wb6, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' });
    const r6 = [{ resNo: 'WS1' }, { resNo: 'WS2' }, { resNo: 'WS3' }]; D.addOta(r6, wb6r, XLSX);
    rec('7-6 숫자 칸 긴 OTA번호 = 글자 그대로(지수 꼴 아님)', r6[0].ota === '123456789012' && r6[1].ota === '7123456789012' && r6[2].ota === '1234567890123456' && !r6.some(w => /E\+/i.test(w.ota)), JSON.stringify(r6.map(w => w.ota)));
    const wsx = wb6r.Sheets[wb6r.SheetNames[0]], shown = XLSX.utils.sheet_to_json(wsx, { header: 1, raw: false })[1][3];
    rec('7-6b (고치기 전 꼴 확인) raw:false로 읽으면 지수 꼴', /E\+/i.test(String(shown)), String(shown));
  } else rec('7-5 xlsx가 없어 시험하지 못함', false, 'XLSX 모듈 없음');
}
// 9) 2026-12-22 이중점검 #9 · #10 · #11 — 번호를 보지 않고 넘기던 3가지(가짜 자료)
{
  const wo = (ota, dong, room, ci, co) => Object.assign(w('WS' + room, dong, room, ci, co), { ota });   // 윙스 OTA번호 있는 줄
  // #9 같은 방 · 입실일, 번호 다름(OTA 있음) → 「예약번호」 줄
  const r9 = D.compare([wo('1500002222', 'main', '807', '2026-12-22', '2026-12-23')], [g('main-807', '2026-12-22', '2026-12-23', '9999')], {});
  const p9 = r9.probs[0] || {};
  rec('9-1 #9 같은 방 · 입실일인데 예약번호 끝 9999 ↔ OTA 2222 → 「예약번호」 줄 1건', r9.probs.length === 1 && p9.kind === 5 && D.kindName(5) === '예약번호' && p9.lines.some(l => l.f === '예약번호' && /9999/.test(l.s) && /2222/.test(l.w)), JSON.stringify(p9.lines || []));
  const r9s = D.compare([wo('1500009999', 'main', '807', '2026-12-22', '2026-12-23')], [g('main-807', '2026-12-22', '2026-12-23', '9999')], {});
  rec('9-2 번호가 같으면 지금처럼 문제 0 · OTA 근거 1', !r9s.probs.length && r9s.stat.ota === 1, JSON.stringify(r9s.stat));
  const r9w = D.compare([w('WS0002222', 'main', '807', '2026-12-22', '2026-12-23')], [g('main-807', '2026-12-22', '2026-12-23', '9999')], {});
  rec('9-3 윙스 OTA번호 없는 줄(윙스 자체 번호만)은 「예약번호」 줄 안 생김(거짓 경고 막음)', !r9w.probs.length && r9w.stat.room === 1, JSON.stringify(r9w.probs.map(p => p.lines)));
  const r9t = D.compare([wo('1500002222', 'main', '807', '2026-12-22', '2026-12-23')], [g('main-807', '2026-12-22', '2026-12-23', '9999', 'future', '아고다', { resKey: 'AG12349999' })], { short: true });
  rec('9-4 「오늘 입실」(short) = 양쪽 끝 4자리만', r9t.probs[0] && r9t.probs[0].lines.every(l => !/AG1234|150000/.test(l.s + l.w)), JSON.stringify(r9t.probs[0] && r9t.probs[0].lines));
  // #10 긴 연박 줄 안의 다른 번호 윙스 예약 → 덮음 아님, 「같은 방 겹침」
  const L10 = [g('main-808', '2026-12-01', '2026-12-31', '9999')];
  const r10 = D.compare([wo('1500002222', 'main', '808', '2026-12-10', '2026-12-12')], L10, {});
  const p10 = r10.probs.find(p => p.lines.some(l => l.f === '같은 방 겹침'));
  rec('10-1 #10 목록 808 12/1~31(…9999) 안 윙스 808 12/10~12(…2222) → 덮음 0 · 「같은 방 겹침」 1', r10.nCovered === 0 && !!p10 && p10.kind === 5 && /12\/1~12\/31/.test(p10.lines[0].s) && /12\/10~12\/12/.test(p10.lines[0].w), JSON.stringify(r10.probs.map(p => [p.room, p.lines])));
  rec('10-2 겹침 줄은 「손님 목록에 없음」으로 또 나오지 않음', !r10.probs.some(p => p.lines.some(l => /손님 목록에 없음/.test(l.s))), String(r10.probs.length));
  const r10s = D.compare([wo('1500009999', 'main', '808', '2026-12-10', '2026-12-12')], L10, {});
  const r10w = D.compare([w('WS0002222', 'main', '808', '2026-12-10', '2026-12-12')], L10, {});
  rec('10-3 번호가 같거나(OTA) 윙스 번호가 없으면 지금처럼 덮음(문제 0)', !r10s.probs.length && r10s.nCovered === 1 && !r10w.probs.length && r10w.nCovered === 1, [r10s.nCovered, r10w.nCovered].join('/'));
  // #10 예외(Ops 11기): 연장을 새 번호로 받은 손님 — 예약표는 한 줄(메모에 두 번호), 윙스는 두 예약 → 메모에 윙스 번호가 있으면 덮음(경고 없음)
  require(path.join(ROOT, 'settle', 'sheet-sync.js')); const SS = globalThis.SettleSync, SALT = 'test-salt-not-real';
  const mac = SS.hmacFn(SALT), K = v => SS.tk(mac, 'K', v);
  const memoParts = toksOf => [{ ym: '2026-12', bld: 'main', payload: { memo: { g1: { t: toksOf.map(K).join('') } }, cells: [['2026-12-01', 808, 100, '아고다', '', 0, 0, 'g1'], ['2026-12-10', 808, 100, '아고다', '', 0, 0, '']] } }];
  const mhExt = D.memoIndex(memoParts(['AG00009999', '1500002222']), SALT, SS), mhNo = D.memoIndex(memoParts(['AG00009999', '1500003333']), SALT, SS);
  const r10e = D.compare([wo('1500002222', 'main', '808', '2026-12-10', '2026-12-12')], L10, { memoHas: mhExt });
  const r10n = D.compare([wo('1500002222', 'main', '808', '2026-12-10', '2026-12-12')], L10, { memoHas: mhNo });
  rec('10-4 연장 손님(예약표 메모에 두 번호, 윙스 번호 포함) → 덮음 · 경고 0 / 메모에 없으면 「같은 방 겹침」 그대로', !r10e.probs.length && r10e.nCovered === 1 && r10n.probs.length === 1 && r10n.probs[0].kind === 5 && /메모에 윙스 번호/.test(r10n.probs[0].fix),
    [r10e.probs.length, r10e.nCovered, r10n.probs.length, r10n.probs[0] && r10n.probs[0].fix].join(' / '));
  rec('10-5 다른 방 · 기간 밖 칸의 메모는 보지 않음', !mhExt('main-809', '2026-12-01', '2026-12-31', ['1500002222']) && !mhExt('main-808', '2026-12-02', '2026-12-09', ['1500002222']) && mhExt('main-808', '2026-12-01', '2026-12-31', ['1500002222']), 'ok');
  // 2026-12-22 「오늘 입실」(short) wNo도 끝 4자리만 — 겹침 줄 · 짝 줄 · 윙스만 줄
  const r10t = D.compare([wo('1500002222', 'main', '808', '2026-12-10', '2026-12-12'), wo('1500007777', 'main', '901', '2026-12-22', '2026-12-23')], L10, { short: true });
  rec('10-6 「오늘 입실」(short) 모든 문제 줄 wNo = 끝 4자리만(전체 OTA번호 없음)', r10t.probs.length >= 2 && r10t.probs.every(p => !/150000/.test(p.wNo) && (!p.wNo || /^…\d{4}$/.test(p.wNo))), JSON.stringify(r10t.probs.map(p => p.wNo)));
  const r10f = D.compare([wo('1500002222', 'main', '808', '2026-12-10', '2026-12-12')], L10, {});
  rec('10-7 DB 명단(short 아님) 겹침 줄 wNo = 전체 OTA번호(결정 453 그대로)', r10f.probs.some(p => p.wNo === '1500002222'), JSON.stringify(r10f.probs.map(p => p.wNo)));
  // #11 예약표 칸이 객실보수(ooo) · 하드블럭(hb)이면 예약으로 세지 않음
  const P11 = [{ ym: '2026-12', bld: 'main', payload: { nights: [['2026-12-15', 809, 'ooo', 0, '', 0, '2026-12-15', 1, ''], ['2026-12-16', 810, 'hb', 0, '', 0, '2026-12-16', 1, ''],
    ['2026-12-17', 811, 'comp', 0, '아고다', 0, '2026-12-17', 1, 't'], ['2026-12-18', 812, 'sold', 1, '아고다', 0, '2026-12-18', 1, 't']] } }];
  const SB11 = D.sheetBookings(P11);
  rec('11-1 #11 예약 칸 = 유상 · 무상만(보수 809 · 하드블럭 810 빠짐)', SB11.length === 2 && SB11.every(b => b.room === 'main-811' || b.room === 'main-812'), SB11.map(b => b.room).join(','));
  const r11 = D.compare([w('WS809', 'main', '809', '2026-12-15', '2026-12-16'), w('WS812', 'main', '812', '2026-12-18', '2026-12-19')], [], { sheet: SB11, sheetFrom: '2026-12-01', sheetTo: '2026-12-31' });
  rec('11-2 예약표 809 보수 칸 + 윙스 809 예약 → 「손님 목록에 없음」 경고 남음(거름 0), 812(유상 칸)는 거름', r11.probs.length === 1 && r11.probs[0].room === '809호' && r11.nQuiet === 1, r11.probs.map(p => p.room).join(',') + ' · 거름 ' + r11.nQuiet);
}

// 12) 2026-12-25 달을 걸친 예약 — 예약표는 달이 바뀌면 한 예약을 두 칸으로 나눠 적는다. 같은 방 · 말일에 끝 → 1일에 시작 · 같은 예약번호(뒤섞은 값)면 한 예약
{
  const cell = (bld, no, ci, n, tok) => Array.from({ length: n }, (_, i) => [new Date(Date.parse(ci + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), bld === 'annex' ? 30000 + no : no, 'sold', 1, '아고다', 0, ci, n, tok]);
  const part = (ym, bld, ...cells) => ({ ym, bld, payload: { nights: [].concat(...cells) } });
  const keep = (ym, bld) => part(ym, bld, cell(bld, 199, ym + '-10', 1, 'zz'));   // 그 달 자료를 읽었다는 뜻의 다른 방 한 칸
  const run = (W, L, parts) => D.compare(W, L, { full: true, sheet: D.sheetBookings(parts), sheetFrom: '2026-11-01', sheetTo: '2027-03-31' });
  const see = r => JSON.stringify({ p: r.probs.map(p => p.lines.map(l => l.f + ' ' + l.s + '←' + l.w).join('/')), unk: (r.unk || []).map(u => u.why) });
  const none = r => !r.probs.length && Array.isArray(r.unk) && !r.unk.length;
  const w8 = w('AA0001', 'annex', '101', '2026-12-26', '2027-01-03'), L8 = [g('annex-101', '2026-12-26', '2027-01-03', '0001')];
  const dec = part('2026-12', 'annex', cell('annex', 101, '2026-12-26', 6, 'n1'));
  let r = run([w8], L8, [dec, part('2027-01', 'annex', cell('annex', 101, '2027-01-01', 2, 'n1'))]);
  rec('12-1 달 걸침(6박 + 2박) · 같은 번호 = 8박 → 이상 없음(해 넘김)', none(r), see(r));
  r = run([w('AA0001', 'main', '101', '2026-11-28', '2026-12-04')], [g('main-101', '2026-11-28', '2026-12-04', '0001')], [part('2026-11', 'main', cell('main', 101, '2026-11-28', 3, 'n1')), part('2026-12', 'main', cell('main', 101, '2026-12-01', 3, 'n1'))]);
  rec('12-2 해를 넘지 않는 달 끝(11→12월)도 같음', none(r), see(r));
  r = run([w8], [g('annex-101', '2026-12-26', '2027-01-02', '0001')], [dec, part('2027-01', 'annex', cell('annex', 101, '2027-01-01', 1, 'n1'))]);
  rec('12-3 달을 걸쳤는데 정말 1박 다름 → 박수 7박 ← 8박', r.probs.length === 1 && r.probs[0].lines[0].s === '7박' && r.probs[0].lines[0].w === '8박', see(r));
  const next = part('2027-01', 'annex', cell('annex', 101, '2027-01-01', 2, 'n2'));
  r = run([w('AA0001', 'annex', '101', '2026-12-26', '2027-01-01')], [g('annex-101', '2026-12-26', '2027-01-01', '0001')], [dec, next]);
  rec('12-4 1일에 다른 손님이 이어 들어옴 = 잇지 않음 → 윙스 6박과 맞음', none(r), see(r));
  r = run([w8], L8, [dec, next]);
  rec('12-5 1일 칸 번호만 다름(취소 뒤 다시 예약 — 옛 번호) · 윙스 = 목록 = 뒤 칸 끝 → 박수 틀림이 아니라 「1일 칸 번호 확인」 줄', !r.probs.length && r.unk.length === 1 && r.unk[0].why === 'numck' && /1\/1 칸 메모의 예약번호가 윙스와 다름/.test(r.unk[0].text), see(r));
  r = run([w8], [g('annex-101', '2026-12-26', '2027-01-01', '0001')], [dec, next]);
  rec('12-5b 1일 칸 번호가 다르고 목록 퇴실도 윙스와 다름 → 6박 ← 8박 뜸', r.probs.length === 1 && r.probs[0].lines[0].s === '6박' && !r.unk.length, see(r));
  r = run([w8, w('AA0009', 'annex', '101', '2027-01-01', '2027-01-03')], L8, [dec, next]);
  rec('12-5c 1일에 윙스 예약이 따로 있으면(두 예약 겹침) 번호 확인으로 넘기지 않음', r.probs.some(p => p.lines.some(l => l.s === '6박')) && !r.unk.length, see(r));
  r = run([w('AA0001', 'annex', '101', '2026-12-26', '2027-01-02')], L8, [dec, next]);
  rec('12-5d 뒤 칸 끝과도 다르면 뜸(6박 ← 7박)', r.probs.length === 1 && !r.unk.length, see(r));
  const L3 = [g('main-101', '2026-11-20', '2027-02-05', '0001')], W3 = w('AA0001', 'main', '101', '2026-11-20', '2027-02-05');
  const P3 = [part('2026-11', 'main', cell('main', 101, '2026-11-20', 11, 'n1')), part('2026-12', 'main', cell('main', 101, '2026-12-01', 31, 'n1')), part('2027-01', 'main', cell('main', 101, '2027-01-01', 31, 'n1')), part('2027-02', 'main', cell('main', 101, '2027-02-01', 4, 'n1'))];
  r = run([W3], L3, P3); rec('12-6 두 달 넘는 연박(네 칸)도 끝까지 이음', none(r), see(r));
  r = run([W3], L3, P3.slice(0, 3)); rec('12-7 이어지는 달을 아직 못 읽음 → 틀린 줄 아님 · 맞음도 아님 = 「확인 못 함」', !r.probs.length && (r.unk || []).length === 1 && r.unk[0].why === 'unread', see(r));
  r = run([w8], L8, [dec, keep('2027-01', 'main')]); rec('12-8 다음 달을 다른 동만 읽었으면 이 동은 「확인 못 함」', !r.probs.length && (r.unk || []).length === 1 && r.unk[0].why === 'unread', see(r));
  r = run([w8], L8, [dec, { ym: '2027-01', bld: 'annex', payload: { nights: [] } }]); rec('12-9 다음 달 자료가 빈 묶음이면 읽은 것으로 보지 않음', !r.probs.length && (r.unk || []).length === 1, see(r));
  r = run([w8], L8, [dec, keep('2027-01', 'annex')]); rec('12-10 다음 달을 읽었는데 그 방 칸이 없음 → 6박 ← 8박 뜸', r.probs.length === 1 && r.probs[0].lines[0].s === '6박', see(r));
  const no = part('2027-01', 'annex', cell('annex', 101, '2027-01-01', 2, ''));
  r = run([w8], L8, [dec, no]); rec('12-11 다음 달 칸에 번호가 없음 · 목록 퇴실 = 윙스 → 「확인 못 함」(맞음으로 넘기지 않음)', !r.probs.length && (r.unk || []).length === 1 && r.unk[0].why === 'nono', see(r));
  r = run([w8], [g('annex-101', '2026-12-26', '2027-01-01', '0001')], [dec, no]); rec('12-12 번호가 없고 목록 퇴실도 윙스와 다름 → 뜸', r.probs.length === 1 && r.probs[0].kind === 1, see(r));
  r = run([w('AA0001', 'annex', '101', '2026-12-26', '2026-12-30')], [g('annex-101', '2026-12-26', '2027-01-01', '0001')], [dec]); rec('12-13 다음 달을 못 읽어도 윙스가 이미 더 짧으면 뜸(6박 ← 4박)', r.probs.length === 1 && r.probs[0].lines[0].w === '4박' && !r.unk.length, see(r));
  const jan = part('2027-01', 'annex', cell('annex', 101, '2027-01-01', 2, 'n1'));
  r = run([w('AA0001', 'annex', '101', '2026-12-26', '2027-01-01')], L8, [dec, jan]); rec('12-14 예약표 8박인데 윙스는 6박만 → 8박 ← 6박 뜸(첫 칸과 우연히 같아도 숨기지 않음)', r.probs.length === 1 && r.probs[0].lines[0].s === '8박', see(r));
  r = run([w('AA0001', 'annex', '101', '2026-12-26', '2027-01-01'), w('AA0001', 'annex', '101', '2027-01-01', '2027-01-03')], L8, [dec, jan]); rec('12-15 윙스도 두 줄로 나눠 적은 같은 번호 → 이상 없음', none(r), see(r));
  r = run([w8, w('BB0002', 'main', '555', '2027-01-05', '2027-01-06')], [g('annex-101', '2026-12-26', '2027-01-01', '0001'), g('annex-101', '2027-01-01', '2027-01-03', '0001'), g('main-555', '2027-01-05', '2027-01-06', '0002')], [dec, jan]);
  rec('12-16 목록이 두 줄로 나뉘어 있어도 뒤쪽 줄을 「WINGS 없음」으로 알리지 않음', none(r), see(r));
  // 같은 달 안에서 금액 없이 하루씩 적은 칸(번호 없음) · 같은 번호로 나눠 적은 칸
  const free = (no, ci, tok) => [ci, no, 'comp', 0, '', 0, ci, 1, tok || ''];
  const W2 = w('AA0001', 'main', '101', '2026-12-10', '2026-12-12'), L2 = [g('main-101', '2026-12-10', '2026-12-12', '0001')];
  r = run([W2], L2, [part('2026-12', 'main', [free(101, '2026-12-10'), free(101, '2026-12-11')])]);
  rec('12-18 금액 · 번호 없이 하루씩 적은 칸 = 짐작으로 잇지 않고 「확인 못 함」', !r.probs.length && r.unk.length === 1 && r.unk[0].why === 'nono', see(r));
  r = run([W2], [g('main-101', '2026-12-10', '2026-12-11', '0001')], [part('2026-12', 'main', [free(101, '2026-12-10'), free(101, '2026-12-11')])]);
  rec('12-19 그런 칸인데 목록 퇴실도 윙스와 다름 → 뜸', r.probs.length === 1 && !r.unk.length, see(r));
  r = run([W2], L2, [part('2026-12', 'main', [free(101, '2026-12-10', 'n1'), free(101, '2026-12-11', 'n1')])]);
  rec('12-20 같은 달 안에서 나눠 적었어도 같은 번호면 이음', none(r), see(r));
  r = run([W2], L2, [part('2026-12', 'main', cell('main', 101, '2026-12-10', 1, 'n1'), cell('main', 101, '2026-12-11', 1, ''))]);
  rec('12-21 같은 달 안 금액 있는 칸 뒤에 번호 없는 칸 → 틀린 줄 그대로', r.probs.length === 1 && !r.unk.length, see(r));
  // 1/1에서 윙스 · 예약표 모두 번호가 다른 두 예약(목록은 한 줄로 합침)
  const ow = (no, room, ci, co) => Object.assign(w('WS' + room + ci, 'main', room, ci, co), { ota: no });
  const P2 = [part('2026-12', 'main', cell('main', 101, '2026-12-26', 6, 'n1')), part('2027-01', 'main', cell('main', 101, '2027-01-01', 2, 'n2'))];
  r = D.compare([ow('77770001', '101', '2026-12-26', '2027-01-01'), ow('77770002', '101', '2027-01-01', '2027-01-03')], [g('main-101', '2026-12-26', '2027-01-03', '0001')],
    { full: true, sheet: D.sheetBookings(P2), sheetFrom: '2026-12-01', sheetTo: '2027-01-31', memoHas: (room, a, b, ks) => ks.includes('77770002') });
  rec('12-22 1/1에서 번호가 다른 두 예약(윙스 두 줄 · 예약표 두 칸) → 잇지 않고 둘 다 맞음', none(r) && r.nCovered === 1, see(r));
  // 정말 다른 네 꼴은 계속 떠야 함
  const PD = part('2026-12', 'main', cell('main', 101, '2026-12-05', 3, 'a'), cell('main', 103, '2026-12-08', 1, 'c'), cell('main', 104, '2026-12-09', 2, 'd'), cell('main', 105, '2026-12-09', 2, 'e'));
  r = run([ow('88880001', '101', '2026-12-05', '2026-12-07'), ow('88880002', '102', '2026-12-06', '2026-12-07'), ow('88880005', '104', '2026-12-09', '2026-12-11'), ow('88880004', '105', '2026-12-09', '2026-12-11')],
    [g('main-101', '2026-12-05', '2026-12-08', '0001'), g('main-103', '2026-12-08', '2026-12-09', '0003'), g('main-104', '2026-12-09', '2026-12-11', '0004'), g('main-105', '2026-12-09', '2026-12-11', '0005')], [PD]);
  const at = (n, re) => r.probs.some(p => p.room === n + '호' && p.lines.some(l => re.test(l.f + ' ' + l.s + '←' + l.w)));
  rec('12-23 정말 다른 네 꼴 그대로 뜸: 예약표 하루 많음 · 윙스에만 · 예약표에만 · 두 방 번호 서로 바뀜', r.probs.length === 5 && !r.unk.length && at(101, /박수 3박←2박/) && at(102, /WINGS 있음/) && at(103, /WINGS 없음/) && at(104, /예약번호/) && at(105, /예약번호/), see(r));
  // 예약표 메모에 윙스 자체 번호를 적은 예약 · 웹베즈(번호-번호-호텔코드)
  const own = Object.assign(ow('55550001', '101', '2026-12-10', '2026-12-12'), { resNo: '70001234' });
  const o1 = D.compare([own], [g('main-101', '2026-12-10', '2026-12-12', '1234', 'future', '아고다', { resKey: '70001234' })], {}), o2 = D.compare([own], [g('main-101', '2026-12-10', '2026-12-12', '1234')], {}), o3 = D.compare([own], [g('main-101', '2026-12-10', '2026-12-12', '9999', 'future', '아고다', { resKey: '70009999' })], {});
  rec('13-1 예약표 번호 = 그 윙스 줄의 자체 번호 → 같은 예약(전체 · 끝 4자리 모두) · 둘 다 아니면 「예약번호」 뜸', none(o1) && none(o2) && o3.probs.length === 1 && o3.probs[0].kind === 5, [see(o1), see(o2), see(o3)].join(' '));
  const wb = (a, b, room, d) => ow(a + '-' + b + '-HTL999888', room, '2026-12-' + d, '2026-12-' + (d + 1)), WB = [wb('61110001', '62220001', '101', 10), wb('61110002', '62220002', '102', 11)];
  const LB = [g('main-101', '2026-12-10', '2026-12-11', '4001'), g('main-102', '2026-12-11', '2026-12-12', '4002')];
  const memo = (ok) => (room, a, b, ks) => ok.some(([rm, k]) => rm === room && ks.includes(k));
  let q = D.compare(WB, LB, { memoHas: memo([['main-101', '61110001'], ['main-102', '62220002']]) });
  rec('13-2 짝 맞은 줄: 그 방 · 그 기간 칸 메모에 윙스 번호가 있으면 「예약번호 다름」 아님', none(q), see(q));
  q = D.compare(WB, LB, { memoHas: memo([['main-101', 'HTL999888'], ['main-102', '6111000262220002HTL999888']]) });
  rec('13-3 메모에 호텔코드만 같으면(101) 뜸 — 모두가 가진 마지막 조각은 열쇠가 아님', q.probs.some(p => p.room === '101호' && p.kind === 5), see(q));
  q = D.compare([wb('61110001', '62220001', '101', 10)], [g('main-105', '2026-12-10', '2026-12-11', '9888')], {});
  rec('13-4 끝 4자리가 호텔코드와 같은 다른 손님과 짝이 되지 않음(한 줄뿐인 파일도)', q.nPairs === 0, see(q));
  const two = [ow('71110001-HTL999888', '101', '2026-12-10', '2026-12-11'), ow('71110002-HTL999888', '102', '2026-12-10', '2026-12-11')]; D.compare(two, [], {});
  const rm2 = [ow('81110001-1', '101', '2026-12-10', '2026-12-11'), ow('81110001-2', '102', '2026-12-10', '2026-12-11')]; D.compare(rm2, [], {});
  rec('13-5 두 조각 꼴도 여러 예약이 같이 가진 조각은 뺌 · 한 예약의 방 번호(-1 · -2)는 앞 번호 그대로', two.every(x => !D.resKeysOf(x).some(k => /HTL999888/.test(k))) && rm2.every(x => D.resKeysOf(x)[0] === '81110001'), JSON.stringify([two, rm2].map(a => a.map(D.resKeysOf))));
  q = D.compare([ow('88880005', '104', '2026-12-09', '2026-12-11'), ow('88880004', '105', '2026-12-09', '2026-12-11'), ow('88880007', '106', '2026-12-09', '2026-12-11'), Object.assign(ow('88880008', '107', '2026-12-09', '2026-12-11'), { partner: '부킹' })],
    [g('main-104', '2026-12-09', '2026-12-11', '0004'), g('main-105', '2026-12-09', '2026-12-11', '0005'), g('main-106', '2026-12-09', '2026-12-11', '0777'), g('main-107', '2026-12-09', '2026-12-11', '0008')], { memoHas: memo([['main-104', '88880004'], ['main-105', '88880005'], ['main-106', '88880777']]) });
  rec('13-6 계속 떠야 함: 두 방 번호 서로 바뀜 · 메모가 다른 예약 것 · 플랫폼 다름', ['104호', '105호', '106호'].every(n => q.probs.some(p => p.room === n && p.kind === 5)) && q.probs.some(p => p.room === '107호' && p.kind === 4), see(q));
  const m = D.monthsFor && D.monthsFor([w8, w('C', 'main', '1', '2026-12-05', '2026-12-06')]);
  rec('12-17 읽을 달 = 윙스 입실 달 + 걸친 달(퇴실 달까지)', m && m.base.join() === '2026-12' && m.more.join() === '2027-01', JSON.stringify(m));
}

const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
