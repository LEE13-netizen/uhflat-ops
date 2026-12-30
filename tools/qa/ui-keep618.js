// 2026-12-30 대표 결정 618 = 가: 쓴 글이 말없이 사라지지 않게 — 화면만, DB 변경 없음
//   ① 업무 창: 글 칸에 쓰고 [남기기] 없이 상태 단추를 누르면 그 글이 댓글로 함께 남는다([시작] · [완료 보고] · 프론트 [시설 대신 해결함]). 두 번 눌러도 한 번, 글을 못 남기면 상태도 그대로 · 글은 칸에
//   ② [조치 불가]: 이유 고르는 창에 쓴 글이 보이고 이유와 함께 남는다(예정일을 묻는 이유도). 고르지 않고 닫으면 업무 창 글 칸에 돌아온다
//   ③ 근무 끝 인수인계: × · Esc · 뒤로가기로 닫아도 다시 열면 이유 · 네 칸 글 그대로. 남긴 뒤 · 다른 이름 · 14시간 뒤에는 비어 있다
//   두 동에 다 있는 호수([본관 | 신관]을 먼저 물음)는 ui-chatmulti ⑪. 시험 자료는 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const col = (p, c) => p.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)), c);
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const W = (p, ms) => p.waitForTimeout(ms);
const mk = (p, title) => p.evaluate(async title => { const O = window.OPS, M = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main, id = Object.keys(M.rooms)[3], r = M.rooms[id]; window.__guardRole = 'FO'; const t = await O.Core.createTask({ title, kind: 'repair', toDept: 'FM', room: r.no, building: r.b, roomId: id, priority: '일반' }, { role: 'FO', name: '김야간', uid: 'u-n' }); window.__guardRole = ''; return t.id; }, title);
const show = async (p, id) => { await shut(p); await W(p, 200); await p.evaluate(id => { const e = document.createElement('div'); e.dataset.open = id; document.getElementById('view').appendChild(e); e.click(); e.remove(); }, id); await W(p, 500); };
const notes = async (p, id, re) => (await col(p, 'taskEvents')).filter(e => e.taskId === id && e.action === '댓글' && re.test(e.note || ''));
const stOf = async (p, id) => ((await col(p, 'tasks')).find(t => t.id === id) || {}).status;
const pick = (p, sel) => p.evaluate(s => { const b = [...document.querySelectorAll('#dlg ' + s)].find(x => x.offsetWidth); if (b) b.click(); return !!b; }, sel);
(async () => {
  const b = await chromium.launch(), errs = [];
  { const { ctx, page: p, log } = await open(b, { role: 'fm' });
    await go(p, 'work'); await W(p, 400);
    const t1 = await mk(p, '세면대 물 안 내려감'); await W(p, 300); await show(p, t1);
    await p.fill('#cmtText', '트랩 풀어 청소함'); await p.evaluate(() => { const x = [...document.querySelectorAll('#dlg [data-act="진행 중"]')].find(e => e.offsetWidth); x.click(); x.click(); }); await W(p, 700);   // 같은 순간 같은 단추 두 번(사이에 창이 다시 그려져 다른 단추가 눌리지 않게)
    rec('① [시작]을 이어서 두 번 눌러도 쓴 글이 댓글로 한 번 · 상태는 진행 중', (await notes(p, t1, /트랩 풀어/)).length === 1 && (await stOf(p, t1)) === '진행 중', JSON.stringify([await notes(p, t1, /./), await stOf(p, t1)]));
    const t1b = await mk(p, '샤워기 헤드 흔들림'); await W(p, 300); await show(p, t1b); await pick(p, '[data-act="진행 중"]'); for (let i = 0; i < 40 && (await stOf(p, t1b)) !== '진행 중'; i++) await W(p, 100);
    await show(p, t1b); await p.fill('#cmtText', '패킹 교체함'); await pick(p, '[data-act="완료 대기"], #dlg [data-act="완료"]'); await W(p, 800);
    const n1 = await notes(p, t1b, /패킹 교체함/), ts = await p.evaluate(() => (document.getElementById('opsToast') || {}).textContent || '');
    rec('① [완료 보고]: 쓴 글이 함께 남고 칸은 비며 결과 줄에 "쓴 글도 남김"', n1.length === 1 && /완료/.test(await stOf(p, t1b)) && /쓴 글도 남김/.test(ts), ts);
    // 글을 못 남기면 상태도 바꾸지 않는다
    const t2 = await mk(p, '전등 나감'); await W(p, 300); await show(p, t2); await p.fill('#cmtText', '전구 갈았음');
    await p.evaluate(() => { const c = OPS.Core.comment; window.__c = c; OPS.Core.comment = async () => { throw new Error('인터넷이 끊겼습니다'); }; });
    await pick(p, '[data-act="진행 중"]'); await W(p, 600);
    const k2 = await p.inputValue('#cmtText').catch(() => null), s2 = await stOf(p, t2); await p.evaluate(() => { OPS.Core.comment = window.__c; });
    rec('① 글을 못 남기면 상태 그대로(접수) · 글은 칸에 그대로', k2 === '전구 갈았음' && s2 === '접수', JSON.stringify([k2, s2]));
    // ② 조치 불가 — 닫으면 돌아오고, 고르면 함께 남는다
    await pick(p, '[data-act="보류"]'); await W(p, 400);
    const h1 = await p.evaluate(() => document.getElementById('dlg').innerText.replace(/\s+/g, ' '));
    await p.locator('#dlgX').first().click(); await W(p, 300); await show(p, t2);
    const k3 = await p.inputValue('#cmtText').catch(() => null);
    rec('② [조치 불가] 창에 쓴 글이 보임 · 고르지 않고 닫으면 업무 창 글 칸에 그대로', /쓴 글도 함께 남습니다: 전구 갈았음/.test(h1) && k3 === '전구 갈았음', JSON.stringify([h1.slice(0, 160), k3]));
    await pick(p, '[data-act="보류"]'); await W(p, 400);
    const codes = await p.evaluate(() => [...document.querySelectorAll('#dlg [data-fmpick="hold"]')].map(x => x.dataset.code));
    await pick(p, '[data-fmpick="hold"]'); await W(p, 500); const eta = await p.evaluate(() => !!document.querySelector('#dlg[open] [data-fmpick="eta"]')); if (eta) { await pick(p, '[data-fmpick="eta"]'); await W(p, 600); }
    rec('② 이유(부품 대기 · 예정일)를 고르면 상태 = 보류 · 쓴 글이 댓글로 한 번', (await stOf(p, t2)) === '보류' && (await notes(p, t2, /전구 갈았음/)).length === 1, JSON.stringify([codes, eta, await stOf(p, t2)]));
    const t3 = await mk(p, '문 소리'); await W(p, 300); await show(p, t3); await pick(p, '[data-act="보류"]'); await W(p, 300);
    rec('② 글을 안 쓴 업무의 [조치 불가] 창에는 앞 업무의 글이 없다', !/쓴 글도/.test(await p.evaluate(() => document.getElementById('dlg').innerText)), '');
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  { const { ctx, page: p, log } = await open(b, { role: 'fo' }); p.on('dialog', d => d.accept().catch(() => {}));
    await go(p, 'work'); await W(p, 400); const t = await mk(p, '변기 물 안 내려감'); await W(p, 300); await show(p, t);
    await p.fill('#cmtText', '뚫어뻥으로 해결'); await pick(p, '[data-fodone]'); await W(p, 900);
    rec('① 프론트 [시설 대신 해결함]: 쓴 글이 함께 남고 완료', (await notes(p, t, /뚫어뻥/)).length === 1 && (await stOf(p, t)) === '완료', JSON.stringify([await notes(p, t, /./), await stOf(p, t)]));
    // ③ 인수인계
    const openHv = async () => { await p.evaluate(() => { const e = document.createElement('button'); e.dataset.hvsend = '1'; document.getElementById('view').appendChild(e); e.click(); e.remove(); }); await W(p, 400); };
    const vals = () => p.evaluate(() => ['hvWhy', 'hvMemo', 'hvMemo-clean', 'hvMemo-fm', 'hvMemo-issue'].map(i => (document.getElementById(i) || {}).value || ''));
    await shut(p); await openHv(); const hasWhy = await p.locator('#hvWhy').count();
    await p.fill('#hvMemo', '902호 이불 하나 더'); await p.fill('#hvMemo-fm', '1507호 천장 다시 보기'); if (hasWhy) await p.evaluate(() => document.querySelector('[data-hvwhy]').click());
    const was = await vals(), out = {};
    for (const how of ['x', 'Esc', '뒤로가기']) { if (how === 'x') await p.locator('#dlgX').first().click(); else if (how === 'Esc') await p.keyboard.press('Escape'); else await p.goBack().catch(() => {}); await W(p, 500); const op = await p.evaluate(() => document.getElementById('dlg').open); await openHv(); out[how] = !op && JSON.stringify(await vals()) === JSON.stringify(was); }
    rec('③ × · Esc · 뒤로가기로 닫았다 다시 열면 이유 · 네 칸 글 그대로', was[1] === '902호 이불 하나 더' && (!hasWhy || was[0]) && Object.values(out).every(Boolean), JSON.stringify([out, was]));
    await shut(p); const nm = await p.evaluate(() => { const i = document.getElementById('myName'), v = i.value; i.value = '다른사람'; return v; }); await openHv(); const other = await vals();
    await shut(p); await p.evaluate(v => { document.getElementById('myName').value = v; }, nm); await openHv();
    rec('③ 이름이 다르면(다른 직원) 채우지 않는다 · 돌아오면 그대로', other.every(v => !v) && (await vals())[1] === was[1], JSON.stringify(other));
    const h0 = (await col(p, 'handovers')).length; await p.locator('#hvForm button[type=submit]').click(); await W(p, 900); const h1 = await col(p, 'handovers'); await shut(p); await openHv(); const aft = await vals();
    rec('③ 남기면 기록 1건 · 다시 열면 빈 칸', h1.length === h0 + 1 && h1.some(h => /902호 이불/.test(h.memo) && /1507호 천장/.test(h.memo)) && aft.every(v => !v), JSON.stringify([h1.length - h0, aft]));
    await p.fill('#hvMemo', '어제 쓰던 글'); await shut(p); await p.clock.setSystemTime(new Date('2026-12-03T08:00:00+09:00')); await openHv();
    rec('③ 14시간이 지나면 채우지 않는다(어제 근무 글이 오늘 창에 나오지 않게)', !(await vals())[1], JSON.stringify(await vals()));
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  rec('화면 오류 0', !errs.length, errs.slice(0, 2).join(' | '));
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `ui-keep618: 실패 ${n}/${R.length}` : `ui-keep618: 통과 ${R.length}/${R.length}`); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
