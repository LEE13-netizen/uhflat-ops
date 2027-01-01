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
  const KIND = { person: "사람 위험", fire: "화재 · 가스" };   // 띠 제목 "긴급 · 사람 위험"처럼 종류를 늘 붙임(시설 「긴급」 업무와 헷갈리지 않게, 결정 486 Ops 판단)
  const place = rid => rid ? (BN[String(rid).split("-")[0]] || String(rid).split("-")[0]) + " " + String(rid).split("-")[1] : "위치는 글 확인";
  const ago = t => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(t)) / 60000)); return m < 1 ? "방금" : m < 60 ? m + "분 전" : Math.floor(m / 60) + "시간 전"; };
  const missing = e => e && (e.code === "PGRST202" || e.code === "42883" || e.code === "PGRST205" || /Could not find the function|does not exist/.test(e.message || ""));
  const S = { on: null, list: [], seen: new Set(), busy: 0, msg: "", ch: null, first: true };
  // 영어 화면(문서 lang = en): 띠 글자도 영어(결정 486 Ops 판단 ③)
  const E = () => document.documentElement.lang === "en";
  const W = (ko, en) => E() ? en : ko;
  const kindW = k => k === "person" ? W("사람이 다침 · 갇힘", "Person hurt or trapped") : W("불 · 연기 · 가스", "Fire, smoke, gas");   // [긴급] 단추와 같은 말(원칙 6, Ops 2026-12-23)
  const placeW = rid => rid ? place(rid).replace("본관", W("본관", "Main")).replace("신관", W("신관", "Annex")) : W("위치는 글 확인", "Location: see message");
  const agoW = t => { const a = ago(t); return E() ? a.replace("방금", "just now").replace(/(\d+)분 전/, "$1 min ago").replace(/(\d+)시간 전/, "$1 h ago") : a; };

  async function rpc(fn, args) { const { data, error } = await sb().rpc(fn, args || {}); if (error) throw error; return data; }
  async function load() {
    if (!sb() || S.on === false) return;
    try { S.list = (await rpc("chat_sos_list")) || []; S.on = true; }
    catch (e) { if (missing(e)) { S.on = false; noSos(); paint(); return; } return; }
    // 새로 열린 긴급(처음 불러올 때는 소리 없이 — 이미 본 것으로)
    const fresh = S.list.filter(x => !x.ended_at && !S.seen.has(x.id + ":" + (x.armed_at || x.at)));
    S.list.forEach(x => S.seen.add(x.id + ":" + (x.armed_at || x.at)));
    if (fresh.length && !S.first) { if (OPS.PhotoView) OPS.PhotoView.close();   /* 전체 화면 사진이 새 긴급 띠를 가리지 않게(605) */ try { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); } catch (e) {} try { OPS.Snd && OPS.Snd.play("urgent"); } catch (e) {} }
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
    const call = `<a class="btn sos119b" href="tel:119">${W("119 전화", "Call 119")}</a>`;   // 휴대폰만(누르면 전화 화면 — 자동으로 걸지 않음), PC는 글만(sos.css)
    const row = x => {
      const mine = (x.acks || []).some(a => a.uid === me()), n = 1 + (x.msgs || []).length, A = acks(x);
      const where = x.rid ? `<span class="sosp">${esc(placeW(x.rid))}</span>` : `<span class="sosp sosw">${esc(W(`${x.by_name || "낸 사람"}에게 전화`, `Call ${x.by_name || "the sender"}`))}</span>`;   // 호수 없으면 낸 사람이 위치를 가장 빨리 앎
      const ackL = A.length ? `${W("확인", "Confirmed")}: ${esc(A.join(" · "))}` : `<span class="sosno">${W("아직 아무도 확인하지 않았습니다", "No one has confirmed yet")}</span>`;
      if (mine) return `<div class="sosrow sosthin" data-sos="${x.id}"><span><b class="sosk">${W("긴급", "Emergency")} · ${esc(kindW(x.kind))}</b> · ${x.rid ? esc(placeW(x.rid)) : esc(W(`위치는 ${x.by_name || "낸 사람"}에게`, `Ask ${x.by_name || "sender"} for location`))} · ✓ ${W("확인함", "Confirmed")} · ${ackL}</span>
        <button type="button" class="btn" data-sosmsg="${x.msg_id}">${W("글 보기", "View message")}</button>
        <button type="button" class="btn" data-sosend="${x.id}" data-why="end">${W("상황 끝", "Situation over")}</button></div>`;   // 내가 확인한 뒤 = 한 줄로 얇게(일하는 화면을 가리지 않게)
      return `<div class="sosrow" data-sos="${x.id}">
        <div class="sosh"><b class="sosk">${W("긴급", "Emergency")} · ${esc(kindW(x.kind))}</b> ${where}
          <span class="sosm">${esc(x.by_name || "")} · ${esc(agoW(x.armed_at || x.at))}${n > 1 ? ` · ${W("글", "messages")} ${n}${W("개", "")}` : ""}</span></div>
        <div class="sos119"><span>${W("119 · 전화가 먼저입니다. OPS 알림은 보조입니다.", "Call 119 and phone first. OPS alert is a backup.")}</span> ${call}</div>
        <div class="sosa">${ackL}${(x.reopened || []).length ? ` · ${W("다시 알림", "Re-alerted by")}: ${esc(x.reopened[x.reopened.length - 1].name)}` : ""}${x.limited ? ` · ${W("같은 사람 글이 많아 휴대폰 알림은 보내지 않았습니다", "Too many alerts from one person — no phone push")}` : ""}</div>
        <div class="sosb"><button type="button" class="btn sosgo" data-sosack="${x.id}">${W("확인했습니다", "I see it")}</button>
          <button type="button" class="btn" data-sosmsg="${x.msg_id}">${W("글 보기", "View message")}</button>
          <button type="button" class="btn" data-sosend="${x.id}" data-why="end">${W("상황 끝", "Situation over")}</button>
          <button type="button" class="btn" data-sosend="${x.id}" data-why="false">${W("잘못 울림", "False alarm")}</button></div></div>`;
    };
    const drow = x => `<div class="sosrow sosdone" data-sos="${x.id}"><span>${x.end_why === "false" ? W("잘못 울림", "False alarm") : W("상황 끝", "Situation over")} · ${esc(kindW(x.kind))} · ${esc(placeW(x.rid))} · ${esc(x.ended_name || "")} ${esc(agoW(x.ended_at))}</span>
        <button type="button" class="btn" data-sosmsg="${x.msg_id}">${W("글 보기", "View message")}</button> <button type="button" class="btn" data-sosre="${x.id}">${W("다시 알리기", "Alert again")}</button></div>`;
    bar.className = open.length ? "sosbar open" : "sosbar";
    bar.innerHTML = (window.OPS_VIEW && OPS_VIEW.on() && open.length ? `<div class="sosmsg">보는 중에는 [확인했습니다]가 저장되지 않습니다. <button type="button" class="btn" data-vwx="1">원래 화면으로</button></div>` : "") + open.map(row).join("") + done.slice(0, 2).map(drow).join("") + (S.msg ? `<div class="sosmsg">${esc(S.msg)}</div>` : "");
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
  // 서버에 0103이 없다고 확인되면 [긴급] 단추 · 공용 계정 안내의 "[긴급]" 글을 숨김(누르면 못 보내므로, Ops 11기).
  // 모르는 동안(null)은 보임. 다음 접속(mount)에서 다시 확인 → 적용됐으면 다시 나타남
  function noSos() { document.documentElement.classList.toggle("nosos", S.on === false); }
  function mount() {
    if (!sb() || !OPS.Auth) return;
    if (S.on === false) { S.on = null; noSos(); }
    load().then(() => { if (S.on) subscribe(); });
    setInterval(() => { if (!document.hidden && S.on !== false) load(); else if (S.on) paint(); }, 30000);   // 실시간이 끊겨도 30초 안에 · "n분 전" 새로
  }
  // ---- [긴급] 단추(대표 결정 486 = 가): 채팅 입력 줄 왼쪽 끝([보내기]와 떨어짐) · 공용 PIN 계정도 ----
  //   누름 2번: [긴급] → [사람이 다침 · 갇힘] | [불 · 연기 · 가스]. 고르는 순간 나감(세 번째 확인 없음 — 되돌리기는 [잘못 울림]).
  //   입력 칸에 이미 쓴 글 · 호수가 있으면 함께 보냄. 글이 없으면 서버가 "긴급 — 사람 · 위치 확인 중"을 남김. 호수 · 상황은 보낸 뒤 글로 더.
  const en = () => document.documentElement.lang === "en";
  const T = k => ({ btn: ["긴급", "Emergency"], title: ["긴급 알림 — 무엇인가요?", "Emergency — what is happening?"], person: ["사람이 다침 · 갇힘", "Person hurt or trapped"],
    fire: ["불 · 연기 · 가스", "Fire, smoke, gas"], cancel: ["취소", "Cancel"], call: ["119 · 전화가 먼저입니다. OPS 알림은 보조입니다.", "Call 119 and phone first. OPS alert is a backup."],
    note: ["고르면 바로 근무 중 전 부서와 부서장에게 알립니다. 잘못 보냈으면 [잘못 울림].", "Choosing sends it right away to all on-duty staff and heads. Sent by mistake? Tap [False alarm]."],
    ok: ["✓ 긴급 알림을 보냈습니다 — 호수 · 상황을 글로 더 적어 주세요.", "✓ Emergency alert sent — add the room and details in a message."],
    lim: ["채팅에는 올렸지만 휴대폰 알림은 나가지 않았습니다(짧은 시간에 여러 번 보냄) — 전화하세요", "Posted to chat, but no phone alert was sent (too many in a short time) — call by phone"],
    fail: ["못 보냈습니다 — 전화하세요", "Not sent — call by phone"], again: ["다시", "Retry"] }[k][en() ? 1 : 0]);
  function btnHtml() { if (S.on === false) return ""; return `<button type="button" class="sosbtn" data-sosbtn="1" aria-haspopup="dialog">${esc(T("btn"))}</button>`; }
  let SRC = "chatIn";   // 어느 [긴급]을 눌렀나 — 채팅 칸(chatIn) · 배치도 아래 한 줄(chLineIn). 화면에 안 보이는 다른 칸에 남은 글(다른 호수)이 함께 나가지 않게
  function pick() {
    let d = $("sospick"); if (d) d.remove();
    d = document.createElement("div"); d.id = "sospick"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", T("title"));
    d.innerHTML = `<div class="sospk"><b class="sospt">${esc(T("title"))}</b><div class="sos119"><span>${esc(T("call"))}</span> <a class="btn sos119b" href="tel:119">${esc(en() ? "Call 119" : "119 전화")}</a></div>
      <button type="button" class="btn sospx" data-sospk="person">${esc(T("person"))}</button>
      <button type="button" class="btn sospx" data-sospk="fire">${esc(T("fire"))}</button>
      <p class="sosnote">${esc(T("note"))}</p><div class="sospr" aria-live="assertive"></div>
      <button type="button" class="btn" data-sospk="cancel">${esc(T("cancel"))}</button></div>`;
    const dl = $("dlg"); (SRC === "ezText" && dl && dl.open ? dl : document.body).appendChild(d);   // 634: 열린 창(최상위 층) 안에서 눌렀으면 그 창 위에
    const f = d.querySelector("[data-sospk=person]"); if (f) f.focus();
  }
  const cid = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  async function send(kind, id) {
    const d = $("sospick"), pr = d && d.querySelector(".sospr"), inp = $(SRC);
    const body = inp ? (SRC === "ezText" && OPS.Easy && OPS.Easy.sosBody ? OPS.Easy.sosBody(inp.value) : inp.value) : "";
    if (pr) pr.textContent = "…";
    try {
      const q = sb().rpc("chat_sos_send", { p_kind: kind, p_body: body, p_client_id: id });
      const { data, error } = await Promise.race([q, new Promise((_, no) => setTimeout(() => no({ message: "timeout" }), 15000))]);
      if (error) throw error;
      if (inp) { inp.value = ""; try { inp.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {} }
      if (data && data.limited) {   // 한 사람 제한(0103) — 창을 닫지 않고 119 단추와 함께 "전화하세요"(Ops 11기 5)
        if (pr) pr.innerHTML = `<b class="sosfail">${esc(T("lim"))}</b>`;
        d.querySelectorAll("[data-sospk=person],[data-sospk=fire]").forEach(x => x.remove());
        await load(); return;
      }
      if (d) d.remove(); S.msg = T("ok"); await load();
    } catch (e) {
      if (pr) pr.innerHTML = `<b class="sosfail">${esc(T("fail"))}</b> <button type="button" class="btn" data-sosretry="${esc(kind)}" data-cid="${esc(id)}">${esc(T("again"))}</button>`;
    }
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-sosbtn]"); if (b) { e.preventDefault(); SRC = b.dataset.sossrc === "ezText" ? "ezText" : b.closest(".chline") ? "chLineIn" : "chatIn"; return pick(); }
    const k = e.target.closest("#sospick [data-sospk]");
    if (k) { const v = k.dataset.sospk; if (v === "cancel") return $("sospick").remove(); return send(v, cid()); }
    const r = e.target.closest("#sospick [data-sosretry]"); if (r) return send(r.dataset.sosretry, r.dataset.cid);   // 같은 보내기 번호(두 번 안 올라감)
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && $("sospick")) $("sospick").remove(); });
  G.OPS_SOS = { mount, load, btnHtml, pick, state: () => ({ on: S.on, n: S.list.length }) };
})(window);
