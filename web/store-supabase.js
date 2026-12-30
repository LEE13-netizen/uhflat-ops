/* 웹 전용: 저장소를 Supabase로 바꾼다. 아티팩트의 store.js는 그대로 두고, 그 뒤에 불러와 init만 감싼다.
   표 하나(ops_docs: col, id, data)에 모든 모음을 담고, 실시간은 Supabase Realtime 구독. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};

  // [web] 2026-12-24 다시 붙기 · 안전망 간격 — 설정은 여기 한 곳(50명 동시 사용 다시 재기: 다시 붙는 순간 화면마다 약 36번 읽고 같은 순간에 몰려 시험 DB가 멈춤)
  //   되돌리기: first 1000 · retryMin 1000 · hold 5000 · roll 0이면 예전과 비슷한 간격이 된다
  const RE = {
    delta: 60e3, deltaBad: 20e3,          // 바뀐 줄만 받기: 평소 1분 · 실시간이 안 될 때 20초
    full: 600e3, fullSoon: [60e3, 180e3], // 전체 받기: 10분마다 · 다시 붙은 뒤 1~3분 사이 한 번(끊긴 동안 지워진 줄을 맞춤, 화면마다 흩어짐)
    hiddenMin: 60e3, slack: 120e3, deltaMax: 500,
    first: 3e3, retryMin: 5e3, retryMax: 30e3,   // 끊긴 뒤 첫 시도 0~3초, 실패할수록 5 → 30초(30초 안에서도 흩어짐)
    hold: 60e3,                           // 서버가 DB 변경 구독을 거절했을 때 · 소켓이 끊겼을 때: 이만큼은 새 구독을 만들지 않고 기다림(소켓은 스스로 다시 붙음)
    stable: 3e3,                          // 이보다 짧게 붙었다 끊기면 실패로 셈
    stale: 120e3,                         // 이보다 오래 답이 없는 받기는 버리고 새로 받음
    roll: 300e3, rollIn: 600e3            // 자정 새로고침: 자정 뒤 10분 안이면 0~5분 흩뜨림(js/app.js)
  };
  // n번째 시도까지 기다릴 시간(ms). 화면마다 달라 한꺼번에 몰리지 않는다
  const wait = n => n <= 1 ? Math.random() * RE.first : Math.max(RE.retryMin, Math.min(RE.retryMax / 1.25, RE.retryMin * Math.pow(2, n - 2)) * (0.75 + Math.random() * 0.5));
  const mono = () => { try { return performance.now(); } catch (e) { return Date.now(); } };   // 걸린 시간 재기용(기기 시계를 바꿔도 안 흔들림)
  // 소켓(supabase-js 2.45.4 안의 realtime-js, 판 고정): 다시 붙는 간격을 위 설정으로 바꾸고, 소켓이 열리면 끊긴 채널을 바로 다시 붙인다.
  //   라이브러리는 소켓이 실패해도 횟수를 0으로 되돌려 늘 1초마다 다시 시도하고, 채널은 따로 돌아 소켓이 열린 뒤에도 다음 차례를 기다린다.
  //   라이브러리 모양이 다르면(시험용 가짜 포함) 아무것도 하지 않는다 = 라이브러리 기본 간격
  function tuneSocket(sb) {
    const so = sb && sb.realtime; if (!so || so.opsTuned || !so.reconnectTimer || !so.stateChangeCallbacks) return so && so.opsTuned || null;
    let fails = 0, openAt = 0, soon = false;
    so.reconnectAfterMs = wait;
    so.reconnectTimer.timerCalc = () => { if (soon) { soon = false; return 0; } if (openAt && mono() - openAt >= RE.stable) fails = 0; openAt = 0; return wait(++fails); };
    so.stateChangeCallbacks.open.push(() => { openAt = mono();
      (so.channels || []).slice().forEach(c => { try { if (c.state !== "errored") return; if (c.rejoinTimer.tries < 1) c.rejoinTimer.tries = 1; c._rejoinUntilConnected(); } catch (e) {} }); });
    // 망이 돌아왔거나 화면을 다시 켰는데 아직 끊겨 있으면 길어진 간격을 기다리지 않고 첫 시도(0~3초)부터. now = 직원이 저장을 누름 → 바로 한 번
    return so.opsTuned = { kick(now) { try { if (so.isConnected() || !fails || (so.conn && so.conn.readyState === 0)) return;   // 붙어 있음 · 끊긴 적 없음 · 지금 붙는 중
      if (now) soon = true; else if (fails > 1) { fails = 0; openAt = 0; } else return;
      so.reconnectTimer.scheduleTimeout(); } catch (e) {} } };
  }
  // 자정 새로고침까지 기다릴 시간: 자정 직후면 0~5분 흩뜨리고, 한참 지나 켠 기기는 바로
  const rollWait = now => now - new Date(now).setHours(0, 0, 0, 0) < RE.rollIn ? Math.random() * RE.roll : 0;
  OPS.RT = { RE, wait, tuneSocket, rollWait };

  function makeSupabaseBackend(sb) {
    const T = "ops_docs";
    const newId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const row = r => Object.assign({ id: r.id }, r.data || {});
    // [web] 2026-12-07 ERR-050: 영어 원문 대신 한국어 안내(원문은 err.raw · 콘솔). 문장은 js/store.js OPS.saveErr 한 곳에서 만든다
    const fail = (e, what) => OPS.saveErr({ message: String(e && e.message || e), code: e && e.code }, what);
    const RT = { CHANNEL_ERROR: "연결 오류", TIMED_OUT: "시간 초과" };
    // cur = "서버 시각으로 여기까지는 빠짐없이 받았다"(바뀐 줄만 받기의 시작점). 전체 받기가 모두 끝났을 때와 바뀐 줄 받기 때만 앞으로 간다
    //   — 새 화면이 모음 하나를 나중에 받아도 다른 모음의 시작점이 건너뛰지 않게. 기기 시계는 쓰지 않는다
    let cur = 0, batch = null; const seenAt = t => { const v = Date.parse(t); if (batch && v > batch.max) batch.max = v; };
    // 1,000줄씩 나눠 받을 때 빠지거나 겹치지 않게 문서 id 순서로 고정(2026-12-23)
    async function fetchAll(c) {
      const out = []; const N = 1000;
      for (let from = 0; ; from += N) {
        const { data, error } = await sb.from(T).select("id,data,updated_at").eq("col", c).order("id").range(from, from + N - 1);
        if (error) throw fail(error, "불러오기");
        data.forEach(r => r.updated_at && seenAt(r.updated_at)); out.push(...data.map(row));
        if (data.length < N) break;
      }
      return out;
    }
    // [web] 2026-12-24 모음 여러 개를 요청 하나로(전체 받기 때 모음 수만큼 나가던 요청을 1번으로, 1,000줄 넘으면 나눠 받음).
    //   보이는 줄은 모음마다 받을 때와 같다: 서버 권한(RLS)이 줄마다 따로 판정하고, 여기서는 모음 이름으로 고르기만 한다(시험 tools/qa/sql/hub-one-read-local-test.sql).
    //   모음 이름 순서로 오므로, 다음 모음 줄이 보이면 앞 모음은 다 받은 것 → 큰 모음을 기다리지 않고 done(모음, 목록)으로 먼저 알린다
    async function fetchCols(cols, done) {
      const N = 1000, got = new Set(); let now = null, list = [];
      const end = () => { if (now != null) { got.add(now); done(now, list); } };
      // 다음 쪽은 "몇 번째부터"가 아니라 "마지막으로 읽은 (모음, 문서) 다음부터": 읽는 사이 앞 줄이 지워져도 뒤 줄을 건너뛰지 않는다
      const q = v => '"' + String(v).replace(/[\\"]/g, "\\$&") + '"';
      for (let last = null; ;) {
        let sel = sb.from(T).select("col,id,data,updated_at").in("col", cols);
        if (last) sel = sel.or(`col.gt.${q(last.col)},and(col.eq.${q(last.col)},id.gt.${q(last.id)})`);
        const { data, error } = await sel.order("col").order("id").limit(N);
        if (error) throw fail(error, "불러오기");
        data.forEach(r => { r.updated_at && seenAt(r.updated_at); if (r.col !== now) { end(); now = r.col; list = []; } list.push(row(r)); last = r; });
        if (data.length < N) break;
      }
      end(); cols.forEach(c => { if (!got.has(c)) done(c, []); });
    }
    // [web] 한 값으로 걸러 서버에서 한 번 받기(구독 없음). 실패하면 오류를 낸다(빈 목록으로 바꾸지 않는다)
    async function fetchWhere(c, field, value) {
      const out = []; const N = 1000;
      for (let from = 0; ; from += N) {
        const { data, error } = await sb.from(T).select("id,data,updated_at").eq("col", c).eq("data->>" + field, value).order("id").range(from, from + N - 1);
        if (error) throw fail(error, "불러오기");
        data.forEach(r => r.updated_at && seenAt(r.updated_at)); out.push(...data.map(row));
        if (data.length < N) break;
      }
      return out;
    }
    // 같은 모음을 여러 화면이 지켜보면 목록 하나(허브)를 나눠 쓴다
    const hubs = {};
    // [web] 한 값으로 걸러 보는 목록(예: 청소 기록의 날짜). 서버에서 그 값만 내려받아, 기록이 몇 달 쌓여도 첫 화면이 느려지지 않는다
    const wheres = new Set;
    // 연결 상태(상단 점 표시용): ok · connecting · down
    OPS.Conn = { state: "connecting" };
    const setConn = next => { if (next !== OPS.Conn.state) { OPS.Conn.state = next; try { dispatchEvent(new Event("ops-conn")); } catch (e) {} } };
    // [web] 2026-12-19 50명 동시 사용 점검 11-3(허브가 실시간 알림을 놓침) — 원인(시험 DB 프레임 기록으로 확인):
    //   ① 서버는 구독 응답(SUBSCRIBED)을 먼저 주고, 실제 DB 변경 구독은 2~6초 뒤 system "Subscribed to PostgreSQL"로 알린다.
    //      예전에는 SUBSCRIBED 때 목록을 받아, 그 사이에 생긴 기록은 다음 전체 받기(5분 넘게 가렸다 돌아올 때)까지 빠졌다.
    //   ② 접속이 몰리면 서버가 system error "Too many database timeouts"를 보내고 그 구독은 아무것도 안 보낸다(상태는 joined 그대로).
    //      예전에는 이 알림을 보지 않아 화면이 끝까지 멈춘 목록을 보였다.
    //   ③ 모음마다 구독을 하나씩 열어 화면 하나가 DB 변경 구독 약 22개를 만들었다 → 6화면만 동시에 들어와도 ②가 났다.
    //   고침: 구독 하나(ops_docs 전체, 서버가 읽을 수 있는 줄만 보냄 — RLS)를 열어 모음별로 나눠 주고,
    //   system ok가 오면 바뀐 줄 받기(①), system error · 끊김이면 기다렸다가 새로 구독(②), 받는 도중 온 알림은 받기가 끝난 뒤 다시 얹는다.
    //   안전망(화면이 보이는 동안): 1분마다(문제 있을 때 20초마다) "그 뒤 바뀐 줄"만 한 번에 받기(updated_at — 서버가 저장 때 채움),
    //   10분마다 · 1분 넘게 가렸다 돌아올 때 · 망이 돌아올 때 전체 다시 받기(지운 줄까지 맞춤).
    // [web] 2026-12-24 다시 붙기를 가볍게: 이미 받아 둔 목록이 있으면 다시 붙을 때 전체(모음 수만큼)가 아니라 바뀐 줄만 1번 받는다.
    //   지워진 줄은 바뀐 줄에 없으므로 1~3분 사이 전체 받기 한 번으로 맞춘다. system error면 60초 동안 새 구독을 만들지 않는다(그동안 20초마다 바뀐 줄 받기).
    const sock = tuneSocket(sb);
    let ch = null, joined = false, pgOk = false, tries = 0, retryT = null, lastLoad = 0, lastDelta = 0, soonAt = 0, jit = 1;
    let dRun = null, again = false;   // dRun = 진행 중인 바뀐 줄 받기 { t0, touch: 그 사이 화면에 먼저 들어온 줄 }
    const key = (c, id) => c + "|" + id;
    const touch = (c, id, at) => { if (dRun) dRun.touch.set(key(c, id), at); };
    const parts = () => [...Object.values(hubs), ...wheres];
    // 바뀐 줄만 받기: 서버 시각(updated_at) 기준. cur보다 2분 앞부터(늦게 끝난 저장 · 같은 시각에 저장된 줄 대비) 겹쳐 본다
    async function delta() {
      if (dRun && mono() - dRun.t0 < RE.stale) { again = true; return; }
      if (!cur) { loadAll(); return; }   // 아직 서버 시각을 하나도 못 봄 → 전체 받기(받는 중이면 끝난 뒤 한 번 더)
      const me = dRun = { t0: mono(), touch: new Map() }; lastDelta = Date.now();
      parts().forEach(t => { if (!t.ready && !t.buf) loadOne(t); });   // 한 번도 못 받은 모음만 따로
      try {
        const { data, error } = await sb.from(T).select("col,id,data,updated_at").gte("updated_at", new Date(cur - RE.slack).toISOString()).order("updated_at", { ascending: true }).limit(RE.deltaMax);
        if (dRun !== me) return;
        if (error || !Array.isArray(data)) return;
        if (data.length >= RE.deltaMax) { loadAll(); return; }   // 너무 많이 바뀜 → 전체 다시 받기
        dRun = null;
        data.forEach(r => { const c = r.col, at = Date.parse(r.updated_at); if (at > cur) cur = at;
          const t = me.touch.get(key(c, r.id)); if (t != null && !(t < at)) return;   // 받는 사이 내 저장 · 더 새 알림이 먼저 들어왔음 → 옛것으로 덮지 않는다
          if (!hubs[c] && ![...wheres].some(w => w.c === c)) return; const old = cached(c, r.id), v = row(r);
          if (old && JSON.stringify(old) === JSON.stringify(v)) return;   // 이미 같은 것
          onChange({ eventType: "UPDATE", new: r }); });
      } catch (e) {} finally { if (dRun === me) dRun = null; if (again && !dRun && !batch) { again = false; delta(); } }
    }
    const visible = () => { try { return !document.hidden; } catch (e) { return true; } };
    // 받기 도중에 온 알림 · 내 저장은 받기가 끝난 뒤 다시 얹는다(받은 목록이 그보다 옛것일 수 있어서)
    const put = (m, id, v) => { if (v == null) m.delete(id); else m.set(id, v); };
    function loader(t, fetch) {
      return from => { const g = t.gen = (t.gen || 0) + 1; t.buf = [];
        return (from || fetch()).then(list => { if (g !== t.gen) return false; const m = new Map(list.map(x => [x.id, x])); (t.buf || []).forEach(([id, v]) => put(m, id, v)); t.buf = null; t.map = m; t.ready = true; t.emit(); return true; },
          e => { if (g === t.gen) t.buf = null; throw e; }); };
    }
    const feed = (t, id, v) => { put(t.map, id, v); if (t.buf) t.buf.push([id, v]); };
    // 한 모음 받기 → 새 목록이 들어갔으면 true. 실패 처리(오류 알림 · 거르기 대신 전체 구독)는 모음마다 fail이 한다
    const loadOne = (t, from) => t.load(from).then(ok => { if (ok) t.lastErr = ""; return ok; }, e => { t.fail(e); return false; });
    // 모음(hubs)은 요청 하나로 받아 나눠 준다. 그 요청이 실패하면 아직 못 받은 모음만 예전처럼 하나씩(망 끊김 · 로그인 끝남 · 권한 없음이면 하나씩도 안 되므로 그대로 실패)
    //   → 한 모음 때문에 나머지가 안 보이는 일이 없게
    function loadHubs(H) {
      const cols = Object.keys(H); if (cols.length < 2) return cols.map(c => loadOne(H[c]));
      const res = {}, left = new Set(cols), out = cols.map(c => loadOne(H[c], new Promise((ok, no) => { res[c] = { ok, no }; })));
      fetchCols(cols, (c, list) => { if (left.delete(c)) res[c].ok(list); }).catch(e => {
        left.forEach(c => { if (e && e.kind && e.kind !== "etc") res[c].no(e); else fetchAll(c).then(res[c].ok, res[c].no); }); });
      return out;
    }
    function loadAll(fast) {
      if (batch && mono() - batch.t0 < (fast ? RE.stable : RE.stale)) { again = true; return; }   // 받는 중 → 끝난 뒤 바뀐 줄만 한 번 더
      lastLoad = lastDelta = Date.now(); soonAt = 0; jit = 0.9 + Math.random() * 0.2;
      const b = batch = { max: 0, t0: mono() }, L = parts();   // parts() = 모음 먼저, 그다음 날짜로 거른 목록(순서 같음)
      Promise.all([...loadHubs(Object.assign({}, hubs)), ...[...wheres].map(w => loadOne(w))]).then(oks => {
        if (batch !== b) return; batch = null;
        // 못 받은 모음이 옛 목록을 들고 있으면 시작점을 옮기지 않는다(그 모음의 빠진 줄은 다음 바뀐 줄 받기가 채움). 한 번도 못 받은 모음은 따로 새로 받으므로 상관없다
        if (b.max && L.every((t, i) => oks[i] || !t.ready || t.alive === false)) cur = Math.max(cur, b.max - (mono() - b.t0));   // 모음마다 읽은 순간이 달라 걸린 시간만큼 앞으로 당겨 둠
        if (again) { again = false; delta(); }
      });
    }
    const show = t => { if (t.ready || !t.buf) t.emit(); };   // 처음 받는 중이면 다 받은 뒤 한꺼번에(일부만 있는 목록을 보이지 않게)
    function onChange(p) {
      const n = p && p.new && p.new.id != null ? p.new : null, o = (p && p.old) || {};
      const c = n ? n.col : o.col, id = n ? n.id : o.id;
      if (c == null || id == null) return;
      const v = p.eventType === "DELETE" || !n ? null : row(n);
      touch(c, id, v && Date.parse(n.updated_at) || Infinity);
      const h = hubs[c]; if (h) { feed(h, id, v); show(h); }
      wheres.forEach(w => { if (w.c !== c) return;
        if (v && v[w.field] === w.value) { feed(w, id, v); show(w); } else if (w.map.has(id) || w.buf) { feed(w, id, null); w.emit(); } });
    }
    const tellErr = e => { Object.values(hubs).forEach(h => h.errs.forEach(f => f(e))); wheres.forEach(w => w.onErr && w.onErr(e)); };
    const stopRetry = () => { if (retryT) clearTimeout(retryT); retryT = null; };
    // 새 구독 만들기 예약. held = 서버가 거절했거나 소켓이 끊김 → 60초 기다림(그 전에 스스로 붙으면 취소)
    function retryLater(held) {
      if (retryT) return;
      const d = held ? RE.hold * (1 + Math.random() * 0.25) : wait(++tries);
      retryT = setTimeout(() => { retryT = null; if (held && sockDown() && sb.realtime.conn) retryLater(true); else open(); }, d);   // 소켓이 아직 끊겨 있으면 라이브러리가 붙이는 중
      if (retryT && retryT.unref) retryT.unref();
    }
    const sockDown = () => { try { return !!sock && !sb.realtime.isConnected(); } catch (e) { return false; } };
    function open() {
      if (ch) { const old = ch; ch = null; try { sb.removeChannel(old); } catch (e) {} }
      joined = false; pgOk = false; setConn("connecting");
      const me = sb.channel("ops:docs:" + Math.random().toString(36).slice(2, 8));
      ch = me;
      // system 알림(서버의 DB 변경 구독 결과). 가짜 클라이언트가 모든 알림을 여기로 보내도 무시되게 모양을 본다
      me.on("system", {}, p => {
        if (ch !== me || !p || p.eventType || !p.status) return;
        if (p.extension && p.extension !== "postgres_changes") return;
        if (p.status === "ok") { pgOk = true; tries = 0; stopRetry(); setConn("ok"); delta(); }   // ① 이제부터 빠짐없이 온다 → 그 사이 것까지 바뀐 줄만 받기
        else { pgOk = false; setConn("down"); try { console.warn("realtime system", p.status, p.message); } catch (e) {} retryLater(true); }   // ② 새 구독을 바로 만들면 붐빌 때 더 붐빈다
      });
      me.on("postgres_changes", { event: "*", schema: "public", table: T }, p => { if (ch === me) onChange(p); });
      me.subscribe(s => {
        if (ch !== me) return;
        // 처음이면 전체 받기(첫 화면을 빨리), 다시 붙은 것이면 바뀐 줄만 + 1~3분 사이 전체 한 번
        if (s === "SUBSCRIBED") { joined = true; stopRetry(); if (!pgOk) setConn("ok"); if (cur) soonAt = Date.now() + RE.fullSoon[0] + Math.random() * (RE.fullSoon[1] - RE.fullSoon[0]); delta(); return; }
        if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          joined = false; pgOk = false; setConn("down");
          if (s !== "CLOSED") tellErr(new Error("실시간 연결이 끊겼습니다(" + (RT[s] || "연결 오류") + ")"));
          retryLater(sockDown());
        }
      });
    }
    const ensure = () => { if (!ch && !retryT) open(); };
    function tick() {
      if ((!ch && !retryT) || !visible()) return;
      const now = Date.now();
      if (now - lastLoad >= RE.full * jit || (soonAt && now >= soonAt)) loadAll();
      else if (now - lastDelta >= (joined && pgOk ? RE.delta : RE.deltaBad)) return delta();
    }
    // 안전망: 실시간이 끊기거나 놓쳐도 일정 간격 · 화면이 다시 보일 때 다시 받는다
    let hiddenAt = 0;
    try {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) { hiddenAt = Date.now(); return; }
        if (sock) sock.kick();
        if (hiddenAt && Date.now() - hiddenAt > RE.hiddenMin) loadAll(true);
        hiddenAt = 0;
      });
      addEventListener("online", () => { if (sock) sock.kick(); if (ch || retryT) delta(); });
      const iv = setInterval(tick, 5e3);
      if (iv && iv.unref) iv.unref();   // 시험(node)이 끝나지 않는 것을 막음
    } catch (e) {}
    function hub(c) {
      if (hubs[c]) return hubs[c];
      const h = hubs[c] = { map: new Map(), fns: new Set(), ready: false, errs: new Set() };
      h.emit = () => { const list = Array.from(h.map.values()); h.fns.forEach(fn => { try { fn(list); } catch (e) {} }); };
      h.load = loader(h, () => fetchAll(c));
      // 같은 오류를 정해진 간격마다 되풀이해 띄우지 않는다(다시 받기가 성공하면 다시 알릴 수 있음)
      h.fail = e => { const k = String(e && e.message || e); if (k === h.lastErr) return; h.lastErr = k; h.errs.forEach(f => f(e)); };
      ensure(); if (joined) loadOne(h);   // 구독이 이미 열려 있으면 바로 받기(아니면 SUBSCRIBED 때 받음)
      return h;
    }
    // 내 저장은 실시간 알림을 기다리지 않고 화면에 바로 반영
    // [web] 2026-12-02 이 기기가 가진 그 문서의 최신 사본: 전체 구독(hubs)에 없으면 걸러 보는 구독(wheres)에서 찾는다.
    //       청소 기록(roomSvc)은 날짜로 걸러 보는 구독만 있어서, 예전에는 저장 직후 화면 사본이 "바꾼 칸만"으로 잘렸다(퇴실 완료·이력이 사라져 보임)
    const cached = (c, id) => {
      const h = hubs[c]; if (h && h.map.has(id)) return h.map.get(id);
      for (const w of wheres) if (w.c === c && w.map.has(id)) return w.map.get(id);
      return undefined;
    };
    // 이력 덧붙이기(서버 ops_merge와 같은 규칙: 새 것을 앞에, 20개까지). 실시간 알림이 저장 응답보다 먼저 와서 이미 들어 있는 줄은 다시 붙이지 않는다
    const addLog = (add, old) => { const have = new Set((old || []).slice(0, add.length + 5).map(x => JSON.stringify(x))); return add.filter(x => !have.has(JSON.stringify(x))).concat(old || []).slice(0, 20); };
    const local = (c, id, v) => {
      touch(c, id, Infinity);
      const h = hubs[c];
      if (h) { feed(h, id, v == null ? null : Object.assign({ id }, v)); h.emit(); }
      wheres.forEach(w => { if (w.c !== c) return; if (v != null && v[w.field] === w.value) { feed(w, id, Object.assign({ id }, v)); w.emit(); } else if (w.map.has(id) || w.buf) { feed(w, id, null); w.emit(); } });
    };
    const lost = [];   // 응답을 못 받은 새 기록(들어갔는지 모름) — add 참고
    const sig = d => { try { return JSON.stringify(d, (k, v) => typeof v === "number" && v >= 1e12 ? 0 : v); } catch (e) { return ""; } };   // 시각(ms)은 다시 누를 때마다 달라지므로 빼고 비교
    // [web] 2026-12-30 대표 결정 615(두 번 저장 · 틀린 "저장하지 못했습니다"): 저장은 됐는데 답만 못 받은 때를 가려낸다.
    //   브라우저는 쓰던 연결이 끊기면 저장 요청을 스스로 한 번 더 보낸다 → 서버는 "같은 번호가 이미 있음"(23505)이라고 답한다. 502 · 504 · 연결 끊김도 들어갔는지 알 수 없다.
    //   → 방금 내가 만든 번호를 한 번 읽어, 내가 보낸 글 그대로면 저장된 것. 없거나 다른 글이면(진짜 번호 겹침) 예전처럼 실패.
    //   서버가 이유를 말한 거절(권한 · 로그인 · 규칙 · 시간 초과)은 안 들어간 것이 확실하므로 읽지 않는다. 답이 아예 없으면 15초 뒤 한 번 읽되 저장 요청은 끊지 않는다(결정 598).
    const HUSH = 15e3, LOOK = 6e3;
    // 「누가」 칸은 서버가 로그인 계정으로 채운다(0018 → 0093 ops_guard) → 보낸 값이거나 내 계정이면 됨. 부서(role)는 서버 값이 다를 수 있어 비교에서 뺀다(OWNER가 다른 부서로 볼 때)
    const WHO = ["uid", "byUid", "createdUid"], ROLE = ["role", "createdRole"];
    const whoOk = (d, x) => { const me = String((OPS.Auth && OPS.Auth.uid) || ""); return WHO.every(k => x[k] === d[k] || !!me && x[k] === me); };
    const same = (a, b) => { const k = v => v && typeof v === "object" ? Array.isArray(v) ? v.map(k) : Object.keys(v).sort().map(x => [x, k(v[x])]) : v;   // 서버는 칸 순서를 바꿔 저장한다
      const bare = o => { const x = Object.assign({}, o); WHO.concat(ROLE).forEach(n => delete x[n]); return JSON.stringify(k(x)); };
      try { const s = JSON.parse(JSON.stringify(a)); return bare(s) === bare(b) && whoOk(s, b); } catch (e) { return false; } };
    const unsure = (e, f) => { const code = String(e.code || ""); return code === "23505" || (!code || /^5\d\d$/.test(code)) && f.kind !== "login" && f.kind !== "perm"; };
    // 읽은 답: 저장된 글(내 것) · false = 같은 번호의 다른 글 · null = 없음 · 못 읽음
    async function mine(c, id, data) {
      try { const r = await Promise.race([sb.from(T).select("id,data").eq("col", c).eq("id", id).maybeSingle(), new Promise(ok => setTimeout(() => ok(null), LOOK))]);
        return r && !r.error && r.data ? same(data, r.data.data) && r.data.data : null; } catch (e) { return null; }
    }
    async function sendNew(c, id, data) {   // {} = 저장됨 · { hit } = 읽어 보니 저장돼 있음 · { err, lost } = 실패(lost = 들어갔는지 끝내 모름)
      let hush = null;
      const put = (async () => { let error; try { error = (await sb.from(T).insert({ col: c, id, data })).error; } catch (e) { error = e; }
        clearTimeout(hush); if (!error) return {}; const err = fail(error); if (!unsure(error, err)) return { err };
        const hit = await mine(c, id, data); return hit ? { hit } : { err, lost: hit === null }; })();
      return Promise.race([put, new Promise(ok => { hush = setTimeout(() => mine(c, id, data).then(hit => { if (hit) ok({ hit }); }), HUSH); })]);
    }
    const ours = (d, x) => !!x && whoOk(d, x) && ["at", "createdAt"].every(k => d[k] === undefined || x[k] === d[k]);   // 다시 누를 때: 그 번호의 글이 내가 만든 것인지(만든 시각 · 만든 사람은 나중에 바뀌지 않는다)
    const backend = {
      kind: "db",
      _rt: { RE, tick, state: () => ({ joined, pgOk, tries, cur, soonAt, retrying: !!retryT, chan: ch && (ch.topic || ch.name) }) },   // 시험(tools/qa/hub-rt-test.js)용
      // [web] 2026-12-07 ERR-050 두 번 저장 막기: 새 기록을 보냈는데 응답을 못 받으면(연결 끊김 · 502 등) 서버에 들어갔는지 알 수 없다.
      //   같은 내용을 다시 보내기 전에 그 id가 서버에 있는지 한 번 읽어, 있으면 새로 만들지 않고 그 기록을 쓴다(10분 안 · 시각 칸은 빼고 비교).
      //   읽지 못하면(권한 · 연결) 예전처럼 새로 만든다.
      async add(c, data) {
        const s = sig(data), now = Date.now();
        for (const x of lost.filter(x => x.c === c && x.s === s && now - x.at < 600e3)) {
          let hit = null; try { const r = await sb.from(T).select("id,data").eq("col", c).eq("id", x.id).maybeSingle(); hit = r && !r.error ? r.data : null; } catch (e) {}
          if (hit && ours(x.data, hit.data)) { lost.splice(lost.indexOf(x), 1); local(c, x.id, hit.data || data); return x.id; }
        }
        const id = newId(), res = await sendNew(c, id, data);
        if (res.hit) { local(c, id, res.hit); return id; }
        if (res.err) { if (res.lost) { lost.push({ c, s, id, at: now, data }); if (lost.length > 30) lost.shift(); } throw res.err; }
        local(c, id, data); return id;
      },
      async set(c, id, data) { const { error } = await sb.from(T).upsert({ col: c, id, data }); if (error) throw fail(error); local(c, id, data); },
      async update(c, id, patch) {
        const { error } = await sb.rpc("ops_patch", { p_col: c, p_id: id, p_patch: patch }); if (error) throw fail(error);
        const old = cached(c, id); if (old) local(c, id, Object.assign({}, old, patch));
      },
      // 바꾼 칸만 서버에서 합친다(동시 수정 손실 방지). 함수가 아직 없는 DB면 code PGRST202로 실패 → 호출한 쪽이 set으로 대신한다
      async merge(c, id, patch) {
        const { error } = await sb.rpc("ops_merge", { p_col: c, p_id: id, p_patch: patch, p_log_max: 20 }); if (error) throw fail(error);
        const old = cached(c, id) || {};
        const p = Object.assign({}, patch); if (Array.isArray(p.log)) p.log = addLog(p.log, old.log);
        local(c, id, Object.assign({}, old, p));
      },
      // [web] 0012 동시 누름 방어: 내가 본 값(expect)이 서버에서도 그대로일 때만 합친다. 바뀌었으면 false(아무것도 안 바뀜)
      async mergeIf(c, id, patch, expect) {
        const { data, error } = await sb.rpc("ops_merge_if", { p_col: c, p_id: id, p_patch: patch, p_expect: expect || {}, p_log_max: 20 }); if (error) throw fail(error);
        if (data !== true) return false;
        const old = cached(c, id) || {};
        const p = Object.assign({}, patch); if (Array.isArray(p.log)) p.log = addLog(p.log, old.log);
        local(c, id, Object.assign({}, old, p)); return true;
      },
      // [web] 정해진 id로 한 번만 만들기(이미 있으면 false). 기본 키 충돌(23505)을 이용 — 새 DB 함수 필요 없음
      async addOnce(c, id, data) {
        const { error } = await sb.from(T).insert({ col: c, id, data }); if (error) { if (error.code === "23505") return false; throw fail(error); }
        local(c, id, data); return true;
      },
      async remove(c, id) { const { error } = await sb.from(T).delete().eq("col", c).eq("id", id); if (error) throw fail(error, "삭제"); local(c, id, null); },
      async get(c, id) { const { data, error } = await sb.from(T).select("id,data").eq("col", c).eq("id", id).maybeSingle(); if (error) throw fail(error, "불러오기"); return data ? row(data) : null; },
      async all(c) { return fetchAll(c); },
      // [web] 2026-12-20 여러 문서를 한 번에(단톡 재생 F2 — 채팅 청소 상태가 글마다 1건씩 읽던 것). 없는 문서는 빠짐. 100개씩 나눠 읽음
      async getMany(c, ids) {
        const out = []; const L = [...new Set(ids || [])];
        for (let i = 0; i < L.length; i += 100) {
          const { data, error } = await sb.from(T).select("id,data").eq("col", c).in("id", L.slice(i, i + 100));
          if (error) throw fail(error, "불러오기");
          (data || []).forEach(r => out.push(row(r)));
        }
        return out;
      },
      // [web] 2026-12-03 ERR-009 하루 마감 기록용: 그날 것만 서버에서 한 번 받는다. 실패는 오류로(구독처럼 "빈 목록"으로 넘어가지 않음)
      async listWhere(c, field, value) {
        if (!/^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(field) || typeof value !== "string") return (await fetchAll(c)).filter(x => x[field] === value);
        return fetchWhere(c, field, value);
      },
      // [web] 2026-12-03 이미 구독 중인 묶음을 서버에서 다시 받는다(읽을 수 있는 범위가 바뀐 직후 — 예: 야간 파트로 지정됨. DB 규칙 0023)
      refresh(c) { const h = hubs[c]; if (h) loadOne(h); },
      watch(c, fn, onErr) {
        const h = hub(c); h.fns.add(fn); if (onErr) h.errs.add(onErr);
        if (h.ready) setTimeout(() => fn(Array.from(h.map.values())), 0);
        return () => { h.fns.delete(fn); if (onErr) h.errs.delete(onErr); };
      },
      watchWhere(c, field, value, fn, onErr) {
        if (!/^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(field) || typeof value !== "string") return this.watch(c, list => fn(list.filter(x => x[field] === value)), onErr);
        const w = { c, field, value, map: new Map(), alive: true, onErr };
        w.emit = () => { if (w.alive) { try { fn(Array.from(w.map.values())); } catch (e) {} } };
        w.load = loader(w, () => fetchWhere(c, field, value));
        wheres.add(w);
        const stop = () => { w.alive = false; w.gen = (w.gen || 0) + 1; wheres.delete(w); };
        // 서버에서 걸러 받기가 실패하면(예: 필터 미지원) 예전 방식(전체를 받아 화면에서 거르기)으로 바꿔 계속 보이게 한다.
        // 망 끊김(kind net)은 걸러 받기 문제가 아니므로 바꾸지 않고 다음 다시 받기를 기다린다
        let off = null;
        w.fallback = e => { if (off || !w.alive) return; if (e && e.kind === "net") { const k = String(e.message); if (onErr && k !== w.lastErr) onErr(e); w.lastErr = k; return; } stop(); try { console.warn("watchWhere fallback", e && e.message); } catch (x) {} off = backend.watch(c, list => fn(list.filter(x => x[field] === value)), onErr); };
        w.fail = w.fallback; ensure(); if (joined) loadOne(w);
        return () => { stop(); if (off) off(); };
      }
    };
    // 끊긴 채로 저장을 누르면 바로 한 번 다시 붙기를 시도한다(저장 자체는 기다리지 않고 그대로 보냄)
    if (sock) ["add", "set", "update", "merge", "mergeIf", "addOnce", "remove"].forEach(k => { const f = backend[k]; backend[k] = function () { sock.kick(true); return f.apply(this, arguments); }; });
    return backend;
  }

  if (!OPS.Store) throw new Error("store.js를 먼저 불러와야 합니다.");
  const origInit = OPS.Store.init.bind(OPS.Store);
  OPS.Store.init = async function () {
    if (OPS.SB && OPS.Auth) { this.backend = makeSupabaseBackend(OPS.SB); return this.backend.kind; }
    return origInit();
  };
  OPS.Store.makeSupabaseBackend = makeSupabaseBackend;
})(typeof window !== "undefined" ? window : globalThis);
