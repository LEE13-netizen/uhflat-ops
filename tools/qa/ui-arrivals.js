// 2026-12-18 대표 결정 284 화면 시험 — 「오늘 입실」 목록 · 방 상태 한 함수(roomPhase) · 윙스 대조 · [목록에 없는 손님]
//   설계: docs/금일입실-284-설계메모.md. 서버 함수(guest_* · audit_note)는 화면 안에 가짜로 둔다(시험 DB · 운영 DB에 연결하지 않음). 이름 · 번호는 모두 지어낸 값.
//   ① 프론트 개인 계정: 판 [입실 예정] → 판 위 「오늘 입실」 카드 · 줄(호수 · 성함 · 박수 · 플랫폼 · 방 준비) · 퇴실→입실 방은 "퇴실 처리 뒤"
//   ② 목록 [입실] 1번 → roomSvc ci · 줄이 「처리함」으로 · 판 "입실 완료"(2026-12-19 결정 357 = 가 — 오늘 입실은 초록, 연박은 "투숙 중") · [입실 취소]로 되돌림
//   ③ 윙스 금일입실 보고서(1~2행 제목 · 3행 칸 이름) 올리기 → 맞음 ✓ · 박수 다름 ⚠ · 윙스에만 1건 · 금액 · 전화 칸은 저장 안 함(sessionStorage에 없음) · audit_note 건수만
//   ④ 윙스 전체 고객 목록 모양(상태 칸 · 지난 입실 포함)도 같은 대조
//   ⑤ [목록에 없는 손님] → "예약표에 먼저" 안내 · audit_note(건수만)
//   ⑥ [노쇼](288 = 가, DB 규칙 0073) 1번 + 확인 → roomSvc ns · 판 "공실 · 노쇼" · 「처리함」 · [노쇼 취소]로 되돌림
//   ⑩ 결정 286 = 가: 06:00 전 어제 입실 줄 [입실] · [노쇼](어제 날짜 기록) · 06:00 뒤 "어제 입실 처리 안 된 방 — 확인 필요"(단추 없음) · ⑪ 285 = 가 윙스 대조 시각 안내
//   ⑦ 공용 PIN 계정: 목록 · [입실]은 보이고 성함 칸은 비어 있음 / ⑧ 키핑: 카드 없음 · guest_recon 부르지 않음
//   ⑨ 휴대폰 390px: 줄 넘침 0 · [입실] 44px 이상
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const INS = ids.filter(k => rooms[k].stay === '입실'), IN = INS[0], IN2 = INS[1], OI = ids.find(k => rooms[k].stay === '퇴실·입실'), ST = ids.find(k => rooms[k].stay === '연박');
const FREES = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k) && !rooms[k]).sort(), FREE = FREES[0], FREE2 = FREES[1];
const no = id => id.split('-')[1];
const FAKE = ([full, L]) => {
  const G = window.__g = { calls: [], notes: [] };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); }, maybeSingle() { return Promise.resolve({ data: null }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push(fn);
    if (fn === 'audit_note') { G.notes.push([a.p_act, a.p]); return { data: 1, error: null }; }
    if (fn === 'guest_recon') { const rows = L.filter(g => g.ci >= a.p_from && g.ci <= a.p_to).map(g => full ? g : Object.assign({}, g, { name: undefined, resKey: undefined })); return { data: { rows, full, n: rows.length, lastSync: null }, error: null }; }
    if (fn === 'guest_board') return { data: { rows: [] }, error: null };
    return { data: { rows: [] }, error: null };
  } };
};
const login = (p, o) => p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); const n = document.getElementById('myName'); if (n) n.value = o.name; }, o);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const tile = (p, id) => p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (!e) return null; const w = e.querySelector('.bsw'), t = e.querySelector('.bst'); return { w: w ? w.textContent : '', tag: t ? t.textContent : '' }; }, id);
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const card = p => p.evaluate(() => { const c = document.querySelector('.arrcard'); if (!c) return null;
  const row = r => ({ no: r.querySelector('.arr-no').textContent.trim(), nm: r.querySelector('.arr-nm').textContent.trim(), mt: r.querySelector('.arr-mt').textContent.trim(), rd: r.querySelector('.arr-rd').textContent.trim(), w: (r.querySelector('.arr-w') || {}).textContent || '', act: r.querySelector('.arr-act').textContent.replace(/\s+/g, ' ').trim(), btn: [...r.querySelectorAll('[data-cido]')].map(b => b.dataset.cido + ':' + b.dataset.id), ns: [...r.querySelectorAll('[data-nsdo]')].map(b => b.dataset.nsdo + ':' + b.dataset.id), date: ((r.querySelector('[data-cido],[data-nsdo]') || {}).dataset || {}).date || '' });
  return { h: c.querySelector('#arrH').textContent.replace(/\s+/g, ' ').trim(), sync: c.querySelector('.arrsync').textContent.replace(/\s+/g, ' '), todo: [...c.querySelectorAll(':scope > .arrlist > .arr-r')].map(row), done: [...c.querySelectorAll('.arrdone .arr-r')].map(row), wonly: (c.querySelector('.arrwonly summary') || {}).textContent || '', text: c.innerText.replace(/\s+/g, ' ') }; });
