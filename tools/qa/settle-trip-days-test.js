// 트립닷컴 주문 파일 1개에 체크인 날짜가 여러 날(12/12 · 12/13 · 12/14)일 때 OPS 월 정산이 날짜마다 대조하는지 — 가짜 자료만
//   2026-12-15 대표 지적("12/14는 DB가 읽히는데 12/12 · 12/13만 안 읽힘", 옛 야간 검수 일자별 표). 원인은 엔진의 "파일 기간" 판단:
//   파일 기간 시작 = max(가장 이른 체크인, 가장 이른 체크아웃 − 1일). 12/12 · 12/13 예약이 모두 12/15 이후 퇴실이면 기간이 12/14부터로 잡힌다.
//   옛 야간 검수(na/) 일자별 표는 이 기간 밖 날짜를 채널 전체 "파일 없음"으로 그린다. OPS 월 정산은 파일 안 예약을 예약번호로 맞추므로 영향이 없어야 한다.
//   실행: node settle-trip-days-test.js <저장소 경로>  (xlsx 0.18.5가 이 폴더 node_modules에 있어야 함)
const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const X = require('xlsx'); globalThis.XLSX = X;
require(path.join(ROOT, 'js', 'settle', 'recon.js'));
const S = globalThis.OPS.Settle.recon;
let fail = 0; const rec = (id, ok, note) => { if (!ok) fail++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };

const K = d => `2026년 12월 ${d}일`;
// [예약번호, 호수, 체크인 일, 체크아웃 일, 입금가] — 가짜 값
const R = [['1100000001', '301', 12, 16, 1800000], ['1100000002', '302', 12, 15, 1792028],
  ['1100000003', '303', 13, 17, 1900000], ['1100000004', '304', 13, 15, 1816774],
  ['1100000005', '305', 14, 15, 600000], ['1100000006', '306', 14, 16, 651553]];
const aoa = [['예약 번호', '호텔 예약 확정번호', '예약 상태', '객실명', '고객명', '체크인 날짜', '체크아웃 날짜', '객실 입금가']]
  .concat(R.map(([no, , ci, co, amt], i) => [no, 'H' + i, '확정', '디럭스', 'GUEST ' + i, K(ci), K(co), amt]))
  .concat([['1100000007', 'H9', '취소', '디럭스', 'GUEST 9', K(14), K(16), 500000]]);   // 거르는 줄(취소). 취소 줄도 파일 기간 계산에 들어간다
const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Sheet1');
const bytes = new Uint8Array(X.write(wb, { type: 'array', bookType: 'biff8' }));   // 진짜 .xls(BIFF8)
const NAME = 'Trip_Orders_UH_TEST_UH_FLAT_THE_SEOCHO_2026-12-14_02-46-54.xls';

S.clearPlatforms();
const ap = S.addPlatform(bytes, NAME);
rec('.xls 트립닷컴 파일을 읽음(채널 · 줄 수)', ap.entry && ap.entry.channel === '트립닷컴' && ap.entry.rows === 7, JSON.stringify(ap.entry));
const rows = S.state().platformFilesData[0].rows;
const ci = rows.filter(r => !r.cancelled).map(r => r.checkin);
rec('"2026년 12월 12일" 꼴 체크인 · 체크아웃 날짜를 읽음', ci.join(',') === '2026-12-12,2026-12-12,2026-12-13,2026-12-13,2026-12-14,2026-12-14' && rows.every(r => r.checkout), ci.join(','));

// 가짜 예약표 칸: 예약마다 체크인 날짜 칸 하나(연박 병합)
const dates = []; for (let i = 1; i <= 31; i++) dates.push('2026-12-' + String(i).padStart(2, '0'));
const cellOf = ([no, room, d, , amt]) => ({ date: '2026-12-' + d, room, amount: amt, channel: '트립닷컴', reservationNo: no, guestName: '', rawComment: '트립닷컴 ' + no });
const run = extra => {
  S.setInputs({ sheetCells: R.map(cellOf).concat(extra || []), sheetDates: dates, sheetSpans: R.map(([, room, ci, co]) => ({ room, ad: '2026-12-' + ci, n: co - ci })), sheetBook: null });
  return S.runMonth('2026-12', 0);
};
const m = run();
const units = (m.rows || []).filter(r => r.kind === 'unit');
const byDay = {}; units.forEach(u => { (byDay[u.checkin] = byDay[u.checkin] || []).push(u.status); });
const f = (m.files || [])[0] || {};
rec('파일 이름의 날짜(2026-12-14)와 상관없이 엔진의 파일 기간은 체크아웃 기준(12/14 ~ 12/14) — 원인 고정', f.from === '2026-12-14' && f.rawFrom === '2026-12-12', `기간 ${f.from}~${f.to}, 가장 이른 체크인 ${f.rawFrom}`);
for (const d of ['2026-12-12', '2026-12-13', '2026-12-14'])
  rec(`OPS 월 정산: 체크인 ${d} 트립닷컴 예약 2건 모두 대조 OK(날짜별로 들어감)`, (byDay[d] || []).length === 2 && byDay[d].every(s => s === 'OK'), JSON.stringify(byDay[d] || []));
rec('OPS 월 정산: 자료 부족(대조 불가) 0건', !(m.lackGroups || []).length, JSON.stringify(m.lackGroups || []));
// 파일에 없는 예약번호가 시트 12/12에 있으면: 파일 기간 밖이라 "플랫폼 누락"이 아니라 "자료 부족(기간 밖)"으로 둔다(지금 기준 그대로)
const m2 = run([{ date: '2026-12-12', room: '307', amount: 100000, channel: '트립닷컴', reservationNo: '1100000099', rawComment: '트립닷컴 1100000099' }]);
const lk = (m2.lackGroups || [])[0];
rec('파일에 없는 12/12 시트 예약 = 자료 부족(기간 밖), 나머지 6건은 그대로 OK', lk && lk.kind === 'range' && lk.n === 1 && (m2.rows || []).filter(r => r.kind === 'unit' && r.status === 'OK').length === 6, JSON.stringify(lk || null));
console.log(fail ? 'SOME FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
