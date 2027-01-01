/* 야간 검수(na/) 저장 연결 — 나이트 오딧 2차(2026-12-06 대표 승인, DB 규칙 0030)
   원본 화면이 쓰는 저장 창구(dbCap: collection().orderBy().limit().onSnapshot(), doc().get/set/update/delete, add)를 그대로 흉내 낸다.
   - 서버 모음(SERVER)은 OPS 서버 표 na_docs로, 나머지는 원본 그대로 이 기기 저장(makeLocalDb)으로 보낸다.
   - 누가 관리자인지는 서버 로그인으로 정한다(출입 표 opsNA:v1에만 기대지 않음). 서버 규칙(0030)이 마지막 관문이다.
   - OPS와 같은 창의 로그인(sessionStorage "ops-auth-<환경>")을 그대로 쓴다. 새 로그인을 만들지 않는다.
   - 로그인이 없으면: 시험(로컬 주소)은 기기 저장, 운영 주소는 막고 "OPS에서 다시 여세요".
   - 열지 않은 모음(예약번호 · 손님 이름이 들어가는 것)은 이 파일이 서버로 보내지 않는다. */
(function (G) {
  "use strict";
  const ADMIN = new Set(["teamConfig", "staffAttrConfig"]);      // OWNER만(0030)
  const LOUNGE = new Set(["lounge", "loungeReplies"]);           // 프론트 + OWNER(0030)
  const SERVER = new Set([...ADMIN, ...LOUNGE]);
  const T = "na_docs";
  const isLocalHost = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const newId = () => "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const ticket = () => { try { return JSON.parse(localStorage.getItem("opsNA:v1") || "null"); } catch (e) { return null; } };

  // 서버 거절을 한국어로(원본 화면은 e.message를 그대로 보여 준다). code는 원본이 따로 처리하는 값(invalid_argument 등)과 겹치지 않게
  function korErr(e, what) {
    const m = String(e && e.message || e || "");
    let msg;
    if (/row-level security|42501|permission denied/i.test(m + " " + (e && e.code))) msg = "권한이 없습니다(서버 규칙). 이 기록은 " + (what || "관리자") + "만 저장할 수 있습니다.";
    else if (/팀 PIN|ciMap/.test(m)) msg = "팀 PIN은 쓰지 않습니다 — OPS 로그인으로 대신합니다.";
    else if (/Failed to fetch|NetworkError|network/i.test(m)) msg = "인터넷 연결을 확인한 뒤 다시 눌러 주세요(저장되지 않았습니다).";
    else msg = "서버 저장 실패: " + m;
    const err = new Error(msg); err.code = "server_refused"; err.cause = e; return err;
  }

  // ---------- 서버(Supabase) 모음 ----------
  function makeServer(sb, branch, listenHub) {
    const docSnap = (id, d) => ({ id, exists: !!d, data: () => clone(d) });
    const cmp = (a, b) => { const x = a == null ? "" : a, y = b == null ? "" : b; return x < y ? -1 : x > y ? 1 : 0; };
    async function fetchCol(n) {
      const out = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from(T).select("id,data").eq("col", n).range(from, from + 999);
        if (error) throw korErr(error);
        out.push(...data);
        if (data.length < 1000) break;
      }
      return out;
    }
    async function fetchDoc(n, id) {
      const { data, error } = await sb.from(T).select("id,data").eq("col", n).eq("id", id).maybeSingle();
      if (error) throw korErr(error);
      return data ? data.data : undefined;
    }
    const who = n => ADMIN.has(n) ? "관리자(OWNER)" : "프론트 · 관리자";
    async function put(n, id, data) {
      if (n === "teamConfig" && id !== "ciMap") throw korErr(new Error("팀 PIN"));
      const { error } = await sb.from(T).upsert({ branch_id: branch, col: n, id, data: clone(data) }, { onConflict: "branch_id,col,id" });
      if (error) throw korErr(error, who(n));
      listenHub.changed(n);
    }
    function query(n, order, lim) {
      const shape = rows => {
        let arr = rows.slice();
        if (order) arr.sort((p, q) => { const c = cmp(p.data[order.f], q.data[order.f]); return order.dir === "desc" ? -c : c; });
        if (lim) arr = arr.slice(0, lim);
        return { docs: arr.map(r => docSnap(r.id, r.data)) };
      };
      return {
        orderBy(f, dir) { return query(n, { f, dir: dir || "asc" }, lim); },
        limit(k) { return query(n, order, k); },
        async get() { return shape(await fetchCol(n)); },
        onSnapshot(fn, onErr) {
          const run = () => fetchCol(n).then(rows => { try { fn(shape(rows)); } catch (e) { console.warn(e); } }, e => { if (onErr) onErr(e); else console.warn(e); });
          return listenHub.on(n, run);
        },
        async add(data) {
          const id = newId(), d = clone(data);
          if (n === "lounge" || n === "loungeReplies") { const M = G.OPS && G.OPS.NA && G.OPS.NA.mask; if (M && typeof d.text === "string") d.text = M(d.text); }   // 전화 · 카드 · 예약번호 · 표시 붙은 이름 가리기(OPS 야간 기록과 같은 규칙)
          const { error } = await sb.from(T).insert({ branch_id: branch, col: n, id, data: d });
          if (error) throw korErr(error, who(n));
          listenHub.changed(n);
          return { id };
        },
        doc(id) {
          return {
            id,
            async get() { return docSnap(id, await fetchDoc(n, id)); },
            async set(data) { await put(n, id, data); },
            async update(patch) {
              const cur = await fetchDoc(n, id);
              if (!cur) { const e = new Error("문서가 없습니다"); e.code = "not_found"; throw e; }
              await put(n, id, Object.assign(clone(cur), clone(patch)));
            },
            async delete() {
              const { error } = await sb.from(T).delete().eq("col", n).eq("id", id);
              if (error) throw korErr(error, who(n));
              listenHub.changed(n); if (n === "lounge") listenHub.changed("loungeReplies");
            },
            onSnapshot(fn, onErr) {
              const run = () => fetchDoc(n, id).then(d => { try { fn(docSnap(id, d)); } catch (e) { console.warn(e); } }, e => { if (onErr) onErr(e); });
              return listenHub.on(n, run);
            }
          };
        }
      };
    }
    return { collection: n => query(n) };
  }

  // 실시간: 표 하나를 구독하고, 바뀐 모음을 보는 화면만 서버에서 다시 받는다(지운 알림은 기본 키만 오므로 모음 이름으로 고른다)
  function makeHub(sb) {
    const subs = {};   // col -> Set(run)
    let ch = null, timer = {};
    const fire = n => { clearTimeout(timer[n]); timer[n] = setTimeout(() => (subs[n] || new Set()).forEach(r => r()), 120); };
    function ensure() {
      if (ch || !sb.channel) return;
      ch = sb.channel("na:docs").on("postgres_changes", { event: "*", schema: "public", table: T }, p => {
        const c = (p.new && p.new.col) || (p.old && p.old.col); if (c) fire(c); if (c === "lounge") fire("loungeReplies");
      }).subscribe();
    }
    try { document.addEventListener("visibilitychange", () => { if (!document.hidden) Object.keys(subs).forEach(fire); }); } catch (e) {}
    return {
      on(n, run) { ensure(); (subs[n] = subs[n] || new Set()).add(run); run(); return () => subs[n].delete(run); },
      changed: fire
    };
  }

  // ---------- 시작 ----------
  const S = { mode: "pending", owner: null, name: "", sb: null, branch: null };
  let initP = null;
  function block(msg) {
    const put = () => {
      if (document.getElementById("opsNaBlock")) return;
      const d = document.createElement("div");
      d.id = "opsNaBlock";
      d.style.cssText = "position:fixed;inset:0;z-index:2147483001;background:#16171a;color:#eee;display:flex;align-items:center;justify-content:center;padding:24px;font:16px/1.6 system-ui,sans-serif;text-align:center";
      d.innerHTML = '<div><b style="font-size:20px">' + msg + '</b><br>OPS에 로그인한 뒤 메뉴의 "야간 검수"를 같은 창에서 누르세요.<br><a href="../" style="display:inline-block;margin-top:16px;padding:10px 18px;border-radius:10px;background:#c8a27a;color:#111;font-weight:700;text-decoration:none">OPS로 가기</a></div>';
      document.body.appendChild(d);
    };
    if (document.body) put(); else document.addEventListener("DOMContentLoaded", put);
  }
  const LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js", LIB_SRI = "sha384-0w2KAL2YHP6wKOkUDzkCDGgVvfmHnj02DHeQ6XcHOgTfFsGyonKOpShMH1x6nk9o";   // OPS index.html과 같은 판 · 무결성 확인(보안 점검 C1)
  const loadLib = () => new Promise((ok, no) => { const s = document.createElement("script"); s.integrity = LIB_SRI; s.crossOrigin = "anonymous"; s.src = LIB; s.onload = ok; s.onerror = no; document.head.appendChild(s); setTimeout(no, 15000); });
  async function init() {
    const CFG = G.OPS_CONFIG;
    let raw = null;
    try { raw = CFG && sessionStorage.getItem("ops-auth-" + CFG.env); } catch (e) { raw = null; }
    if (raw && CFG && !G.supabase) await loadLib().catch(() => {});   // 로그인이 있을 때만 서버 도구를 받는다(시험판은 받지 않음)
    if (!raw || !G.supabase || !CFG) {
      if (isLocalHost()) { S.mode = "local"; return S; }               // 시험판(local.html): 기기 저장
      S.mode = "nologin"; block("OPS 로그인이 확인되지 않습니다"); return S;
    }
    const sb = G.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "ops-auth-" + CFG.env, storage: sessionStorage } });
    let user = null;
    try { const { data } = await sb.auth.getUser(); user = data && data.user; } catch (e) { user = null; }
    if (!user) { S.mode = "nologin"; block("OPS 로그인이 끝났습니다"); return S; }
    const { data: prof } = await sb.from("profiles").select("role, branch_id, name, active").eq("user_id", user.id).maybeSingle();
    if (!prof || !prof.active) { S.mode = "nologin"; block("야간 검수를 쓸 수 있는 계정이 아닙니다"); return S; }
    if (G.OPS_VIEW && G.OPS_VIEW.on()) { S.mode = "nologin"; block("직원 화면을 보는 중에는 야간 검수를 열지 않습니다"); return S; }   // 636
    S.sb = sb; S.branch = prof.branch_id; S.owner = prof.role === "super_admin"; S.name = prof.name; S.mode = "server";
    // 출입 표의 판이 서버 등급과 다르면(손으로 바꾼 표 · 등급이 바뀐 뒤) 서버 기준으로 고쳐 다시 연다(한 번만)
    const t = ticket(), want = S.owner ? "full" : "staff";
    if (t && t.edition !== want) {
      let again = false; try { again = sessionStorage.getItem("opsNA:fixed") === "1"; } catch (e) {}
      try { localStorage.setItem("opsNA:v1", JSON.stringify(Object.assign({}, t, { edition: want }))); sessionStorage.setItem("opsNA:fixed", "1"); } catch (e) {}
      if (!again) { location.reload(); await new Promise(() => {}); }
    } else { try { sessionStorage.removeItem("opsNA:fixed"); } catch (e) {} }
    return S;
  }

  const NAStore = G.NAStore = {
    SERVER, ADMIN, LOUNGE,
    ready() { return initP || (initP = init().catch(e => { console.warn("[야간 검수 저장 연결]", e); S.mode = isLocalHost() ? "local" : "nologin"; if (S.mode === "nologin") block("OPS 서버에 연결하지 못했습니다"); return S; })); },
    state: S,
    // 관리자(관리자용 판의 관리 기능): 서버 모드는 서버 등급(OWNER), 시험판은 출입 표
    async isAdmin() { await this.ready(); if (S.mode === "server") return S.owner === true; if (S.mode === "local") { const t = ticket(); return !!(t && t.edition === "full"); } return false; },
    // 원본 dbCap을 감싼다: 서버 모음은 서버로, 그 밖은 원래대로 이 기기 저장
    async wrap(localDb, staff) {
      await this.ready();
      if (S.mode === "nologin") return null;
      const local = localDb;
      let srv = null;
      if (S.mode === "server") srv = makeServer(S.sb, S.branch, makeHub(S.sb));
      const guard = G.__naGuard;                                       // 시험판 전용(tools/qa/guard-shim.js): 서버 규칙 흉내
      const onServer = n => SERVER.has(n) && (!staff || LOUNGE.has(n));
      const guarded = (n, q) => {
        if (S.mode !== "local" || typeof guard !== "function" || !SERVER.has(n)) return q;
        const chk = (op, id, data) => guard(op, n, id, data, staff);
        const wrapDoc = (d, id) => Object.assign({}, d, {
          set: async v => { if (n === "teamConfig" && id !== "ciMap") throw korErr(new Error("팀 PIN")); chk("set", id, v); return d.set(v); },
          update: async v => { chk("update", id, v); return d.update(v); },
          delete: async () => { chk("delete", id, null); return d.delete(); }
        });
        const wq = qq => Object.assign({}, qq, {
          orderBy: (f, dir) => wq(qq.orderBy(f, dir)), limit: k => wq(qq.limit(k)),
          add: async v => { chk("add", "(새)", v); return qq.add(v); },
          doc: id => wrapDoc(qq.doc(id), id)
        });
        return wq(q);
      };
      return {
        collection: n => onServer(n) && srv ? srv.collection(n) : guarded(n, local.collection(n)),
        __local: true,                                                  // 개인정보 모음(예약 오류 등)은 아직 기기 저장 → 관리자 "자료 합치기"는 지금처럼 막음
        __srvLounge: S.mode === "server" || S.mode === "local",         // 직원용 판도 팀 라운지를 이 저장 창구로(claude.ai 댓글 대신)
        __mode: S.mode
      };
    }
  };
  NAStore.ready();
})(typeof window !== "undefined" ? window : globalThis);
