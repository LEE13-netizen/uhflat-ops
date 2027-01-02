// 결정 641 「미성년 투숙」 그림 — 진짜 앱(시험판)에 가짜 자료를 넣고, 새로 만들 칸만 그 위에 얹어 찍는다(앱 코드는 바꾸지 않음). 이름 · 번호는 모두 지어낸 값
//   사용: S=<run-all 기록 폴더> OUT=<그림 폴더> node render.js (시험 서버 8765가 S/site를 보여 주고 있어야 함)
const { S, OUT } = process.env; const { open, chromium } = require(S + '/ui-common.js'); const fs = require('fs');
const D = '2026-12-02', A = 'http://127.0.0.1:8765/';
const CSS = `#conn,#opsToast{display:none!important}
.mn{margin:12px 0;padding:0 0 12px;border-bottom:1px solid var(--line)}
.mn h4{margin:0 0 4px!important;padding:0!important;border:0!important;font-size:16px!important;font-weight:700!important;color:var(--ink)!important;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mn h4 .st{font-size:13px;font-weight:700;padding:3px 9px;border-radius:7px;background:var(--warn-bg);color:var(--warn)}.mn h4 .st.ok{background:var(--ok-bg,rgba(39,132,90,.2));color:var(--ok)}.mn h4 .st.hot{background:var(--hot-bg);color:var(--hot)}
.mn p{margin:4px 0;font-size:13.5px;color:var(--muted);line-height:1.5}.mn p b{color:var(--ink)}
.mn .who{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14.5px;margin:6px 0 10px}.mn .who .lnk{margin-left:auto}.mn .full .lnk{margin:0 4px!important;min-height:44px}
.mn ol{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.mn li{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px}
.mn li .n{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:14px;font-weight:700;border:1.5px solid var(--line);color:var(--muted)}
.mn li.ok .n{background:var(--ok);border-color:var(--ok);color:#101112}.mn li.now{border-color:var(--ink);background:var(--card2,rgba(255,255,255,.04))}.mn li.now .n{background:var(--ink);border-color:var(--ink);color:var(--card)}
.mn li .t{font-size:15px;font-weight:600;min-width:0}.mn li.wait .t{color:var(--muted);font-weight:500}.mn li .t small{display:block;font-size:13px;font-weight:400;color:var(--muted);margin-top:1px}
.mn li .full{grid-column:2/-1;display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:4px}.mn .btn{min-height:44px;margin:0}
.mn .ph{width:58px;height:76px;border-radius:7px;background:#e9e7e2;border:1px solid var(--line);position:relative;overflow:hidden}.mn .ph i{position:absolute;left:8px;right:8px;height:3px;background:#9b9891;border-radius:2px}
.mn .cks{display:grid;gap:8px;width:100%}.mn .cks .r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.mn .ck{min-height:46px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--ink);font:600 14.5px var(--font-ui);padding:8px 10px;text-align:left}.mn .ck.on{border-color:var(--ok);color:var(--ok)}.mn .ck.bad{border-color:var(--hot);color:var(--hot);background:var(--hot-bg)}
.mn .pick{display:grid;gap:8px;margin-top:8px}.mn .pick .btn{width:100%;text-align:left;justify-content:flex-start;padding:10px 14px;display:block;font-size:15px;height:auto!important;white-space:normal}.mn .pick small{display:block;font-weight:400;font-size:13px;color:var(--muted);margin-top:2px}
.mn .cnt{display:inline-flex;align-items:center;gap:0;border:1px solid var(--line);border-radius:10px}.mn .cnt b{min-width:44px;text-align:center;font-size:16px}.mn .cnt button{width:44px;height:44px;border:0;background:none;color:var(--ink);font-size:20px}
.mntag{display:inline-flex;gap:6px;align-items:center}`;
const PH = '<span class="ph"><i style="top:10px;right:20px"></i><i style="top:20px"></i><i style="top:28px"></i><i style="top:36px;right:16px"></i><i style="top:48px"></i><i style="top:60px;left:30px"></i></span>';
const li = (c, n, t, s, r, full) => `<li class="${c}"><span class="n">${c === 'ok' ? '✓' : n}</span><span class="t">${t}${s ? `<small>${s}</small>` : ''}</span>${r || '<span></span>'}${full ? `<div class="full">${full}</div>` : ''}</li>`;
const foot = '<p>프론트 · 관리 · 대표만 봅니다. 동의서 사진은 퇴실 3개월 뒤 저절로 지워집니다.</p>', L = t => `<button type="button" class="lnk">${t}</button>`, B = (t, m) => `<button type="button" class="btn ${m || ''}">${t}</button>`;
const who = (x, l) => `<div class="who"><b>미성년 2명</b><span>· ${x || '미성년 손님끼리'}</span>${l === 0 ? '' : L('고치기')}</div>`;
const sent = li('ok', 1, '안내와 양식 보냄', '11:20 김가짜', L('취소'));
const cks = (a, b, c) => `<div class="cks"><div class="r"><button class="ck ${a ? 'on' : ''}">${a ? '✓ ' : ''}동행자까지 신분증 봄</button><button class="ck ${b ? 'on' : ''}">${b ? '✓ ' : ''}동의서와 인원 같음</button></div><div class="r"><button class="ck ${c === 1 ? 'on' : ''}">${c === 1 ? '✓ ' : ''}모두 같은 성별</button><button class="ck ${c === 2 ? 'bad' : ''}">남녀가 섞임</button></div></div>`;
const ST = {
  off: `<section class="mn"><h4>미성년 투숙</h4><p>이 방에 <b>2008년생이거나 더 어린 손님</b>이 있으면 누르세요. (올해 기준)</p>${B('미성년 손님 있음')}</section>`,
  pick: `<section class="mn"><h4>미성년 투숙</h4><div class="who"><span>미성년 손님</span><span class="cnt"><button>−</button><b>2명</b><button>＋</button></span></div><p><b>누구와 함께 묵나요?</b></p><div class="pick">${B('미성년 손님끼리<small>서류 · 보호자 통화 · 도착 확인</small>')}${B('부모 아닌 어른과 함께<small>서류 · 보호자 통화 · 도착 확인</small>')}${B('부모(법정대리인)와 함께<small>도착하면 신분증만 확인 · 서류 없음</small>')}</div></section>`,
  send: `<section class="mn"><h4>미성년 투숙 <span class="st">남은 것 4</span></h4>${who()}<ol>${li('now', 1, '안내와 동의서 양식 보내기', '받을 서류 4가지가 글에 들어 있습니다', '', B('한국어 보내기', 'main') + B('English') + L('종이로 인쇄'))}${li('wait', 2, '서류 받기', '동의서 · 가족관계증명서 · 부모님 신분증')}${li('wait', 3, '보호자와 통화')}${li('wait', 4, '도착하면 확인', '본인과 동행자 신분증 · 인원 · 성별')}</ol>${foot}</section>`,
  doc: `<section class="mn"><h4>미성년 투숙 <span class="st">남은 것 3</span></h4>${who()}<ol>${sent}${li('now', 2, '서류 받기', '미성년 손님 한 명씩 모두', '', PH + B('동의서 사진 올리기 1/2', 'main') + '<div class="cks"><div class="r"><button class="ck on">✓ 가족관계증명서 봄</button><button class="ck">부모님 신분증 봄</button></div></div><p style="flex-basis:100%;margin:2px 0 0"><b>동의서만 올립니다.</b> 증명서와 신분증은 보고 누르기만 하세요.</p>')}${li('wait', 3, '보호자와 통화', '동의서에 적힌 번호로', B('통화함'))}${li('wait', 4, '도착하면 확인', '본인과 동행자 신분증 · 인원 · 성별', B('확인하기'))}</ol>${foot}</section>`,
  arr: `<section class="mn"><h4>미성년 투숙 <span class="st">남은 것 1</span></h4>${who()}<ol>${sent}${li('ok', 2, '서류 모두 받음', '13:05 김가짜', L('보기'))}${li('ok', 3, '보호자와 통화함', '13:12 이가짜', L('취소'))}${li('now', 4, '도착하면 확인', '함께 온 사람이 성인인지도 봅니다. 사진은 찍지 않습니다', '', cks(1, 1, 0))}</ol>${foot}</section>`,
  bad: `<section class="mn"><h4>미성년 투숙 <span class="st hot">입실할 수 없음</span></h4>${who()}<ol>${sent}${li('ok', 2, '서류 모두 받음', '13:05 김가짜', L('보기'))}${li('ok', 3, '보호자와 통화함', '13:12 이가짜', L('취소'))}${li('now', 4, '도착하면 확인', '함께 온 사람이 성인인지도 봅니다. 사진은 찍지 않습니다', '', cks(1, 1, 2))}</ol></section>`,
  done: `<section class="mn"><h4>미성년 투숙 <span class="st ok">✓ 모두 확인</span></h4>${who()}<p>안내 11:20 김가짜 · 동의서 2장과 서류 13:05 김가짜 · 보호자 통화 13:12 이가짜 · 도착 확인 15:31 이가짜</p><div class="who">${B('동의서 보기')}${L('펼치기')}</div>${foot}</section>` };
