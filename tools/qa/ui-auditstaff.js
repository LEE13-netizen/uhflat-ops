// 「감사 로그」 직원별(대표 결정 557 = 가 · 559 "그림대로", web/auditlog.js) — 가짜 서버(rpc · profiles 흉내) + 지어낸 자료
//   ① 등급별: OWNER · 프론트 부서장 = 직원 전부 / 키핑 · 시설 · 관리 부서장 = 자기 부서만 / 책임 매니저만 · 일반 · 공용 PIN = 메뉴 · 단추 없음, 서버에 묻지도 않음
//   ② 「보관함」 아래 메뉴와 「내 계정」 단추가 같은 화면(상자 하나) · 업무 검색도 · 새로고침 뒤 그 자리
//   ③ 합계 = 줄에서 센 값: 청소는 방 수, 되돌린 것 빼고, 한 번에 저장된 줄은 하나로(정산 수십 줄 = 1) · 두 번 누른 것은 따로 · 저장된 줄 수 = 서버 줄 수
//   ④ 야간 근무: 자정 넘어 한 일은 근무 시작한 날로, 다음 날 화면에는 없음 · 근무 시작 기록이 없으면 날짜대로 · [근무 끝]을 안 누르면 14시간까지만
//   ⑤ 기록 없는 직원 · 안내 한 줄 · 7일 합 = 날마다 합 · ⑥ 되돌리기는 권한 있는 줄만 · ⑦ 220줄 하루 속도 · ⑧ 휴대폰: 뒤로가기 = 직원 목록, 44px, 넘침 0
//   ⑨ 앱이 다시 그려도(다른 직원의 일) 적던 이름 · 펼친 줄이 남음 · 서버에 다시 묻지 않음
const { open, chromium, go: go0 } = require('./ui-common.js');
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });   // 근무 시작 안내 창이 단추를 가리지 않게
const go = async (p, t) => { await shut(p); const r = await go0(p, t); await shut(p); return r; };
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}${ok ? '' : ' — ' + note}`); };
const D = '2026-12-02', Y = '2026-12-01', NOW = D + 'T15:40:00+09:00';
const PPL = [['f1', '가프론트', 'FO'], ['f2', '나프론트', 'FO'], ['n1', '야간직원', 'FO'], ['n2', '야간안끝', 'FO'], ['h1', '가키핑', 'HK'], ['h2', '나키핑', 'HK'], ['b1', '키핑장', 'HK'], ['m1', '가시설', 'FM'], ['g1', '가관리', 'MG'], ['x1', '퇴사키핑', 'HK', 1], ['x2', '퇴사프론트', 'FO', 1]];
const dept = Object.fromEntries(PPL.map(p => [p[0], p[2]])), nm = Object.fromEntries(PPL.map(p => [p[0], p[1]])), raw = [];
const add = (d, t, u, o) => raw.push(Object.assign({ at: new Date(`${d}T${t}+09:00`).toISOString(), actor_uid: u, actor_name: nm[u], actor_kind: 'personal', actor_dept: dept[u], op: 'update', before: {}, after: {}, room: null, paths: [], label: '저장', depts: [dept[u]] }, o));
const st = (u, o) => Object.assign({ at: 1, by: nm[u], uid: u, role: dept[u] }, o);
const svc = (d, t, u, no, k, label, o, x) => add(d, t, u, Object.assign({ col: 'roomSvc', room: 'main-' + no, label, paths: [k, 'log'], after: { [k]: st(u, o) }, depts: ['HK', 'FO'] }, x));
const duty = (d, t, u, type) => add(d, t, u, { col: 'duty', op: 'insert', label: '근무', paths: ['type'], after: { type, name: nm[u], dept: dept[u] } });
// 가키핑: 퇴실 1방(시작 → 끝), 재실 2방, 같은 방 완료를 되돌리고 다시, 불출 1, 시설 업무 1(업무 + 이력이 함께)
duty(D, '09:00:00', 'h1', 'start'); svc(D, '09:10:00', 'h1', 501, 'start', '청소 시작'); svc(D, '09:50:00', 'h1', 501, 'cleaned', '청소 끝·인스펙 대기', { kind: '객실청소' });
svc(D, '10:10:00', 'h1', 502, 'done', '청소 완료', { kind: '재실청소' }, { undone_by: 9999, undone_name: '가키핑' }); svc(D, '10:12:00', 'h1', 502, 'done', '청소 완료', { kind: '재실청소' }); svc(D, '10:40:00', 'h1', 503, 'done', '청소 완료', { kind: '재실청소' });
add(D, '10:50:00', 'h1', { col: 'deliveries', room: 'main-503', paths: ['done'], after: { done: st('h1') }, depts: ['HK', 'FO'] });
add(D, '11:00:00', 'h1', { col: 'tasks', op: 'insert', room: 'main-503', label: '업무 만들기: 환풍기 소음', paths: ['title'], after: { title: '환풍기 소음' }, depts: ['HK', 'FM'] }); add(D, '11:00:01', 'h1', { col: 'taskEvents', op: 'insert', room: 'main-503', label: '업무 이력 추가', paths: ['action'], after: { action: '등록' }, depts: ['HK', 'FM'] });
svc(D, '11:30:00', 'b1', 501, 'done', '청소 완료', { kind: '객실청소' });   // 키핑장의 인스펙 완료 = 청소로 세지 않음
// 가프론트: 입실 2, 정산 60줄(한 번), 3초 사이 불출 두 건(따로)
duty(D, '07:00:00', 'f1', 'start'); svc(D, '10:00:00', 'f1', 301, 'co', '퇴실 완료'); add(D, '10:00:01', 'f1', { tbl: 'public.guest_info', label: '예약자 정보 고침', room: 'main-301', paths: ['co_at'], depts: ['FO'] }); svc(D, '15:00:00', 'f1', 301, 'ci', '입실');
for (let i = 0; i < 60; i++) add(D, `13:00:${String(i % 60).padStart(2, '0')}`, 'f1', { tbl: 'public.settle_results', op: 'insert', label: '정산 결과 추가', depts: ['FO'] });
[701, 702].forEach((n, i) => add(D, `14:00:0${i}`, 'f1', { col: 'deliveries', op: 'insert', room: 'main-' + n, paths: ['items'], after: { items: { water: 1 } }, depts: ['HK', 'FO'] }));
[0, 2].forEach(i => add(D, `14:10:0${i}`, 'f1', { col: 'deliveries', op: 'insert', room: 'main-703', paths: ['items'], after: { items: { water: 1 } }, depts: ['HK', 'FO'] }));
// 야간: 12/1 22:00 ~ 12/2 07:00, 근무 끝 5분 뒤 마무리 1줄, 그 뒤 낮에 1줄(12/2 몫) · 야간안끝: 12/1 23:00 시작만, 12/2 06:00(그 근무) · 14:30(14시간 넘음 → 12/2)
duty(Y, '22:00:00', 'n1', 'start'); svc(Y, '23:30:00', 'n1', 801, 'ci', '입실'); svc(D, '00:40:00', 'n1', 802, 'ci', '입실'); svc(D, '06:10:00', 'n1', 803, 'co', '퇴실 완료'); duty(D, '07:00:00', 'n1', 'end'); add(D, '07:05:00', 'n1', { col: 'handovers', op: 'insert', paths: ['memo'], after: {} }); svc(D, '14:00:00', 'n1', 804, 'co', '퇴실 완료');
duty(Y, '23:00:00', 'n2', 'start'); svc(D, '06:00:00', 'n2', 805, 'co', '퇴실 완료'); svc(D, '14:30:00', 'n2', 806, 'co', '퇴실 완료');
svc(D, '00:30:00', 'f2', 807, 'co', '퇴실 완료');   // 근무 시작 기록 없음 → 날짜대로
['2026-11-30', '2026-11-28'].forEach(d => [1, 2].forEach(i => svc(d, `1${i}:00:00`, 'h1', 600 + i, 'done', '청소 완료', { kind: '재실청소' })));
add(D, '12:00:00', 'm1', { actor_uid: null, actor_kind: 'system', actor_name: null, actor_dept: null, col: 'roomDays' });
const ROWS = raw.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((r, i) => Object.assign(r, { id: i + 1 }));
const BIG = Array.from({ length: 220 }, (_, i) => Object.assign({}, ROWS.find(r => r.actor_uid === 'h1' && r.after.cleaned), { id: i + 1, room: 'main-' + (100 + i), at: new Date(Date.parse(D + 'T08:00:00+09:00') + i * 6e4).toISOString() }));
async function boot(b, auth, o = {}) {
  const ctx0 = o.phone ? await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }) : null;
  if (ctx0) { const seed = JSON.parse(require('fs').readFileSync(process.env.S + '/data/seed.json', 'utf8')); await ctx0.addInitScript(s => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed); }
  const x = await open(b, Object.assign({ role: { HK: 'hk', FM: 'fm', MN: 'mg' }[auth.dept] || 'fo', time: NOW }, ctx0 ? { keep: ctx0 } : {})); x.page.setDefaultTimeout(4000); await setup(x.page, auth, o.rows || ROWS); return x;
}
async function setup(page, auth, rows) {
  if (!(await page.evaluate(() => !!window.OPS_AUDITLOG))) await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/auditlog.js' });
  await page.evaluate(([auth, rows, ppl]) => {
    window.__calls = []; OPS.Auth = Object.assign({ kind: 'personal', uid: 'me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', role: 'staff', allowed: [{ MN: 'MG' }[auth.dept] || auth.dept || 'FO'], lock() {} }, auth);
    const kd = x => new Date(Date.parse(x) + 324e5).toISOString().slice(0, 10), mg = auth.dept === 'MN' ? 'MG' : auth.dept, all = !!(auth.owner || (auth.head && auth.dept === 'FO'));
    const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: async () => ({ data: [] }), maybeSingle: async () => ({ data: null }), then: f => f({ data: [] }) };
    const pq = { select: () => pq, eq: () => pq, order: () => pq, limit: () => pq, in: async () => ({ data: [] }), then: f => { window.__calls.push(['profiles']); return f({ data: ppl.map(([u, n, d, off]) => ({ user_id: u, name: n, active: !off, pending: false, departments: { code: d } })) }); } };
    OPS.SB = { from: t => (t === 'profiles' ? pq : q), rpc: async (fn, a) => { window.__calls.push([fn, a]); const p = (a && a.p) || {};
      if (fn === 'audit_list') { if (auth.kind === 'legacy' || !(auth.owner || auth.head)) return { data: null, error: { code: '42501', message: '못 봄' } };
        return { data: { all, rows: rows.filter(r => (all || r.depts.includes(mg)) && (!p.human || r.actor_kind !== 'system') && (!p.before_id || r.id < p.before_id) && (!p.from || kd(r.at) >= p.from) && (!p.to || kd(r.at) <= p.to) && (!p.uid || r.actor_uid === p.uid) && (!p.col || r.col === p.col)).sort((x, y) => y.id - x.id).slice(0, p.limit || 100) } }; }
      return fn === 'audit_logins' ? { data: { rows: [] } } : { data: null, error: { message: 'x' } }; } };
    if (!document.querySelector('#acctDD .wpop')) { const d = document.createElement('div'); d.id = 'acctDD'; d.innerHTML = '<div class="wpop"><button id="lockBtn">로그아웃</button></div>'; document.body.appendChild(d); }
    const dl = document.getElementById('dlg'); if (dl && dl.open) dl.close();
  }, [auth, rows, PPL]);
  await page.evaluate(() => window.OPS_AUDITLOG.mount()); await page.waitForTimeout(400);
}
const names = p => p.evaluate(() => [...document.querySelectorAll('#auditPanel .as-list .as-p[data-asn]')].map(x => x.dataset.asn));
const pick = async (p, u) => { await shut(p); await p.locator(`#auditPanel [data-asu="${u}"]`).click(); await p.waitForTimeout(250); };
const look = p => p.evaluate(() => { const q = s => [...document.querySelectorAll('#auditPanel ' + s)], o = {}; q('.as-sum>*').forEach(x => { o[x.querySelector('span').textContent] = parseInt(x.querySelector('b').textContent, 10); });
  return { sum: o, tm: q('.as-tm b').map(x => x.textContent), rows: q('.as-tl .as-r').map(x => x.querySelector('time').textContent + ' ' + x.querySelector('.as-s').textContent), nx: q('.as-nx').map(x => x.textContent), ft: (q('.as-ft span')[0] || {}).textContent || '', none: q('.as-none').length, note: /일을 안 했다는 뜻이 아닙니다/.test((document.getElementById('auditPanel') || {}).textContent) }; });
