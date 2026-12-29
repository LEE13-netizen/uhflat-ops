// 2026-12-08 시설 조치 상태 3구분(대표 지시 "오늘 조치가능한지 조치했는지 조치 불가한지" · 설계 docs/현장직원-단순화면-설계.md 5-5) — DB 변경 없음
//   시설 업무마다 조치 상태 하나(시설 확인 전 · 오늘 조치 가능 · 조치 불가 · 조치함). 계산 한 곳(fmPlan) → 표시: 업무 줄 · 객실 꼬리표 · 입실 예정 객실 하자 · 야간 기록 수리 칸
//   업무 상태 · 자료는 그대로(보여 줄 때 이름만 읽어 줌). 다른 부서 업무 줄은 그대로. 시험 자료는 지어낸 값(seed)
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const D = '2026-12-02';
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)), c);
// 개인 계정(시설 일반 직원)으로 들어간 것처럼 — ui-fieldsimple-fm.js와 같은 방법
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const login = (page, o) => page.evaluate(o => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FM', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FM'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, o).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const rows = page => page.evaluate(() => [...document.querySelectorAll('.task[data-open]')].map(e => { const T = x => x ? x.textContent.replace(/\s+/g, ' ').trim() : '', st = e.querySelector('.meta .st'); return { title: T(e.querySelector('.t')), st: T(st), plan: st ? st.dataset.plan || '' : '', tip: st ? st.title : '', meta: T(e.querySelector('.meta')) }; }));
const row = (L, title) => L.find(r => r.title.includes(title)) || { st: '없음', meta: '', plan: '' };
(async () => {
  const b = await chromium.launch();
  { // ================= 프론트 · 데스크톱 =================
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' });
    // 「청소 · 재실」 목록에 실제로 나오는 방만 고른다(시험 자료에는 목록에 안 나오는 방도 있다)
    await go(page, 'svc'); await page.waitForTimeout(600);
    // 2026-12-09 프론트 「재실 청소 요청」 목록을 없앰 → 재실 방은 요약 [재실]로 거른 청소표 줄에서
    const shown = (await page.evaluate(() => [...document.querySelectorAll('.sn')].map(e => (e.textContent.match(/\d{3,4}/) || [''])[0]).concat([...document.querySelectorAll('#ctCard tr[data-ctrow]')].map(e => e.dataset.ctrow.split('-')[1])))).concat((await require('./ui-common.js').ctRowsBy(page, 'stay')).map(x => x.no));
    await page.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await page.waitForTimeout(200);
    const info = await page.evaluate(([D, shown]) => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}, ids = Object.keys(r).sort().filter(k => k.startsWith('main-') && shown.includes(k.split('-')[1])), inn = ids.filter(k => /입실/.test(r[k].stay)); return { in: inn.slice(0, 4), stay: ids.find(k => r[k].stay === '연박') }; }, [D, shown]);
    const [A, B, C2, E] = info.in;
    rec('시험 자료: 오늘 입실 방 4개 · 연박 방 1개(본관)', info.in.length === 4 && !!info.stay, info.in.join(' ') + ' · ' + info.stay);
    const before = await page.evaluate(async ([A, B, C2, E, S]) => {
      const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, fm = { role: 'FM', name: '김시설', uid: 'u-m' };
      const no = id => id.split('-')[1], rm = id => ({ room: no(id), building: id.split('-')[0], roomId: id }), cur = id => Object.assign({ id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[id]);
      const mk = (title, id, x) => C.createTask(Object.assign({ kind: 'repair', title, category: '전기/조명', priority: '일반', toDept: 'FM' }, rm(id), x || {}), fo);
      window.__guardRole = 'FO';
      const t1 = await mk('조치상태 확인전', A), t2 = await mk('조치상태 시작함', B), t3 = await mk('조치상태 부품', C2), t4 = await mk('조치상태 끝냄', E), t5 = await mk('조치상태 둘째', C2), t6 = await mk('조치상태 손님', S);
      const hk = await C.createTask(Object.assign({ kind: 'request', title: '다른 부서 업무', toDept: 'HK', priority: '일반' }, rm(S)), fo);
      window.__guardRole = 'FM';
      await C.move(cur(t2.id), '진행 중', fm);
      await C.move(cur(t3.id), '보류', fm, '보류: 부품 대기', { hold: 'part', eta: '2026-12-10' });
      await C.move(cur(t4.id), '진행 중', fm); await C.move(cur(t4.id), '완료 대기', fm, '고침');
      await C.move(cur(t5.id), '진행 중', fm);
      await C.move(cur(t6.id), '보류', fm, '보류: 손님 있음', { hold: 'guest' });
      window.__guardRole = '';
      return { ids: [t1, t2, t3, t4, t5, t6, hk].map(t => t.id), st: [t1, t2, t3, t4, t5, t6, hk].map(t => cur(t.id).status) };
    }, [A, B, C2, E, info.stay]);
    rec('업무 상태 · 자료는 그대로(접수 · 진행 중 · 보류 · 완료 대기) — 조치 상태 칸을 새로 저장하지 않음', before.st.join(',') === '접수,진행 중,보류,완료 대기,진행 중,보류,접수' && !(await col(page, 'tasks')).some(t => 'plan' in t), before.st.join(','));
    await go(page, 'work'); await page.waitForTimeout(500);
    let L = await rows(page);
    const r1 = row(L, '조치상태 확인전'), r2 = row(L, '조치상태 시작함'), r3 = row(L, '조치상태 부품'), r4 = row(L, '조치상태 끝냄'), r6 = row(L, '조치상태 손님'), rh = row(L, '다른 부서 업무');
    rec('① 업무 줄: 접수 → "시설 확인 전"', r1.st === '시설 확인 전' && r1.plan === 'none', r1.meta);
    rec('① 업무 줄: 진행 중 → "✓ 오늘 조치 가능"', r2.st === '✓ 오늘 조치 가능' && r2.plan === 'today', r2.meta);
    rec('① 업무 줄: 보류 → "⛔ 조치 불가" + 이유 · 예정일(부품 대기 · 예정 12/10)', r3.st === '⛔ 조치 불가' && /조치 불가 · 부품 대기 · 예정 12\/10/.test(r3.meta), r3.meta);
    rec('① 업무 줄: 보류(손님 있음 — 예정일 없는 이유) → "⛔ 조치 불가 · 손님 있음"', r6.st === '⛔ 조치 불가' && /조치 불가 · 손님 있음/.test(r6.meta) && !/예정/.test(r6.meta), r6.meta);
    rec('① 업무 줄: 완료 대기 → "✔ 조치함"', r4.st === '✔ 조치함' && r4.plan === 'done', r4.meta);
    rec('① 원래 업무 상태는 그 글자에 대면 보임(title)', r3.tip === '업무 상태: 보류' && r2.tip === '업무 상태: 진행 중', `${r3.tip} | ${r2.tip}`);
    rec('① 다른 부서 업무 줄은 그대로(상태 이름 "접수")', rh.st === '접수' && rh.plan === '', rh.meta);
    rec('① 시설 업무 줄에 나오는 이름은 4개뿐', [r1, r2, r3, r4, r6].every(r => /^(시설 확인 전|✓ 오늘 조치 가능|⛔ 조치 불가|✔ 조치함)$/.test(r.st)), [r1, r2, r3, r4, r6].map(r => r.st).join(' | '));
    // 객실 꼬리표
    await go(page, 'svc'); await page.waitForTimeout(600);
    const all = await page.evaluate(() => [...document.querySelectorAll('#ctCard .fmc')].map(c => c.textContent.replace(/\s+/g, ' ').trim() + '|' + c.dataset.plan));
    rec('② 객실 꼬리표: "수리 중 · 시설 확인 전" · "수리 중 · 오늘 가능" · "수리 중 2 · 조치 불가 · 예정 12/10" · 다 끝낸 방은 "수리 중" 없이 "조치함"만(오늘 입실 방 4개)', ['수리 중 · 시설 확인 전|none', '수리 중 · 오늘 가능|today', '수리 중 2 · 조치 불가 · 예정 12/10|no', '조치함|done'].every(x => all.includes(x)), all.join(' / '));
    rec('② 한 방에 시설 업무가 둘(조치 불가 + 오늘 가능)이면 가장 나쁜 것(조치 불가)을 씀', all.includes('수리 중 2 · 조치 불가 · 예정 12/10|no') && !all.some(x => /^수리 중 2 · 오늘 가능/.test(x)), all.filter(x => /수리 중 2/.test(x)).join(' / '));
    rec('② 색만으로 구분하지 않음: 꼬리표마다 조치 상태 글자가 있음', all.length > 0 && all.every(x => /시설 확인 전|오늘 가능|조치 불가|조치함/.test(x)), `${all.length}개`);
    rec('화면 오류 없음(프론트)', errs(log).length === 0, errs(log).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 시설 일반 직원 · 휴대폰(단순 화면) — 대표 결정 78 · 79 · 80 = 가 =================
    const { ctx, page, log } = await open(b, { role: 'fm', mobile: true, time: D + 'T10:40:00+09:00' });
    const fmv = p => p.evaluate(() => { const T = x => x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; return [...document.querySelectorAll('#fsView .fsrow')].map(r => ({ id: r.dataset.fsrow, plan: r.dataset.plan, t: T(r), st: T(r.querySelector('.fsst')), go: T(r.querySelector('.fsgo')), btns: [...r.querySelectorAll('.fsa .fs2')].map(T), h: Math.round(r.getBoundingClientRect().height), minH: Math.min(...[...r.querySelectorAll('.fsa button')].map(x => Math.round(x.getBoundingClientRect().height))), over: [...r.querySelectorAll('.fsa button')].some(x => x.scrollWidth > x.clientWidth + 1) || r.scrollWidth > r.clientWidth + 1 })); });
    const toastT = async p => (await p.locator('#opsToast.on').textContent().catch(() => '') || '').replace(/\s+/g, ' ').trim();
    const ids = await page.evaluate(async () => {
      const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }; window.__guardRole = 'FO';
      const r = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')['2026-12-02'] || {}).rooms || {}).filter(k => k.startsWith('main-')).sort(), rm = id => ({ room: id.split('-')[1], building: 'main', roomId: id });
      const a = await C.createTask(Object.assign({ kind: 'repair', title: '판단 나중에', category: '수도/배관', priority: '일반', toDept: 'FM' }, rm(r[0])), fo);
      const c = await C.createTask(Object.assign({ kind: 'repair', title: '판단 바로시작', category: '전기/조명', priority: '일반', toDept: 'FM' }, rm(r[1])), fo);
      const x = await C.createTask({ kind: 'repair', title: '판단 위치없음', category: '기타', priority: '일반', toDept: 'FM' }, fo);
      let no = ''; try { await C.setPlan(Object.assign({ id: a.id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[a.id]), fo, 'today'); } catch (e) { no = e.message; }
      window.__guardRole = ''; return { a: a.id, c: c.id, x: x.id, no };
    });
    await login(page, { uid: 'u-m', name: '최시설', title: '시설 기사' }); await noDlg(page);
    rec('④ 프론트 계정으로는 조치 판단을 적지 못함(Core.setPlan 거절)', /조치 판단을 바꿀 수 없습니다/.test(ids.no), ids.no || '거절 안 됨');
    let V = await fmv(page); const rowOf = id => V.find(r => r.id === id) || { btns: [], t: '없음' };
    rec('③ 새 업무 줄: [▶ 시작] 옆 [오늘 가능], 아래 [⛔ 조치 불가] — 「보류」 글자는 없음', rowOf(ids.a).go === '▶ 시작' && rowOf(ids.a).btns.slice(0, 2).join('|') === '오늘 가능|⛔ 조치 불가' && !/보류/.test(rowOf(ids.a).t) && rowOf(ids.a).plan === 'none', `${rowOf(ids.a).go} · ${rowOf(ids.a).btns.join('|')}`);
    rec('③ 줄 높이 150px 이하 · 단추 44px 이상 · 넘침 0(390px) — 단추가 늘어도', V.every(r => r.h <= 150 && r.minH >= 44 && !r.over), V.map(r => `${r.h}px/${r.minH}px${r.over ? '/넘침' : ''}`).join(' '));
    const t0 = JSON.stringify((await col(page, 'tasks')).find(t => t.id === ids.a)), e0 = (await col(page, 'taskEvents')).length;
    await page.click(`[data-fsrow="${ids.a}"] [data-fmact="plan"]`); await page.waitForTimeout(500);
    let toast = await toastT(page), ev = (await col(page, 'taskEvents')).filter(e => e.taskId === ids.a && e.action === '조치 판단'); V = await fmv(page);
    rec('③ [오늘 가능] 1번 → 이력 한 줄(조치 판단 · plan today · 누가 · 언제) · 업무 문서는 그대로 · 입력 칸 0', ev.length === 1 && ev[0].plan === 'today' && !!ev[0].by && !!ev[0].at && ev[0].role === 'FM' && JSON.stringify((await col(page, 'tasks')).find(t => t.id === ids.a)) === t0 && (await col(page, 'taskEvents')).length === e0 + 1, JSON.stringify(ev[0] || {}).slice(0, 160));
    rec('③ 누른 뒤 한 줄: "— 오늘 조치 가능으로 알렸습니다"', /오늘 조치 가능으로 알렸습니다/.test(toast), toast);
    rec('③ 줄에 "✓ 오늘 조치 가능 · 누가 · 시각" · 단추는 [오늘 가능 취소]로 바뀜(되돌리기)', /^✓ 오늘 조치 가능 · 최시설 10:40$/.test(rowOf(ids.a).st) && rowOf(ids.a).btns[0] === '오늘 가능 취소' && rowOf(ids.a).plan === 'today', `${rowOf(ids.a).st} · ${rowOf(ids.a).btns.join('|')}`);
    rec('③ 고른 뒤 줄(상태 글 한 줄이 더 붙음): 높이 190px 이하 · 단추 44px 이상 · 넘침 0', rowOf(ids.a).h <= 190 && rowOf(ids.a).minH >= 44 && !rowOf(ids.a).over, `${rowOf(ids.a).h}px · 단추 ${rowOf(ids.a).minH}px${rowOf(ids.a).over ? ' · 넘침' : ''}`);
    { const f = await open(b, { role: 'fo', time: D + 'T10:41:00+09:00', keep: ctx }); await go(f.page, 'work'); await f.page.waitForTimeout(500); const r = row(await rows(f.page), '판단 나중에');
      rec('③ 프론트 업무 줄에 바로 "✓ 오늘 조치 가능"(시설이 시작하기 전인데도)', r.st === '✓ 오늘 조치 가능' && r.tip === '업무 상태: 접수', r.meta); await f.page.close(); }
    await page.click(`[data-fsrow="${ids.a}"] [data-fmact="planoff"]`); await page.waitForTimeout(500);
    toast = await toastT(page); ev = (await col(page, 'taskEvents')).filter(e => e.taskId === ids.a && e.action === '조치 판단'); V = await fmv(page);
    rec('③ [오늘 가능 취소] → 취소도 이력에 남고(지우지 않음) 줄은 「시설 확인 전」으로', ev.length === 2 && ev.some(e => e.plan === '') && /취소했습니다/.test(toast) && rowOf(ids.a).plan === 'none' && rowOf(ids.a).btns[0] === '오늘 가능', `${ev.length}줄 · ${toast}`);
    await page.click(`[data-fsrow="${ids.a}"] [data-fmact="plan"]`); await page.waitForTimeout(400);
    await page.click(`[data-fsrow="${ids.c}"] [data-fmact="start"]`); await page.waitForTimeout(500); V = await fmv(page);
    rec('③ [▶ 시작]은 따로 누르지 않아도 「오늘 조치 가능」(추가 누름 0) · 시작한 줄에는 [오늘 가능] 단추 없음', rowOf(ids.c).plan === 'today' && rowOf(ids.c).go === '✔ 완료 보고' && !rowOf(ids.c).btns.includes('오늘 가능'), `${rowOf(ids.c).go} · ${rowOf(ids.c).btns.join('|')}`);
    // 조치 불가(= 지금의 보류) — 이름만 바뀜
    await page.click(`[data-fsrow="${ids.x}"] [data-fmopen="hold"]`); await page.waitForTimeout(400);
    const dl = await page.evaluate(() => document.getElementById('dlgBody').textContent.replace(/\s+/g, ' ').trim());
    rec('③ [⛔ 조치 불가] 창: 제목 "⛔ 조치 불가" · 이유 그림 4개 그대로 · 「보류」 글자 없음', /^×?\s*⛔ 조치 불가/.test(dl) && /부품 대기/.test(dl) && /외부 업체/.test(dl) && /손님 있음/.test(dl) && /다음 근무/.test(dl) && !/보류/.test(dl), dl.slice(0, 90));
    await page.click('#dlgBody [data-fmpick="hold"][data-code="next"]'); await page.waitForTimeout(500);
    toast = await toastT(page); V = await fmv(page); const tx = (await col(page, 'tasks')).find(t => t.id === ids.x);
    rec('③ 이유 1번 → 저장되는 업무 상태는 그대로 "보류"(자료 안 바뀜) · 줄과 안내는 "조치 불가 · 다음 근무"', tx.status === '보류' && /^⛔ 조치 불가 · ⏰ 다음 근무/.test(rowOf(ids.x).st) && /조치 불가 · 다음 근무/.test(toast) && !/보류/.test(rowOf(ids.x).t + toast), `${tx.status} · ${rowOf(ids.x).st} · ${toast}`);
    // 영어 표시
    await page.click('[data-fslang]'); await page.waitForTimeout(500);
    const ko = await page.evaluate(() => { const out = []; const w = document.createTreeWalker(document.querySelector('#fsView .fslist'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.parentElement.closest('[data-noi18n]')) continue; if (/[가-힣]/.test(n.nodeValue)) out.push(n.nodeValue.trim()); } return out; });
    rec('③ 영문 표시: 시설 줄에 한글이 남지 않음(사람이 쓴 글 · 이름 제외)', ko.length === 0, ko.slice(0, 4).join(' | ') || '없음');
    await page.click('[data-fslang]'); await page.waitForTimeout(300);
    rec('화면 오류 없음(시설 휴대폰)', errs(log).length === 0, errs(log).join(' | ') || '없음');
    await page.close();
    // ----- 다음 날: "오늘"은 그날만(대표 결정 80) -----
    const n = await open(b, { role: 'fm', mobile: true, time: '2026-12-03T09:00:00+09:00', keep: ctx }); await login(n.page, { uid: 'u-m', name: '최시설', title: '시설 기사' }); await noDlg(n.page);
    V = await fmv(n.page);
    rec('⑤ 다음 날: 어제 [오늘 가능]을 누른 업무는 「시설 확인 전」으로 돌아가고 줄에 "어제 \'오늘 조치 가능\' → 넘김" · [오늘 가능] 단추가 다시 나옴', rowOf(ids.a).plan === 'none carry' && /어제 '오늘 조치 가능' → 넘김/.test(rowOf(ids.a).st) && rowOf(ids.a).btns[0] === '오늘 가능', `${rowOf(ids.a).plan} · ${rowOf(ids.a).st}`);
    rec('⑤ 다음 날: 어제 시작해 진행 중인 업무는 「오늘 조치 가능」 그대로 + "어제 시작"(안 한 일처럼 보이지 않음) · 큰 단추는 그대로 [✔ 완료 보고] · 넘긴 것 · 오래 끄는 것이 목록 위쪽', rowOf(ids.c).plan === 'today since' && /^어제 시작$/.test(rowOf(ids.c).st) && rowOf(ids.c).go === '✔ 완료 보고' && V.slice(0, 2).map(r => r.id).sort().join() === [ids.a, ids.c].sort().join(), `${rowOf(ids.c).plan} · ${rowOf(ids.c).st} · ${V.map(r => r.plan).join(' | ')}`);
    const evAll = await col(n.page, 'taskEvents'), tc = (await col(n.page, 'tasks')).find(x => x.id === ids.c);
    rec('⑤ 날이 바뀌어도 기록은 그대로: 어제의 시작 · 조치 판단 이력이 남아 있고 업무 상태 · 시작 시각도 그대로', evAll.some(e => e.taskId === ids.c && e.to === '진행 중') && evAll.filter(e => e.taskId === ids.a && e.action === '조치 판단').length === 3 && tc.status === '진행 중' && !!tc.startedAt, `이력 ${evAll.length}줄 · ${tc.status}`);
    const f2 = await open(b, { role: 'fo', time: '2026-12-03T09:01:00+09:00', keep: ctx }); await go(f2.page, 'work'); await f2.page.waitForTimeout(500);
    const r2 = row(await rows(f2.page), '판단 나중에');
    rec('⑤ 다음 날 프론트 업무 줄: "시설 확인 전 · 어제 \'오늘 조치 가능\' → 넘김"(어제의 약속이 초록으로 남지 않음)', r2.st === '시설 확인 전' && /시설 확인 전 · 어제 '오늘 조치 가능' → 넘김/.test(r2.meta), r2.meta);
    const r3 = row(await rows(f2.page), '판단 바로시작');
    rec('⑤ 다음 날 프론트 업무 줄: 진행 중인 업무는 "✓ 오늘 조치 가능 · 어제 시작"', r3.st === '✓ 오늘 조치 가능' && /오늘 조치 가능 · 어제 시작/.test(r3.meta), r3.meta);
    await n.page.click(`[data-fsrow="${ids.a}"] [data-fmact="plan"]`); await n.page.waitForTimeout(500); V = await fmv(n.page);
    rec('⑤ 다시 [오늘 가능] 1번 → 오늘 날짜로 「오늘 조치 가능」', rowOf(ids.a).plan === 'today' && /^✓ 오늘 조치 가능/.test(rowOf(ids.a).st), rowOf(ids.a).st);
    rec('화면 오류 없음(다음 날)', errs(n.log).length === 0 && errs(f2.log).length === 0, errs(n.log).concat(errs(f2.log)).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 시설(전체 화면 · 부서장급) — 남은 옛 이름(대표 결정 79) =================
    const { ctx, page, log } = await open(b, { role: 'fm', time: D + 'T11:00:00+09:00' });
    const ids = await page.evaluate(async () => { const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, fm = { role: 'FM', name: '김시설', uid: 'u-m' }; window.__guardRole = 'FO';
      const a = await C.createTask({ kind: 'repair', title: '전체화면 이름 확인', category: '기타', priority: '일반', toDept: 'FM' }, fo), h = await C.createTask({ kind: 'repair', title: '전체화면 불가', category: '기타', priority: '일반', toDept: 'FM' }, fo);
      window.__guardRole = 'FM'; await C.move(Object.assign({ id: h.id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[h.id]), '보류', fm, '보류: 다음 근무', { hold: 'next' }); window.__guardRole = ''; return { a: a.id, h: h.id }; });
    await go(page, 'work'); await page.waitForTimeout(500);
    const chips = await page.evaluate(() => [...document.querySelectorAll('#chips [data-filter]')].map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    rec('⑥ 시설 「업무」 화면의 상태 거르기: "보류"가 아니라 "조치 불가"', chips.some(c => /^조치 불가( \d+)?$/.test(c)) && !chips.some(c => /보류/.test(c)), chips.join(' | '));
    await page.click(`.task[data-open="${ids.a}"]`); await page.waitForTimeout(500);
    const d1 = await page.evaluate(() => ({ acts: [...document.querySelectorAll('#dlgBody .acts [data-act]')].map(e => e.textContent.trim()), meta: (document.querySelector('#dlgBody .meta') || {}).textContent || '' }));
    rec('⑥ 시설 업무 상세 창: 단추 이름 [조치 불가](「보류」 없음) · 상태 자리에 "시설 확인 전"', d1.acts.includes('조치 불가') && !d1.acts.includes('보류') && /시설 확인 전/.test(d1.meta) && !/접수/.test(d1.meta.split('등록')[0]), `${d1.acts.join('|')} · ${d1.meta.replace(/\s+/g, ' ').slice(0, 60)}`);
    await page.click('#dlgBody .acts [data-act="보류"]'); await page.waitForTimeout(400);
    const d2 = await page.evaluate(() => document.getElementById('dlgBody').textContent.replace(/\s+/g, ' ').trim());
    rec('⑥ [조치 불가] → 이유 고르는 창(제목 "⛔ 조치 불가")', /⛔ 조치 불가/.test(d2) && /부품 대기/.test(d2) && !/보류/.test(d2), d2.slice(0, 60));
    await page.evaluate(() => document.getElementById('dlg').close());
    await page.click('#chips [data-filter="hold"]'); await page.waitForTimeout(400);
    const hl = await page.evaluate(() => ({ h2: [...document.querySelectorAll('main h2, #view h2, h2')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(x => /조치 불가|보류/.test(x)), rows: [...document.querySelectorAll('.task[data-open] .meta .st')].map(e => e.textContent.trim()) }));
    rec('⑥ 거른 목록: 제목 "조치 불가" · 줄마다 "⛔ 조치 불가" — 한 화면에 「보류」 글자 없음', hl.h2.some(x => /^조치 불가/.test(x)) && !hl.h2.some(x => /보류/.test(x)) && hl.rows.length > 0 && hl.rows.every(x => x === '⛔ 조치 불가'), `${hl.h2.join(' | ')} · ${hl.rows.join(',')}`);
    rec('화면 오류 없음(시설 전체 화면)', errs(log).length === 0, errs(log).join(' | ') || '없음');
    await ctx.close();
  }
  { // 다른 부서(키핑) 화면의 거르기 단추는 그대로 「보류」
    const { ctx, page } = await open(b, { role: 'hk', time: D + 'T11:00:00+09:00' });
    await go(page, 'work'); await page.waitForTimeout(500);
    const chips = await page.evaluate(() => [...document.querySelectorAll('#chips [data-filter]')].map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    rec('⑥ 다른 부서(키핑) 화면의 거르기 단추는 그대로 "보류"', chips.some(c => /^보류( \d+)?$/.test(c)) && !chips.some(c => /조치 불가/.test(c)), chips.join(' | '));
    await ctx.close();
  }
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`결과: ${ok === R.length ? '통과' : '실패'} (${ok}/${R.length})`); process.exit(ok === R.length ? 0 : 1);
})();