const fake = page => page.evaluate(D => {
  localStorage.setItem('opsFrameUi:ccmode', 'both');
  const rd = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, ids = Object.keys(rd).filter(k => /^main-/.test(k) && rd[k].stay === '입실').sort(), NM = ['김하늘', '이바다', 'PARK, MINA', '정다온', '오솔길', '최나래'];
  window.__ids = ids; const G = ids.map((room, i) => ({ room, ci: D, out: '2026-12-0' + (3 + i % 3), nights: 1 + i % 3, platform: ['야놀자', '아고다', '부킹닷컴'][i % 3], state: 'future', name: NM[i % 6], resNo: 'ZZ-1004' + i, phone1: '0100000123' + i, phone1Src: 'resv', version: 1, checkedOut: false }));
  OPS.Auth = { kind: 'personal', uid: 'u-me', name: '김가짜', head: false, lead: false, admin: false, dept: 'FO', role: 'staff', allowed: ['FO'], owner: false, lock() {} };
  const data = t => t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : t === 'chat_reads' ? [{ last_id: 0 }] : [];
  const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: t === 'sync_state' ? { last_ok_at: new Date(Date.now() - 6e5).toISOString(), fail_streak: 0 } : data(t)[0] || null, error: null }) : () => p }); return p; };
  OPS.SB = { from: q, rpc: async (fn, a) => fn === 'guest_get' ? { data: { row: G.find(g => g.room === a.p_room) || null, stale: false }, error: null } : fn === 'guest_recon' ? { data: { rows: G, full: true, n: G.length }, error: null } : fn === 'guest_first_can' ? { data: true, error: null } : fn === 'chat_read' ? { data: 0, error: null } : /^guest_/.test(fn) ? { data: { rows: [] }, error: null } : { data: null, error: { code: 'PGRST202', message: 'x' } },
    channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} }; OPS.Guest.clear();
}, D);
const shut = p => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
async function boot(b, mobile, h) {
  const ctx = await b.newContext({ viewport: mobile ? { width: 390, height: h || 844 } : { width: 1440, height: h || 900 }, deviceScaleFactor: 2, isMobile: !!mobile, hasTouch: !!mobile, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
  await ctx.addInitScript(s => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'dark'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const { page, log } = await open(b, { role: 'fo', keep: ctx, time: D + 'T15:20:00+09:00' }); await page.addStyleTag({ content: CSS }); await fake(page);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) { for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: A + f }); for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: A + f }); }
  await page.addStyleTag({ content: CSS }); await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(700); await shut(page);
  await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find(b => /근무 시작$/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); }); await page.waitForTimeout(500); await shut(page);
  return { ctx, page, log };
}
async function room(page, k) {
  await shut(page); await page.evaluate(() => { const e = document.createElement('button'); e.dataset.room = window.__ids[0]; document.body.append(e); e.click(); e.remove(); }); await page.waitForTimeout(1200);
  return page.evaluate(h => { const d = document.getElementById('dlg'), g = document.getElementById('gBox'); g.insertAdjacentHTML('afterend', h); g.nextElementSibling.scrollIntoView({ block: 'center' }); return [d.scrollWidth - d.clientWidth, [...d.querySelectorAll('.mn button:not(.lnk)')].filter(x => x.getBoundingClientRect().height < 43.5).length]; }, ST[k]);
}
const mark = page => page.evaluate(() => { if (document.querySelector('.arrcc .mnx')) return;
    const T = [['2명 · 서류 2개 · 통화 남음', '이어서'], ['1명 · 도착하면 신분증 · 성별', '확인하기']], R = [...document.querySelectorAll('.arrcc .arr-r')], by = i => R.find(r => r.querySelector('.arr-no').dataset.room === window.__ids[i]);
    T.forEach(([t, b], i) => { const r = by(i); r.classList.add('has'); r.insertAdjacentHTML('beforeend', `<div class="arr-tag mnx" style="flex-wrap:nowrap"><span style="flex:1 1 auto"><b>미성년</b> ${t}</span><button type="button" class="btn sm">${b}</button></div>`); });
    const r = by(2); r.classList.add('has'); r.insertAdjacentHTML('beforeend', '<div class="arr-tag" style="background:none;padding:2px 0"><span style="color:var(--ok);font-weight:600">✓ 미성년 1명 확인 끝</span></div>');
    document.querySelector('.arrcc .arrh h3').insertAdjacentHTML('beforeend', '<small style="display:block;color:var(--warn);font-weight:700;font-size:14px;margin-top:2px">미성년 확인 남음 2</small>');
    const l = by(0).parentElement; [2, 1, 0].forEach(i => l.prepend(by(i))); });
