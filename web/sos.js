/* [web] 2026-12-23 긴급 알림 띠(대표 결정 485 = 가 · DB 규칙 0103)
   - 사람 위험(다침 · 쓰러짐 · 갇힘 · 위협 …) · 화재 · 가스 글이 채팅에 오면 서버(chat_sos)가 한 건을 만들고, 이 띠가 모든 화면 맨 위에 크게 보인다.
     다른 알림 띠(최대 3개 · 접힘)와 따로 — 접히지 않고 늘 맨 앞.
   - 띠 한 줄: 종류 · 위치(호수 없으면 "위치는 글 확인") · 쓴 사람 · 몇 분 전 · 확인한 사람 이름. "119 · 전화가 먼저입니다" 한 줄.
     [확인했습니다] · [글 보기] · [상황 끝] · [잘못 울림]. 끝난 건은 6시간 동안 작게 남고 [다시 알리기](잘못 눌렀을 때 1번)와 누가 끝냈는지가 보인다.
   - 글 본문 · 손님 정보는 띠에 넣지 않는다(본문은 [글 보기] → 채팅에서 같은 권한으로).
   - 새 긴급이 오면 진동 + 긴급 소리(OPS.Snd, 화면을 한 번 누른 뒤부터 · 무음 모드면 안 남). 휴대폰이 잠겨 있으면 웹 푸시(0035)가 맡는다 —
     [잠금 화면 알림 → 알림 받기]를 안 누른 기기에는 푸시가 가지 않는다(한계).
   - 0103이 없는 서버(시험 전)에서는 조용히 아무것도 그리지 않는다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const sb = () => OPS.SB, $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BN = { main: "본관", annex: "신관" };
  const KIND = { person: "사람 위험", fire: "화재 · 가스" };
  const place = rid => rid ? (BN[String(rid).split("-")[0]] || String(rid).split("-")[0]) + " " + String(rid).split("-")[1] : "위치는 글 확인";
  const ago = t => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(t)) / 60000)); return m < 1 ? "방금" : m < 60 ? m + "분 전" : Math.floor(m / 60) + "시간 전"; };
  const missing = e => e && (e.code === "PGRST202" || e.code === "42883" || e.code === "PGRST205" || /Could not find the function|does not exist/.test(e.message || ""));
  const S = { on: null, list: [], seen: new Set(), busy: 0, msg: "", ch: null, first: true };

  async function rpc(fn, args) { const { data, error } = await sb().rpc(fn, args || {}); if (error) throw error; return data; }
  async function load() {
    if (!sb() || S.on === false) return;
    try { S.list = (await rpc("chat_sos_list")) || []; S.on = true; }
    catch (e) { if (missing(e)) { S.on = false; paint(); return; } return; }
    // 새로 열린 긴급(처음 불러올 때는 소리 없이 — 이미 본 것으로)
    const fresh = S.list.filter(x => !x.ended_at && !S.seen.has(x.id + ":" + (x.armed_at || x.at)));
    S.list.forEach(x => S.seen.add(x.id + ":" + (x.armed_at || x.at)));
    if (fresh.length && !S.first) { try { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); } catch (e) {} try { OPS.Snd && OPS.Snd.play("urgent"); } catch (e) {} }
    S.first = false;
    paint();
  }
  function me() { const a = OPS.Auth || {}; return a.uid || ""; }
  function paint() {
    let bar = $("sosbar");
    const open = S.list.filter(x => !x.ended_at), done = S.list.filter(x => x.ended_at);
    if (!open.length && !done.length) { if (bar) bar.remove(); document.body.classList.remove("sos-on"); return; }
    if (!bar) { bar = document.createElement("div"); bar.id = "sosbar"; bar.setAttribute("role", "alert"); bar.setAttribute("aria-live", "assertive"); document.body.insertBefore(bar, document.body.firstChild); }
    document.body.classList.toggle("sos-on", open.length > 0);
    const acks = x => (x.acks || []).map(a => a.name).filter(Boolean);
    const row = x => {
      const mine = (x.acks || []).some(a => a.uid === me()), n = 1 + (x.msgs || []).length, A = acks(x);
      return `<div class="sosrow" data-sos="${x.id}">
        <div class="sosh"><b class="sosk">긴급 · ${esc(KIND[x.kind] || "")}</b> <span class="sosp">${esc(place(x.rid))}</span>
          <span class="sosm">${esc(x.by_name || "")} · ${esc(ago(x.armed_at || x.at))}${n > 1 ? ` · 글 ${n}개` : ""}</span></div>
        <div class="sos119">119 · 전화가 먼저입니다. OPS 알림은 보조입니다.</div>
        <div class="sosa">${A.length ? `확인: ${esc(A.join(" · "))}` : `<span class="sosno">아직 아무도 확인하지 않았습니다</span>`}${(x.reopened || []).length ? ` · 다시 알림: ${esc(x.reopened[x.reopened.length - 1].name)}` : ""}${x.limited ? ` · 같은 사람 글이 많아 휴대폰 알림은 보내지 않았습니다` : ""}</div>
        <div class="sosb">${mine ? `<span class="sosok">✓ 확인함</span>` : `<button type="button" class="btn sosgo" data-sosack="${x.id}">확인했습니다</button>`}
          <button type="button" class="btn" data-sosmsg="${x.msg_id}">글 보기</button>
          <button type="button" class="btn" data-sosend="${x.id}" data-why="end">상황 끝</button>
          <button type="button" class="btn" data-sosend="${x.id}" data-why="false">잘못 울림</button></div></div>`;
    };
    const drow = x => `<div class="sosrow sosdone" data-sos="${x.id}"><span>${x.end_why === "false" ? "잘못 울림" : "상황 끝"} · ${esc(KIND[x.kind] || "")} · ${esc(place(x.rid))} · ${esc(x.ended_name || "")} ${esc(ago(x.ended_at))}</span>
        <button type="button" class="btn" data-sosmsg="${x.msg_id}">글 보기</button> <button type="button" class="btn" data-sosre="${x.id}">다시 알리기</button></div>`;
    bar.className = open.length ? "sosbar open" : "sosbar";
    bar.innerHTML = open.map(row).join("") + done.slice(0, 2).map(drow).join("") + (S.msg ? `<div class="sosmsg">${esc(S.msg)}</div>` : "");
  }
  async function act(fn, args, ok) {
    if (S.busy) return; S.busy = 1; S.msg = "";
    try { await rpc(fn, args); S.msg = ok; } catch (e) { S.msg = (e && /[가-힣]/.test(e.message || "") ? e.message : "처리하지 못했습니다. 다시 눌러 주세요."); }
    S.busy = 0; await load();
  }
  document.addEventListener("click", e => {
    const t = e.target.closest("#sosbar button"); if (!t) return;
    if (t.dataset.sosack) return act("chat_sos_ack", { p_id: +t.dataset.sosack }, "✓ 확인했다고 남겼습니다 — 다른 직원 띠에 이름이 보입니다.");
    if (t.dataset.sosend) {
      const why = t.dataset.why;
      return act("chat_sos_end", { p_id: +t.dataset.sosend, p_why: why }, why === "false" ? "잘못 울림으로 닫았습니다. 잘못 눌렀으면 [다시 알리기]." : "상황 끝으로 닫았습니다. 잘못 눌렀으면 [다시 알리기].");
    }
    if (t.dataset.sosre) return act("chat_sos_reopen", { p_id: +t.dataset.sosre }, "다시 알렸습니다 — 받은 사람 휴대폰이 다시 울립니다.");
    if (t.dataset.sosmsg) { try { if (OPS.Chat && OPS.Chat.open) OPS.Chat.open(+t.dataset.sosmsg); } catch (e2) {} }
  });
  function subscribe() {
    if (S.ch || !sb() || !sb().channel) return;
    try { S.ch = sb().channel("chat:sos").on("postgres_changes", { event: "*", schema: "public", table: "chat_sos" }, () => load()).subscribe(); } catch (e) {}
  }
  function mount() {
    if (!sb() || !OPS.Auth) return;
    load().then(() => { if (S.on) subscribe(); });
    setInterval(() => { if (!document.hidden && S.on !== false) load(); else if (S.on) paint(); }, 30000);   // 실시간이 끊겨도 30초 안에 · "n분 전" 새로
  }
  G.OPS_SOS = { mount, load, state: () => ({ on: S.on, n: S.list.length }) };
})(window);
