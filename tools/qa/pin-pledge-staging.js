// qa:skip 결정 580 실제 서버 확인(시험 DB 전용, 손으로 돌림) — 동의서 1번 · 공지 팝업 · 본인 PIN 변경을 진짜 로그인으로 본다
//   PIN은 무작위로 만들어 저장소 밖 파일(PP_FILE, 권한 600)에만 쓴다. 화면은 이 저장소를 localhost로 띄운 것(GATE, 시험 DB로 붙음).
//   ① PP_FILE=/저장소밖/f node tools/qa/pin-pledge-staging.js signup   가짜 계정 2개 가입 신청(룸메이드 · 프론트)
//   ② 시험 DB SQL: 두 계정 승인(active = true, pending = false, approved_at = now()), 프론트 계정만 role = 'dept_admin'
//   ③ PP_FILE=… GATE=http://localhost:8793/gate.html node tools/qa/pin-pledge-staging.js run
//   ④ 시험 DB SQL: 두 계정 active = false. 동의 기록 · 감사 기록은 추가만 되는 기록이라 남는다
const fs = require('fs'), crypto = require('crypto'), path = require('path'), { chromium, devices } = require('playwright');
const F = process.env.PP_FILE; if (!F || path.resolve(F).startsWith(path.resolve(__dirname, '../..') + path.sep)) throw new Error('PP_FILE = 저장소 밖 파일');
const cfg = fs.readFileSync(__dirname + '/../../web/config.js', 'utf8'), st = cfg.slice(cfg.indexOf('staging:'));
const BASE = st.match(/supabaseUrl: *"([^"]+)"/)[1], KEY = st.match(/supabaseKey: *"([^"]+)"/)[1]; if (!/vgdavojjtfchdlfzngtk/.test(BASE)) throw new Error('시험 DB가 아님');
const post = (p, body, tok) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + (tok || KEY) }, body: JSON.stringify(body) }).then(async r => ({ s: r.status, j: await r.json().catch(() => null) }));
const rnd = () => { let p; do p = String(crypto.randomInt(1e6)).padStart(6, '0'); while (/^(\d)\1{5}$/.test(p) || [1, 9].some(k => [...p].every((x, i) => !i || +x === (+p[i - 1] + k) % 10))); return p; };
let bad = 0; const say = (ok, t, x) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + (x === undefined ? '' : ' — ' + JSON.stringify(x))); };
(async () => {
  if (process.argv[2] === 'signup') { const k = Date.now().toString(36).slice(-4), A = [{ id: 'qapp-hk' + k, d: 'HK', pin: rnd() }, { id: 'qapp-fo' + k, d: 'FO', pin: rnd() }];
    for (const a of A) { const r = await post('/functions/v1/signup', { dept_code: a.d, name: a.id, pin: a.pin, ...(a.d === 'HK' ? { home_b: 'main' } : {}) }); if (r.s !== 200) throw new Error('가입 ' + r.s + ' ' + (r.j && r.j.error)); }
    fs.writeFileSync(F, JSON.stringify(A), { mode: 0o600 }); return console.log('가입 신청함: ' + A.map(a => a.id).join(' ')); }
  const A = JSON.parse(fs.readFileSync(F, 'utf8')), save = () => fs.writeFileSync(F, JSON.stringify(A), { mode: 0o600 }), [hk, fo] = A, title = 'qapp 시험 공지 ' + Date.now().toString(36);
  const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
  const ctxNew = async (phone, ver) => { const c = await b.newContext({ ...(phone ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } }), locale: 'ko-KR', ignoreHTTPSErrors: true });
    await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); if (process.env.SBLIB) await c.route('**/web/vendor/supabase-js-*', r => r.fulfill({ path: process.env.SBLIB, contentType: 'application/javascript' }));
    if (ver) await c.addInitScript(() => { let p; Object.defineProperty(window, 'OPS_PLEDGE', { configurable: true, get: () => p, set(x) { x.ver++; p = x; } }); });
    const p = await c.newPage(); p.on('dialog', d => d.accept()); await p.goto(process.env.GATE); return p; };
  const login = async (p, a, pin) => { await p.waitForSelector('[data-gdept]'); await p.evaluate(d => document.querySelector(`[data-gdept="${d}"]`).click(), a.d); await p.fill('#gId', a.id); const t = Date.now(); for (const d of pin || a.pin) await p.evaluate(k => document.querySelector(`.gpad [data-k="${k}"]`).click(), d);
    const s = await p.waitForFunction(() => { const g = document.getElementById('gate'); return g.hidden ? 'app' : document.getElementById('gPlChk') ? 'pledge' : document.getElementById('gPlRe') ? 'recheck' : document.querySelector('#gate .gmsg.err') ? 'err' : ''; }, null, { timeout: 40000 }).then(h => h.jsonValue()); return [s, Date.now() - t]; };
  const agree = async p => { await p.click('.gpl-c'); await p.click('#gPlGo'); await p.waitForFunction(() => document.getElementById('gate').hidden, null, { timeout: 40000 }); };
  const out = async p => { await p.evaluate(() => { OPS.Auth.lock(); }); await p.waitForSelector('[data-gdept]', { timeout: 20000 }); await p.waitForTimeout(500); };
  const later = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const pop = async (p, ms) => { const end = Date.now() + ms; while (Date.now() < end) { await later(p); const v = await p.evaluate(t => { const d = document.getElementById('ntcPop'); return !!(d && d.open && d.textContent.includes(t)); }, title); if (v) return true; await p.waitForTimeout(300); } return false; };
  const keys = async (p, pin) => { for (const d of pin) await p.evaluate(k => document.querySelector(`#gate .gpad [data-k="${k}"]`).click(), d); await p.waitForTimeout(150); };
  const shot = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/real-' + n + '.png' }); };
  try {
    let pf = await ctxNew(false), r = await login(pf, fo); say(r[0] === 'pledge', '부서장(PC) 첫 로그인 = 동의서', r); await agree(pf); await later(pf);
    const n = await pf.evaluate(t => OPS.SB.rpc('notice_put', { p_id: null, p_scope: 'ALL', p_title: t, p_body: '시험 공지입니다', p_from: null, p_to: null, p_msg: null }).then(x => x.error ? x.error.message : x.data.id), title); say(+n > 0, '부서장이 전체 공지 올림', n);
    let ph = await ctxNew(true); r = await login(ph, hk); say(r[0] === 'pledge', '룸메이드(휴대폰) 첫 로그인 = 동의서', r); await agree(ph);
    say(await pop(ph, 15000), '들어온 뒤 공지 팝업'); await shot(ph, 'pop'); await ph.evaluate(() => document.querySelector('#ntcPop [data-ntcpok]').click()); await ph.waitForTimeout(2000); say(!(await ph.evaluate(() => document.getElementById('ntcPop').open)), '[확인했습니다] → 닫힘');
    await out(ph); r = await login(ph, hk); say(r[0] === 'app', '로그아웃 → 다시 로그인 = 동의서 없음', r); say(!(await pop(ph, 6000)), '확인한 공지 다시 안 뜸');
    const ph2 = await ctxNew(false); r = await login(ph2, hk); say(r[0] === 'app', '다른 기기 첫 로그인 = 동의서 없음', r); say(!(await pop(ph2, 6000)), '다른 기기에서도 공지 안 뜸');
    const pv = await ctxNew(true, true); r = await login(pv, hk); say(r[0] === 'pledge', '판이 오르면(화면만 흉내, 동의는 누르지 않음) 다시 동의서', r);
    const nw = rnd(), old = hk.pin; await ph.evaluate(() => document.querySelector('[data-fspin]').click()); await keys(ph, rnd()); await keys(ph, nw); await keys(ph, nw); await ph.waitForSelector('#gate .gmsg.err', { timeout: 20000 }); say(/현재 PIN이 맞지 않습니다/.test(await ph.innerText('#gate')), '룸메이드: 지금 PIN 틀림 = 거절'); await shot(ph, 'pin');
    await keys(ph, old); await keys(ph, nw); await keys(ph, nw); await ph.waitForFunction(() => document.getElementById('gate').hidden, null, { timeout: 20000 }); hk.pin = nw; save(); say(await ph.evaluate(() => !!document.getElementById('fsView')), '룸메이드: 바꾼 뒤 하던 화면 그대로');
    await out(ph); r = await login(ph, hk, old); say(r[0] === 'err', '옛 PIN = 거절', r); await ph.reload(); r = await login(ph, hk); say(r[0] === 'app', '새 PIN으로 로그인', r);
    const nf = rnd(), of = fo.pin; await later(pf); await pf.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'PIN 변경').click()); await keys(pf, of); await keys(pf, nf); await keys(pf, nf); await pf.waitForFunction(() => document.getElementById('gate').hidden, null, { timeout: 20000 }); fo.pin = nf; save(); await out(pf); r = await login(pf, fo); say(r[0] === 'app', '부서장: 「내 계정」 PIN 변경 → 새 PIN으로 로그인 · 동의서 없음', r);
    const o = await pf.evaluate(id => OPS.SB.rpc('notice_off', { p_id: id }).then(x => x.error ? x.error.message : 'ok'), n); say(o === 'ok', '시험 공지 내림', o);
    const T = (await post('/functions/v1/login', { login_id: hk.id, pin: hk.pin })).j.access_token, W = (m, t, body) => fetch(BASE + '/rest/v1/' + t, { method: m, headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + T, prefer: 'return=representation' }, body: JSON.stringify(body) }).then(async x => [x.status, (await x.text()).slice(0, 120)]);
    const w1 = await W('PATCH', 'profiles?login_id=eq.' + fo.id, { must_change_pin: true }), w2 = await W('PATCH', 'profiles?login_id=eq.' + hk.id, { must_change_pin: true }); say(w1[0] === 403 && w2[0] === 403, '직원이 profiles를 직접 고치는 것 = 거절(남의 것 · 내 것)', [w1, w2]);
    const x = await post('/functions/v1/change-pin', { user_id: 'x', current_pin: rnd(), new_pin: rnd() }); say(x.s === 401, '로그인 없이 change-pin = 거절', x.s);
  } finally { await b.close(); }
  console.log(bad ? 'FAIL ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(String(e.message || e).slice(0, 600)); process.exit(1); });