async function arr(page) {
  await shut(page); await page.evaluate(() => { const c = document.querySelector('[data-ccmode="both"]') || document.querySelector('[data-tab="center"]'); if (c) c.click(); }); await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('#chatTabs [data-chtab="arr"]').click()); await page.waitForTimeout(1200);
  await mark(page); return page.evaluate(() => { scrollTo(0, 0); return document.documentElement.scrollWidth - innerWidth; });
}
const warn = (page, ws, o) => page.evaluate(([ws, o]) => { OPS.Warn.ask(Object.assign({ room: window.__ids[0], ws: ws.map(ko => ({ k: 'minor', ko, en: ko })), act: 'ci', q: '그래도 입실 처리할까요?', go: '입실' }, o)); if (o && o.stop) { const d = document.getElementById('warnDlg'); d.querySelector('h3').textContent = '⛔ 입실할 수 없습니다'; d.querySelector('.acts').innerHTML = '<button class="btn">닫기</button><button class="btn main">다시 확인하기</button>'; } }, [ws, o || {}]);
(async () => {
  const b = await chromium.launch();
  const jobs = [
    async () => { const { page, log } = await boot(b, false, 1180); console.log('pc room', await room(page, 'doc')); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/1-room-pc.png' }); console.log(log.filter(x => /pageerror/.test(x)).join()); },
    async () => { const { page } = await boot(b, false, 900); console.log('pc arr', await arr(page)); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/2-arrivals-pc.png' });
      const W = no => [`본관 ${no}호 미성년 손님: 동의서 1장과 부모님 신분증을 아직 받지 못했습니다.`, `본관 ${no}호 미성년 손님: 보호자와 통화하지 않았습니다.`, `본관 ${no}호 미성년 손님: 본인과 동행자의 신분증 · 성별을 확인하지 않았습니다.`], no = await page.evaluate(() => window.__ids[0].split('-')[1]);
      await warn(page, W(no)); await page.waitForTimeout(300); await mark(page); await page.screenshot({ path: OUT + '/3-warning-pc.png' }); },
    ...['pick', 'send', 'doc', 'arr', 'done', 'off'].map(k => async () => { const { page } = await boot(b, true); console.log('ph', k, await room(page, k)); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/_p-${k}.png` }); }),
    async () => { const { page } = await boot(b, true); console.log('ph arr', await arr(page)); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('.arrcc').scrollIntoView({ block: 'start' })); await page.screenshot({ path: OUT + '/_p-arrlist.png' }); },
    async () => { const { page } = await boot(b, true); await room(page, 'doc'); const no = await page.evaluate(() => window.__ids[0].split('-')[1]); await warn(page, [`본관 ${no}호 미성년 손님: 동의서 1장과 부모님 신분증을 아직 받지 못했습니다.`, `본관 ${no}호 미성년 손님: 보호자와 통화하지 않았습니다.`, `본관 ${no}호 미성년 손님: 본인과 동행자의 신분증 · 성별을 확인하지 않았습니다.`]); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/_p-warn.png' }); },
    async () => { const { page } = await boot(b, true); await room(page, 'send'); await warn(page, ['x']); await page.evaluate(() => { const d = document.getElementById('warnDlg'); d.style.borderColor = 'var(--line)'; d.innerHTML = `<h3 style="color:var(--ink)">이 글과 양식을 보냅니다</h3><div style="white-space:pre-line;font-size:14px;line-height:1.55;border:1px solid var(--line);border-radius:10px;padding:12px;max-height:470px;overflow:auto">안녕하십니까 고객님, ○○ 호텔입니다.

미성년자 숙박은 동성끼리만 가능하며, 아래 서류를 한 분씩 모두 준비해 주셔야 합니다.

<b>미리 보내 주실 것</b>
1. 미성년자 숙박 보호자 동의서 (첨부한 양식)
2. 가족관계증명서
3. 부모님 신분증

<b>체크인 때 가져오실 것</b>
4. 숙박자 본인 신분증 (생년월일이 보이는 학생증도 가능)

주민등록번호 뒤 7자리는 가리고 보내 주세요. 확인을 위해 보호자분께 전화드립니다. 함께 오시는 분도 신분증을 꼭 지참해 주세요.</div><p style="font-size:13px;color:var(--muted);margin:10px 0 0">📎 동의서 양식.pdf · 투숙 12/2 ~ 12/3</p><div class="acts" style="margin-top:12px"><button class="btn">취소</button><button class="btn main">보내기</button></div>`; }); await page.waitForTimeout(400); await page.screenshot({ path: OUT + '/_p-msg.png' }); },
    async () => { const { page } = await boot(b, true); await room(page, 'doc'); await warn(page, ['x']); await page.evaluate(img => { const d = document.getElementById('warnDlg'); d.style.borderColor = 'var(--line)'; d.innerHTML = `<h3 style="color:var(--ink)">올리기 전에 보세요</h3><p class="wq" style="font-weight:400">주민등록번호가 보이면 <b>손가락으로 문질러</b> 까맣게 가리세요.</p><div style="position:relative;height:330px;overflow:hidden;border-radius:10px"><img src="${img}" style="width:100%"><i style="position:absolute;left:61%;top:121px;width:34%;height:15px;background:#000;border-radius:3px"></i></div><div class="acts" style="margin-top:12px"><button class="btn">다시 찍기</button><button class="btn main">이대로 올리기</button></div>`; }, 'data:image/png;base64,' + fs.readFileSync(OUT + '/4-form-ko.png').toString('base64')); await page.waitForTimeout(400); await page.screenshot({ path: OUT + '/_p-mask.png' }); },
    async () => { const { page } = await boot(b, true); await room(page, 'bad'); await warn(page, ['미성년 손님이 있는 방에 남녀가 함께 묵을 수 없습니다.', '받으면 호텔과 직원 본인이 함께 처벌받을 수 있습니다.'], { stop: 1, q: '잘못 눌렀으면 [다시 확인하기]에서 고치세요. 부모와 함께 온 손님이면 「부모와 함께」로 바꾸세요.' }); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/_p-stop.png' }); } ];
  for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(f => f().catch(e => console.log('ERR', e.message.slice(0, 300)))));
  const sheet = async (name, L) => { const p = await b.newPage({ viewport: { width: 60 + L.length * 420, height: 960 }, deviceScaleFactor: 1.5 }); await p.setContent(`<body style="margin:0;background:#2b2c2f;font-family:Pretendard Variable,sans-serif;color:#fff;display:flex;gap:30px;padding:24px 30px">${L.map(([f, t]) => `<div style="width:390px"><div style="font-size:19px;font-weight:700;margin:0 0 12px">${t}</div><img style="width:390px;border-radius:18px;display:block" src="data:image/png;base64,${fs.readFileSync(OUT + '/_p-' + f + '.png').toString('base64')}"></div>`).join('')}</body>`); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/' + name + '.png', fullPage: true }); };
  await sheet('1-room-phone-a', [['off', '① 켜기'], ['pick', '② 누구와 묵나'], ['send', '③ 안내 보내기'], ['msg', '③-2 보내는 글']]); await sheet('1-room-phone-b', [['doc', '④ 서류 · 통화'], ['mask', '④-2 올리기 전에 가리기'], ['arr', '⑤ 도착하면 확인'], ['done', '⑥ 끝']]);
  await sheet('2-3-phone', [['arrlist', '금일 입실 목록'], ['warn', '다 안 됐는데 [입실]'], ['stop', '남녀가 섞였을 때']]);
  fs.readdirSync(OUT).filter(f => f.startsWith('_p-')).forEach(f => fs.unlinkSync(OUT + '/' + f)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
