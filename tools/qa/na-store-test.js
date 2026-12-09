// 야간 검수 저장 연결(na/na-store.js) 시험 — 나이트 오딧 2차(DB 규칙 0030)
//   가짜 서버(Supabase 흉내)로 확인한다: 어느 모음이 서버로 가고 어느 모음이 기기에 남는지 · 판(관리자용/직원용)을 서버 등급으로 고치는지 ·
//   로그인이 없을 때 막는지 · 팀 PIN 거절 · 서버 거절을 한국어로 · 라운지 글 가리기 · 실시간 다시 받기
//   실제 서버 규칙(RLS)은 시험 DB에서 tools/qa/sql/0030-na-docs-grade-test.sql로 따로 확인한다.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = process.argv[2] || path.join(__dirname, "..", "..");
const SRC = fs.readFileSync(path.join(ROOT, "na/na-store.js"), "utf8");
const NAU = fs.readFileSync(path.join(ROOT, "js/naudit.js"), "utf8");
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${id}${note ? " — " + note : ""}`); };
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

function fakeSupabase(opt) {
  const rows = new Map(); const calls = []; let onEvt = null;
  const key = (c, id) => c + "/" + id;
  function q(t) {
    const f = {}; let op = "select", payload = null, single = false, from = 0, to = 1e9;
    const run = async () => {
      calls.push({ op, t, f: Object.assign({}, f), payload });
      if (opt.deny && opt.deny(op, f.col || (payload && payload.col))) return { data: null, error: { message: "new row violates row-level security policy for table \"na_docs\"", code: "42501" } };
      if (op === "select") {
        const list = [...rows.values()].filter(r => (!f.col || r.col === f.col) && (!f.id || r.id === f.id)).slice(from, to + 1).map(r => ({ id: r.id, data: JSON.parse(JSON.stringify(r.data)) }));
        return { data: single ? (list[0] || null) : list, error: null };
      }
      if (op === "upsert" || op === "insert") { rows.set(key(payload.col, payload.id), payload); if (onEvt) onEvt({ new: payload }); return { data: null, error: null }; }
      if (op === "delete") { const r = rows.get(key(f.col, f.id)); rows.delete(key(f.col, f.id)); if (onEvt && r) onEvt({ old: { col: f.col, id: f.id } }); return { data: null, error: null }; }
    };
    const b = {
      select() { op = op === "select" ? "select" : op; return b; },
      eq(k, v) { f[k] = v; return b; },
      range(a, z) { from = a; to = z; return b; },
      maybeSingle() { single = true; return run(); },
      upsert(p) { op = "upsert"; payload = p; return run(); },
      insert(p) { op = "insert"; payload = p; return run(); },
      delete() { op = "delete"; return b; },
      then(ok, no) { return run().then(ok, no); }
    };
    return b;
  }
  const sb = {
    auth: { getUser: async () => ({ data: { user: opt.user || null } }) },
    from(t) {
      if (t === "profiles") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opt.profile || null }) }) }) };
      return q(t);
    },
    channel() { const ch = { on(_e, _f, fn) { onEvt = fn; return ch; }, subscribe() { return ch; } }; return ch; }
  };
  return { sb, rows, calls };
}

function env(o) {
  const ls = new Map(Object.entries(o.local || {})), ss = new Map(Object.entries(o.session || {}));
  const store = m => ({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) });
  const body = { kids: [], appendChild(n) { this.kids.push(n); } };
  let reloaded = 0;
  const fake = o.fake;
  const w = {
    location: { hostname: o.host || "lee13-netizen.github.io", reload() { reloaded++; } },
    localStorage: store(ls), sessionStorage: store(ss),
    document: { body, head: { appendChild() {} }, createElement: () => ({ style: {} }), getElementById: id => body.kids.find(k => k.id === id) || null, addEventListener() {} },
    OPS_CONFIG: { env: "prod", supabaseUrl: "https://x.supabase.co", supabaseKey: "k" },
    supabase: fake ? { createClient: () => fake.sb } : undefined,
    console, setTimeout, clearTimeout, JSON, Promise, Date, Math, Set, Map, Object, Array, String, Error, RegExp, Number
  };
  w.window = w; w.globalThis = w;
  const ctx = vm.createContext(w);
  vm.runInContext(NAU, ctx);
  vm.runInContext(SRC, ctx);
  return { w, ls, ss, body, reloads: () => reloaded };
}
function makeLocal() {   // 원본 makeLocalDb 대신: 어느 모음이 기기로 갔는지만 센다
  const used = [];
  const q = n => ({ orderBy: () => q(n), limit: () => q(n), get: async () => ({ docs: [] }), onSnapshot: () => () => {}, add: async () => { used.push("add:" + n); return { id: "L1" }; }, doc: id => ({ get: async () => ({ exists: false, data: () => undefined }), set: async () => used.push("set:" + n + "/" + id), update: async () => used.push("upd:" + n), delete: async () => used.push("del:" + n), onSnapshot: () => () => {} }) });
  return { db: { collection: q, __local: true }, used };
}
const SESSION = { "ops-auth-prod": "{\"access_token\":\"x\"}" };
const tk = ed => ({ "opsNA:v1": JSON.stringify({ edition: ed, name: "x", exp: Date.now() + 1e6 }) });

(async () => {
  // 1) OWNER(관리자용): 관리자 모음 · 라운지 = 서버, 개인정보 모음 = 기기
  {
    const fake = fakeSupabase({ user: { id: "u-own" }, profile: { role: "super_admin", branch_id: "SEOCHO", name: "관리자", active: true } });
    const E = env({ fake, session: SESSION, local: tk("full") });
    const L = makeLocal(); const db = await E.w.NAStore.wrap(L.db, false);
    await db.collection("teamConfig").doc("ciMap").set({ map: { a: 1 } });
    await db.collection("staffAttrConfig").doc("aliases").set({ map: {} });
    await db.collection("lounge").add({ cat: "일반", text: "공지" });
    await db.collection("reservationErrors").add({ content: "예약번호 1234567890" });
    await db.collection("nightComplaints").add({ content: "x" });
    await db.collection("monthLocks").doc("2026-11").set({ lockedAt: 1 });
    const srvCols = [...fake.rows.values()].map(r => r.col).sort().join(",");
    rec("OWNER: 팀 칸 맞춤 · 기입자 연결표 · 라운지 = 서버", srvCols === "lounge,staffAttrConfig,teamConfig", srvCols);
    rec("OWNER: 예약 오류 · 컴플레인 · 월 마감 = 기기(서버로 안 감)", L.used.join(",") === "add:reservationErrors,add:nightComplaints,set:monthLocks/2026-11", L.used.join(","));
    rec("OWNER: 서버에 지점을 실어 보냄 · 판 그대로(다시 열지 않음)", [...fake.rows.values()].every(r => r.branch_id === "SEOCHO") && E.reloads() === 0, "");
    rec("OWNER: 관리자 확인 = 서버 등급", (await E.w.NAStore.isAdmin()) === true, "");
    rec("개인정보 모음은 자료 합치기 막음 표시 유지(__local)", db.__local === true && db.__srvLounge === true, "");
    // 팀 PIN 거절
    let e1 = null; try { await db.collection("teamConfig").doc("pin").set({ salt: "s", hash: "h" }); } catch (e) { e1 = e; }
    rec("팀 PIN 저장 거절(OPS 로그인으로 대신)", e1 && /팀 PIN은 쓰지 않습니다/.test(e1.message) && !fake.rows.has("teamConfig/pin"), e1 && e1.message);
    // 정렬 · 개수 · 실시간 다시 받기
    await db.collection("lounge").add({ cat: "일반", text: "둘째" });
    const seen = [];
    db.collection("lounge").orderBy("at", "desc").limit(5).onSnapshot(s => seen.push(s.docs.length));
    await tick(30);
    await db.collection("lounge").add({ cat: "일반", text: "셋째" });
    await tick(300);
    rec("라운지 구독: 처음 2건 → 새 글 뒤 3건(실시간 다시 받기)", seen[0] === 2 && seen[seen.length - 1] === 3, seen.join("→"));
    // 가리기
    await db.collection("lounge").add({ cat: "일반", text: "손님 연락처 010-1234-5678 예약번호: ABC12345678" });
    const masked = [...fake.rows.values()].find(r => /손님 연락처/.test(r.data.text));
    rec("라운지 글: 전화번호 · 예약번호 가림(저장 전 기기에서)", masked && !/1234-5678/.test(masked.data.text) && !/ABC1234/.test(masked.data.text), masked && masked.data.text);
  }
  // 2) 프론트 일반(직원용): 라운지만 서버, 관리자 모음은 기기 · 서버 거절은 한국어
  {
    const fake = fakeSupabase({ user: { id: "u-fo" }, profile: { role: "staff", branch_id: "SEOCHO", name: "프론트", active: true }, deny: (op, col) => op !== "select" && (col === "teamConfig" || col === "staffAttrConfig") });
    const E = env({ fake, session: SESSION, local: tk("staff") });
    const L = makeLocal(); const db = await E.w.NAStore.wrap(L.db, true);
    await db.collection("lounge").add({ cat: "일반", text: "직원 글" });
    await db.collection("teamConfig").doc("ciMap").set({ map: {} });
    rec("직원용: 라운지 = 서버 · 관리자 모음 = 기기(서버로 안 보냄)", [...fake.rows.values()].map(r => r.col).join(",") === "lounge" && L.used.includes("set:teamConfig/ciMap"), "");
    rec("직원용: 관리자 확인 = 아님", (await E.w.NAStore.isAdmin()) === false, "");
    // 관리자용 판 연결로 서버 관리자 모음에 쓰면(표를 바꾼 경우) 서버가 거절 → 한국어
    const db2 = await E.w.NAStore.wrap(makeLocal().db, false);
    let e2 = null; try { await db2.collection("teamConfig").doc("ciMap").set({ map: {} }); } catch (e) { e2 = e; }
    rec("서버 거절(RLS) → 한국어 안내", e2 && /권한이 없습니다/.test(e2.message) && e2.code === "server_refused", e2 && e2.message);
  }
  // 3) 출입 표를 "관리자용"으로 바꾼 일반 직원 → 서버 등급(직원용)으로 표를 고치고 다시 엶
  {
    const fake = fakeSupabase({ user: { id: "u-fo" }, profile: { role: "staff", branch_id: "SEOCHO", name: "프론트", active: true } });
    const E = env({ fake, session: SESSION, local: tk("full") });
    E.w.NAStore.ready(); await tick(30);
    const t = JSON.parse(E.ls.get("opsNA:v1"));
    rec("바꾼 출입 표: 서버 등급으로 고침(관리자용 → 직원용) · 다시 열기 1번", t.edition === "staff" && E.reloads() === 1, `edition=${t.edition} reload=${E.reloads()}`);
  }
  // 4) 운영 주소에서 로그인(세션)이 없음 → 막음, 저장 창구 없음
  {
    const E = env({ session: {}, local: tk("full") });
    const db = await E.w.NAStore.wrap(makeLocal().db, false);
    rec("운영 주소 · 로그인 없음: 막고 저장 안 함", db === null && E.w.NAStore.state.mode === "nologin" && !!E.body.kids.find(k => k.id === "opsNaBlock"), E.w.NAStore.state.mode);
    rec("로그인 없음: 관리자 아님", (await E.w.NAStore.isAdmin()) === false, "");
  }
  // 5) 세션 만료(세션 값은 있으나 서버가 사용자 없음) → 막음
  {
    const fake = fakeSupabase({ user: null });
    const E = env({ fake, session: SESSION, local: tk("staff") });
    const db = await E.w.NAStore.wrap(makeLocal().db, true);
    rec("로그인이 끝난 세션: 막음", db === null && E.w.NAStore.state.mode === "nologin", "");
  }
  // 6) 시험판(로컬 주소) · 로그인 없음 → 기기 저장(지금 시험 그대로) + 서버 규칙 흉내
  {
    const E = env({ host: "127.0.0.1", session: {}, local: tk("staff") });
    const viol = [];
    E.w.__naGuard = (op, c, id, d, staff) => { if ((c === "teamConfig" || c === "staffAttrConfig") && staff) { viol.push(c); throw new Error("규칙"); } };
    const L = makeLocal(); const db = await E.w.NAStore.wrap(L.db, true);
    await db.collection("lounge").add({ text: "x" });
    let e3 = null; try { await db.collection("teamConfig").doc("ciMap").set({}); } catch (e) { e3 = e; }
    rec("시험판: 기기 저장 · 직원용 관리자 모음 쓰기는 규칙 흉내가 막음", E.w.NAStore.state.mode === "local" && L.used.includes("add:lounge") && e3 && viol.length === 1, E.w.NAStore.state.mode);
  }
  const f = R.filter(x => !x).length;
  console.log(f ? `SOME FAIL ${f}` : "ALL PASS");
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
