// 「감사 로그」 화면(web/auditlog.js, DB 규칙 0039 설계 5 · 6장) — 가짜 서버(rpc 흉내)로 화면만 시험한다
//   ① 서버에 audit_list가 없으면(0039 운영 전) 메뉴 단추 없음 · 일반 직원 · 공용 계정도 없음
//   ② 부서장: 단추 → 목록(누가 · 동작 · 객실 · 전 → 후, 메모는 가린 글, 손님 칸은 "값 기록 안 함")
//   ③ [되돌리기]: 본인 줄 · 우리 부서 사람 줄만 보임(다른 부서 사람 줄 · 이미 되돌린 줄 · 되돌림 줄은 없음) → 미리 보기 확인 창 → 되돌림 → 목록 다시
//   ④ 서버가 거절하면(충돌) 그 한국어 이유를 그대로 보임
//   ⑤ 거르기(기간 · 동작 종류 · 객실 · 찾을 말)가 서버 요청에 그대로 실림 · [더 보기]는 before_id
//   ⑥ CSV: 머리줄 · 줄 수, 손님 값 없음 · 휴대폰 폭
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [
  { id: 104, at: '2026-12-02T01:10:00Z', actor_uid: 'u-hk2', actor_name: '시험룸메이드', actor_kind: 'personal', actor_dept: 'HK', op: 'update', label: '청소 완료', room: 'main-1201', paths: ['done', 'log'], before: {}, after: { done: { at: 2 } }, depts: ['HK', 'FO'] },
  { id: 103, at: '2026-12-02T01:05:00Z', actor_uid: 'u-me', actor_name: '시험키핑장', actor_kind: 'personal', actor_dept: 'HK', op: 'update', label: '객실 비고 고침', room: 'main-1202', paths: ['HK.text'],
    before: { HK: { text: { _m: 1, n: 5, h: 'aaaa', t: '가짜비고A' } } }, after: { HK: { text: { _m: 1, n: 5, h: 'bbbb', t: '가짜비고B [번호]' } } }, depts: ['HK'] },
  { id: 102, at: '2026-12-02T01:00:00Z', actor_uid: 'u-fo1', actor_name: '시험프론트', actor_kind: 'personal', actor_dept: 'FO', op: 'update', label: '업무 상태: 진행 중 → 완료 (수건)', room: 'main-1203', paths: ['status'], before: { status: '진행 중' }, after: { status: '완료' }, depts: ['HK', 'FO'] },
  { id: 101, at: '2026-12-02T00:50:00Z', actor_uid: 'u-hk2', actor_name: '시험룸메이드', actor_kind: 'personal', actor_dept: 'HK', op: 'update', label: '청소 시작', room: 'main-1204', paths: ['start'], before: {}, after: { start: { at: 1 } }, depts: ['HK'], undone_by: 105, undone_name: '시험키핑장', undone_at: '2026-12-02T01:20:00Z' },
  { id: 100, at: '2026-12-02T00:40:00Z', actor_uid: null, actor_name: null, actor_kind: 'system', actor_dept: null, op: 'update', label: '예약자 정보 고침', room: 'main-1201', paths: ['name', 'phone1'],
    before: { name: { _m: 1, n: 3, h: 'cccc' } }, after: { name: { _m: 1, n: 4, h: 'dddd' }, phone1: { _m: 1, n: 11, h: 'eeee' } }, depts: ['FO'] }
];
async function boot(b, auth, mode) {
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : 'fo' });
  if (!(await page.evaluate(() => !!window.OPS_AUDITLOG))) await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/auditlog.js' });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  await page.evaluate(([auth, rows, mode]) => {
    window.__calls = [];
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO' }, auth);
    OPS.SB = { rpc: async (fn, args) => {
      window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
      if (mode === 'nofn') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.audit_list' } };
      if (fn === 'audit_list') { const p = args.p || {}; const all = p.before_id ? [] : rows; return { data: { rows: all.slice(0, p.limit || 100), all: !!(OPS.Auth.owner || OPS.Auth.lead || (OPS.Auth.head && OPS.Auth.dept === 'FO')) }, error: null }; }
      if (fn === 'audit_undo') {
        if (args.p_id === 102) return { data: null, error: { code: '42501', message: '다른 직원이 한 일은 그 부서 부서장이나 OWNER에게 되돌려 달라고 요청하세요' } };
        if (args.p_id === 103 && args.p_confirm) return { data: null, error: { code: '40001', message: '그 뒤에 시험프론트님이 (12-02 10:06) 바꿔서 되돌릴 수 없습니다' } };
        return { data: args.p_confirm ? { ok: true, method: 'R' } : { ok: false, preview: true, method: 'R', siblings: 1, note: 'OPS 안의 기록만 되돌립니다.' }, error: null };
      }
      return { data: null, error: { code: 'x', message: 'no' } };
    } };
    if (!document.querySelector('#acctDD .wpop')) { const d = document.createElement('div'); d.id = 'acctDD'; d.innerHTML = '<div class="wpop"><button id="lockBtn">로그아웃</button></div>'; document.body.appendChild(d); }
  }, [auth, ROWS, mode || '']);
  await page.evaluate(() => window.OPS_AUDITLOG.mount()); await page.waitForTimeout(400);
  return { ctx, page, log };
}
(async () => {
  const b = await chromium.launch();
  // ①
  for (const [auth, mode, label] of [[{ head: true, dept: 'HK' }, 'nofn', '서버에 audit_list 없음(0039 운영 전)'], [{ dept: 'HK' }, '', '키핑 일반 직원'], [{ kind: 'legacy', owner: true, dept: 'MG' }, '', '공용 OWNER 계정']]) {
    const { ctx, page } = await boot(b, auth, mode);
    const n = await page.evaluate(() => document.querySelectorAll('#auditBtn').length);
    rec(`① ${label}: 감사 로그 단추 없음`, n === 0, `단추 ${n}개`);
    await ctx.close();
  }
  // ②~⑥ 키핑 부서장
  const { ctx, page, log } = await boot(b, { head: true, dept: 'HK', uid: 'u-me' });
  const btn = await page.evaluate(() => { const x = document.getElementById('auditBtn'); return x ? x.parentElement.closest('#acctDD') !== null : false; });
  rec('② 부서장: 내 계정 메뉴에 「감사 로그」 단추', btn, String(btn));
  await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(500);
  const v = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel .al li').length, txt: document.getElementById('auditPanel').textContent,
    undo: [...document.querySelectorAll('#auditPanel [data-alundo]')].map(x => +x.dataset.alundo) }));
  rec('② 목록 5줄 · 누가 · 동작 · 객실 · 전 → 후', v.n === 5 && /시험룸메이드/.test(v.txt) && /청소 완료/.test(v.txt) && /main-1201/.test(v.txt) && /done: \(없음\) → \{"at":2\}/.test(v.txt), `줄 ${v.n}`);
  rec('② 메모는 가린 글(결정 88) · 손님 칸은 "값 기록 안 함"', /“가짜비고A” → “가짜비고B \[번호\]”/.test(v.txt) && /name: 바뀜\(값 기록 안 함\)/.test(v.txt) && !/010-/.test(v.txt), '');
  rec('② 되돌린 줄 표시 "되돌림됨(누가 · 언제)" · 시스템 이름', /되돌림됨\(시험키핑장/.test(v.txt) && /시스템/.test(v.txt), '');
  rec('③ [되돌리기] = 우리 부서 사람 줄(104) · 본인 줄(103)만, 다른 부서(102) · 되돌린 줄(101) · 시스템(100) 없음', JSON.stringify(v.undo) === '[104,103]', JSON.stringify(v.undo));
  await page.evaluate(() => { window.__dlg = []; window.confirm = m => { window.__dlg.push(m); return true; }; });   // 공용 열기(ui-common)가 확인 창을 이미 받으므로 글만 잡는다
  await page.click('[data-alundo="104"]'); await page.waitForTimeout(500);
  const dialogs = await page.evaluate(() => window.__dlg);
  const c1 = await page.evaluate(() => window.__calls.filter(c => c[0] === 'audit_undo').map(c => c[1]));
  const msg1 = await page.evaluate(() => (document.querySelector('#auditPanel .sp-msg') || {}).textContent || '');
  rec('③ 미리 보기 → 확인 창(방법 · 함께 저장한 기록 수 · OPS 안만) → 되돌림 → "되돌렸습니다"', c1.length === 2 && c1[0].p_confirm === false && c1[1].p_confirm === true && /방법: 바뀐 칸을 전 값으로/.test(dialogs[0] || '') && /1개 더/.test(dialogs[0] || '') && /OPS 안의 기록만/.test(dialogs[0] || '') && /되돌렸습니다/.test(msg1), msg1);
  await page.click('[data-alundo="103"]'); await page.waitForTimeout(500);
  const msg2 = await page.evaluate(() => (document.querySelector('#auditPanel .sp-msg.err') || {}).textContent || '');
  rec('④ 충돌이면 서버 이유 그대로("그 뒤에 ○○님이 … 바꿔서")', /그 뒤에 시험프론트님이/.test(msg2), msg2);
  // ⑤ 거르기
  await page.click('[data-alp="30"]'); await page.waitForTimeout(300);
  await page.selectOption('#alF select[name=col]', 'roomSvc'); await page.fill('#alF input[name=room]', 'main-1201'); await page.fill('#alF input[name=q]', '완료');
  await page.click('#alF button.main'); await page.waitForTimeout(400);
  const lastList = await page.evaluate(() => window.__calls.filter(c => c[0] === 'audit_list').pop()[1].p);
  rec('⑤ 거르기가 서버 요청에 실림(30일 · 청소 기록 · 객실 · 찾을 말) · 부서장은 부서 칸 없음', lastList.col === 'roomSvc' && lastList.room === 'main-1201' && lastList.q === '완료' && lastList.from && lastList.to && !(await page.$('#alF select[name=dept]')), JSON.stringify(lastList));
  // ⑥ CSV
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('[data-al="csv"]')]);
  let csv = ''; if (dl) { const p = await dl.path(); csv = require('fs').readFileSync(p, 'utf8'); }
  const lines = csv.split('\r\n');
  rec('⑥ CSV: 머리줄(시각 · 누가 · 부서 · 동작 · 객실 · 바뀐 칸 전 → 후 · 되돌림) · 5줄 · 손님 값 없음', /시각","누가","부서","동작","객실","바뀐 칸 전 → 후","되돌림"/.test(lines[0] || '') && lines.length === 6 && !/010-|dddd|eeee/.test(csv), `${lines.length - 1}줄 ${dl ? dl.suggestedFilename() : '내려받기 없음'}`);
  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(300);
  const m = await page.evaluate(() => { const p = document.getElementById('auditPanel'); return { sw: p.scrollWidth, cw: p.clientWidth, tap: Math.min(...[...p.querySelectorAll('button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }; });
  rec('휴대폰 폭(375): 가로로 밀리지 않음 · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  const bad = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 2).join(' | ') || '0');
  await ctx.close();
  // 책임 매니저: 부서 칸 보임 · 남의 줄 되돌리기 없음
  { const { ctx, page } = await boot(b, { lead: true, dept: 'FO', uid: 'u-lead' });
    await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(500);
    const x = await page.evaluate(() => ({ dept: !!document.querySelector('#alF select[name=dept]'), undo: document.querySelectorAll('#auditPanel [data-alundo]').length }));
    rec('책임 매니저: 전체 범위(부서 칸 있음) · 남의 줄 [되돌리기] 없음', x.dept && x.undo === 0, JSON.stringify(x));
    await ctx.close(); }
  // 2026-12-09 DB 규칙 0048: 프론트 부서장 = 전체(부서 칸 있음) · [되돌리기]는 결정 35 그대로(프론트 사람 줄 102만)
  { const { ctx, page } = await boot(b, { head: true, dept: 'FO', uid: 'u-foh' });
    await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(500);
    const x = await page.evaluate(() => ({ dept: !!document.querySelector('#alF select[name=dept]'), scope: /이 지점 전체/.test(document.getElementById('auditPanel').textContent), undo: [...document.querySelectorAll('#auditPanel [data-alundo]')].map(e => +e.dataset.alundo) }));
    rec('프론트 부서장(0048): 이 지점 전체 · 부서 칸 있음 · [되돌리기]는 프론트 사람 줄(102)만', x.dept && x.scope && JSON.stringify(x.undo) === '[102]', JSON.stringify(x));
    await ctx.close(); }
  // OWNER: 되돌린 줄 · 되돌림 줄 · 시스템 줄 말고 전부
  { const { ctx, page } = await boot(b, { owner: true, dept: 'MG', uid: 'u-own' });
    await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(500);
    const u = await page.evaluate(() => [...document.querySelectorAll('#auditPanel [data-alundo]')].map(x => +x.dataset.alundo));
    rec('OWNER: [되돌리기] = 되돌린 줄 말고 전부(104 · 103 · 102 · 100)', JSON.stringify(u) === '[104,103,102,100]', JSON.stringify(u));
    await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
