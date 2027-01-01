/* 새 예약표로 바꾸기(대표 결정 637, DB 규칙 0124 · 설계 docs/시트연동-파일찾기-637.md)
   화면 맨 위 한 줄: ① 쓰던 예약표가 조용하거나 안 보일 때, 직원이 적고 있는 다른 예약표 → [이 예약표로 바꾸기]  ② 바뀐 뒤 이틀 → 누가(저절로) · 언제 + [되돌리기]
   보는 사람 = 프론트 · 관리 · OWNER 개인 계정, 누르는 사람 = 프론트 · 관리 부서장 · OWNER(서버가 준 can, 서버가 다시 봄 — 다른 직원에게는 "부서장에게 알려 주세요"). 파일 번호는 오지 않고 열쇠만. 규칙이 아직 없거나 볼 수 없는 계정이면 조용히 아무것도 없음 */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, doc = G.document, H = 3600e3; let X = null, D = null, at = 0, busy = false, off = false, sending = false;
  const esc = s => X.esc(String(s == null ? "" : s)), en = () => X.en(), T = (k, e) => en() ? e : k;
  const hm = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  async function load(now) {
    if (!X || off || busy || !OPS.SB || !X.can() || (!now && Date.now() - at < 5 * 60e3)) return;
    busy = true; const b = JSON.stringify(D);
    try { const r = await OPS.readT(OPS.SB.rpc("resv_book")); if (r.error) { if (/^(PGRST202|42501|42883)$/.test(r.error.code || "")) { off = true; D = null; } } else { D = r.data || null; const A = OPS.Auth; if (D && A && A.view) D = Object.assign({}, D, { can: !!D.can && !!A.head, owner: false }); } }   // 직원 화면 보기(636): 서버는 대표로 답하므로 그 직원에게 보일 대로 맞춤
    catch (e) { /* 다음에 다시 — 앞서 읽은 것을 그대로 */ }
    at = Date.now(); busy = false; if (JSON.stringify(D) !== b) X.paint();
  }
  // 보일 후보: 서버가 하루 안에 읽어 봤고 우리 호수(90% 이상)인 것만. 쓰던 예약표가 보이면(조용할 뿐이면) 실제로 적고 있는 것만
  const cands = gone => !D ? [] : (D.cands || []).filter(c => c.fresh && !c.fail && c.rooms >= 90 && (gone || c.mods >= 2)).slice(0, 3);
  const say = c => T(`호수 ${c.rooms}% · 2주 예약 ${c.nights}% 같음${c.mods ? ` · ${c.mods}번 고쳐짐(마지막 ${hm(c.last)})` : ` · 마지막으로 고친 때 ${hm(c.mod)}`}`, `rooms ${c.rooms}% · next 2 weeks ${c.nights}% the same${c.mods ? ` · edited ${c.mods} times (last ${hm(c.last)})` : ` · last edited ${hm(c.mod)}`}`);
  const tell = () => `<span class="rbtell">${T("부서장에게 알려 주세요", "Please tell your manager")}</span>`;
  // s = { quiet: 오래 그대로 알림 중, gone: 안 보임 }
  function top(s) {
    if (!X || !X.can() || !OPS.SB) return ""; load();
    if (!D) return ""; let h = ""; const l = D.last;
    if (l && l.act === "switch" && l.undo && Date.now() - Date.parse(l.at) < 48 * H) h += `<div class="stale resvbk" role="status" data-noi18n>${T(`읽는 예약표를 <b>「${esc(l.to)}」</b>로 바꿨습니다 · ${l.how === "auto" ? "저절로" : esc(l.by || "직원")} · ${hm(l.at)}<br>틀렸으면 →${D.can ? ` 앞의 것 「${esc(l.from)}」로` : ""}`, `Now reading <b>${esc(l.to)}</b> · ${l.how === "auto" ? "automatic" : esc(l.by || "staff")} · ${hm(l.at)}<br>If wrong →${D.can ? ` back to ${esc(l.from)}` : ""}`)} ${D.can ? `<button type="button" class="btn sm" data-rbundo="${+l.id}"${sending ? " disabled" : ""}>${T("되돌리기", "Undo")}</button>` : tell()}</div>`;
    if (s.quiet || s.gone) { const L = cands(s.gone); if (L.length) h += `<div class="stale resvbk" role="alert" data-noi18n><b>${s.gone ? T("어느 예약표를 읽을까요?", "Which reservation sheet should OPS read?") : T("새 예약표로 옮기셨나요?", "Did you move to a new reservation sheet?")}</b>${L.map(c => `<div class="rbk"><span>「${esc(c.name)}」<small>${esc(say(c))}${c.nights < 95 ? T(" · 예약이 많이 달라 오래된 복사본일 수 있음", " · may be an old copy") : ""}</small></span>${D.can ? `<button type="button" class="btn sm" data-rbpick="${esc(c.key)}"${sending ? " disabled" : ""}>${T("이 예약표로 바꾸기", "Read this sheet")}</button>` : tell()}</div>`).join("")}</div>`; }
    return h;
  }
  async function call(fn, arg, okMsg) {
    if (sending) return; sending = true; X.paint();
    try { const { data, error } = await OPS.SB.rpc(fn, arg); if (error) throw error; X.flash(okMsg(data)); }
    catch (e) { const m = String((e && e.message) || ""); X.flash(/[가-힣]/.test(m) ? m : T("바꾸지 못했습니다 — 인터넷을 확인하고 다시 눌러 주세요", "Not changed — check the connection and try again")); }
    sending = false; await load(true); X.paint();
  }
  if (doc) doc.addEventListener("click", async e => {
    const p = e.target.closest && e.target.closest("[data-rbpick],[data-rbundo]"); if (!p || !X || !D || !D.can) return;
    if (p.dataset.rbundo) return call("resv_book_undo", { p_id: +p.dataset.rbundo }, () => T("되돌렸습니다 — 10분쯤 뒤 앞의 예약표로 다시 읽습니다", "Undone — the previous sheet is read in about 10 minutes"));
    const c = (D.cands || []).find(x => x.key === p.dataset.rbpick); if (!c) return;
    const w = [{ k: "resv_book", ko: `앞으로 「${c.name}」만 읽습니다. 지금 것 「${D.now || "—"}」에 적는 것은 OPS에 나오지 않습니다`, en: `OPS will read only ${c.name}. Edits in ${D.now || "the current sheet"} will not appear` }];
    if (c.nights < 95) w.push({ k: "resv_book_diff", ko: `앞으로 2주 예약이 ${c.nights}%만 같습니다 — 오래된 복사본이 아닌지 먼저 확인하세요`, en: `Only ${c.nights}% of the next two weeks match — check it is not an old copy` });
    if (!(await X.ask({ ws: w, act: "resv_book", q: "이 예약표로 바꿀까요?", qEn: "Switch to this sheet?", go: "바꾸기", goEn: "Switch", full: true }))) return;
    call("resv_book_pick", { p_key: c.key }, () => T("바꿨습니다 — 10분쯤 뒤 새 예약표가 반영됩니다", "Switched — the new sheet appears in about 10 minutes"));
  });
  // 예약표 칩을 눌렀을 때의 창: 지금 읽는 예약표 이름 · OWNER는 저절로 바꾸기 켜고 끄기(지켜본 결과와 함께)
  function dlg() { load(); if (!D || !D.now) return "";
    return `<p class="sub">${T(`지금 읽는 예약표: 「${esc(D.now)}」`, `Reading: ${esc(D.now)}`)}</p>` + (D.owner ? `<p class="sub">${T(`새 예약표로 저절로 바꾸기: <b>${D.auto ? "켜짐" : "꺼짐(지켜보는 중)"}</b>${!D.auto ? ` · 최근 30일에 바꿨을 것 ${+((D.would || {}).n || 0)}번` : ""}`, `Switch automatically: <b>${D.auto ? "on" : "off (watching)"}</b>`)} <button type="button" class="btn sm" data-rbauto="${D.auto ? 0 : 1}">${D.auto ? T("끄기", "Turn off") : T("켜기", "Turn on")}</button></p>` : ""); }
  if (doc) doc.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-rbauto]"); if (!b || !X) return; const on = b.dataset.rbauto === "1"; call("resv_book_auto_set", { p_on: on }, () => on ? T("켰습니다 — 확실할 때만 저절로 바꾸고 바로 알립니다", "On") : T("껐습니다", "Off")).then(() => X.dlg()); });
  OPS.ResvBook = { init: o => { X = o; }, top, dlg, load, _set: d => { D = d; at = Date.now(); } };
})(typeof window !== "undefined" ? window : globalThis);
