// 2026-12-07 오늘 배정(대표 결정: 키핑 부서장이 직접 배정 · 청소표 모양 · 시스템이 대신 정하지 않음) — docs/현장직원-단순화면-설계.md 4-1-1
//   ① 들어가는 곳: 청소·재실 맨 위 「오늘 배정 · 담당 없음 n실」(1번 누름) · 미마감 줄 "배정 안 된 방"도 같은 화면
//   ② 사람을 누르고 방을 누르면 바로 저장(1방 = 1번, 묻는 창 0) · 같은 사람 방을 다시 누르면 풀림 · 다른 사람 방도 묻지 않고 바꿈 + 되돌리기(2026-12-21 결정 425) · 이미 청소를 시작한 방만 경고 창
//   ③ 묶음 머리(청소 종류 · 객실구분 · 층) = 그 묶음의 담당 없는 방을 한꺼번에(이미 담당 있는 방은 덮지 않음) · "어제처럼 채우기"는 빈 칸만
//   ④ 방금 것 되돌리기(묶음이면 묶음 전체) · 두 기기가 같은 방을 동시에 바꾸면 나중 것은 저장하지 않고 알림(ops_merge_if)
//   ⑤ 권한: 키핑 부서장 · OWNER · 책임 매니저. 동 이름이 든 팀장은 그 동만. 프론트 · 키핑 일반 직원에게는 없음. 룸메이드 화면에 바로 반영
//   ⑩ 배정 변경 표시: 첫 배정 뒤 담당이 바뀐 방 — 룸메이드 화면 "새로 배정됨 · 다른 담당으로 바뀜"(누르면 사라짐, 이 기기에만 적음) · 부서장 화면 "변경"(누가 언제)
//   서버 규칙은 바꾸지 않았다(저장 형식 asg name · to 그대로). 계정 표(profiles)는 시험 안에서 대역으로. 이름 · 객실구분은 지어낸 것
const { open, go: go0, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02', Y = '2026-12-01';
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-t2', '육신관', 'HK'], ['u-a', '김민', 'HK'], ['u-b', '김민지', 'HK'], ['u-c', '박하나', 'HK'], ['u-f', '이프론', 'FO']];
const login = (page, uid, name, title, head, dept) => page.evaluate(([uid, name, title, head, ROSTER, dept]) => {
  const roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = { kind: 'personal', uid, name, title, dept: dept || 'HK', role: head ? 'dept_admin' : 'staff', owner: false, head: !!head, lead: false, admin: !!head, allowed: [dept || 'HK'] };
}, [uid, name, title, head, ROSTER, dept || '']);
const noDlg = async page => { await page.waitForTimeout(500); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const go = async (page, tab) => { await noDlg(page); await go0(page, tab); await noDlg(page); };
const svcDocs = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'));
const asgOf = (S, id) => { const d = S[D + '__' + id]; return d && d.asg ? { n: d.asg.name || '', to: d.asg.to || '' } : null; };
const setWB = async (page, b) => { await page.evaluate(async b => { sessionStorage.setItem('ops.workB:HK', b); const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }, b); await page.waitForTimeout(500); };
const flashT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); const f = document.getElementById('alert'); return ((a && /\bon\b/.test(a.className) ? a.textContent : '') + ' ' + (f && getComputedStyle(f).display !== 'none' ? f.textContent : '')).replace(/\s+/g, ' ').trim(); });
const dlgs = log => log.filter(x => /^dialog/.test(x));
const errs = log => log.filter(x => /^(error|pageerror)/.test(x));
// 배정 화면에서 읽기
const board = page => page.evaluate(() => { const b = document.getElementById('asgBoard'); if (!b) return null;
  const txt = e => e.textContent.replace(/\s+/g, ' ').trim(), h = e => Math.round(e.getBoundingClientRect().height);
  return { title: txt(b.querySelector('h2')), how: b.querySelector('.asgb-how') ? txt(b.querySelector('.asgb-how')) : '', warn: b.querySelector('p.warnt') ? txt(b.querySelector('p.warnt')) : '',
    people: [...b.querySelectorAll('.asgpp')].map(x => ({ k: x.dataset.asgpick, t: txt(x), on: x.getAttribute('aria-pressed') === 'true', h: h(x), off: x.disabled })),
    secs: [...b.querySelectorAll('.asgsec > .asgg')].map(x => ({ k: x.dataset.asggrp, t: txt(x), h: h(x) })), subs: [...b.querySelectorAll('.asgsub > .asgg')].map(x => ({ k: x.dataset.asggrp, t: txt(x), h: h(x) })),
    tiles: [...b.querySelectorAll('.asgtile')].map(x => ({ id: x.dataset.asgtile, sec: (x.closest('.asgsec').querySelector('.asgg') || { dataset: {} }).dataset.asggrp || '', t: txt(x), none: x.classList.contains('none'), mine: x.classList.contains('mine'), h: h(x), w: Math.round(x.getBoundingClientRect().width), off: x.disabled })),
    foot: b.querySelector('.asgb-foot') ? txt(b.querySelector('.asgb-foot')) : '', undo: b.querySelector('[data-asgundo]') ? txt(b.querySelector('[data-asgundo]')) : '', prev: b.querySelector('[data-asgprev]') ? txt(b.querySelector('[data-asgprev]')) : '',
    btnH: [...b.querySelectorAll('button')].filter(x => x.getBoundingClientRect().height > 0).map(h) }; });
const entry = page => page.evaluate(() => { const e = document.querySelector('#view .asge'); return e ? { t: e.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(e.getBoundingClientRect().height), need: e.classList.contains('need'), top: !e.previousElementSibling || /backbar|dropmsg/.test(e.previousElementSibling.className) } : null; });
const tap = async (page, id, wait) => { await page.locator(`#asgBoard [data-asgtile="${id}"]`).click(); await page.waitForTimeout(wait === undefined ? 450 : wait); };
const pickP = async (page, k) => { await page.locator(`#asgBoard [data-asgpick="${k}"]`).click(); await page.waitForTimeout(300); };
// 묻는 창에 "아니오"로 답하게(ui-common은 모두 "예"로 답한다)
const sayNo = page => page.evaluate(() => { window.__no = []; window.__oc = window.confirm; window.confirm = m => { window.__no.push(String(m)); return false; }; });
const sayYes = page => page.evaluate(() => { const L = window.__no || []; if (window.__oc) window.confirm = window.__oc; return L; });

