// 3단계: ②예측 문구 → 실제 숫자 ③입·퇴실 기호 ④판매 중지(OOO) ⑤하자 있는 채 입실 가능(사유 필수) ⑥11시 지난 퇴실 전 빨간 테두리 ⑦P1~P3 대응표
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const dayRooms = (page, kind) => page.evaluate(([T, k]) => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; return Object.entries(d.rooms).filter(([i, s]) => s.stay === k).map(([i]) => i).sort((a, c) => (a.startsWith('main-') ? 0 : 1) - (c.startsWith('main-') ? 0 : 1)); }, [T, kind]);   // 2026-12-03 부서 화면은 한 동(처음 본관)만 → 본관 객실 먼저
const svc = (page, id) => page.evaluate(([T, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null, [T, id]);
const answer = (page, text) => { page.removeAllListeners('dialog'); page.on('dialog', d => d.type() === 'prompt' ? d.accept(text) : d.accept()); };
(async () => {
  const b = await chromium.launch();
  { // ③ 기호 · ⑥ 11시 지난 퇴실 전 테두리
    const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T11:30:00+09:00' });
    // 시험 자료에 '퇴실만' 객실이 없어 두 객실을 퇴실로 바꿔 둔다
    const ois = await dayRooms(page, '퇴실·입실');
    await page.evaluate(([T, a, c]) => { const k = 'opsFrame:v1:roomDays', o = JSON.parse(localStorage.getItem(k)); o[T].rooms[a].stay = '퇴실'; o[T].rooms[c].stay = '퇴실'; localStorage.setItem(k, JSON.stringify(o)); }, [T, ois[1], ois[2]]);
    await page.reload(); await page.waitForTimeout(800); { const k0 = page.locator('#lock button:visible').first(); if (await k0.count()) { await k0.click(); await page.waitForTimeout(500); } }
    const oi = ois[0], [inn] = await dayRooms(page, '입실'), [stay] = await dayRooms(page, '연박');
    const out = ois[1], lateRoom = ois[2];
    await page.evaluate(async ([T, a, l]) => { const A = { name: 'qa', uid: '', role: 'FO' };
      await OPS.Svc.checkout(T, a, null, A, { no: a.split('-')[1], b: a.split('-')[0] });
      await OPS.Svc.late(T, l, null, A, '14:00'); }, [T, out, lateRoom]);
    await page.waitForTimeout(400);
    const mk = id => page.evaluate(id => { const t = document.querySelector(`.rt[data-room="${id}"]`); const m = t && t.querySelector('.smk'); return { mk: m ? m.textContent : '', late: t ? t.classList.contains('colate') : null, border: t ? getComputedStyle(t).borderTopColor : '' }; }, id);
    const a = await mk(oi), c = await mk(inn), d = await mk(out), e = await mk(stay), f = await mk(lateRoom);
    rec('③ 칸 기호: ⇄ 퇴실→입실 · ↓ 입실 · ↑ 퇴실 · 재실 없음', a.mk === '⇄' && c.mk === '↓' && d.mk === '↑' && e.mk === '', `퇴·입 ${a.mk} · 입실 ${c.mk} · 퇴실 ${d.mk} · 재실 "${e.mk}"`);
    const legend = await page.evaluate(() => [...document.querySelectorAll('.legend2')].map(x => x.textContent).join(' '));
    rec('③ 범례에 기호 설명', /⇄ 퇴실→입실/.test(legend) && /↓ 입실/.test(legend) && /↑ 퇴실/.test(legend), legend.match(/기호:[^·]*·[^·]*·[^·]*/)?.[0] || '');
    // 2026-12-02 빨간 테두리는 없앰(빨강 = 청소 대기와 헷갈림). 대신 프론트 위쪽 "퇴실 시간 지남 N"(퇴실 완료·레이트 시각 전 제외)으로만
    const ob = await page.evaluate(() => { const e = [...document.querySelectorAll('#openbar [data-bf], #openbar button')].find(x => /퇴실 시간 지남/.test(x.textContent)); return e ? e.textContent.replace(/\s+/g, ' ') : ''; });
    rec('⑥ 11시 지난 퇴실 전: 칸 빨간 테두리 없음 · 프론트 위쪽 "퇴실 시간 지남" 숫자', a.late === false && !/rgb\(192, 38, 45\)/.test(a.border) && /퇴실 시간 지남/.test(ob), `칸 테두리 ${a.late}(${a.border}) · 위쪽 "${ob}"`);
    await page.evaluate(() => (document.querySelector('[data-tab="ctl"]') || (document.querySelector('[data-tab="board"]').click(), document.querySelector('[data-tab="ctl"]'))).click()); await page.waitForTimeout(500);
    const cw = await page.evaluate(id => { const c = document.querySelector(`.cw[data-room="${id}"]`); return c ? { t: c.title, late: c.classList.contains('colate') } : null; }, oi);
    rec('③⑥ 운영 요약 칸: 툴팁 기호 · "퇴실 시간 지남" 글(테두리 없음)', cw && /⇄ 퇴실→입실/.test(cw.t) && /퇴실 시간 지남/.test(cw.t) && !cw.late, cw ? cw.t : '없음');
    // ② 미마감 줄: 예측 없이 실제 숫자 (12:30)
    await page.clock.setSystemTime(new Date('2026-12-02T12:30:00+09:00')); await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(500);
    const bar = await page.evaluate(() => { const e = document.querySelector('#openbar [data-bfset="o-arrnot"]'); return e ? e.textContent.replace(/\s+/g, ' ').trim() + ' / ' + e.title : ''; });   // 결정 473: 칩은 짧게, 자세한 숫자는 올려 두면(title)
    rec('② 미마감 줄 = 「입실 준비 안 됨 n」 · 자세히(title) = 시간당 N실 필요 · 최근 1시간 M실(예측 문구 없음)', /^입실 준비 안 됨 \d+ \//.test(bar) && /시간당 \d+실이 필요/.test(bar) && /최근 1시간에 실제로 \d+실/.test(bar) && !/부족 예상/.test(bar), bar.slice(0, 120));
    // ⑦ 대응표
    await page.evaluate(() => document.querySelector('[data-tab="work"]').click()); await page.waitForTimeout(400);
    const pm = await page.locator('.pmap').first().textContent().catch(() => '');
    await page.evaluate(() => (document.querySelector('[data-tab="ctl"]') || (document.querySelector('[data-tab="board"]').click(), document.querySelector('[data-tab="ctl"]'))).click()); await page.waitForTimeout(400);
    const cn = await page.evaluate(() => [...document.querySelectorAll('.ctl-note')].map(x => x.textContent).join(' '));
    rec('⑦ P1=긴급 · P2=주의 · P3=일반 대응표(업무 화면 · 상황판)', /P1 = 긴급 · P2 = 주의 · P3 = 일반/.test(pm) && /P1 = 긴급/.test(cn), pm.trim());
    await ctx.close();
  }
  { // ④ 판매 중지(OOO)
    const { ctx, page } = await open(b, { role: 'mg', time: '2026-12-02T10:00:00+09:00' });
    const [rid] = await dayRooms(page, '공실').then(x => x.length ? x : dayRooms(page, '연박'));
    const sale0 = await page.evaluate(() => { const k = [...document.querySelectorAll('.ctl-kpi')].find(x => x.querySelector('span').textContent === '판매 가능'); return +k.querySelector('b').textContent; });
    await page.evaluate(id => document.querySelector(`.cw[data-room="${id}"]`).click(), rid); await page.waitForTimeout(400);
    answer(page, '');   // 사유 없이 → 지정 안 됨
    await page.click('[data-ooo="set"]'); await page.waitForTimeout(300); if (await page.locator('#warnDlg[open] [data-warn="1"]').count()) await page.click('#warnDlg [data-warn="1"]');   /* 결정 420 · 424: 손님 있는 방이면 경고 → [그래도 판매 중지] */ await page.waitForTimeout(300);
    const noWhy = await page.evaluate(id => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:ooo') || '{}')[id]; return !!(d && d.on); }, rid);
    answer(page, '욕실 누수 수리');
    await page.click('[data-ooo="set"]'); await page.waitForTimeout(300); if (await page.locator('#warnDlg[open] [data-warn="1"]').count()) await page.click('#warnDlg [data-warn="1"]');   /* 결정 420 · 424: 손님 있는 방이면 경고 → [그래도 판매 중지] */ await page.waitForTimeout(400);
    const saved = await page.evaluate(id => JSON.parse(localStorage.getItem('opsFrame:v1:ooo') || '{}')[id] || null, rid);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const sale1 = await page.evaluate(() => { const k = [...document.querySelectorAll('.ctl-kpi')].find(x => x.querySelector('span').textContent === '판매 가능'); return +k.querySelector('b').textContent; });
    const list = await page.evaluate(() => [...document.querySelectorAll('.ctl-fm h3')].map(x => x.textContent).join(' '));
    const cell = await page.evaluate(id => document.querySelector(`.cw[data-room="${id}"]`).className, rid);
    rec('④ 지정: 사유 필수 · 판매 가능에서 빠짐 · 상황판 목록 · 판매 제한 칸(새 색 없음)', !noWhy && saved && saved.on && saved.why === '욕실 누수 수리' && sale1 === sale0 - 1 && /판매 중지\(OOO\) 1실/.test(list) && /cw-ns/.test(cell), `사유 없이 ${noWhy} · 판매 가능 ${sale0}→${sale1} · ${list} · ${cell}`);
    await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(400);
    const flag = await page.evaluate(id => { const t = document.querySelector(`.rt[data-room="${id}"]`); return t ? (t.querySelector('.tf') || {}).textContent + '|' + t.className : ''; }, rid);
    rec('④ 현황판 칸: "판매 중지" 표 · 같은 층에 그대로', /판매 중지/.test(flag) && !/nsfloor/.test(flag), flag.slice(0, 60));
    // 3일 넘음 → 손볼 곳(주의)
    await page.evaluate(id => { const k = 'opsFrame:v1:ooo', o = JSON.parse(localStorage.getItem(k)); o[id].at = Date.now() - 4 * 864e5; localStorage.setItem(k, JSON.stringify(o)); }, rid);
    await page.reload(); await page.waitForTimeout(800); const k0 = page.locator('#lock button:visible').first(); if (await k0.count()) { await k0.click(); await page.waitForTimeout(500); }
    await page.evaluate(() => (document.querySelector('[data-tab="ctl"]') || (document.querySelector('[data-tab="board"]').click(), document.querySelector('[data-tab="ctl"]'))).click()); await page.waitForTimeout(400);
    const iss = await page.evaluate(() => [...document.querySelectorAll('.ctl-is')].map(x => x.className + ':' + x.textContent).join(' | '));
    rec('④ 3일 넘은 판매 중지 → 손볼 곳(주의)', /t1:.*판매 중지 [45]일째/.test(iss), iss.slice(0, 160));
    // 시설 업무 완료 보고 → 해제 제안
    await page.evaluate(async id => { await OPS.Core.createTask({ kind: 'repair', title: '누수 수리', room: id.split('-')[1], building: id.split('-')[0], roomId: id, toDept: 'FM', priority: '일반' }, { name: 'qa', uid: '', role: 'HK' }); }, rid);
    await page.waitForTimeout(400);
    await page.evaluate(() => { const s = document.querySelector('[data-role="FM"]'); if (s) s.click(); }); await page.waitForTimeout(400);
    const tid = await page.evaluate(() => { const t = Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))).find(([k, v]) => v.title === '누수 수리'); return t[0]; });
    answer(page, '');
    await page.evaluate(async tid => { const all = JSON.parse(localStorage.getItem('opsFrame:v1:tasks')); const t = Object.assign({ id: tid }, all[tid]); await OPS.Core.move(t, '진행 중', { name: 'qa', uid: '', role: 'FM' }); }, tid);
    await page.waitForTimeout(300);
    await page.evaluate(tid => { document.querySelector('[data-tab="work"]').click(); }, tid); await page.waitForTimeout(400);
    await page.evaluate(tid => { const el = document.querySelector(`[data-open="${tid}"]`); if (el) el.click(); }, tid); await page.waitForTimeout(400);
    const mv = page.locator('#dlg [data-act="완료 대기"], #dlg [data-act="완료"]').first();
    if (await mv.count()) { await mv.click(); await page.waitForTimeout(600); }
    const off = await page.evaluate(id => JSON.parse(localStorage.getItem('opsFrame:v1:ooo') || '{}')[id] || null, rid);
    rec('④ 시설 완료 보고 → 해제 제안 → 해제(기록 남음)', off && off.on === false && /시설 업무 완료/.test(off.offWhy || '') && (off.log || []).length >= 2, off ? `on ${off.on} · ${off.offWhy} · log ${(off.log || []).length}` : '없음');
    await ctx.close();
  }
  { // ⑤ 하자 있는 채 입실 가능: 사유 필수, 객실 기록·업무 이력·상황판
    const { ctx, page } = await open(b, { role: 'hk', time: '2026-12-02T12:00:00+09:00' });
    const [rid] = await dayRooms(page, '퇴실·입실');
    await page.evaluate(async ([T, id]) => { const g = () => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id] || null, A = r => ({ name: 'qa', uid: '', role: r });
      await OPS.Svc.checkout(T, id, g(), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] }); await OPS.Svc.start(T, id, g(), A('HK')); await OPS.Svc.cleaned(T, id, g(), A('HK'));
      await OPS.Core.createTask({ kind: 'repair', title: '샤워기 수압', room: id.split('-')[1], building: id.split('-')[0], roomId: id, toDept: 'FM', priority: '일반' }, A('HK')); }, [T, rid]);
    await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(400);
    const btn = page.locator(`[data-svc="done"][data-id="${rid}"]`).first();
    // 2026-12-21 결정 424 K4: 사유는 브라우저 prompt 대신 경고 창(#warnDlg) 안 사유 칸 — 빈 사유는 막히고 [취소]면 저장 0
    await btn.click(); await page.waitForTimeout(400);
    await page.locator('#warnDlg [data-warn="1"]').click(); await page.waitForTimeout(200);
    await page.locator('#warnDlg [data-warn="0"]').click(); await page.waitForTimeout(400);
    const s0 = await svc(page, rid);
    await page.locator(`[data-svc="done"][data-id="${rid}"]`).first().click(); await page.waitForTimeout(400);
    await page.fill('#warnWhy', '수리 완료 구두 확인'); await page.locator('#warnDlg [data-warn="1"]').click(); await page.waitForTimeout(600);
    const s1 = await svc(page, rid);
    const ev = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:taskEvents') || '{}')).filter(e => /하자 있는 채 입실 가능/.test(e.note || '')).length);
    await page.evaluate(() => (document.querySelector('[data-tab="ctl"]') || (document.querySelector('[data-tab="board"]').click(), document.querySelector('[data-tab="ctl"]'))).click()); await page.waitForTimeout(400);
    const iss = await page.evaluate(() => [...document.querySelectorAll('.ctl-is')].map(x => x.textContent).join(' | '));
    rec('⑤ 사유 없으면 입실 가능 안 됨 · 사유 → 객실 기록 · 업무 이력 · 상황판', !(s0 && s0.done) && s1 && s1.done && s1.defectOk && s1.defectOk.why === '수리 완료 구두 확인' && (s1.log || []).some(l => /하자 있는 채 입실 가능/.test(l.act)) && ev === 1 && /하자 있는 채 입실 가능/.test(iss), `사유 없이 done ${!!(s0 && s0.done)} · 사유 후 done ${!!(s1 && s1.done)} · 업무 이력 ${ev} · 상황판 "${(iss.match(/하자 있는 채[^|]*/) || [''])[0]}"`);
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
