// 2026-12-20 객실 창 정리 화면 시험(Ops 11기 — 대표 원문 "… 청소요청 아래 재실 안내 전체재실 바꾸기는 청소 요청 입력하기 윗쪽으로 … 이 카드안에 객실변경 입 퇴실 기능 … 고치기는 메모 수정 … 열린업무는 있을시에만")
//   ① 재실 방: 한 줄 단추(재실 안내 보냄 · 전체재실로 바꾸기)가 [청소 요청 입력하기] 바로 위 · 재실 안내는 「요청 / 고정 메모」 줄에서 빠짐
//      (그 줄 자체 · 고정 메모 고치기는 그대로 — 고정 메모를 고치는 곳이 거기뿐이라 대표 질문 378 답 뒤에 정함)
//   ② 「인수인계 정리」 칸 없음 · 열린 업무가 없으면 「열린 업무」 칸째 없음, 있으면 보임
//   ③ 예약자 정보 단추 이름 [메모 수정](전 [고치기])
//   ④ 오늘 입실 방: [입실] 옆 [노쇼] → 노쇼 저장(roomSvc ns) · [노쇼 취소]로 되돌림(같은 nsDo · DB 규칙 0073)
//   ⑤ VIP: [VIP 지정] 누르면 지정 칸 펼침 → 지정하면 상태 칩 줄에 "VIP · …" · 큰 VIP 칸 없음 / 판매 중지: 관리 계정에 [판매 중지] 한 줄 단추, 프론트에는 없음
//   ⑥ 휴대폰 390px: 창 가로 넘침 0 · 한 줄 단추 높이 44px 이상
//   2026-12-20 2차(대표 결정 373 · 377 · 378 · 379):
//   ⑦ 378 객실 창에 고정 청소 규칙 칸 · 「요청 / 고정 메모」 줄 없음, 청소표 표 ✎ 창 안에 고정 청소 규칙 칸
//   ⑧ 379 객실 이력 · 최근 내 기록은 접혀 있음(객실 이력 목록이 처음에 없음) → 펼치면 목록
//   ⑨ 377 [룸체인지] → 새 객실 · 사유 → [룸체인지 등록]. 2026-12-21 결정 399: 사유 필수 · 리터치 = 키핑 업무 1건 · 시설 점검 = 시설 업무 1건 · 고객 변심 = 업무 없음 + 결과 줄 "예약표에서도 …" · 감사 기록 한 줄
//   ⑩ 373 · 473 청소표 화면 제목은 맨 위 눌린 보기 「청소표」 하나(전 「청소·재실」 + 「청소표」 두 제목)
// 서버 함수(guest_*)는 화면 안에 가짜로 둔다(시험 DB · 운영 DB에 연결하지 않음). 이름은 모두 지어낸 값
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
Object.values(seed.property.main.rooms).forEach(r => { r.sheetType = '시험형 2인실'; });   // 2026-12-29 결정 600: 다른 타입 · 타입 모름이면 경고 창이 하나 더 뜬다 — 여기서는 모두 같은 타입(경고는 ui-roommove)
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const IN = ids.find(k => rooms[k].stay === '입실'), ST = ids.find(k => rooms[k].stay === '연박');
const FAKE = () => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    if (fn === 'guest_get') return { data: { row: { room: a.p_room, ci: '2026-11-30', out: '2026-12-04', name: '가짜손님', resNo: 'ZZ0001', version: 1, state: 'stay' }, stale: false, coFail: 0 }, error: null };
    if (fn === 'guest_board') return { data: { rows: [], stale: false }, error: null };
    return { data: { rows: [] }, error: null };
  } };
};
const login = (p, o) => p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); const n = document.getElementById('myName'); if (n) n.value = o.name; }, o);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const openRoom = async (p, id) => { await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (e) e.click(); }, id); await p.waitForTimeout(700); };
const closeDlg = async p => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(300); };   // 창의 close 이벤트(열린 방 비움)가 다음 창을 연 뒤에 오지 않게
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const dlg = p => p.evaluate(() => {
  const B = document.getElementById('dlgBody'), h4 = [...B.querySelectorAll('h4')].map(h => h.textContent.trim());
  const ra = B.querySelector('.racts'), sn = B.querySelector('.stepn'), req = B.querySelector('[data-stepreq]');
  return { h4, racts: ra ? [...ra.querySelectorAll('button')].map(b => b.textContent.trim()) : null,
    above: !!(ra && req && (ra.compareDocumentPosition(req) & Node.DOCUMENT_POSITION_FOLLOWING) && (!sn || ra.nextElementSibling === sn)),
    stayinfo: !!B.querySelector('.stayinfo .fmemo, .stayinfo [data-fmemo], .stayinfo .chip.auto, .fmed'), crule: !!B.querySelector('.crule'), foldHist: (B.querySelector('details[data-rfold="hist"]') || {}).open, rhBox: !!B.querySelector('#rhBox'), sendInInfo: B.querySelectorAll('.stayinfo [data-svc="send"], .stayinfo [data-svc="unsend"], .stayinfo .notechip').length, fmed: !!B.querySelector('.fmed'), vipbox: [...B.querySelectorAll('.vipbox')].filter(x => !x.classList.contains('crule')).length,
    gedit: [...B.querySelectorAll('[data-gedit]')].map(b => b.textContent.trim()), rs: (B.querySelector('.rs') || {}).textContent || '',
    openList: !!B.querySelector('.list .task'), w: document.getElementById('dlg').scrollWidth, cw: document.getElementById('dlg').clientWidth,
    minH: ra ? Math.min(...[...ra.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)) : null };
});
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (role, who, vp) => {
    const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', mg: '관리' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE); if (who) await login(p, who); await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(700);
    return { ctx, p };
  };
  const FO = { uid: 'u-f', name: '이프론', dept: 'FO' };
  { const { ctx, p } = await start('fo', FO);
    await openRoom(p, ST); let d = await dlg(p);
    rec('① 재실 방: [재실 안내 보냄] · [전체재실로/재실청소로 바꾸기] 한 줄이 [청소 요청 입력하기] 바로 위', d.racts && d.racts.some(t => t === '재실 안내 보냄') && d.racts.some(t => /전체재실로 바꾸기|재실청소로 바꾸기/.test(t)) && d.above, JSON.stringify(d.racts) + ' above=' + d.above);
    rec('⑦ 378 객실 창: 고정 청소 규칙 칸 · 고정 메모(꼬리표 · 고치기 칸) 없음', !d.stayinfo && !d.crule, JSON.stringify({ s: d.stayinfo, c: d.crule }));
    rec('⑧ 379 객실 이력 · 최근 내 기록은 접힘(이력 목록 없음)', d.foldHist === false && !d.rhBox, JSON.stringify({ f: d.foldHist, rh: d.rhBox }));
    await p.evaluate(() => { const s = document.querySelector('#dlgBody details[data-rfold="hist"] > summary'); if (s) s.click(); }); await p.waitForTimeout(700);
    { const d2 = await dlg(p); rec('⑧ 379 [객실 이력] 누르면 펼쳐지고 목록이 나옴', d2.foldHist === true && d2.rhBox, JSON.stringify({ f: d2.foldHist, rh: d2.rhBox }));
      await p.evaluate(() => { const s = document.querySelector('#dlgBody details[data-rfold="hist"] > summary'); if (s) s.click(); }); await p.waitForTimeout(300); }
    // ⑨ 377 룸체인지 → 2026-12-21 결정 399: 사유별 알림(리터치 = 키핑 · 시설 점검 = 시설 · 그 밖 = 업무 없음, 기록만)
    { const FREE = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k) && !rooms[k]).sort()[0];
      await p.evaluate(() => { window.__rcNotes = []; const A = window.OPS.Audit = window.OPS.Audit || {}; A.note = async (act, info) => { window.__rcNotes.push([act, info]); return 1; }; });
      const seen = new Set(Object.keys(await p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'))));   // 앞 등록의 업무가 늦게 저장돼도 다음 등록에 섞이지 않게
      const rc = async why => {
        await p.locator('#dlgBody [data-rcroom="open"]').click(); await p.waitForTimeout(500);
        const opts = await p.evaluate(() => [...document.querySelectorAll('#rcRmWhy option')].map(o => o.value + '=' + o.textContent.trim()));
        await p.evaluate(([no, w]) => { const i = document.getElementById('rcRmToNo'); i.value = no; i.dispatchEvent(new Event('input', { bubbles: true })); const sb = document.getElementById('rcRmToB'); if (sb) { sb.value = 'main'; sb.dispatchEvent(new Event('change', { bubbles: true })); } { const y = document.getElementById('rcRmWhy'); y.value = w; y.dispatchEvent(new Event('change', { bubbles: true })); } }, [FREE.split('-')[1], why]);
        await p.locator('#dlgBody [data-rcroom="save"]').click(); await p.waitForTimeout(1200);
        const n1 = await p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'));
        let add = []; for (let k = 0; k < 8; k++) {   // 업무 저장이 늦게 닿을 수 있어 잠깐 기다려 봄(업무가 없는 사유는 끝까지 0이어야 함)
          const n2 = await p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'));
          const ks = Object.keys(Object.assign({}, n1, n2)).filter(k => !seen.has(k)); add = ks.map(k => Object.assign({ _k: k }, n2[k] || n1[k])); if (add.length) break; await p.waitForTimeout(400); }
        add.forEach(t => seen.add(t._k));
        const line = await p.evaluate(() => ((document.querySelector('#dlgBody .rcresv') || {}).innerText || ''));
        const open = await p.evaluate(() => !!document.querySelector('#dlgBody .rcbox'));
        return { add, line, open, opts };
      };
      const r0 = await rc('');
      rec('⑨ 399 사유를 안 고르면 등록 안 됨(업무 0 · 창 그대로)', r0.add.length === 0 && r0.open && r0.opts[0] === '=사유를 고르세요', JSON.stringify({ n: r0.add.length, open: r0.open, o: r0.opts[0] }));
      await p.locator('#dlgBody [data-rcroom="cancel"]').click(); await p.waitForTimeout(300);
      const g = await rc('guest');
      rec('⑨ 399 고객 변심 · 요청 → 업무 · 알림 없음 + 결과 줄 "예약표에서도 …호로 고쳐 주세요"', g.add.length === 0 && /예약표에서도 .*\d+호로 고쳐 주세요/.test(g.line), JSON.stringify({ n: g.add.length, line: g.line }));
      { await closeDlg(p); await kick(p);
        const tl = await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (!e) return null; const q = s => (e.querySelector(s) || {}).textContent || ''; return { w: q('.bsw'), t: q('.bst'), txt: e.innerText.replace(/\s+/g, ' ') }; }, ST);
        const svc = await p.evaluate(([D, id]) => window.OPS.Store.get('roomSvc', D + '__' + id), [D, ST]);
        rec('⑨ 400 고객 변심도 판 옛 방 = "룸체인지 · 예약표 반영 대기"(업무 없이 등록 기록 rmChg만 읽음, 새 방 · 사유 · 누가만)', tl && /룸체인지/.test(tl.txt) && /예약표 반영 대기/.test(tl.txt) && svc && svc.rmChg && svc.rmChg.to === FREE && svc.rmChg.why === 'guest' && svc.rmChg.live === true && Object.keys(svc.rmChg).every(k => ['to', 'why', 'live', 'at', 'by', 'uid', 'role'].includes(k)), JSON.stringify({ tl, rm: svc && svc.rmChg }));
        await openRoom(p, ST);
        const cib = await p.evaluate(() => (document.querySelector('#dlgBody .cibox') || {}).innerText || '');
        rec('⑨ 400 객실 창: "룸체인지로 비운 방 — 손님은 ○○호 · 예약표 반영되면 사라짐"', /룸체인지로 비운 방/.test(cib) && /사라집니다/.test(cib), cib.slice(0, 80)); }
      const h = await rc('retouch');
      rec('⑨ 399 리터치 → 키핑 업무 1건(옛 방 중간점검, 이 방 → 새 방) · 시설 업무 없음', h.add.length === 1 && h.add[0].toDept === 'HK' && /^룸체인지 .*중간점검\(리터치\)/.test(h.add[0].title) && h.add[0].roomId === ST && h.add[0].toRoomId === FREE, JSON.stringify(h.add.map(t => [t.title, t.toDept, t.roomId, t.toRoomId])));
      const f = await rc('facility');
      rec('⑨ 399 시설 점검 → 시설 업무 1건 · 키핑 업무 없음', f.add.length === 1 && f.add[0].toDept === 'FM' && f.add[0].roomId === ST, JSON.stringify(f.add.map(t => [t.title, t.toDept])));
      // 2026-12-21 리허설 R8: 새 방이 오늘 퇴실 · 정비 전이면 결과 줄에 "정비 전 방 — 키핑 확인 필요"(막지는 않음). 빈 방이면 그 줄 없음
      { const OUT = ids.find(k => /퇴실/.test(rooms[k].stay || '') && k !== ST);
        await p.locator('#dlgBody [data-rcroom="open"]').click(); await p.waitForTimeout(500);
        await p.evaluate(no => { const i = document.getElementById('rcRmToNo'); i.value = no; i.dispatchEvent(new Event('input', { bubbles: true })); const sb = document.getElementById('rcRmToB'); if (sb) { sb.value = 'main'; sb.dispatchEvent(new Event('change', { bubbles: true })); } { const y = document.getElementById('rcRmWhy'); y.value = 'guest'; y.dispatchEvent(new Event('change', { bubbles: true })); } }, OUT.split('-')[1]);
        const wInfo = () => p.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? { t: d.innerText.replace(/\s+/g, ' '), go: (d.querySelector('[data-warn="1"]') || {}).textContent || '' } : null; });
        // 2026-12-22 리허설 B1: 객실 창 길도 등록 전에 결정 420 경고 창(옛 도구 길과 같은 문구) — [취소] = 등록 0 · 업무 0, [그래도 등록] = 등록
        const nT0 = Object.keys(await p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'))).length;
        await p.locator('#dlgBody [data-rcroom="save"]').click(); await p.waitForTimeout(600);
        const wb1 = await wInfo(p); if (wb1) { await p.locator('#warnDlg [data-warn="0"]').click(); await p.waitForTimeout(500); }
        const nb1 = (await p.evaluate(() => window.__rcNotes.length)), stillOpen = await p.evaluate(() => !!document.querySelector('#dlgBody .rcbox'));
        const nT1 = Object.keys(await p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'))).length;
        rec('⑨ B1 객실 창 [룸체인지 등록] → 새 방이 정비 전이면 등록 전 경고 창("룸체인지를 등록할까요?" · [그래도 등록]) · [취소] = 등록 0(감사 기록 · 업무 그대로, 창 그대로)', wb1 && /룸체인지를 등록할까요/.test(wb1.t) && /그래도 등록/.test(wb1.go) && nb1 === 3 && nT1 === nT0 && stillOpen, JSON.stringify({ wb1, nb1, nT0, nT1, stillOpen }));
        await p.locator('#dlgBody [data-rcroom="save"]').click(); await p.waitForTimeout(600);
        const wb2 = await wInfo(p); if (wb2) { await p.locator('#warnDlg [data-warn="1"]').click(); }
        await p.waitForTimeout(1200);
        const line8 = await p.evaluate(() => ((document.querySelector('#dlgBody .rcresv') || {}).innerText || ''));
        rec('⑨ R8 정비 전 방(오늘 퇴실 · 입실 가능 전)으로 [그래도 등록] → 결과 줄 "정비 전 방 — 키핑 확인 필요" · 빈 방일 때는 경고 창 · 그 줄 없음', !!wb2 && /정비 전 방 — 키핑 확인 필요/.test(line8) && !/정비 전 방/.test(g.line), JSON.stringify({ wb2: !!wb2, line8, g: g.line })); }
      const notesAll = await p.evaluate(() => window.__rcNotes), notes = notesAll.filter(n => n[0] === 'room_change'), skips = notesAll.filter(n => n[0] === 'warn_skip');
      rec('⑨ B1 [그래도 등록] = 경고 무시 기록 warn_skip 1번(target rcto · 새 방)', skips.length === 1 && skips[0][1].target === 'rcto' && /notready/.test(skips[0][1].kind), JSON.stringify(skips));
      rec('⑨ 399 등록마다 감사 기록 한 줄(room_change · 사유 · 옛 방 → 새 방, 손님 정보 없음)', notes.length === 4 && notes.slice(0, 3).every(n => n[0] === 'room_change' && n[1].room === ST && n[1].target === FREE) && notes.map(n => n[1].kind).join() === 'guest,retouch,facility,guest' && notes.every(n => Object.keys(n[1]).every(k => ['kind', 'room', 'target', 'dept'].includes(k))), JSON.stringify(notes));
      await closeDlg(p); }
    rec('② 「인수인계 정리」 칸 없음', !d.h4.some(t => /인수인계 정리/.test(t)), d.h4.join(' | '));
    rec('② 열린 업무 칸 = 업무가 있을 때만(제목과 목록이 함께)', d.h4.some(t => /^열린 업무/.test(t)) === d.openList, JSON.stringify({ h: d.h4.filter(t => /열린 업무/.test(t)), list: d.openList }));
    rec('③ 예약자 정보 단추 이름 [메모 수정]', d.gedit.includes('메모 수정') && !d.gedit.includes('고치기'), JSON.stringify(d.gedit));
    rec('⑤ 프론트: [판매 중지 지정] 단추 없음(시설 · 관리만)', !d.racts.includes('판매 중지 지정'), JSON.stringify(d.racts));
    // 열린 업무 있는 방: 이 방으로 업무 하나
    await p.evaluate(async ([id]) => { const M = window.OPS.Store; const no = id.split('-')[1]; const g = window.__guardRole; window.__guardRole = 'FO';
      await M.set('tasks', 't-rc1', { id: 't-rc1', title: '가짜 업무', room: no, roomId: id, kind: '기타', priority: '보통', status: '접수', fromDept: 'FO', toDept: 'HK', createdAt: Date.now(), propertyId: 'main' }); window.__guardRole = g; }, [ST]);
    await p.waitForTimeout(800); await openRoom(p, ST); d = await dlg(p);
    rec('② 열린 업무가 생기면 「열린 업무」 칸이 보임', d.h4.some(t => /^열린 업무/.test(t)) && d.openList, d.h4.join(' | '));
    // ⑤ VIP
    await p.locator('#dlgBody [data-vipopen]').click(); await p.waitForTimeout(400);
    d = await dlg(p);
    rec('⑤ [VIP 지정] 누르면 지정 칸 펼침', d.vipbox === 1, 'vipbox=' + d.vipbox);
    await p.locator('#dlgBody .vipbox [data-svc="vipset"]').click(); await p.waitForTimeout(900);
    await openRoom(p, ST); d = await dlg(p);
    rec('⑤ VIP 지정 뒤: 상태 칩 줄 "VIP · …" · 큰 VIP 칸 없음 · [VIP 해제] 한 줄 단추', /VIP ·/.test(d.rs) && d.vipbox === 0 && d.racts.includes('VIP 해제'), JSON.stringify({ rs: d.rs, v: d.vipbox, a: d.racts }));
    await closeDlg(p);
    // ④ 노쇼
    await openRoom(p, IN);
    const ci = await p.evaluate(() => [...document.querySelectorAll('#dlgBody .cibox button')].map(b => b.textContent.trim()));
    rec('④ 오늘 입실 방: [입실] 옆 [노쇼]', ci.join() === '입실,노쇼', JSON.stringify(ci));
    await p.locator('#dlgBody .cibox [data-nsdo="1"]').click();
    await p.waitForFunction(() => !!document.querySelector('#dlgBody .cibox [data-nsdo="0"]'), null, { timeout: 8000 }).catch(() => {});
    const n1 = await svcDoc(p, IN), box = await p.evaluate(() => (document.querySelector('#dlgBody .cibox') || {}).innerText || '');
    rec('④ [노쇼] → 그날 roomSvc ns(누가 · 언제) · 객실 창에 "노쇼 · [노쇼 취소]"', n1 && n1.ns && n1.ns.at > 0 && /노쇼 취소/.test(box), JSON.stringify({ ns: n1 && n1.ns && Object.keys(n1.ns), box: box.slice(0, 60) }));
    await p.locator('#dlgBody .cibox [data-nsdo="0"]').click({ timeout: 5000 }).catch(() => {});
    await p.waitForFunction(() => !!document.querySelector('#dlgBody .cibox [data-nsdo="1"]'), null, { timeout: 8000 }).catch(() => {});
    const n2 = await svcDoc(p, IN);
    rec('④ [노쇼 취소] → ns 지움', n2 && !n2.ns, JSON.stringify(n2 && n2.ns));
    await ctx.close(); }
  // ⑤ 관리: 판매 중지 한 줄 단추 → 상태 칩
  { const { ctx, p } = await start('mg', { uid: 'u-m', name: '김관리', dept: 'MG' });
    await openRoom(p, ST); let d = await dlg(p);
    const has = d.racts && d.racts.includes('판매 중지 지정');
    if (has) { await p.evaluate(() => { window.prompt = () => '가짜 사유'; }); await p.locator('#dlgBody .racts [data-ooo="set"]').click(); await p.waitForTimeout(400); if (await p.locator('#warnDlg[open] [data-warn="1"]').count()) await p.locator('#warnDlg [data-warn="1"]').click(); /* 결정 420 · 424: 손님 있는 방 판매 중지 = 경고 → [그래도 판매 중지] */ await p.waitForTimeout(900); await openRoom(p, ST); d = await dlg(p); }
    rec('⑤ 관리: [판매 중지 지정] 한 줄 단추 → 상태 칩 "판매 중지 · n일째" · [판매 중지 해제]', has && /판매 중지 · \d+일째/.test(d.rs) && d.racts.includes('판매 중지 해제'), JSON.stringify({ has, rs: d.rs, a: d.racts }));
    await closeDlg(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await p.waitForTimeout(900);
    // 2026-12-23 결정 473: 제목 글(h2)을 빼고 맨 위 보기 단추의 눌린 「청소표」가 제목을 대신한다 — 둘 중 정확히 하나, 첫 화면에 보여야 한다
    const h = await p.evaluate(() => [...document.querySelectorAll('#view h1,#view h2,#view .viewsw [aria-pressed="true"]')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }).map(x => x.textContent.trim()).filter(t => /청소/.test(t)));
    rec('⑩ 373 청소표 화면 제목 하나(눌린 보기 「청소표」), 「청소·재실」 없음', h.filter(t => t === '청소표').length === 1 && !h.some(t => /청소·재실/.test(t)), JSON.stringify(h));
    await p.evaluate(id => { const b = document.querySelector(`#ctCard [data-ctmemo="${id}"]`); if (b) b.click(); }, ST); await p.waitForTimeout(700);
    const cr = await p.evaluate(() => { const r = document.querySelector('#ctCard .ctmedr .ctrule .crule'); return r ? r.textContent.replace(/\s+/g, ' ').slice(0, 60) : ''; });
    rec('⑦ 378 청소표 표 ✎ 창 안에 고정 청소 규칙 칸', /고정 청소 규칙/.test(cr), cr);
    await ctx.close(); }
  // ⑥ 휴대폰
  { const { ctx, p } = await start('fo', FO, { width: 390, height: 844 });
    await openRoom(p, ST); const d = await dlg(p);
    rec('⑥ 390px: 창 가로 넘침 0 · 한 줄 단추 44px 이상', d.w <= d.cw + 1 && d.minH >= 44, JSON.stringify({ w: d.w, cw: d.cw, h: d.minH }));
    await ctx.close(); }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0');
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
