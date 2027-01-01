/* [web] 2026-12-02 지금 접속 중인 사람(옆 메뉴 아래, 형광 초록 점)
   Supabase Realtime presence: 로그인한 기기가 채널에 "나 여기 있음"을 알리고, 창을 닫거나 로그아웃하면 자동으로 빠진다.
   같은 사람이 여러 기기로 들어와도 한 줄. 이름·부서만 주고받는다(연락처 등은 보내지 않음). 업무 기록과는 상관없다. */
(function () {
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DN = { FO: "프론트", HK: "키핑", FM: "시설", MG: "SYSTEM OWNER" }, ORDER = ["MG", "FO", "HK", "FM"];
  let ch = null, list = [];
  function me() {
    const A = window.OPS && ((window.OPS_VIEW && OPS_VIEW.on() && OPS_VIEW.real()) || OPS.Auth); if (!A) return null;   // 636: 보는 중에도 접속자는 대표
    return A.kind === "personal"
      ? { key: A.uid, name: A.name, title: A.title || "", dept: A.owner ? "MG" : A.dept, head: !!A.head }
      : { key: "dept:" + A.dept + ":" + A.uid, name: (A.label || DN[A.dept] || A.dept) + " 공용", title: "", dept: A.dept, shared: true };
  }
  function paint() {
    const box = document.getElementById("onlineBox"), h = document.getElementById("onH");
    if (!box) return;
    const m = me();
    box.hidden = h.hidden = !m;
    if (!m) return;
    const rows = list.slice().sort((a, b) => ORDER.indexOf(a.dept) - ORDER.indexOf(b.dept) || String(a.name).localeCompare(b.name));
    h.innerHTML = `지금 접속 중 <b>${rows.length}</b>`;
    box.innerHTML = rows.length ? rows.map(p => `<div class="onp${p.key === m.key ? " mine" : ""}" title="${esc(DN[p.dept] || p.dept)}${p.n > 1 ? " · 기기 " + p.n + "대" : ""}"><i aria-hidden="true"></i><b>${esc(p.name)}</b><span>${esc(DN[p.dept] || p.dept)}${p.head ? " 부서장" : ""}${p.key === m.key ? " · 나" : ""}</span></div>`).join("")
      : `<p class="onempty">연결 중…</p>`;
  }
  function sync() {
    const st = ch.presenceState(), by = new Map();
    Object.values(st).forEach(arr => arr.forEach(x => { const o = by.get(x.key); if (o) o.n++; else by.set(x.key, Object.assign({ n: 1 }, x)); }));
    list = [...by.values()];
    window.OPS.Presence = { list };
    paint();
    dispatchEvent(new Event("ops-presence"));
  }
  function mount() {
    const SB = window.OPS && OPS.SB, m = me();
    if (!SB || !m || ch) { paint(); return; }
    ch = SB.channel("ops-presence-" + ((window.OPS_CONFIG && OPS_CONFIG.branch) || "SEOCHO"), { config: { presence: { key: m.key } } });
    ch.on("presence", { event: "sync" }, sync)
      .subscribe(async s => { if (s === "SUBSCRIBED") { try { await ch.track(Object.assign({ at: Date.now() }, m)); } catch (e) {} } });
    paint();
    // 창을 닫을 때 바로 빠지게(안 되어도 서버가 연결 끊김으로 곧 정리)
    addEventListener("pagehide", () => { try { ch.untrack(); } catch (e) {} });
  }
  window.OPS_PRESENCE = { mount, _set: arr => { list = arr; paint(); } };   // _set: 시험용
})();
