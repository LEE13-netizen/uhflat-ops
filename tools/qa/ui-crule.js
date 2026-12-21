// 고정 청소 규칙 · 고정 메모 + 운영 제외 객실 시험 (2026-12-04, 테스트 데이터 · 12/2 수요일)
//   A. 기본 정비(요청 없으면 전부 정비) 지점: 규칙 "요청 있을 때만" → 기본 정비 · 키핑 할 일에서 빠짐 / "요일 지정"은 그 요일에만 올라옴
//      그날 프론트가 직접 넣은 요청(청소 X 포함)이 먼저 / 해제하면 원래대로 / 키핑 화면에는 상자 · 꼬리표 없이 메모만 요청 글 자리에
//   B. 요청한 방만 정비하는 지점: "요청 없음" 숫자에서 빠짐 / 7일 점검 제외 · 유지 / 매일 / 시작 전 규칙 / 요일을 안 고르면 저장 안 됨 / 키핑 · 시설 저장 거절
//   메모만(청소 방식은 정하지 않음): 목록 · 자동 요청 · 경고 · 7일 점검은 그대로이고 메모만 프론트 · 키핑 줄에 보임
//   C. 예약표를 다시 올려도 규칙 유지 / 운영 제외 객실: 등록하면 현황판 · 청소 목록 · 객실 수에서 빠지고 다시 올려도 유지 · 해제하면 복귀 · 객실 목록(저장 자료)은 그대로 · 관리자 아니면 저장 거절
// 시험 파일의 이름 · 예약번호 · 금액은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S; const { openStayReq, ctRowsBy } = require('./ui-common.js');
let XLSX = null; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) {}
const base = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const stays = Object.keys(base.roomDays[D].rooms).filter(k => base.roomDays[D].rooms[k].stay === '연박' && k.startsWith('main')).sort();
const no = id => id.split('-')[1];
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = [];
const NM = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' };
const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, typeof s[c] === 'string' ? s[c] : JSON.stringify(s[c])); };
const mkCtx = async (b, seed, mobile) => { const ctx = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, seed); return ctx; };
const open = async (ctx, role) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(`${D}T09:10:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: NM[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600); return p; };
const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
const click = async (p, sel) => { await p.evaluate(x => { const e = document.querySelector(x); if (e) e.click(); }, sel); await p.waitForTimeout(350); };
const reload = async (p, t) => { await p.reload(); await p.waitForTimeout(700); await tab(p, t); };
// 객실 상세 열기(현황판 칸을 누름)
const roomDlg = async (p, id) => { await tab(p, 'board'); await click(p, '[data-rb="main"]'); await click(p, `.rt[data-room="${id}"]`); await p.waitForTimeout(250); };
// 2026-12-20 대표 결정 378 = 가: 고정 청소 규칙 칸은 객실 창이 아니라 청소표 표의 ✎ 창(그 줄 아래)에 있다 → 규칙 칸 열기 = 청소표 → 그 방 ✎
const room = async (p, id) => { await tab(p, 'svc'); await click(p, '[data-svcb="main"]'); await p.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await p.waitForTimeout(200);
  // 그 방 줄이 기본 표에 없으면(예: 고정 규칙 · 오늘 청소 없음) 그 방이 보이는 거르기 칩을 차례로 눌러 찾는다
  for (const f of [null].concat(await p.evaluate(() => [...document.querySelectorAll('#ctCard [data-ctf]')].map(b => b.dataset.ctf)))) {
    if (f) await click(p, `#ctCard [data-ctf="${f}"][aria-pressed="false"]`);
    if (await p.evaluate(id => !!document.querySelector(`#ctCard [data-ctmemo="${id}"]`), id)) break;
    if (f) await click(p, `#ctCard [data-ctf="${f}"][aria-pressed="true"]`);
  }
  if (!(await p.evaluate(id => !!document.querySelector(`#ctCard .ctmedr form[data-ctmemoform="${id}"]`), id))) await click(p, `#ctCard [data-ctmemo="${id}"]`); await p.waitForTimeout(250); };
// 고정 규칙 저장: 객실 상세 → 고정 규칙 정하기(바꾸기) → 방식 · 요일 · 점검 · 메모 · 시작일 → 저장
const setRule = async (p, id, o) => { await room(p, id); await p.click('#ctCard [data-crule="edit"]'); await p.waitForTimeout(250);
  await p.check(`#cruleForm input[name="crMode"][value="${o.mode}"]`); await p.waitForTimeout(150);
  for (const d of o.days || []) await p.check(`#cruleForm input[name="crDay"][value="${d}"]`);
  if (o.chk7 === false) await p.uncheck('#crChk7');
  if (o.memo != null) await p.fill('#crMemo', o.memo);
  if (o.from) await p.fill('#crFrom', o.from);
  await p.click('#cruleForm button[type=submit]'); await p.waitForTimeout(600); };
