// 가짜 호텔(모두 지어낸 이름 · 번호). 오늘 = 2026-12-31(목). 객실 상태 모양은 tools/qa/gen-stays.py · seed.py와 같은 규칙.
const cp = require('child_process'), fs = require('fs'), path = require('path');
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const TODAY = '2026-12-31';
const USERS = [
  { key: 'fo', n: 1, name: '김프론', dept: 'FO', role: 'staff', title: '매니저' },
  { key: 'fohead', n: 2, name: '이부장', dept: 'FO', role: 'dept_admin', title: '프론트 부서장' },
  { key: 'folead', n: 3, name: '박책임', dept: 'FO', role: 'staff', lead: true, title: '책임 매니저' },
  { key: 'maid', n: 4, name: '최메이드', dept: 'HK', role: 'staff', title: '룸메이드', b: 'main' },
  { key: 'house', n: 5, name: '정하우스', dept: 'HK', role: 'staff', title: '하우스맨', b: 'main' },
  { key: 'hkhead', n: 6, name: '강키핑', dept: 'HK', role: 'dept_admin', title: '키핑 부서장', b: 'main' },
  { key: 'fm', n: 7, name: '조시설', dept: 'FM', role: 'staff', title: '시설 매니저' },
  { key: 'fmhead', n: 8, name: '윤시설', dept: 'FM', role: 'dept_admin', title: '시설 부서장' },
  { key: 'owner', n: 9, name: '오오너', dept: 'MG', role: 'super_admin', title: 'OWNER' },
  { key: 'shared', n: 10, shared: true, dept: 'FO', email: 'fo@ops.uhflat.local' },
  { key: 'maid2', n: 11, name: '남메이드', dept: 'HK', role: 'staff', title: '룸메이드', b: 'annex' },
  { key: 'hkhead2', n: 12, name: '서키핑', dept: 'HK', role: 'dept_admin', title: '키핑 부서장', b: 'annex' },
  { key: 'fo2', n: 13, name: '한프론', dept: 'FO', role: 'staff', title: '매니저' },
  { key: 'sharedhk', n: 14, shared: true, dept: 'HK', email: 'hk@ops.uhflat.local' }
].map(u => ({ ...u, id: uid(u.n), email: u.email || `u${u.n}@staff.uhc.internal`, app: u.shared ? { dept: u.dept } : {} }));
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const TYPES = { main: ['가 타입 더블 (2인실)', '나 타입 트윈 (2인실)', '다 타입 패밀리 (4인실)'], annex: ['라 타입 스튜디오 (2인실)', '마 타입 스위트 (3인실)'] };
const NAMES = ['김하나', '이두리', '박세나', '최네온', 'Testa Alexandria Longlastname', 'Kim Dora', '山田試', 'Wang Shi', '정다서', '윤여섯'];
const PLAT = ['야놀자', '부킹닷컴', '아고다', '익스피디아', '에어비앤비', '스테이션', '현장결제'];
function docs(tmp) {
  const QA = path.join(__dirname, '../..'); fs.mkdirSync(tmp + '/data', { recursive: true });
  cp.execFileSync('python3', [QA + '/gen-stays.py', tmp + '/data/stayIndex.json']); cp.execFileSync('python3', [QA + '/seed.py', tmp]);
  const s = JSON.parse(fs.readFileSync(tmp + '/data/seed.json', 'utf8').replace(/20\d\d-\d\d-\d\d/g, d => plus(d, 29)));   // 12/2 → 12/31
  const at = Date.parse(TODAY + 'T07:20:00+09:00'), M = s.property.main; let i = 0;
  for (const k in M.rooms) { const r = M.rooms[k], L = TYPES[r.b]; if (!r.type) r.type = L[(+r.no) % L.length]; }
  M.src.reservation.at = at; s.stayIndex.main.at = at;
  const maids = { main: ['최메이드', '가메이드', '나메이드'], annex: ['남메이드', '다메이드'] };
  for (const d in s.roomDays) { const R = s.roomDays[d]; Object.assign(R, { cleanSheet: {}, assign: {}, requests: {}, cleanType: {} }); i = 0;
    for (const k in R.rooms) { const c = R.rooms[k].clean, b = k.split('-')[0]; if (!c) continue; i++; R.cleanSheet[k] = c; R.cleanType[k] = (b === 'main' ? 'A' : 'Studio'); if (i % 9) R.assign[k] = maids[b][i % maids[b].length]; if (/재실/.test(c) && i % 4 === 0) R.requests[k] = { from: ['10:30', '11:00', '13:00', '15:00'][i % 4], to: i % 8 ? '' : '17:00' }; }
    R.src = Object.assign({}, R.src, { reservation: { at }, clean: { at, file: 'gsheet' } }); }
  const out = []; for (const c in s) for (const id in s[c]) out.push([c, id, s[c][id]]);
  const tsets = {}, types = {}; Object.values(TYPES).flat().forEach((t, j) => { tsets[t] = { large: 2, small: 2, mq: 1, tq: j % 2, ms: 0, ts: 0, pc: 2, dc: 1 }; types[t] = 2 + (j % 3); });
  out.push(['linenCfg', 'main', { sets: { 2: { large: 2, small: 2 }, 3: { large: 3, small: 3 }, 4: { large: 4, small: 4 } }, tsets, types }]);
  const Z = ['현관', '욕실', '침실', '부엌', '기타'];
  out.push(['linenCfg', 'insp', { on: true, since: '2026-11-01', days: 7, v: 3, seq: 60, zones: Z.map((name, j) => ({ id: 'z' + (j + 1), name })), items: [...Array(12)].map((_, j) => ({ id: 'i' + (j + 1), z: 'z' + (j % 5 + 1), t: `가짜 항목 ${j + 1} 확인`, sub: j % 4 ? '' : '가짜 설명', en: `Fake item ${j + 1}`, to: j < 7 ? 'fm' : j < 10 ? 'hk' : j === 10 ? 'lost' : 'note', cat: j < 7 ? '기타' : '', when: 'all', must: j < 2 })) }]);
  out.push(['tpl', 't1', { title: '체크인 안내', cat: '입실', body: { all: { ko: '{예약자명}님 {객실}호 체크인 {체크인} 입니다. {{와이파이}}', en: 'Dear {예약자명}, room {객실}, check-in {체크인}.' } }, tags: ['입실'], status: 'ok', at }]);
  out.push(['tpl', 't2', { title: '주차 안내', cat: '문의 답변', body: { main: { ko: '본관 주차는 지하입니다.' }, annex: { ko: '신관 주차는 옆 건물입니다.', en: 'Parking is next door.' } }, tags: ['주차'], at }]);
  out.push(['tplVar', '와이파이', { key: '와이파이', value: 'test-wifi', ok: true, at }]);
  return { rows: out, seed: s };
}
module.exports = { USERS, TODAY, plus, docs, NAMES, PLAT, uid };
