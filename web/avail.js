/* 「오늘 가능」 — 당일 불출 가능 수량(대표 결정 558 · 560 = A, 설계 docs/오늘불출가능-558-설계메모.md)
   숫자 둘: 지금 가능 = 적은 창고 수 − 그 뒤 불출 + 그 뒤 회수 / 퇴실 뒤 회수 예정 = 나가 있는 불출 중 오늘 퇴실하는 방의 것 + 키핑이 직접 더한 것
   남은 수는 저장하지 않고 늘 다시 센다. 0이어도 불출을 막지 않는다. 퇴실만으로는 더하지 않는다([회수함]을 눌러야 더함)
   저장(모음 stock의 따로 둔 문서 — DB 규칙 0110: 키핑 부서장 · 하우스맨 · 책임 매니저 · OWNER, 키핑은 담당 동만. 예전 린넨실 수 문서와 섞이지 않게 date 칸을 쓰지 않음):
     avc__동__날짜 { n_품목: {n, at, by}, told } · avr__동__불출id { how: all|part|move, items, lost, to, at } · avx__동__번호 { item, qty, no, day, back } · avg__동 { on: [품목] }
   화면: A 글 쓰는 칸 위 한 줄(web/chat.js #chatAv) · 처리 대기 불출 칸 · 채팅 결과 줄 · 키핑 카드. 객실 · 권한 값은 js/app.js가 init으로 넘긴다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, doc = G.document, COL = "stock";
  const DEF = ["topper", "blanket", "pillow", "mat", "scent"], LONG = { topper: "토퍼 세트" };
  // 세트 구성(질문 561 답 대기): 토퍼 1세트가 나가면 함께 줄어드는 품목. 비어 있으면 토퍼만 — 답이 오면 여기만 고친다. 예: { topper: { blanket: 1, pillow: 2 } }
  const SET = {};
  const BLD = ["main", "annex"];
  const esc = s => OPS.esc ? OPS.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nm = id => OPS.Desk ? OPS.Desk.itemName(id) : id, lg = id => LONG[id] || nm(id);
  const hm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const int = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(0, Math.min(999, n)) : null; };

  // ---------- 셈(순수 함수 — 시험 tools/qa/avail-test.js) ----------
  const qOf = (d, item) => { const I = d.items || {}; let q = I[item] || 0; Object.keys(SET).forEach(k => { if (k !== item && I[k] && SET[k][item]) q += I[k] * SET[k][item]; }); return q; };
  function remain(c, D, R, item) {
    if (!c) return null;                                    // 한 번도 안 적음 → 숫자를 지어내지 않는다
    let n = c.n, wait = 0;
    (D || []).forEach(d => {
      const q = qOf(d, item); if (!q) return;
      const end = d.cancel || d.fail, took = d.go || d.done, out = took ? took.at : null;
      if (end) { if (took && out <= c.at && end.at > c.at) n += q; return; }   // 적기 전에 들고 나갔다가 못 드리고 돌아온 것
      if (out == null) { n -= q; wait += q; }               // 접수만 = 창고에 있지만 이미 약속함
      else if (out > c.at) n -= q;                          // 적기 전에 나간 것은 적은 수에 이미 빠져 있음
    });
    (R || []).forEach(r => { if (r.at > c.at && r.items && r.items[item]) n += r.items[item]; });
    return { n, wait, shelf: n + wait };                    // shelf = 지금 창고에 있어야 할 수(다음 아침 처음 값)
  }
  // 나가 있는 불출: 회수(all · part)한 것은 빠지고, 새 방으로 가져간 것(move)은 새 방의 것
  function outs(D, R) {
    const M = new Map((R || []).map(r => [r.dlv, r]));
    return (D || []).filter(d => d.done && !d.cancel && !d.fail).map(d => { const r = M.get(d.id); if (r && r.how !== "move") return null; return { d, id: d.id, rid: r ? r.to : d.roomId, at: r ? r.at : d.done.at }; }).filter(Boolean);
  }
  // leave(rid) = 오늘 그 방 손님이 나가면 { from: 그 숙박 시작, at: "11:00", till: 나간 시각|null, kind: co|move|ns } 아니면 null
  function due(L, leave) {
    const by = new Map();
    L.forEach(o => { const v = leave(o.rid); if (!v || o.at < v.from || (v.till && o.at > v.till)) return; const x = by.get(o.rid) || { rid: o.rid, v, list: [] }; x.list.push(o); by.set(o.rid, x); });
    return [...by.values()].sort((a, b) => (b.v.till ? 1 : 0) - (a.v.till ? 1 : 0) || String(a.v.at).localeCompare(String(b.v.at)) || a.rid.localeCompare(b.rid));
  }

  // ---------- 지금 자료 ----------
  let H = null, memo = null; const F = { draft: {}, touch: {}, open: "", ext: "", pick: "", part: "", line: false, busy: false, msg: "" };
  const ymd = () => OPS.ymd(Date.now());
  function docs(b) {
    const L = H.docs() || [], pre = k => k + "__" + b, C = {}, R = [], X = []; let cfg = null, today = null, told = null;
    L.forEach(x => {
      const id = String(x.id || "");
      if (id.indexOf(pre("avc") + "__") === 0) {
        const day = id.slice(-10); if (day > ymd()) return; if (day === ymd()) { today = x; told = x.told || null; }
        Object.keys(x).forEach(k => { if (k.indexOf("n_") !== 0 || !x[k] || typeof x[k].n !== "number") return; const i = k.slice(2); if (!C[i] || x[k].at > C[i].at) C[i] = Object.assign({ day }, x[k]); });
      } else if (id.indexOf(pre("avr") + "__") === 0) { if (!x.off) R.push(x); }
      else if (id.indexOf(pre("avx") + "__") === 0) { if (!x.off) X.push(x); }
      else if (id === pre("avg")) cfg = x;
    });
    return { C, R, X, cfg, today, told };
  }
  const bOf = d => d.b || String(d.roomId || "").split("-")[0];
  function snap() {
    if (memo && Date.now() - memo.at < 300) return memo.v;
    const D = H.deliv() || [], v = {}, lc = {}, leave = r => (r in lc ? lc[r] : (lc[r] = H.leave(r)));
    BLD.filter(b => H.bName(b)).forEach(b => {
      const S = docs(b), mine = D.filter(d => bOf(d) === b), on = (S.cfg && Array.isArray(S.cfg.on) ? S.cfg.on : DEF).filter(i => OPS.Desk.ITEMS.some(x => x.id === i));
      const got = S.R.filter(r => r.how !== "move").concat(S.X.filter(x => x.back).map(x => ({ at: x.back.at, items: { [x.item]: x.qty } })));
      const rooms = due(outs(mine, S.R), leave).map(x => Object.assign(x, { list: x.list.filter(o => on.some(i => qOf(o.d, i))) })).filter(x => x.list.length), ext = S.X.filter(x => !x.back && x.day === ymd() && on.includes(x.item));
      const I = {}; on.forEach(i => { I[i] = { c: S.C[i] || null, r: remain(S.C[i], mine, got, i), due: rooms.reduce((n, x) => n + x.list.reduce((m, o) => m + qOf(o.d, i), 0), 0) + ext.reduce((n, x) => n + (x.item === i ? x.qty : 0), 0) }; });
      v[b] = { b, on, I, rooms, ext, told: S.told, today: !!S.today && on.some(i => S.C[i] && S.C[i].day === ymd()), any: on.some(i => S.C[i]), back: rooms.filter(x => x.v.till), R: S.R, S };
    });
    memo = { at: Date.now(), v }; return v;
  }
  const fresh = () => { memo = null; };
  const num = x => (x.r ? Math.max(0, x.r.n) : null);
  const lastAt = s => Math.max(0, ...s.on.map(i => (s.I[i].c ? s.I[i].c.at : 0))), who = s => { const t = lastAt(s), c = s.on.map(i => s.I[i].c).find(c => c && c.at === t); return c ? c.by : ""; };
  const itTxt = (d, on) => on.filter(i => qOf(d, i)).map(i => nm(i) + " " + qOf(d, i)).join(" · ");
  const sumTxt = (L, on) => on.map(i => [i, L.reduce((n, o) => n + qOf(o.d, i), 0)]).filter(x => x[1]).map(([i, n]) => nm(i) + " " + n).join(" · ");
  const no = rid => String(rid).split("-")[1] || rid;

  // ---------- A: 글 쓰는 칸 위 한 줄 ----------
  const phone = () => G.matchMedia && G.matchMedia("(max-width:600px)").matches;
  function lineB() {   // 글에 쓴 동 · 호수 → 배치도에서 고른 동 → 근무 동
    const t = ((doc.getElementById("chatIn") || {}).value || ""), m = /(?:^|[^0-9])([0-9]{3,4})(?![0-9])/.exec(t);
    if (/신관/.test(t)) return "annex"; if (/본관/.test(t)) return "main";
    if (m) { const L = BLD.filter(b => H.room(b + "-" + m[1])); if (L.length === 1) return L[0]; }
    return H.viewB() || "main";
  }
  const cell = (s, i, off) => { const n = num(s.I[i]); return n == null ? "" : `<span class="${!off && n === 0 ? "z" : ""}">${esc(nm(i))} <b>${n}</b></span>`; };
  function lineHtml() {
    const V = snap(), L = Object.values(V).filter(s => s.any && H.sees(s.b)); if (!L.length) return "";
    const ph = phone(), low = s => s.on.filter(i => num(s.I[i]) != null && (!ph || num(s.I[i]) <= 1)).sort((a, b) => ph || num(s.I[a]) <= 1 || num(s.I[b]) <= 1 ? num(s.I[a]) - num(s.I[b]) : 0);
    const off = s => s.today ? "" : ` <em class="off">확인 전</em>`; let h;
    if (ph) { h = L.map(s => { const z = low(s); return z.length ? `<span class="dg">${esc(H.bName(s.b))}</span>${off(s)}${z.map(i => cell(s, i, !s.today)).join("")}` : s.today ? "" : `<span class="dg">${esc(H.bName(s.b))}</span>${off(s)}`; }).join("") || "<span>모두 있음</span>"; }
    else {
      const b = lineB(), s = L.find(x => x.b === b) || L[0], o = L.find(x => x !== s), oz = o && o.today ? o.on.filter(i => num(o.I[i]) === 0) : [];
      h = `<span class="dg">${esc(H.bName(s.b))}</span>${off(s)}${low(s).map(i => cell(s, i, !s.today)).join("")}<span class="more" hidden></span>${oz.length ? `<span class="dg oth">${esc(H.bName(o.b))}</span>${oz.length > 1 ? `<span class="z">없음 <b>${oz.length}</b></span>` : cell(o, oz[0])}` : ""}`;
    }
    return `<button type="button" class="avl1" data-av="line" aria-expanded="${F.line}"><em>오늘 가능</em>${h}<span class="ch" aria-hidden="true">${F.line ? "▴" : "▾"}</span></button>${F.line ? panel(L) : ""}`;
  }
  function panel(L) {
    const ids = [...new Set(L.flatMap(s => s.on))], c = (s, i) => { const x = s.I[i], n = x ? num(x) : null; return `<td class="${n === 0 && s.today ? "z" : ""}"><b>${n == null ? "–" : n}</b></td><td><i>${x && x.due ? "+" + x.due : ""}</i></td>`; };
    const rows = L.flatMap(s => s.rooms.map(r => `<b>${esc(H.bName(s.b))} ${esc(no(r.rid))}</b> ${esc(sumTxt(r.list, s.on))} · ${r.v.till ? "나감 · 회수 확인 전" : esc(r.v.at) + " 퇴실"}`).concat(s.ext.map(x => `<b>${esc(H.bName(s.b))}${x.no ? " " + esc(x.no) : ""}</b> ${esc(nm(x.item))} ${x.qty} · 키핑이 더함`)));
    const when = L.map(s => `${esc(H.bName(s.b))} ${s.today ? esc(hm(lastAt(s))) + " " + esc(who(s)) : "오늘 확인 전(전에 적은 수로 셈)"}`).join(" · "), w = L.filter(s => H.can(s.b));
    return `<div class="avp" role="region" aria-label="오늘 가능"><table><tr><th></th>${L.map(s => `<th>${esc(H.bName(s.b))}</th><th>퇴실 뒤</th>`).join("")}</tr>${ids.map(i => `<tr><td>${esc(lg(i))}</td>${L.map(s => c(s, i)).join("")}</tr>`).join("")}</table>
      <h4>오늘 퇴실 뒤 회수 예정</h4><p>${rows.length ? rows.slice(0, 12).join("<br>") + (rows.length > 12 ? `<br>외 ${rows.length - 12}` : "") : "없음"}</p><p class="sm">${when}</p><p class="sm">불출을 올리면 바로 줄어듭니다. 예약표에만 적힌 요청은 빠져 있습니다.</p>${w.length ? `<div class="go">${w.map(s => `<button type="button" class="btn" data-av="dlg" data-b="${s.b}">${w.length > 1 ? esc(H.bName(s.b)) + " " : ""}${s.today ? "고치기" : "적기"}</button>`).join("")}</div>` : ""}</div>`;
  }

  // ---------- 불출 칸 ----------
  function paintForm() {
    const f = doc.getElementById("dForm"); if (!f) return; const g = f.querySelector(".qgrid"), V = snap(), Bs = doc.getElementById("dqB"), n0 = ((doc.getElementById("dqNo") || {}).value || "").replace(/\D/g, "");
    let b = Bs ? Bs.value : "main"; if (!b && n0) { const L = BLD.filter(x => H.room(x + "-" + n0)); b = L.length === 1 ? L[0] : ""; }
    const s = V[b], ok = s && s.any && H.sees(b), msg = []; let warn = false;
    OPS.Desk.ITEMS.forEach(it => {
      const inp = doc.getElementById("di-" + it.id), c = inp && inp.closest(".qcell"); if (!c) return; let e = c.querySelector("em.av");
      const x = ok && s.I[it.id], n = x ? num(x) : null; c.classList.toggle("avq", n != null); c.classList.toggle("avz", !!(s && s.today && n === 0));
      if (n == null) { if (e) e.remove(); return; }
      const h = s.today ? `오늘 <b>${n}</b>${x.due ? ` · 퇴실 뒤 +${x.due}` : ""}` : `확인 전 · 전에 ${n}`;
      if (!e) { e = doc.createElement("em"); e.className = "av"; c.appendChild(e); } if (e.innerHTML !== h) e.innerHTML = h;
      const q = int(inp.value); if (!q || !s.today) return; const left = x.r.n - q;
      if (left < 0) { warn = true; msg.push(`<b>${esc(lg(it.id))}: ${n ? `지금 ${n}개뿐입니다.` : "지금 남은 수가 없습니다."}</b> ${dueTxt(s, it.id)} 키핑에 확인하세요. 그래도 보낼 수는 있습니다.`); }
      else msg.push(`${esc(lg(it.id))} ${q}개를 보내면 오늘 <b>${left}개</b> 남습니다.`);
    });
    if (ok && !s.today) msg.push("키핑이 아직 오늘 수를 적지 않았습니다.");
    let m = f.querySelector(".avn"); if (!msg.length) { if (m) m.remove(); return; }
    if (!m) { m = doc.createElement("div"); m.setAttribute("role", "status"); g.after(m); } m.className = "avn" + (warn ? " w" : ""); const h = msg.join("<br>"); if (m.innerHTML !== h) m.innerHTML = h;
  }
  const dueTxt = (s, i) => { const r = s.rooms.filter(x => x.list.some(o => qOf(o.d, i))).map(x => no(x.rid) + "호"), n = s.I[i].due; return n ? `오늘 ${r.length ? esc(r.slice(0, 4).join(" · ")) + (r.length > 4 ? ` 외 ${r.length - 4}곳` : "") + " " : ""}퇴실 뒤 ${n}개가 돌아올 예정입니다.` : ""; };
  // 채팅 결과 줄: 그 글로 올린 열린 불출의 품목이 얼마나 남았나(수는 이미 뺀 뒤)
  function resTxt(p) {
    if (!H || !p || !p.rid) return ""; const s = snap()[String(p.rid).split("-")[0]]; if (!s || !s.today || !H.sees(s.b)) return "";
    const L = (p.items || []).map(x => x.id).filter(i => s.I[i] && s.I[i].r), bad = L.filter(i => s.I[i].r.n < 0); if (!L.length) return "";
    if (bad.length) return ` · <span class="avt w">${bad.map(i => `${esc(nm(i))} 지금 남은 수가 없습니다(${-s.I[i].r.n}개 넘음)${s.I[i].due ? `, 퇴실 뒤 +${s.I[i].due}` : ""}`).join(" · ")}. 키핑에 확인하세요</span>`;
    return ` · <span class="avt">오늘 ${L.map(i => (L.length > 1 ? esc(nm(i)) + " " : "") + `<b>${s.I[i].r.n}${L.length > 1 ? "" : "개"}</b>`).join(" · ")} 남음</span>`;
  }
  // "1203 토퍼 회수했습니다" 글 아래 — 그 방(호수가 없으면 그 품목이 하나뿐인 방)의 [회수함]
  function backLine(p) {
    if (!H || !p || !p.back) return ""; const V = snap(), hit = Object.values(V).filter(s => H.can(s.b) && (!p.rid || p.rid.split("-")[0] === s.b)).flatMap(s => {
      const lv = new Map(s.rooms.map(r => [r.rid, r])); return (p.rid ? outsOf(s).filter(x => x.rid === p.rid) : [...lv.values()]).map(r => ({ s, r })); }).filter(({ r }) => r.list.some(o => p.back.some(i => qOf(o.d, i))));
    if (hit.length !== 1) return ""; const { s, r } = hit[0];
    return `<div class="chres need">→ 회수 · ${esc(H.bName(s.b))} ${esc(no(r.rid))} · ${esc(sumTxt(r.list, s.on))} <button type="button" class="btn sm" data-av="got" data-b="${s.b}" data-r="${esc(r.rid)}">회수함</button></div>`;
  }
  const outsOf = s => { const m = new Map(); outs((H.deliv() || []).filter(d => bOf(d) === s.b), s.S.R).filter(o => s.on.some(i => qOf(o.d, i))).forEach(o => { const x = m.get(o.rid) || { rid: o.rid, list: [] }; x.list.push(o); m.set(o.rid, x); });
    const lv = new Map(s.rooms.map(r => [r.rid, r])); return [...m.values()].map(x => { const v = lv.get(x.rid); if (v) return v; const f = H.stayFrom(x.rid); return Object.assign(x, { list: x.list.filter(o => o.at >= f) }); }).filter(x => x.list.length); };

  // ---------- 키핑 카드(처리 대기 · 적기 창) ----------
  const dv = (s, i) => { const k = s.b + "|" + i; if (k in F.draft) return F.draft[k]; const r = s.I[i].r; return r ? String(Math.max(0, r.shelf)) : ""; };
  function rowsHtml(s) {
    return s.on.map(i => { const x = s.I[i], v = dv(s, i), w = x.r ? x.r.wait : 0, rm = s.rooms.filter(r => r.list.some(o => qOf(o.d, i))).map(r => no(r.rid));
      const note = [w && v !== "" ? `접수 ${w} 빼고 <b>${Math.max(0, +v - w)}</b>` : "", x.due ? `퇴실 뒤 +${x.due}${rm.length ? " · " + esc(rm.slice(0, 3).join(" · ")) + (rm.length > 3 ? " …" : "") : ""}` : ""].filter(Boolean).join("<br>");
      return `<div class="r"><b>${esc(lg(i))}</b><span class="st"><button type="button" data-av="dec" data-b="${s.b}" data-i="${i}" aria-label="${esc(lg(i))} 하나 빼기">−</button><input type="number" inputmode="numeric" min="0" max="999" id="avn-${s.b}-${i}" data-avn="${s.b}|${i}" value="${esc(v)}" placeholder="–" aria-label="${esc(lg(i))} 창고 수"><button type="button" data-av="inc" data-b="${s.b}" data-i="${i}" aria-label="${esc(lg(i))} 하나 더하기">＋</button></span><span>${note}</span></div>`; }).join("");
  }
  const opts = s => s.on.map(i => `<option value="${i}">${esc(lg(i))}</option>`).join("");
  function formHtml(s, dlg) {
    const first = !s.told, warn = s.back.length ? `<p class="sub"><b>회수 확인이 ${s.back.length}방 남았습니다.</b> 창고에 돌아온 것은 먼저 [회수함]을 누른 뒤 수를 고치세요.</p>` : "";
    return `<p class="sub">지금 창고에 있는 수${s.any ? "입니다. 전에 적은 수에서 이어 셌으니 다를 때만 고치세요." : "를 적으세요. 처음이라 비어 있습니다."}</p>${warn}${rowsHtml(s)}
      <div class="go"><button type="button" class="btn main" data-av="save" data-b="${s.b}"${F.busy ? " disabled" : ""}>${first ? "오늘 수량 알리기" : "저장"}</button><button type="button" class="lnk" data-av="ext" data-b="${s.b}">퇴실 뒤 돌아올 것 더하기</button>${H.boss() ? `<button type="button" class="lnk" data-av="pick" data-b="${s.b}">품목 고르기</button>` : ""}${s.today && !dlg ? `<button type="button" class="lnk" data-av="fold" data-b="${s.b}">접기</button>` : ""}</div>
      ${F.ext === s.b ? `<div class="sf avsf"><label>품목<select id="avx-i">${opts(s)}</select></label><label>수<input type="number" inputmode="numeric" id="avx-q" min="1" max="99" value="1"></label><label>호수(선택)<input id="avx-r" inputmode="numeric" maxlength="4"></label><button type="button" class="btn" data-av="extok" data-b="${s.b}">더하기</button><p class="sub">불출로 올리지 않고 미리 넣어 둔 것만 더합니다. 불출로 올린 것은 저절로 셉니다.</p></div>` : ""}
      ${F.pick === s.b ? `<div class="sf avsf pk">${OPS.Desk.ITEMS.map(i => `<label class="tg"><input type="checkbox" data-avon="${i.id}"${s.on.includes(i.id) ? " checked" : ""}> ${esc(lg(i.id))}</label>`).join("")}<button type="button" class="btn" data-av="pickok" data-b="${s.b}">품목 저장</button></div>` : ""}`;
  }
  function backHtml(s) {
    const did = s.R.filter(r => OPS.ymd(r.at) === ymd()).sort((a, b) => b.at - a.at), ext = s.ext;
    const row = r => { const k = s.b + "|" + r.rid, mv = r.v.kind === "move", w = r.v.kind === "ns" ? "노쇼" : mv ? `룸체인지 → ${esc(no(r.v.to))}호` : hm(r.v.till) + " 퇴실";
      const parts = F.part === k ? `<div class="sf avsf">${s.on.filter(i => r.list.some(o => qOf(o.d, i))).map(i => { const q = r.list.reduce((n, o) => n + qOf(o.d, i), 0); return `<label>${esc(nm(i))} <small>${q} 중</small><input type="number" inputmode="numeric" id="avp-${i}" min="0" max="${q}" value="${q}"></label>`; }).join("")}<button type="button" class="btn" data-av="partok" data-b="${s.b}" data-r="${esc(r.rid)}">이 수만 회수</button><p class="sub">나머지는 못 받은 것으로 남습니다.</p></div>` : "";
      return `<div class="b"><b class="no">${esc(no(r.rid))}</b><span>${esc(sumTxt(r.list, s.on))} <small>${w}</small></span><button type="button" class="btn main" data-av="got" data-b="${s.b}" data-r="${esc(r.rid)}">회수함</button>${mv ? `<button type="button" class="lnk" data-av="mv" data-b="${s.b}" data-r="${esc(r.rid)}">새 방으로 가져감</button>` : ""}<button type="button" class="lnk" data-av="part" data-k="${esc(k)}">일부만 · 못 받음</button>${parts}</div>`; };
    const n = s.back.length + ext.length;
    return (n ? `<h3>회수 확인 ${n}</h3><p class="sub">창고에 돌아오면 누르세요. 지금 가능한 수로 옮겨 갑니다.</p>${s.back.map(row).join("")}${ext.map(x => `<div class="b"><b class="no">${esc(x.no || "–")}</b><span>${esc(nm(x.item))} ${x.qty} <small>직접 더함</small></span><button type="button" class="btn main" data-av="xgot" data-id="${esc(x.id)}">회수함</button><button type="button" class="lnk" data-av="xoff" data-id="${esc(x.id)}">지우기</button></div>`).join("")}` : "")
      + (did.length ? `<details class="did"${F.did ? " open" : ""}><summary>오늘 회수한 것 ${did.length}</summary>${did.map(r => `<div class="b"><b class="no">${esc(no(r.rid))}</b><span>${esc(r.how === "move" ? no(r.to) + "호로 가져감" : Object.keys(r.items || {}).filter(i => r.items[i]).map(i => nm(i) + " " + r.items[i]).join(" · ") || "못 받음")}${r.lost && Object.keys(r.lost).length ? ` <small>못 받음 ${esc(Object.keys(r.lost).map(i => nm(i) + " " + r.lost[i]).join(" · "))}</small>` : ""} <small>${esc(hm(r.at))} ${esc(r.by || "")}</small></span><button type="button" class="lnk" data-av="undo" data-id="${esc(r.id)}">회수 취소</button></div>`).join("")}</details>` : "");
  }
  // 처리 대기 맨 위 카드. 안 적은 아침에는 부서장이 [근무 시작]한 뒤에만 펼치고, 그 전에는 한 줄(타워 판단)
  function card(b, dlg) {
    if (!H) return ""; const s = snap()[b]; if (!s || !H.can(b)) return "";
    const open = dlg || F.open === b || (!s.today && F.open !== "-" + b && H.boss() && H.duty()), one = s.on.map(i => cell(s, i, !s.today)).join("");
    const head = `<h2>오늘 가능 <small>${esc(H.bName(b))}${s.today ? ` · <span data-noi18n>${esc(hm(lastAt(s)))} ${esc(who(s))}</span>` : " · 아직 안 적음"}</small>${dlg ? `<button type="button" class="lnk x" data-av="close">닫기</button>` : ""}</h2>`;
    const body = open ? formHtml(s, dlg) : `<div class="one">${s.today ? one : ""}<button type="button" class="${s.today ? "lnk" : "btn main"}" data-av="edit" data-b="${b}">${s.today ? "고치기" : "적기"}</button></div>`;
    return `<section class="card av558${open ? " open" : ""}">${open ? `<i class="avsf" hidden></i>` : ""}${head}${body}${backHtml(s)}${F.msg ? `<p class="msg" role="status">${esc(F.msg)}</p>` : ""}</section>`;
  }
  // 하우스맨 첫 화면(커맨드 센터) 위 한 줄: 안 적은 아침 또는 회수 확인이 남았을 때만
  function bar() {
    if (!H || !H.worker()) return ""; const b = H.myB(), s = b && snap()[b]; if (!s || !H.can(b)) return ""; const n = s.back.length;
    if (s.today && !n) return ""; return `<div class="hm558"><span><b>${s.today ? "회수 확인 " + n : "오늘 가능"}</b>${s.today ? "" : " 아직 안 적음"}</span><button type="button" class="btn main" data-av="dlg" data-b="${b}">${s.today ? "보기" : "적기"}</button></div>`;
  }
  // 「지금 할 일」 줄에 받은 업무가 없을 때
  function nowTxt() { if (!H) return ""; const b = H.myB(), s = b && snap()[b]; if (!s || !H.can(b) || !H.hk()) return ""; return !s.today ? "<span><b>오늘 가능</b> 적기 — 아래 카드</span>" : s.back.length ? `<span><b>회수 확인 ${s.back.length}</b> — 아래 카드</span>` : ""; }

  let D = null, dB = ""; const root = () => (D && D.open ? D : doc), el = id => root().querySelector("#" + id);
  function dlgPaint() { if (!D || !D.open) return; const a = doc.activeElement && doc.activeElement.id, h = card(dB, true); if (D._h !== h) { D._h = h; D.innerHTML = h; if (a && D.querySelector("#" + CSS.escape(a))) D.querySelector("#" + CSS.escape(a)).focus(); } }
  function dlgOpen(b) { if (!D) { D = doc.createElement("dialog"); D.id = "avDlg"; D.addEventListener("click", e => { if (e.target === D) D.close(); }); doc.body.appendChild(D); } dB = b; F.msg = ""; F.line = false; D._h = ""; if (!D.open) D.showModal(); dlgPaint(); refresh(); }

  // ---------- 저장 ----------
  const me = () => { const a = H.actor(); return { at: Date.now(), by: a.name || "", uid: a.uid || "" }; };
  const put = async (id, p) => { const S = OPS.Store; if (S.merge) return S.merge(COL, id, p); const c = await S.get(COL, id); return S.set(COL, id, Object.assign({}, c || {}, p)); };
  const sayB = s => { const on = s.on.filter(i => s.I[i].r), d = on.filter(i => s.I[i].due); return `프론트에 알립니다 · ${H.bName(s.b)} 오늘 가능(${hm(Date.now())})\n${on.map(i => lg(i) + " " + num(s.I[i])).join(" · ")}${d.length ? `\n퇴실 뒤 회수 예정: ${d.map(i => nm(i) + " +" + s.I[i].due).join(" · ")}` : ""}`; };
  async function save(b) {
    fresh(); const s = snap()[b], first = !s.told, m = me(), p = {};
    s.on.forEach(i => { const k = b + "|" + i, t = k in F.draft; if (!t && !(first && s.I[i].r)) return; const n = t ? int(F.draft[k]) : Math.max(0, s.I[i].r.shelf); if (n == null) return; if (t || first) p["n_" + i] = Object.assign({ n }, m); });   // 안 고친 품목은 누른 때의 셈으로(창을 연 뒤 나간 불출이 되살아나지 않게)
    if (!Object.keys(p).length) { if (first) throw new Error("수를 하나 이상 적어 주세요."); s.on.forEach(i => delete F.draft[b + "|" + i]); F.open = "-" + b; return "바뀐 수가 없습니다."; }
    const id = `avc__${b}__${ymd()}`; await put(id, p); s.on.forEach(i => delete F.draft[b + "|" + i]); F.open = "-" + b; fresh();
    if (!first) return "저장했습니다. 모두의 화면에서 바로 바뀝니다(글은 올리지 않음).";
    const S = OPS.Store; if (S.mergeIf && !(await S.mergeIf(COL, id, { told: m }, { told: null }))) return "저장했습니다. 알림 글은 이미 올라가 있습니다."; if (!S.mergeIf) await put(id, { told: m });
    try { if (!H.chat()) throw 0; fresh(); await OPS.ChatData.send(sayB(snap()[b]), { parse: { kind: "chat" } }); return "✓ 알렸습니다. 업무 대화에 글을 올렸고, 불출이 나가면 수가 저절로 줄어듭니다."; }
    catch (e) { await put(id, { told: null }).catch(() => {}); return "수는 저장했습니다. 업무 대화에 글은 올리지 못했습니다. [고치기]에서 다시 알려 주세요."; }
  }
  const findR = (b, rid) => { fresh(); const s = snap()[b], r = s && (s.rooms.find(x => x.rid === rid) || outsOf(s).find(x => x.rid === rid)); if (!r) throw new Error("이미 처리한 방입니다."); return { s, r }; };
  async function got(b, rid, how, to) {
    const { s, r } = findR(b, rid), m = me(), left = {}; if (how === "part") s.on.forEach(i => { const e = el("avp-" + i); if (e) { left[i] = int(e.value); if (left[i] == null) throw new Error("돌아온 수를 적어 주세요."); } });
    for (const o of r.list) {
      const items = {}, lost = {}; s.on.forEach(i => { const q = qOf(o.d, i); if (!q) return; const g = how === "part" ? Math.min(q, left[i] == null ? q : left[i]) : q; if (how === "part" && left[i] != null) left[i] -= g; if (g) items[i] = g; if (q - g) lost[i] = q - g; });
      await put(`avr__${b}__${o.id}`, Object.assign({ b, dlv: o.id, rid, how, to: how === "move" ? to : null, items: how === "move" ? {} : items, lost, off: null }, m));
    }
    F.part = ""; return how === "move" ? `✓ ${no(rid)}호 물건을 ${no(to)}호 것으로 옮겼습니다.` : how === "part" ? `✓ ${no(rid)}호 일부만 회수로 적었습니다.` : `✓ ${no(rid)}호 회수. 지금 가능한 수에 더했습니다.`;
  }
  const ACT = {
    save: d => save(d.b), got: d => got(d.b, d.r, "all"), partok: d => got(d.b, d.r, "part"),
    mv: d => { const { r } = findR(d.b, d.r); return got(d.b, d.r, "move", r.v && r.v.to); },
    undo: async d => { await put(d.id, { off: me() }); return "회수를 취소했습니다."; },
    xgot: async d => { await put(d.id, { back: me() }); return "✓ 회수. 지금 가능한 수에 더했습니다."; },
    xoff: async d => { await put(d.id, { off: me() }); return "지웠습니다."; },
    extok: async d => { const q = int((el("avx-q") || {}).value), i = (el("avx-i") || {}).value, r = ((el("avx-r") || {}).value || "").replace(/\D/g, ""); if (!q) throw new Error("수를 적어 주세요."); if (r && !H.room(d.b + "-" + r)) throw new Error(`${H.bName(d.b)}에 ${r}호가 없습니다.`);
      await put(`avx__${d.b}__${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, Object.assign({ b: d.b, item: i, qty: q, no: r, day: ymd(), back: null }, me())); F.ext = ""; return `✓ 회수 예정에 ${nm(i)} ${q}개를 더했습니다.`; },
    pickok: async d => { const on = [...root().querySelectorAll("[data-avon]")].filter(x => x.checked).map(x => x.dataset.avon); if (!on.length) throw new Error("품목을 하나 이상 고르세요."); const o = OPS.Desk.ITEMS.map(x => x.id), rk = i => { const k = DEF.indexOf(i); return k < 0 ? 10 + o.indexOf(i) : k; }; await put("avg__" + d.b, Object.assign({ b: d.b, on: [...new Set(on)].sort((a, b) => rk(a) - rk(b)) }, me())); F.pick = ""; return "✓ 품목을 바꿨습니다."; }
  };
  async function act(k, d) {
    if (F.busy) return; F.busy = true; F.msg = "";
    try { F.msg = await ACT[k](d) || ""; if (H.toast && F.msg) H.toast(F.msg, /못했습니다/.test(F.msg) ? "" : "ok"); }
    catch (e) { F.msg = e && /[가-힣]/.test(e.message || "") ? e.message : "저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요."; if (H.toast) H.toast(F.msg, "hot"); }
    F.busy = false; fresh(); H.render(); refresh(); if (OPS.Chat && OPS.Chat.repaint) OPS.Chat.repaint();
  }

  // ---------- 그리기 · 누름 ----------
  // 좁은 PC 채팅 칸: 다 안 들어가면 넉넉한 품목부터 "+n"으로 접는다(0 · 1인 것이 앞이라 남음)
  function fit(a) {
    const l = a.querySelector(".avl1"), m = l && l.querySelector(".more"); if (!m) return; let n = 0;
    while (l.scrollWidth > l.clientWidth + 1 && n < 14) { let p = m.previousElementSibling; if (!p || p.className === "dg" || p.tagName !== "SPAN") break; p.remove(); m.hidden = false; m.textContent = "+" + ++n; }
  }
  function refresh() {
    if (!H || !doc) return; fresh();
    const a = doc.getElementById("chatAv"); if (a) { const h = H.seen() ? lineHtml() : ""; if (a._h !== h || a._w !== a.clientWidth) { a._h = h; a._w = a.clientWidth; a.innerHTML = h; fit(a); } }
    if (H.seen()) paintForm(); dlgPaint();
  }
  function step(d, by) { const s = snap()[d.b], k = d.b + "|" + d.i, v = int(dv(s, d.i)) || 0; F.draft[k] = String(Math.max(0, Math.min(999, v + by))); }
  if (doc) {
    doc.addEventListener("click", e => {
      const t = e.target.closest && e.target.closest("[data-av]"); if (!t || !H) { if (F.line && H && !(e.target.closest && e.target.closest("#chatAv"))) { F.line = false; refresh(); } return; }
      const d = Object.assign({}, t.dataset), k = d.av;
      if (ACT[k]) return void act(k, d);
      if (k === "line") { F.line = !F.line; return refresh(); }
      if (k === "dlg") return dlgOpen(d.b);
      if (k === "close") { D.close(); return; }
      if (k === "inc" || k === "dec") step(d, k === "inc" ? 1 : -1);
      else if (k === "edit") { F.open = d.b; F.msg = ""; } else if (k === "fold") F.open = "-" + d.b;
      else if (k === "ext" || k === "pick") F[k] = F[k] === d.b ? "" : d.b;
      else if (k === "part") F.part = F.part === d.k ? "" : d.k;
      H.render(); refresh();
    });
    doc.addEventListener("input", e => { const t = e.target; if (!t || !H) return; if (t.dataset && t.dataset.avn) { F.draft[t.dataset.avn] = t.value; return; } if (t.id === "chatIn" || (t.closest && t.closest("#dForm"))) refresh(); });
    doc.addEventListener("change", e => { const t = e.target; if (H && t && t.closest && t.closest("#dForm")) refresh(); });
    doc.addEventListener("toggle", e => { if (e.target && e.target.classList && e.target.classList.contains("did")) F.did = e.target.open; }, true);
    G.addEventListener("resize", () => H && refresh());
  }
  // 퇴실 · 룸체인지로 회수 확인할 방이 바뀌었나(적는 사람 화면만) — 다른 청소 기록 저장마다 화면을 다시 그리지 않게
  let sig = "";
  function moved() { if (!H || !H.hk()) return false; fresh(); const s = Object.values(snap()).filter(s => H.can(s.b)).map(s => s.back.map(r => r.rid).join()).join("|"), c = s !== sig; sig = s; return c; }
  OPS.Avail = { moved, init: h => { H = h; }, card, bar, nowTxt, refresh, resTxt, backLine, snap: () => (H ? snap() : {}), remain, outs, due, DEF, SET };
  if (typeof module !== "undefined" && module.exports) module.exports = OPS.Avail;
})(typeof window !== "undefined" ? window : globalThis);