// 청소·재실 화면의 단락별 호수
// 2026-12-09 프론트 · 관리는 「재실 청소 요청」 목록이 없다 → 재실 줄은 요약 숫자로 거른 청소표에서 같은 단락 이름으로 모은다(요청 없음 = sNo · 요청함 = 청소 요청 + 청소 X · 고정 규칙 = sRule · 완료 = sDone). 퇴실 · 키핑 단락은 그대로
const secs = async (p) => { await tab(p, 'svc'); await click(p, '[data-svcb="main"]'); const o = await p.evaluate(() => { const o = {}; document.querySelectorAll('details.secd').forEach(d => { o[d.dataset.sec] = [...d.querySelectorAll('.srow')].map(r => ({ no: ((r.querySelector('.sn') || {}).textContent || '').replace(/\D/g, ''), t: r.textContent.replace(/\s+/g, ' ').trim() })); }); return o; });
  if (await p.evaluate(() => !!document.getElementById('ctCard') && !document.getElementById('sv-stay'))) {
    for (const [k, sec] of [['sNo', 'fo-s-no'], ['sReq', 'fo-s-req'], ['sX', 'fo-s-req'], ['sRule', 'fo-s-rule'], ['sDone', 'fo-s-done']]) o[sec] = (o[sec] || []).concat((await ctRowsBy(p, k)).map(r => ({ no: r.no, t: r.t })));
    await p.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await p.waitForTimeout(200);
  }
  return o; };
const has = (arr, id) => (arr || []).some(x => x.no === no(id));
const rowOf = (o, id) => { for (const k in o) { const x = o[k].find(y => y.no === no(id)); if (x) return Object.assign({ sec: k }, x); } return null; };
const rules = p => p.evaluate(() => ((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).cleanRules) || null);
const sumN = (p, key) => p.evaluate(k => { const e = document.querySelector('.svn[data-svgo="' + k + '"] b'); return e ? +e.textContent : -1; }, key);

