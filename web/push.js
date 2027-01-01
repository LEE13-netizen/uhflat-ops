/* 잠금 화면 알림(웹 푸시, DB 규칙 0035 · 서버 함수 push-send · 서비스 워커 sw.js) — 설계 docs/업무채팅-웹푸시-설계메모.md 8장
   - 내 계정 메뉴 "잠금 화면 알림" → 이 기기 상태 한 줄 + 다음 할 일 단추 하나([알림 받기] / [알림 시험] / [이 기기 끄기]).
   - 아이폰은 iOS 16.4 이상 + 사파리 [홈 화면에 추가]로 연 OPS에서만 받는다(애플 제약) → 그 안내 3단계를 보인다.
   - 개인 계정만(공용 계정은 누가 받는지 모름 — 서버 0035도 거절).
   - 업무 알림 = 「업무 대화」 글이 들어올 때 서버(0075 chat_targets)가 보냄: 나를 부른 글 · 근무 중인 내 부서를 부른 글 · 오늘 내 담당 방이 적힌 글 · 채팅에서 생긴 우리 부서 불출 · 시설 업무 · 분실물(0084 chat_push_ref, 2026-12-24 push-send 고침 뒤).
   - 단순 화면(룸메이드 · 시설 직원)은 머리줄이 없어 아래 [알림 받기] 단추(js/app.js fsPushBtn)가 같은 창을 연다. 꺼짐이 확인됐을 때만 목록 위 한 줄(OPS_PUSH.off).
   - 알림을 눌러 열면 주소의 ?push=기록번호로 "열었음"을 서버에 1번 알리고 주소에서 지운다. */