const rowOf = (c, id) => c && c.todo.concat(c.done).find(r => r.btn.some(b => b.endsWith(':' + id)) || r.no.endsWith(no(id)));
// 윙스 파일을 화면 안 XLSX로 만든다(손님 값은 지어낸 것). kind = today(금일입실 보고서) | all(전체 고객 목록)
const wingsFile = async (p, kind, rows) => {
  const b64 = await p.evaluate(async ([kind, rows]) => { await window.OPS.Rooms.need('xlsx'); const X = window.XLSX;
    const head = kind === 'today' ? ['기능', '귀빈', '예약번호', '단체 ID', '객실번호', '고객명', '입실일자', '입실시간', '퇴실일자', '퇴실시간', '박수', '객실타입', '서비스코드', '객실수', '고객수', '객실료', '서비스', '합계', '거래처', '요금타입', '패키지', '방문수', '비고', '예약자', '예약자전화']
      : ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '거래처', '총금액'];
    const aoa = [['입실 - 금일입실'], ['UH 서초(가짜)'], head].concat(rows.map(r => head.map(h => ({ 예약번호: r.res, 객실번호: r.room, 고객명: r.name, 입실일자: r.ci, 퇴실일자: r.co, 박수: r.n, 거래처: r.partner || '아고다', 객실료: 99000, 합계: 99000, 총금액: 99000, 예약자전화: '01099998888', 상태: r.st || 'RR' }[h] ?? ''))));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'S');
    const u8 = new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })); let s = ''; u8.forEach(c => { s += String.fromCharCode(c); }); return btoa(s); }, [kind, rows]);
  await p.setInputFiles('#arrWf', { name: kind === 'today' ? 'wings-today.xlsx' : 'wings-all.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(b64, 'base64') });
  await p.waitForTimeout(1500);
};
const dplus = n => new Date(Date.parse(D + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const LIST = [
  { room: IN, ci: D, out: dplus(2), nights: 2, platform: '아고다', state: 'future', name: '가짜오늘', resKey: 'ZZ0001', resLast4: '0001' },
  { room: IN2, ci: D, out: dplus(3), nights: 3, platform: '부킹닷컴', state: 'future', name: 'FAKE, ALEX', resKey: 'ZZ0002', resLast4: '0002' },
  { room: OI, ci: D, out: dplus(1), nights: 1, platform: '야놀자', state: 'future', name: '가짜퇴입', resKey: 'ZZ0003', resLast4: '0003' },
  { room: ST, ci: dplus(-1), out: dplus(1), nights: 2, platform: '아고다', state: 'stay', name: '가짜연박', resKey: 'ZZ0004', resLast4: '0004' }
].filter(g => g.room);
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (role, full, who, vp, time) => {
    const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(time || `${D}T15:00:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', hk: '키핑' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    for (const u of ['js/settle/sdb.js', 'settle/db-recon.js', 'web/audit.js']) await p.addScriptTag({ url: u });   // 시험 페이지(local.html)의 고정 스크립트 목록에 없는 파일 — 운영 index.html은 OPS_APP_SCRIPTS로 불러옴
    await p.evaluate(FAKE, [full, LIST]); if (who) await login(p, who); await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(500);
    await p.evaluate(() => { const c = document.querySelector('button[data-bf="c-in"]'); if (c) c.click(); }); await p.waitForTimeout(900);
    await kick(p);
    return { ctx, p };
  };
  const FO = { uid: 'u-f', name: '이프론', dept: 'FO' };
  { const { ctx, p } = await start('fo', true, FO);
    let c = await card(p), r1 = rowOf(c, IN), ro = OI && rowOf(c, OI);
    rec('① 판 [입실 예정] → 「오늘 입실」 카드 · 제목 "오늘 입실 n실 · 남음 n"', c && /오늘 입실 \d+실 · 남음 \d+/.test(c.h) && c.todo.length >= 2, c && c.h);
    rec('① 줄: 호수 · 성함 · 박수 · 플랫폼 · 방 준비 · [입실] 1개', r1 && r1.nm === '가짜오늘' && /2박 · 아고다/.test(r1.mt) && r1.rd && r1.btn.join() === '1:' + IN, JSON.stringify(r1));
    rec('① 퇴실→입실 방: 퇴실 처리 전에는 [입실] 없음 · "퇴실 처리 뒤"', !OI || (ro && ro.btn.length === 0 && /퇴실 처리 뒤/.test(ro.act) && ro.rd === '퇴실 처리 전'), JSON.stringify(ro));
    rec('⑥ [노쇼]는 입실 대기 줄마다 1개 · 퇴실 처리 전 줄에는 없음', r1 && r1.ns.join() === '1:' + IN && (!ro || !ro.ns.length), JSON.stringify({ r1: r1 && r1.ns, ro: ro && ro.ns }));
    rec('⑪ 285 = 가: 14:00 지난 뒤 아직 안 올렸으면 "윙스 대조 시각입니다(14:00)"', /윙스 대조 시각입니다\(14:00\)/.test(c.text), c.text.slice(0, 160));
    // ② [입실]
    await p.evaluate(id => { const b = document.querySelector(`.arrcard [data-cido="1"][data-id="${id}"]`); if (b) b.click(); }, IN); await p.waitForTimeout(800); await kick(p);
    const d1 = await svcDoc(p, IN); c = await card(p); const t1 = await tile(p, IN), done1 = c && c.done.find(r => r.btn.some(b => b === '0:' + IN));
    rec('② 목록 [입실] 1번 → roomSvc ci(누가 · 언제) · 줄이 「처리함」(✓ 입실 시각 · [입실 취소]) · 판 "입실 완료"(357)', d1 && d1.ci && /이프론/.test(JSON.stringify(d1.ci)) && done1 && /✓ 입실/.test(done1.act) && t1 && t1.w === '입실 완료', JSON.stringify({ t1, done1 }));
    const fl = await p.evaluate(() => (document.querySelector('.flash, #flash, [role="status"].toast') || {}).textContent || document.body.innerText.match(/입실 — 판에 "입실 완료"[^\n]*/)?.[0] || '');
    rec('② 누른 뒤 한 줄 안내("○○호 입실 — 판에 \"입실 완료\"")', /입실 — 판에 "입실 완료"/.test(fl), fl.slice(0, 80));
    await p.evaluate(id => { const d = document.querySelector('.arrdone'); if (d) d.open = true; const b = document.querySelector(`.arrcard [data-cido="0"][data-id="${id}"]`); if (b) b.click(); }, IN); await p.waitForTimeout(800); await kick(p);
    const d2 = await svcDoc(p, IN); c = await card(p); const t2 = await tile(p, IN);
    rec('② [입실 취소] → ci 지움 · 줄이 다시 남은 입실로 · 판 "공실 · 입실 대기"', d2 && !d2.ci && rowOf(c, IN) && c.todo.some(r => r.btn.includes('1:' + IN)) && t2.w === '공실' && t2.tag === '입실 대기', JSON.stringify(t2));
    // ③ 윙스 금일입실 보고서(대표 답 12/18: 예약은 윙스 자동, 객실 배정은 예약표 먼저 → 칸마다 고칠 곳 문구)
    await wingsFile(p, 'today', [{ res: 'ZZ0001', room: no(IN), name: '가짜오늘', ci: D, co: dplus(2), n: 2 },
      IN2 && { res: 'ZZ0002', room: no(FREE2), name: 'FAKE ALEX', ci: D, co: dplus(3), n: 3, partner: '부킹닷컴' },   // 호수만 다름
      OI && { res: 'ZZ0003', room: '', name: '가짜퇴입', ci: D, co: dplus(1), n: 1 },   // 윙스 객실 배정 전(빈칸)
      { res: 'ZZ0009', room: no(FREE), name: '가짜윙스만', ci: D, co: dplus(1), n: 1 },   // 예약표에 아직 배정 안 됨
      { res: 'ZZ0098', room: '', name: '가짜빈칸만', ci: D, co: dplus(1), n: 1 }].filter(Boolean));   // 배정 전 + 예약표에도 없음
    c = await card(p); const w1 = rowOf(c, IN), w2 = IN2 && rowOf(c, IN2), wo = OI && rowOf(c, OI);
    const un = await p.evaluate(() => (document.querySelector('.arrun') || {}).textContent || '');
    rec('③ 맞는 줄 ✓ · 호수만 다름 → "실제 들어간 방 확인 → 틀린 쪽 고치기" · 윙스 객실 빈칸 → "윙스 배정 전"(다름 아님)', w1 && /✓ 윙스/.test(w1.w) && (!IN2 || /⚠ 실제 들어간 방 확인 → 틀린 쪽\(예약표 · 윙스\) 고치기/.test(w2.w)) && (!OI || (wo.w === '윙스 배정 전')), JSON.stringify({ w1: w1 && w1.w, w2: w2 && w2.w, wo: wo && wo.w }));
    rec('③ 맨 위 크게 "배정 안 된 오늘 입실 2건 — 예약표에 아직 배정 안 됨 — 예약표에 적기"(호수 없는 줄은 예약번호 뒤 4자리)', /배정 안 된 오늘 입실 2건/.test(un) && /예약표에 적기/.test(un) && /…0098/.test(un) && /금일입실/.test(c.sync), un.slice(0, 160) + ' | ' + c.sync);
    const ss = await p.evaluate(() => Object.keys(sessionStorage).filter(k => /^opsArrWings:/.test(k)).map(k => sessionStorage.getItem(k)).join(''));
    const notes = await p.evaluate(() => window.__g.notes);
    rec('③ 저장: 이 탭 sessionStorage에 성함 · 전체 예약번호 · 금액 · 전화 없음 · audit_note = 건수만', ss && !/가짜|FAKE|ZZ000|99000|0109999/.test(ss) && notes.some(([a, x]) => a === 'wings_check' && x.rows >= 2 && Object.keys(x).every(k => ['kind', 'rows', 'n'].includes(k))), ss.slice(0, 120) + ' | ' + JSON.stringify(notes));
    // ④ 전체 고객 목록 모양: 박수 다름 → "예약표 확인" · 윙스에 없는 오늘 입실 → "윙스에 없는 예약 — 취소 · 오기 확인" · 지난 예약은 빼고
    await wingsFile(p, 'all', [{ res: 'ZZ0001', room: no(IN), name: '가짜오늘', ci: D, co: dplus(3), n: 3 }, ST && { res: 'ZZ0004', room: no(ST), name: '가짜연박', ci: dplus(-1), co: dplus(1), n: 2 }, IN2 && { res: 'ZZ0002', room: no(IN2), name: 'FAKE', ci: D, co: dplus(3), n: 3 }, { res: 'ZZ0077', room: no(FREE), name: '지난손님', ci: dplus(-9), co: dplus(-7), n: 2 }].filter(Boolean));
    c = await card(p); const a1 = rowOf(c, IN), ao = OI && rowOf(c, OI);
    rec('④ 전체 고객 목록: 박수 다름 → "예약표 확인"(박수 예약표 2박 · 윙스 3박) · 윙스에 없는 입실 → "윙스에 없는 예약 — 취소 · 오기 확인"', c && /전체 고객 목록/.test(c.sync) && /⚠ 예약표 확인/.test(a1.w) && /박수 예약표 2박 · 윙스 3박/.test(a1.w) && (!OI || /윙스에 없는 예약 — 취소 · 오기 확인/.test(ao.w)) && !(await p.evaluate(() => [...document.querySelectorAll('.arrcard .arrun')].some(e => /배정 안 된 오늘 입실/.test(e.textContent)))), JSON.stringify({ a1: a1 && a1.w, ao: ao && ao.w, sync: c && c.sync }));
    // ⑤ 목록에 없는 손님
    await p.evaluate(() => { const b = document.querySelector('.arrcard [data-arrmiss]'); if (b) b.click(); }); await p.waitForTimeout(500);
    const body = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')), n2 = await p.evaluate(() => window.__g.notes.filter(([a]) => a === 'arrival_missing'));
    rec('⑤ [목록에 없는 손님] → "예약표에 먼저 적으세요 → 보통 15분 안에" · audit_note 건수만', /예약표에 먼저 적으세요/.test(body) && n2.length === 1 && JSON.stringify(n2[0][1]) === '{"kind":"arrivals","n":1}', JSON.stringify(n2));
    // ⑪ 올린 뒤에는 안내가 사라짐
    rec('⑪ 윙스를 올린 뒤에는 대조 시각 안내 없음', !/윙스 대조 시각입니다/.test(c.text), '');
    // ⑥ [노쇼] 1번 + 확인(창은 시험이 자동 수락) → ns · 판 · 처리함 → [노쇼 취소]
    if (IN2) {
      await p.evaluate(id => { const b = document.querySelector(`.arrcard [data-nsdo="1"][data-id="${id}"]`); if (b) b.click(); }, IN2); await p.waitForTimeout(800); await kick(p);
      const d3doc = await svcDoc(p, IN2), t3 = await tile(p, IN2); c = await card(p); const d3 = c && c.done.find(r => r.no.endsWith(no(IN2)));
      rec('⑥ [노쇼] → 그날 roomSvc ns(누가 · 언제) · 판 "공실 · 노쇼" · 「처리함」 "노쇼" + [노쇼 취소] · [입실] 없음', d3doc && d3doc.ns && /이프론/.test(JSON.stringify(d3doc.ns)) && t3 && t3.w === '공실' && t3.tag === '노쇼' && d3 && /노쇼/.test(d3.act) && !d3.btn.length && d3.ns.join() === '0:' + IN2, JSON.stringify({ t3, d3 }));
      await p.evaluate(id => { const d = document.querySelector('.arrdone'); if (d) d.open = true; const b = document.querySelector(`.arrcard [data-nsdo="0"][data-id="${id}"]`); if (b) b.click(); }, IN2); await p.waitForTimeout(800); await kick(p);
      const d4 = await svcDoc(p, IN2), t4 = await tile(p, IN2);
      rec('⑥ [노쇼 취소] → ns 지움 · 판 다시 "공실 · 입실 대기"', d4 && !d4.ns && t4 && t4.tag === '입실 대기', JSON.stringify(t4));
    }
    await ctx.close(); }
  // ⑦ 공용 PIN 계정(부서 계정)
  { const { ctx, p } = await start('fo', false, { uid: 'u-pin', name: '프론트 공용', dept: 'FO', kind: 'dept' });
    const c = await card(p), r1 = rowOf(c, IN);
    rec('⑦ 공용 PIN 계정: 목록 · [입실]은 보임 · 성함 칸 비어 있음("성함은 개인 계정에서")', r1 && r1.btn.join() === '1:' + IN && !/가짜오늘/.test(c.text) && /성함은 개인 계정에서|—/.test(r1.nm), JSON.stringify(r1));
    await ctx.close(); }
  // ⑧ 키핑
  { const { ctx, p } = await start('hk', true, null);
    const c = await card(p), calls = await p.evaluate(() => window.__g.calls.filter(f => f === 'guest_recon').length);
    rec('⑧ 키핑: 「오늘 입실」 카드 없음 · guest_recon 부르지 않음', !c && calls === 0, JSON.stringify({ c: !!c, calls }));
    await ctx.close(); }
  // ⑨ 휴대폰
  { const { ctx, p } = await start('fo', true, FO, { width: 390, height: 844 });
    const m = await p.evaluate(() => { const c = document.querySelector('.arrcard'); if (!c) return null; const rs = [...c.querySelectorAll('.arr-r')];
      return { n: rs.length, over: rs.filter(r => r.scrollWidth > r.clientWidth + 1 || r.getBoundingClientRect().right > window.innerWidth + 1).length, cardOver: c.scrollWidth > c.clientWidth + 1, minBtn: Math.min(...[...c.querySelectorAll('.arr-act .btn, .arrup, .arrmiss .btn')].map(b => b.getBoundingClientRect().height)) }; });
    rec('⑨ 휴대폰 390px: 줄 · 카드 넘침 0 · 단추 44px 이상', m && m.n >= 1 && m.over === 0 && !m.cardOver && m.minBtn >= 44, JSON.stringify(m));
    await ctx.close(); }
  // ⑩ 결정 286 = 가: 다음 날 01:00(06:00 전) — 어제 입실 줄 [입실] · [노쇼] · 어제 날짜 기록
  const D1 = dplus(1);
  { const { ctx, p } = await start('fo', true, FO, null, `${D1}T01:00:00+09:00`);
    await p.evaluate(() => { const c = document.querySelector('button[data-bf="c-in"]'); if (c && c.getAttribute('aria-pressed') !== 'true') c.click(); }); await p.waitForTimeout(700);
    const y = await p.evaluate(() => { const b = document.querySelector('.arryd'); return b ? { h: b.querySelector('h4').textContent.replace(/\s+/g, ' '), rows: [...b.querySelectorAll('.arr-r')].map(r => ({ no: r.querySelector('.arr-no').textContent.trim(), b: [...r.querySelectorAll('[data-cido],[data-nsdo]')].map(x => (x.dataset.cido != null ? 'ci' : 'ns') + ':' + x.dataset.date) })) } : null; });
    const yr = y && y.rows.find(r => r.no.endsWith(no(IN)));
    rec('⑩ 01:00: 「어제 입실 · 자정 넘어 도착」 줄에 [입실] · [노쇼](어제 날짜)', yr && yr.b.join() === 'ci:' + D + ',ns:' + D, JSON.stringify(y && { h: y.h, n: y.rows.length, yr }));
    await p.evaluate(id => { const b = document.querySelector(`.arryd [data-cido="1"][data-id="${id}"]`); if (b) b.click(); }, IN); await p.waitForTimeout(900);
    const yd = await svcDoc(p, IN);
    const still = await p.evaluate(id => !!document.querySelector(`.arryd [data-id="${id}"]`), IN);
    rec('⑩ 어제 줄 [입실] → 어제 날짜 roomSvc ci · 목록에서 빠짐', yd && yd.ci && !still, JSON.stringify({ ci: !!(yd && yd.ci), still }));
    await ctx.close(); }
  { const { ctx, p } = await start('fo', true, FO, null, `${D}T07:00:00+09:00`);   // 오늘(D) 07:00 — 어제(D-1) 입실 줄이 남은 상태, [입실 예정]으로 연 카드 안
    await p.evaluate(() => { const c = document.querySelector('button[data-bf="c-in"]'); if (c && c.getAttribute('aria-pressed') !== 'true') c.click(); }); await p.waitForTimeout(700);
    const z = await p.evaluate(() => { const a = [...document.querySelectorAll('.arrcard .arrun')].find(e => /어제 입실 처리 안 된 방/.test(e.textContent)); return a ? { t: a.textContent.replace(/\s+/g, ' ').slice(0, 80), btn: a.querySelectorAll('[data-cido],[data-nsdo]').length, yd: !!document.querySelector('.arryd') } : null; });
    rec('⑩ 07:00: "어제 입실 처리 안 된 방 n실 — 확인 필요"(단추 없음 · 호수 누르면 객실 창)', z && z.btn === 0 && !z.yd, JSON.stringify(z));
    await ctx.close(); }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0');
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
