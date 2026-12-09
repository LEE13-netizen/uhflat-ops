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
    async function fetchAll(c) {
      const out = []; const N = 1000;
      for (let from = 0; ; from += N) {
        const { data, error } = await sb.from(T).select("id,data").eq("col", c).range(from, from + N - 1);
        if (error) throw fail(error, "불러오기");
        out.push(...data.map(row));
        if (data.length < N) break;
      }
      return out;
    }
    // [web] 한 값으로 걸러 서버에서 한 번 받기(구독 없음). 실패하면 오류를 낸다(빈 목록으로 바꾸지 않는다)
    async function fetchWhere(c, field, value) {
      const out = []; const N = 1000;
      for (let from = 0; ; from += N) {
        const { data, error } = await sb.from(T).select("id,data").eq("col", c).eq("data->>" + field, value).range(from, from + N - 1);
        if (error) throw fail(error, "불러오기");
        out.push(...data.map(row));
        if (data.length < N) break;
      }
      return out;
    }
    // 같은 모음을 여러 화면이 지켜보면 구독 하나를 나눠 쓴다
    const hubs = {};
    // 연결 상태(상단 점 표시용): 모든 구독이 SUBSCRIBED면 ok, 하나라도 끊기면 down
    const chState = {};
    OPS.Conn = { state: "connecting" };
    const connUpdate = (c, s) => {
      chState[c] = s;
      const v = Object.values(chState);
      const next = v.some(x => x === "CHANNEL_ERROR" || x === "TIMED_OUT" || x === "CLOSED") ? "down" : v.every(x => x === "SUBSCRIBED") ? "ok" : "connecting";
      if (next !== OPS.Conn.state) { OPS.Conn.state = next; try { dispatchEvent(new Event("ops-conn")); } catch (e) {} }
    };
    // 삭제 알림: Supabase는 DELETE 알림에 필터(col=eq.…)를 걸 수 없어 모음별 구독으로는 오지 않는다.
    // 필터 없는 삭제 전용 구독 하나를 두고, 알림의 기본키(col, id)로 해당 모음에서 뺀다.
    // (RLS가 켜진 표는 삭제 알림에 기본키만 담기는데, 이 표의 기본키가 col+id라 충분하다)
    let delCh = null;
    function watchDeletes() {
      if (delCh) return;
      delCh = sb.channel("ops:_del")
        .on("postgres_changes", { event: "DELETE", schema: "public", table: T }, p => {
          const o = p.old || {}; const h = hubs[o.col];
          if (h && o.id != null && h.map.delete(o.id)) h.emit();
        })
        .subscribe(s => connUpdate("_del", s));
    }
    // 화면을 5분 넘게 가려 두었다가(휴대폰 잠금·다른 탭) 돌아오면 놓친 변경을 다시 불러온다
    let hiddenAt = 0;
    try {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) { hiddenAt = Date.now(); return; }
        if (hiddenAt && Date.now() - hiddenAt > 5 * 60e3) { Object.values(hubs).forEach(h => h.load()); wheres.forEach(w => w.load().catch(() => {})); }
        hiddenAt = 0;
      });
    } catch (e) {}
    function hub(c) {
      if (hubs[c]) return hubs[c];
      watchDeletes();
      const h = hubs[c] = { map: new Map(), fns: new Set(), ready: false, errs: new Set() };
      const emit = () => { const list = Array.from(h.map.values()); h.fns.forEach(fn => { try { fn(list); } catch (e) {} }); };
      h.emit = emit;
      const load = h.load = () => fetchAll(c).then(list => { h.map = new Map(list.map(x => [x.id, x])); h.ready = true; emit(); }).catch(e => h.errs.forEach(f => f(e)));
      h.ch = sb.channel("ops:" + c)
        .on("postgres_changes", { event: "*", schema: "public", table: T, filter: "col=eq." + c }, p => {
          if (p.eventType === "DELETE") { const id = p.old && p.old.id; if (id) h.map.delete(id); }
          else if (p.new) h.map.set(p.new.id, row(p.new));
          emit();
        })
        .subscribe(s => { connUpdate(c, s); if (s === "SUBSCRIBED") load(); if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") h.errs.forEach(f => f(new Error("실시간 연결이 끊겼습니다(" + (RT[s] || "연결 오류") + ")"))); });
      return h;
    }
    // 내 저장은 실시간 알림을 기다리지 않고 화면에 바로 반영
    // [web] 한 값으로 걸러 보는 구독(예: 청소 기록의 날짜). 서버에서 그 값만 내려받아, 기록이 몇 달 쌓여도 첫 화면이 느려지지 않는다
    const wheres = new Set;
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
      if (h) { if (v == null) h.map.delete(id); else h.map.set(id, Object.assign({ id }, v)); h.emit(); }
      wheres.forEach(w => { if (w.c !== c) return; if (v != null && v[w.field] === w.value) { w.map.set(id, Object.assign({ id }, v)); w.emit(); } else if (w.map.delete(id)) w.emit(); });
    };
    const lost = [];   // 응답을 못 받은 새 기록(들어갔는지 모름) — add 참고
    const sig = d => { try { return JSON.stringify(d, (k, v) => typeof v === "number" && v >= 1e12 ? 0 : v); } catch (e) { return ""; } };   // 시각(ms)은 다시 누를 때마다 달라지므로 빼고 비교
    const backend = {
      kind: "db",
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
        const key = c + "|" + field + "=" + value;
        const w = { c, field, value, map: new Map(), alive: true };
        w.emit = () => { if (w.alive) { try { fn(Array.from(w.map.values())); } catch (e) {} } };
        w.load = async () => { const out = await fetchWhere(c, field, value); w.map = new Map(out.map(x => [x.id, x])); w.emit(); };
        w.ch = sb.channel("ops:" + key + ":" + Math.random().toString(36).slice(2, 8))
          .on("postgres_changes", { event: "*", schema: "public", table: T, filter: "col=eq." + c }, p => {
            if (p.eventType === "DELETE") { const id = p.old && p.old.id; if (id && w.map.delete(id)) w.emit(); return; }
            if (!p.new) return;
            const x = row(p.new);
            if (x[field] === value) { w.map.set(x.id, x); w.emit(); } else if (w.map.delete(x.id)) w.emit();
          })
          .subscribe(s => { connUpdate(key, s); if (s === "SUBSCRIBED") w.load().catch(fallback); if ((s === "CHANNEL_ERROR" || s === "TIMED_OUT") && onErr) onErr(new Error("실시간 연결이 끊겼습니다(" + (RT[s] || "연결 오류") + ")")); });
        wheres.add(w);
        const stop = () => { w.alive = false; wheres.delete(w); delete chState[key]; try { sb.removeChannel(w.ch); } catch (e) {} };
        // 서버에서 걸러 받기가 실패하면(예: 필터 미지원) 예전 방식(전체를 받아 화면에서 거르기)으로 바꿔 계속 보이게 한다
        let off = null;
        function fallback(e) { if (off) return; stop(); try { console.warn("watchWhere fallback", e && e.message); } catch (x) {} off = backend.watch(c, list => fn(list.filter(x => x[field] === value)), onErr); }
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
