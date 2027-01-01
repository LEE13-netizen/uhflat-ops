// 결정 628 인수인계 그림(1단계 — 앱 코드는 고치지 않음). 진짜 앱 화면(시험판)을 띄우고 창 · 카드 안의 글만 바꿔 찍는다. 이름 · 호수 · 내용은 모두 지어낸 값
//   사용: S=<run-all 기록 폴더> OUT=tools/mock/handover-628 node tools/mock/handover-628/render.js   (시험 서버 8765가 S/site를 보여 주고 있어야 함)
const { S, OUT } = process.env, fs = require('fs'); const { open, chromium } = require(S + '/ui-common.js');
const T = s => new Date(s + ':00+09:00').getTime(), D = '2026-12-02';
const CSS = `
#conn,#alert,.demo{display:none!important}
.hx{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.hx>li{display:grid;gap:4px;padding:12px;border:1px solid var(--hair,var(--line));border-radius:var(--r-card,14px);background:var(--card)}
.hx .t{font-size:16px;font-weight:600;line-height:1.45;overflow-wrap:anywhere}
.hx .m{font-size:13px;color:var(--muted)}
.hx .l{font-size:15px;line-height:1.45;padding-left:12px;border-left:2px solid var(--line)}
.hx .l small{font-size:13px;color:var(--muted);margin-left:6px}
.hx .b{display:inline-block;margin-right:6px;padding:1px 8px;border:1px solid var(--line);border-radius:999px;font-size:12.5px;font-weight:600;color:var(--muted);vertical-align:1px}
.hx .old{border-color:var(--warn-line,var(--warn));color:var(--warn)}
.hx .acts{margin-top:4px;justify-content:flex-end;gap:8px}.hx .acts .btn{min-height:44px}
.hx.c>li{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px}.hx.c .t{flex:1;font-size:15px;font-weight:500}.hx.c .btn{min-height:44px;flex:none}
.hnew{margin:0 0 12px;padding:14px;border:1px solid var(--warn);border-radius:var(--r-card,14px);background:var(--card)}
.hnew h2{margin:0 0 8px;font-size:18px}.hnew .btn.main{width:100%;min-height:56px;font-size:18px;margin-top:10px}
.h1f{display:grid;gap:8px}.h1f label{display:grid;grid-template-columns:64px 1fr;align-items:center;gap:8px;font-size:14px;color:var(--muted);margin:0}
.h1f .i{min-height:44px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-size:16px;line-height:1.45;color:var(--ink);white-space:pre-line;background:var(--card)}.h1f .i.e{color:var(--muted)}
.hask{display:flex;align-items:center;gap:8px;margin:0 0 0 72px;font-size:14px;color:var(--warn)}.hask .btn{min-height:44px}
.hl{margin:0 0 8px;font-size:14px;color:var(--muted)}
#dlg .hact{display:flex;align-items:center;gap:20px}#dlg .dacts,.dacts{margin-top:14px}.hact{display:flex!important;align-items:center;gap:20px!important}.hact .lnk{min-height:44px;font-size:15px}
@media(min-width:900px){.hnew{display:grid;grid-template-columns:1fr auto;gap:8px 16px;align-items:end}.hnew h2{grid-column:1/-1;margin:0}.hnew .btn.main{width:auto;padding:0 28px;margin:0}}
`;
const B = b => `<span class="b">${b}</span>`, li = (b, t, m, ls = '', a = '', old = '') => `<li><div class="t">${old}${B(b)}${t}</div><div class="m">${m}</div>${ls}${a}</li>`;
const L = (t, w) => `<div class="l">${t}<small>${w}</small></div>`;
const NEW = li('본관', '1207호 손님 23시 도착 예정, 짐 먼저 맡김', '주간 한가온 · 17:00') + li('신관', '1504호 리모컨 부품 내일 오전 입고', '주간 한가온 · 17:00');
const X = '<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>';
const ACT = '<div class="acts hact"><button class="lnk">한 줄 더 적기</button><button class="btn sm">끝남</button></div>', SEEN = '<div class="m">본 사람: 윤미소 17:01 · 서하늘 22:53 · <span class="warnt">아직 안 봄: 강이든(근무 중)</span></div>', OLD = '<span class="b old">3일 넘음</span>';
const V = {
  // (가) [근무 끝]에서 적는 창
  ga: { time: '17:00', me: '한가온', from: '08:00', dlg: `${X}<h3>인수인계</h3>
    <p class="hvto"><span>받는 사람</span> <b>프론트 · 지금 근무 중 2명 + 다음 근무자</b><span>윤미소 · 강이든에게 바로 보입니다</span></p>
    <h4 class="hvh4">새로 넘길 내용 <small>(한 줄 = 한 건)</small></h4>
    <div class="h1f"><label>인수인계<span class="i">1207호 손님 23시 도착 예정, 짐 먼저 맡김</span></label>
      <label>청소<span class="i e">예) 1504호 재실 요청 15시 이후</span></label>
      <label>시설<span class="i">1504호 리모컨 부품 내일 오전 입고</span></label>
      <div class="hask">1504호는 어느 동인가요? <button class="btn sm">본관</button><button class="btn sm">신관</button></div>
      <label>이슈<span class="i e">예) 1203호 소음 불만</span></label></div>
    <h4 class="hvh4">이어지는 내용 <span class="c">2</span> <small>다시 적지 않아도 그대로 넘어갑니다</small></h4>
    <ul class="hx c"><li><span class="t">${B('본관')}902호 에어컨 소음, 부품 기다리는 중</span><button class="btn sm">끝남</button></li><li><span class="t">${B('공통')}로비 정수기 점검 연락 기다림</span><button class="btn sm">끝남</button></li></ul>
    <h4 class="hvh4">남은 일 <span class="c">3</span> <small>처리 대기에 있어 안 적어도 됩니다</small></h4>
    <p class="hvq">넘기는 이유(필수)</p><div class="chips hvwhy"><button type="button" aria-pressed="true">다음 근무에서 이어서</button><button>손님 재실 · 외출 중</button><button>부품 · 물품 대기</button><button>시간 부족</button></div>
    <div class="acts dacts"><button type="button" class="btn main">인수인계하고 근무 끝</button></div>` },
  // (나) 근무 중인 사람에게 바로
  na: { time: '17:00', me: '윤미소', from: '14:00', top: `<section class="hnew" role="status"><h2>새 인수인계 <span class="c">2</span></h2><ul class="hx">${NEW}</ul><button type="button" class="btn main">확인했습니다</button></section>` },
  // (다) [근무 시작] 때
  da: { time: '22:52', me: '서하늘', from: '22:52', dlg: `${X}<h3>인수인계 받기</h3><p class="hl">서하늘님, 야간 근무를 시작했습니다.</p>
    <h4 class="hvh4">처음 보는 내용 <span class="c">3</span></h4>
    <ul class="hx">${li('본관', '1207호 손님 23시 도착 예정, 짐 먼저 맡김', '주간 한가온 · 오늘 17:00', L('23시 30분으로 늦어진다고 전화 옴', '미들 윤미소 · 21:10'))}
    ${li('신관', '1504호 리모컨 부품 내일 오전 입고', '주간 한가온 · 오늘 17:00')}
    ${li('본관', '902호 에어컨 소음, 부품 기다리는 중', '미들 윤미소 · 11/28 22:40', L('부품 내일 온다고 함. 손님께 말씀드림', '주간 한가온 · 오늘 11:20'), '', OLD)}</ul>
    <p class="hl" style="margin-top:12px">이미 확인한 내용 1건 ▸</p>
    <div class="acts dacts"><button type="button" class="btn main">확인했습니다</button></div>` },
  // (라) 누가 봤는지 · 끝남 · 3일 넘음(부서장 화면)
  ra: { time: '23:10', me: '정부장', from: '14:00', head: 1, page: `<section class="card"><h2>안 끝난 인수인계 <span class="c">3</span></h2>
    <ul class="hx">${li('본관', '902호 에어컨 소음, 부품 기다리는 중', '미들 윤미소 · 11/28 22:40', L('부품 내일 온다고 함. 손님께 말씀드림', '주간 한가온 · 오늘 11:20') + '<div class="m">본 사람: 한가온 · 윤미소 · 강이든 · 서하늘</div>', ACT, OLD)}
    ${li('본관', '1207호 손님 23시 도착 예정, 짐 먼저 맡김', '주간 한가온 · 오늘 17:00', L('23시 30분으로 늦어진다고 전화 옴', '미들 윤미소 · 21:10') + SEEN, ACT)}
    ${li('신관', '1504호 리모컨 부품 내일 오전 입고', '주간 한가온 · 오늘 17:00', SEEN, ACT)}</ul></section>
    <section class="card"><h2>끝난 인수인계</h2><ul class="hx">${li('공통', '로비 정수기 점검 연락 기다림', '야간 서하늘 · 어제 07:55', '<div class="m">✓ 끝남: 서하늘 · 오늘 23:05 <button class="lnk">되돌리기</button></div>')}</ul></section>` }
};
(async () => { const b = await chromium.launch(), bad = [];
  await Promise.all(Object.keys(V).flatMap(k => [['phone', 390], ['pc', 1366]].map(async ([n, w]) => { const v = V[k], H = { phone: { ga: 1050, na: 844, da: 844, ra: 1170 }, pc: { ga: 960, na: 820, da: 820, ra: 900 } }[n][k];
    const ctx = await b.newContext({ viewport: { width: w, height: H }, deviceScaleFactor: 2, isMobile: w < 500, hasTouch: w < 500, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const s = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8')), at = T(`${D}T12:00`), by = { at, by: '가짜', uid: 'u', role: 'FO' };
    s.roomSvc = {}; for (const id of Object.keys(s.roomDays[D].rooms)) s.roomSvc[D + '__' + id] = { date: D, roomId: id, sent: { ...by, via: '문자' }, co: by, start: by, cleaned: by, done: by, ci: by };   // 바탕 화면이 빨간 숫자로 덮이지 않게 다 끝난 하루로
    const du = (n, h) => ({ type: 'start', dept: 'FO', name: n, uid: '', at: T(`${D}T${h}`), date: D }); s.duty = { d1: du(v.me, v.from) };
    await ctx.addInitScript(([s, me, head]) => { if (localStorage.getItem('z')) return; localStorage.setItem('z', '1'); for (const k in s) localStorage.setItem('opsFrame:v1:' + k, JSON.stringify(s[k])); const U = { 'dutyMe:FO': me, 'guided:FO': '1', staffTest: '1', theme: 'dark' }; if (head) U.staffTestHead = '1'; for (const k in U) localStorage.setItem('opsFrameUi:' + k, U[k]); }, [s, v.me, v.head]);
    const { page } = await open(b, { role: 'fo', keep: ctx, time: `${D}T${v.time}:30+09:00` }); await page.addStyleTag({ content: CSS });
    if (v.page) { await page.evaluate(() => { const e = document.createElement('i'); e.dataset.tab = 'shift'; document.getElementById('view').append(e); e.click(); }); }
    await page.waitForTimeout(500);
    await page.evaluate(v => { const d = document.getElementById('dlg'); if (d.open) d.close();
      if (v.dlg) { document.getElementById('dlgBody').innerHTML = v.dlg; d.showModal(); document.activeElement.blur(); }
      if (v.top) { const r = document.getElementById('dutyRow'); r.insertAdjacentHTML('afterend', v.top); }
      if (v.page) document.getElementById('view').innerHTML = v.page;
      if (v.head) { const e = document.querySelector('#openbar'); if (e) { e.hidden = false; e.innerHTML = '<div class="obr"><button type="button" class="ob warn"><b>1</b> 3일 넘은 인수인계</button></div>'; } } }, v);
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/${k}-${n}.png` });
    const o = await page.evaluate(() => { const d = document.getElementById('dlg'); return [document.documentElement.scrollWidth - innerWidth, d.open ? d.scrollWidth - d.clientWidth : 0, d.open ? d.scrollHeight - d.clientHeight : 0]; }); console.log(k, n, '넘침(가로 · 창 가로 · 창 세로)', o.join(' ')); await ctx.close(); })));
  await b.close(); })().catch(e => { console.error(e); process.exit(1); });