(function () {
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => document.getElementById(id);
  const A = () => (window.OPS && window.OPS.Auth) || {};
  const SB = () => window.OPS && window.OPS.SB;
  const ENV = () => (window.OPS_CONFIG && window.OPS_CONFIG.env) || "prod";
  const st = { msg: "", err: false, busy: false, subs: null, on: false };

  const ua = () => navigator.userAgent || "";
  const isIOS = () => /iPhone|iPad|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const device = () => (isIOS() ? "아이폰" : /Android/.test(ua()) ? "안드로이드" : /Windows/.test(ua()) ? "윈도 PC" : /Mac/.test(ua()) ? "맥" : "기기")
    + (/Edg\//.test(ua()) ? " · 엣지" : /SamsungBrowser/.test(ua()) ? " · 삼성 인터넷" : /CriOS|Chrome\//.test(ua()) ? " · 크롬" : /Safari\//.test(ua()) ? " · 사파리" : /Firefox/.test(ua()) ? " · 파이어폭스" : "");
  const b64uToU8 = s => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
  const u8ToB64u = buf => { const a = new Uint8Array(buf); let s = ""; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const sameKey = (sub, key) => { try { const k = sub.options && sub.options.applicationServerKey; return !!k && u8ToB64u(k) === u8ToB64u(key); } catch (e) { return false; } };

  // 이 기기 상태: off(지원 안 함) · ios(홈 화면에 추가 필요) · shared(공용 계정) · denied(알림 막힘) · ready(아직 안 받음) · on(받는 중)
  async function state() {
    if (A().kind !== "personal") return "shared";
    if (isIOS() && !standalone()) return "ios";
    if (!supported()) return "off";
    if (Notification.permission === "denied") return "denied";
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "on" : "ready";
  }
  async function reg() {
    return navigator.serviceWorker.register("sw.js?env=" + encodeURIComponent(ENV()), { scope: "./" });
  }
  async function serverKey() {
    const r = await SB().functions.invoke("push-send", { body: { act: "key" } });
    if (r.error || !r.data || !r.data.pub) throw new Error("알림 서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
    return b64uToU8(r.data.pub);
  }
  // 이 기기에서 [알림 받기]를 켠 계정(계정 id만). 로그아웃으로 꺼져도 남겨 두어, 같은 사람이 다시 로그인하면 누르지 않아도 다시 켠다
  const OWN = "ops.pushOwn";
  const own = v => { try { if (v === undefined) return localStorage.getItem(OWN) || ""; v ? localStorage.setItem(OWN, v) : localStorage.removeItem(OWN); } catch (e) {} return ""; };
  const phone = () => isIOS() || /Android/.test(ua());
  async function save(sub) {
    const j = sub.toJSON(), k = j.keys || {};
    const { error } = await SB().rpc("push_subscribe", { p_endpoint: j.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_device: device() });
    if (error) throw new Error(/[가-힣]/.test(error.message || "") ? error.message : "알림 받기를 저장하지 못했습니다.");
  }
  async function connect() {
    const r = await reg(); await navigator.serviceWorker.ready;
    const key = await serverKey();
    let sub = await r.pushManager.getSubscription();
    if (sub && !sameKey(sub, key)) { try { await sub.unsubscribe(); } catch (e) {} sub = null; }   // 시험 DB ↔ 운영처럼 서버 키가 다르면 새로
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await save(sub); own(A().uid || "");
  }
  async function turnOn() {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error(perm === "denied" ? "알림이 막혀 있습니다. 기기 설정에서 이 앱(브라우저)의 알림을 허용해 주세요." : "알림 허용을 누르지 않았습니다. 다시 [알림 받기]를 눌러 주세요.");
    await connect();
  }
  async function turnOff() { own(""); await drop(); }
  // 이 기기 구독 풀기(브라우저 + 서버 줄)
  async function drop() {
    if (!("serviceWorker" in navigator)) return;
    const r = await navigator.serviceWorker.getRegistration(), sub = r && await r.pushManager.getSubscription();
    if (sub) { const ep = sub.endpoint; try { await sub.unsubscribe(); } catch (e) {} await SB().rpc("push_unsubscribe", { p_endpoint: ep }); }
  }
  async function test() {
    const r = await SB().functions.invoke("push-send", { body: { act: "test" } });
    if (r.error || !r.data) throw new Error("시험 알림을 보내지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
    const d = r.data;
    return d.devices ? `시험 알림을 보냈습니다(기기 ${d.devices}대 중 ${d.sent}대). 몇 초 안에 이 기기에 알림이 와야 합니다.` : "받는 기기가 없습니다. 먼저 [알림 받기]를 눌러 주세요.";
  }
  async function loadMine() { try { const { data } = await SB().rpc("push_my_subs"); st.subs = data || null; } catch (e) { st.subs = null; } }

  const IOS_STEPS = `<ol class="psteps">
      <li><b>사파리</b>에서 OPS를 열고 아래 <b>공유</b> 단추(네모에 위 화살표)<small>크롬 · 다른 앱에서는 안 됩니다. iOS 16.4 이상</small></li>
      <li><b>홈 화면에 추가</b><small>홈 화면에 UHC 아이콘이 생깁니다</small></li>
      <li>그 <b>아이콘으로 OPS를 열고</b> 여기서 [알림 받기] → 허용<small>나를 부른 글과 근무 중 우리 부서 일이 옵니다</small></li></ol>`;
  async function render() {
    const box = $("pushPanel"); if (!box) return;
    const s = await state(), subs = (st.subs && st.subs.subs) || [], onN = subs.filter(x => x.on).length;
    const line = {
      shared: ["공용 계정으로는 알림을 받을 수 없습니다.", "개인 계정으로 들어와 주십시오."],
      ios: ["아이폰은 홈 화면에 추가한 OPS에서만 알림을 받습니다.", "아래 3단계를 한 번 하면 됩니다."],
      off: ["이 브라우저는 잠금 화면 알림을 받지 못합니다.", "안드로이드는 크롬, 아이폰은 홈 화면에 추가한 OPS로 열어 주세요."],
      denied: ["이 기기에서 알림이 막혀 있습니다.", "기기 설정 → 알림에서 이 앱(브라우저)을 허용한 뒤 [알림 받기]를 눌러 주세요."],
      ready: ["이 기기는 아직 알림을 받지 않습니다.", "[알림 받기]를 누르고 허용하면 휴대폰이 잠겨 있어도 업무 알림이 옵니다."],
      on: ["이 기기는 알림을 받는 중입니다.", "다음 → [알림 시험]으로 실제로 오는지 확인해 주세요."]
    }[s];
    const btn = s === "on" ? `<button type="button" class="btn main" data-ps="test">알림 시험</button><button type="button" class="btn" data-ps="off">이 기기 끄기</button>`
      : s === "ready" || s === "denied" ? `<button type="button" class="btn main" data-ps="on">알림 받기</button>` : "";
    box.innerHTML = `<div class="sp-head"><b>잠금 화면 알림</b><button type="button" class="x2" data-ps="close" aria-label="닫기">×</button></div>
      ${st.msg ? `<p class="sp-msg ${st.err ? "err" : ""}" role="status">${esc(st.msg)}</p>` : ""}
      <section class="sp-card"><p class="pnow"><b>${esc(line[0])}</b><br><span class="sp-g">${esc(line[1])}</span></p>
        ${s === "ios" ? IOS_STEPS : ""}
        ${btn ? `<div class="pbtns">${btn.replace(/<button /g, `<button ${st.busy ? "disabled " : ""}`)}</div>` : ""}</section>
      <section class="sp-card"><p class="sp-g">내 계정으로 알림을 받는 기기 <b>${onN}</b>대${st.subs ? ` · 최근 7일 받은 알림 ${st.subs.sent7 || 0} · 열어 본 것 ${st.subs.opened7 || 0}` : ""}</p>
        ${subs.filter(x => x.on).map(x => `<p class="sp-g">· ${esc(x.device || "기기")}${x.lastOk ? " · 마지막 받음 " + esc(new Date(x.lastOk).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })) : ""}</p>`).join("")}
        <p class="sp-g"><b>이런 글이 오면 알립니다</b> <span>「업무 대화」에서 나를 부른 글 · 내가 맡은 방이 적힌 글 · 근무 중일 때 우리 부서를 부른 글과 우리 부서로 온 불출 · 시설 업무 · 분실물</span><br><span>다른 부서가 우리 부서에 맡긴 일 · 내가 맡긴 일이 못 함 · 일부만 · 조치 불가로 끝났을 때</span></p></section>`;
  }
  // 지금 아는 상태(""= 아직 모름) — 단순 화면의 "꺼져 있습니다" 한 줄은 꺼짐이 확인된 뒤에만 보인다(깜빡임 방지)
  let known = "", back = false;
  async function peek() {
    let s = "";
    try { s = await state(); if (s === "ready" && !back && own() && own() === A().uid && Notification.permission === "granted") s = ""; } catch (e) { s = ""; }   // 같은 사람이 돌아와 곧 저절로 켜질 기기(refresh)는 그때까지 모름
    if (s === known) return;
    known = s; try { dispatchEvent(new CustomEvent("ops:push")); } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && $("pushBtn")) peek(); });   // 기기 설정에서 알림을 바꾸고 돌아왔을 때
  async function open() {
    let box = $("pushPanel");
    if (!box) { box = document.createElement("div"); box.id = "pushPanel"; box.className = "sp"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "잠금 화면 알림"); document.body.appendChild(box); }
    box.hidden = false; st.msg = ""; st.err = false;
    await render(); await loadMine(); await render();
  }
  function close() { const box = $("pushPanel"); if (box) box.hidden = true; }
  async function act(fn, ok) {
    if (window.OPS_VIEW && OPS_VIEW.on()) { OPS_VIEW.hit(); return; }
    if (st.busy) return; st.busy = true; st.msg = ""; await render();
    try { const m = await fn(); st.msg = m || ok; st.err = false; } catch (e) { st.msg = e.message || "알림 설정에 실패했습니다."; st.err = true; }
    st.busy = false; await loadMine(); await render(); peek();
  }
  document.addEventListener("click", e => {
    if (e.target.closest("#pushBtn")) { open(); return; }
    const box = $("pushPanel"); if (!box || box.hidden || !box.contains(e.target)) return;
    const b = e.target.closest("[data-ps]"); if (!b) return;
    const k = b.dataset.ps;
    if (k === "close") close();
    else if (k === "on") act(turnOn, "이 기기로 알림을 받습니다.");
    else if (k === "test") act(test);
    else if (k === "off") act(turnOff, "이 기기는 더 이상 알림을 받지 않습니다.");
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && $("pushPanel") && !$("pushPanel").hidden) close(); });

  // 알림을 눌러 열었음 → 서버에 1번(본인 줄만), 주소에서 지움
  function opened(id) { const n = +id; if (n > 0 && SB()) SB().rpc("push_opened", { p_id: n }).then(() => {}, () => {}); }
  function takeParam() {
    const q = new URLSearchParams(location.search), id = q.get("push"); if (!id) return;
    opened(id); q.delete("push");
    try { history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); } catch (e) {}
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.opsPush) opened(e.data.l); });
  // 앱 설치(홈 화면 아이콘) 조건 — 페이지를 열 때 서비스 워커 등록(2026-12-21). 이미 등록이 있으면 그대로 둔다
  // ([알림 받기]가 정한 환경(env)을 바꾸지 않게). 없을 때만 [알림 받기]와 같은 주소 · 같은 범위로 등록.
  function boot() {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.getRegistration("./").then(r => r || reg()).catch(() => {});
  }
  if (document.readyState === "complete") setTimeout(boot, 0); else window.addEventListener("load", boot);

  // 로그인 뒤 조용히: 이미 받는 기기는 서버에 "아직 켜져 있음"을 알림(기기를 바꿨거나 키가 바뀐 경우 다시 맞춤)
  async function refresh() {
    if (window.OPS_VIEW && OPS_VIEW.on()) return;   // 636: 보는 중에는 계정이 달라 보여 대표 기기의 알림을 풀어 버린다
    try {
      if (A().kind !== "personal" || !supported() || Notification.permission !== "granted") return;
      const r = await navigator.serviceWorker.getRegistration(); const sub = r && await r.pushManager.getSubscription(), o = own(), me = A().uid || "";
      if (o && o !== me) { if (sub) await sub.unsubscribe(); return; }   // 다른 사람이 켠 기기: 앞사람 알림을 풀고, 이 사람은 [알림 받기]를 눌러야 받는다
      if (sub) { await save(sub); own(me); }
      else if (o) await connect();                                        // 로그아웃 때 꺼진 것을 같은 사람이 돌아와 다시 켬
    } catch (e) {}
  }
  // 나갈 때(web/auth.js lock): [로그아웃]이면 이 기기 알림을 끈다. 자동 잠금(auto)은 PC만 끈다 — 휴대폰은 잠겨 있어도 알림을 받는 것이 이 기능의 목적
  async function leave(auto) {
    try { if (auto && phone()) return; await drop(); } catch (e) {}
  }

  window.OPS_PUSH = {
    leave, open,
    can: () => A().kind === "personal" && !!$("pushBtn"),              // 단순 화면에 [알림 받기]를 둘지(개인 계정)
    off: () => ["ios", "off", "denied", "ready"].includes(known),       // 이 기기에서 꺼져 있음이 확인됨
    mount() {
      const me = document.querySelector(".me");
      if (!me) { setTimeout(() => this.mount(), 300); return; }
      takeParam();
      if ($("pushBtn")) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "tgl"; b.id = "pushBtn"; b.textContent = "잠금 화면 알림";
      const lb = $("lockBtn");
      if (lb && lb.parentNode) lb.parentNode.insertBefore(b, lb); else me.appendChild(b);
      peek(); setTimeout(() => refresh().then(() => { back = true; peek(); }), 3000);
    },
    state
  };
})();
