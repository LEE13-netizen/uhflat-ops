/* 저장소 창구. 화면과 엔진은 이 창구만 쓴다.
   공유 DB가 열리면 공유 DB, 아니면 이 기기 저장(localStorage)으로 동작한다.
   나중에 외부 서버로 바꿀 때도 이 파일만 고친다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};

  function makeLocalBackend(storage) {
    const KEY = c => "opsFrame:v1:" + c;
    const cache = {};
    const listeners = {};
    const load = c => {
      if (!cache[c]) {
        let o = {};
        try { o = JSON.parse(storage.getItem(KEY(c)) || "{}") || {}; } catch (e) { o = {}; }
        cache[c] = o;
      }
      return cache[c];
    };
    const persist = c => {
      try { storage.setItem(KEY(c), JSON.stringify(cache[c] || {})); }
      catch (e) { throw new Error("이 기기의 저장 공간이 부족합니다."); }
    };
    const list = c => Object.keys(load(c)).map(id => Object.assign({ id }, load(c)[id]));
    const emit = c => (listeners[c] || new Set()).forEach(fn => { try { fn(list(c)); } catch (e) {} });
    const newId = () => "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return {
      kind: "local",
      async add(c, data) { const id = newId(); load(c)[id] = JSON.parse(JSON.stringify(data)); persist(c); emit(c); return id; },
      async set(c, id, data) { load(c)[id] = JSON.parse(JSON.stringify(data)); persist(c); emit(c); },
      async update(c, id, patch) {
        const cur = load(c)[id];
        if (!cur) throw new Error("기록을 찾지 못했습니다: " + id);
        load(c)[id] = Object.assign({}, cur, JSON.parse(JSON.stringify(patch))); persist(c); emit(c);
      },
      // 바꾼 칸만 합치기(없으면 만들기). log는 새 기록을 앞에 덧붙인다 — 서버 함수 ops_merge와 같은 규칙
      async merge(c, id, patch) {
        const cur = load(c)[id] || {}, p = JSON.parse(JSON.stringify(patch));
        if (Array.isArray(p.log)) p.log = p.log.concat(cur.log || []).slice(0, 20);
        load(c)[id] = Object.assign({}, cur, p); persist(c); emit(c);
      },
      // [web] 동시 누름 방어(서버 함수 ops_merge_if와 같은 규칙): expect의 칸이 지금 값과 같을 때만(없는 칸 = null)
      async mergeIf(c, id, patch, expect) {
        const cur = load(c)[id] || {}, eq = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
        if (Object.keys(expect || {}).some(k => !eq(cur[k], expect[k]))) return false;
        await this.merge(c, id, patch); return true;
      },
      async addOnce(c, id, data) { if (load(c)[id]) return false; await this.set(c, id, data); return true; },
      async get(c, id) { const v = load(c)[id]; return v ? Object.assign({ id }, v) : null; },
      async remove(c, id) { delete load(c)[id]; persist(c); emit(c); },
      async all(c) { return list(c); },
      watch(c, fn) {
        (listeners[c] = listeners[c] || new Set()).add(fn);
        setTimeout(() => fn(list(c)), 0);
        return () => listeners[c].delete(fn);
      },
      watchWhere(c, field, value, fn) { return this.watch(c, list => fn(list.filter(x => x[field] === value))); },
      async listWhere(c, field, value) { return list(c).filter(x => x[field] === value); },
      _reload(c) { delete cache[c]; emit(c); }
    };
  }

  function makeDbBackend(db) {
    const col = c => db.collection(c);
    return {
      kind: "db",
      async add(c, data) { const ref = await col(c).add(data); return ref.id; },
      async set(c, id, data) { await col(c).doc(id).set(data); },
      async update(c, id, patch) { await col(c).doc(id).update(patch); },
      async remove(c, id) { await col(c).doc(id).delete(); },
      async get(c, id) {
        const s = await col(c).doc(id).get();
        return s && s.exists ? Object.assign({ id: s.id || id }, s.data()) : null;
      },
      async all(c) {
        const s = await col(c).get();
        return s.docs.map(d => Object.assign({ id: d.id }, d.data()));
      },
      watchWhere(c, field, value, fn, onErr) {
        return col(c).where(field, "==", value).onSnapshot(
          s => fn(s.docs.map(d => Object.assign({ id: d.id }, d.data()))),
          e => { if (onErr) onErr(e); }
        );
      },
      watch(c, fn, onErr) {
        return col(c).onSnapshot(
          s => fn(s.docs.map(d => Object.assign({ id: d.id }, d.data()))),
          e => { if (onErr) onErr(e); }
        );
      }
    };
  }

  // [web] 2026-12-07 ERR-050 저장 실패 안내: 서버 · 브라우저의 영어 원문("Failed to fetch" 등)을 화면에 내지 않는다.
  //   원문은 err.raw와 콘솔에만 남긴다. 문장 틀 = 무엇이 안 됐는지 + 왜(아는 만큼) + 지금 할 일 (docs/디자인-기준.md 5-8)
  //   kind: net(연결 끊김) · login(로그인 끝남) · perm(권한 없음) · etc(그 밖). retry = 다시 보내면 될 수 있는 것(net · etc)
  //   이미 한국어인 문장(업무 규칙 안내 · 서버가 한국어로 돌려준 거절)은 그대로 둔다.
  const HEAD = { "저장": "저장하지 못했습니다", "삭제": "지우지 못했습니다", "불러오기": "불러오지 못했습니다" };
  const WHY = {
    net: "인터넷이 끊겼습니다. 연결을 확인한 뒤 다시 보내 주세요.",
    login: "로그인이 끝났습니다. 다시 로그인한 뒤 눌러 주세요.",
    perm: "이 계정에는 권한이 없습니다. 부서장에게 확인해 주세요.",
    etc: "서버에서 오류가 났습니다. 잠시 뒤 다시 보내 주세요. 계속되면 관리자에게 알려 주세요."
  };
  OPS.saveErr = function (e, what) {
    if (e && e.ko) return e;
    const raw = String((e && e.message) || e || ""), code = String((e && e.code) || ""), all = code + " " + raw, w = what || "저장";
    const plain = () => { if (e instanceof Error) return e; const x = new Error(w + " 실패: " + raw); x.code = e && e.code; return x; };
    if (/PGRST202|Could not find the function/i.test(all)) return plain();   // "서버 함수 없음" — 엔진이 알아보고 예전 방식으로 저장하는 신호라 건드리지 않는다
    if (/[\uAC00-\uD7A3]/.test(raw)) return plain();                         // 이미 한국어
    let off = false; try { off = typeof navigator !== "undefined" && navigator.onLine === false; } catch (x) {}
    const kind = /57014|statement timeout/i.test(all) ? "etc" : code === "42501" || /permission denied|row-level security|not allowed|\b403\b/i.test(all) ? "perm"
      : /JWT|PGRST30[0-3]|token (is |has )?(expired|invalid)|not authenticated|unauthori[sz]ed|\b401\b/i.test(all) ? "login"
      : off || /Failed to fetch|NetworkError|Load failed|network (request|error|connection)|fetch failed|ERR_(INTERNET|NETWORK|CONNECTION|NAME)|timed? ?out|AbortError|ECONN|ENOTFOUND|offline/i.test(all) ? "net" : "etc";
    const err = new Error((HEAD[w] || w + "하지 못했습니다") + " — " + WHY[kind]);
    err.ko = true; err.kind = kind; err.why = WHY[kind]; err.retry = kind === "net" || kind === "etc"; err.raw = raw; err.code = e && e.code;
    try { console.warn("[OPS] " + w + " 실패 원문(" + kind + "):", code, raw); } catch (x) {}
    return err;
  };

  OPS.Store = {
    backend: null,
    // 공유 DB를 10초까지 기다리고, 안 되면 이 기기 저장으로 시작한다.
    async init() {
      let db = null;
      try {
        const c = G.claude;
        if (c && typeof c.use === "function") {
          db = await Promise.race([c.use("db"), new Promise(r => setTimeout(() => r(null), 10000))]);
        }
      } catch (e) { db = null; }
      let storage = null;
      try { storage = G.localStorage; storage.getItem("x"); } catch (e) { storage = null; }
      if (!storage) {
        const mem = {};
        storage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
      }
      this.backend = db ? makeDbBackend(db) : makeLocalBackend(storage);
      return this.backend.kind;
    },
    useBackend(b) { this.backend = b; return b.kind; },
    makeLocalBackend,
    add(c, d) { return this.backend.add(c, d); },
    set(c, id, d) { return this.backend.set(c, id, d); },
    update(c, id, p) { return this.backend.update(c, id, p); },
    // [web] 바꾼 칸만 합치기. 백엔드에 없으면(예전 아티팩트 DB) 이 칸이 없는 것처럼 undefined → svc.js가 set으로 저장
    get merge() { const b = this.backend; return b && b.merge ? (c, id, p) => b.merge(c, id, p) : undefined; },
    // [web] 동시 누름 방어. 백엔드에 없으면 undefined → 엔진은 예전처럼(조건 없이) 저장
    get mergeIf() { const b = this.backend; return b && b.mergeIf ? (c, id, p, x) => b.mergeIf(c, id, p, x) : undefined; },
    get addOnce() { const b = this.backend; return b && b.addOnce ? (c, id, d) => b.addOnce(c, id, d) : undefined; },
    get(c, id) { return this.backend.get(c, id); },
    remove(c, id) { return this.backend.remove(c, id); },
    all(c) { return this.backend.all(c); },
    get listWhere() { const b = this.backend; return b && b.listWhere ? (c, f, v) => b.listWhere(c, f, v) : undefined; },   // [web] 한 값으로 걸러 한 번 받기(실패는 오류). 백엔드에 없으면 undefined
    get refresh() { const b = this.backend; return b && b.refresh ? c => b.refresh(c) : undefined; },   // [web] 서버에서 다시 받기(백엔드에 없으면 undefined)
    watch(c, fn, onErr) { return this.backend.watch(c, fn, onErr); },
    watchWhere(c, field, value, fn, onErr) { return this.backend.watchWhere(c, field, value, fn, onErr); }
  };
})(typeof window !== "undefined" ? window : globalThis);

(function (G) {
  const OPS = G.OPS = G.OPS || {};
  // [web] 2026-12-24 50명 동시 사용 점검 12장: 업무 채팅 · 공지도 저장 창구 허브(web/store-supabase.js)와 같은 구멍(① 구독 응답 뒤 몇 초 동안 온 것이 빠짐 ② 서버가 구독을 거절해도 모름)을 막는다.
  //   표 하나를 지켜보는 구독 하나. bind(채널) = postgres_changes를 붙이는 곳, sync(까닭) = 빠진 것 다시 읽기.
  //   sync를 부르는 때: "sub" 구독 응답(첫 화면을 빨리) · "ok" 서버의 DB 변경 구독이 실제로 준비됨 · "tick" 안전망(화면이 보이는 동안 1분, 문제 있으면 20초마다).
  //   system error · 끊김이면 5초~1분 뒤(기기마다 흩뜨림) 새로 구독한다. 라이브러리가 먼저 다시 붙으면 새로 열지 않는다
  OPS.rtChannel = function (sb, name, bind, sync, opt) {
    const RE = Object.assign({ ok: 60e3, bad: 20e3, retry: [5e3, 10e3, 20e3, 40e3, 60e3] }, opt || {});
    const s = { joined: false, up: false, tries: 0, ch: null, last: 0 }; let timer = null;
    const run = why => { s.last = Date.now(); try { const r = sync(why); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
    const again = () => { if (timer) return; const d = RE.retry[Math.min(s.tries, RE.retry.length - 1)] * (0.75 + Math.random() * 0.5); s.tries++; timer = setTimeout(() => { timer = null; open(); }, d); };
    function open() {
      if (s.ch) { const old = s.ch; s.ch = null; try { sb.removeChannel(old); } catch (e) {} }
      s.joined = s.up = false;
      const me = sb.channel(name + ":" + Math.random().toString(36).slice(2, 8)); s.ch = me;
      me.on("system", {}, p => {
        if (s.ch !== me || !p || p.eventType || !p.status || (p.extension && p.extension !== "postgres_changes")) return;
        if (p.status === "ok") { s.up = true; s.tries = 0; run("ok"); }
        else { s.up = false; try { console.warn("realtime system", name, p.status, p.message); } catch (e) {} again(); }
      });
      bind(me, () => s.ch === me);
      me.subscribe(st => {
        if (s.ch !== me) return;
        if (st === "SUBSCRIBED") { s.joined = true; if (timer) { clearTimeout(timer); timer = null; } run("sub"); }
        else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") { s.joined = s.up = false; again(); }
      });
    }
    s.tick = () => { let hid = false; try { hid = document.hidden; } catch (e) {} if (!hid && Date.now() - s.last >= (s.joined && s.up ? RE.ok : RE.bad)) run("tick"); };
    open();
    const iv = setInterval(s.tick, 5e3); if (iv && iv.unref) iv.unref();
    return s;
  };
})(typeof window !== "undefined" ? window : globalThis);
