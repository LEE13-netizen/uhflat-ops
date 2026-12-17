// 0041 청소표 자동 반영 줄 시험(2026-12-10 결정 175: 멈춤 기준 75분)(2026-12-09, 결정 39 "마지막 반영 n분 전 · 실패" 멈춤 경고) — js/app.js syncLine · ctSync
//   서버 상태(sync_state)를 흉내 내 「청소 · 재실」 표 카드 맨 위 줄을 본다(로컬 판에는 서버가 없어 OPS.SB를 가짜로 끼움).
//   ① 3분 전 성공 → "자동 반영 3분 전 · 바뀐 방 n" ② 20분 소식 없음 → 빨간 멈춤 줄(role=alert) + "청소표를 올려서 이어 가기"
//   ③ 3번 연속 실패 → 서버가 만든 원인 글 그대로(1번 실패는 빨간 줄 없음) ④ 0041 전(표 없음 = 오류) · 한 번도 안 돎 → 예전 줄 ⑤ 화면 오류 0
//   ⑦ (2026-12-12 대표 정정 09~11시 5분마다) 09:20~11:00에는 멈춤 기준 20분 · 09:00~09:20은 75분(바로 전 정시 반영) · 11시 뒤 75분
//   ⑧ (2026-12-16 결정 237 = 가, DB 규칙 0069) 날짜 칸 틀림 · 내용 맞아 반영(datewarn) → 노란 줄 한 줄 더, 멈춤이면 멈춤 줄만
//   ⑥ (2026-12-10 결정 172) 새벽 00~07시 오늘 청소표를 반영했으면 멈춤 대신 "새벽 반영 시각" · 07시 뒤 · 연속 실패 · 어제 파일이면 원래 멈춤
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', NOW = Date.parse(`${D}T12:10:00+09:00`);   // ①~④는 75분 기준 시간대(12시). 09~11시 20분 기준은 ⑦
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(NOW) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  const tab = async () => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(600); };
  // 가짜 서버: row = sync_state 한 줄, err = 표 없음(0041 전)
  const fake = async (row, err) => { await p.evaluate(([row, err]) => { window.OPS.SB = { from: t => ({ select: () => ({ eq: () => ({ maybeSingle: async () => t === 'sync_state' ? (err ? { data: null, error: { code: '42P01' } } : { data: row, error: null }) : { data: null, error: null } }) }) }) }; }, [row, err]); await p.clock.fastForward(61000); await tab(); await tab(); };
  const line = () => p.evaluate(() => { const e = document.querySelector('#ctCard .ctsync'); return e ? { t: e.textContent.replace(/\s+/g, ' ').trim(), bad: e.classList.contains('bad'), role: e.getAttribute('role') } : null; });
  await tab();
  const base = await line();
  rec('⓪ 서버 없음(로컬): 예전 줄', !!base && /청소표/.test(base.t) && !base.bad, base && base.t);
  const iso = ms => new Date(ms).toISOString();
  const t0 = () => NOW + 61000 * 1;   // fake 1번마다 61초씩 흐름 — 아래는 그 시각 기준으로 만든다
  await fake({ last_ok_at: iso(NOW + 61000 - 3 * 60000), fail_streak: 0, rooms_changed: 7 }); let L = await line();
  rec('① 3분 전 성공 → "자동 반영 3분 전 · 바뀐 방 7"', !!L && /자동 반영 3분 전/.test(L.t) && /바뀐 방 7/.test(L.t) && !L.bad, L && L.t);
  await fake({ last_ok_at: iso(NOW + 2 * 61000 - 80 * 60000), fail_streak: 0, rooms_changed: 3 }); L = await line();
  rec('② 80분 소식 없음(정시마다 1번 + 여유 넘음, 결정 175) → 빨간 멈춤 줄(alert) · 이어 가기 안내', !!L && L.bad && L.role === 'alert' && /자동 반영 멈춤/.test(L.t) && /소식이 없습니다/.test(L.t) && /올려서 이어 가세요/.test(L.t), L && L.t);
  await fake({ last_ok_at: iso(NOW + 3 * 61000 - 50 * 60000), fail_streak: 0, rooms_changed: 1 }); L = await line();
  rec('②-2 50분 전 성공(정시마다 1번이라 정상) → 빨간 줄 없음', !!L && !L.bad && /자동 반영 50분 전/.test(L.t), L && L.t);
  await fake({ last_ok_at: iso(NOW + 4 * 61000 - 4 * 60000), fail_streak: 3, last_code: 'header', last_msg: '청소표 칸 위치가 바뀌었습니다: 청소표(본관) O12' }); L = await line();
  rec('③ 3번 연속 실패(마지막 성공 4분 전이어도) → 멈춤 줄 + 서버 원인 글', !!L && L.bad && /칸 위치가 바뀌었습니다/.test(L.t), L && L.t);
  await fake({ last_ok_at: iso(NOW + 5 * 61000 - 4 * 60000), fail_streak: 1, rooms_changed: 2 }); L = await line();
  rec('③-2 1번 실패(구글 순간 오류)는 빨간 줄 없음', !!L && !L.bad && /자동 반영 4분 전/.test(L.t), L && L.t);
  await fake(null, true); L = await line();
  rec('④-1 0041 전(표 없음) → 예전 줄', !!L && !L.bad && !/자동 반영/.test(L.t), L && L.t);
  await fake({ last_ok_at: null, fail_streak: 0 }); L = await line();
  rec('④-2 한 번도 안 돎 → 예전 줄', !!L && !L.bad && !/자동 반영/.test(L.t), L && L.t);
  // ⑥ 대표 결정 172(2026-12-10): 서울 00:00~07:00, 오늘 청소표를 오늘 반영했으면 07:00까지 다시 읽지 않음 → 멈춤 경고 대신 "새벽 반영 시각"
  const night = async (at, row, warnOnly) => {
    const c2 = await b.newContext({ viewport: { width: 360, height: 780 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await c2.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const q = await c2.newPage(); q.on('pageerror', e => errs.push(e.message)); q.on('dialog', d => d.accept());
    const T = Date.parse(at); await q.clock.install({ time: new Date(T) }); await q.goto(URL + '#mg'); await q.waitForTimeout(500);
    const kk = q.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await kk.count()) await kk.click(); await q.waitForTimeout(600);
    const tb = async () => { await q.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await q.waitForTimeout(600); };
    await q.evaluate(row => { window.OPS.SB = { from: t => ({ select: () => ({ eq: () => ({ maybeSingle: async () => t === 'sync_state' ? { data: row, error: null } : { data: null, error: null } }) }) }) }; }, row);
    await q.clock.fastForward(61000); await tb(); await tb();
    const r = await q.evaluate(w => { const e = document.querySelector(w ? '#ctCard .ctsync.warn' : '#ctCard .ctsync'); return e ? { t: e.textContent.replace(/\s+/g, ' ').trim(), bad: e.classList.contains('bad'), warn: e.classList.contains('warn') } : null; }, !!warnOnly);
    await c2.close(); return r;
  };
  L = await night(`${D}T05:30:00+09:00`, { last_ok_at: `${D}T00:20:00+09:00`, fail_streak: 0, rooms_changed: 40, sheet_date: D });
  rec('⑥-1 새벽 05:30 · 오늘 청소표 00:20 반영 → "새벽 반영 00:20"(빨간 줄 아님)', !!L && !L.bad && /새벽 반영 00:20/.test(L.t) && /07:00부터/.test(L.t), L && L.t);
  L = await night(`${D}T05:30:00+09:00`, { last_ok_at: `${D}T00:20:00+09:00`, fail_streak: 3, last_msg: '청소표 칸 위치가 바뀌었습니다', sheet_date: D });
  rec('⑥-2 새벽이어도 3번 연속 실패 → 멈춤 줄', !!L && L.bad, L && L.t);
  L = await night(`${D}T01:30:00+09:00`, { last_ok_at: `${D}T00:10:00+09:00`, fail_streak: 0, sheet_date: '2026-12-01' });
  rec('⑥-3 새벽 · 새 청소표 전(어제 파일) → 빨간 줄 없이 "마지막 반영 · 밤에는 확인하지 않음"(대표 답 22시)', !!L && !L.bad && /밤\(22~07시\)에는 확인하지 않음/.test(L.t), L && L.t);
  L = await night(`${D}T08:40:00+09:00`, { last_ok_at: `${D}T00:20:00+09:00`, fail_streak: 0, sheet_date: D });
  rec('⑥-4 07:00 정시 확인도 없이 75분 넘음(08:40) → 멈춤 줄', !!L && L.bad && /자동 반영 멈춤/.test(L.t), L && L.t);
  L = await night(`${D}T23:10:00+09:00`, { last_ok_at: `${D}T21:00:00+09:00`, fail_streak: 0, sheet_date: D });
  rec('⑥-5 23:10 · 마지막 반영 21:00(22시 뒤 확인 안 함) → 빨간 줄 없음', !!L && !L.bad && /마지막 반영/.test(L.t), L && L.t);
  L = await night(`${D}T23:10:00+09:00`, { last_ok_at: `${D}T21:00:00+09:00`, fail_streak: 3, last_msg: '청소표 칸 위치가 바뀌었습니다', sheet_date: D });
  rec('⑥-6 밤이어도 3번 연속 실패 → 멈춤 줄', !!L && L.bad, L && L.t);
  L = await night(`${D}T10:00:00+09:00`, { last_ok_at: `${D}T09:35:00+09:00`, fail_streak: 0, sheet_date: D });
  rec('⑦-1 10:00 · 마지막 성공 09:35(25분, 5분마다 확인하는 시간) → 멈춤 줄', !!L && L.bad && /자동 반영 멈춤/.test(L.t), L && L.t);
  L = await night(`${D}T10:00:00+09:00`, { last_ok_at: `${D}T09:45:00+09:00`, fail_streak: 0, rooms_changed: 2, sheet_date: D });
  rec('⑦-2 10:00 · 마지막 성공 09:45(15분) → 빨간 줄 없음', !!L && !L.bad && /자동 반영 1[56]분 전/.test(L.t), L && L.t);
  L = await night(`${D}T09:10:00+09:00`, { last_ok_at: `${D}T08:00:00+09:00`, fail_streak: 0, sheet_date: D });
  rec('⑦-3 09:10 · 마지막 성공 08:00(정시) → 빨간 줄 없음(09:20 전은 75분)', !!L && !L.bad, L && L.t);
  L = await night(`${D}T11:30:00+09:00`, { last_ok_at: `${D}T10:55:00+09:00`, fail_streak: 0, sheet_date: D });
  rec('⑦-4 11:30 · 마지막 성공 10:55(35분) → 빨간 줄 없음(11시 뒤 다시 75분)', !!L && !L.bad, L && L.t);
  // ⑧ 결정 237 = 가(DB 규칙 0069): 날짜 칸이 틀렸지만 내용이 맞아 반영(last_code datewarn) → 정상 줄 + 노란 줄. 멈춤일 때는 멈춤 줄만
  const warnMsg = '파일 이름 날짜(2026-12-02)와 시트 날짜 칸(2026-12-01)이 다릅니다 — 내용이 오늘 예약과 맞아(98%) 반영했습니다. 날짜 칸을 고쳐 주세요';
  L = await night(`${D}T12:10:00+09:00`, { last_ok_at: `${D}T12:05:00+09:00`, fail_streak: 0, rooms_changed: 4, last_code: 'datewarn', last_msg: warnMsg, sheet_date: D });
  rec('⑧-1 datewarn · 5분 전 성공 → 첫 줄은 "자동 반영 5분 전"(빨간 줄 아님)', !!L && !L.bad && /자동 반영 [56]분 전/.test(L.t), L && L.t);
  L = await night(`${D}T12:10:00+09:00`, { last_ok_at: `${D}T12:05:00+09:00`, fail_streak: 0, rooms_changed: 4, last_code: 'datewarn', last_msg: warnMsg, sheet_date: D }, true);
  rec('⑧-2 datewarn → 노란 줄 "청소표 날짜 칸 확인" + 서버 글(98%)', !!L && L.warn && /청소표 날짜 칸 확인/.test(L.t) && /98%/.test(L.t), L && L.t);
  L = await night(`${D}T12:10:00+09:00`, { last_ok_at: `${D}T12:05:00+09:00`, fail_streak: 0, rooms_changed: 4, last_code: null, sheet_date: D }, true);
  rec('⑧-3 경고 없음(last_code 없음) → 노란 줄 없음', L === null, L && L.t);
  L = await night(`${D}T12:10:00+09:00`, { last_ok_at: `${D}T10:00:00+09:00`, fail_streak: 3, last_code: 'datewarn', last_msg: warnMsg, sheet_date: D }, true);
  rec('⑧-4 멈춤(3번 실패) + datewarn → 노란 줄 없이 멈춤 줄만', L === null, L && L.t);
  rec('⑤ 화면 오류 없음', errs.length === 0, errs.join(' | '));
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `결과: 실패 ${n}` : '결과: 통과'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
