/* [web] 2026-12-08 「최근 내 기록 [되돌리기]」 — 잘못 누른 버튼을 본인이 바로 되돌린다(DB 규칙 0039 · 0047, 결정 35 · 61 = 가)
   - 객실 창 · 업무 창 · 불출 목록 · 단순 화면(청소 완료 등) 아래에 "최근 내 기록" 몇 줄을 보이고 줄마다 [되돌리기].
   - 목록 = 서버 함수 audit_mine(0047): 본인 개인 계정 줄만 · 값 없음(무엇을 했는지 이름만) · 손님 칸 없음.
     되돌리기 = audit_undo(0039): 누른 사람 권한으로 서버가 다시 판정(본인 · 충돌 "그 뒤에 ○○님이 바꿈"), 못 하면 그 이유를 그대로 보인다.
   - 서버에 audit_mine이 없거나(0039 · 0047 운영 적용 전) 공용 계정이면 아무것도 그리지 않는다(빈 자리 · 빈 단추 금지).
   - 자리: 화면이 slot(거르기)을 넣어 두면 이 파일이 알아서 채운다(화면 코드는 다시 그리기만 하면 됨). 같은 거르기는 8초 동안 다시 묻지 않는다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = x => String(x).padStart(2, "0");
  const hm = iso => { const t = new Date(new Date(iso).getTime() + 9 * 3600e3); return pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()); };
  const METHOD = { R: "바뀐 칸을 전 값으로", P: "메모를 바로 전 글로", V: "저장 직전 판으로", C: "취소 기록을 남김(원래 기록은 그대로)" };
  const TTL = 8000;
  let off = false;                       // 서버 함수 없음 · 공용 계정 → 이번 접속 동안 그리지 않음
  const cache = new Map();               // 거르기 → { at, rows, p(진행 중) }
  const msgs = new Map();                // 거르기 → 한 줄 안내(되돌렸습니다 · 거절 이유)
  const usable = () => !off && OPS.Auth && !OPS.Auth.view && OPS.Auth.kind === "personal" && OPS.SB && typeof OPS.SB.rpc === "function";

  async function rpc(fn, args) {
    const { data, error } = await OPS.SB.rpc(fn, args);
    if (error) {
      const e = new Error(error.message && /[가-힣]/.test(error.message) ? error.message : "처리하지 못했습니다. 잠시 뒤 다시 해 주십시오.");
      e.code = error.code; e.raw = error.message || ""; throw e;
    }
    return data;
  }
  const missing = e => e && (e.code === "PGRST202" || e.code === "42883" || e.code === "42501" || /Could not find the function/.test(e.raw || ""));

  function slot(f, title) {
    if (!usable()) return "";
    const k = JSON.stringify(f || {});
    return `<div class="mine" data-mine="${esc(k)}" data-mt="${esc(title || "최근 내 기록")}">${draw(k)}</div>`;
  }
  function draw(k, el) {
    const c = cache.get(k), rows = c && c.rows, m = msgs.get(k);
    if (!rows || (!rows.length && !m)) return "";
    const title = el ? el.dataset.mt : "최근 내 기록";
    const nm = typeof M.roomName === "function" ? M.roomName : () => "";
    return `<h4 class="mine-h">${esc(title)} <span class="sub">24시간 · 나만 보임</span></h4>
      ${m ? `<p class="mine-msg ${m.err ? "err" : ""}" role="status">${esc(m.t)}</p>` : ""}
      <ul class="mine-l">${rows.map(r => `<li><span class="mine-t">${hm(r.at)}</span> <span class="mine-w">${r.room && !k.includes('"room"') && nm(r.room) ? esc(nm(r.room)) + " · " : ""}${esc(r.label || "저장")}</span>
        ${r.undone ? `<span class="chip">되돌림</span>` : r.can ? `<button type="button" class="btn mine-u" data-mineundo="${r.id}">되돌리기</button>` : ""}</li>`).join("")}</ul>`;
  }
  async function get(k, force) {
    const c = cache.get(k);
    if (c && c.p) return c.p;
    if (c && !force && Date.now() - c.at < TTL) return c.rows;
    const p = rpc("audit_mine", { p: Object.assign({ limit: 3 }, JSON.parse(k)) })
      .then(d => { const rows = (d && d.rows) || []; cache.set(k, { at: Date.now(), rows }); return rows; })
      .catch(e => { if (missing(e)) off = true; cache.delete(k); return null; });
    cache.set(k, Object.assign({}, c || { at: 0, rows: null }, { p }));
    return p;
  }
  function paint(k) {
    document.querySelectorAll(".mine[data-mine]").forEach(el => { if (el.dataset.mine === k) el.innerHTML = off ? "" : draw(k, el); });
  }
  async function fill(el) {
    const k = el.dataset.mine; el.dataset.mineSeen = "1";
    if (!usable()) { el.innerHTML = ""; return; }
    await get(k); paint(k);
  }
  async function undo(btn) {
    const box = btn.closest(".mine"), k = box && box.dataset.mine, id = +btn.dataset.mineundo;
    const row = ((cache.get(k) || {}).rows || []).find(r => r.id === id); if (!row) return;
    btn.disabled = true;
    try {
      const pv = await rpc("audit_undo", { p_id: id, p_confirm: false });
      const L = ["이 기록을 되돌립니다.", "", hm(row.at) + " · " + (row.label || ""), "방법: " + (METHOD[pv.method] || pv.method)];
      if (pv.siblings) L.push("같은 때 함께 저장한 기록이 " + pv.siblings + "개 더 있습니다. 필요하면 차례로 되돌려 주십시오.");
      L.push("", pv.note || "OPS 안의 기록만 되돌립니다. 이미 나간 알림 · 문자는 되돌리지 못합니다.");
      const en = G.document.documentElement.lang === "en" && OPS.I18n;   // 확인 창은 화면 번역이 닿지 않아 여기서 바꾼다(룸메이드 영어 화면)
      if (!G.confirm(L.map(x => en ? OPS.I18n.tr(x) : x).join("\n"))) { btn.disabled = false; return; }
      await rpc("audit_undo", { p_id: id, p_confirm: true });
      msgs.set(k, { t: "되돌렸습니다(" + (row.label || "") + "). 이 일도 감사 기록에 남았습니다." });
      cache.clear();                     // 다른 자리(객실 창 · 목록)도 새로
    } catch (e) {
      msgs.set(k, { t: e.message, err: true });
    }
    await get(k, true); paint(k);
    setTimeout(() => { msgs.delete(k); paint(k); }, 8000);
  }

  // 화면이 다시 그려져 새 자리가 생기면 채운다(화면 코드에 따로 부르는 곳을 두지 않음)
  function scan(root) { (root || document).querySelectorAll(".mine[data-mine]:not([data-mine-seen])").forEach(fill); }
  function start() {
    if (start.on || typeof MutationObserver !== "function" || !document.body) return; start.on = true;
    new MutationObserver(() => scan()).observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-mineundo]"); if (b) { e.preventDefault(); e.stopPropagation(); undo(b); } }, true);
    scan();
  }
  const M = G.OPS_MINE = { slot, scan, start, roomName: null, _reset: () => { off = false; cache.clear(); msgs.clear(); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
