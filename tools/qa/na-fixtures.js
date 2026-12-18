// 나이트 오딧 "관리자에게 보내기" 시험 파일(가짜 자료). 카드·전화·예약번호·이름은 가리기 시험용 가짜 값
// 사용: node na-fixtures.js <출력 폴더>
const fs = require('fs'), path = require('path');
const out = process.argv[2] || '.';
const T = (d, h, m) => Date.UTC(2026, 10, d, h - 9, m || 0);   // 2026-11-d h:m (한국 시간)
const RE = (id, d, type, platform, room, amount, status, extra) => Object.assign({ localId: id, type, date: `2026-11-${String(d).padStart(2, '0')}`, platform, room, content: '', amount, status, remark: '', errorBy: '', createdAt: T(d, 23), createdBy: '야간A', updatedAt: T(d, 23), updatedBy: '' }, extra || {});
const CP = (id, d, type, room, status, extra) => Object.assign({ localId: id, date: `2026-11-${String(d).padStart(2, '0')}`, time: '23:40', room, category: '시설', type, severity: '주의', followUp: '불필요', followUpDone: '', content: '', action: '', handler: '야간A', status, note: '', createdAt: T(d, 23, 40), createdBy: '야간A', updatedAt: T(d, 23, 40), updatedBy: '' }, extra || {});
const file = (name, device, by, at, recs, extra) => { fs.writeFileSync(path.join(out, name), JSON.stringify(Object.assign({ kind: 'uhc-staff-export', v: 1, device, by, exportedAt: at, build: 'test', records: recs }, extra || {}))); return name; };
const re1 = [
  RE('a1', 18, '⑨ 취소건 누락(플랫폼 취소인데 시트에 매출로 남음)', '아고다', '1311', 1120000, '미해결', { content: '플랫폼 취소 확인. 예약 번호 9000000001 투숙객 이름 Zzfake Qqtest 카드 0000-1111-2222-3333 연락처 010-0000-0000' }),
  RE('a2', 22, '① 판매금액↔입금가 혼동', '부킹', '507', 420000, '미해결', { content: '판매금액을 입금가로 오기입', errorBy: '홍길순' }),
  RE('a3', 25, '② 중복 입력(2개 방)', '익스피디아', '1608', 310000, '확인필요'),
  RE('a4', 12, '① 판매금액↔입금가 혼동', '아고다', '824', 260000, '해결'),
  RE('a5', 9, '⑤ 날짜 오입력', '여기어때', '1007', 202000, '보류')
];
const cp1 = [CP('c1', 29, '냉방/난방', '1007', '보고필요', { severity: '긴급', followUp: '필요', content: '위챗2:Zzwechat 객실 온수 미지근' })];
// 파일 1: 11/29 밤(11/30 06:10 보냄)
file('UHC_직원기록_야간A_20261130-0610.json', 'dqa1aaaa', '야간A', T(30, 6, 10), { reservationErrors: re1, nightComplaints: cp1 });
// 파일 2: 같은 기기, 다음 날 — 전체가 다시 들어 있고 a2가 정정됨(해결로, 새 나이트 오딧 칸: 감소 · 정정 전/후 금액)
const re2 = re1.map(r => r.localId === 'a2' ? Object.assign({}, r, { status: '해결', remark: '윙스 시트에서 직접 수정함', impactDir: '감소', amountBefore: 900000, amountAfter: 480000, updatedAt: T(30, 23, 50), updatedBy: '야간A' }) : r);
re2.push(RE('a6', 30, '③ 예약 완전 누락', '트립닷컴', '412', 350000, '확인필요', { impactDir: '증가', amountBefore: 0, amountAfter: 350000 }));
file('UHC_직원기록_야간A_20261201-0612.json', 'dqa1aaaa', '야간A', Date.UTC(2026, 10, 30, 21, 12), { reservationErrors: re2, nightComplaints: cp1 });
// 파일 3: 다른 기기, 0건(이상 없음) — 11/27 밤
file('UHC_직원기록_야간B_20261128-0605.json', 'dqb2bbbb', '야간B', T(28, 6, 5), { reservationErrors: [], nightComplaints: [] }, { noIssue: true, shiftDate: '2026-11-27' });
// 잘못된 파일
fs.writeFileSync(path.join(out, 'not-na.json'), JSON.stringify({ hello: 1 }));
console.log('ok');
