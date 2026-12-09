// qa:skip run-all이 supabase-js 경로를 넘겨 따로 돌림(5번 끝 "ui-pledge")
// [web] 2026-12-07 직원 "개인정보 및 업무정보 보호 서약"(대표 결정 12-07 · docs/예약자정보-0028-필수요건.md 2-6 · DB 규칙 0034) — 화면 시험
//   ① 로그인 직후 서약 화면 · 체크해야 [동의하고 시작] ② 저장 실패 = 넘어가지 않음 + 한국어 안내 + [다시 보내기] ③ 저장되면 업무 화면
//   ④ 이미 동의한 계정 = 바로 업무 화면 ⑤ 판이 오르면 다시 ⑥ 영어 ⑦ "이미 있음"은 저장된 것 ⑧ 동의하지 않고 로그아웃
//   ⑨ 건너뛰는 길은 없다(2026-12-08, 0034 운영 적용 뒤): 표 없음(PGRST205 · 42P01) · 연결 끊김 · 401 · 403 · 5xx · 시간 초과 모두 막고 [다시 확인]
//   ⑩ 서약 문구 파일(web/pledge.js)이 없어도 업무 화면이 열리지 않는다 — "서약 화면을 불러오지 못했습니다" + [다시 확인](파일부터 다시 받음)
//   실제 supabase-js(UMD)를 쓰고 서버 응답만 대신 준다(서버 규칙 자체는 tools/qa/sql/0034-pledge-grade-test.sql로 시험 DB에서 확인).
//   사용: node ui-pledge.js <supabase.js 경로> (gate.html은 run-all이 띄운 8765 서버)
const { chromium, devices } = require('playwright'); const fs = require('fs');
// 2026-12-08 화면의 현재 서약 판(0028 적용 때 2) — 시험은 특정 판 번호에 묶지 않는다
const PV = (() => { const w = {}; new Function('window', require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'web/pledge.js'), 'utf8'))(w); return w.OPS_PLEDGE.ver; })();
const LIB = fs.readFileSync(process.argv[2], 'utf8'); const URL = process.env.GATE_URL || 'http://127.0.0.1:8765/gate.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = () => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated', aud: 'authenticated' }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'qa@staff.uhc.internal', app_metadata: { kind: 'staff' }, user_metadata: {} };
const PROF = { user_id: UID, login_id: 'qa', name: '시험', title: '매니저', role: 'staff', active: true, must_change_pin: false, dept_id: 1, departments: { code: 'FO', name: '프론트' } };
// srv = 서버 대역의 상태: rows(동의 기록) · fail(넣기를 몇 번 실패시킬지) · failKind('500' | 'net') · missing(0034 적용 전 = 표 없음) · dup(넣으면 "이미 있음") · gets/posts(받은 요청)
async function ctxNew(b, srv, { mobile, ver, lang } = {}) {
  const ctx = await b.newContext(mobile ? { ...devices['iPhone 13'], locale: 'ko-KR' } : { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' });
  if (ver) await ctx.addInitScript(v => { let p; Object.defineProperty(window, 'OPS_PLEDGE', { configurable: true, get() { return p; }, set(x) { x.ver = v; p = x; } }); }, ver);   // 문구 판이 오른 뒤를 흉내
  if (lang) await ctx.addInitScript(l => { try { localStorage.setItem('opsFrameUi:lang', l); } catch (e) {} }, lang);
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: LIB }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route(/\/web\/pledge\.js/, r => (srv.noPl ? r.abort() : r.continue()));   // srv.noPl = 서약 문구 파일을 받지 못하는 경우(⑩)
  await ctx.route(/supabase\.co\//, r => { const u = decodeURIComponent(r.request().url()), m = r.request().method();
    const j = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return j({});
    if (/functions\/v1\/login/.test(u)) return j({ access_token: jwt(), refresh_token: 'r-' + Date.now() });
    if (/auth\/v1\/user/.test(u)) return j(USER);
    if (/auth\/v1\/token/.test(u)) return j({ access_token: jwt(), refresh_token: 'r2', token_type: 'bearer', expires_in: 3600, user: USER });
    if (/auth\/v1\/logout/.test(u)) return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' });
    if (/auth\/v1\/health/.test(u)) return j({ name: 'GoTrue' });
    if (/rest\/v1\/rpc\/ops_login_cfg/.test(u)) return j({ legacy: false, signup: true });
    if (/rest\/v1\/profiles/.test(u)) return j(/user_id=eq/.test(u) ? [PROF] : []);
    if (/rest\/v1\/staff_pledges/.test(u)) {
      if (m === 'GET' && srv.getErr && srv.getFail > 0) { srv.getFail--; srv.gets.push(u);   // 동의 기록 확인(읽기)이 실패하는 여러 경우
        switch (srv.getErr) {
          case 'PGRST205': return j({ code: 'PGRST205', details: null, hint: null, message: "Could not find the table 'public.staff_pledges' in the schema cache" }, 404);
          case '42P01': return j({ code: '42P01', details: null, hint: null, message: 'relation "public.staff_pledges" does not exist' }, 404);
          case 'PGRST202': return j({ code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.x in the schema cache' }, 404);
          case '401': return j({ code: 'PGRST301', details: null, hint: null, message: 'JWT expired' }, 401);
          case '403': return j({ code: '42501', details: null, hint: null, message: 'permission denied for table staff_pledges' }, 403);
          case '500': return j({ code: 'XX000', message: 'boom' }, 500);
          case '502': return r.fulfill({ status: 502, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: '<html>Bad Gateway</html>' });
          case 'net': return r.abort();
          case 'hang': return;   // 답하지 않음(시간 초과)
        } }
      if (srv.missing) return j({ code: 'PGRST205', details: null, hint: null, message: "Could not find the table 'public.staff_pledges' in the schema cache" }, 404);
      if (m === 'GET') { srv.gets.push(u); const g = /version=gte\.(\d+)/.exec(u), min = g ? +g[1] : 0; return j(srv.rows.filter(x => x.user_id === UID && x.version >= min).map(x => ({ version: x.version })).slice(0, 1)); }
      if (m === 'POST') { const body = JSON.parse(r.request().postData() || '{}'); srv.posts.push(body);
        if (srv.fail > 0) { srv.fail--; return srv.failKind === 'net' ? r.abort() : j({ code: 'XX000', message: 'boom' }, 500); }
        if (srv.dup) return j({ code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "staff_pledges_once"' }, 409);
        srv.rows.push({ user_id: UID, version: body.version, lang: body.lang, agreed_at: new Date().toISOString() }); return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
      return j({ code: '42501', message: 'denied' }, 403);   // 고치기 · 지우기는 서버가 거절(화면은 보내지 않아야 함)
    }
    if (/rest\/v1\//.test(u)) return j([]);
    return r.abort(); });
  return ctx;
}
const S0 = o => Object.assign({ rows: [], fail: 0, failKind: '500', missing: false, dup: false, getErr: '', getFail: 99, gets: [], posts: [] }, o);
async function login(page) {
  await page.click('[data-gdept="FO"]'); await page.waitForTimeout(300);
  await page.fill('#gId', 'qa'); for (const d of '123456') await page.click(`.gpad [data-k="${d}"]`);
  await page.waitForTimeout(2500);
}
const st = page => page.evaluate(() => { const g = document.getElementById('gate'), p = document.getElementById('gPledge'), go = document.getElementById('gPlGo'), c = document.querySelector('.gpl-c'), o = document.getElementById('gPlOut'), top = p && p.querySelector('.gpl-top');
  const h = e => e ? Math.round(e.getBoundingClientRect().height) : 0;
  return { gate: !g.hidden, pledge: !!p, app: !!(window.OPS && window.OPS.Core), title: p ? (p.querySelector('.gpl-t') || {}).textContent || '' : '', top: top ? top.textContent : '', topW: top ? +getComputedStyle(top).fontWeight : 0, items: p ? [...p.querySelectorAll('.gpl-l li')].map(x => x.textContent) : [], note: p ? (p.querySelector('.gpl-n') || {}).textContent || '' : '',
    check: c ? c.textContent.trim() : '', checked: !!(document.getElementById('gPlChk') || {}).checked, go: go ? go.textContent.trim() : '', dis: go ? go.disabled : null, msg: p ? (p.querySelector('.gmsg') || {}).textContent.trim() : '', err: !!(p && p.querySelector('.gmsg.err')), ver: p ? (p.querySelector('.gpl-v') || {}).textContent.trim() : '',
    hGo: h(go), hChk: h(c), hOut: h(o), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, inputs: p ? p.querySelectorAll('input:not([type=checkbox]), textarea, select').length : 0, pad: !!document.querySelector('#gate .gpad') }; });
(async () => {
  // 0 문구 대조(파일만 읽음): web/pledge.js의 서약 본문이 docs 2-6의 공식 문구와 글자까지 같고, 판 1에는 연락처 14일 삭제 문장이 없다
  { const path = require('path'); const root = path.join(__dirname, '..', '..'); const has = f => fs.existsSync(path.join(root, f));
    if (has('web/pledge.js') && has('docs/예약자정보-0028-필수요건.md')) {
      const w = {}; new Function('window', fs.readFileSync(path.join(root, 'web/pledge.js'), 'utf8'))(w); const P = w.OPS_PLEDGE;
      const doc = fs.readFileSync(path.join(root, 'docs/예약자정보-0028-필수요건.md'), 'utf8').replace(/\*\((판 \d+부터|from version \d+)\)\* /g, '');   // 문서의 판 표시(판 2부터 · 판 3부터)는 비교에서 뺀다(화면에는 없는 표시)
      const miss = []; for (const l of ['ko', 'en']) for (const t of [P[l].title, P[l].top, ...P[l].items, P[l].note, P[l].check, P[l].go]) if (!doc.includes(t)) miss.push(l + ': ' + t.slice(0, 30));
      rec('0-1 서약 본문(한국어 · 영어 20줄)이 docs 2-6 공식 문구와 글자까지 같음', !miss.length, miss.join(' / ') || '모두 있음');
      const body = JSON.stringify([P.ko.top, P.ko.items, P.ko.note, P.en.top, P.en.items, P.en.note]);
      rec('0-2 판 1에는 "연락처 14일 삭제" 문장이 없음(판 2 = 0028 적용 때)', P.ver !== 1 || !/14일|14 days/.test(body), 'ver ' + P.ver);
      // 0-3 (2026-12-08) 화면의 판과 서버의 현재 판이 같은가 — 0028이 private.pledge_ok(private.pledge_cur())로 손님 정보 읽기를 가른다. 어긋나면 화면에서 동의해도 서버가 거절한다
      //   규칙 파일 전체에서 pledge_cur 정의를 모두 찾아 가장 큰 값을 서버의 현재 판으로 본다(판은 오르기만 한다. 0028은 파일 번호가 0034보다 앞이지만 적용은 뒤라 "이름순 마지막"으로 읽으면 틀린다)
      { const dir = path.join(root, 'supabase/migrations'); let cur = null, src = '';
        for (const f of fs.readdirSync(dir).sort()) { const re = /function private\.pledge_cur\(\)[\s\S]*?\$f\$\s*select\s+(\d+)\s*\$f\$/g, t = fs.readFileSync(path.join(dir, f), 'utf8'); let m; while ((m = re.exec(t))) if (cur === null || +m[1] > cur) { cur = +m[1]; src = f; } }
        rec('0-3 화면의 판(web/pledge.js ver) = 서버의 현재 판(규칙 파일들의 private.pledge_cur() 중 가장 큰 값)', cur !== null && cur === P.ver, `화면 ${P.ver} · 서버 ${cur} (${src || '규칙 파일에 없음'})`); }
    } else rec('0-1 서약 문구 대조', false, '저장소 파일을 찾지 못함(tools/qa에서 실행)'); }
  const b = await chromium.launch();
  for (const mobile of [false, true]) { // ================= ①②③ 처음 로그인 → 서약 → 저장 실패 → 다시 보내기 → 업무 화면 =================
    const T = mobile ? '(휴대폰) ' : '', srv = S0({ fail: 1, failKind: mobile ? 'net' : '500' });
    const ctx = await ctxNew(b, srv, { mobile }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    const a = await st(page);
    rec(T + '① 로그인 직후 서약 화면이 뜨고 업무 화면은 아직 시작하지 않음(화면 파일도 안 불러옴)', a.gate && a.pledge && !a.app && !a.pad, JSON.stringify({ gate: a.gate, pledge: a.pledge, app: a.app }));
    rec(T + `① 문구 = 판 ${PV}: 제목 · 굵은 금지 문장 · 5개 항목 · ※ 안내 · 체크 문장 · 단추 이름`, a.title === '개인정보 및 업무정보 보호 서약' && /촬영·캡처·복사하여 외부로 전송/.test(a.top) && a.topW >= 700 && a.items.length === 5 && /예약정보\(성명·예약번호·연락처\)/.test(a.items[0]) && /개인정보 보호법/.test(a.items[4]) && /퇴사 후에도/.test(a.items[4]) && /^※ 임직원 본인의/.test(a.note) && a.check === '위 내용을 읽고 이해하였으며, 이에 동의합니다.' && a.go === '동의하고 시작', `${a.title} · ${a.items.length}항 · ${a.go}`);
    rec(T + (PV === 1 ? '① 판 1에는 "고객 연락처 14일 삭제" 문장이 없음(아직 연락처를 저장하지 않음)' : PV === 2 ? '① 판 2에는 "고객 연락처 14일 삭제" · "백업 최대 7일" 문장이 있음(0028)' : `① 판 ${PV}에는 "성명·예약번호 1년" · "연락처 3개월" · "백업 최대 7일" 문장이 있고 14일 문장은 없음(0050)`) + ' · 판 번호와 계정 이름이 보임',
      (PV === 1 ? !/14일/.test(a.items.join(' ')) : PV === 2 ? /퇴실 후 14일이 지나면 자동으로 삭제/.test(a.items[0]) && /백업에 최대 7일/.test(a.items[0])
        : /성명·예약번호는 퇴실 후 1년이 지나면 자동으로 삭제/.test(a.items[0]) && /연락처는 퇴실 후 3개월이 지나면 자동으로 삭제/.test(a.items[0]) && /백업에 최대 7일/.test(a.items[0]) && !/14일/.test(a.items.join(' '))) && new RegExp('서약 문구 판 ' + PV + '$').test(a.ver) && /시험/.test(a.ver), a.ver);
    rec(T + '① 체크 전에는 단추가 꺼져 있음 + "체크해야 시작할 수 있습니다" · 입력 칸 없음', a.dis === true && !a.checked && /체크해야/.test(a.msg) && a.inputs === 0, JSON.stringify({ dis: a.dis, msg: a.msg, inputs: a.inputs }));
    rec(T + '① 누르는 곳 44px 이상(체크 줄 · 단추 · 로그아웃) · 옆으로 넘침 없음', a.hGo >= 44 && a.hChk >= 44 && a.hOut >= 44 && a.over <= 0, JSON.stringify({ go: a.hGo, chk: a.hChk, out: a.hOut, over: a.over }));
    const top0 = await page.evaluate(() => { const g = document.getElementById('gate'); g.scrollTop = 0; const t = document.querySelector('.gpl-t').getBoundingClientRect(), strip = document.querySelector('.envstrip'), sb = strip ? strip.getBoundingClientRect().bottom : 0; g.scrollTop = g.scrollHeight; const go = document.getElementById('gPlOut').getBoundingClientRect(); return { title: Math.round(t.top), strip: Math.round(sb), outBottom: Math.round(go.bottom), vh: innerHeight }; });
    rec(T + '① 긴 서약문: 맨 위로 올리면 제목이 화면 안(가려지지 않음) · 맨 아래로 내리면 로그아웃 단추까지 보임', top0.title >= top0.strip && top0.outBottom <= top0.vh + 1, JSON.stringify(top0));
    await page.click('#gPlGo', { force: true }).catch(() => {}); await page.keyboard.type('123456'); await page.waitForTimeout(500);
    const a2 = await st(page);
    rec(T + '① 체크 없이 단추 · 숫자 글쇠를 눌러도 넘어가지 않고 서버로 아무것도 보내지 않음', a2.pledge && !a2.app && srv.posts.length === 0, `보낸 것 ${srv.posts.length}`);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/pledge' + (mobile ? '-m' : '') + '.png', fullPage: true }).catch(() => {});
    await page.click('.gpl-c'); await page.waitForTimeout(200);
    const c1 = await st(page);
    rec(T + '② 체크 1번 → 단추 켜짐', c1.checked && c1.dis === false, JSON.stringify({ checked: c1.checked, dis: c1.dis }));
    await page.click('#gPlGo'); await page.waitForTimeout(1500);
    const f = await st(page);
    rec(T + `② 저장 실패(${mobile ? '연결 끊김' : '서버 오류'}) → 업무 화면으로 넘어가지 않음 + 한국어 안내 + 단추 = "다시 보내기" · 체크는 그대로`, f.pledge && !f.app && f.err && /동의 기록을 저장하지 못했습니다/.test(f.msg) && /넘어가지 않습니다/.test(f.msg) && f.go === '다시 보내기' && f.checked && f.dis === false, `${f.go} · ${f.msg.slice(0, 40)}`);
    await page.click('#gPlGo'); await page.waitForTimeout(3000);
    const g = await st(page), p0 = srv.posts[srv.posts.length - 1] || {};
    rec(T + '③ 다시 보내기 1번 → 저장됨 → 업무 화면(서약 화면 닫힘)', !g.gate && g.app && srv.rows.length === 1, JSON.stringify({ gate: g.gate, app: g.app, rows: srv.rows.length }));
    rec(T + '③ 화면이 보내는 것은 판 번호 · 언어뿐(계정 · 시각은 서버가 채움)', srv.posts.length === 2 && Object.keys(p0).sort().join() === 'lang,version' && p0.version === PV && p0.lang === 'ko', JSON.stringify(srv.posts));
    const g0 = srv.gets.length; await page.reload(); await page.waitForTimeout(3000);
    const r1 = await st(page);
    rec(T + '③ 같은 창 새로고침 → 서약을 다시 묻지 않고 바로 업무 화면(서버에 다시 묻지도 않음)', !r1.gate && r1.app && srv.gets.length === g0 && srv.posts.length === 2, `읽기 ${g0}→${srv.gets.length}`);
    rec(T + '화면 오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= ④ 이미 동의한 계정 · ⑤ 판이 오르면 다시 =================
    const srv = S0({ rows: [{ user_id: UID, version: PV, lang: 'ko' }] });
    let ctx = await ctxNew(b, srv); let page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    const a = await st(page);
    rec('④ 이미 현재 판에 동의한 계정: 새 창 · 다시 로그인해도 서약 없이 바로 업무 화면(서버 기록으로 판단)', !a.gate && a.app && srv.gets.length === 1 && srv.posts.length === 0, JSON.stringify({ gate: a.gate, app: a.app, gets: srv.gets.length }));
    await ctx.close();
    ctx = await ctxNew(b, srv, { ver: PV + 1 }); page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    const v = await st(page);
    rec(`⑤ 문구 판이 ${PV + 1}로 오르면 판 ${PV}에 동의한 계정도 다시 서약 화면`, v.pledge && !v.app && new RegExp('판 ' + (PV + 1) + '$').test(v.ver), v.ver);
    await page.click('.gpl-c'); await page.click('#gPlGo'); await page.waitForTimeout(3000);
    const v2 = await st(page);
    rec(`⑤ 동의 → 판 ${PV + 1} 기록이 추가됨(판 ${PV} 기록은 그대로) → 업무 화면`, v2.app && srv.rows.map(x => x.version).join() === PV + ',' + (PV + 1) && srv.posts[0].version === PV + 1, srv.rows.map(x => x.version).join());
    await ctx.close();
  }
  { // ================= ⑥ 영어 =================
    const srv = S0({});
    const ctx = await ctxNew(b, srv, { lang: 'en' }); const page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    const e = await st(page), ko = (e.title + e.top + e.items.join('') + e.note + e.check + e.go + e.msg).match(/[가-힣]+/g) || [];
    rec('⑥ 화면 언어가 EN이면 서약도 영어(본문에 한글 없음) · 5개 항목 · 판 '+PV+' 보관 기간 문장 '+(PV === 1 ? '없음' : PV === 2 ? '14일' : '1년 · 3개월'), e.pledge && e.title === 'Privacy and Work Information Protection Pledge' && e.items.length === 5 && e.go === 'Agree and start' && !ko.length && (PV === 1 ? !/14 days/.test(e.items.join(' ')) : PV === 2 ? /deleted automatically 14 days after check-out/.test(e.items[0]) && /backups for up to 7 more days/.test(e.items[0])
        : /deleted automatically 1 year after check-out/.test(e.items[0]) && /deleted automatically 3 months after check-out/.test(e.items[0]) && /backups for up to 7 more days/.test(e.items[0]) && !/14 days/.test(e.items.join(' '))), `${e.title} · 한글 ${ko.length} · 판 ${PV}`);
    await page.click('.gpl-c'); await page.click('#gLang'); await page.waitForTimeout(300);
    const k = await st(page);
    rec('⑥ 서약 화면에서 [한국어]로 바꾸면 한국어 문구 · 체크는 그대로', k.pledge && k.title === '개인정보 및 업무정보 보호 서약' && k.checked && k.dis === false, `${k.title} · 체크 ${k.checked}`);
    await page.click('#gLang'); await page.waitForTimeout(300); await page.click('#gPlGo'); await page.waitForTimeout(3000);
    const e2 = await st(page);
    rec('⑥ 영어로 동의하면 기록의 언어 = en', e2.app && srv.posts.length === 1 && srv.posts[0].lang === 'en' && srv.posts[0].version === PV, JSON.stringify(srv.posts));
    await ctx.close();
  }
  { // ================= ⑦ 이미 있음(중복) =================
    const srv2 = S0({ dup: true }); const ctx = await ctxNew(b, srv2); const page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    await page.click('.gpl-c'); await page.click('#gPlGo'); await page.waitForTimeout(3000);
    const d = await st(page);
    rec('⑦ 서버가 "이미 있음"(다른 창에서 먼저 동의)이라고 답하면 저장된 것으로 보고 업무 화면', !d.gate && d.app && srv2.posts.length === 1, JSON.stringify({ gate: d.gate, app: d.app }));
    await ctx.close();
  }
  { // ================= ⑨ 건너뛰는 길은 없다 — 동의 기록을 확인하지 못하면(표 없음 포함) 막는다(2026-12-08, 0034 운영 적용 뒤 "표 없음이면 건너뜀"을 지움) =================
    const ck = page => page.evaluate(() => { const g = document.getElementById('gate'), p = document.getElementById('gPledge'), re = document.getElementById('gPlRe'), m = p && p.querySelector('.gmsg');
      return { gate: !g.hidden, box: !!p, re: !!re, reH: re ? Math.round(re.getBoundingClientRect().height) : 0, chk: !!document.getElementById('gPlChk'), items: p ? p.querySelectorAll('.gpl-l li').length : 0, msg: m ? m.textContent.trim() : '', err: !!(p && p.querySelector('.gmsg.err')), out: !!document.getElementById('gPlOut'), app: !!(window.OPS && window.OPS.Core) }; });
    for (const [code, name] of [['PGRST205', '표 없음(PGRST205)'], ['42P01', '표 없음(42P01)'], ['net', '연결 끊김'], ['401', '401 로그인 만료'], ['403', '403 권한 없음'], ['500', '500 서버 오류'], ['502', '502(코드 없는 답)'], ['PGRST202', '다른 "찾지 못함" 코드'], ['hang', '답 없음(시간 초과 8초)']]) {
      const srv = S0({ getErr: code }); const ctx = await ctxNew(b, srv); const page = await ctx.newPage();
      await page.goto(URL); await page.waitForTimeout(1500); await login(page); if (code === 'hang') await page.waitForTimeout(7500);
      const c = await ck(page);
      rec(`⑨ 막힘: ${name} → 업무 화면으로 넘어가지 않음 · 서약 체크도 내놓지 않음 · 한국어 안내 + [다시 확인] + 로그아웃`, c.gate && c.box && c.re && !c.chk && c.items === 0 && !c.app && c.err && /확인하지 못했습니다/.test(c.msg) && c.out && c.reH >= 44 && srv.posts.length === 0, JSON.stringify(c));
      await ctx.close();
    }
    { // 다시 확인 → 동의 필요로 확인되면 서약 화면 → 동의 → 업무 화면
      const srv = S0({ getErr: '500', getFail: 2 }); const ctx = await ctxNew(b, srv); const page = await ctx.newPage();
      await page.goto(URL); await page.waitForTimeout(1500); await login(page);
      await page.click('#gPlRe'); await page.waitForTimeout(1500); const c1 = await ck(page);
      rec('⑨ [다시 확인]을 눌러도 또 실패하면 그대로 막힘(같은 안내)', c1.gate && c1.re && !c1.app && /확인하지 못했습니다/.test(c1.msg), JSON.stringify({ re: c1.re, app: c1.app, gets: srv.gets.length }));
      await page.click('#gPlRe'); await page.waitForTimeout(1500); const c2 = await ck(page);
      rec('⑨ 서버가 돌아온 뒤 [다시 확인] → 서약 화면(체크 · 5개 항목)', c2.gate && c2.chk && c2.items === 5 && !c2.re && !c2.app, JSON.stringify({ chk: c2.chk, items: c2.items }));
      await page.click('.gpl-c'); await page.click('#gPlGo'); await page.waitForTimeout(3000); const c3 = await ck(page);
      rec('⑨ 이어서 체크 + 동의 → 기록 1줄 → 업무 화면', !c3.gate && c3.app && srv.rows.length === 1, JSON.stringify({ gate: c3.gate, app: c3.app, rows: srv.rows.length }));
      await ctx.close();
    }
    { // 이미 동의한 계정: 확인 실패 때 서약을 다시 받지 않고, 다시 확인되면 바로 업무 화면 · 영어 안내 · 로그아웃
      const srv = S0({ getErr: 'net', getFail: 1, rows: [{ user_id: UID, version: PV, lang: 'ko' }] }); const ctx = await ctxNew(b, srv, { lang: 'en' }); const page = await ctx.newPage();
      await page.goto(URL); await page.waitForTimeout(1500); await login(page); const c0 = await ck(page);
      rec('⑨ 영어 화면: 확인 실패 안내 · 단추가 영어(한글 없음)', c0.re && /could not be checked/i.test(c0.msg) && !/[가-힣]/.test(await page.locator('#gPledge .gmsg, #gPlRe, #gPlOut').allInnerTexts().then(a => a.join(' '))), c0.msg.slice(0, 50));
      await page.click('#gPlRe'); await page.waitForTimeout(3000); const c1 = await ck(page);
      rec('⑨ 이미 동의한 계정: [다시 확인] 1번 → 서약을 다시 받지 않고 바로 업무 화면(새 기록 없음)', !c1.gate && c1.app && srv.posts.length === 0 && srv.rows.length === 1, JSON.stringify({ gate: c1.gate, app: c1.app, posts: srv.posts.length }));
      await ctx.close();
      const srv2 = S0({ getErr: '500' }); const ctx2 = await ctxNew(b, srv2); const page2 = await ctx2.newPage();
      await page2.goto(URL); await page2.waitForTimeout(1500); await login(page2);
      await page2.click('#gPlOut'); await page2.waitForTimeout(2500);
      const o = await page2.evaluate(() => ({ gate: !document.getElementById('gate').hidden, box: !!document.getElementById('gPledge'), pick: !!document.querySelector('[data-gdept]'), auth: Object.keys(sessionStorage).filter(k => k.startsWith('ops-auth')).length }));
      rec('⑨ 확인 실패 화면의 [로그아웃] → 로그인 화면 · 로그인 정보 지움', o.gate && !o.box && o.pick && o.auth === 0, JSON.stringify(o));
      await ctx2.close();
    }
  }
  { // ================= ⑧ 동의하지 않고 로그아웃 =================
    const srv = S0({});
    const ctx = await ctxNew(b, srv); const page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    await page.click('#gPlOut'); await page.waitForTimeout(2500);
    const o = await page.evaluate(() => ({ gate: !document.getElementById('gate').hidden, pledge: !!document.getElementById('gPledge'), pick: !!document.querySelector('[data-gdept]'), auth: Object.keys(sessionStorage).filter(k => k.startsWith('ops-auth')).length, app: !!(window.OPS && window.OPS.Core) }));
    rec('⑧ "동의하지 않고 로그아웃" → 로그인 화면 · 로그인 정보 지움 · 기록 없음 · 업무 화면에 들어간 적 없음', o.gate && !o.pledge && o.pick && o.auth === 0 && !o.app && srv.posts.length === 0, JSON.stringify(o));
    await ctx.close();
  }
  { // ================= ⑩ 서약 문구 파일(web/pledge.js)이 없음 — 업무 화면이 열리지 않는다(2026-12-08 결함: 예전에는 조용히 건너뛰었다) =================
    const ck = page => page.evaluate(() => { const g = document.getElementById('gate'), p = document.getElementById('gPledge'), re = document.getElementById('gPlRe'), m = p && p.querySelector('.gmsg');
      return { gate: !g.hidden, box: !!p, re: !!re, reH: re ? Math.round(re.getBoundingClientRect().height) : 0, chk: !!document.getElementById('gPlChk'), items: p ? p.querySelectorAll('.gpl-l li').length : 0, msg: m ? m.textContent.trim() : '', err: !!(p && p.querySelector('.gmsg.err')), out: !!document.getElementById('gPlOut'), app: !!(window.OPS && window.OPS.Core), pl: !!window.OPS_PLEDGE }; });
    const srv = S0({ noPl: true }); const ctx = await ctxNew(b, srv); const page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500); await login(page);
    const c0 = await ck(page);
    rec('⑩ 서약 문구 파일 없이 로그인 → 업무 화면이 열리지 않음 · "서약 화면을 불러오지 못했습니다" + [다시 확인](44px 이상) + 로그아웃 · 서버에 묻지도 넣지도 않음', !c0.pl && c0.gate && c0.box && !c0.app && c0.re && c0.reH >= 44 && !c0.chk && c0.items === 0 && c0.err && /서약 화면을 불러오지 못했습니다/.test(c0.msg) && c0.out && srv.gets.length === 0 && srv.posts.length === 0, JSON.stringify(c0));
    await page.click('#gPlRe'); await page.waitForTimeout(1500); const c1 = await ck(page);
    rec('⑩ 파일을 여전히 못 받으면 [다시 확인]을 눌러도 그대로 막힘', !c1.pl && c1.gate && c1.re && !c1.app && /서약 화면을 불러오지 못했습니다/.test(c1.msg), JSON.stringify({ re: c1.re, app: c1.app }));
    srv.noPl = false; await page.click('#gPlRe'); await page.waitForTimeout(2000); const c2 = await ck(page);
    rec('⑩ 파일을 다시 받으면 [다시 확인] 1번 → 서약 화면(체크 · 5개 항목) — 새로 고침 없이', c2.pl && c2.gate && c2.chk && c2.items === 5 && !c2.re && !c2.app, JSON.stringify({ pl: c2.pl, chk: c2.chk, items: c2.items }));
    await page.click('.gpl-c'); await page.click('#gPlGo'); await page.waitForTimeout(3000); const c3 = await ck(page);
    rec('⑩ 이어서 체크 + 동의 → 기록 1줄 → 업무 화면', !c3.gate && c3.app && srv.rows.length === 1, JSON.stringify({ gate: c3.gate, app: c3.app, rows: srv.rows.length }));
    await ctx.close();
    // 이미 동의한 계정이라도 파일이 없으면 막힌다(판 번호를 알 수 없으므로) · 영어 안내
    const srv2 = S0({ noPl: true, rows: [{ user_id: UID, version: PV, lang: 'ko' }] }); const ctx2 = await ctxNew(b, srv2, { lang: 'en' }); const page2 = await ctx2.newPage();
    await page2.goto(URL); await page2.waitForTimeout(1500); await login(page2); const e0 = await ck(page2);
    rec('⑩ 이미 동의한 계정도 파일이 없으면 막힘 · 영어 안내(한글 없음)', e0.gate && !e0.app && e0.re && /could not be loaded/i.test(e0.msg) && !/[가-힣]/.test(await page2.locator('#gPledge .gpl-t, #gPledge .gmsg, #gPlRe, #gPlOut').allInnerTexts().then(a => a.join(' '))), e0.msg.slice(0, 60));
    srv2.noPl = false; await page2.click('#gPlRe'); await page2.waitForTimeout(3000); const e1 = await ck(page2);
    rec('⑩ 이미 동의한 계정: 파일을 다시 받으면 [다시 확인] 1번 → 서약을 다시 받지 않고 업무 화면(새 기록 없음)', !e1.gate && e1.app && srv2.posts.length === 0, JSON.stringify({ gate: e1.gate, app: e1.app, posts: srv2.posts.length }));
    await ctx2.close();
  }
  await b.close();
  const ok = R.every(Boolean);
  console.log(`결과: ${ok ? '통과' : '실패'} (${R.filter(Boolean).length}/${R.length})`);
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
