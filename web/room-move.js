/* 룸체인지 방 찾기 · 예약 옮기는 순서(대표 결정 595 · 600, 2026-12-29 "그림대로 만들기", 설계 docs/테트리스-595-설계.md)
   같은 타입 안에서만 권한다. 다른 타입은 호수를 직접 적고 경고를 한 번 지나야 한다(결정 600 = 가).
   OPS는 예약표에 쓰지 않는다: 직원이 예약표를 고치면 연동 자료를 보고 저절로 체크한다. 계산은 js/tetris.js(순수 함수).
   저장: 「옮기는 순서」는 이 기기에만(호수 · 날짜 · 사유, 손님 정보 없음). 룸체인지 등록은 예전 길 그대로. 서버 · DB 변경 없음
   한계(화면에도 밝힘): 예약표의 분홍 칸(특이사항)과 「고정」 메모는 연동으로 오지 않아 모른다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, T = OPS.Tetris, doc = G.document;
  let H = null, F = {}, memo = null;                       // F = 적던 것(방마다 새로): { id, why, memo, pick, mode, fixed, ms, asked, alt }
  const esc = s => H.esc(s), no = id => (H.rooms()[id] || {}).no || String(id).split("-").pop(), md = s => +s.slice(5, 7) + "/" + +s.slice(8), nights = m => T.day(m.e) - T.day(m.s);
  const CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  // 타입 이름(예약표 글자에서 [ ] 안 · 줄바꿈만 정리)
  const ty = r => String((r && (r.sheetType || r.type)) || "").replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
  const own = why => !(H.why(why) || { shut: 1 }).shut;    // 원래 방에 다른 예약이 들어가도 되는 사유인가(하자 · 소음이면 안 됨, 사유 전에는 안 됨으로 봄)

  function input() {
    const t = H.today(), R = H.rooms(), S = { today: t, to: (H.idx() || {}).to || "", rooms: {}, stays: {}, block: {}, ready: {}, inn: {}, fixed: F.fixed || {} };
    Object.keys(R).forEach(id => { const r = R[id]; S.rooms[id] = { b: r.b, type: r.sheetType || r.type || "", cap: +((/(\d)\s*인/.exec(r.sheetType || r.type || "") || [])[1] || 0) };
      S.stays[id] = H.spans(id).map(x => x.mark ? [x.start, x.co, 1] : [x.start, x.co]);
      const p = H.phase(id); if (p === "in" || p === "stay") S.inn[id] = 1;
      const why = r.hid ? "예약표에서 숨긴 방" : H.block(id) || (p === "ask" ? "확인 필요" : p === "noshow" ? "노쇼" : H.ext(id) ? "연장" : ""); if (why) S.block[id] = why;
      if (p === "due") S.ready[id] = "dueout"; else { const c = H.stage(id); if (c) S.ready[id] = c; } });
    // 오늘 룸체인지로 손님이 들어간 방(예약표가 아직 안 바뀐 동안)은 비어 보여도 뺀다
    H.moved(F.id).forEach(id => { S.block[id] = "룸체인지로 손님이 들어간 방"; });
    delete S.block[F.id]; return S;
  }
  function calc() {
    const S = input(), k = [F.id, F.why && own(F.why), F.mode, F.ms, H.stamp(), JSON.stringify([S.fixed, S.block, S.ready, S.inn])].join("|"); if (memo && memo.k === k && Date.now() - memo.at < 20000) return memo;   // 방 상태(다른 룸체인지 · 청소 · 판매 중지)가 바뀌면 바로 다시 찾는다
    const me = (S.stays[F.id] || []).find(x => !x[2] && x[0] <= S.today && S.today < x[1]), rq = { room: F.id, from: S.today, oldOk: own(F.why), ms: F.ms || 800 };
    const f = T.find(S, rq), p = !f.none && !f.fit.length && (!f.clean.length || F.mode === "plan") ? T.plan(S, rq) : null;
    return memo = { k, at: Date.now(), S, f, p, me, typed: !!ty(H.rooms()[F.id]) };
  }
  const free = (M, r) => { const x = (M.S.stays[r] || []).filter(y => y[0] >= M.f.to).map(y => y[0]).sort()[0]; return x ? md(x) + "까지 비어 있음" : "뒤 예약 없음"; };
  const CL = { insp: "인스펙 대기", cleaning: "청소 중", dirty: "정비 전", norec: "정비 확인", dueout: "퇴실 전" };
  const radio = (r, h, on) => `<li${on ? ' class="on"' : ""}><label><input type="radio" name="rmPick" value="${esc(r)}"${on ? " checked" : ""}><span class="rmt"><b>${h[0]}</b> <span>${h[1]}</span></span></label></li>`;
  const manual = (on, open) => `<li class="rmno${on ? " on" : ""}"><label><input type="radio" name="rmPick" value=""${on ? " checked" : ""}><span class="rmt"><b class="s">다른 호수 직접 적기</b></span></label><div class="rmnof"${on || open ? "" : " hidden"}>${H.roomPick(F.no, F.b)}</div></li>`;
  const act = (main, side) => `<div class="go">${main}${side || ""}<button type="button" class="btn" data-rcroom="cancel" data-id="${esc(F.id)}">취소</button></div>`;
  const HAND = `<button type="button" class="btn" data-rmv="hand">호수 직접 적기</button>`;
  const saveBtn = r => `<button type="button" class="btn main" data-rcroom="save" data-id="${esc(F.id)}">${r ? esc(no(r)) + "호로 룸체인지" : "룸체인지 등록"}</button>`;
  const two = m => !!m.year && !(H.oneBook && H.oneBook());   // 연말을 걸친 투숙이 두 예약표에 나뉘어 있는 때만(결정 624: 지금은 한 해 예약표만 씀)
  const step = (m, i, cls, end) => `<li class="${cls}"><span class="n">${cls === "done" ? CK : i + 1}</span><div><b>${esc(no(m.from))} → ${esc(no(m.to))}</b> <span class="${m.lead ? "me" : ""}">${m.s === H.today() ? "오늘" : md(m.s)}~${md(m.e)} · ${nights(m)}박${m.lead ? " · 이 손님" : ""}${two(m) ? ` · <em>${m.s.slice(0, 4)} · ${m.e.slice(0, 4)} 두 파일</em>` : ""}${m.swap ? ` · <em>맞바꾸기 — 같은 표시끼리 함께</em>` : ""}</span></div>${end || "<i></i>"}</li>`;

  // 적는 중에 창이 다시 그려져도(다른 직원의 저장) 커서를 쓰던 칸으로. 값은 F에서 다시 그린다
  function hold() {
    const a = doc && doc.activeElement; if (!a || !a.id || !a.closest(".rmv")) return; const sel = a.selectionStart == null ? null : [a.selectionStart, a.selectionEnd];
    queueMicrotask(() => { const n = doc.getElementById(a.id), now = doc.activeElement; if (!n || n === a || (now && now !== doc.body && now.id !== "dlg")) return; n.focus({ preventScroll: true }); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) {} });
  }
  // 객실 창 [룸체인지] 안
  function box(id) {
    if (F.id !== id) F = { id }; else hold();
    const P = plan(id); if (P) return check(P);
    const M = calc(), f = M.f, head = `<label class="f">사유(꼭 고름)<select id="rcRmWhy" required>${H.whyOpts(F.why)}</select></label>`, foot = `<label class="f">메모(하자 내용 등)<input id="rcRmMemo" maxlength="80" placeholder="손님 이름 · 연락처는 적지 마세요" value="${esc(F.memo || "")}"></label>`;
    const at = H.resv(), src = `<p class="q">${at ? "예약표 " + esc(at) + " 자료로 찾았습니다. " : ""}분홍 칸과 「고정」 메모는 OPS가 모릅니다. 예약표에서 한 번 봐 주세요.${f.unknown ? ` 타입을 몰라 뺀 방 ${f.unknown}실.` : ""}</p>`;
    const wrap = h => `<div class="rmv rcbox" data-id="${esc(id)}">${head}${h}</div>`, ti = (t, q) => `<strong class="tth">${t}</strong>${q ? `<p class="q">${q}</p>` : ""}`, only = (t, q) => { F.pick = ""; return wrap(ti(t, q) + `<ul>${manual(true)}</ul>${foot}${act(saveBtn(""))}`); };
    // 연장한 방: 새 퇴실일은 예약표를 고쳐야 안다. 같은 날 들어올 예약이 겹쳐 있으면 그 예약의 박수로 잘못 찾게 되므로 여기서 멈춘다
    if (H.ext(id) && !(M.me && M.me[0] < M.S.today)) return only("연장한 방입니다.", "예약표에 새 퇴실일을 적으면 " + esc(H.wait) + " 뒤에 옮길 방을 찾아 드립니다. 급하면 호수를 직접 적어 주세요.");
    if (f.none) return only("예약표에 오늘 밤 숙박이 없습니다.", "몇 박이 필요한지 몰라 방을 찾지 못합니다. 호수를 직접 적어 주세요.");
    if (!M.typed) return only("이 방의 타입을 모릅니다.", "같은 타입 방을 찾지 못합니다. 호수를 직접 적어 주세요.");
    if (F.mode === "hand") return only(`${esc(no(id))}호에서 옮길 호수`, "같은 타입이 아니면 등록하기 전에 한 번 물어봅니다.");
    const span = `${M.me && M.me[0] === M.S.today && ["due", "arrive"].includes(H.phase(id)) ? "오늘 들어올 손님의" : "남은"} ${f.nights}박(${md(M.S.today)}~${md(f.to)})`, beyond = f.beyond ? ` ${md(M.S.to)} 뒤의 예약은 아직 몰라 확인하지 못했습니다.` : "";
    if (f.fit.length) {
      const L = f.fit.slice(0, F.more ? 30 : 4); const lost = F.pick && !f.fit.some(x => x.room === F.pick) ? F.pick : ""; if (lost) F.lost = lost; if (F.pick == null || lost) F.pick = (f.fit.find(x => !x.note) || { room: "" }).room;
      return wrap(ti(`${esc(no(id))}호에서 옮길 방`, `같은 타입 가운데 ${span}이 통째로 비고 청소가 끝난 방입니다.${beyond}`) + (F.lost ? `<p class="w" role="status">고르셨던 ${esc(no(F.lost))}호는 그 사이 쓸 수 없게 되어 뺐습니다. 방을 다시 봐 주세요.</p>` : "") + `<ul>${L.map(x => radio(x.room, [esc(no(x.room)) + "호", free(M, x.room) + (x.note ? " · <em>특이사항 — 예약표 확인</em>" : "")], F.pick === x.room)).join("")}${manual(F.pick === "")}</ul>${f.fit.length > L.length ? `<button type="button" class="lnk" data-rmv="more">같은 타입 ${f.fit.length - L.length}실 더 보기</button>` : ""}${src}${foot}${act(saveBtn(F.pick))}`);
    }
    if (f.clean.length && F.mode !== "plan") {
      if (!f.clean.some(x => x.room === F.pick)) F.pick = f.clean[0].room; const n = no(F.pick), hand = HAND;
      return wrap(ti(`${esc(n)}호를 먼저 청소하면 들어갈 수 있습니다.`, `같은 타입에서 청소가 끝난 방 가운데 ${f.nights}박이 비는 방이 없습니다.${beyond}`) + `<ul>${f.clean.map(x => radio(x.room, [esc(no(x.room)) + "호", free(M, x.room) + ` · ${CL[x.ready] || ""}`], F.pick === x.room)).join("")}</ul>
        <p>${esc(H.bld(F.pick))} 키핑에 갈 알림: <b>「${esc(n)}호 먼저 청소해 주세요 — 룸체인지 대기」</b></p>${src}
        <div class="go">${F.asked === F.pick ? `<p class="ok" role="status">✓ 키핑에 요청했습니다. 청소가 끝나면 이 창에 바로 옮길 방으로 나옵니다.</p>` : `<button type="button" class="btn main" data-rmv="clean">키핑에 먼저 청소 요청</button>`}<button type="button" class="btn" data-rmv="plan">예약 옮겨서 찾기</button>${hand}<button type="button" class="btn" data-rcroom="cancel" data-id="${esc(id)}">취소</button></div>`);
    }
    const p = M.p, A = p && p.plans[(F.alt || 0) % (p.plans.length || 1)];
    if (A) return wrap(ti(`바로 들어갈 방이 없습니다. 예약 ${A.count}건을 먼저 옮기면 ${esc(no(A.to))}호에 들어갑니다.`, "같은 타입 안에서, 아직 입실하지 않은 예약만 옮깁니다." + beyond) + `<ol>${A.steps.map((m, i) => step(m, i, "", m.lead ? "" : `<button type="button" class="btn sm" data-rmv="fix" data-k="${esc(m.from + "|" + m.s)}">못 옮김</button>`)).join("")}</ol>
      <p class="w">예약표에서 분홍 칸이거나 메모에 「고정」 · 층 요청이 있으면 [못 옮김]을 누르세요. 그 예약을 빼고 다시 찾습니다.</p>${at ? `<p class="q">예약표 ${esc(at)} 자료로 찾았습니다.</p>` : ""}${foot}${act(`<button type="button" class="btn main" data-rmv="start">이 순서로 시작</button>`, p.plans.length > 1 ? `<button type="button" class="btn" data-rmv="alt">다른 방법 보기(${p.plans.length - 1})</button>${HAND}` : HAND)}`);
    // 답이 없을 때: 까닭 + 중간에 한 번 옮기는 길 · 모자란 방
    const full = p.full || [], why = !f.peers ? "같은 타입 방이 없습니다." : full.length ? `같은 타입 방이 모두 찼습니다(${md(full[0])}${full.length > 1 ? " 외 " + (full.length - 1) + "일" : ""}).` : p.done ? "같은 타입에는 옮길 자리가 없습니다." : "시간 안에 다 찾아보지 못했습니다.";
    const q = !f.peers ? "다른 타입으로 옮기려면 호수를 직접 적어 주세요." : full.length ? "예약을 옮겨도 자리가 나지 않습니다." : p.done ? "예약을 5건까지 옮겨도 자리가 나지 않습니다." : "[더 찾아보기]를 누르면 조금 더 오래 찾습니다.";
    const L = []; if (p.split) L.push([p.split.a, `${esc(no(p.split.a))} → ${esc(no(p.split.b))}`, `${md(p.split.on)}에 한 번 더 옮김`]); p.near.forEach(x => { if (L.length < 3 && !(p.split && p.split.a === x.room)) L.push([x.room, esc(no(x.room)) + "호", `${x.nights}박까지 됨 · ${x.short === 1 ? "하루" : x.short + "일"} 모자람`]); });
    if (F.pick == null || (F.pick && !L.some(x => x[0] === F.pick))) F.pick = L.length ? L[0][0] : "";
    return wrap(ti(why, q + beyond) + `<ul>${L.map(x => radio(x[0], [x[1], x[2]], F.pick === x[0])).join("")}${manual(F.pick === "")}</ul>${src}${foot}${act(F.pick ? `<button type="button" class="btn main" data-rcroom="save" data-id="${esc(id)}">${esc(no(F.pick))}호로 먼저 옮기기</button>` : saveBtn(""), p.done ? "" : `<button type="button" class="btn" data-rmv="longer">더 찾아보기</button>`)}`);
  }

  // ---------- 예약표에서 고칠 순서(이 기기에만 저장) ----------
  const KEY = "rcPlan", okStep = m => m && [m.from, m.to, m.s, m.e].every(x => typeof x === "string") && /^\d{4}-\d\d-\d\d$/.test(m.s) && /^\d{4}-\d\d-\d\d$/.test(m.e); let ram = null;   // ram = 이 기기에 저장이 안 될 때(공간 없음 · 막힘) 화면이 켜져 있는 동안만
  const all = () => { let L = ram; if (!L) try { L = JSON.parse(H.mem.get(KEY, "[]")); } catch (e) {} return Array.isArray(L) ? L.filter(p => p && p.at > Date.now() - 7 * 864e5 && Array.isArray(p.steps) && p.steps.length && p.steps.every(okStep)) : []; },   // 모양이 깨진 줄은 없는 것으로(창이 안 열리지 않게)
    put = L => { const v = JSON.stringify(L); H.mem.set(KEY, v); ram = H.mem.get(KEY, "[]") === v ? null : L; };
  const plan = id => all().find(p => p.room === id) || null;
  // 다 고쳐졌나: 새 방에 그 날짜의 숙박이 있고, 옛 방에는 없음. 이 손님은 새 방에 그 기간을 덮는 숙박이 있으면(칸을 나눠 적든 통째로 옮기든)
  function moved(m) { if (m.see != null) return OPS.Tetris.moved(m, H.sheet(m.to), H.sheet(m.from)); const A = H.sheet(m.to), B = H.sheet(m.from); return m.lead ? A.some(x => x[0] <= m.s && x[1] >= m.e) && !B.some(x => x[0] <= m.s && x[1] >= m.e) : A.some(x => x[0] === m.s && x[1] === m.e) && !B.some(x => x[0] === m.s && x[1] === m.e); }
  function sync(p) { let ch = 0; p.steps.forEach(m => { if (m.see === "") return; const ok = moved(m); if (ok && !m.ok) { m.ok = Date.now(); ch = 1; } else if (!ok && m.ok) { m.ok = 0; ch = 1; } }); if (ch) put(all().map(x => x.room === p.room ? p : x)); return p; }
  function check(p) {
    sync(p); const n = p.steps.filter(m => m.ok).length, N = p.steps.length, cur = p.steps.findIndex(m => !m.ok), end = n === N;
    return `<div class="rmv rcbox" data-id="${esc(p.room)}"><strong class="tth">${end ? "예약표를 모두 고쳤습니다." : `예약표에서 ${cur + 1}번을 고쳐 주세요`} <span>${n}/${N} 끝남</span></strong>
      <p class="q">${end ? "윙스와 메모만 확인하면 끝입니다." : `고치면 ${esc(H.wait)} 뒤에 저절로 체크됩니다. 순서대로 하면 겹치지 않습니다.`}</p>
      <ol>${p.steps.map((m, i) => step(m, i, m.ok ? "done" : i === cur ? "now on" : "", m.see === "" ? `<button type="button" class="btn sm" data-rmv="did" data-i="${i}" aria-pressed="${!!m.ok}">${m.ok ? "✓ " + esc(H.hm(m.ok)) : "고쳤음"}</button>` : m.ok ? `<i class="t">${esc(H.hm(m.ok))}</i>` : "")).join("")}</ol>${p.steps.some(m => m.see === "" && !m.ok) ? `<p class="w">날짜가 같은 예약끼리 바꾸면 OPS가 알아볼 수 없습니다. 고친 뒤 [고쳤음]을 눌러 주세요.</p>` : ""}
      <label class="ck"><input type="checkbox" data-rmv="memo"${p.memo ? " checked" : ""}><span><b>메모 확인</b> 옮기는 예약의 메모에 고정 · 고층 · 저층 · 객실 이동이 있는지 봤습니다.</span></label>
      <label class="ck"><input type="checkbox" data-rmv="wings"${p.wings ? " checked" : ""}><span><b>윙스 배정</b> ${N}건도 바꿨습니다. OPS는 윙스를 바꾸지 못합니다.</span></label>
      ${ram ? `<p class="w" role="status">이 기기에 저장하지 못했습니다. 화면을 닫으면 사라집니다. 지금 [고칠 순서 복사]를 눌러 채팅에 붙여 주세요.</p>` : `<p class="q">이 순서는 이 기기에만 남습니다. 교대할 때는 [고칠 순서 복사]로 채팅에 붙여 주세요.</p>`}
      <div class="go">${end && p.memo && p.wings ? `<button type="button" class="btn main" data-rmv="done">다 끝냈습니다</button>` : `<button type="button" class="btn main" data-rmv="copy">고칠 순서 복사</button>`}<button type="button" class="btn" data-rmv="stop">그만두기</button></div></div>`;
  }
  const text = p => `[예약표에서 고칠 순서] ${H.bld(p.room)}\n` + p.steps.map((m, i) => `${i + 1}. ${no(m.from)} → ${no(m.to)} ${md(m.s)}~${md(m.e)} ${nights(m)}박${m.lead ? " (룸체인지 손님)" : ""}${two(m) ? " · " + m.s.slice(0, 4) + " · " + m.e.slice(0, 4) + " 두 파일" : ""}${m.swap ? " · 맞바꾸기(함께)" : ""}${m.ok ? " ✓" : ""}`).join("\n") + "\n윙스 배정도 함께 바꾸고, 메모의 고정 · 층 요청을 확인해 주세요.";

  const again = () => H.again(F.id);
  async function click(b) {
    const a = b.dataset.rmv;
    if (a === "more") { F.more = 1; return again(); }
    if (a === "plan") { F.mode = "plan"; F.pick = null; return again(); }
    if (a === "hand") { F.mode = "hand"; again(); const n = doc.getElementById("rcRmToNo"); if (n) n.focus(); return; }
    if (a === "alt") { F.alt = (F.alt || 0) + 1; return again(); }
    if (a === "longer") { F.ms = 6000; return again(); }
    if (a === "fix") { F.fixed = Object.assign({}, F.fixed, { [b.dataset.k]: 1 }); F.alt = 0; return again(); }
    if (a === "clean") { const r = F.pick; b.disabled = true; try { await H.askClean(r); F.asked = r; } catch (e) { H.flash("키핑에 요청하지 못했습니다: " + ((e && e.message) || e)); } b.disabled = false; return again(); }
    if (a === "start") {
      if (!H.why(F.why)) { H.flash("사유를 골라 주십시오."); const w = doc.getElementById("rcRmWhy"); if (w) w.focus(); return; }
      const M = calc(), A = M.p && M.p.plans[(F.alt || 0) % (M.p.plans.length || 1)]; if (!A) return again();
      memo = null; const M2 = calc(), B = M2.p && M2.p.plans.find(x => JSON.stringify(x.moves) === JSON.stringify(A.moves)); if (!B) { H.flash("그 사이 예약표가 바뀌었습니다. 다시 찾은 순서를 봐 주세요."); F.alt = 0; return again(); }   // 누르기 직전에 한 번 더 찾아 같은지 본다
      b.disabled = true; const id = F.id, ok = await H.register(id, A.to, F.why, F.memo || ""); b.disabled = false; if (!ok) return;
      put(all().filter(p => p.room !== id).concat({ room: id, to: A.to, at: Date.now(), steps: OPS.Tetris.mark(M2.S.stays, A.steps).map(m => ({ from: m.from, to: m.to, s: m.s, e: m.e, lead: m.lead ? 1 : 0, swap: m.swap ? 1 : 0, year: m.year ? 1 : 0, ok: 0, see: m.see, nt: m.nt, nf: m.nf, a0: m.a0 })) })); H.open(id); return;
    }
    const id = b.closest(".rmv").dataset.id, p = plan(id); if (!p) return;
    if (a === "copy") { H.flash(await H.copy(text(p)) ? "고칠 순서를 복사했습니다. 채팅에 붙여 넣으면 됩니다." : "복사하지 못했습니다."); return; }
    if (a === "did") { const m = p.steps[+b.dataset.i]; if (m) m.ok = m.ok ? 0 : Date.now(); put(all().map(x => x.room === id ? p : x)); return again(id); }
    if (a === "memo" || a === "wings") { p[a] = b.checked ? 1 : 0; put(all().map(x => x.room === id ? p : x)); return again(id); }
    if (a === "stop" && !(await H.ask(id, p.steps.filter(m => m.ok).length))) return;
    if (a === "stop" || a === "done") { put(all().filter(x => x.room !== id)); F = {}; H.close(id); }
  }
  if (doc) {
    doc.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-rmv]"); if (!b || !H) return; if (b.type !== "checkbox") e.preventDefault(); click(b); });
    doc.addEventListener("change", e => { const t = e.target; if (!H || !t.closest || !t.closest(".rmv")) return;
      if (t.name === "rmPick") { F.pick = t.value; F.lost = ""; again(); if (!t.value) { const n = doc.getElementById("rcRmToNo"); if (n) n.focus(); } }
      else if (t.id === "rcRmToB") F.b = t.value;
      else if (t.id === "rcRmWhy") { const a = own(F.why); F.why = t.value; if (own(F.why) !== a) { F.alt = 0; again(); } } });
    doc.addEventListener("input", e => { const t = e.target; if (!H || !t.closest || !t.closest(".rmv")) return; if (t.id === "rcRmMemo") F.memo = t.value;
      if (t.id === "rcRmToNo") { F.no = t.value; if (F.pick !== "") { F.pick = ""; const r = t.closest("li").querySelector('[name="rmPick"]'); if (r) r.checked = true; } } });
  }
  OPS.RoomMove = { init: h => { H = h; }, box, text, plan: id => H ? plan(id) : null, pick: () => F.pick || "", form: () => F, reset: () => { F = {}; memo = null; },
    // 직접 적은 방의 타입 경고(결정 600): 같으면 없음
    warn(from, to) { const R = H.rooms(), a = R[from], b = R[to], g = x => ({ b: x.b, type: x.sheetType || x.type || "", cap: +((/(\d)\s*인/.exec(x.sheetType || x.type || "") || [])[1] || 0) }); if (!a || !b) return null;
      const k = T.kind({ rooms: { a: g(a), b: g(b) } }, "a", "b"); if (!k.why) return null; const n = no(to), A = ty(a) || "모름", B = ty(b) || "모름", bl = a.b !== b.b ? ` · ${H.bld(from)} → ${H.bld(to)}` : "";
      return { k: "type", ko: k.why === "unknown" ? `${n}호가 같은 타입인지 모릅니다: ${A} → ${B}${bl}` : `${n}호는 타입이 다릅니다${k.why === "small" ? "(더 작은 방)" : ""}: ${A} → ${B}${bl}`, en: `Room ${n} is ${k.why === "unknown" ? "of unknown type" : k.why === "small" ? "a smaller, different type" : "a different type"}: ${A} → ${B}` }; } };
})(typeof window !== "undefined" ? window : globalThis);
