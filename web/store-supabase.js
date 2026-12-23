/* 웹 전용: 저장소를 Supabase로 바꾼다. 아티팩트의 store.js는 그대로 두고, 그 뒤에 불러와 init만 감싼다.
   표 하나(ops_docs: col, id, data)에 모든 모음을 담고, 실시간은 Supabase Realtime 구독. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};

  function makeSupabaseBackend(sb) {
    const T = "ops_docs";
    const newId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const row = r => Object.assign({ id: r.id }, r.data || {});
    // [web] 2026-12-07 ERR-050: 영어 원문 대신 한국어 안내(원문은 err.raw · 콘솔). 문장은 js/store.js OPS.saveErr 한 곳에서 만든다
    const fail = (e, what) => OPS.saveErr({ message: String(e && e.message || e), code: e && e.code }, what);
    const RT = { CHANNEL_ERROR: "연결 오류", TIMED_OUT: "시간 초과" };
    let maxAt = 0; const seenAt = t => { const v = Date.parse(t); if (v > maxAt) maxAt = v; };   // 받은 줄 중 가장 늦은 서버 시각(바뀐 줄만 받기의 시작점)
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
    //   system ok가 오면 다시 받기(①), system error · 끊김이면 잠시 뒤 새로 구독(②), 받는 도중 온 알림은 받기가 끝난 뒤 다시 얹는다.
    //   안전망(화면이 보이는 동안): 1분마다(문제 있을 때 20초마다) "그 뒤 바뀐 줄"만 한 번에 받기(updated_at — 서버가 저장 때 채움),
    //   10분마다 · 1분 넘게 가렸다 돌아올 때 · 망이 돌아올 때 전체 다시 받기(지운 줄까지 맞춤).
    const RE = { delta: 60e3, deltaBad: 20e3, full: 600e3, hiddenMin: 60e3, slack: 120e3, deltaMax: 500, retry: [5e3, 10e3, 20e3, 40e3, 60e3] };
    let ch = null, joined = false, pgOk = false, tries = 0, retryT = null, lastLoad = 0, lastDelta = 0, deltaBusy = false;
    // 바뀐 줄만 받기: 서버 시각(updated_at) 기준. 마지막으로 본 시각보다 2분 앞부터(늦게 끝난 저장 · 기기 시계 차이 대비) 다시 본다
    async function delta() {
      if (deltaBusy) return; if (!maxAt) { loadAll(); return; }   // 아직 서버 시각을 하나도 못 봄(빈 모음뿐) → 전체 받기(기기 시계는 믿지 않음)
      deltaBusy = true; lastDelta = Date.now();
      try {
        const { data, error } = await sb.from(T).select("col,id,data,updated_at").gte("updated_at", new Date(maxAt - RE.slack).toISOString()).order("updated_at", { ascending: true }).limit(RE.deltaMax);
        if (error || !Array.isArray(data)) return;
        if (data.length >= RE.deltaMax) { loadAll(); return; }   // 너무 많이 바뀜 → 전체 다시 받기
        data.forEach(r => { seenAt(r.updated_at); const c = r.col; if (!hubs[c] && ![...wheres].some(w => w.c === c)) return; const cur = cached(c, r.id), v = row(r);
          if (cur && JSON.stringify(cur) === JSON.stringify(v)) return;   // 이미 같은 것
          onChange({ eventType: "UPDATE", new: r }); });
      } catch (e) {} finally { deltaBusy = false; }
    }
    const visible = () => { try { return !document.hidden; } catch (e) { return true; } };
    // 받기 도중에 온 알림 · 내 저장은 받기가 끝난 뒤 다시 얹는다(받은 목록이 그보다 옛것일 수 있어서)
    const put = (m, id, v) => { if (v == null) m.delete(id); else m.set(id, v); };
    function loader(t, fetch) {
      return () => { const g = t.gen = (t.gen || 0) + 1; t.buf = [];
        return fetch().then(list => { if (g !== t.gen) return; const m = new Map(list.map(x => [x.id, x])); (t.buf || []).forEach(([id, v]) => put(m, id, v)); t.buf = null; t.map = m; t.ready = true; t.emit(); },
          e => { if (g === t.gen) t.buf = null; throw e; }); };
    }
    const feed = (t, id, v) => { put(t.map, id, v); if (t.buf) t.buf.push([id, v]); };
    function loadAll() {
      lastLoad = lastDelta = Date.now();
      Object.values(hubs).forEach(h => h.load());
      wheres.forEach(w => w.load().catch(w.fallback));
    }
    function onChange(p) {
      const n = p && p.new && p.new.id != null ? p.new : null, o = (p && p.old) || {};
      const c = n ? n.col : o.col, id = n ? n.id : o.id;
      if (c == null || id == null) return;
      const v = p.eventType === "DELETE" || !n ? null : row(n);
      const h = hubs[c]; if (h) { feed(h, id, v); h.emit(); }
      wheres.forEach(w => { if (w.c !== c) return;
        if (v && v[w.field] === w.value) { feed(w, id, v); w.emit(); } else if (w.map.has(id) || w.buf) { feed(w, id, null); w.emit(); } });
    }
    const tellErr = e => { Object.values(hubs).forEach(h => h.errs.forEach(f => f(e))); wheres.forEach(w => w.onErr && w.onErr(e)); };
    function retryLater() {
      if (retryT) return;
      const d = RE.retry[Math.min(tries, RE.retry.length - 1)] * (0.75 + Math.random() * 0.5); tries++;   // 여러 화면이 한꺼번에 다시 붙지 않게 흩뜨림
      retryT = setTimeout(() => { retryT = null; open(); }, d);
    }
    function open() {
      if (ch) { const old = ch; ch = null; try { sb.removeChannel(old); } catch (e) {} }
      joined = false; pgOk = false; setConn("connecting");
      const me = sb.channel("ops:docs:" + Math.random().toString(36).slice(2, 8));
      ch = me;
      // system 알림(서버의 DB 변경 구독 결과). 가짜 클라이언트가 모든 알림을 여기로 보내도 무시되게 모양을 본다
      me.on("system", {}, p => {
        if (ch !== me || !p || p.eventType || !p.status) return;
        if (p.extension && p.extension !== "postgres_changes") return;
        if (p.status === "ok") { pgOk = true; tries = 0; setConn("ok"); loadAll(); }   // ① 이제부터 빠짐없이 온다 → 그 사이 것까지 다시 받기
        else { pgOk = false; setConn("down"); try { console.warn("realtime system", p.status, p.message); } catch (e) {} retryLater(); }   // ②
      });
      me.on("postgres_changes", { event: "*", schema: "public", table: T }, p => { if (ch === me) onChange(p); });
      me.subscribe(s => {
        if (ch !== me) return;
        if (s === "SUBSCRIBED") { joined = true; if (!pgOk) setConn("ok"); loadAll(); return; }   // 첫 화면을 빨리 보이려고 바로 한 번 받는다(① 때문에 system ok 때 또 받음)
        if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          joined = false; pgOk = false; setConn("down");
          if (s !== "CLOSED") tellErr(new Error("실시간 연결이 끊겼습니다(" + (RT[s] || "연결 오류") + ")"));
          retryLater();
        }
      });
    }
    const ensure = () => { if (!ch && !retryT) open(); };
    function tick() {
      if ((!ch && !retryT) || !visible()) return;
      const now = Date.now();
      if (now - lastLoad >= RE.full) loadAll();
      else if (now - lastDelta >= (joined && pgOk ? RE.delta : RE.deltaBad)) return delta();
    }
    // 안전망: 실시간이 끊기거나 놓쳐도 일정 간격 · 화면이 다시 보일 때 다시 받는다
    let hiddenAt = 0;
    try {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) { hiddenAt = Date.now(); return; }
        if (hiddenAt && Date.now() - hiddenAt > RE.hiddenMin) loadAll();
        hiddenAt = 0;
      });
      addEventListener("online", () => { if (ch || retryT) loadAll(); });
      const iv = setInterval(tick, 5e3);
      if (iv && iv.unref) iv.unref();   // 시험(node)이 끝나지 않는 것을 막음
    } catch (e) {}
    function hub(c) {
      if (hubs[c]) return hubs[c];
      const h = hubs[c] = { map: new Map(), fns: new Set(), ready: false, errs: new Set() };
      h.emit = () => { const list = Array.from(h.map.values()); h.fns.forEach(fn => { try { fn(list); } catch (e) {} }); };
      const ld = loader(h, () => fetchAll(c));
      // 같은 오류를 정해진 간격마다 되풀이해 띄우지 않는다(다시 받기가 성공하면 다시 알릴 수 있음)
      h.load = () => ld().then(() => { h.lastErr = ""; }, e => { const k = String(e && e.message || e); if (k === h.lastErr) return; h.lastErr = k; h.errs.forEach(f => f(e)); });
      ensure(); if (joined) h.load();   // 구독이 이미 열려 있으면 바로 받기(아니면 SUBSCRIBED 때 받음)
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
      const h = hubs[c];
      if (h) { feed(h, id, v == null ? null : Object.assign({ id }, v)); h.emit(); }
      wheres.forEach(w => { if (w.c !== c) return; if (v != null && v[w.field] === w.value) { feed(w, id, Object.assign({ id }, v)); w.emit(); } else if (w.map.has(id) || w.buf) { feed(w, id, null); w.emit(); } });
    };
    const lost = [];   // 응답을 못 받은 새 기록(들어갔는지 모름) — add 참고
    const sig = d => { try { return JSON.stringify(d, (k, v) => typeof v === "number" && v >= 1e12 ? 0 : v); } catch (e) { return ""; } };   // 시각(ms)은 다시 누를 때마다 달라지므로 빼고 비교
    const backend = {
      kind: "db",
      _rt: { RE, tick, state: () => ({ joined, pgOk, tries, retrying: !!retryT, chan: ch && (ch.topic || ch.name) }) },   // 시험(tools/qa/hub-rt-test.js)용
      // [web] 2026-12-07 ERR-050 두 번 저장 막기: 새 기록을 보냈는데 응답을 못 받으면(연결 끊김) 서버에 들어갔는지 알 수 없다.
      //   같은 내용을 다시 보내기 전에 그 id가 서버에 있는지 한 번 읽어, 있으면 새로 만들지 않고 그 기록을 쓴다(10분 안 · 시각 칸은 빼고 비교).
      //   읽지 못하면(권한 · 연결) 예전처럼 새로 만든다.
      async add(c, data) {
        const s = sig(data), now = Date.now();
        for (const x of lost.filter(x => x.c === c && x.s === s && now - x.at < 600e3)) {
          let hit = null; try { const r = await sb.from(T).select("id,data").eq("col", c).eq("id", x.id).maybeSingle(); hit = r && !r.error ? r.data : null; } catch (e) {}
          if (hit) { lost.splice(lost.indexOf(x), 1); local(c, x.id, hit.data || data); return x.id; }
        }
        const id = newId(); const { error } = await sb.from(T).insert({ col: c, id, data });
        if (error) { const f = fail(error); if (f.kind === "net") { lost.push({ c, s, id, at: now }); if (lost.length > 30) lost.shift(); } throw f; }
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
      refresh(c) { const h = hubs[c]; if (h && h.load) h.load(); },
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
        ensure(); if (joined) w.load().catch(w.fallback);
        return () => { stop(); if (off) off(); };
      }
    };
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
