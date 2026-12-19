// qa:skip 50명 동시 사용 L3(시험 DB 필요 — 손으로 돌림, 한 번 10분 이하 · 하루 2번 이하). docs/동시사용-50명-점검.md 7장 · 11장
//   가짜 계정 qa50-01~10에 한 번씩 로그인(login 함수)한 뒤, 계정마다 연결(Supabase 클라이언트) 여러 개를 만들어 실시간 연결 10 → 25 → 50개를 단계로 연다.
//   각 연결은 앱과 같은 구독(업무 채팅 chat_msgs INSERT · 객실 기록 ops_docs col=roomSvc)을 건다. 연결 하나가 채팅 글 10개를 보내고, 연결 5개가 2027-06-01 방 메모를 저장한다.
//   잰 것: 구독까지 시간 · 저장 응답 · 실시간 도착 지연 · 빠진 알림 · 오류. 50단계 뒤 모두 끊고 동시에 다시 붙임(L-d).
//   부하 글은 해석 "대화(chat)"를 실어 보낸다 → 서버가 AI로 보내지 않음(0078 plain). 12/19 첫 실행에서 숫자 섞인 글이 AI로 가 실제 호출 109번이 났음(11-9)
//   만드는 기록: 채팅 글(본문 앞 "QA50 L3")만 — 끝나면 SQL로 지운다. (p_parse 대화 실은 모양은 12/19에 아직 실행 안 함 — 하루 2번 한도)
//   실행: QA50_PINS=/저장소밖/pins.json SB_NODE=/…/node_modules/@supabase/supabase-js node tools/qa/conc-l3.js [최대연결=50]
const fs = require('fs');
const { createClient } = require(process.env.SB_NODE || '@supabase/supabase-js');
const PINS = JSON.parse(fs.readFileSync(process.env.QA50_PINS, 'utf8'));
const cfg = fs.readFileSync(__dirname + '/../../web/config.js', 'utf8');
const st = cfg.slice(cfg.indexOf('staging:'));
const URL = st.match(/supabaseUrl: *"([^"]+)"/)[1], KEY = st.match(/supabaseKey: *"([^"]+)"/)[1];
if (!/vgdavojjtfchdlfzngtk/.test(URL)) throw new Error('시험 DB가 아님 — 멈춤');
const MAX = +(process.argv[2] || 50);
const wait = ms => new Promise(r => setTimeout(r, ms));
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
const out = { steps: [], errors: [] };
const D = '2027-06-01';
(async () => {
  const ids = Object.keys(PINS).sort();
  const T = {};
  for (const id of ids) {
    const r = await fetch(URL + '/functions/v1/login', { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + KEY }, body: JSON.stringify({ login_id: id, pin: PINS[id] }) });
    const j = await r.json(); if (r.status !== 200) throw new Error(id + ' 로그인 ' + r.status + ' ' + (j.error || ''));
    T[id] = j;
  }
  console.log('로그인', ids.length, '계정');
  const conns = [];
  async function open(n) {
    const id = ids[n % ids.length];
    const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    await c.auth.setSession({ access_token: T[id].access_token, refresh_token: T[id].refresh_token });
    c.realtime.setAuth(T[id].access_token);
    const x = { n, id, c, got: {}, rs: {}, ok: false, t0: Date.now(), tSub: null };
    await subscribe(x);
    return x;
  }
  function subscribe(x) {
    x.ok = false; x.t0 = Date.now();
    return new Promise(res => {
      let left = 2; const done = s => { if (s === 'SUBSCRIBED' && --left === 0) { x.ok = true; x.tSub = Date.now() - x.t0; res(); } else if (/ERROR|CLOSED|TIMED_OUT/.test(s)) { out.errors.push(x.n + ' ' + s); } };
      x.ch1 = x.c.channel('qa-l3-chat-' + x.n + '-' + Date.now()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_msgs' }, p => { const b = p.new && p.new.body || ''; if (/^QA50 L3/.test(b) && !x.got[b]) x.got[b] = Date.now(); }).subscribe(done);
      x.ch2 = x.c.channel('qa-l3-svc-' + x.n + '-' + Date.now()).on('postgres_changes', { event: '*', schema: 'public', table: 'ops_docs', filter: 'col=eq.roomSvc' }, p => { const m = p.new && p.new.data && p.new.data.memo && p.new.data.memo.text || ''; if (/^QA50 L3/.test(m) && !x.rs[m]) x.rs[m] = Date.now(); }).subscribe(done);
      setTimeout(res, 30000);
    });
  }
  async function step(N) {
    const t = Date.now();
    const add = []; for (let n = conns.length; n < N; n++) add.push(open(n));
    conns.push(...(await Promise.all(add)));
    const subMs = conns.filter(x => x.ok).map(x => x.tSub);
    const s = { N, subscribed: conns.filter(x => x.ok).length, openMs: Date.now() - t, subP50: pct(subMs, .5), subP95: pct(subMs, .95) };
    await wait(2000);
    // 채팅 20글(1초 간격, 보내는 연결 = 프론트 계정 하나). 객실 기록 실시간은 L2(RT-2)에서 봄 — 여기서는 채팅만(앱의 메모 저장은 이력 줄이 필요해 직접 부르면 서버가 거절)
    const sender = conns.find(x => /qa50-0[1-3]/.test(x.id));
    const sent = [], saveMs = [], errs = [];
    for (let i = 0; i < 20; i++) {
      const body = `QA50 L3 N${N} #${i} ${Date.now() % 100000}`; const t1 = Date.now();
      const { error } = await sender.c.rpc('chat_send', { p_parse: { kind: 'chat' }, p_body: body, p_client_id: 'qal3' + N + 'x' + i + 'x' + (Date.now() % 1e6) });
      saveMs.push(Date.now() - t1); if (error) errs.push('chat ' + error.message); else sent.push({ body, t: t1, i });
      await wait(1000);
    }
    await wait(5000);
    const lat = []; let miss = 0, expect = 0; const byConn = {}, byMsg = {};
    for (const x of conns) for (const m of sent) { expect++; const at = x.got[m.body]; if (at) lat.push(at - m.t); else { miss++; byConn[x.n] = (byConn[x.n] || 0) + 1; byMsg[m.i] = (byMsg[m.i] || 0) + 1; } }
    Object.assign(s, { saves: saveMs.length, saveP50: pct(saveMs, .5), saveP95: pct(saveMs, .95), saveErr: errs.length, errSample: errs.slice(0, 3), deliver: expect - miss + '/' + expect, rtP50: pct(lat, .5), rtP95: pct(lat, .95), rtMax: pct(lat, 1), missByConn: byConn, missByMsg: byMsg });
    console.log(JSON.stringify(s)); out.steps.push(s);
  }
  const t0 = Date.now();
  for (const N of [10, 25, 50].filter(n => n <= MAX)) { await step(N); if (Date.now() - t0 > 8 * 60e3) { console.log('8분 넘음 — 멈춤'); break; } }
  // L-d: 모두 끊고 동시에 다시 붙음
  if (conns.length >= MAX && Date.now() - t0 < 8 * 60e3) {
    await Promise.all(conns.map(x => x.c.removeAllChannels()));
    await wait(2000);
    const t = Date.now(); await Promise.all(conns.map(subscribe));
    const ok = conns.filter(x => x.ok); const ms = ok.map(x => x.tSub);
    const allMs = Date.now() - t; await wait(3000);   // 다시 붙은 뒤 3초 기다리고 글 3개
    const sender = conns.find(x => /qa50-0[1-3]/.test(x.id)); const bodies = [];
    for (let i = 0; i < 3; i++) { const body = 'QA50 L3 재접속 ' + i + ' ' + (Date.now() % 100000); bodies.push(body); await sender.c.rpc('chat_send', { p_parse: { kind: 'chat' }, p_body: body, p_client_id: 'qal3re' + i + 'x' + (Date.now() % 1e6) }); await wait(1000); }
    await wait(5000);
    const s = { reconnect: conns.length, subscribed: ok.length, allMs, subP95: pct(ms, .95), after: bodies.map(b => conns.filter(x => x.got[b]).length + '/' + conns.length).join(' · ') };
    console.log(JSON.stringify(s)); out.steps.push(s);
  }
  out.totalMs = Date.now() - t0; out.errors = out.errors.slice(0, 20);
  console.log('오류(구독)', out.errors.length, out.errors.slice(0, 5).join(' | '));
  fs.writeFileSync(require('os').tmpdir() + '/conc-l3-result.json', JSON.stringify(out, null, 1));
  await Promise.all(conns.map(x => x.c.removeAllChannels()));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
