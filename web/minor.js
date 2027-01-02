/* [web] 미성년 투숙(대표 결정 641, 원문 · 범위 = docs/미성년투숙-641-설계.md 0장, DB 규칙 0126)
   - 객실 창 「예약자 정보」 안: [미성년 손님 등록] → [안내와 동의서 보내기] → 「안내 보냄」(누가 · 언제)
   - 안내 글 = 「템플릿」에서 제목에 "미성년"이 든 글(고치는 곳 하나). 동의서 = 서버에 둔 지금 쓰는 파일 그대로(대표 계정이 넣음). 둘 다 저장소에 없다
   - OPS가 직접 보내지 않는다: 휴대폰은 공유 창에 글과 파일을 넘기고, PC는 글을 복사하고 파일을 받아 직원이 붙인 뒤 [보냈습니다]
   - 볼 사람: 프론트 · 관리 · OWNER 개인 계정(서버가 다시 막음). 이 기기에 저장하지 않는다. 0126 전(함수 없음)이면 아무것도 보이지 않는다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, D = document;
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LN = { ko: "한국어", en: "English", ja: "日本語", zh: "中文" }, MAX = 1.5e6, MIME = ["image/png", "image/jpeg", "application/pdf"];
  const S = { off: false, rows: new Map(), form: undefined, formErr: "", dlg: null, busy: false, msg: new Map() };
  const can = () => !!(OPS.SB && OPS.Guest && OPS.Guest.can()) && !["HK", "FM"].includes(OPS.viewRole ? OPS.viewRole() : "");
  const key = (room, ci) => room + "|" + ci, A = () => OPS.Auth || {}, host = () => M.host || {};
  const hm = t => { const d = new Date(Date.parse(t) + 9 * 36e5).toISOString(), n = new Date(Date.now() + 9 * 36e5).toISOString(); return (d.slice(0, 10) === n.slice(0, 10) ? "" : +d.slice(5, 7) + "/" + +d.slice(8, 10) + " ") + d.slice(11, 16); };
  const fail = e => { const m = e && e.message; return m && /[가-힣]/.test(m) ? m : "서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요."; };
  async function rpc(fn, a) { const { data, error } = await OPS.SB.rpc(fn, a || {}); if (error) { if (error.code === "PGRST202" || error.code === "42883" || /Could not find the function/.test(error.message || "")) S.off = true; throw error; } return data; }
  // 객실 창을 통째로 다시 그리지 않고 이 칸만 바꾼다(누르던 단추 · 적던 글이 사라지지 않게)
  const changed = () => { paint(); const b = D.getElementById("mnBox"); if (!b) return; const h = roomHtml(b.dataset.r, b.dataset.c, b.dataset.n), f = b.contains(D.activeElement) ? D.activeElement.dataset.mn : ""; if (!h) return b.remove(); b.outerHTML = h; if (f) { const n = D.querySelector(`#mnBox [data-mn="${f}"]:not([disabled])`) || D.querySelector("#mnBox button:not([disabled])"); if (n) n.focus({ preventScroll: true }); } };

  function row(room, ci) {   // 창을 열 때 읽고 1분마다 새로
    const k = key(room, ci), x = S.rows.get(k); if (x && (x.busy || Date.now() - x.at < 6e4)) return x;
    const n = { busy: true, at: Date.now(), v: x && x.v }; S.rows.set(k, n);
    rpc("minor_get", { p_room: room, p_ci: ci }).then(v => { if (S.rows.get(k) === n) S.rows.set(k, { at: Date.now(), v }); changed(); }, e => { if (S.rows.get(k) === n) S.rows.set(k, { at: Date.now(), v: n.v, err: fail(e) }); changed(); });
    return n;
  }
  async function act(room, ci, what, lang) {
    if (S.busy) return false; S.busy = true; const k = key(room, ci); S.msg.delete(k); changed(); let ok = false;
    try { const v = await rpc("minor_act", { p_room: room, p_ci: ci, p_act: what, p_lang: lang || null }); S.rows.set(k, { at: Date.now(), v }); ok = true; if (what === "off") S.msg.set(k, "✓ 등록을 취소했습니다."); }
    catch (e) { S.msg.set(k, fail(e)); const x = S.rows.get(k); if (x) x.at = 0; }
    S.busy = false; changed(); return ok;
  }
  // 동의서 파일: 창을 열 때 미리 받아 둔다(누른 그 순간 공유 창을 열어야 막히지 않음)
  function loadForm() {
    if (S.form !== undefined) return; S.form = null; S.formErr = "wait";
    rpc("minor_form").then(f => { S.formErr = ""; S.form = f ? toFile(f) : false; paint(); }, e => { S.form = undefined; S.formErr = fail(e); paint(); });
  }
  function toFile(f) { const b = atob(f.b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new File([u], f.name, { type: f.mime }); }
  async function putForm(file) {
    const X = S.dlg; if (!X || !file) return;
    if (!MIME.includes(file.type) || file.size > MAX) { X.msg = "PNG · JPG · PDF, 1.5MB까지 넣을 수 있습니다."; return paint(); }
    X.msg = "넣는 중…"; paint();
    try { const u = new Uint8Array(await file.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      S.form = toFile(await rpc("minor_form_put", { p_name: file.name.slice(-80), p_mime: file.type, p_b64: btoa(s) })); S.formErr = ""; X.msg = "✓ 동의서 파일을 넣었습니다."; }
    catch (e) { X.msg = fail(e); }
    paint();
  }
  const phone = f => { try { return !!(f && G.matchMedia("(pointer:coarse)").matches && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };

  function roomHtml(room, ci, name) {
    if (!can() || S.off) return ""; const x = row(room, ci), v = x.v, k = key(room, ci), m = S.msg.get(k); if (S.off) return "";
    const at = `data-mnr="${esc(room)}" data-ci="${esc(ci)}"`, dis = S.busy ? " disabled" : "", say = m || x.err;
    const who = `<span class="mnwho">${+ci.slice(5, 7)}/${+ci.slice(8, 10)} 입실 손님</span>`;   // 나가는 손님과 들어올 손님이 있는 날 어느 쪽인지
    let h;
    if (!v) h = `<h4>미성년 투숙 ${who}</h4>${say ? "" : `<p>불러오는 중…</p>`}`;
    else if (!v.on) h = `<h4>미성년 투숙 ${who}</h4><p>미성년 손님이 있으면 등록하세요. <b>${+ci.slice(0, 4) - 18}년생이거나 더 어린 손님</b>입니다.</p><button type="button" class="btn sm" data-mn="reg" ${at}${dis}>미성년 손님 등록</button>`;
    else {
      const mine = A().owner || A().head || (v.uid && v.uid === A().uid), off = mine ? `<button type="button" class="lnk" data-mn="off" ${at}${dis}>등록 취소</button>` : "", L = /^[^가-힣]*[A-Za-z][^가-힣]*$/.test(name || "") ? "en" : "ko";
      const send = (c, t) => `<button type="button" class="${c}" data-mn="open" data-l="${L}" ${at}${dis}>${t}</button>`;
      h = `<h4>미성년 투숙 ${who}<span class="mnst${v.sentAt ? " ok" : ""}">${v.sentAt ? "✓ 안내 보냄" : "안내 안 보냄"}</span></h4>`
        + (v.sentAt ? `<div class="mnw"><span><b>${esc(hm(v.sentAt))} <span data-noi18n>${esc(v.sentBy || "직원")}</span></b> · ${esc(LN[v.lang] || "")}</span><span>${send("lnk", "다시 보내기")}${off}</span></div>`
          : `<div class="mnw"><span><b>미성년 손님 등록됨</b> ${esc(hm(v.at))} <span data-noi18n>${esc(v.by || "직원")}</span></span><span>${off}</span></div>${send("btn main", "안내와 동의서 보내기")}`)
        + `<p>체크인 때 받을 것: <b>보호자 동의서 · 가족관계증명서 · 부모님 신분증 · 본인 신분증</b><br>동성끼리만 가능합니다. 동행자도 성인인지 신분증을 확인하세요.</p>`;
    }
    return `<section class="mn" id="mnBox" data-r="${esc(room)}" data-c="${esc(ci)}" data-n="${esc(name || "")}">${h}${say ? `<p class="mnm" role="status">${esc(say)}</p>` : ""}</section>`;
  }

  // ---- 보내기 창 ----
  function dlg() { let d = D.getElementById("mnDlg"); if (!d) { d = D.createElement("dialog"); d.id = "mnDlg"; d.className = "mnd"; d.setAttribute("aria-label", "안내와 동의서 보내기"); d.addEventListener("close", () => { if (!d.open) S.dlg = null; }); D.body.appendChild(d); } return d; }
  function open(room, ci, l) { S.dlg = { room, ci, l, step: 0, msg: "" }; if (S.form === false) S.form = undefined; loadForm(); paint(); }
  const close = () => { S.dlg = null; const d = D.getElementById("mnDlg"); if (d && d.open) d.close(); };
  function view() {
    const X = S.dlg, T = host().texts ? host().texts(X.room, X.ci) : {}, ls = T ? Object.keys(T) : []; if (ls.length && !T[X.l]) X.l = T.ko ? "ko" : ls[0];
    const t = T && T[X.l], f = S.form || null, why = !T || S.formErr === "wait" ? "wait" : !t || !f || t.miss.length ? "no" : "";
    return { T, ls, t, f, why, ready: !why, ph: phone(f) };
  }
  function paint() {
    const X = S.dlg; if (!X) return; const d = dlg(), { T, ls, t, f, ready, ph } = view(), own = !!A().owner;
    const text = !T ? `<p>안내 글을 불러오는 중…</p>` : !t ? `<p class="mnm">안내 글이 아직 없습니다. 「템플릿」에 제목을 <b>미성년자 투숙 안내</b>로 넣어 주세요.</p>${host().edit && host().edit() ? `<button type="button" class="btn sm" data-mn="tpl">템플릿 열기</button>` : ""}`
      : `<div class="chips" role="group" aria-label="언어">${ls.map(l => `<button type="button" data-mn="lang" data-l="${l}" aria-pressed="${l === X.l}">${LN[l]}</button>`).join("")}</div><div class="mnt" data-noi18n tabindex="0">${esc(t.text)}</div>${t.miss.length ? `<p class="mnm">템플릿에서 빈칸을 채워 주세요: ${esc(t.miss.join(", "))}</p>` : `<button type="button" class="lnk" data-mn="copy">글 복사</button>`}`;
    const up = w => own ? `<label class="lnk mnup">${w}<input type="file" id="mnFile" accept="image/png,image/jpeg,application/pdf"></label>` : "";
    const file = f ? `<p class="mnf">첨부: <b data-noi18n>${esc(f.name)}</b> ${up("파일 바꾸기")}</p>` : S.formErr === "wait" ? `<p>동의서 파일을 불러오는 중…</p>` : S.formErr ? `<p class="mnm">${esc(S.formErr)}</p>` : `<p class="mnm">동의서 파일이 아직 없습니다.${own ? "" : " 대표 계정에서 한 번 넣어야 합니다."}</p>${up("동의서 파일 넣기")}`;
    const go = X.step ? `<button type="button" class="btn main" data-mn="sent"${S.busy ? " disabled" : ""}>보냈습니다</button>` : `<button type="button" class="btn main" data-mn="send"${ready && !X.share ? "" : " disabled"}>${ph || !ready ? "보내기" : "글 복사하고 파일 받기"}</button>`;
    const s = d.scrollTop, h = `<h3>안내와 동의서 보내기</h3>${text}${file}<div aria-live="polite">${X.msg ? `<p class="mnm">${esc(X.msg)}</p>` : ""}</div><div class="acts"><button type="button" class="btn" data-mn="close">${X.step ? "닫기" : "취소"}</button>${go}</div>`;
    if (d._h !== h || !d.open) { const foc = D.activeElement && d.contains(D.activeElement) ? D.activeElement.dataset.mn : ""; d._h = h; d.innerHTML = h; if (!d.open) d.showModal(); d.scrollTop = s; if (foc) { const n = d.querySelector(`[data-mn="${foc === "send" && X.step ? "sent" : foc}"]:not([disabled])`); if (n) n.focus({ preventScroll: true }); } }
  }
  const copy = t => host().copy ? host().copy(t) : Promise.resolve(false);
  function save(f) { const a = D.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.style.display = "none"; dlg().appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 6e4); }
  async function send() {
    const X = S.dlg, v = view(); if (!v.ready || X.share) return;
    if (v.ph) {
      X.share = true; X.msg = ""; let r = "";
      try { await navigator.share({ files: [v.f], text: v.t.text }); } catch (e) { r = e && e.name === "AbortError" ? "x" : "err"; }
      X.share = false; if (S.dlg !== X) return;
      if (r === "x") { X.msg = "공유 창을 닫았습니다. 다시 누르면 열립니다."; return paint(); }
      if (!r) { X.step = 1; X.msg = "손님에게 글과 파일이 모두 갔는지 보세요. 글이 빠졌으면 [글 복사]를 눌러 붙여 주세요. 다 보냈으면 [보냈습니다]를 누르세요."; return paint(); }
    }
    save(v.f); const ok = await copy(v.t.text); if (S.dlg !== X) return;
    X.step = 1; X.msg = (ok ? "글을 복사했고 동의서 파일을 받았습니다." : "동의서 파일을 받았습니다. 글은 길게 눌러 복사해 주세요.") + " 손님에게 붙여 보낸 뒤 [보냈습니다]를 누르세요."; paint();
  }
  D.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("[data-mn]"); if (!b || b.disabled) return; const a = b.dataset.mn, room = b.dataset.mnr, ci = b.dataset.ci, X = S.dlg;
    if (a === "reg" || a === "off") act(room, ci, a); else if (a === "open") open(room, ci, b.dataset.l);
    else if (!X) return; else if (a === "close") close(); else if (a === "lang") { X.l = b.dataset.l; X.step = 0; X.msg = ""; paint(); } else if (a === "tpl") { close(); if (host().goTpl) host().goTpl(); }
    else if (a === "copy") { const v = view(); if (v.t) { const ok = await copy(v.t.text); if (S.dlg === X) { X.msg = ok ? "✓ 글을 복사했습니다." : "복사하지 못했습니다. 글을 길게 눌러 복사해 주세요."; paint(); } } }
    else if (a === "send") send(); else if (a === "sent") { if (await act(X.room, X.ci, "sent", X.l)) { if (S.dlg === X) close(); } else if (S.dlg === X) { X.msg = S.msg.get(key(X.room, X.ci)) || ""; paint(); } }
  });
  D.addEventListener("change", e => { if (e.target.id === "mnFile") { const f = e.target.files && e.target.files[0]; e.target.value = ""; putForm(f); } });
  const M = OPS.Minor = { roomHtml, paint, host: null };
})(window);
