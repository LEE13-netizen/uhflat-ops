// 2026-12-08 야간 검수(na/) 폐지 2단계 "남은 기록 내보내기"(docs/야간검수-폐지-이관표.md 2장 · 대표 답 12-08 "4~8가") — 가짜 자료만
//   ① na/ 맨 위에 [남은 기록 내보내기] 띠(직원용) + 다음 할 일 ① → ② → ③
//   ② 누르면 파일 1개: 보관 원문(이관표 2장 저장 자리 전부, 화면 설정 · OPS 출입 표는 넣지 않음) + OPS용 부분(uhc-staff-export 모양)
//   ③ 그 파일을 OPS 야간 기록 가져오기(js/naudit.js parse · plan)가 그대로 읽고(OPS용 부분만), 같은 기기 · 같은 기록은 다시 올려도 겹치지 않음
//   ④ 이 기기 자료는 지우지 않음 · 기기 번호는 직원용 "OPS로 자료 전달"과 같은 자리(uhcDeviceId)
const fs = require('fs');
const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/, r => r.abort());
  // 2026-12-08 시험 시각을 낮 2시(한국)로 고정: na/ 직원용은 근무 마감 시간(새벽)에 "OPS로 전달하지 않은 기록" 알림 창을 띄워
  //   [남은 기록 내보내기] 단추를 덮는다 → 시험을 도는 시각에 따라 실패했다(CI 05:37 한국 시각에 page.click 30초 초과, main 66f13ac)
  await ctx.clock.setFixedTime(new Date('2026-12-02T14:00:00+09:00'));
  const page = await ctx.newPage(); const log = [];
  page.on('pageerror', e => log.push(e.message.slice(0, 160)));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(300);
  // 가짜 자료(이름 · 예약번호 · 금액은 지어낸 값)
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'staff', name: '시험직원', exp: now + 36e5 }));
    localStorage.setItem('uhcDeviceId', 'dTESTDEV01');
    localStorage.setItem('uhcLocalDb:v1:reservationErrors', JSON.stringify({
      r1: { type: '판매금액·입금가 혼동', date: '2026-12-01', platform: '아고다', room: '1201', content: '시험 내용', amount: '12000', status: '미해결', createdAt: now - 5e5, updatedAt: now - 5e5, secretNote: '보내지 않는 칸' },
      r2: { type: '날짜', date: '2026-12-02', platform: '야놀자', room: '1305', content: '시험 2', amount: '0', status: '해결', createdAt: now - 4e5, updatedAt: now - 4e5 }
    }));
    localStorage.setItem('uhcLocalDb:v1:nightComplaints', JSON.stringify({ c1: { date: '2026-12-02', time: '02:10', room: '101', category: '소음', content: '시험 컴플레인', status: '완료', createdAt: now - 3e5, updatedAt: now - 3e5 } }));
    localStorage.setItem('uhcLocalDb:v1:reconConfirmations', JSON.stringify({ k1: { at: now } }));
    localStorage.setItem('uhcLocalDb:v1:monthLocks', JSON.stringify({ '2026-11': { at: now } }));
    localStorage.setItem('uhcSeochoClean.v1', JSON.stringify({ days: { '2026-11-01': { n: 1 } } }));
    localStorage.setItem('uhcSeochoLongNights2', '5');
    localStorage.setItem('uhcSidebarCollapsed', '1');   // 화면 설정 — 보관 파일에 넣지 않음
  });
  await page.reload(); await page.waitForTimeout(2500);
  const bar = await page.evaluate(() => { const e = document.getElementById('naLeftBar'); if (!e) return null; const r = e.getBoundingClientRect(); return { vis: r.width > 0 && r.height > 0, t: e.textContent.replace(/\s+/g, ' ').trim() }; });
  rec('na/ 맨 위 띠: [남은 기록 내보내기] + 다음 할 일 ① 내보내기 → ② OPS에 올리기 → ③ 받은 파일 지우기', !!bar && bar.vis && /① \[남은 기록 내보내기\] → ② 받은 파일을 OPS.*올리기 → ③ 받은 파일 지우기/.test(bar.t), bar ? bar.t.slice(0, 120) : '띠 없음');
  const before = await page.evaluate(() => Object.keys(localStorage).sort().join(','));
  const got = [];
  page.on('download', d => got.push(d));
  // 시험 브라우저(headless)는 한글 파일 이름을 "download"로 넘기는 경우가 있어, 누르는 순간의 이름(a.download)을 따로 적어 둔다
  await page.evaluate(() => { window.__dlNames = []; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dlNames.push(this.download); return c.apply(this, arguments); }; });
  await page.click('#naLeftBtn'); await page.waitForTimeout(1500);
  const dlNames = await page.evaluate(() => window.__dlNames);
  const files = {};
  for (let i = 0; i < got.length; i++) { const p = await got[i].path(); files[dlNames[i] || got[i].suggestedFilename()] = JSON.parse(fs.readFileSync(p, 'utf8')); }
  const names = Object.keys(files);
  const arcName = names.find(n => /^UHC_나이트오딧_남은기록_/.test(n));
  rec('누르면 파일 1개, 이름에 기기 번호 끝자리 · 시각', names.length === 1 && !!arcName && /TDEV01_\d{8}-\d{4}\.json$/.test(arcName), names.join(' · '));
  const A = files[arcName] || {}, S = A.ops || {};
  const ak = Object.keys(A.data || {}).sort();
  const wantKeys = ['uhcLocalDb:v1:monthLocks', 'uhcLocalDb:v1:nightComplaints', 'uhcLocalDb:v1:reconConfirmations', 'uhcLocalDb:v1:reservationErrors', 'uhcSeochoClean.v1', 'uhcSeochoLongNights2'];
  rec('보관 파일: 이관표 2장 저장 자리 전부(예약 오류 · 컴플레인 · 정산 확인 · 월 마감 · 청소 정산 · 청소표 설정), 원문 그대로', A.kind === 'uhc-na-leftover' && JSON.stringify(ak) === JSON.stringify(wantKeys) && A.data['uhcLocalDb:v1:reservationErrors'].r1.secretNote === '보내지 않는 칸' && A.device === 'dTESTDEV01', ak.join(','));
  rec('보관 파일: 화면 설정 · OPS 출입 표 · 기기 번호 · 내보낸 기록 자리는 넣지 않음', !ak.some(k => /uhcSidebarCollapsed|opsNA|uhcDeviceId|uhcNaLeftoverDone/.test(k)), '');
  const re = (S.records || {}).reservationErrors || [], cp = (S.records || {}).nightComplaints || [];
  rec('OPS용 부분: 기존 "OPS로 자료 전달" 모양(uhc-staff-export · 같은 기기 번호 · 예약오류 2 · 컴플레인 1), 정해진 칸만(그 밖 칸은 빠짐)', S.kind === 'uhc-staff-export' && S.device === 'dTESTDEV01' && re.length === 2 && cp.length === 1 && re[0].localId === 'r1' && !('secretNote' in re[0]) && re[0].amount === '12000', JSON.stringify({ k: S.kind, d: S.device, re: re.length, cp: cp.length }));
  const imp = await page.evaluate(txt => {
    const NA = window.OPS && window.OPS.NA; if (!NA) return null;
    const p = NA.parse(txt, 'x.json'), first = NA.plan(p, []);
    const existing = first.items.map(it => Object.assign({ id: it.id }, it.data));
    const again = NA.plan(NA.parse(txt, 'x.json'), existing);
    const sent = JSON.stringify([p, first.items]);   // OPS 서버로 가는 것 = parse 결과 · plan 항목(저장은 이것만)
    return { rows: p.rows.length, n1: first.n, n2: again.n, leak: ['보내지 않는 칸', 'uhcLocalDb', 'uhcSeochoClean', 'monthLocks', 'reconConfirmations'].filter(w => sent.includes(w)) };
  }, JSON.stringify(A));
  rec('보관 원문은 OPS 서버로 가지 않음(가져오기 결과 · 저장 항목에 보관 자리 · 보내지 않는 칸 글이 없음)', !!imp && imp.leak.length === 0, (imp && imp.leak.join(',')) || '없음');
  rec('OPS 야간 기록 가져오기가 이 파일을 그대로 읽음(OPS용 부분만, 새 기록 3) · 같은 파일을 다시 올려도 새 기록 0(같은 기기 + 고유번호)', !!imp && imp.rows === 3 && imp.n1.new === 3 && imp.n2.new === 0 && imp.n2.same === 3, JSON.stringify(imp));
  const after = await page.evaluate(() => Object.keys(localStorage).sort().join(','));
  const msg = await page.textContent('#naLeftMsg');
  rec('이 기기 자료는 그대로(지우지 않음, 내보낸 기록 한 자리만 더함) · 안내 글에 건수', after === before.split(',').concat('uhcNaLeftoverDone').sort().join(',') && /예약오류 2건 · 컴플레인 1건/.test(msg) && /지우지 않았습니다/.test(msg), msg.trim().slice(0, 80));
  const warn = await page.textContent('#naLeftWarn');
  rec('개인정보 안내 한 줄: "OPS에 올린 뒤 이 기기에서 지우세요 · 공유 폴더 · 카톡에 두지 마세요"', /OPS에 올린 뒤 이 기기에서 지우세요 · 공유 폴더 · 카톡에 두지 마세요/.test(warn), warn.trim());
  await page.reload(); await page.waitForTimeout(2000);
  const done = await page.textContent('#naLeftDone');
  rec('체크표용: 내보낸 시각 · 기기 · 건수가 그 기기 화면에 남음(다시 열어도)', /^이 기기 내보냄: \d{4}-\d{2}-\d{2} \d{2}:\d{2} · 기기 …TDEV01 · 예약오류 2건 · 컴플레인 1건 · 저장 자리 6곳$/.test(done.trim()), done.trim());
  // 관리자용(OWNER)에서도 같은 띠
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '시험관리자', exp: Date.now() + 36e5 })));
  await page.reload(); await page.waitForTimeout(2500);
  const fullBar = await page.evaluate(() => { const e = document.getElementById('naLeftBar'), btn = document.getElementById('naLeftBtn'); return !!e && !!btn && e.getBoundingClientRect().height > 0 && document.body.classList.contains('edition-full'); });
  rec('관리자용에서도 [남은 기록 내보내기] 띠가 보임', fullBar, String(fullBar));
  rec('화면 오류 없음', log.length === 0, log.slice(0, 2).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
