// 시안용 가짜 장면(이름 · 호수 상태 · 글 모두 지어낸 값). 실제 앱 화면을 가짜 자료로 띄운다 — 서버 접속 없음.
//   S = 시험 폴더(tools/qa/run-all.sh 5단계와 같은 모양: site/local.html · data/seed.json · ui-common.js, 127.0.0.1:8765)
const S = process.env.S, fs = require('fs');
const { open, chromium } = require(S + '/ui-common.js');
const D = '2026-12-02', T = D + 'T13:20:00+09:00';
const FLOOR = { main: '7', annex: '12' };
// 두 층은 손으로 정함. o 퇴실(처리 전) · p 퇴실 완료 · 정비 전 · c 청소 중 · i 인스펙 대기 · r 입실 대기 · n 오늘 입실 완료 · s 투숙 중 · v 공실 · x 타 운영사
const PLAN = {
  main: { '01': 's', '02': 'p', '03': 's', '04': 's', '05': 'r', '06': 'c', '07': 's', '08': 's', '09': 'o', '10': 's', '11': 'x', '12': 's', '13': 'x', '14': 'n', '15': 's', '16': 'x', '17': 'i', '18': 's' },
  annex: { '01': 's', '02': 's', '03': 'p', '04': 's', '05': 's', '06': 'r', '07': 's', '08': 'o', '09': 's', '10': 'c', '11': 's', '12': 'v', '13': 'x', '14': 's', '15': 's', '16': 's', '17': 'x', '18': 'x', '19': 'n', '20': 's', '21': 'p', '22': 's', '23': 's', '24': 's' }
};
const NAMES = ['가나다', '김하나', '이두리', '박세모', 'SMITH, JOHN', '최네모', '정다섯', 'LEE, ANNA', '한여섯', '오일곱', 'TANAKA, KEN', '서여덟', '윤아홉', '임열매', 'MARTIN, LEO', '강가짜', '조시험', '문예시', 'WANG, MEI', '신모형'];
const h = s => { let x = 7; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
function codes(seed, full) {
  const rooms = seed.property.main.rooms, day = seed.roomDays[D].rooms, si = seed.stayIndex.main.rooms, out = {};
  for (const id of Object.keys(rooms)) { const st = (day[id] || {}).stay, k = h(id) % 100; if (!st) continue;
    out[id] = st === '연박' ? 's' : st === '입실' ? (k < 40 ? 'n' : 'r') : st === '퇴실·입실' || st === '퇴실' ? (k < 8 ? 'o' : k < 16 ? 'p' : k < 26 ? 'c' : k < 32 ? 'i' : k < 64 ? 'r' : 'n') : 'v'; }
  for (const b of ['main', 'annex']) for (const k in PLAN[b]) { const id = b + '-' + FLOOR[b] + k; let c = PLAN[b][k]; if (full && c === 'x') c = 's'; if (c === 'x') { delete rooms[id]; delete day[id]; delete out[id]; delete si[id]; continue; }
    rooms[id] = Object.assign({ b, no: FLOOR[b] + k, dong: '', building: b === 'main' ? '본관' : '신관', type: '' }, rooms[id]); out[id] = c; }
  for (const id in out) { const c = out[id], fixed = id.startsWith('main-' + FLOOR.main.padStart(1)) && id.length === 8 || id.startsWith('annex-' + FLOOR.annex);
    if (!day[id] || fixed) day[id] = c === 's' ? { stay: '연박', clean: '재실청소', flags: [], day: 2 } : c === 'v' ? { stay: '공실', clean: '', flags: [] } : c === 'n' ? { stay: '입실', clean: '', flags: [] } : { stay: '퇴실·입실', clean: '객실청소', flags: [], sameDayIn: true };
    if (!si[id]) si[id] = c === 's' ? [['2026-11-30', '2026-12-05']] : c === 'v' ? [] : c === 'n' ? [[D, '2026-12-04']] : [['2026-11-29', D], [D, '2026-12-04']]; }
  return out;
}
const MSG = [
  { id: 11, m: '08', dept: 'FO', name: '시험프론트', body: '709 손님 레이트 문의, 14시까지 가능할까요', rooms: ['main-709'] },
  { id: 12, m: '02', dept: 'FO', name: '시험프론트', body: '1201 생수 2병 부탁해요', rooms: ['annex-1201'], bld: 'annex', ref_col: 'deliveries', ref_id: 'x1' },
  { id: 13, m: '03', dept: null, name: null, kind: 'auto', body: '▶ 706 청소 시작', rooms: ['main-706'] },
  { id: 14, m: '11', dept: 'FO', name: '시험직원', me: 1, body: '704 에어컨에서 물이 떨어져요', rooms: ['main-704'], ref_col: 'tasks', ref_id: 'x2' },
  { id: 15, m: '14', dept: 'FM', name: '시험시설', body: '704 지금 올라갑니다', rooms: ['main-704'] },
  { id: 16, m: '17', dept: 'HK', name: '시험하우스맨', body: '717 뭔가 이상해요', rooms: ['main-717'] }
];
async function scene(b, { w = 1440, hgt = 900, full = false, dsf = 2, day = false, phone = false, maid = false } = {}) {
  const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8')), code = codes(seed, full);
  const ctx = await b.newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: w, height: hgt }, deviceScaleFactor: dsf }), locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(([s, day]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', day ? 'day' : 'night'); localStorage.setItem('opsFrameUi:ccB', '"main"'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, day]);
  const { page, log } = await open(b, { keep: ctx, time: T, role: maid ? 'hk' : 'fo' });
  await page.evaluate(([MSG, code, NAMES, maid]) => {
    OPS.Auth = maid ? { kind: 'personal', uid: 'u-h', name: '시험메이드', owner: false, head: false, lead: false, admin: false, dept: 'HK', role: 'staff', allowed: ['HK'], homeB: 'main', hbKnown: true, lock() {} } : { kind: 'personal', uid: 'u-me', name: '시험직원', owner: false, head: false, lead: false, dept: 'FO', role: 'staff', allowed: ['FO'], lock() {} };
    const rows = MSG.map(x => Object.assign({ at: '2026-12-02T04:' + x.m + ':00Z', uid: x.kind === 'auto' ? null : x.me ? 'u-me' : 'u-' + x.id, kind: 'user', bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }, x)).sort((a, c) => a.at < c.at ? -1 : 1);
    rows.forEach((r, i) => { r.id = 11 + i; });
    const hh = s => { let x = 7; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
    const g = []; Object.keys(code).forEach((id, i) => { const n = NAMES[hh(id + 'n') % NAMES.length], c = code[id]; if (c === 's' || c === 'n') g.push({ room: id, name: n, k: 'in' }); if (c === 'o' || c === 'p') g.push({ room: id, name: n, k: 'out' }); });
    const data = t => t === 'chat_msgs' ? rows.slice().reverse() : t === 'chat_reads' ? [{ last_id: 16 }] : t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : [];
    const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: data(t)[0] || null, error: null }) : () => p }); return p; };
    const idOf = b => (rows.find(r => r.body.startsWith(b)) || {}).id;
    OPS.SB = { from: q, rpc: async (fn, a) => fn === 'chat_read' ? { data: a.p_last, error: null } : fn === 'chat_need' ? { data: [{ id: idOf('717'), why: 'unread' }], error: null } : fn === 'chat_ref_status' ? { data: [{ id: idOf('1201'), col: 'deliveries', ref: 'x1', state: 'open' }, { id: idOf('704 에'), col: 'tasks', ref: 'x2', state: 'open' }], error: null } : fn === 'guest_board' ? { data: { rows: g, stale: false }, error: null } : { data: { rows: [] }, error: null },
      channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} };
  }, [MSG, code, NAMES, maid]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: 'http://127.0.0.1:8765/' + f });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  await page.evaluate(() => { const s = document.createElement('span'); s.id = 'loginWho'; s.hidden = true; document.querySelector('.me').appendChild(s); });
  await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/header.js' });
  const err = await page.evaluate(async ([D, code, maid]) => {
    window.OPS_HEADER.mount(); const A = { role: 'FO', name: '시험프론트', uid: 'u-f' }, H = { role: 'HK', name: '시험메이드', uid: 'u-h' }, V = OPS.Svc, E = []; window.__guardRole = 'MG';
    const run = async (id, fn, a, ...r) => { try { const cur = await OPS.Store.get('roomSvc', D + '__' + id); await V[fn](D, id, cur, a, ...r); } catch (e) { E.push(fn + ' ' + id + ' ' + e.message); } };
    for (const id in code) { const c = code[id];
      if ('pcirn'.includes(c)) await run(id, 'checkout', A); if ('cir'.includes(c) || c === 'n') { await run(id, 'start', H); }
      if ('irn'.includes(c)) await run(id, 'cleaned', H); if ('rn'.includes(c)) await run(id, 'done', H, 0, 0); if ('rn'.includes(c) && (+id.slice(-2) + id.length) % 11 !== 1) await run(id, 'foAck', A); if (c === 'n') await run(id, 'checkin', A);
      if (c === 's' && (id.length * 7 + +id.slice(-2)) % 9 > 1) await run(id, 'send', A, '문자'); }
    if (maid) for (const n of ['706', '702', '703', '707', '712', '715']) await run('main-' + n, 'setAsg', { role: 'HK', name: '시험부장', uid: 'u-b' }, '시험메이드', 'u-h');
    const mk = (t, dept, room, b, pr, by) => OPS.Core.createTask({ kind: 'issue', title: t, room, building: b, roomId: b + '-' + room, toDept: dept, priority: pr || '일반' }, by || { role: 'FO', name: '시험직원', uid: 'u-me' });
    try { await mk('에어컨 누수', 'FM', '704', 'main', '긴급'); await mk('TV 안 켜짐', 'FM', '710', 'main'); await mk('도어 소음', 'FM', '1216', 'annex'); await mk('히터 고장', 'FM', '1204', 'annex', '긴급'); await mk('전구 교체', 'FM', '305', 'main'); await mk('손님 요청 확인', 'FO', '701', 'main', '일반', H); await mk('배수구 냄새', 'FM', '407', 'annex'); } catch (e) { E.push('task ' + e.message); }
    window.__guardRole = ''; return E.slice(0, 6);
  }, [D, code, maid]);
  if (err.length) console.log('[장면]', err);
  await page.evaluate(() => { OPS.Guest && OPS.Guest.refresh && OPS.Guest.refresh(); window.OPS_CHAT.mount(); }); await page.waitForTimeout(700);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const x = [...document.querySelectorAll('button')].find(b => /근무 시작$/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await page.addStyleTag({ content: '#conn,#opsToast{display:none!important}' });
  return { ctx, page, log, code };
}
const tab = async (page, t) => { await page.evaluate(t => { const x = document.querySelector(`#rail [data-tab="${t}"]`) || document.querySelector(`[data-tab="${t}"]`); x.click(); scrollTo(0, 0); }, t); await page.waitForTimeout(700); };
module.exports = { scene, tab, chromium, FLOOR, PLAN, S };