(async () => {
  const b = await chromium.launch();
  // ================= A. 기본 정비 지점 =================
  {
    const seed = JSON.parse(JSON.stringify(base)); seed.settings = { main: { stayPolicy: 'default', stayWin: '10:00~16:00' } };
    const ctx = await mkCtx(b, seed); const fo = await open(ctx, 'fo');
    const [r1, r2, r3, r4, r5] = stays;   // r1 요청 있을 때만 · r2 수요일(오늘) · r3 목요일 · r4 건드리지 않음(비교용) · r5 메모만
    const s0 = await secs(fo);
    rec('A0 규칙 전: 본관 재실은 모두 기본 정비로 올라옴', (s0['fo-s-req'] || []).length === stays.length && !(s0['fo-s-rule'] || []).length, `요청함 ${(s0['fo-s-req'] || []).length}/${stays.length}`);
    await room(fo, r1);
    const box0 = (await fo.locator('#ctCard .crule').innerText()).replace(/\s+/g, ' ');
    rec('A1 프론트 객실 상세에 "고정 청소 규칙" 상자', /고정 청소 규칙/.test(box0) && /고정 규칙 정하기/.test(box0), box0.slice(0, 80));
    await setRule(fo, r1, { mode: 'req', memo: '수건만 문 앞' });
    const box1 = (await fo.locator('#ctCard .crule').innerText()).replace(/\s+/g, ' ');
    rec('A2 저장 후 상자에 방식 · 메모 · 시작일 · 정한 사람', /요청 있을 때만/.test(box1) && /수건만 문 앞/.test(box1) && /12\/02부터 해제할 때까지/.test(box1) && /해제/.test(box1), box1.slice(0, 120));
    await setRule(fo, r2, { mode: 'days', days: [3, 5], memo: '침구 교체' });   // 수 · 금
    await setRule(fo, r3, { mode: 'days', days: [4] });                          // 목(오늘 아님)
    await setRule(fo, r5, { mode: 'memo', memo: '장기 객실 · 침구는 요청 때만' });
    const s1 = await secs(fo), x1 = rowOf(s1, r1), x2 = rowOf(s1, r2), x3 = rowOf(s1, r3), x4 = rowOf(s1, r4), x5 = rowOf(s1, r5);
    rec('A3 "요청 있을 때만" 객실은 기본 정비에서 빠져 "고정 규칙 · 오늘 청소 없음" 단락으로', x1 && x1.sec === 'fo-s-rule' && /요청 시에만/.test(x1.t) && /고정: 요청 있을 때만/.test(x1.t) && !/기본 정비/.test(x1.t), x1 && x1.sec + ' · ' + x1.t.slice(0, 80));
    rec('A4 요일 지정(수·금) 객실은 수요일인 오늘 자동으로 올라옴(고정 꼬리표 + 메모)', x2 && x2.sec === 'fo-s-req' && /10:00~16:00/.test(x2.t) && /고정: 수·금/.test(x2.t) && /침구 교체/.test(x2.t) && !/기본 정비/.test(x2.t), x2 && x2.sec + ' · ' + x2.t.slice(0, 100));
    rec('A5 요일 지정(목) 객실은 오늘 올라오지 않음("청소 없는 날")', x3 && x3.sec === 'fo-s-rule' && /청소 없는 날/.test(x3.t), x3 && x3.sec + ' · ' + x3.t.slice(0, 80));
    rec('A6 규칙 없는 객실은 그대로 기본 정비 · 요약 숫자 "고정 규칙 2"', x4 && x4.sec === 'fo-s-req' && /기본 정비/.test(x4.t) && await sumN(fo, 'sRule') === 2 && await sumN(fo, 'sNo') === 0, `${x4 && x4.t.slice(0, 50)} · 고정 규칙 ${await sumN(fo, 'sRule')} · 요청 없음 ${await sumN(fo, 'sNo')}`);
    rec('A6-1 메모만 객실: 기본 정비 그대로(자동 요청 · 숫자 변화 없음) + 줄에 고정 메모', x5 && x5.sec === 'fo-s-req' && /기본 정비/.test(x5.t) && /10:00~16:00/.test(x5.t) && /고정 메모: 장기 객실 · 침구는 요청 때만/.test(x5.t) && !/고정:/.test(x5.t), x5 && x5.sec + ' · ' + x5.t.slice(0, 110));
    // 키핑 화면(휴대폰 크기)
    const hctx = await mkCtx(b, seed, true); await hctx.addInitScript(v => { for (const k in v) localStorage.setItem(k, v[k]); }, await fo.evaluate(() => { const o = {}; ['property', 'roomSvc', 'settings', 'roomDays', 'stayIndex'].forEach(c => { const v = localStorage.getItem('opsFrame:v1:' + c); if (v) o['opsFrame:v1:' + c] = v; }); return o; }));
    const hk = await open(hctx, 'hk'); const h1 = await secs(hk), todo = h1['hk-s-todo'] || [], hx2 = rowOf(h1, r2), hx1 = rowOf(h1, r1);
    rec('A7 키핑 할 재실 청소: 요청 있을 때만 · 목요일 객실은 없고, 수요일 객실은 있음', !has(todo, r1) && !has(todo, r3) && has(todo, r2) && has(todo, r4), `할 재실 ${todo.length} (전체 ${stays.length})`);
    rec('A8 키핑 화면: 고정 메모가 요청 글 자리(요청 없는 줄은 줄 끝)에 보이고, "고정:" 꼬리표 · 새 상태 문구는 없음', hx2 && /침구 교체/.test(hx2.t) && !/고정/.test(hx2.t) && hx1 && hx1.sec === 'hk-s-off' && /요청 없음/.test(hx1.t) && /고정 메모: 수건만 문 앞/.test(hx1.t) && !/고정:|요청 시에만/.test(hx1.t), `${hx2 && hx2.t.slice(0, 70)} | ${hx1 && hx1.sec + ' ' + hx1.t.slice(0, 50)}`);
    const hx5 = rowOf(h1, r5);
    rec('A8-1 메모만 객실: 키핑 할 일에 그대로 있고 요청 글에 고정 메모', hx5 && hx5.sec === 'hk-s-todo' && /고정 메모: 장기 객실 · 침구는 요청 때만/.test(hx5.t), hx5 && hx5.sec + ' · ' + hx5.t.slice(0, 90));
    await roomDlg(hk, r1);
    rec('A9 키핑 객실 상세에는 고정 규칙 상자가 없음', await hk.locator('#dlg').evaluate(d => d.open) && !(await hk.locator('#dlg .crule').count()), `상자 ${await hk.locator('#dlg .crule').count()}`);
    // 그날 직접 넣은 요청이 먼저: 목요일 객실(r3)에 시간 요청 · 수요일 객실(r2)에 청소 X
    await tab(fo, 'svc'); await click(fo, '[data-svcb="main"]'); await openStayReq(fo, r3);   // 요청 칸 = 청소표 → 방 창
    await fo.evaluate(id => { const f = document.getElementById('rf-' + id), t = document.getElementById('rt-' + id); f.value = '13:00'; t.value = '15:00'; [f, t].forEach(e => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); }, r3);
    await click(fo, `[data-svc="req"][data-id="${r3}"]`); await fo.waitForTimeout(400);
    await openStayReq(fo, r2); await click(fo, `#dlg [data-svc="refuse"][data-id="${r2}"]`); await fo.waitForTimeout(400);
    const s2 = await secs(fo), y3 = rowOf(s2, r3), y2 = rowOf(s2, r2);
    rec('A10 그날 직접 넣은 요청이 규칙보다 먼저(목요일 객실에 13~15시 요청 · 수요일 객실에 청소 X)', y3 && y3.sec === 'fo-s-req' && /13:00~15:00/.test(y3.t) && y2 && /청소 X|청소 없음/.test(y2.t) && !/침구 교체/.test(y2.t), `${y3 && y3.t.slice(0, 60)} | ${y2 && y2.t.slice(0, 60)}`);
    const svc2 = await fo.evaluate(() => localStorage.getItem('opsFrame:v1:roomSvc')); await hk.evaluate(v => localStorage.setItem('opsFrame:v1:roomSvc', v), svc2); await reload(hk, 'svc');
    const h2 = await secs(hk), todo2 = h2['hk-s-todo'] || [];
    rec('A11 키핑에도 반영: 직접 요청한 방은 할 일에 있고, 청소 X 한 방은 없음', has(todo2, r3) && !has(todo2, r2), `할 재실 ${todo2.length}`);
    // 해제
    await room(fo, r1); await fo.click('#ctCard [data-crule="off"]'); await fo.waitForTimeout(600);
    const s3 = await secs(fo), z1 = rowOf(s3, r1), rl = await rules(fo);
    rec('A12 해제하면 다시 기본 정비로 올라오고, 해제 이력이 남음(규칙 기록은 지우지 않음)', z1 && z1.sec === 'fo-s-req' && /기본 정비/.test(z1.t) && rl && rl[r1] && rl[r1].off === true && rl[r1].memo === '수건만 문 앞' && rl[r1].hist.length === 2 && /해제/.test(rl[r1].hist[0].act), `${z1 && z1.t.slice(0, 50)} · off ${rl && rl[r1] && rl[r1].off} · 이력 ${rl && rl[r1] && rl[r1].hist.length}`);
    rec('A13 저장 자료: 객실 목록(main)과 따로 저장 · 이름 칸 없음', rl && Object.keys(rl[r2]).sort().join(',') === 'at,by,chk7,days,from,hist,memo,mode,role,to,uid' && await fo.evaluate(() => !!JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms), rl && Object.keys(rl[r2]).sort().join(','));
    // 퇴실하는 날: 규칙이 남아 있음을 프론트에 알려 준다(손님이 바뀌면 해제)
    const outId = Object.keys(base.roomDays[D].rooms).filter(k => /^퇴실/.test(base.roomDays[D].rooms[k].stay) && k.startsWith('main')).sort()[0];
    await setRule(fo, outId, { mode: 'daily' });
    const s4 = await secs(fo), o1 = rowOf(s4, outId);
    const o1t = await fo.evaluate(id => ((document.querySelector(`#ctCard tbody[data-ctroom="${id}"]`) || {}).innerText || '').replace(/\s+/g, ' '), outId);   // 2026-12-12 통일 2단계: 프론트 퇴실 줄 = 청소표 표 줄
    rec('A14 퇴실하는 객실에 규칙이 남아 있으면 프론트 퇴실 줄에 "고정 규칙 있음"', (o1 && /^fo-o-/.test(o1.sec) && /고정 규칙 있음/.test(o1.t)) || /고정 규칙 있음/.test(o1t), o1 ? o1.sec + ' · ' + o1.t.slice(0, 70) : o1t.slice(0, 70));
    await ctx.close(); await hctx.close();
  }
  // ================= B. 요청한 방만 정비하는 지점 =================
  {
    const seed = JSON.parse(JSON.stringify(base)); seed.settings = { main: { stayPolicy: 'request', stayWin: '10:00~16:00' } };
    const [r1, r2, r3, r4, f1, f2, f3, m2] = stays;   // f1 · f2 · f3 = 장기 투숙 점검일 · f3 · m2 = 메모만
    seed.roomDays[D].rooms[f1].day = 7; seed.roomDays[D].rooms[f2].day = 14; seed.roomDays[D].rooms[f3].day = 21;
    const ctx = await mkCtx(b, seed); const fo = await open(ctx, 'fo');
    const s0 = await secs(fo), n0 = await sumN(fo, 'sNo');
    const share = async () => fo.evaluate(() => { const o = {}; ['property', 'roomSvc', 'settings', 'roomDays', 'stayIndex'].forEach(c => { const v = localStorage.getItem('opsFrame:v1:' + c); if (v) o['opsFrame:v1:' + c] = v; }); return o; });
    const hctx = await mkCtx(b, seed, true); const hk = await open(hctx, 'hk');
    const sync = async () => { const v = await share(); await hk.evaluate(x => { for (const k in x) localStorage.setItem(k, x[k]); }, v); await reload(hk, 'svc'); return secs(hk); };
    const h0 = await sync(), t0 = h0['hk-s-todo'] || [];
    rec('B0 규칙 전: 요청 없음 = 본관 재실 전부 · 키핑 할 일에는 7일 점검 3실만', n0 === stays.length && t0.length === 3 && has(t0, f1) && has(t0, f2) && has(t0, f3), `요청 없음 ${n0}/${stays.length} · 키핑 할 재실 ${t0.map(x => x.no).join(',')}`);
    await setRule(fo, r1, { mode: 'req' });
    await setRule(fo, r2, { mode: 'daily', memo: '매일 수건 2장' });
    await setRule(fo, f1, { mode: 'req', chk7: false });
    await setRule(fo, f2, { mode: 'req' });
    await setRule(fo, r3, { mode: 'daily', from: '2026-12-03' });   // 내일부터
    await setRule(fo, f3, { mode: 'memo', memo: '본사 사용 · 수건만 교체' });
    await setRule(fo, m2, { mode: 'memo', memo: '문 앞에 두기' });
    const s1 = await secs(fo), n1 = await sumN(fo, 'sNo');
    const x1 = rowOf(s1, r1), x2 = rowOf(s1, r2), x3 = rowOf(s1, r3), xf1 = rowOf(s1, f1), xf2 = rowOf(s1, f2);
    rec('B1 "요청 없음" 숫자에서 빠짐(요청 있을 때만 2실 + 매일 1실 = 3실 줄어듦)', n1 === n0 - 3 && x1.sec === 'fo-s-rule' && xf1.sec === 'fo-s-rule', `${n0} → ${n1} · ${x1.sec} · ${xf1.sec}`);
    rec('B2 "매일" 규칙은 요청을 넣지 않아도 올라옴(고정 꼬리표 + 메모)', x2.sec === 'fo-s-req' && /10:00~16:00/.test(x2.t) && /고정: 매일/.test(x2.t) && /매일 수건 2장/.test(x2.t), x2.sec + ' · ' + x2.t.slice(0, 90));
    rec('B3 내일부터인 규칙은 오늘 적용되지 않음', x3.sec === 'fo-s-no' && !/고정/.test(x3.t), x3.sec + ' · ' + x3.t.slice(0, 60));
    rec('B4 점검을 유지한 객실은 7일 점검일에 "오늘 청소 없음"으로 빠지지 않음', xf2.sec === 'fo-s-no' && /14일 점검/.test(xf2.t), xf2.sec + ' · ' + xf2.t.slice(0, 70));
    const xf3 = rowOf(s1, f3), xm2 = rowOf(s1, m2);
    rec('B4-1 메모만 객실: "요청 없음" 그대로(경고 · 숫자에서 빠지지 않음) · 7일 점검 그대로 · 줄에 고정 메모', xm2.sec === 'fo-s-no' && /요청 없음|요청 전/.test(xm2.t) && /고정 메모: 문 앞에 두기/.test(xm2.t) && xf3.sec === 'fo-s-no' && /21일 점검/.test(xf3.t) && /고정 메모: 본사 사용/.test(xf3.t), `${xm2.sec} · ${xm2.t.slice(0, 60)} | ${xf3.sec} · ${xf3.t.slice(0, 60)}`);
    const h1 = await sync(), t1 = h1['hk-s-todo'] || [];
    const hf3 = rowOf(h1, f3), hm2 = rowOf(h1, m2);
    rec('B5-1 메모만 객실(키핑): 7일 점검 줄에 고정 메모 · 요청 없는 날에도 "요청 없음" 줄에 고정 메모', hf3 && hf3.sec === 'hk-s-todo' && /21일째 점검/.test(hf3.t) && /고정 메모: 본사 사용 · 수건만 교체/.test(hf3.t) && hm2 && hm2.sec === 'hk-s-off' && /고정 메모: 문 앞에 두기/.test(hm2.t), `${hf3 && hf3.sec + ' ' + hf3.t.slice(0, 80)} | ${hm2 && hm2.sec + ' ' + hm2.t.slice(0, 50)}`);
    rec('B5 키핑 할 일: 점검 제외한 객실은 7일째여도 없음 · 점검 유지 객실은 있음 · 매일 객실 있음', !has(t1, f1) && has(t1, f2) && has(t1, f3) && has(t1, r2) && !has(t1, r1) && t1.length === 3, `할 재실 ${t1.map(x => x.no).join(',')}`);
    await room(fo, r3);
    const bx = (await fo.locator('#ctCard .crule').innerText()).replace(/\s+/g, ' ');
    rec('B6 객실 상세에 "아직 시작 전" 표시', /아직 시작 전/.test(bx) && /12\/03부터/.test(bx), bx.slice(0, 100));
    // 요일 지정인데 요일을 안 고르면 저장되지 않음
    const before = JSON.stringify(await rules(fo));
    await room(fo, r4); await fo.click('#ctCard [data-crule="edit"]'); await fo.waitForTimeout(250); await fo.check('#cruleForm input[name="crMode"][value="days"]'); await fo.waitForTimeout(150);
    const daysShown = await fo.locator('#crDays').isVisible();
    await fo.click('#cruleForm button[type=submit]'); await fo.waitForTimeout(500);
    const fl = await fo.evaluate(() => (document.body.innerText.match(/청소할 요일을 하나 이상[^\n]*/) || [''])[0]);
    rec('B7 요일 지정을 고르면 요일 칸이 나오고, 요일 없이 저장하면 막고 알려 줌', daysShown && !!fl && JSON.stringify(await rules(fo)) === before, `요일 칸 ${daysShown} · "${fl}"`);
    await fo.check('#cruleForm input[name="crMode"][value="memo"]'); await fo.waitForTimeout(150);
    const chk7Hidden = !(await fo.locator('#crChk7W').isVisible());
    await fo.fill('#crMemo', ''); await fo.click('#cruleForm button[type=submit]'); await fo.waitForTimeout(500);
    const fl2 = await fo.evaluate(() => (document.body.innerText.match(/메모를 적어 주십시오[^\n]*/) || [''])[0]);
    rec('B7-1 메모만: 점검 칸이 숨고, 메모 없이 저장하면 막고 알려 줌', chk7Hidden && !!fl2 && JSON.stringify(await rules(fo)) === before, `점검 칸 숨김 ${chk7Hidden} · "${fl2}"`);
    // 적는 중에 화면이 다시 그려져도(다른 직원의 저장 등) 고른 값 · 적던 메모가 남는다
    await fo.check('#cruleForm input[name="crMode"][value="days"]'); await fo.check('#cruleForm input[name="crDay"][value="1"]'); await fo.fill('#crMemo', '적는 중');
    await fo.evaluate(() => { const v = document.querySelector('#ctCard [data-ctv="table"]'); (v || document.querySelector('[data-tab="svc"]')).click(); }); await fo.waitForTimeout(400);   // 378: 규칙 칸은 청소표 ✎ 창 → 같은 화면을 다시 그림
    const kept = await fo.evaluate(() => { const f = document.getElementById('cruleForm'); return f ? { mode: (f.querySelector('input[name="crMode"]:checked') || {}).value, mon: f.querySelector('input[name="crDay"][value="1"]').checked, memo: document.getElementById('crMemo').value, days: !document.getElementById('crDays').hidden } : null; });
    rec('B7-2 적는 중 화면이 다시 그려져도 고른 방식 · 요일 · 메모 유지', kept && kept.mode === 'days' && kept.mon && kept.memo === '적는 중' && kept.days, JSON.stringify(kept));
    // 권한 밖 저장 거절(서버 규칙 흉내: property 모음은 프론트 · 관리자만)
    for (const [role, name] of [['hk', '키핑'], ['fm', '시설']]) {
      const c2 = await mkCtx(b, seed); const p2 = await open(c2, role);
      await p2.route('**/__guard*', r => r.fulfill({ status: 204, body: '' }));   // 일부러 막히는 저장이 전체 점검의 "서버 규칙에 걸린 저장" 집계에 들어가지 않게
      const res = await p2.evaluate(async id => { const St = window.OPS.Store, patch = { [id]: { mode: 'daily', from: '2026-12-02' } };
        try { if (St.merge) await St.merge('property', 'cleanRules', patch); else await St.set('property', 'cleanRules', patch); return 'saved'; } catch (e) { return 'rejected ' + (e.code || '') + ' ' + e.message; } }, r4);
      const saved = await p2.evaluate(() => !!(JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).cleanRules);
      await room(p2, r1);
      rec(`B8 ${name} 계정: 규칙 저장 거절 · 화면에 상자 없음`, /^rejected 42501/.test(res) && !saved && !(await p2.locator('#ctCard .crule').count()), res.slice(0, 80));
      await c2.close();
    }
    await ctx.close(); await hctx.close();
  }
  // ================= C. 예약표 다시 올리기 + 운영 제외 객실 =================
  if (!XLSX) console.log('[NOTE] C 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 예약표를 만들 수 없음');
  else {
    const D0 = '2026-11-20', N = 30, C0 = 10, serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
    const cm = (nm, n) => `부킹닷컴 - 시험\n${nm}\n예약 번호\n${n}`;
    const ROOMS = ['1215', '1216'].concat(Array.from({ length: 30 }, (_, i) => String(1301 + i)));
    const CELLS = [['1215', '2026-11-29', 6, cm('KIM ALPHA', '4100000101'), 100000], ['1216', '2026-11-28', 8, cm('LEE BRAVO', '4100000102'), 70000], ['1301', '2026-11-30', 4, cm('JUNG ECHO', '4100000105'), 90000]];
    const book = name => { const ws = {}, merges = []; const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
      set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' }); for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
      const row = {}; ROOMS.forEach((n, i) => { row[n] = 5 + i; set(5 + i, 3, { t: 's', v: n }); set(5 + i, 1, { t: 's', v: '시험 객실' }); });
      CELLS.forEach(([n, d, k, c, amt]) => { const r = row[n], col = C0 + serial(d) - serial(D0); set(r, col, { t: 'n', v: amt, c: [{ a: 'test', t: c }] }); if (k > 1) merges.push({ s: { r, c: col }, e: { r, c: col + k - 1 } }); });
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + ROOMS.length, c: C0 + N } }); ws['!merges'] = merges;
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)');
      return { name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) }; };
    const upload = async (p, file) => { await tab(p, 'svc'); const before = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; });
      await p.setInputFiles('#rFile', [file]); { const g = await p.waitForSelector('#rvGo', { timeout: 2500 }).catch(() => null); if (g) await g.click(); } /* 2026-12-07 ERR-029 확인 창이 뜨면 "올리기" */ const t0 = Date.now(); let msg = before;
      while (Date.now() - t0 < 15000) { msg = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; }); if (msg && msg !== before && !/읽는 중/.test(msg)) break; await p.waitForTimeout(120); }
      await p.waitForTimeout(600); return msg; };
    const seed = JSON.parse(JSON.stringify(base)); seed.settings = { main: { stayPolicy: 'default', stayWin: '10:00~16:00' } };
    const ctx = await mkCtx(b, seed);
    try { const lib = f => fs.existsSync(f) ? f : null, x = lib(S + '/node_modules/xlsx/dist/xlsx.full.min.js'), z = lib(S + '/node_modules/jszip/dist/jszip.min.js');
      await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|jszip)@/, r => { const f = /\/xlsx@/.test(r.request().url()) ? x : z; return f ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); }); } catch (e) {}
    const fo = await open(ctx, 'fo');
    const m1 = await upload(fo, book('예약표_규칙_시험.xlsx'));
    const A = 'main-1215', E = 'main-1301';
    await setRule(fo, A, { mode: 'req', memo: '장기 투숙 · 금요일만 침구' });
    const s1 = await secs(fo), a1 = rowOf(s1, A), e1 = rowOf(s1, E);
    rec('C0 예약표 올림 → 1215호 규칙 설정 → "오늘 청소 없음" 단락', /예약표/.test(m1) && a1 && a1.sec === 'fo-s-rule' && e1 && e1.sec === 'fo-s-req', `${m1.slice(0, 50)} · ${a1 && a1.sec} · 1301 ${e1 && e1.sec}`);
    const m2 = await upload(fo, book('예약표_규칙_시험_2.xlsx'));
    const s2 = await secs(fo), a2 = rowOf(s2, A), rl2 = await rules(fo);
    rec('C1 예약표를 다시 올려도 고정 규칙 유지', /예약표/.test(m2) && a2 && a2.sec === 'fo-s-rule' && rl2 && rl2[A] && rl2[A].memo === '장기 투숙 · 금요일만 침구' && !rl2[A].off, `${a2 && a2.sec} · ${rl2 && rl2[A] && rl2[A].memo}`);
    // ---- 운영 제외 객실(관리자 = SYSTEM OWNER)
    rec('C2 프론트 화면에는 운영 제외 등록 칸이 없음', !(await fo.locator('#exclCard, #exclForm').count()), `칸 ${await fo.locator('#exclCard, #exclForm').count()}`);
    const mg = await open(ctx, 'mg'); await tab(mg, 'settings');
    const cnt = async () => mg.evaluate(() => ({ n: +(((document.getElementById('roomN') || {}).textContent || '').replace(/\D/g, '')) || 0, li: document.querySelectorAll('.excll li').length, card: !!document.getElementById('exclCard'), msg: ((document.getElementById('setMsg') || {}).textContent || '') }));
    const c0 = await cnt();
    await mg.selectOption('#exB', 'main'); await mg.fill('#exNo', '9999'); await mg.click('#exclForm button[type=submit]'); await mg.waitForTimeout(500);
    const cBad = await cnt();
    rec('C3 없는 호수는 등록되지 않고 알려 줌', c0.card && cBad.li === 0 && /객실 목록에 없습니다/.test(cBad.msg), cBad.msg.slice(0, 60));
    await mg.selectOption('#exB', 'main'); await mg.fill('#exNo', '1301'); await mg.fill('#exWhy', '위탁 종료'); await mg.click('#exclForm button[type=submit]'); await mg.waitForTimeout(700);
    { const wd = mg.locator('#warnDlg[open] [data-warn="1"]'); if (await wd.count()) { await wd.click(); await mg.waitForTimeout(700); } }   // 2026-12-21 결정 424 A3: 1301에 투숙이 적혀 있어 경고 창 — [그래도 제외](C6 "투숙이 적혀 있어도")
    const c1 = await cnt();
    rec('C4 운영 제외 등록 → 설정의 객실 수 1 줄고 목록에 보임', c1.li === 1 && c1.n === c0.n - 1 && /운영 제외로 등록/.test(c1.msg), `객실 수 ${c0.n} → ${c1.n} · 목록 ${c1.li}`);
    const store = await mg.evaluate(id => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')), St = JSON.parse(localStorage.getItem('opsFrame:v1:settings')); return { room: !!P.main.rooms[id], n: Object.keys(P.main.rooms).length, ex: (St.main.excl || {})[id] || null, policy: St.main.stayPolicy }; }, E);
    rec('C5 저장 자료: 객실 목록에서는 지우지 않음 · 설정에 누가 언제 왜 제외했는지 · 다른 설정은 그대로', store.room && store.ex && store.ex.no === '1301' && store.ex.why === '위탁 종료' && store.ex.at > 0 && store.policy === 'default', JSON.stringify(store).slice(0, 160));
    await tab(mg, 'board'); await click(mg, '[data-rb="main"]');
    const tile = p => p.evaluate(id => !!document.querySelector('.rt[data-room="' + id + '"]'), E);
    rec('C6 관리자 현황판에서 빠짐(투숙이 적혀 있어도)', !(await tile(mg)) && await mg.evaluate(id => !!document.querySelector('.rt[data-room="' + id + '"]'), A), `1301 칸 ${await tile(mg)}`);
    await reload(fo, 'board'); await click(fo, '[data-rb="main"]');
    const s3 = await secs(fo);
    rec('C7 프론트 현황판 · 청소 목록에서도 빠짐', !rowOf(s3, E) && !!rowOf(s3, A) && !(await (async () => { await tab(fo, 'board'); await click(fo, '[data-rb="main"]'); return tile(fo); })()), `청소 목록 1301 ${!!rowOf(s3, E)}`);
    const hk = await open(ctx, 'hk'); const hs = await secs(hk);
    rec('C8 키핑 청소 목록에서도 빠짐', !rowOf(hs, E) && Object.keys(hs).length > 0, `키핑 목록 1301 ${!!rowOf(hs, E)} · 단락 ${Object.keys(hs).length}`);
    const m3 = await upload(fo, book('예약표_규칙_시험_3.xlsx'));
    await tab(fo, 'board'); await click(fo, '[data-rb="main"]');
    rec('C9 예약표를 다시 올려도 운영 제외 유지 + "투숙이 적혀 있음"을 알려 줌', !(await tile(fo)) && /운영 제외로 등록한[^/]*1301호/.test(m3), (m3.match(/! 운영 제외[^/]*/) || [m3.slice(-80)])[0].slice(0, 120));
    // 관리자 아닌 계정의 저장 거절(서버 규칙 흉내: 설정은 SYSTEM OWNER만)
    await fo.route('**/__guard*', r => r.fulfill({ status: 204, body: '' }));
    const rej = await fo.evaluate(async () => { const St = window.OPS.Store; try { const cur = (await St.get('settings', 'main')) || {}; const next = Object.assign({}, cur, { excl: {} }); delete next.id; await St.set('settings', 'main', next); return 'saved'; } catch (e) { return 'rejected ' + (e.code || '') + ' ' + e.message; } });
    rec('C10 프론트 계정이 운영 제외를 바꾸려 하면 거절', /^rejected 42501/.test(rej) && await fo.evaluate(id => !!((JSON.parse(localStorage.getItem('opsFrame:v1:settings')).main.excl || {})[id]), E), rej.slice(0, 80));
    await reload(mg, 'settings'); await mg.click(`[data-excl-off="${E}"]`); await mg.waitForTimeout(700);
    const c2 = await cnt(); await tab(mg, 'board'); await click(mg, '[data-rb="main"]');
    rec('C11 해제하면 바로 돌아옴(객실 수 · 현황판)', c2.li === 0 && c2.n === c0.n && await tile(mg), `객실 수 ${c2.n} · 목록 ${c2.li} · 칸 ${await tile(mg)}`);
    await ctx.close();
  }
  rec('Z 화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
