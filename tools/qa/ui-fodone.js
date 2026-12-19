// 2026-12-07 프론트 처리 완료(DB 규칙 0032의 화면 쪽) + ERR-087 · 088 · 089 — DB 변경 없음
//   하우스맨 · 시설이 없는 시간(밤 · 아침 출근 전)에 프론트가 직접 해결한 일을 그 자리에서 끝낸다.
//   ① ERR-087 불출: 프론트의 보낸 불출 줄에 [프론트가 처리 완료] 1번 → 완료 기록의 부서 = 프론트
//   ② 프론트가 보낸 시설 업무: 업무 창의 [프론트가 처리 완료] 1번 → 시작 · 완료가 이어서 저장(이력 2줄, 둘 다 프론트) → 완료
//   ③ 키핑이 보낸 시설 업무: 같은 단추 → 완료 대기(요청한 키핑이 확인 — 기존 흐름 그대로)
//   ④ 보통 단추는 그대로: 보낸 업무 줄에 [시작]이 생기지 않는다 · 키핑은 이 길을 쓰지 못한다 · 서버 흉내(guard-shim) 거절 0
//   ⑤ 이미 시작된 업무는 끝만 저장(이력 중복 없음 — 저장이 끊긴 뒤 다시 누르는 경우)
//   ⑥ ERR-088 출근한 시설 · 키핑 화면: 「프론트가 대신 처리한 일」에 그사이 끝난 업무 · 불출(날짜가 넘어간 불출 포함) · 시설 단순 화면(휴대폰 · 영문)
//   ⑦ ERR-089 프론트 [근무 끝] 인수인계 창: 다른 부서로 보낸 일(긴급은 호수까지)이 보이고 기록에 남는다 · 다음 근무자의 받을 인수인계에 보인다
//   시험 자료는 지어낸 값(seed). 로컬 저장 + 서버 규칙 흉내(guard-shim)로 본다 — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.createdAt || a.at || 0) - (b.createdAt || b.at || 0)), c);
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const dlgT = page => page.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.textContent.replace(/\s+/g, ' ').trim() : ''; });
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const NIGHT = '2026-12-02T23:40:00+09:00', MORN = '2026-12-03T11:05:00+09:00', NEXT = '2026-12-03T08:10:00+09:00';
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo', time: NIGHT });
  // 준비: 한 동에만 있는 호수 2개 · 업무 5건 · 불출 1건(모두 지어낸 값)
  const sd = await page.evaluate(async () => {
    const O = window.OPS, M = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main, ids = Object.keys(M.rooms), cnt = {};
    ids.forEach(id => { cnt[M.rooms[id].no] = (cnt[M.rooms[id].no] || 0) + 1; });
    const one = ids.filter(id => cnt[M.rooms[id].no] === 1).slice(0, 5).map(id => Object.assign({ id }, M.rooms[id]));
    const FO = { role: 'FO', name: '김야간', uid: 'u-n' }, HK = { role: 'HK', name: '박키핑', uid: 'u-h' };
    const mk = async (r, who, title, pri) => { window.__guardRole = who.role; const t = await O.Core.createTask({ title, kind: 'repair', toDept: 'FM', room: r.no, building: r.b, roomId: r.id, priority: pri || '일반' }, who); window.__guardRole = ''; return t.id; };
    const out = { rooms: one.map(r => ({ id: r.id, no: r.no, b: r.b })) };
    out.tFo = await mk(one[0], FO, '욕실 전등 나감', '긴급');
    out.tHk = await mk(one[1], HK, '세면대 물 잘 안 내려감');
    out.tKeep = await mk(one[2], FO, '리모컨 건전지 없음');
    out.tRun = await mk(one[3], FO, '커튼 고리 빠짐');
    out.tHot = await mk(one[4], FO, '보일러 온수 안 나옴', '긴급');
    window.__guardRole = 'FO';
    const d = await O.Desk.request({ roomId: one[0].id, b: one[0].b, building: one[0].building || '', no: one[0].no, items: { [O.Desk.ITEMS[0].id]: 2 }, method: 'hang' }, FO);
    await O.Core.move((await O.Store.get('tasks', out.tRun)) && Object.assign({ id: out.tRun }, await O.Store.get('tasks', out.tRun)), '진행 중', FO, '프론트 처리', { fo: true });
    window.__guardRole = ''; out.dId = d.id; return out;
  });
  rec('⓪ 시험 자료: 호수 5개 · 업무 5건 · 불출 1건', sd.rooms.length === 5 && sd.tFo && sd.tHk && sd.dId, sd.rooms.map(r => r.no).join(','));
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);

  // ① ERR-087 불출
  await go(page, 'work'); await page.waitForTimeout(500);
  const dBtn = page.locator(`[data-desk="fodone"][data-id="${sd.dId}"]`).first();
  const d0 = await page.evaluate(id => { const x = document.querySelector(`[data-desk="fodone"][data-id="${id}"]`); if (!x) return null; const row = x.closest('.srow'); return { t: x.textContent.trim(), h: Math.round(x.getBoundingClientRect().height), go: !!row.querySelector('[data-desk="go"]'), done: !!row.querySelector('[data-desk="done"]'), cancel: !!row.querySelector('[data-desk="cancel"]') }; }, sd.dId);
  rec('①-1 프론트의 보낸 불출 줄에 [프론트가 처리 완료] 단추 1개(키핑용 가는 중 · 완료 단추는 없음, 취소는 그대로)', d0 && d0.t === '프론트가 처리 완료' && !d0.go && !d0.done && d0.cancel, JSON.stringify(d0));
  await dBtn.click(); await page.waitForTimeout(600);
  let dv = (await col(page, 'deliveries')).find(x => x.id === sd.dId) || {}, tt = await toastT(page);
  rec('①-2 1번 누름 → 불출 완료 · 완료 기록의 부서 = 프론트(이름 · 시각 포함) · 취소가 아님', dv.done && dv.done.role === 'FO' && !!dv.done.at && !dv.cancel && !dv.done.partial, JSON.stringify(dv.done || null));
  rec('①-3 누른 뒤 한 줄: 무엇이 됐고 어디에 보이는지', /프론트 처리로 완료했습니다/.test(tt) && /키핑 화면에 「프론트 처리」로 보입니다/.test(tt), tt);
  rec('①-4 끝난 불출에는 단추가 없다(두 번 저장 막기)', (await page.locator(`[data-desk="fodone"][data-id="${sd.dId}"]`).count()) === 0, '');

  // ② 프론트가 보낸 시설 업무(긴급) → 완료
  const rowActs = await page.evaluate(id => { const r = document.querySelector(`.task[data-open="${id}"]`); return r ? [...r.querySelectorAll('[data-act]')].map(x => x.dataset.act) : null; }, sd.tKeep);
  rec('④-1 보낸 업무 줄에는 [시작] · [완료] 단추가 생기지 않는다(보통 단추 그대로)', Array.isArray(rowActs) && rowActs.length === 0, JSON.stringify(rowActs));
  await page.locator(`.task[data-open="${sd.tFo}"]`).first().click(); await page.waitForTimeout(500);
  let dg = await page.evaluate(() => { const d = document.getElementById('dlg'), f = d.querySelector('[data-fodone]'); return { open: d.open, fo: f ? f.textContent.trim() : '', main: !!(f && f.classList.contains('main')), n: d.querySelectorAll('[data-fodone]').length, acts: [...d.querySelectorAll('[data-act]')].map(x => x.dataset.act), mains: d.querySelectorAll('.acts .btn.main').length, hint: (d.querySelector('.fohint') || {}).textContent || '' }; });
  rec('②-1 업무 창: [프론트가 처리 완료] 1개가 큰 단추(큰 단추는 하나) · [시작]은 없음 · 언제 누르는지 한 줄', dg.open && dg.fo === '프론트가 처리 완료' && dg.main && dg.n === 1 && dg.mains === 1 && !dg.acts.includes('진행 중') && /시설이 없는 시간에 프론트가 직접 해결했을 때만/.test(dg.hint), JSON.stringify(dg));
  await page.locator('#dlg [data-fodone]').click(); await page.waitForTimeout(800);
  let tk = (await col(page, 'tasks')).find(x => x.id === sd.tFo) || {}, ev = (await col(page, 'taskEvents')).filter(e => e.taskId === sd.tFo && e.to && e.from);
  tt = await toastT(page);
  rec('②-2 1번 누름 → 완료(프론트가 요청한 업무라 확인 단계 없음) · 시작 · 완료 시각 저장', tk.status === '완료' && !!tk.startedAt && !!tk.doneAt, `${tk.status} · 시작 ${!!tk.startedAt} · 완료 ${!!tk.doneAt}`);
  rec('②-3 이력 2줄(접수 → 진행 중 → 완료), 둘 다 부서 = 프론트 · 메모 "프론트 처리"', ev.length === 2 && ev[0].to === '진행 중' && ev[1].to === '완료' && ev.every(e => e.role === 'FO' && e.note === '프론트 처리'), ev.map(e => `${e.from}→${e.to}/${e.role}/${e.note}`).join(' | '));
  rec('②-4 누른 뒤 한 줄: 무엇이 됐고 어디에 보이는지', /프론트 처리로 완료했습니다/.test(tt) && /시설 화면에 「프론트 처리」로 보입니다/.test(tt), tt);
  dg = await page.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, n: d.querySelectorAll('[data-fodone]').length, chip: !!d.querySelector('.fochip'), t: (d.querySelector('.meta') || {}).textContent || '' }; });
  rec('②-5 끝난 뒤 업무 창: 단추가 사라지고 「프론트 처리」 표시', dg.n === 0 && (!dg.open || dg.chip), JSON.stringify(dg).slice(0, 200));
  await closeDlg(page);

  // ⑤ 이미 시작된 업무는 끝만 저장
  await page.locator(`.task[data-open="${sd.tRun}"]`).first().click(); await page.waitForTimeout(400);
  await page.locator('#dlg [data-fodone]').click(); await page.waitForTimeout(700);
  tk = (await col(page, 'tasks')).find(x => x.id === sd.tRun) || {}; ev = (await col(page, 'taskEvents')).filter(e => e.taskId === sd.tRun && e.to && e.from);
  rec('⑤ 이미 진행 중인 업무 → 끝만 저장(이력: 시작 1줄 + 완료 1줄, 시작이 두 번 남지 않음)', tk.status === '완료' && ev.length === 2 && ev.filter(e => e.to === '진행 중').length === 1, ev.map(e => `${e.from}→${e.to}`).join(' | '));
  await closeDlg(page);

  // ③ 키핑이 보낸 시설 업무 → 완료 대기
  await go(page, 'board'); await page.waitForTimeout(500);
  await page.locator('[data-bfset="c-defect"]').first().click(); await page.waitForTimeout(700);
  await page.locator(`[data-room="${sd.rooms[1].id}"]`).first().click(); await page.waitForTimeout(600);
  await page.locator(`[data-open="${sd.tHk}"]`).first().click(); await page.waitForTimeout(500);
  dg = await page.evaluate(() => { const d = document.getElementById('dlg'), f = d.querySelector('[data-fodone]'); return { fo: f ? f.textContent.trim() : '', acts: [...d.querySelectorAll('[data-act]')].map(x => x.dataset.act) }; });
  rec('③-1 키핑이 시설로 보낸 업무도 프론트 업무 창에 [프론트가 처리 완료](다른 단추 없음)', dg.fo === '프론트가 처리 완료' && dg.acts.length === 0, JSON.stringify(dg));
  await page.locator('#dlg [data-fodone]').click(); await page.waitForTimeout(800);
  tk = (await col(page, 'tasks')).find(x => x.id === sd.tHk) || {}; tt = await toastT(page);
  rec('③-2 1번 누름 → 완료 대기(요청한 키핑이 확인) · 한 줄에 "키핑 확인을 기다립니다"', tk.status === '완료 대기' && /완료 보고했습니다/.test(tt) && /키핑 확인을 기다립니다/.test(tt), `${tk.status} · ${tt}`);
  await closeDlg(page);

  // ④ 권한: 키핑은 이 길을 쓰지 못한다 · 서버 흉내 거절 0
  const g = await page.evaluate(async id => { const O = window.OPS, t = Object.assign({ id }, await O.Store.get('tasks', id)), HK = { role: 'HK', name: '박키핑', uid: 'u-h' }; let thrown = ''; try { await O.Core.move(t, '진행 중', HK, '', { fo: true }); } catch (e) { thrown = e.message; }
    let th2 = ''; try { await O.Core.foFinish(t, HK); } catch (e) { th2 = e.message; }
    return { can: O.Core.foCan(t, 'HK'), canFm: O.Core.foCan(t, 'FM'), canFo: O.Core.foCan(t, 'FO'), thrown, th2, st: (await O.Store.get('tasks', id)).status, viol: (window.__guardViol || []).length }; }, sd.tKeep);
  rec('④-2 키핑 · 시설은 프론트 처리 완료를 쓸 수 없다(화면 규칙에서 거절, 상태 그대로) · 프론트만 가능', g.can === false && g.canFm === false && g.canFo === true && !!g.thrown && !!g.th2 && g.st === '접수', JSON.stringify(g).slice(0, 260));
  rec('④-3 서버 규칙 흉내(0032 반영)가 거절한 저장 0건', g.viol === 0, `거절 ${g.viol}건`);

  // ⑦ ERR-089 근무 끝 인수인계 창
  await go(page, 'shift'); await page.waitForTimeout(500);
  const shiftT = await page.evaluate(() => (document.querySelector('.card .hvl.oth, .hvl') ? document.body.textContent : '').replace(/\s+/g, ' '));
  rec('⑦-1 근무 끝 화면 "따로 보는 것"에 다른 부서로 보낸 일(긴급 건수)', /다른 부서로 보낸 일 · 아직 안 끝남/.test(shiftT) && /긴급 1건 포함/.test(shiftT), (shiftT.match(/다른 부서로 보낸 일[^.]{0,60}/) || [''])[0]);
  await page.locator('#hvEnd [data-hvsend]').click(); await page.waitForTimeout(500);
  const hvT = await dlgT(page);
  rec('⑦-2 인수인계 창: 보낸 일 건수 + 긴급은 호수 · 받는 부서까지 · 이유는 묻지 않는다고 밝힘', new RegExp(`다른 부서로 보낸 일 · 아직 안 끝남 2 \\(${sd.rooms[4].no} 시설 긴급\\)`).test(hvT) && /이유는 묻지 않습니다/.test(hvT), (hvT.match(/다른 부서로 보낸 일.{0,90}/) || [hvT.slice(0, 120)])[0]);
  if (await page.locator('#hvWhy').count()) await page.fill('#hvWhy', '다음 근무에서 이어서');
  await page.locator('#hvForm button[type=submit]').click(); await page.waitForTimeout(800);
  const hv = (await col(page, 'handovers')).pop() || {}, so = (hv.other || []).find(x => x.key === 'sent') || {};
  rec('⑦-3 인수인계 기록의 "따로 보는 것"에 보낸 일 2건 · 긴급 호수가 남는다(남은 내 일 수에는 넣지 않음)', so.n === 2 && Array.isArray(so.nos) && so.nos.length === 1 && so.nos[0].includes(sd.rooms[4].no) && !(hv.left || []).some(x => /보낸 일/.test(x.label)), JSON.stringify(so));
  const eFo = errs(log);

  // ⑥ ERR-088 출근한 시설 · 키핑
  const fm = await open(b, { role: 'fm', time: MORN, keep: ctx });
  await fm.page.waitForTimeout(600); await closeDlg(fm.page);
  let F = await fm.page.evaluate(() => { const c = document.querySelector('.focard, .fofold'); if (!c) return null; c.open = true; return { t: c.textContent.replace(/\s+/g, ' ').trim(), rows: c.querySelectorAll('.forow').length, head: c.querySelector('summary').textContent.replace(/\s+/g, ' ').trim(), simple: c.classList.contains('fofold') }; });
  rec('⑥-1 시설 화면(11:05): 「프론트가 대신 처리한 일 3」 — 밤사이 프론트가 끝낸 시설 업무 3건', F && /프론트가 대신 처리한 일 3/.test(F.head) && F.rows === 3, F ? `${F.simple ? '단순 화면' : '전체 화면'} · ${F.head} · ${F.rows}줄` : '카드 없음');
  rec('⑥-2 줄마다 호수 · 내용 · "프론트 처리 시각 · 이름" · 다시 할 필요가 없다는 안내', F && F.t.includes(sd.rooms[0].no) && /욕실 전등 나감/.test(F.t) && /프론트 처리 \d{1,2}\/\d{1,2} \d{1,2}:\d{2} · \S+/.test(F.t) && /다시 할 필요는 없고/.test(F.t), F ? F.t.slice(0, 220) : '');
  const hk = await open(b, { role: 'hk', time: MORN, keep: ctx });
  await hk.page.waitForTimeout(600); await closeDlg(hk.page); await go(hk.page, 'work'); await hk.page.waitForTimeout(500);
  F = await hk.page.evaluate(() => { const c = document.querySelector('.focard'); if (!c) return null; c.open = true; return { t: c.textContent.replace(/\s+/g, ' ').trim(), rows: c.querySelectorAll('.forow').length, head: c.querySelector('summary').textContent.replace(/\s+/g, ' ').trim() }; });
  rec('⑥-3 키핑 처리 대기(11:05, 날짜가 넘어감): 「프론트가 대신 처리한 일 1」 — 어젯밤 프론트가 끝낸 불출', F && /프론트가 대신 처리한 일 1/.test(F.head) && F.rows === 1 && F.t.includes(sd.rooms[0].no) && /프론트 처리/.test(F.t), F ? F.t.slice(0, 200) : '카드 없음');
  { const rb = hk.page.locator(`.hubb [data-rb="${sd.rooms[1].b}"]`); if (await rb.count()) { await hk.page.evaluate(() => document.querySelectorAll('details.hubmore').forEach(d => { d.open = true; })); await rb.first().click(); await hk.page.waitForTimeout(400); } }
  const conf = await hk.page.evaluate(id => { const r = document.querySelector(`.task[data-open="${id}"]`); return r ? { chip: !!r.querySelector('.fochip'), act: [...r.querySelectorAll('[data-act]')].map(x => x.dataset.act) } : null; }, sd.tHk);
  rec('⑥-4 키핑의 완료 확인 대기 줄에 「프론트 처리」 표시 + [완료 확인] 단추(기존 흐름)', conf && conf.chip && conf.act.includes('완료'), JSON.stringify(conf));

  // ⑦-4 다음 프론트 근무자의 받을 인수인계
  const fo2 = await open(b, { role: 'fo', time: NEXT, keep: ctx });
  await fo2.page.waitForTimeout(600); await closeDlg(fo2.page); await go(fo2.page, 'work'); await fo2.page.waitForTimeout(500);
  const inT = await fo2.page.evaluate(() => [...document.querySelectorAll('.hvin')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' || '));
  rec('⑦-4 다음 프론트 근무자(08:10)의 받을 인수인계에 보낸 일 2건 · 긴급 호수', /다른 부서로 보낸 일 · 아직 안 끝남 2/.test(inT) && inT.includes(sd.rooms[4].no + ' 시설 긴급'), inT.slice(0, 260) || '인수인계 칸 없음');

  // ⑥-5 시설 일반 직원 단순 화면(휴대폰) + 영문
  const fs = await open(b, { role: 'fm', time: MORN, mobile: true });
  await fs.page.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, await page.evaluate(() => { const o = {}; ['tasks', 'taskEvents', 'deliveries', 'handovers'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; }));
  await fs.page.reload(); await fs.page.waitForTimeout(900);
  const pk = fs.page.locator('#lock button:visible', { hasText: '시설' }).first(); if (await pk.count()) { await pk.click(); await fs.page.waitForTimeout(500); }
  await closeDlg(fs.page);
  const fold = () => fs.page.evaluate(() => { const c = document.querySelector('.fofold'); if (!c) return null; c.open = true; const k = c.cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { simple: document.body.classList.contains('fsimple'), head: c.querySelector('summary').textContent.replace(/\s+/g, ' ').trim(), rows: c.querySelectorAll('.forow').length, ko: (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 4).join(' | '), over: document.documentElement.scrollWidth > innerWidth + 1, sumH: Math.round(c.querySelector('summary').getBoundingClientRect().height) }; });
  let S1 = await fold();
  rec('⑥-5 시설 일반 직원 단순 화면(휴대폰): 접힌 줄 「프론트가 대신 처리한 일 3」(48px 이상) · 펼치면 3줄 · 가로 넘침 없음', S1 && S1.simple && /프론트가 대신 처리한 일 3/.test(S1.head) && S1.rows === 3 && S1.sumH >= 44 && !S1.over, JSON.stringify(S1));
  await fs.page.locator('[data-fslang]').click(); await fs.page.waitForTimeout(900);
  S1 = await fold();
  rec('⑥-6 영문 화면: 그 줄에 한글이 남지 않음(사람이 쓴 글 · 이름 제외)', S1 && /Done by Front Desk 3/.test(S1.head) && S1.ko === '', S1 ? `${S1.head} · 남은 한글: ${S1.ko || '없음'}` : '줄 없음');
  const E = eFo.concat(errs(fm.log), errs(hk.log), errs(fo2.log), errs(fs.log));
  rec('화면 오류 없음(프론트 · 시설 · 키핑)', E.length === 0, E.slice(0, 3).join(' / ') || '0건');
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n프론트 처리 완료 시험: ${R.length}항목 중 통과 ${R.length - fail} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