const J = JSON.stringify;
(async () => {
  const b = await chromium.launch(), only = process.env.ONLY || '';
  const jobs = [];
  const job = (n, f) => { if (!only || only === n) jobs.push(f().catch(e => rec(n + ' 돌아가지 않음', false, e.message.slice(0, 900)))); };
  // ① 등급별
  const ALL = PPL.filter(p => !p[3]).map(p => p[1]).sort().join(), of = d => PPL.filter(p => !p[3] && p[2] === d).map(p => p[1]).sort().join();
  for (const [t, a, want] of [['OWNER', { owner: true, dept: 'MN' }, ALL], ['프론트 부서장', { head: true, dept: 'FO' }, ALL], ['키핑 부서장', { head: true, dept: 'HK' }, of('HK')], ['시설 부서장', { head: true, dept: 'FM' }, of('FM')], ['관리 부서장', { head: true, dept: 'MN' }, of('MG')],
    ['책임 매니저만', { lead: true, dept: 'FO' }, null], ['일반 직원', { dept: 'FO' }, null], ['공용 PIN', { kind: 'legacy', dept: 'FO' }, null]]) job('1' + t, async () => {
    const { ctx, page, log } = await boot(b, a), m = await page.evaluate(() => ({ tab: document.querySelectorAll('[data-tab="audit"]').length, btn: document.querySelectorAll('#auditBtn').length, ask: window.__calls.filter(c => c[0] !== 'profiles').length, go: OPS.auditGo ? null : 'no' }));
    if (want === null) { const g = await page.evaluate(() => OPS.auditGo()); rec(`① ${t}: 메뉴 · 단추 없음, 주소로도 안 열림, 서버에 묻지 않음`, !m.tab && !m.btn && !m.ask && g === false && !(await page.locator('#auditPanel').count()), J([m, g])); }
    else { await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(400); const n = (await names(page)).sort().join(); rec(`① ${t}: 메뉴 있음 · 직원 목록 = 볼 수 있는 범위만`, m.tab >= 1 && m.btn === 1 && n === want, J([m, n, want]));
      await page.locator('[data-as="off"]').click().catch(() => {}); const off = (await names(page)).filter(x => /^퇴사/.test(x)).join(); rec(`① ${t}: 쉬는 계정도 범위 안만`, off === ({ OWNER: '퇴사키핑,퇴사프론트', '프론트 부서장': '퇴사키핑,퇴사프론트', '키핑 부서장': '퇴사키핑' }[t] || ''), off); }
    rec(`① ${t}: 화면 오류 없음`, !log.filter(x => /pageerror/.test(x)).length, log.join('|')); await ctx.close();
  });
  job('main', async () => {
    const { ctx, page, log } = await boot(b, { head: true, dept: 'FO' });
    // ② 같은 화면
    const ok = await go(page, 'audit'); await page.waitForTimeout(300); const s1 = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel').length, inView: !!document.querySelector('#view #auditPanel'), sp: !!document.querySelector('body>.sp:not([hidden])'), h1: (document.querySelector('#view .backbar h1') || {}).textContent, grp: [...document.querySelectorAll('#tabs>*')].map(x => x.textContent) }));
    await go(page, 'rooms'); await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(300); const s2 = await page.evaluate(() => ({ n: document.querySelectorAll('#auditPanel').length, inView: !!document.querySelector('#view #auditPanel'), h1: (document.querySelector('#view .backbar h1') || {}).textContent }));
    rec('② 메뉴 = 「내 계정」 단추(같은 상자 하나, 덮는 창 아님)', ok && s1.n === 1 && s1.inView && !s1.sp && s2.n === 1 && s2.inView, J([ok, s1, s2]));
    const gi = s1.grp.indexOf('감사 로그'); rec('② 메뉴 자리 = 「보관함」 묶음 안', gi > s1.grp.indexOf('보관함') && s1.grp.slice(s1.grp.indexOf('보관함'), gi).every(x => x !== '설정'), J(s1.grp));
    // ③ 합계
    await pick(page, 'h1'); let v = await look(page); const n1 = ROWS.filter(r => r.actor_uid === 'h1' && r.at >= new Date(D + 'T00:00+09:00').toISOString()).length;
    rec('③ 키핑: 청소 3실(되돌린 것 빼고 방 수) · 불출 1 · 시설 1(업무 + 이력 = 1) · 나머지 0', J(v.sum) === J({ '청소 끝낸 방': 3, 불출: 1, 업무: 0, 시설: 1, '그 밖': 0 }), J(v.sum));
    rec('③ 저장된 줄 수 = 서버 줄 수, 보이는 줄 = 묶은 수', v.ft.includes(`저장된 줄 ${n1}개`) && v.ft.includes(`${v.rows.length}줄로`) && v.rows.length === n1 - 1, J([v.ft, v.rows.length, n1]));
    rec('③ 오래된 것 → 최신 · 근무 시작 · 근무 중', v.rows[0].startsWith('09:00') && v.rows.slice(-1)[0].startsWith('11:00') && v.tm.join() === '09:00,근무 중,09:00,11:00', J([v.tm, v.rows]));
    await page.locator('[data-ask="clean"]').click(); const v1 = await look(page); rec('③ 합계 칸을 누르면 그 줄만', v1.rows.length === 5 && v1.rows.every(x => /청소/.test(x)), J(v1.rows)); await page.locator('[data-ask="clean"]').click();
    await pick(page, 'b1'); v = await look(page); rec('③ 부서장의 퇴실 방 완료 = 인스펙(청소로 세지 않음)', v.sum['인스펙'] === 1 && v.sum['청소 끝낸 방'] === 0, J(v.sum));
    await pick(page, 'f1'); v = await look(page); rec('③ 프론트: 입실·퇴실 2 · 불출 4(다른 방 · 같은 방 두 번 모두 따로) · 정산 60줄 = 그 밖 1', v.sum['입실·퇴실'] === 2 && v.sum['불출'] === 4 && v.sum['그 밖'] === 1, J([v.sum, v.rows]));
    // ⑥ 되돌리기
    await page.locator('.as-r').nth(1).click(); const u1 = await page.evaluate(() => ({ b: document.querySelectorAll('#auditPanel [data-alundo]').length, t: document.querySelector('.as-ex').textContent })); rec('⑥ 프론트 부서장: 프론트 줄에 [되돌리기] · 함께 저장된 줄 보임', u1.b === 1 && /함께 저장/.test(u1.t), J(u1));
    await pick(page, 'h1'); await page.locator('.as-r').nth(1).click(); const u2 = await page.evaluate(() => ({ b: document.querySelectorAll('#auditPanel [data-alundo]').length, t: document.querySelector('.as-ex').textContent })); rec('⑥ 다른 부서 줄에는 없음(까닭 한 줄)', u2.b === 0 && /키핑 부서장 · OWNER만/.test(u2.t), J(u2));
    // ⑨ 앱이 다시 그려도 그대로
    await page.fill('#asFind', '키핑'); await page.evaluate(() => { window.__c0 = window.__calls.length; window.dispatchEvent(new Event('ops-chat-on')); }); await page.waitForTimeout(500);
    const k = await page.evaluate(() => ({ v: document.getElementById('asFind').value, foc: document.activeElement.id, ex: document.querySelectorAll('.as-ex').length, ask: window.__calls.length - window.__c0, vis: [...document.querySelectorAll('.as-p[data-asn]')].filter(x => !x.hidden).map(x => x.dataset.asn).sort().join() }));
    rec('⑨ 다시 그려도 찾던 이름 · 커서 · 펼친 줄 그대로, 다시 묻지 않음 · 이름 찾기 = 맞는 사람만', k.v === '키핑' && k.foc === 'asFind' && k.ex === 1 && k.ask === 0 && k.vis === '가키핑,나키핑,키핑장', J(k)); await page.fill('#asFind', '');
    // ⑤ 기록 없는 직원 · 7일
    await pick(page, 'h2'); v = await look(page); const l0 = await page.evaluate(() => document.querySelector('[data-asu="h2"] small').textContent); rec('⑤ 기록 없는 직원: "기록 없음" · 안내 한 줄', v.none === 1 && v.note && l0 === '기록 없음', J([v, l0]));
    await pick(page, 'h1'); await page.locator('[data-asq="7"]').click(); await page.waitForTimeout(300); v = await look(page); const w = await page.evaluate(() => [...document.querySelectorAll('.as-wk .as-wd')].map(x => x.innerText.replace(/\s+/g, ' ')));
    const cs = w.reduce((a, x) => a + +((/청소 (\d+)/.exec(x) || [])[1] || 0), 0); rec('⑤ 7일: 7줄 · 청소 합 = 날마다 합(3 + 2 + 2)', w.length === 7 && cs === 7 && v.sum['청소 끝낸 방'] === 7, J([w, v.sum]));
    await page.locator('[data-asday="2026-11-30"]').click(); await page.waitForTimeout(300); v = await look(page); rec('⑤ 날짜를 누르면 그날', v.sum['청소 끝낸 방'] === 2 && v.rows.length === 2, J(v));
    // ④ 야간
    await page.locator('[data-asq="y"]').click(); await page.waitForTimeout(300); await pick(page, 'n1'); v = await look(page); const nl = await page.evaluate(() => document.querySelector('[data-asu="n1"] small').textContent);
    rec('④ 야간: 12/1에 자정 뒤 일까지 한 줄기(7줄 가운데 6줄) · "다음 날" 칸막이 · 근무 끝 = 다음 날 07:00', v.rows.length === 6 && v.nx.length === 1 && v.tm[1] === '다음 날 07:00' && v.sum['입실·퇴실'] === 3 && /다음 날 07:0/.test(nl), J([v, nl]));
    await pick(page, 'n2'); v = await look(page); rec('④ [근무 끝] 안 누름: 14시간까지만 그 근무(2줄)', v.rows.length === 2 && v.tm[1] === '기록 없음', J(v));
    await page.locator('[data-asq="t"]').click(); await page.waitForTimeout(300); v = await look(page); rec('④ 14시간 넘은 일은 그날 몫', v.rows.length === 1 && v.rows[0].startsWith('14:30'), J(v));
    await pick(page, 'n1'); v = await look(page); rec('④ 다음 날 화면에는 겹치지 않음(낮 1줄만)', v.rows.length === 1 && v.rows[0].startsWith('14:00'), J(v));
    await pick(page, 'f2'); v = await look(page); rec('④ 근무 시작 기록이 없으면 날짜대로(00:30 = 12/2)', v.rows.length === 1 && v.rows[0].startsWith('00:30') && v.tm[0] === '기록 없음', J(v));
    // 업무 기록: 사람 목록 전체 · 그대로 넘어감
    await pick(page, 'h1'); await page.locator('[data-as="towork"]').click(); await page.waitForTimeout(400); const wk = await page.evaluate(() => ({ uid: document.querySelector('#alF select[name=uid]').value, n: document.querySelectorAll('#alF select[name=uid] option').length, from: document.querySelector('#alF input[name=from]').value, li: document.querySelectorAll('.al li').length, csv: !!document.querySelector('[data-al="auto"]') }));
    rec('③ 「업무 기록」으로: 같은 사람 · 같은 날, 줄 수 = 저장된 줄 수 · 사람 목록에 기록 없는 직원도', wk.uid === 'h1' && wk.from === D && wk.li === n1 && wk.n === 1 + PPL.filter(p => !p[3]).length, J([wk, n1]));
    rec('화면 오류 없음', !log.filter(x => /pageerror/.test(x)).length, log.join('|'));
    if (process.env.AS_SHOT) { await page.setViewportSize({ width: 1440, height: 900 }); await page.locator('[data-altab="staff"]').click(); await page.waitForTimeout(300); await page.screenshot({ path: process.env.AS_SHOT + '/pc.png' }); await page.locator('[data-asq="7"]').click(); await page.waitForTimeout(300); await page.screenshot({ path: process.env.AS_SHOT + '/pc7.png' }); await page.locator('[data-altab="work"]').click(); await page.waitForTimeout(200); await page.screenshot({ path: process.env.AS_SHOT + '/pcw.png' }); }
    // 새로고침 뒤 그 자리
    await page.locator('[data-altab="staff"]').click(); await page.reload(); await page.waitForTimeout(700); await setup(page, { head: true, dept: 'FO' }, ROWS); await page.waitForTimeout(300); rec('② 새로고침 뒤에도 감사 로그', await page.locator('#view #auditPanel').count() === 1, '없음'); await ctx.close();
  });
  job('big', async () => { const { ctx, page } = await boot(b, { owner: true, dept: 'MN' }, { rows: BIG }); await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(300);
    const t = await page.evaluate(async () => { const n0 = window.__calls.length, t0 = Date.now ? performance.now() : 0; document.querySelector('[data-asu="h1"]').click(); for (let i = 0; i < 50 && !document.querySelector('.as-tl'); i++) await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); return { ms: Math.round(performance.now() - t0), li: document.querySelectorAll('.as-tl .as-r').length, calls: window.__calls.slice(n0).filter(c => c[0] === 'audit_list').length }; });
    const r = await page.evaluate(() => { const o = [], A = OPS_AUDITLOG.state.sf.mine.rows; for (let i = 0; i < 10; i++) { const s = window.__pn ? 0 : 0; OPS_AUDITLOG.staffDays(A); } return A.length; });
    rec('⑦ 하루 220줄: 220줄 모두 · 서버에 최대 4번', t.li === 220 && r === 220 && t.calls <= 4, J([t, r])); console.log('   220줄 고르고 그리기(가짜 서버):', J(t)); await ctx.close(); });
  job('phone', async () => { const { ctx, page, log } = await boot(b, { head: true, dept: 'HK' }, { phone: true }); await page.touchscreen.tap(200, 5); await go(page, 'audit'); await page.waitForTimeout(400);
    const a = await page.evaluate(() => ({ list: !!document.querySelector('.as-list').offsetParent, one: !!(document.querySelector('.as-one') || {}).offsetParent })); await page.locator('[data-asu="h1"]').tap(); await page.waitForTimeout(400);
    const c = await page.evaluate(() => ({ list: !!document.querySelector('.as-list').offsetParent, one: !!document.querySelector('.as-one').offsetParent, over: document.documentElement.scrollWidth - innerWidth, low: [...document.querySelectorAll('#auditPanel button,#auditPanel input')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.5).map(x => x.textContent) }));
    if (process.env.AS_SHOT) await page.screenshot({ path: process.env.AS_SHOT + '/phone.png' });
    rec('⑧ 휴대폰: 목록 → 직원 한 화면씩 · 넘침 0 · 44px', a.list && !a.one && !c.list && c.one && c.over <= 0 && !c.low.length, J([a, c]));
    await page.goBack(); await page.waitForTimeout(400); const d = await page.evaluate(() => ({ list: !!(document.querySelector('.as-list') || {}).offsetParent, tab: !!document.querySelector('#view #auditPanel') })); rec('⑧ 뒤로가기 = 직원 목록(감사 로그 안)', d.list && d.tab, J(d));
    await page.locator('[data-asu="h1"]').tap(); await page.waitForTimeout(300); await page.locator('[data-as="back"]').tap(); await page.waitForTimeout(300); rec('⑧ [‹ 직원 목록]', await page.locator('.as-list').isVisible(), '');
    await page.locator('[data-asq="7"]').first().tap(); await page.locator('[data-asu="h1"]').tap(); await page.waitForTimeout(400); const o7 = await page.evaluate(() => { const t = document.querySelector('.as-one .as-day b'), n = t.nextElementSibling.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(t); const seg = [...document.querySelectorAll('.al-tabs button')].some(x => x.getBoundingClientRect().height > 50); return Math.max(document.documentElement.scrollWidth - innerWidth, r.getBoundingClientRect().right > n.left ? 1 : 0, seg ? 1 : 0); }); if (process.env.AS_SHOT) await page.screenshot({ path: process.env.AS_SHOT + '/phone7.png' }); rec('⑧ 7일도 넘침 · 겹침 0 · 칸 이름 한 줄 · 오류 없음', o7 <= 0 && !log.filter(x => /pageerror/.test(x)).length, o7 + log.join('|')); await ctx.close(); });
  await Promise.all(jobs); await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
