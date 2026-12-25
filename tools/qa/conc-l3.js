// qa:skip 50명 동시 사용 L3(시험 DB 필요 — 손으로 돌림, 한 번 10분 이하 · 하루 2번 이하). docs/동시사용-50명-점검.md 7장 · 11장 · 12장
//   가짜 계정 qa50-01~10에 한 번씩 로그인(login 함수) · 서약한 뒤, 계정마다 연결(Supabase 클라이언트)을 여러 개 만들어 10 → 25 → 50개를 단계로 연다. 이어서 모두 끊고 동시에 다시 붙인다(L-d).
//   모양(L3_SHAPE):
//     app(기본) = 지금 앱 화면 하나와 같은 구독: 객실 기록 허브(web/store-supabase.js를 그대로 불러 씀) · 업무 채팅(INSERT · UPDATE · chat_pins) · 공지 · 접속 중 표시.
//                 다시 붙기 = 소켓을 끊어 라이브러리 · 허브가 스스로 붙게 함(실제 망 끊김과 같은 길).
//     old       = 2026-12-19와 같은 모양(채팅 INSERT + roomSvc, 채널을 지우고 새로 구독) — 그때 숫자와 비교용.
//   보내기: 연결 하나가 1초마다 채팅 글 20개(12/19와 같음). app이면 객실 비고(없는 방 qa50-l3) 3번을 더 저장해 허브 도착을 잰다.
//   잰 것: 구독 응답 · 실제 DB 변경 구독 준비(system ok) · 서버 거절 글 · 저장 응답 · 실시간 도착 · 빠진 알림(앱이 다시 받아 채운 것과 따로) · 첫 자료 받기.
//   AI 0: 부하 글은 해석 "대화(chat)"를 실어 보내고(서버 chat_after_insert가 AI 줄에 올리지 않음), 첫 글의 저장된 해석이 chat이 아니면 바로 멈춘다. 글에 호수로 읽힐 숫자를 넣지 않는다(담당자 푸시 막기).
//   만드는 기록: 채팅 글(본문 앞 "QA50 L3") · 객실 비고 1줄(roomNotes qa50-l3) · 서약 10 — 끝나면 SQL로 지운다(서약 · 감사 기록은 지울 수 없어 남음). 밤 00:05(한국) 하루 정리(AI) 전에 지운다.
//   실행: NODE_USE_ENV_PROXY=1 QA50_PINS=/저장소밖/pins.json SB_NODE=/…/node_modules/@supabase/supabase-js node tools/qa/conc-l3.js [최대연결=50]
//   점검만(로그인 · 쓰기 없음, 연결 1개): node tools/qa/conc-l3.js check
const fs = require('fs'), os = require('os');
const { createClient } = require(process.env.SB_NODE || '@supabase/supabase-js');
const CHECK = process.argv[2] === 'check', OLD = process.env.L3_SHAPE === 'old';
const MAX = CHECK ? 1 : +(process.argv[2] || 50);
const PINS = CHECK ? {} : JSON.parse(fs.readFileSync(process.env.QA50_PINS, 'utf8'));
const cfg = fs.readFileSync(__dirname + '/../../web/config.js', 'utf8'), st = cfg.slice(cfg.indexOf('staging:'));
const URL = st.match(/supabaseUrl: *"([^"]+)"/)[1], KEY = st.match(/supabaseKey: *"([^"]+)"/)[1];
if (!/vgdavojjtfchdlfzngtk/.test(URL)) throw new Error('시험 DB가 아님 — 멈춤');
const PLEDGE = +fs.readFileSync(__dirname + '/../../web/pledge.js', 'utf8').match(/^\s*ver:\s*(\d+)/m)[1];
// 앱 저장 창구(허브)를 node에서 그대로 쓴다(tools/qa/hub-rt-test.js와 같은 흉내)
global.window = global; global.document = { addEventListener() {}, hidden: false }; global.addEventListener = () => {}; global.dispatchEvent = () => {};
const APP = process.env.L3_APP || __dirname + '/../..';   // 고친 코드가 든 다른 폴더로 전후를 견줄 때
require(APP + '/js/store.js'); require(APP + '/web/store-supabase.js');
const SOS = fs.existsSync(APP + '/web/sos.js');
const FIXED = !!OPS.rtChannel;   // 채팅 · 공지가 허브와 같은 방식(실제 준비됨 뒤 다시 읽기)인 판인가
const HUB = ['tasks', 'taskEvents', 'settings', 'manualStays', 'stayIndex', 'deliveries', 'linenCfg', 'stock', 'handoffs', 'handovers', 'lostFound', 'roomNotes', 'staff', 'property', 'roomDays', 'ooo', 'daySnap'];   // js/app.js 시작 때 지켜보는 모음
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) return false; await wait(50); } return true; };
const pct = (a, p) => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const TAG = Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5) || 'x';   // 숫자 없는 실행 표식
const L = i => String.fromCharCode(97 + i);
const T0 = Date.now();
const out = { shape: OLD ? 'old' : FIXED ? 'app-fixed' : 'app', steps: [], all: [], errors: {} };
let stepErr = {}; const err = k => { k = String(k).slice(0, 140); out.errors[k] = (out.errors[k] || 0) + 1; stepErr[k] = (stepErr[k] || 0) + 1; if (/system/.test(k)) { const t = Math.floor((Date.now() - T0) / 5000) * 5; (out.sysAt = out.sysAt || {})[t] = (out.sysAt[t] || 0) + 1; } };
const takeErr = () => { const e = stepErr; stepErr = {}; return e; };   // 단계마다 난 오류
const LIMIT = 7.5 * 60e3, over = () => Date.now() - T0 > LIMIT;
const warn = console.warn; console.warn = (...a) => { if (/^realtime system/.test(a[0])) err('system ' + a.slice(1).join(' ')); else if (!/watchWhere|GoTrueClient/.test(a[0])) warn(...a); };
const cerr = console.error; console.error = (...a) => cerr(...a.map(v => String(v).replace(/\s+/g, ' ').slice(0, 160)));   // 서버가 돌려준 오류 화면(HTML)이 기록을 덮지 않게
(async () => {
  const ids = CHECK ? ['anon'] : Object.keys(PINS).sort(), T = {};
  if (!CHECK) {   // 계정 10개가 같은 순간에 로그인(출근 시각 흉내) — 걸린 시간도 잰다
    const ms = await Promise.all(ids.map(async id => { const t = Date.now();
      const r = await fetch(URL + '/functions/v1/login', { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + KEY }, body: JSON.stringify({ login_id: id, pin: PINS[id] }) });
      const j = await r.json(); if (r.status !== 200) throw new Error(id + ' 로그인 ' + r.status + ' ' + (j.error || '')); T[id] = j; return Date.now() - t; }));
    out.login = { n: ms.length, p50: pct(ms, .5), max: Math.max(...ms) }; console.log('동시 로그인', JSON.stringify(out.login));
  }
  console.log('모양', out.shape, '· 로그인', Object.keys(T).length, '계정');
  const conns = [];
  // 서버가 멈칫하는지: 자료 읽기 · 저장 요청마다 걸린 시간(로그인 · 세션 확인 제외). 단계마다 가장 느린 것과 5초 넘은 수를 남긴다
  let slow = { n: 0, over5: 0, max: 0, at: null };
  const timed = async (u, o) => { const t = Date.now(); try { return await fetch(u, o); } finally { if (/\/rest\/v1\//.test(String(u && u.url || u))) { const d = Date.now() - t; slow.n++; if (d > slow.max) { slow.max = d; slow.at = Math.round((t - T0) / 1000); } if (d > 5000) slow.over5++; } } };
  const takeSlow = () => { const v = slow; slow = { n: 0, over5: 0, max: 0, at: null }; return v; };
  // 채널 하나: 구독 응답(sub)과 실제 준비(sys = system ok)를 따로 잰다
  function chan(x, k, build, onSub) {
    const s = x.ch[k] = { sub: null, sys: null, pg: !!build.pg }; s.t0 = Date.now();
    const c = x.c.channel(build.name + (build.uniq ? '-' + x.n + '-' + Date.now() : ''), build.opt);
    if (build.pg) c.on('system', {}, p => { if (!p || (p.extension && p.extension !== 'postgres_changes')) return; if (p.status === 'ok') { if (s.sys == null) s.sys = Date.now() - s.t0; s.up = true; } else { s.up = false; err(k + ' system ' + p.message); } });
    build.on(c);
    s.c = c.subscribe(st => { if (st === 'SUBSCRIBED') { if (s.sub == null) s.sub = Date.now() - s.t0; s.j = true; if (onSub) onSub(c); } else { s.j = false; s.up = false; err(k + ' ' + st); } });
  }
  const seen = (x, m) => { const b = m && m.body || ''; if (m && m.id > x.maxId) x.maxId = m.id; if (/^QA50 L3/.test(b) && !x.raw[b]) x.raw[b] = Date.now(); };
  function subOld(x) {
    chan(x, 'chat', { name: 'qa-l3-chat', uniq: 1, pg: 1, on: c => c.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_msgs' }, p => seen(x, p.new)) });
    chan(x, 'svc', { name: 'qa-l3-svc', uniq: 1, pg: 1, on: c => c.on('postgres_changes', { event: '*', schema: 'public', table: 'ops_docs', filter: 'col=eq.roomSvc' }, () => {}) });
  }
  function subApp(x) {
    const P = { schema: 'public' };
    if (FIXED) {   // 2026-12-24 고친 판: 채팅 · 공지가 OPS.rtChannel을 씀 — 빠짐없이 읽은 번호(syncId) 30개 앞부터 겹쳐 읽음(web/chat.js catchUp)
      if (x.syncId == null) x.syncId = x.maxId;
      const fill = async () => { const { data } = await x.c.from('chat_msgs').select('id,body').gt('id', Math.max(0, x.syncId - 30)).order('id').limit(500); (data || []).forEach(m => { if (m.id > x.syncId) x.syncId = m.id; if (/^QA50 L3/.test(m.body || '') && !x.fill[m.body]) x.fill[m.body] = Date.now(); }); };
      const rt = (k, name, bind, sync, opt) => { const t = Date.now(), o = x.ch[k] = { sub: null, sys: null }; const h = OPS.rtChannel(x.c, name, bind, why => { if (why === 'sub' && o.sub == null) o.sub = Date.now() - t; if (why === 'ok' && o.sys == null) o.sys = Date.now() - t; return sync(why); }, opt);
        Object.defineProperties(o, { j: { get: () => h.joined, set: v => { h.joined = v; } }, up: { get: () => h.up, set: v => { h.up = v; } }, h: { value: h } }); };
      rt('chat', 'chat:msgs', (c, live) => c.on('postgres_changes', { ...P, event: 'INSERT', table: 'chat_msgs' }, p => { if (!live || live()) seen(x, p.new); }).on('postgres_changes', { ...P, event: 'UPDATE', table: 'chat_msgs' }, () => {}).on('postgres_changes', { ...P, event: '*', table: 'chat_pins' }, () => {}), fill);
      rt('notice', 'notices', c => c.on('postgres_changes', { ...P, event: '*', table: 'notices' }, () => {}), () => null, { ok: 300e3 });
    } else {
    // 업무 채팅(web/chat.js subscribe와 같음): 구독 응답 때 "마지막 글 다음"을 한 번 읽음
    const catchUp = async () => { if (!x.maxId) return; const { data } = await x.c.from('chat_msgs').select('id,body').gt('id', x.maxId).order('id').limit(500); (data || []).forEach(m => { if (m.id > x.maxId) x.maxId = m.id; if (/^QA50 L3/.test(m.body || '') && !x.fill[m.body]) x.fill[m.body] = Date.now(); }); };
    chan(x, 'chat', { name: 'chat:msgs', pg: 1, on: c => c.on('postgres_changes', { ...P, event: 'INSERT', table: 'chat_msgs' }, p => seen(x, p.new)).on('postgres_changes', { ...P, event: 'UPDATE', table: 'chat_msgs' }, () => {}).on('postgres_changes', { ...P, event: '*', table: 'chat_pins' }, () => {}) }, () => { catchUp().catch(() => {}); });
    chan(x, 'notice', { name: 'notices', pg: 1, on: c => c.on('postgres_changes', { ...P, event: '*', table: 'notices' }, () => {}) });
    }
    // 긴급 알림(web/sos.js, 0103): 구독 1개 + 30초마다 다시 읽기(화면마다 연 때가 달라 흩어짐) — 2026-12-25 지금 앱 모양
    if (SOS) { chan(x, 'sos', { name: 'chat:sos', pg: 1, on: c => c.on('postgres_changes', { ...P, event: '*', table: 'chat_sos' }, () => {}) });
      if (!x.sosIv) { const read = () => { x.c.rpc('chat_sos_list').then(() => {}, () => {}); }; x.sosIv = setTimeout(() => { read(); x.sosIv = setInterval(read, 30e3); x.sosIv.unref(); }, Math.random() * 30e3); x.sosIv.unref(); } }
    if (!CHECK) chan(x, 'online', { name: 'ops-presence-SEOCHO', opt: { config: { presence: { key: x.id } } }, on: c => c.on('presence', { event: 'sync' }, () => {}) }, c => c.track({ at: Date.now(), key: x.id, name: x.id, dept: 'FO' }).catch(() => {}));
    if (!x.be) {
      x.be = OPS.Store.makeSupabaseBackend(x.c); x.first = {}; const t = Date.now();
      HUB.forEach(c => x.be.watch(c, l => { if (x.first[c] == null) x.first[c] = Date.now() - t; if (c === 'roomNotes') { const m = l.find(r => r.id === 'qa50-l3'), v = m && m.FO && m.FO.text; if (v && !x.hub[v]) x.hub[v] = Date.now(); } }, e => err('허브 ' + e.message)));
      x.be.watchWhere('roomSvc', 'date', today, () => { if (x.first.roomSvc == null) x.first.roomSvc = Date.now() - t; }, e => err('허브 ' + e.message));
      if (SOS) { const y = new Date(Date.now() - 15 * 3600e3).toISOString().slice(0, 10); [['roomSvc', y], ['duty', today], ['duty', y]].forEach(([c, d]) => x.be.watchWhere(c, 'date', d, () => {}, e => err('허브 ' + e.message))); }   // 앱이 함께 지켜보는 날짜 목록(어제 청소 · 오늘/어제 근무)
    }
  }
  const pgs = x => Object.values(x.ch).filter(s => s.h || s.pg);
  const joined = x => Object.values(x.ch).every(s => s.j) && (!x.be || x.be._rt.state().joined);
  const ready = x => joined(x) && pgs(x).every(s => s.up) && (!x.be || x.be._rt.state().pgOk);
  async function open(n) {
    const id = ids[n % ids.length], t0 = Date.now();
    const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: timed } });
    const x = { n, id, c, raw: {}, fill: {}, hub: {}, ch: {}, maxId: 0 };
    if (!CHECK) {
      const { error } = await c.auth.setSession({ access_token: T[id].access_token, refresh_token: T[id].refresh_token }); if (error) throw new Error(id + ' 세션 ' + error.message);
      c.realtime.setAuth(T[id].access_token);
      if (n < ids.length) { const p = await c.from('staff_pledges').insert({ version: PLEDGE, lang: 'ko' }); if (p.error && p.error.code !== '23505') throw new Error(id + ' 서약 ' + p.error.message); }
      const l = await c.from('chat_msgs').select('id').order('id', { ascending: false }).limit(50); x.maxId = l.data && l.data[0] ? l.data[0].id : 0;
    }
    x.tPrep = Date.now() - t0;   // 로그인 세션 확인 · 서약 · 마지막 글 번호(첫 자료 받기와 따로)
    (OLD ? subOld : subApp)(x);
    x.wait = Promise.all([until(() => joined(x), 60e3).then(ok => { x.tJoin = ok ? Date.now() - t0 : null; }), until(() => ready(x), 60e3).then(ok => { x.tReady = ok ? Date.now() - t0 : null; }), until(() => !x.first || Object.keys(x.first).length > HUB.length, 60e3).then(ok => { x.tFirst = ok ? Math.max(...Object.values(x.first || { a: 0 })) : null; x.tFirst1 = ok ? Math.min(...Object.values(x.first || { a: 0 })) : null; })]);
    return x;
  }
  // 글 n개(1초마다) + 비고 k번 → 도착 집계
  async function burst(name, n, k, gapMs) {
    const sender = conns.find(x => /qa50-0[1-3]/.test(x.id)), sent = [], notes = [], saveMs = [], errs = [];
    for (let i = 0; i < n; i++) {
      const body = `QA50 L3 부하 ${name} ${TAG} ${L(i)}`, t = Date.now();
      const { data, error } = await sender.c.rpc('chat_send', { p_parse: { kind: 'chat' }, p_body: body, p_client_id: 'qal3' + TAG + name + L(i) + t.toString(36) });
      saveMs.push(Date.now() - t); if (error) errs.push('chat ' + error.message); else { sent.push({ body, t }); (out.all = out.all || []).push({ body, n: conns.length }); }
      if (!out.aiGuard) {   // 첫 글에서 확인: 서버에 해석 chat으로 남았나(아니면 AI로 갈 수 있음) → 바로 멈춤
        if (error) throw new Error('첫 글 보내기 실패 — 멈춤: ' + error.message);
        const { data: m } = await sender.c.from('chat_msgs').select('parse,parse_src').eq('id', data.id).maybeSingle();
        if (!m || !m.parse || m.parse.kind !== 'chat') throw new Error('해석이 chat으로 남지 않음 — AI로 갈 수 있어 멈춤');
        out.aiGuard = 'ok';
      }
      if (!OLD && i < k * 2 && i % 2 === 0) { const v = `QA50 L3 ${name} ${TAG} ${L(i)}`, t2 = Date.now(); await sender.be.set('roomNotes', 'qa50-l3', { FO: { text: v, by: 'qa50', at: t2 } }).then(() => { notes.push({ v, t: t2 }); saveMs.push(Date.now() - t2); }, e => errs.push('비고 ' + (e.raw || e.message))); }
      await wait(gapMs || 1000);
    }
    await wait(8000);
    const r = { saves: saveMs.length, saveP50: pct(saveMs, .5), saveP95: pct(saveMs, .95), saveErr: errs.length, errSample: errs.slice(0, 2) };
    const lat = []; let miss = 0, filled = 0; const byConn = {};
    for (const x of conns) for (const m of sent) { const at = x.raw[m.body]; if (at) lat.push(at - m.t); else { miss++; byConn[x.n] = (byConn[x.n] || 0) + 1; if (x.fill[m.body]) filled++; } }
    Object.assign(r, { deliver: lat.length + '/' + (lat.length + miss), rtP50: pct(lat, .5), rtP95: pct(lat, .95), rtMax: pct(lat, 1), miss, filled, missByConn: byConn });
    if (!OLD) { const h = []; let hm = 0; for (const x of conns) if (x !== sender) for (const v of notes) { const at = x.hub[v.v]; if (at) h.push(at - v.t); else hm++; } Object.assign(r, { hub: h.length + '/' + (h.length + hm), hubP95: pct(h, .95), hubMax: pct(h, 1) }); }
    return r;
  }
  async function step(N, quietOpen) {
    const add = []; for (let n = conns.length; n < N; n++) add.push(open(n));
    const news = await Promise.all(add); conns.push(...news); await Promise.all(news.map(x => x.wait));
    const s = { N, joined: conns.filter(joined).length, ready: conns.filter(ready).length, joinP95: pct(news.map(x => x.tJoin), .95), readyP50: pct(news.map(x => x.tReady), .5), readyP95: pct(news.map(x => x.tReady), .95), prepP95: pct(news.map(x => x.tPrep), .95), firstOneP95: pct(news.map(x => x.tFirst1), .95), firstP50: pct(news.map(x => x.tFirst), .5), firstP95: pct(news.map(x => x.tFirst), .95) };   // first = 허브를 연 때부터 18개 모음이 모두 올 때까지
    if (!CHECK && !quietOpen) Object.assign(s, await burst('n' + L(out.steps.length), 20, 3));
    s.errors = takeErr(); s.slow = takeSlow(); s.at = Math.round((Date.now() - T0) / 1000); out.steps.push(s); console.log(JSON.stringify(s));
  }
  // 흩어져 들어오기(출근 때 모습): sec초에 걸쳐 하나씩 열고, 그동안 10초마다 글(네 번에 한 번은 비고) 저장. 글은 그때 이미 열린 화면에서만 센다
  async function spread(N, sec) {
    const gap = sec * 1000 / N, t0 = Date.now(), sent = [], saveMs = [], errs = [], ws = []; let going = true;
    const sender = conns[0] || await open(0); if (!conns.length) conns.push(sender);
    const send = (async () => { for (let i = 0; going; i++) { const t = Date.now(), body = `QA50 L3 부하 s${L(out.steps.length)} ${TAG} ${L(Math.floor(i / 26))}${L(i % 26)}`, on = conns.slice();
      const { error } = await sender.c.rpc('chat_send', { p_parse: { kind: 'chat' }, p_body: body, p_client_id: 'qal3' + TAG + 's' + L(out.steps.length) + i + 'x' + t.toString(36) });
      saveMs.push(Date.now() - t); if (error) errs.push('chat ' + error.message); else { sent.push({ body, t, on }); out.all.push({ body, n: Math.max(...on.map(x => x.n)) + 1 }); }
      if (i % 4 === 0) { const t2 = Date.now(); await sender.be.set('roomNotes', 'qa50-l3', { FO: { text: `QA50 L3 s ${TAG} ${i}`, by: 'qa50', at: t2 } }).then(() => saveMs.push(Date.now() - t2), e => errs.push('비고 ' + (e.raw || e.message))); }
      for (let k = 0; k < 20 && going; k++) await wait(500); } })();
    for (let n = 1; n < N; n++) { await wait(Math.max(0, t0 + n * gap - Date.now())); if (errs.length || slow.over5 >= 3) break; ws.push(open(n).then(x => { conns.push(x); return x.wait; })); }   // 저장 실패 · 5초 넘은 요청 3개면 더 열지 않음
    await Promise.all(ws.concat(sender.wait)); going = false; await send; await wait(8000);
    const lat = []; let miss = 0, filled = 0; for (const m of sent) for (const x of m.on) { const at = x.raw[m.body]; if (at) lat.push(at - m.t); else { miss++; if (x.fill[m.body]) filled++; } }
    const s = { spread: conns.length, want: N, N: conns.length, sec, joined: conns.filter(joined).length, ready: conns.filter(ready).length, readyP50: pct(conns.map(x => x.tReady), .5), readyP95: pct(conns.map(x => x.tReady), .95), firstP50: pct(conns.map(x => x.tFirst), .5), firstP95: pct(conns.map(x => x.tFirst), .95), firstMax: pct(conns.map(x => x.tFirst), 1), saves: saveMs.length, saveP50: pct(saveMs, .5), saveP95: pct(saveMs, .95), saveMax: pct(saveMs, 1), saveErr: errs.length, errSample: errs.slice(0, 2), deliver: lat.length + '/' + (lat.length + miss), rtP50: pct(lat, .5), rtP95: pct(lat, .95), rtMax: pct(lat, 1), miss, filled };
    s.errors = takeErr(); s.slow = takeSlow(); s.at = Math.round((Date.now() - T0) / 1000); out.steps.push(s); console.log(JSON.stringify(s));
  }
  async function reconnect(M) {   // M = 앞에서부터 몇 개만 끊을지(없으면 모두)
    const t = Date.now(), all = conns, cut = M ? all.slice(0, M) : all;
    if (OLD) { await Promise.all(cut.map(x => x.c.removeAllChannels())); await wait(2000); cut.forEach(x => { x.ch = {}; subOld(x); }); }
    else { cut.forEach(x => { Object.values(x.ch).forEach(s => { s.j = s.up = false; }); try { x.c.realtime.conn.close(); } catch (e) { err('끊기 ' + e.message); } }); await wait(300); }
    // 다시 붙는 동안(구독됨 ~ 실제 준비됨)에도 1초마다 글 10개 — 그 사이 온 글이 빠지는지(끝까지 못 본 글로 집계)
    const gap = CHECK ? null : (async () => { const f = conns.find(x => /qa50-0[1-3]/.test(x.id)); for (let i = 0; i < 10; i++) { const body = `QA50 L3 부하 gap${L(out.steps.length)} ${TAG} ${L(i)}`; const { error } = await f.c.rpc('chat_send', { p_parse: { kind: 'chat' }, p_body: body, p_client_id: 'qal3' + TAG + 'gap' + L(out.steps.length) + L(i) + Date.now().toString(36) }); if (error) err('gap 보내기 ' + error.message); else out.all.push({ body, n: conns.length, gap: out.steps.length }); await wait(1000); } })();
    const rs = await Promise.all(cut.map(async x => { const j = await until(() => joined(x), 60e3), tj = Date.now() - t; const r = await until(() => ready(x), Math.max(1, 60e3 - tj)); return { j: j ? tj : null, r: r ? Date.now() - t : null }; }));
    const s = { reconnect: cut.length, of: conns.length, joined: rs.filter(r => r.j != null).length, ready: rs.filter(r => r.r != null).length, joinMax: pct(rs.map(r => r.j), 1), readyP95: pct(rs.map(r => r.r), .95), readyMax: pct(rs.map(r => r.r), 1) };
    if (gap) { await gap; const g = out.all.filter(b => b.gap === out.steps.length); s.gapRaw = conns.reduce((a, x) => a + g.filter(b => x.raw[b.body]).length, 0) + '/' + g.length * conns.length; s.gapSeen = conns.reduce((a, x) => a + g.filter(b => x.raw[b.body] || x.fill[b.body]).length, 0) + '/' + g.length * conns.length; Object.assign(s, await burst('re' + L(out.steps.length), 3, 1)); }
    s.errors = takeErr(); s.slow = takeSlow(); s.at = Math.round((Date.now() - T0) / 1000); out.steps.push(s); console.log(JSON.stringify(s));
  }
  let stop = null;
  const save = () => { if (!CHECK) fs.writeFileSync(os.tmpdir() + '/conc-l3-result-' + out.shape + '-' + T0 + '.json', JSON.stringify(out, null, 1)); };
  setTimeout(() => { out.stop = '10분 — 강제로 멈춤'; save(); console.log(out.stop, JSON.stringify(out.errors), JSON.stringify(out.sysAt)); process.exit(1); }, 590e3).unref();
  try {
    // 순서: 기본 10 → 25 → 50 → 다시 붙기(r). r30 = 앞 30개만 끊음 · q = 느린 속도 · o25 = 접속만 · s25 = 5분에 걸쳐 하나씩 접속(혼자 돌릴 것). L3_STEPS=25,r,50,r30,r40처럼 바꿀 수 있음(첫날 규모에서 다시 붙기를 따로 볼 때)
    const plan = CHECK ? ['1', 'r'] : (process.env.L3_STEPS || [10, 25, 50].filter(n => n <= MAX).concat('r').join()).split(',');
    for (const k of plan) { if (over()) { stop = '7분 30초 넘음 — ' + k + ' 앞에서 멈춤'; break; } 
      const p = out.steps[out.steps.length - 1];   // 앞 단계가 나쁘면 더 큰 단계로 가지 않는다(2026-12-24 시험 DB가 멈춘 일). 안전 멈춤일 뿐 판정 기준(5장)이 아니다
      if (p && !CHECK && (p.saveErr > 0 || p.saveP95 > 5000 || p.slow && p.slow.over5 > 0 || p.joined < 0.8 * (p.reconnect || p.N || p.quiet))) { stop = '앞 단계가 기준에 크게 못 미침 — ' + k + ' 앞에서 멈춤'; break; }
      if (/^r\d*$/.test(k)) await reconnect(+k.slice(1) || 0);
      else if (k === 'q') { const s = { quiet: conns.length, everyMs: 5000, joined: conns.filter(joined).length, ready: conns.filter(ready).length }; Object.assign(s, await burst('q' + L(out.steps.length), 12, 2, 5000)); s.errors = takeErr(); s.slow = takeSlow(); s.at = Math.round((Date.now() - T0) / 1000); out.steps.push(s); console.log(JSON.stringify(s)); }   // 느린 속도(5초에 글 1개) — 실제 근무에 더 가까움
      else if (/^s\d+$/.test(k)) await spread(+k.slice(1), +(process.env.L3_SPREAD || 300));   // 흩어져 들어오기
      else if (/^o\d+$/.test(k)) await step(+k.slice(1), true);   // 접속만(글 보내기 없음)
      else await step(+k); }
  } catch (e) { stop = e.message; }
  const last = out.steps[out.steps.length - 1];
  if (!CHECK && !OLD && out.all.length && Date.now() - T0 < 510e3 && !(last && last.slow && last.slow.over5)) {   // 서버가 멈칫했으면(5초 넘은 요청) 기다리지 않고 바로 연결을 닫는다   // 안전망(1분)까지 기다린 뒤에도 없는 글 = 앱 화면에서 끝까지 안 보이는 글
    await wait(65e3); let tot = 0, lost = 0; for (const x of conns) for (const b of out.all) if (b.n > x.n) { tot++; if (!x.raw[b.body] && !x.fill[b.body]) lost++; } out.lostForever = lost + '/' + tot; console.log('끝까지 못 본 글(화면 × 글)', out.lostForever);
  }
  out.totalMs = Date.now() - T0; out.stop = stop;
  console.log('오류', JSON.stringify(out.errors), '· 걸린 시간', Math.round(out.totalMs / 1000) + '초', stop ? '· 멈춤: ' + stop : '');
  save(); console.log('서버 거절 시각(5초 묶음)', JSON.stringify(out.sysAt || {}));
  await Promise.race([Promise.all(conns.map(x => x.c.removeAllChannels())), wait(5000)]);
  process.exit(stop ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