(async () => {
  const b = await chromium.launch();
  let ids, mainOut, annexOut, stays;
  { // ================= 본관 팀장 · PC =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T09:00:00+09:00' });
    await login(page, 'u-t1', '오본관', '본관 하우스키핑 팀장', true); await noDlg(page);
    await setWB(page, 'main');
    ids = await page.evaluate(D => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}; const R = o.rooms || {}; return { out: Object.keys(R).filter(k => /퇴실/.test(R[k].stay)).sort(), stay: Object.keys(R).filter(k => R[k].stay === '연박').sort() }; }, D);
    mainOut = ids.out.filter(x => x.startsWith('main-')); annexOut = ids.out.filter(x => x.startsWith('annex-')); stays = ids.stay.filter(x => x.startsWith('main-')).slice(0, 4);
    // 준비: 어제 담당(두 방 = 박하나 계정) · 재실 요청 3(재실청소) + 1(프론트가 전체재실로 바꿈) · 객실구분(지어낸 값) 두 가지
    await page.evaluate(async ([D, Y, a, c, stays, outs]) => {
      const S = window.OPS.Store, g = window.__guardRole;
      for (const id of [a, c]) await S.set('roomSvc', Y + '__' + id, { date: Y, roomId: id, asg: { name: '박하나', to: 'u-c', at: 1, by: '오본관', uid: 'u-t1', role: 'HK' } });
      window.__guardRole = 'FO';
      const fo = { at: Date.now(), by: '이프론', uid: 'u-f', role: 'FO' };
      for (let i = 0; i < stays.length; i++) await S.set('roomSvc', D + '__' + stays[i], Object.assign({ date: D, roomId: stays[i], reply: Object.assign({ type: 'time', from: '11:00', to: '15:00' }, fo) }, i === 3 ? { kindSet: Object.assign({ kind: '전체재실' }, fo) } : {}));
      window.__guardRole = 'MG';
      const p = await S.get('property', 'main'); outs.forEach((id, i) => { p.rooms[id].type = i % 2 ? 'B' : 'A'; }); stays.forEach(id => { p.rooms[id].type = 'A'; }); await S.set('property', 'main', p);
      window.__guardRole = g || '';
    }, [D, Y, mainOut[0], mainOut[1], stays, mainOut]);
    await go(page, 'board'); await go(page, 'svc'); await page.waitForTimeout(400);
    const N = mainOut.length + stays.length;

    // ---- ① 들어가는 곳
    const e0 = await entry(page);
    rec(`①-1 청소·재실 맨 위에 「오늘 배정 · 담당 없음 ${N}실」(높이 44 이상 · 화면 맨 위)`, !!e0 && e0.need && new RegExp(`오늘 배정\\s*담당 없음\\s*${N}\\s*실`).test(e0.t) && e0.h >= 44 && e0.top, JSON.stringify(e0));
    await page.locator('#view .asge').click(); await page.waitForTimeout(500);
    const b0 = await board(page);
    rec('①-2 한 번 누르면 배정 화면(오늘 배정 · 본관) — 목록 대신 배정 화면만 보임', !!b0 && /오늘 배정 · 본관/.test(b0.title) && !(await page.locator('#view .srow').count()), b0 ? b0.title : '배정 화면 없음');
    rec('①-3 청소표 순서: 객실청소 → 재실청소 → 전체재실 · 그 안에 객실구분별', !!b0 && b0.secs.map(x => x.k).join(',') === 'k|객실청소,k|재실청소,k|전체재실' && b0.subs.some(x => x.k === 't|객실청소|A') && b0.subs.some(x => x.k === 't|객실청소|B'), b0 ? b0.secs.map(x => x.t).join(' / ') + ' · ' + b0.subs.map(x => x.k).join(',') : '');
    rec(`①-4 방 칸 ${N}개 모두 "없음" · 사람 = 키핑 계정 5명(프론트 계정 없음)`, !!b0 && b0.tiles.length === N && b0.tiles.every(t => t.none && /없음/.test(t.t)) && b0.people.map(p => p.k).sort().join(',') === 'u:u-a,u:u-b,u:u-c,u:u-t1,u:u-t2', b0 ? `방 ${b0.tiles.length} · 사람 ${b0.people.map(p => p.t).join(' | ')}` : '');
    rec('①-5 누르는 곳(방 칸 · 사람 · 묶음 머리 · 단추) 모두 44px 이상', !!b0 && Math.min(...b0.btnH) >= 44, b0 ? `가장 낮은 것 ${Math.min(...b0.btnH)}px · 방 칸 ${b0.tiles[0].w}×${b0.tiles[0].h}` : '');
    await page.screenshot({ path: process.env.S + '/shots/asgboard-0.png', fullPage: true });

    // ---- ② 사람 → 방
    const [o0, o1, o2, o3, o4, o5] = mainOut;
    await tap(page, o2);
    let S = await svcDocs(page); const f0 = await flashT(page);
    rec('②-1 사람을 고르지 않고 방을 누르면 저장하지 않고 "먼저 위에서 사람을"', !asgOf(S, o2) && /먼저 위에서 사람/.test(f0), `"${f0.slice(0, 60)}"`);
    await pickP(page, 'u:u-a');
    const d0 = dlgs(log).length;
    await tap(page, o2);
    S = await svcDocs(page); let bb = await board(page);
    const a2 = asgOf(S, o2), t2 = bb.tiles.find(t => t.id === o2), pa = bb.people.find(p => p.k === 'u:u-a');
    rec('②-2 김민을 누르고 방을 누르면 그 방 = 김민(계정 id까지) · 묻는 창 0 · 한 번 누름', !!a2 && a2.n === '김민' && a2.to === 'u-a' && dlgs(log).length === d0, JSON.stringify(a2));
    rec('②-3 방 칸에 이름 · 고른 사람 방으로 표시 · 사람 칩에 "1실 · 퇴실 1 · 재실 0" · 안내 글이 그 사람 이름으로', !!t2 && /김민/.test(t2.t) && t2.mine && !t2.none && /1실 · 퇴실 1 · 재실 0/.test(pa.t) && /김민님에게 줄 방/.test(bb.how), `${t2 && t2.t} · ${pa.t} · "${bb.how.slice(0, 40)}"`);
    { const f6 = await flashT(page); rec('②-3b 2026-12-21 리허설 R6: 한 방 배정 뒤 한 줄 = "✓ ○○호 → 김민 배정 · 다음 방을 누르세요"(칸 글자 그대로 "\'…\' 저장되었습니다"가 아님)', /호 → 김민 배정 · 다음 방을 누르세요/.test(f6) && !/저장되었습니다/.test(f6), `"${f6.slice(0, 80)}"`); }
    rec(`②-4 아래 줄 "담당 없음 ${N - 1}실" · "방금 것 되돌리기"가 생김`, new RegExp(`담당 없음\\s*${N - 1}\\s*실`).test(bb.foot) && /방금 것 되돌리기/.test(bb.undo), bb.foot);
    // 빠르게 이어서 3방(기다리지 않고)
    for (const id of [o3, o4, o5]) await page.locator(`#asgBoard [data-asgtile="${id}"]`).click();
    await page.waitForTimeout(1200);
    S = await svcDocs(page);
    rec('②-5 기다리지 않고 이어서 3방을 눌러도 3방 모두 저장(1방 = 1번)', [o3, o4, o5].every(id => { const a = asgOf(S, id); return a && a.to === 'u-a'; }) && dlgs(log).length === d0, [o3, o4, o5].map(id => JSON.stringify(asgOf(S, id))).join(' '));
    // 같은 사람 방을 다시 누르면 풀림
    await tap(page, o5);
    S = await svcDocs(page); bb = await board(page);
    rec('②-6 같은 사람 방을 다시 누르면 풀림(담당 없음) · 묻는 창 0', !asgOf(S, o5) && bb.tiles.find(t => t.id === o5).none && dlgs(log).length === d0, JSON.stringify(asgOf(S, o5)));
    // 다른 사람 방(2026-12-21 결정 425 = 가): 묻지 않고 바로 바꿈 + 결과 줄 · [방금 것 되돌리기]. 이미 청소를 시작한 방만 경고 창
    await pickP(page, 'u:u-b');
    const d1 = dlgs(log).length; await tap(page, o2);
    S = await svcDocs(page); { const f7 = await flashT(page), bb7 = await board(page);
      rec('②-7 결정 425: 다른 사람(김민) 방을 누르면 묻지 않고 김민지로 바뀜 · 결과 줄 "김민 → 김민지 바꿈 · 되돌리기" · [방금 것 되돌리기]', asgOf(S, o2).to === 'u-b' && asgOf(S, o2).n === '김민지' && dlgs(log).length === d1 && /김민 → 김민지 바꿈/.test(f7) && /되돌리기/.test(f7) && /방금 것 되돌리기/.test(bb7.undo), `${JSON.stringify(asgOf(S, o2))} · "${f7.slice(0, 80)}"`); }
    await page.evaluate(async ([D, id]) => { const g = window.__guardRole; window.__guardRole = 'HK'; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc.start(D, id, cur, { role: 'HK', name: '김민지', uid: 'u-b' }); window.__guardRole = g; }, [D, o2]);
    await page.waitForTimeout(700);
    await pickP(page, 'u:u-a'); await tap(page, o2, 600);
    const w8 = await page.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : null; });
    if (w8) { await page.locator('#warnDlg [data-warn="0"]').click(); await page.waitForTimeout(400); }
    S = await svcDocs(page);
    rec('②-8 이미 청소를 시작한 방(김민지 · 시작)을 김민으로 바꾸려 하면 경고 창("김민지님이 이미 청소를 시작") · [취소]면 김민지 그대로', !!w8 && /김민지님이 이미 청소를 시작했습니다/.test(w8) && /그래도 김민님으로 바꿀까요/.test(w8) && asgOf(S, o2).to === 'u-b' && dlgs(log).length === d1, `"${(w8 || '').slice(0, 120)}" → ${JSON.stringify(asgOf(S, o2))}`);

    // ---- ③ 묶음 머리 · 어제처럼
    await pickP(page, 'u:u-c');
    const stayLite = (await board(page)).tiles.filter(t => t.sec === 'k|재실청소').map(t => t.id), stayFull = (await board(page)).tiles.filter(t => t.sec === 'k|전체재실').map(t => t.id), d2 = dlgs(log).length, NL = stayLite.length;
    await page.locator('#asgBoard [data-asggrp="k|재실청소"]').click(); await page.waitForTimeout(1500);
    S = await svcDocs(page); bb = await board(page);
    rec(`③-1 박하나를 누르고 "재실청소" 묶음 머리를 누르면 그 묶음의 담당 없는 ${NL}실이 한꺼번에(전체재실 묶음은 그대로) · 묻는 창 0 · 1번 누름`, NL >= 2 && stayFull.length >= 1 && stayLite.every(id => { const a = asgOf(S, id); return a && a.to === 'u-c'; }) && stayFull.every(id => !asgOf(S, id)) && dlgs(log).length === d2, stayLite.map(id => JSON.stringify(asgOf(S, id))).join(' '));
    rec(`③-2 사람 칩: 박하나 "${NL}실 · 퇴실 0 · 재실 ${NL}" · 되돌리기 단추에 "(${NL}실)"`, new RegExp(`${NL}실 · 퇴실 0 · 재실 ${NL}`).test(bb.people.find(p => p.k === 'u:u-c').t) && new RegExp(`\\(${NL}실\\)`).test(bb.undo), bb.people.find(p => p.k === 'u:u-c').t + ' · ' + bb.undo);
    // 되돌리기(묶음 전체)
    await page.locator('#asgBoard [data-asgundo]').click(); await page.waitForTimeout(1500);
    S = await svcDocs(page); bb = await board(page);
    rec('③-3 "방금 것 되돌리기" 한 번 → 묶음 방 모두 다시 담당 없음 · 다른 방(김민 · 김민지)은 그대로', stayLite.every(id => !asgOf(S, id)) && asgOf(S, o3).to === 'u-a' && asgOf(S, o2).to === 'u-b' && !bb.undo, stayLite.map(id => JSON.stringify(asgOf(S, id))).join(' '));
    // 객실구분 묶음: 담당 없는 방만(이미 담당 있는 방은 덮지 않음)
    const typeA = mainOut.filter((id, i) => i % 2 === 0), freeA = typeA.filter(id => !asgOf(S, id)), heldA = typeA.filter(id => asgOf(S, id));
    const d3 = dlgs(log).length;
    await page.locator('#asgBoard [data-asggrp="t|객실청소|A"]').click(); await page.waitForTimeout(400 + freeA.length * 120);
    S = await svcDocs(page);
    rec(`③-4 객실구분 묶음(객실청소 A): 담당 없는 ${freeA.length}실만 박하나 · 이미 담당 있는 ${heldA.length}실은 덮지 않음 · 묻는 창 0`, freeA.length > 0 && heldA.length > 0 && freeA.every(id => asgOf(S, id) && asgOf(S, id).to === 'u-c') && heldA.every(id => asgOf(S, id).to !== 'u-c') && dlgs(log).length === d3, `빈 방 ${freeA.length} · 담당 있던 방 ${heldA.map(id => asgOf(S, id).n).join(',')}`);
    // 빈 방이 없는 묶음(결정 425): 그중 이미 청소를 시작한 방(o4)이 있으면 경고 창 — [취소]면 아무것도 바뀌지 않음(시작한 방이 없으면 묻지 않고 바꿈 + 되돌리기)
    await pickP(page, 'u:u-t2');
    const d5 = dlgs(log).length; await page.locator('#asgBoard [data-asggrp="t|객실청소|A"]').click(); await page.waitForTimeout(500);
    const w5 = await page.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : null; });
    if (w5) { await page.locator('#warnDlg [data-warn="0"]').click(); await page.waitForTimeout(400); }
    const S2 = await svcDocs(page);
    rec('③-5 담당 없는 방이 없는 묶음 + 그중 시작한 방 → 경고 창 "그중 1실은 이미 청소를 시작" · [취소]면 아무것도 바뀌지 않음 · 브라우저 확인 창 0', !!w5 && /그중 1실은 이미 청소를 시작했습니다/.test(w5) && dlgs(log).length === d5 && typeA.every(id => JSON.stringify(asgOf(S2, id)) === JSON.stringify(asgOf(S, id))), `"${(w5 || '').slice(0, 120)}"`);
    // 어제처럼 채우기: 빈 칸만. o0은 미리 김민에게 줌 → o1만 어제 담당으로
    await page.locator('#asgBoard [data-asgundo]').click(); await page.waitForTimeout(400 + freeA.length * 120);   // ③-4를 되돌려 o0를 비운다
    S = await svcDocs(page);
    const backA = freeA.every(id => !asgOf(S, id));
    await pickP(page, 'u:u-a'); await tap(page, o0);
    bb = await board(page);
    rec('③-6 (준비) ③-4 묶음 되돌리기 · "어제처럼 채우기 1실"(어제 담당이 있고 지금 비어 있는 방만 셈)', backA && /어제처럼 채우기\s*1\s*실/.test(bb.prev), `되돌림 ${backA} · "${bb.prev}"`);
    await page.locator('#asgBoard [data-asgprev]').click(); await page.waitForTimeout(900);
    S = await svcDocs(page); bb = await board(page);
    rec('③-7 어제처럼 채우기 → 빈 방(어제 박하나)만 채움 · 이미 정한 방(김민)은 그대로 · 되돌릴 수 있음', asgOf(S, o1) && asgOf(S, o1).to === 'u-c' && asgOf(S, o0).to === 'u-a' && /방금 것 되돌리기/.test(bb.undo) && !bb.prev, `${JSON.stringify(asgOf(S, o1))} · ${JSON.stringify(asgOf(S, o0))}`);
    // 층별 보기
    await page.locator('#asgBoard [data-asgsort="floor"]').click(); await page.waitForTimeout(400);
    bb = await board(page);
    const floors = bb.secs.map(x => x.k);
    rec('③-8 「층별 보기」: 층 묶음으로 바뀜 · 방 수 그대로 · 방 칸에 청소 종류 표시', floors.length > 0 && floors.every(k => /^f\|/.test(k)) && bb.tiles.length === N && bb.tiles.some(t => /퇴실/.test(t.t)) && bb.tiles.some(t => /재실|전체/.test(t.t)), floors.join(','));
    const fk = floors.find(k => { const f = k.split('|')[1]; return bb.tiles.some(t => t.none && (t.id.split('-')[1].length > 2 ? t.id.split('-')[1].slice(0, -2) : '0') === f); });
    const inF = id => { const no = id.split('-')[1]; return (no.length > 2 ? no.slice(0, -2) : '0') === fk.split('|')[1]; };
    const fFree = bb.tiles.filter(t => t.none && inF(t.id)).map(t => t.id), fHeld = bb.tiles.filter(t => !t.none && inF(t.id)).map(t => t.id), Sb = S;
    await pickP(page, 'u:u-b'); const d4 = dlgs(log).length;
    await page.locator(`#asgBoard [data-asggrp="${fk}"]`).click(); await page.waitForTimeout(400 + fFree.length * 120);
    S = await svcDocs(page);
    rec(`③-9 층 묶음 머리(${fk.split('|')[1]}층): 담당 없는 ${fFree.length}실이 한꺼번에 김민지 · 담당 있던 ${fHeld.length}실은 그대로 · 묻는 창 0`, fFree.length > 0 && fFree.every(id => asgOf(S, id) && asgOf(S, id).to === 'u-b') && fHeld.every(id => JSON.stringify(asgOf(S, id)) === JSON.stringify(asgOf(Sb, id))) && dlgs(log).length === d4, `${fFree.length}실`);
    await page.locator('#asgBoard [data-asgsort="sheet"]').click(); await page.waitForTimeout(300);

    // ---- ④ 두 기기가 같은 방을 동시에: 내가 누르기 직전에 다른 기기가 먼저 바꿈
    S = await svcDocs(page);
    const zc = mainOut.find(id => !asgOf(S, id));
    await page.evaluate(([D, id]) => { const B = window.OPS.Store.backend, orig = B.mergeIf.bind(B); B.mergeIf = async (c, k, p, x) => { if (c === 'roomSvc' && k === D + '__' + id) { B.mergeIf = orig; await B.merge(c, k, { asg: { name: '육신관', to: 'u-t2', at: Date.now(), by: '육신관', uid: 'u-t2', role: 'HK' } }); } return orig(c, k, p, x); }; }, [D, zc]);
    await pickP(page, 'u:u-a'); await tap(page, zc, 900);
    S = await svcDocs(page); bb = await board(page); const fc = await flashT(page);
    rec('④-1 다른 기기가 먼저 바꾼 방: 내 것은 저장하지 않고 알림 · 화면에는 먼저 바꾼 담당(육신관)이 보임', asgOf(S, zc).to === 'u-t2' && /다른 기기에서 방금 담당을 바꿨습니다/.test(fc) && /육신관/.test(bb.tiles.find(t => t.id === zc).t), `"${fc.slice(0, 70)}" · ${bb.tiles.find(t => t.id === zc).t}`);
    // 같은 값인데 시각만 다른 경우(같은 사람을 다른 기기가 이미 넣음)는 조용히 한 번 더
    S = await svcDocs(page);
    const zd = mainOut.find(id => !asgOf(S, id));
    await page.evaluate(([D, id]) => { const B = window.OPS.Store.backend, orig = B.mergeIf.bind(B); B.mergeIf = async (c, k, p, x) => { if (c === 'roomSvc' && k === D + '__' + id) { B.mergeIf = orig; await B.merge(c, k, { memoX: 1 }); const cur = await B.get(c, k); if (cur && cur.asg === undefined) await B.merge(c, k, { asg: null }); return false; } return orig(c, k, p, x); }; }, [D, zd]);
    await tap(page, zd, 900);
    S = await svcDocs(page);
    rec('④-2 담당은 그대로인데 저장이 한 번 거절된 경우: 다시 읽어 한 번 더 저장(김민)', !!asgOf(S, zd) && asgOf(S, zd).to === 'u-a', JSON.stringify(asgOf(S, zd)));
    // 되돌리기는 그 뒤에 남이 다시 바꾼 방을 건드리지 않는다
    S = await svcDocs(page);
    const ze = mainOut.find(id => !asgOf(S, id));
    await tap(page, ze);
    await page.evaluate(async ([D, id]) => { await window.OPS.Store.backend.merge('roomSvc', D + '__' + id, { asg: { name: '육신관', to: 'u-t2', at: Date.now(), by: '육신관', uid: 'u-t2', role: 'HK' } }); }, [D, ze]);
    await page.waitForTimeout(400);
    await page.locator('#asgBoard [data-asgundo]').click(); await page.waitForTimeout(700);
    S = await svcDocs(page); const fu = await flashT(page);
    rec('④-3 방금 것 되돌리기: 그 뒤에 다른 사람이 다시 바꾼 방은 되돌리지 않고 알림', asgOf(S, ze).to === 'u-t2' && /다시 바뀌/.test(fu), `"${fu.slice(0, 60)}"`);

    // ---- 아래 줄 · 닫기 · 미마감 알림
    bb = await board(page);
    const left = bb.tiles.filter(t => t.none).length;
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('#asgBoard [data-asgnext]').click(); await page.waitForTimeout(700);
    const foc = await page.evaluate(() => { const a = document.activeElement; return a && a.classList.contains('asgtile') ? { id: a.dataset.asgtile, none: a.classList.contains('none'), vis: a.getBoundingClientRect().top >= 0 && a.getBoundingClientRect().bottom <= innerHeight } : null; });
    rec(`⑤-1 아래 줄 "담당 없음 ${left}실 ›" → 첫 빈 방으로 이동(화면 안 · 그 칸에 초점)`, new RegExp(`담당 없음\\s*${left}\\s*실`).test(bb.foot) && !!foc && foc.none && foc.vis, JSON.stringify(foc));
    const close1 = await page.evaluate(() => [...document.querySelectorAll('#asgBoard [data-asgclose]')].map(x => x.textContent.trim()).join(','));
    await page.locator('#asgBoard .asgb-foot [data-asgclose]').click(); await page.waitForTimeout(500);
    const e1 = await entry(page), rows = await page.locator('#view .srow, #ctCard tr[data-ctrow]').count();   // 2026-12-21 키핑도 표 하나(아래 목록 없음)
    rec(`⑤-2 [배정 끝](끝내는 단추는 이 이름 하나) → 청소·재실 목록으로 · 맨 위 단추가 "담당 없음 ${left}실"로 줄어 있음`, close1 === '배정 끝' && !(await page.locator('#asgBoard').count()) && rows > 0 && !!e1 && new RegExp(`담당 없음\\s*${left}\\s*실`).test(e1.t), e1 ? e1.t : '');
    // 기존 기능은 그대로: 담당 바꾸기 → 줄의 고르기 칸 · 배정판(층 배정) · 담당별 진행
    const old = await page.evaluate(() => ({ edit: document.querySelectorAll('#view [data-asgedit]').length, prog: document.querySelectorAll('#view .asgc .asgp').length }));
    await page.locator('#view [data-asgedit]').first().click(); await page.waitForTimeout(400);
    const old2 = await page.evaluate(() => ({ tool: !!document.querySelector('#asgTool'), sel: document.querySelectorAll('#view select.asgsel').length, floors: document.querySelectorAll('#asgTool [data-asgfloor]').length }));
    rec('⑤-3 기존 기능 그대로: [담당 바꾸기] · 방별 고르기 칸 · 층 배정(배정판) · 담당별 진행', old.edit > 0 && old.prog > 0 && old2.tool && old2.sel > 0 && old2.floors > 0, JSON.stringify(Object.assign(old, old2)));
    await page.locator('#view [data-asgedit]').first().click(); await page.waitForTimeout(300);
    // 미마감 줄 "배정 안 된 방" → 같은 배정 화면의 첫 빈 방
    await page.locator(`[data-svc="hkcostart"][data-id="${mainOut.find(id => !asgOf(S, id))}"]`).first().click().catch(() => {}); await page.waitForTimeout(700);
    const hasBar = await page.locator('[data-asgnone]').count();
    if (hasBar) { await page.locator('[data-asgnone]').first().click(); await page.waitForTimeout(700); }
    const b9 = await board(page), foc9 = await page.evaluate(() => { const a = document.activeElement; return !!(a && a.classList.contains('asgtile') && a.classList.contains('none')); });
    rec('⑤-4 미마감 줄 "배정 안 된 방"을 누르면 같은 배정 화면이 열리고 첫 빈 방에 초점', hasBar > 0 && !!b9 && foc9, `알림 ${hasBar} · 배정 화면 ${!!b9} · 초점 ${foc9}`);
    // 나머지를 모두 채우면 "모두 배정했습니다" · 들어가는 단추가 "배정 완료"
    await pickP(page, 'u:u-t1');
    for (const k of ['k|객실청소', 'k|재실청소', 'k|전체재실']) { const g = page.locator(`#asgBoard [data-asggrp="${k}"]`); if (await g.count()) { const f = (await board(page)).tiles.filter(t => t.none).length; if (f) { await g.click(); await page.waitForTimeout(500 + f * 120); } } }
    bb = await board(page);
    rec('⑤-5 빈 방이 없으면 아래 줄 "모두 배정했습니다" · 묶음 머리 "다 정함"', bb.tiles.every(t => !t.none) && /모두 배정했습니다/.test(bb.foot) && bb.secs.every(x => /다 정함/.test(x.t)), bb.foot);
    await page.locator('#asgBoard .asgb-foot [data-asgclose]').click(); await page.waitForTimeout(500);
    const e2 = await entry(page), bar2 = await page.locator('[data-asgnone]').count();
    rec('⑤-6 맨 위 단추 "오늘 배정 완료 · n명 · n실" · 미마감 줄 "배정 안 된 방" 사라짐', !!e2 && !e2.need && /오늘 배정 완료/.test(e2.t) && new RegExp(`${N}실`).test(e2.t) && bar2 === 0, e2 ? e2.t : '');
    const viol = await page.evaluate(() => (window.__guardViol || []).length);
    rec('⑤-7 서버 규칙 흉내에 걸린 저장 0 · 콘솔 오류 없음(본관 팀장)', viol === 0 && !errs(log).length, `걸린 저장 ${viol} · ${errs(log).slice(0, 2).join(' | ') || '오류 없음'}`);

    // ---- ⑥ 룸메이드 화면에 반영(같은 기기 저장소 · 김민 계정)
    S = await svcDocs(page);
    const mineN = Object.keys(S).filter(k => k.startsWith(D + '__') && S[k].asg && S[k].asg.to === 'u-a').length;
    await login(page, 'u-a', '김민', '룸메이드', false); await noDlg(page); await go(page, 'board'); await go(page, 'svc'); await page.waitForTimeout(400);
    const mm = await page.evaluate(() => ({ simple: document.body.classList.contains('fsimple'), t: document.querySelector('#view').textContent.replace(/\s+/g, ' ').trim().slice(0, 200), entry: document.querySelectorAll('.asge, #asgBoard, [data-asgopen]').length }));
    rec(`⑥-1 룸메이드(김민) 단순 화면: 배정한 ${mineN}실이 "남은 방 ${mineN}"으로 그대로 · 배정 단추는 없음`, mineN > 0 && mm.simple && new RegExp(`남은 방\\s*${mineN}\\b`).test(mm.t) && mm.entry === 0, `"${mm.t.slice(0, 80)}" · 배정 단추 ${mm.entry}`);
    { // ---- ⑩ 배정 변경 표시(2026-12-07 · 업무 단톡 분석: 청소표 "바뀐 방 주황색 표시" 요청) — 룸메이드 "새로 배정됨 · 다른 담당으로 바뀜" · 부서장 "변경"
    const fsq = page => page.evaluate(() => { const txt = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '', c = document.getElementById('fsAsgChg');
      return { card: txt(c), okH: c ? Math.round(c.querySelector('.fsok').getBoundingClientRect().height) : 0, rows: [...document.querySelectorAll('.fsrow.asgnew')].map(r => ({ id: r.dataset.fsrow, t: txt(r.querySelector('.fsasg')) })), all: document.querySelectorAll('.fsrow').length }; });
    const chgQ = page => page.evaluate(() => { const b = document.getElementById('asgBoard'), txt = e => e.textContent.replace(/\s+/g, ' ').trim();
      return { tiles: [...b.querySelectorAll('.asgtile.chg')].map(x => x.dataset.asgtile), aria: [...b.querySelectorAll('.asgtile.chg')].every(x => /청소표와 다름/.test(x.getAttribute('aria-label')) && !!x.querySelector('.asgc')), list: [...b.querySelectorAll('.asgchg li')].map(txt), sum: b.querySelector('.asgchg summary') ? txt(b.querySelector('.asgchg summary')) : '' }; });
    const asMaid = async () => { await login(page, 'u-a', '김민', '룸메이드', false); await noDlg(page); await go(page, 'board'); await go(page, 'svc'); await page.waitForTimeout(500); };
    const asHead = async () => { await login(page, 'u-t1', '오본관', '본관 하우스키핑 팀장', true); await noDlg(page); await setWB(page, 'main'); await go(page, 'board'); await go(page, 'svc'); await page.waitForTimeout(400); await page.locator('#view .asge').click(); await page.waitForTimeout(500); };   // setWB = 저장 1건으로 화면을 다시 그리게(단순 화면에는 메뉴가 없다)
    const f0 = await fsq(page);
    rec('⑩-1 룸메이드가 오늘 처음 본 목록(첫 배정)에는 표시가 없음 — 알림 카드 0 · "새로 배정됨" 0', !f0.card && !f0.rows.length && f0.all > 0, `카드 "${f0.card}" · 표시 ${f0.rows.length} · 줄 ${f0.all}`);
    S = await svcDocs(page);
    // 담당 기록이 한 줄뿐인 방(처음 배정 그대로)만 골라 쓴다: mv = 김민 → 박하나 · nw = 오본관 → 김민 · rt = 김민 → 박하나 → 김민(되돌림) → 나중에 담당 없음(fr)
    const once = k => (S[k].log || []).filter(e => /^담당/.test(e.act || '')).length === 1;
    const pickIds = to => Object.keys(S).filter(k => k.startsWith(D + '__main-') && S[k].asg && S[k].asg.to === to && once(k)).map(k => k.slice(D.length + 2)).sort();
    const kimIds = pickIds('u-a'), bossIds = pickIds('u-t1'), [mv, rt] = kimIds, nw = bossIds[0], fr = rt;
    const nos = await page.evaluate(async () => { const p = await window.OPS.Store.get('property', 'main'), o = {}; Object.keys(p.rooms).forEach(k => { o[k] = String(p.rooms[k].no); }); return o; });
    // 2026-12-08 결정 28 · 33: 표시 기준 = 올린 청소표 담당. 지금 담당 그대로 청소표 담당 칸이 올라온 상태를 만든다(프론트가 청소표를 올린 것과 같은 저장)
    await page.evaluate(async ([D, S]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const St = window.OPS.Store, doc = (await St.get('roomDays', D)) || {}, asg = {};
      Object.keys(S).forEach(k => { if (k.startsWith(D + '__') && S[k].asg && S[k].asg.name) asg[k.slice(D.length + 2)] = S[k].asg.name; });
      const o = Object.assign({}, doc, { assign: asg, src: Object.assign({}, doc.src || {}, { clean: { file: '청소표_시험.xlsx', at: Date.now() } }) }); delete o.id; await St.set('roomDays', D, o); window.__guardRole = g; }, [D, S]);
    await asHead();
    const c0 = await chgQ(page);
    await pickP(page, 'u:u-c'); await tap(page, mv, 700); await tap(page, rt, 700);
    await pickP(page, 'u:u-a'); await tap(page, nw, 700); await tap(page, rt, 700);
    const c1 = await chgQ(page), line = c1.list.find(t => t.startsWith(nos[mv] + ' ')) || '';
    rec('⑩-2 부서장 배정 화면: 청소표 담당과 다른 방 칸에 "다름"(2026-12-08 결정 28 · 33) · 바꿨다가 청소표대로 되돌린 방은 표시 없음', kimIds.length >= 2 && !!nw && c1.tiles.includes(mv) && c1.tiles.includes(nw) && !c1.tiles.includes(rt) && c1.tiles.length === c0.tiles.length + 2 && c1.aria, `고른 방 ${kimIds.length} · ${bossIds.length} · 처음 ${c0.tiles.length} → ${c1.tiles.length} · 되돌린 방 표시 ${c1.tiles.includes(rt)} · 꼬리표 ${c1.aria}`);
    rec('⑩-3 "청소표와 다름 n실" 줄을 펴면: "호수 청소표 김민 → 지금 박하나 09:00 · 바꾼 사람"', new RegExp(`청소표와 다름 ${c1.tiles.length}실`).test(c1.sum) && /청소표 김민 → 지금 박하나 \d\d:\d\d · \S+/.test(line), `${c1.sum.slice(0, 30)} · "${line}"`);
    const S1 = JSON.stringify(await svcDocs(page));
    await asMaid();
    const f1 = await fsq(page), t1 = await flashT(page);
    rec('⑩-4 룸메이드 화면: 카드 "새로 배정됨 (받은 방) · 다른 담당으로 바뀜 (빠진 방)" · 받은 방 줄에 "새로 배정됨 · 받은 시각" · 알림 글 · 되돌린 방은 없음',
      new RegExp(`새로 배정됨 ${nos[nw]}(?!\\d)`).test(f1.card) && new RegExp(`다른 담당으로 바뀜 ${nos[mv]}(?!\\d)`).test(f1.card) && !f1.card.includes(nos[rt]) && f1.rows.length === 1 && f1.rows[0].id === nw && /새로 배정됨 · \d\d:\d\d/.test(f1.rows[0].t) && /배정이 바뀌었습니다/.test(t1) && f1.okH >= 44,
      `카드 "${f1.card}" · 줄 ${JSON.stringify(f1.rows)} · 알림 "${t1.slice(0, 40)}" · OK 높이 ${f1.okH}`);
    await page.locator('.fsrow.asgnew .fsasg').first().click(); await page.waitForTimeout(400);
    const f2 = await fsq(page);
    rec('⑩-5 새로 배정된 방을 누르면 그 방의 표시가 사라짐(빠진 방 알림은 남음)', !f2.rows.length && !/새로 배정됨/.test(f2.card) && new RegExp(`다른 담당으로 바뀜 ${nos[mv]}(?!\\d)`).test(f2.card), `카드 "${f2.card}" · 표시 ${f2.rows.length}`);
    await page.locator('#fsAsgChg [data-fsasgok]').click(); await page.waitForTimeout(400);
    const f3 = await fsq(page), t3 = await flashT(page);
    await go(page, 'board'); await go(page, 'svc'); await page.waitForTimeout(400);
    const f4 = await fsq(page);
    rec('⑩-6 OK 1번이면 카드가 사라지고 "확인했습니다" · 다시 열어도 나오지 않음 · 서버 기록은 그대로(이 기기에만 적음)', !f3.card && /확인했습니다/.test(t3) && !f4.card && !f4.rows.length && JSON.stringify(await svcDocs(page)) === S1, `"${t3.slice(0, 30)}" · 다시 연 뒤 카드 "${f4.card}"`);
    // 담당 없음으로 풀린 방
    await asHead(); if (!(await board(page)).people.some(p => p.k === 'u:u-a' && p.on)) await pickP(page, 'u:u-a');   // 이미 골라져 있으면 다시 누르지 않는다(다시 누르면 고르기가 풀림)
    await tap(page, fr, 700);
    const c2 = await chgQ(page);
    await asMaid();
    const f5 = await fsq(page);
    rec('⑩-7 담당을 푼 방: 부서장 화면 "청소표와 다름"(청소표 김민 → 지금 담당 없음) · 룸메이드 화면 "담당 없음으로 바뀜 (호수)"', c2.tiles.includes(fr) && c2.list.some(t => t.startsWith(nos[fr] + ' ') && /청소표 김민 → 지금 담당 없음/.test(t)) && new RegExp(`담당 없음으로 바뀜 ${nos[fr]}(?!\\d)`).test(f5.card) && !f5.rows.length, `카드 "${f5.card}" · 변경 줄 ${c2.list.filter(t => t.startsWith(nos[fr] + ' ')).join('')}`);
    const viol10 = await page.evaluate(() => (window.__guardViol || []).length);
    rec('⑩-8 서버 규칙 흉내에 걸린 저장 0 · 콘솔 오류 없음(배정 변경 표시)', viol10 === 0 && !errs(log).length, `걸린 저장 ${viol10} · ${errs(log).slice(0, 2).join(' | ') || '오류 없음'}`);
    }
    await ctx.close();
  }
  { // ================= 권한: 다른 동 팀장 · 프론트 · 관리자 =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T09:00:00+09:00' });
    await login(page, 'u-t2', '육신관', '신관 하우스키핑 팀장', true); await noDlg(page);
    await setWB(page, 'main'); await go(page, 'svc'); await page.waitForTimeout(400);
    const e = await entry(page);
    rec('⑦-1 신관 팀장이 본관 근무를 고르면: 본관에는 "오늘 배정" 단추가 없음(자기 동이 아님)', !e, JSON.stringify(e));
    await setWB(page, 'annex'); await go(page, 'svc'); await page.waitForTimeout(400);
    const e2 = await entry(page);
    rec(`⑦-2 신관 근무: "오늘 배정 · 담당 없음 ${annexOut.length}실"(신관만 셈)`, !!e2 && new RegExp(`담당 없음\\s*${annexOut.length}\\s*실`).test(e2.t), e2 ? e2.t : '');
    await page.locator('#view .asge').click(); await page.waitForTimeout(500);
    const bb = await board(page);
    rec('⑦-3 신관 배정 화면: 신관 방만 · 본관 방 칸 없음', !!bb && /신관/.test(bb.title) && bb.tiles.length === annexOut.length && bb.tiles.every(t => t.id.startsWith('annex-')), bb ? `${bb.title} · ${bb.tiles.length}실` : '');
    // 화면을 건너뛰어 본관 방을 누르게 해도 저장하지 않는다
    const mo = mainOut[mainOut.length - 1], before = JSON.stringify(asgOf(await svcDocs(page), mo));
    await pickP(page, 'u:u-b');
    await page.evaluate(id => { const t = document.querySelector('#asgBoard .asgtile'); t.dataset.asgtile = id; t.click(); }, mo); await page.waitForTimeout(500);
    const after = JSON.stringify(asgOf(await svcDocs(page), mo)), f = await flashT(page);
    rec('⑦-4 (화면을 고쳐) 본관 방을 누르게 해도 저장하지 않음 — "그 동 팀장이 정합니다"', before === after && /그 동 팀장이 정합니다/.test(f), `"${f.slice(0, 50)}"`);
    rec('⑦-5 콘솔 오류 없음(신관 팀장)', !errs(log).length, errs(log).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 프론트(계정): 배정 단추 · 배정 화면 없음
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T09:00:00+09:00' });
    await login(page, 'u-f', '이프론', '프론트 매니저', false, 'FO'); await noDlg(page);
    await go(page, 'svc'); await page.waitForTimeout(400);
    const n = await page.evaluate(() => ({ entry: document.querySelectorAll('.asge, [data-asgopen]').length, rows: document.querySelectorAll('#view .srow, #ctCard tr[data-ctrow]').length }));   // 2026-12-12 통일 2단계: 프론트 줄 = 청소표 표 줄
    await page.evaluate(() => { const x = document.createElement('button'); x.dataset.asgopen = '1'; document.body.appendChild(x); x.click(); x.remove(); }); await page.waitForTimeout(400);
    const forced = await page.locator('#asgBoard').count();
    rec('⑧-1 프론트: "오늘 배정" 단추 없음 · (화면을 고쳐) 눌러도 배정 화면이 열리지 않음', n.entry === 0 && n.rows > 0 && forced === 0, JSON.stringify(n) + ` · 강제 ${forced}`);
    rec('⑧-2 콘솔 오류 없음(프론트)', !errs(log).length, errs(log).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 휴대폰 폭 · 직함에 동이 없는 키핑 부서장 =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T09:00:00+09:00' });
    await login(page, 'u-t1', '오본관', '하우스키핑 팀장', true); await noDlg(page);
    await setWB(page, 'annex'); await go(page, 'svc'); await page.waitForTimeout(400);
    const e = await entry(page);
    rec('⑨-1 휴대폰 · 첫 화면(청소·재실) 맨 위에 "오늘 배정" 단추 · 높이 44 이상', !!e && e.top && e.h >= 44, JSON.stringify(e));
    await page.locator('#view .asge').click(); await page.waitForTimeout(600);
    const bb = await board(page), ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    rec('⑨-2 휴대폰 배정 화면: 누르는 곳 모두 44px 이상 · 옆으로 넘치지 않음 · 한 줄에 방 칸 4개 이상', !!bb && Math.min(...bb.btnH) >= 44 && ov <= 0 && Math.floor(390 / (bb.tiles[0].w + 8)) >= 4, bb ? `가장 낮은 것 ${Math.min(...bb.btnH)}px · 방 칸 ${bb.tiles[0].w}×${bb.tiles[0].h} · 넘침 ${ov}` : '');
    await pickP(page, 'u:u-b'); await tap(page, annexOut[0]);
    const S = await svcDocs(page);
    { const c = await page.evaluate(() => { const t = document.querySelector('#asgBoard .asgtile.mine'), n = t && t.querySelector('span'); return t ? { t: n.textContent, w: Math.round(t.getBoundingClientRect().width), cut: n.scrollWidth > n.clientWidth || n.scrollHeight > n.clientHeight + 1, ck: getComputedStyle(t.querySelector('b'), '::after').content } : null; });
      rec('⑨-5 휴대폰: 고른 사람의 방 칸에 이름이 잘리지 않음 · ✔는 호수 옆', !!c && c.t === '김민지' && !c.cut && /✔/.test(c.ck), JSON.stringify(c)); }
    // 방을 내려가도 사람 줄과 아래 줄이 화면에 남는지
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.5)); await page.waitForTimeout(300);
    const stick = await page.evaluate(() => { const p = document.querySelector('#asgBoard .asgb-p').getBoundingClientRect(), f = document.querySelector('#asgBoard .asgb-foot').getBoundingClientRect(); return { p: Math.round(p.top), f: Math.round(innerHeight - f.bottom) }; });
    rec('⑨-3 휴대폰: 누르면 저장 · 방 목록을 내려가도 사람 줄(위)과 "담당 없음 n실" 줄(아래)이 화면에 붙어 있음', asgOf(S, annexOut[0]) && asgOf(S, annexOut[0]).to === 'u-b' && stick.p >= 0 && stick.p <= 4 && stick.f >= 0 && stick.f <= 16, JSON.stringify(stick));
    await page.screenshot({ path: process.env.S + '/shots/asgboard-m.png' });
    rec('⑨-4 콘솔 오류 없음(휴대폰)', !errs(log).length, errs(log).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
