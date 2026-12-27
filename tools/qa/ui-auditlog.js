// 「감사 로그」 화면(web/auditlog.js, DB 규칙 0039 설계 5 · 6장) — 가짜 서버(rpc 흉내)로 화면만 시험한다
//   ① 서버에 audit_list가 없으면(0039 운영 전) 메뉴 단추 없음 · 일반 직원 · 공용 계정도 없음
//   ② 부서장: 단추 → 목록(누가 · 동작 · 객실 · 전 → 후, 메모는 가린 글, 손님 칸은 "값 기록 안 함")
//   ③ [되돌리기]: 본인 줄 · 우리 부서 사람 줄만 보임(다른 부서 사람 줄 · 이미 되돌린 줄 · 되돌림 줄은 없음) → 미리 보기 확인 창 → 되돌림 → 목록 다시
//   ④ 서버가 거절하면(충돌) 그 한국어 이유를 그대로 보임
//   ⑤ 거르기(기간 · 동작 종류 · 객실 · 찾을 말)가 서버 요청에 그대로 실림 · [더 보기]는 before_id
//   ⑥ CSV: 머리줄 · 줄 수, 손님 값 없음 · 휴대폰 폭
//   ⑦ (2026-12-09 대표 지적 "로그 기록이 현재 코드로 남아 업무 내용으로 남아야하는데") 줄 = 업무 문장 + "칸 이름: 전 → 후"를 한국어로.
//      객실은 "본관 1201호", 내부 칸 이름 · JSON 꼴 · 내부 값이 화면과 CSV에 없음, 사전에 없는 칸은 "기타 변경(칸 이름)", 객실 찾기는 "1201" · "본관 1201"
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [
  { id: 104, at: '2026-12-02T01:10:00Z', actor_uid: 'u-hk2', actor_name: '시험룸메이드', actor_kind: 'personal', actor_dept: 'HK', op: 'update', label: '청소 완료 (린넨 큰2 작2 침구1)', room: 'main-1201', col: 'roomSvc', paths: ['done', 'hkAck', 'log'], before: {}, after: { done: { at: 2, by: '시험룸메이드', uid: 'u-hk2', role: 'HK', small: 2, large: 2, bed: 1, ln: 'std', kind: '객실청소' }, hkAck: { at: 2, by: '시험룸메이드', uid: 'u-hk2', role: 'HK' } }, depts: ['HK', 'FO'] },
  { id: 103, at: '2026-12-02T01:05:00Z', actor_uid: 'u-me', actor_name: '시험키핑장', actor_kind: 'personal', actor_dept: 'HK', op: 'update', label: '객실 비고 고침', room: 'main-1202', col: 'roomNotes', paths: ['HK.at', 'HK.text', 'hist'],
    before: { HK: { text: { _m: 1, n: 5, h: 'aaaa', t: '가짜비고A' } } }, after: { HK: { text: { _m: 1, n: 5, h: 'bbbb', t: '가짜비고B [번호]' } } }, depts: ['HK'] },
  { id: 102, at: '2026-12-02T01:00:00Z', actor_uid: 'u-fo1', actor_name: '시험프론트', actor_kind: 'personal', actor_dept: 'FO', op: 'update', label: '업무 상태: 진행 중 → 완료 (수건)', room: 'main-1203', col: 'tasks', paths: ['ack.FO', 'doneAt', 'status'], before: { status: '진행 중' }, after: { status: '완료', doneAt: 1765245720000, ack: { FO: 1765245720000 } }, depts: ['HK', 'FO'] },
  { id: 101, at: '2026-12-02T00:50:00Z', actor_uid: 'u-hk2', actor_name: '시험룸메이드', actor_kind: 'personal', actor_dept: 'HK', op: 'update', label: '청소 시작', room: 'main-1204', col: 'roomSvc', paths: ['hkAck', 'log', 'start'], before: {}, after: { start: { at: 1, by: '시험룸메이드', uid: 'u-hk2', role: 'HK' }, hkAck: { at: 1, by: '시험룸메이드', uid: 'u-hk2', role: 'HK' } }, depts: ['HK'], undone_by: 105, undone_name: '시험키핑장', undone_at: '2026-12-02T01:20:00Z' },
  { id: 100, at: '2026-12-02T00:40:00Z', actor_uid: null, actor_name: null, actor_kind: 'system', actor_dept: null, op: 'update', label: '예약자 정보 고침', room: 'main-1201', tbl: 'public.guest_info', col: null, paths: ['name', 'phone1'],
    before: { name: { _m: 1, n: 3, h: 'cccc' } }, after: { name: { _m: 1, n: 4, h: 'dddd' }, phone1: { _m: 1, n: 11, h: 'eeee' } }, depts: ['FO'] }
];
// ⑦ 문장 시험용 줄(지어낸 값). 실제 저장 모양: 새 기록은 맨 위 칸이 전부 바뀐 칸으로 온다(at · by · uid · propertyId …)
const T0 = 1765245720000, stamp = x => Object.assign({ at: T0, by: '시험룸메이드', uid: 'u-hk2', role: 'HK' }, x || {});
const base = (id, o) => Object.assign({ id, at: '2026-12-02T01:00:00Z', actor_uid: 'u-hk2', actor_name: '시험룸메이드', actor_kind: 'personal', actor_dept: 'HK', op: 'update', room: null, before: {}, after: {}, depts: ['HK'] }, o);
const ROWS2 = [
  base(220, { col: 'roomDays', label: '객실 상태(예약표) 고침', paths: ['assign.annex-1208', 'src.clean'], before: { assign: { 'annex-1208': '직원가' } }, after: { assign: { 'annex-1208': '직원나' }, src: { clean: { at: T0, file: 'x.xlsx' } } } }),
  base(219, { col: 'roomDays', label: '객실 상태(예약표) 고침', paths: ['assign.annex-1208', 'assign.main-206', 'assign.main-813', 'src.clean'], before: {}, after: { assign: { 'annex-1208': '직원나', 'main-206': '직원다', 'main-813': '직원라' } } }),
  base(218, { col: 'roomSvc', label: '담당 → 직원나', room: 'annex-1203', paths: ['asg', 'log'], before: { asg: stamp({ name: '직원가' }) }, after: { asg: stamp({ name: '직원나', to: 'u-9' }) } }),
  base(217, { col: 'tasks', op: 'insert', label: '업무 만들기: 전등 교체', room: 'main-1203', paths: ['ack', 'assignee', 'building', 'carryCount', 'category', 'createdAt', 'createdBy', 'createdRole', 'createdUid', 'date', 'detail', 'doneAt', 'dueAt', 'fromDept', 'kind', 'part', 'parentId', 'priority', 'propertyId', 'room', 'roomId', 'startedAt', 'status', 'title', 'toDept'],
    after: { ack: { HK: T0 }, assignee: '', building: 'main', category: '전기/조명', createdAt: T0, createdBy: '시험룸메이드', createdRole: 'HK', createdUid: 'u-hk2', date: '2026-12-02', detail: { _m: 1, n: 5, h: 'h', t: '침대 옆 등' }, dueAt: null, fromDept: 'HK', kind: 'repair', part: '', parentId: '', priority: '긴급', propertyId: 'p1', room: '1203', roomId: 'main-1203', startedAt: null, doneAt: null, status: '접수', title: '전등 교체', toDept: 'FM', carryCount: 0 } }),
  base(216, { col: 'taskEvents', op: 'insert', label: '업무 이력 추가', paths: ['action', 'at', 'by', 'field', 'from', 'note', 'propertyId', 'role', 'taskId', 'to', 'uid'], after: { action: '완료 보고', at: T0, by: '시험룸메이드', field: '', from: '진행 중', to: '완료 대기', note: { _m: 1, n: 3, h: 'h', t: '교체함' }, propertyId: 'p1', role: 'HK', taskId: 'tk1', uid: 'u-hk2' } }),
  base(215, { col: 'deliveries', op: 'insert', label: '불출 추가', room: 'annex-1002', paths: ['at', 'b', 'building', 'by', 'date', 'due', 'guestIn', 'items', 'method', 'no', 'other', 'propertyId', 'role', 'roomId', 'tasks', 'uid', 'urgent'],
    after: { at: T0, b: 'annex', building: '신관', by: '시험룸메이드', date: '2026-12-02', due: '14:00', guestIn: false, items: { big: 2 }, method: 'hang', no: '1002', other: { _m: 1, n: 0, h: '' }, propertyId: 'p1', role: 'HK', roomId: 'annex-1002', tasks: {}, uid: 'u-hk2', urgent: true } }),
  base(214, { col: 'deliveries', label: '불출 고침', room: 'annex-1002', paths: ['done'], after: { done: stamp({ partial: false, note: { _m: 1, n: 0, h: '' } }) } }),
  base(213, { col: 'duty', op: 'insert', label: '근무 시작 · 마감 추가', paths: ['at', 'by', 'byUid', 'date', 'dept', 'name', 'personal', 'propertyId', 'type', 'uid'], after: { at: T0, by: '시험룸메이드', byUid: 'u-hk2', date: '2026-12-02', dept: 'HK', name: '시험룸메이드', personal: true, propertyId: 'p1', type: 'start', uid: 'u-hk2' } }),
  base(212, { col: 'lostFound', label: '분실물 고침', room: 'main-518', paths: ['log', 'status'], before: { status: '보관' }, after: { status: '고객 전달' } }),
  base(211, { col: 'ooo', label: '판매 중지 고침', room: 'main-701', paths: ['at', 'by', 'log', 'on', 'role', 'roomId', 'uid', 'why'], before: { on: false }, after: { on: true, at: T0, by: '시험', role: 'FM', roomId: 'main-701', uid: 'u', why: { _m: 1, n: 2, h: 'h', t: '누수' } } }),
  base(210, { col: 'settings', label: '설정 고침', paths: ['dayStart', 'zzNewField'], before: { dayStart: '07:00' }, after: { dayStart: '08:00', zzNewField: 'abc' } }),
  base(209, { col: 'roomSvc', op: 'undo', label: '되돌리기: 청소 완료', room: 'main-518', paths: ['done', 'log'], before: { done: stamp({ small: 1, large: 1 }) }, after: {} }),
  base(208, { col: 'roomSvc', label: '더티룸 표시', room: 'main-601', paths: ['done.dirty', 'log'], after: { done: { dirty: true } } }),
  // 2026-12-09 프론트 [받았음] · 보관 위치 고침(인스펙 PR ②)
  base(207, { col: 'lostFound', label: '분실물 고침', room: 'main-518', paths: ['seen'], before: {}, after: { seen: stamp({ by: '시험프론트', uid: 'u-fo1', role: 'FO' }) } }),
  base(206, { col: 'lostFound', label: '분실물 고침', room: 'main-518', paths: ['place', 'placeFix'], before: { place: '린넨실 분실물 카트' }, after: { place: '본관 프론트', placeFix: stamp({ from: '린넨실 분실물 카트' }) } }),
  base(205, { col: 'lostFound', label: '분실물 고침', room: 'main-518', paths: ['seen'], before: { seen: stamp({ by: '시험프론트', uid: 'u-fo1', role: 'FO' }) }, after: { seen: null } }),
  // 2026-12-21 결정 399: 룸체인지 기록(audit_note room_change — 업무가 없는 사유도 남음)
  base(204, { tbl: 'screen', col: 'room_change', op: 'note', label: '화면 동작: room_change guest', room: 'main-1002', paths: ['kind', 'room', 'target', 'dept'], after: { kind: 'guest', room: 'main-1002', target: 'annex-1611', dept: 'FO' }, actor_dept: 'FO', actor_name: '시험프론트', actor_uid: 'u-fo1' })
];
async function boot(b, auth, mode, rows0) {
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : 'fo' });
  if (!(await page.evaluate(() => !!window.OPS_AUDITLOG))) await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/auditlog.js' });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  await page.evaluate(([auth, rows, mode]) => {
    window.__calls = [];
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', role: 'staff', allowed: [{ MN: 'MG' }[auth.dept] || auth.dept || 'FO'], lock() {} }, auth);
    OPS.SB = { rpc: async (fn, args) => {
      window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
      if (mode === 'nofn') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.audit_list' } };
      if (fn === 'audit_list') { const p = args.p || {}; const all = rows.filter(r => !p.before_id || r.id < p.before_id); return { data: { rows: all.slice(0, p.limit || 100), all: !!(OPS.Auth.owner || (OPS.Auth.head && OPS.Auth.dept === 'FO')) }, error: null }; }
      if (fn === 'audit_logins') {   // 0086: mode 'logins'일 때만 서버에 함수가 있다고 흉내
        if (mode !== 'logins') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.audit_logins' } };
        const p = args.p || {}; const L = window.__logins || [];
        return { data: { rows: L.filter(r => (!p.act || r.action === p.act) && (!p.uid || r.uid === p.uid) && (!p.before_id || r.id < p.before_id)).slice(0, p.limit || 100), all: false }, error: null };
      }
      if (fn === 'audit_undo') {
        if (args.p_id === 102) return { data: null, error: { code: '42501', message: '다른 직원이 한 일은 그 부서 부서장이나 OWNER에게 되돌려 달라고 요청하세요' } };
        if (args.p_id === 103 && args.p_confirm) return { data: null, error: { code: '40001', message: '그 뒤에 시험프론트님이 (12-02 10:06) 바꿔서 되돌릴 수 없습니다' } };
        return { data: args.p_confirm ? { ok: true, method: 'R' } : { ok: false, preview: true, method: 'R', siblings: 1, note: 'OPS 안의 기록만 되돌립니다.' }, error: null };
      }
      return { data: null, error: { code: 'x', message: 'no' } };
    } };
    if (!document.querySelector('#acctDD .wpop')) { const d = document.createElement('div'); d.id = 'acctDD'; d.innerHTML = '<div class="wpop"><button id="lockBtn">로그아웃</button></div>'; document.body.appendChild(d); }
  }, [auth, rows0 || ROWS, mode || '']);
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
  await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(500);
  // 2026-12-19 결정 333 = 가: 처음에는 사람이 한 일만(시스템 줄 100 숨김) → [자동 연동도 보기]를 누르면 5줄
  const v0 = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel .al li').length, ids: [...document.querySelectorAll('#auditPanel .al li')].map(li => +li.dataset.alid),
    note: (document.querySelector('#auditPanel .al-auto') || {}).textContent || '', tabs: document.querySelectorAll('#auditPanel [data-altab]').length }));
  rec('333 처음 = 사람이 한 일만(시스템 줄 100 없음) · "자동 연동 줄 1개는 숨김" · 로그인 기록 함수 전에는 부서장에게 「로그인 기록」 칸 없음(직원별 · 업무 기록만 — 557)', v0.n === 4 && v0.ids.indexOf(100) < 0 && /자동 연동 줄 1개는 숨김/.test(v0.note) && v0.tabs === 2, JSON.stringify(v0));
  await page.click('[data-al="auto"]'); await page.waitForTimeout(400);
  const v = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel .al li').length, txt: document.getElementById('auditPanel').textContent,
    undo: [...document.querySelectorAll('#auditPanel [data-alundo]')].map(x => +x.dataset.alundo), pressed: document.querySelector('[data-al="auto"]').getAttribute('aria-pressed') }));
  rec('333 [자동 연동도 보기] → 5줄 · 단추 눌림 표시 · "사람이 한 일만 보기"로 바뀜', v.n === 5 && v.pressed === 'true' && /사람이 한 일만 보기/.test(v.txt), JSON.stringify({ n: v.n, p: v.pressed }));
  rec('② 목록 5줄 · 누가 · 업무 문장(객실 이름 + 동작) · 바뀐 내용', v.n === 5 && /시험룸메이드/.test(v.txt) && /본관 1201호 청소 완료/.test(v.txt) && /청소 완료: 페이스 타월 2 · 바스 타월 2 · 침구 1 · 객실청소/.test(v.txt) && /본관 1203호 업무 「수건」 진행 중 → 완료/.test(v.txt), `줄 ${v.n}`);
  rec('② 메모는 가린 글(결정 88) · 손님 칸은 "값은 남기지 않음"', /키핑 비고: “가짜비고A” → “가짜비고B \[번호\]”/.test(v.txt) && /예약자명: 바뀜\(값은 남기지 않음\)/.test(v.txt) && /연락처\(주\): 넣음\(값은 남기지 않음\)/.test(v.txt) && !/010-/.test(v.txt), '');
  const raw = v.txt.replace(/예: 1201 또는 본관 1201/, '');
  rec('⑦ 화면에 내부 칸 이름 · JSON 꼴 · 객실 코드가 없음', !/main-\d|annex-\d|\{"|\(없음\)|hkAck|phone1|\bdone\b|\bstatus\b|HK\.text/.test(raw), (raw.match(/main-\d+|annex-\d+|\{"[^ ]*|hkAck|phone1|\bdone\b|\bstatus\b/) || [''])[0]);
  rec('② 되돌린 줄 표시 "되돌림됨(누가 · 언제)" · 시스템 이름', /되돌림됨\(시험키핑장/.test(v.txt) && /시스템/.test(v.txt), '');
  rec('③ [되돌리기] = 우리 부서 사람 줄(104) · 본인 줄(103)만, 다른 부서(102) · 되돌린 줄(101) · 시스템(100) 없음', JSON.stringify(v.undo) === '[104,103]', JSON.stringify(v.undo));
  await page.evaluate(() => { window.__dlg = []; window.confirm = m => { window.__dlg.push(m); return true; }; });   // 공용 열기(ui-common)가 확인 창을 이미 받으므로 글만 잡는다
  await page.click('[data-alundo="104"]'); await page.waitForTimeout(500);
  const dialogs = await page.evaluate(() => window.__dlg);
  const c1 = await page.evaluate(() => window.__calls.filter(c => c[0] === 'audit_undo').map(c => c[1]));
  const msg1 = await page.evaluate(() => (document.querySelector('#auditPanel .sp-msg') || {}).textContent || '');
  rec('③ 미리 보기 → 확인 창(업무 문장 · 방법 · 함께 저장한 기록 수 · OPS 안만) → 되돌림 → "되돌렸습니다"', c1.length === 2 && c1[0].p_confirm === false && c1[1].p_confirm === true && /본관 1201호 청소 완료/.test(dialogs[0] || '') && /방법: 바뀐 칸을 전 값으로/.test(dialogs[0] || '') && /1개 더/.test(dialogs[0] || '') && /OPS 안의 기록만/.test(dialogs[0] || '') && /되돌렸습니다/.test(msg1), msg1);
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
  rec('⑥ CSV: 머리줄(시각 · 누가 · 부서 · 내용 · 동작 · 객실 · 바뀐 칸 전 → 후 · 되돌림) · 5줄 · 손님 값 없음', /시각","누가","부서","내용","동작","객실","바뀐 칸 전 → 후","되돌림"/.test(lines[0] || '') && lines.length === 6 && !/010-|dddd|eeee/.test(csv), `${lines.length - 1}줄 ${dl ? dl.suggestedFilename() : '내려받기 없음'}`);
  rec('⑦ CSV도 업무 문장 · 한국어 칸 이름 · 객실 이름(내부 코드 없음)', /"본관 1201호 청소 완료 \(린넨 큰2 작2 침구1\)"/.test(csv) && /"본관 1201호"/.test(csv) && /청소 완료: 페이스 타월 2/.test(csv) && !/main-\d|\{""|hkAck|phone1/.test(csv), (csv.match(/main-\d+|hkAck|phone1/) || [''])[0]);
  // ⑦ 객실 찾기: 호수만 · "본관 1201" · 예전 꼴
  const ask = async (room, q) => { await page.fill('#alF input[name=room]', room); await page.fill('#alF input[name=q]', q || ''); await page.click('#alF button.main'); await page.waitForTimeout(350);
    return page.evaluate(() => ({ p: window.__calls.filter(c => c[0] === 'audit_list').pop()[1].p, n: document.querySelectorAll('#auditPanel .al li').length })); };
  const a1 = await ask('본관 1201'), a2 = await ask('1201'), a3 = await ask('1201', '완료'), a4 = await ask('1203호');
  rec('⑦ 객실 찾기: "본관 1201" → 그 객실만 · "1201" → 호수로 찾고 그 호수 줄만(2줄) · 찾을 말은 문장에서(1줄) · "1203호"(1줄)',
    a1.p.room === 'main-1201' && !a2.p.room && a2.p.q === '-1201' && a2.n === 2 && a3.p.q === '-1201' && a3.n === 1 && a4.n === 1, JSON.stringify([a1.p, a2.p, a2.n, a3.n, a4.n]));
  await ask('', '');
  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(300);
  const m = await page.evaluate(() => { const p = document.getElementById('auditPanel'); return { sw: p.scrollWidth, cw: p.clientWidth, tap: Math.min(...[...p.querySelectorAll('button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }; });
  rec('휴대폰 폭(375): 가로로 밀리지 않음 · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  const bad = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 2).join(' | ') || '0');
  await ctx.close();
  // ⑦ 업무 문장 — 기록 종류별(프론트 부서장 = 전체)
  { const { ctx, page, log } = await boot(b, { head: true, dept: 'FO', uid: 'u-foh' }, '', ROWS2);
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(500);
    const L = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#auditPanel .al li')].map(li => [li.dataset.alid, { h: li.querySelector('.al-h').textContent.trim(), w: (li.querySelector('.al-w') || {}).textContent || '', c: [...li.querySelectorAll('.al-c > div')].map(d => d.textContent) }])));
    const h = id => (L[id] || {}).h || '', c = id => ((L[id] || {}).c || []).join(' | ');
    rec('⑦ 담당 바뀜: "신관 1208호 담당 바뀜: 직원가 → 직원나"(아래 줄 없음) · 여러 방 = "청소 담당 3실 바뀜" + 방마다 한 줄', h(220) === '신관 1208호 담당 바뀜: 직원가 → 직원나' && c(220) === '' && h(219) === '청소 담당 3실 바뀜' && /본관 206호 담당\(청소표\): 직원다/.test(c(219)), h(220) + ' / ' + h(219) + ' / ' + c(219));
    rec('⑦ 청소 기록: "신관 1203호 담당 → 직원나" + "담당: 직원가 → 직원나" · 더티룸 · 되돌리기 줄', h(218) === '신관 1203호 담당 → 직원나' && c(218) === '담당: 직원가 → 직원나' && h(208) === '본관 601호 더티룸 표시' && /더티룸: 예/.test(c(208)) && h(209) === '되돌리기: 본관 518호 청소 완료' && /→ 지움/.test(c(209)), [h(218), c(218), c(208), h(209), c(209)].join(' / '));
    rec('⑦ 업무 등록: 문장 + 필요한 칸만(종류 · 부서 · 우선순위 · 분류 · 내용), 빈 기본값 · 시스템 칸 없음', h(217) === '본관 1203호 업무 등록: 전등 교체' && c(217) === '업무 종류: 수리 | 담당 부서: 시설 | 우선순위: 긴급 | 분류: 전기/조명 | 내용: “침대 옆 등”', h(217) + ' / ' + c(217));
    rec('⑦ 업무 이력 · 불출 · 근무 · 분실물 · 판매 중지', h(216) === '업무 이력 · 완료 보고: 진행 중 → 완료 대기' && c(216) === '메모: “교체함”' && h(215) === '신관 1002호 불출 요청' && /전달 방법: 문고리/.test(c(215)) && /희망 시각: 14:00/.test(c(215)) && /급함: 예/.test(c(215)) && !/손님 재실/.test(c(215)) && h(214) === '신관 1002호 불출 완료' && c(214) === ''
      && h(213) === '시험룸메이드 근무 시작(키핑)' && c(213) === '' && h(212) === '본관 518호 분실물 상태: 보관 → 고객 전달' && h(211) === '본관 701호 판매 중지 지정' && c(211) === '사유: “누수”', [h(216), c(216), h(215), c(215), h(214), h(213), h(212), h(211), c(211)].join(' / '));
    rec('⑦ 사전에 있는 설정 칸은 한국어 · 사전에 없는 칸은 "기타 변경(칸 이름)"으로 보임(숨기지 않음)', h(210) === '설정 고침' && c(210) === '주간 근무 시작: 07:00 → 08:00 | 기타 변경(zzNewField): abc', c(210));
    rec('⑦ 분실물 [받았음] · 받았음 취소 · 보관 위치 고침이 업무 문장으로(아래 줄에 내부 값 없음)', h(207) === '본관 518호 분실물 받음' && c(207) === '' && h(205) === '본관 518호 분실물 받았음 취소' && c(205) === '' && h(206) === '본관 518호 분실물 보관 위치: 린넨실 분실물 카트 → 본관 프론트' && c(206) === '', [h(207), c(207), h(205), c(205), h(206), c(206)].join(' / '));
    rec('⑦ 399 룸체인지 기록: "본관 1002호 → 신관 1611호 · 사유: 고객 변심 · 요청 · 알림 없음"(아래 줄 없음)', h(204) === '룸체인지 본관 1002호 → 신관 1611호 · 사유: 고객 변심 · 요청 · 알림 없음' && c(204) === '', [h(204), c(204)].join(' / '));
    const hook = await page.evaluate(() => !!(window.OPS_ROOMS && typeof window.OPS_ROOMS.name === 'function' && Array.isArray(window.OPS_ROOMS.blds())));
    rec('⑦ 객실 이름 · 동 목록은 앱의 객실 정보 한 곳에서 받음(OPS_ROOMS)', hook, String(hook));
    if (process.env.AL_SHOT) { await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200); await page.locator('#auditPanel ul.al').screenshot({ path: process.env.AL_SHOT }); }   // 눈으로 볼 때만(AL_SHOT=경로)
    const who = (L[218] || {}).w; rec('⑦ 문장 아래 줄 = 누가 · 부서 · 언제', /시험룸메이드/.test(who) && /키핑/.test(who) && /12-02 10:00/.test(who), who);
    const bad = log.filter(l => /pageerror/.test(l)); rec('⑦ 화면 오류 없음', bad.length === 0, bad.slice(0, 2).join(' | ') || '0');
    await ctx.close(); }
  // 2026-12-09 DB 규칙 0052: 책임 매니저만으로는 감사 로그 단추가 없다(보는 사람 = OWNER + 부서장)
  { const { ctx, page } = await boot(b, { lead: true, dept: 'FO', uid: 'u-lead' });
    const n = await page.evaluate(() => ({ btn: document.querySelectorAll('#auditBtn').length, asked: window.__calls.filter(c => c[0] === 'audit_list').length }));
    rec('책임 매니저(부서장 아님, 0052): 감사 로그 단추 없음 · 서버에 묻지도 않음', n.btn === 0 && n.asked === 0, JSON.stringify(n));
    await ctx.close(); }
  // 책임 매니저이면서 키핑 부서장 = 부서장 범위(자기 부서, 부서 칸 없음)
  { const { ctx, page } = await boot(b, { lead: true, head: true, dept: 'HK', uid: 'u-me' });
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(500);
    const x = await page.evaluate(() => ({ dept: !!document.querySelector('#alF select[name=dept]'), scope: /이 지점 전체/.test(document.getElementById('auditPanel').textContent), n: document.querySelectorAll('#auditPanel .al li').length }));
    rec('책임 매니저 + 키핑 부서장(0052): 부서장 범위(부서 칸 없음 · "이 지점 전체" 아님)', !x.dept && !x.scope && x.n === 4, JSON.stringify(x));
    await ctx.close(); }
  // 2026-12-09 DB 규칙 0048(0052에서도 그대로): 프론트 부서장 = 전체(부서 칸 있음) · [되돌리기]는 결정 35 그대로(프론트 사람 줄 102만)
  { const { ctx, page } = await boot(b, { head: true, dept: 'FO', uid: 'u-foh' });
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(500);
    const x = await page.evaluate(() => ({ dept: !!document.querySelector('#alF select[name=dept]'), scope: /이 지점 전체/.test(document.getElementById('auditPanel').textContent), undo: [...document.querySelectorAll('#auditPanel [data-alundo]')].map(e => +e.dataset.alundo) }));
    rec('프론트 부서장(0048): 이 지점 전체 · 부서 칸 있음 · [되돌리기]는 프론트 사람 줄(102)만', x.dept && x.scope && JSON.stringify(x.undo) === '[102]', JSON.stringify(x));
    await ctx.close(); }
  // 2026-12-10 DB 규칙 0029(ERR-104): 관리 부서장(화면 부서 "MN") = 관리 범위 · [되돌리기]는 관리 직원 줄(서버가 MG를 붙인 줄)만, 프론트 직원 줄은 없음
  { const MGROWS = [
      base(302, { col: 'settings', label: '설정 고침', actor_uid: 'u-mg1', actor_name: '시험관리', actor_dept: 'FO', depts: ['FO', 'MG'] }),
      base(301, { col: 'tasks', label: '업무 고침', actor_uid: 'u-fo1', actor_name: '시험프론트', actor_dept: 'FO', depts: ['FO'] })];
    const { ctx, page } = await boot(b, { head: true, dept: 'MN', uid: 'u-mgh' }, '', MGROWS);
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(500);
    const x = await page.evaluate(() => ({ dept: !!document.querySelector('#alF select[name=dept]'), all: /이 지점 전체/.test(document.getElementById('auditPanel').textContent),
      scope: /관리 부서 기록/.test(document.getElementById('auditPanel').textContent), mg: /시험관리\s*관리/.test(document.getElementById('auditPanel').textContent),
      undo: [...document.querySelectorAll('#auditPanel [data-alundo]')].map(e => +e.dataset.alundo) }));
    rec('관리 부서장(0029): 관리 부서 범위 · 부서 칸 없음 · 관리 직원 줄 부서 = 관리 · [되돌리기]는 관리 직원 줄(302)만', !x.dept && !x.all && x.scope && x.mg && JSON.stringify(x.undo) === '[302]', JSON.stringify(x));
    await ctx.close(); }
  // OWNER: 되돌린 줄 · 되돌림 줄 · 시스템 줄 말고 전부
  { const { ctx, page } = await boot(b, { owner: true, dept: 'MG', uid: 'u-own' });
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(500);
    const u = await page.evaluate(() => [...document.querySelectorAll('#auditPanel [data-alundo]')].map(x => +x.dataset.alundo));
    if (process.env.AL_SHOT_TOP) for (const [w, th] of [[390, 'light'], [1280, 'light'], [390, 'dark']]) {   // 눈으로 볼 때만(AL_SHOT_TOP=폴더) — 333 · 334 칸 · 단추
      await page.setViewportSize({ width: w, height: 844 }); await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), th); await page.waitForTimeout(200);
      await page.locator('#auditPanel').screenshot({ path: `${process.env.AL_SHOT_TOP}/audit-${w > 600 ? 'pc' : 'phone'}-${th}.png` }); }
    rec('OWNER 처음(333): [되돌리기] = 사람 줄 중 되돌린 줄 말고 전부(104 · 103 · 102)', JSON.stringify(u) === '[104,103,102]', JSON.stringify(u));
    await page.click('[data-al="auto"]'); await page.waitForTimeout(400);
    const u2 = await page.evaluate(() => [...document.querySelectorAll('#auditPanel [data-alundo]')].map(x => +x.dataset.alundo));
    rec('OWNER [자동 연동도 보기]: [되돌리기] = 되돌린 줄 말고 전부(104 · 103 · 102 · 100)', JSON.stringify(u2) === '[104,103,102,100]', JSON.stringify(u2));
    // 334: OWNER는 「업무 기록 | 로그인 기록」 칸 — 로그인 기록 = 「직원·권한 → 감사 로그」로 가는 단추(서버 읽기 함수 전)
    const t = await page.evaluate(() => [...document.querySelectorAll('#auditPanel [data-altab]')].map(x => x.textContent + ':' + x.getAttribute('aria-pressed')));
    await page.click('[data-altab="login"]'); await page.waitForTimeout(200);
    const lg = await page.evaluate(() => ({ go: !!document.querySelector('#auditPanel [data-staffopen="audit"]'), list: document.querySelectorAll('#auditPanel .al li').length }));
    rec('334 OWNER: 칸 「직원별 | 업무 기록(고름) | 로그인 기록」 · 로그인 기록 = [로그인 기록 열기](직원·권한 → 계정 기록)', JSON.stringify(t) === '["직원별:false","업무 기록:true","로그인 기록:false"]' && lg.go && lg.list === 0, JSON.stringify([t, lg]));
    await ctx.close(); }
  // 333: 자동 연동 줄이 많아도(시스템 600줄 + 사람 3줄) 화면이 더 읽어 사람 줄을 모음 · 숨긴 수 표시
  { const many = []; for (let i = 0; i < 600; i++) many.push(base(5000 - i, { actor_uid: null, actor_name: null, actor_kind: 'system', actor_dept: null, col: 'roomDays', label: '객실 상태(예약표) 고침', depts: ['FO'] }));
    [4300, 4250, 4200].forEach(id => many.push(base(id, { col: 'roomSvc', label: '청소 완료', room: 'main-1201', paths: ['done'], after: { done: { at: 1, by: '시험룸메이드' } } })));
    const { ctx, page } = await boot(b, { owner: true, dept: 'MG', uid: 'u-own' }, '', many);
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(700);
    const x = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel .al li').length, asks: window.__calls.filter(c => c[0] === 'audit_list').map(c => c[1].p.limit + (c[1].p.before_id ? '<' + c[1].p.before_id : '')),
      note: (document.querySelector('#auditPanel .al-auto') || {}).textContent || '' }));
    rec('333 시스템 600줄 + 사람 3줄: 500줄씩 두 번 읽어 사람 줄 3개 · "자동 연동 줄 600개는 숨김"', x.n === 3 && x.asks.length >= 3 && /600개는 숨김/.test(x.note), JSON.stringify(x));
    await ctx.close(); }
  // 2026-12-19 결정 334 · DB 규칙 0086: 서버에 audit_logins가 있으면 부서장에게도 「로그인 기록」 칸 — 목록 · 동작 거르기 · IP 없음 · 업무 기록은 human:true로 부름
  { const { ctx, page, log } = await boot(b, { head: true, dept: 'HK', uid: 'u-me' }, 'logins');
    await page.evaluate(() => { window.__logins = [
      { id: 9, at: '2026-12-02T01:30:00Z', action: 'logout', uid: 'u-hk2', name: '시험룸메이드', dept: 'HK', dev: '휴대폰 · iPhone' },
      { id: 8, at: '2026-12-02T01:20:00Z', action: 'login_locked', uid: 'u-hk3', name: '시험키핑B', dept: 'HK', dev: 'PC · Windows', failed: 10, until: '2026-12-02T01:50:00Z' },
      { id: 7, at: '2026-12-02T01:10:00Z', action: 'login_fail', uid: 'u-hk3', name: '시험키핑B', dept: 'HK', dev: 'PC · Windows', failed: 3 },
      { id: 6, at: '2026-12-02T00:00:00Z', action: 'login', uid: 'u-hk2', name: '시험룸메이드', dept: 'HK', dev: '휴대폰 · iPhone' }]; });
    await page.evaluate(() => { document.getElementById('auditBtn').click(); document.querySelector('#auditPanel [data-altab="work"]').click(); }); await page.waitForTimeout(600);
    const w = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#auditPanel [data-altab]')].map(x => x.textContent), human: window.__calls.filter(c => c[0] === 'audit_list').pop()[1].p.human }));
    rec('334 키핑 부서장(서버에 0086): 칸 「직원별 | 업무 기록 | 로그인 기록」 · 업무 기록은 human:true로 부름', JSON.stringify(w.tabs) === '["직원별","업무 기록","로그인 기록"]' && w.human === true, JSON.stringify(w));
    await page.click('[data-altab="login"]'); await page.waitForTimeout(400);
    const L = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel .al-lg li').length, txt: document.getElementById('auditPanel').textContent,
      lines: [...document.querySelectorAll('#auditPanel .al-lg li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()) }));
    rec('334 로그인 기록 4줄: 이름 · 동작(PIN 틀림 3번째 · 잠김 10번 틀림) · 부서 · 기기 · 시각, "IP는 보이지 않습니다"', L.n === 4 && /시험키핑B PIN 틀림 · 3번째/.test(L.txt) && /잠김 · 10번 틀림/.test(L.txt) && /휴대폰 · iPhone/.test(L.txt) && /키핑/.test(L.lines[0]) && /IP는 보이지 않습니다/.test(L.txt) && /남지 않는 것: 공용 PIN 계정 로그인 · 없는 아이디로 한 시도 · \[잠금\]을 누르지 않고 창을 닫은 것/.test(L.txt) && !/\d+\.\d+\.\d+\.\d+/.test(L.txt), JSON.stringify(L.lines));
    await page.selectOption('#alL select[name=act]', 'login_fail'); await page.click('#alL button.main'); await page.waitForTimeout(400);
    const F = await page.evaluate(() => ({ p: window.__calls.filter(c => c[0] === 'audit_logins').pop()[1].p, n: document.querySelectorAll('#auditPanel .al-lg li').length }));
    rec('334 동작 거르기 → 서버 요청에 act 실림 · 1줄', F.p.act === 'login_fail' && F.n === 1 && F.p.from && F.p.to, JSON.stringify(F));
    if (process.env.AL_SHOT_TOP) for (const [w2, th] of [[390, 'light'], [1280, 'light'], [390, 'dark']]) {
      await page.setViewportSize({ width: w2, height: 844 }); await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), th);
      await page.selectOption('#alL select[name=act]', ''); await page.click('#alL button.main'); await page.waitForTimeout(300);
      await page.locator('#auditPanel').screenshot({ path: `${process.env.AL_SHOT_TOP}/logins-${w2 > 600 ? 'pc' : 'phone'}-${th}.png` }); }
    await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(200);
    const m = await page.evaluate(() => { const p = document.getElementById('auditPanel'); return { sw: p.scrollWidth, cw: p.clientWidth, tap: Math.min(...[...p.querySelectorAll('button,select')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }; });
    rec('334 로그인 기록 휴대폰(375): 가로로 밀리지 않음 · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
    const bad = log.filter(l => /pageerror/.test(l)); rec('334 화면 오류 없음', bad.length === 0, bad.slice(0, 2).join(' | ') || '0');
    await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
