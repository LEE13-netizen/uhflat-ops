/* [web] 2026-12-27 투숙 기간 기록(대표 물음 "재실에 청소 어떻게 들어갓고 어떤 비품 받앗고 등등 각 호수 객실이력에 …" · "실제 투입량등 투숙기간중 확인가능하게 쭉")
   손님 한 명의 입실~퇴실을 하루도 빼지 않고 날짜순으로: 청소(종류 · 시작~완료 · 담당) + 넣은 수건 · 린넨 + 받은 비품.
   이 파일 = 순수 계산 + HTML 글자. 저장 · 서버 읽기 없음(이미 받은 기록을 app.js가 넘긴다). 설계: docs/객실이력-투숙기간-설계메모.md
   증거로 쓰는 화면이라 지키는 것:
   · 사람이 센 수(hand)와 기본값으로 저절로 적힌 수(auto)를 합치지 않는다. 어떻게 적었는지 모르는 옛 기록은 auto로 본다
   · 기록이 없으면 "기록 없음"(안 했다는 뜻이 아님). 아직 못 읽었으면 "기록 없음"이라고 하지 않는다
   · 프론트가 대신 누른 완료는 시각이 실제 청소 시각이 아닐 수 있어 그렇게 표시하고, 손님 글에는 시각을 넣지 않는다
   · 최종 청소표의 완료(대표 결정 579)는 OPS에 완료가 없을 때만 「완료 · 청소표」로. 시각 · 인스펙 · 넣은 수는 청소표에 없어 비운다. 메모에 청소 안 함이 있는 방은 청소로 세지 않는다
   · 손님 글에는 직원 이름 · 메모 · 기본값 수 · 확인되지 않은 전달 방법을 넣지 않는다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const HL = () => OPS.HkLinen, DAY = 864e5;
  const p2 = n => String(n).padStart(2, "0");
  const hm = t => { const d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
  const add = (a, k, n) => { a[k] = (a[k] || 0) + n; };
  const mins = ms => Math.max(0, Math.round(ms / 60000));
  const durT = (h, m) => h.en ? (m < 60 ? "" : Math.floor(m / 60) + "h ") + (m % 60) + " min" : m < 60 ? m + "분" : Math.floor(m / 60) + "시간" + (m % 60 ? " " + (m % 60) + "분" : "");
  const WD = [["일", "Sun"], ["월", "Mon"], ["화", "Tue"], ["수", "Wed"], ["목", "Thu"], ["금", "Fri"], ["토", "Sat"]];

  const LEN = { large: "bath towel", small: "face towel", mq: "queen mattress cover", tq: "queen topper cover", ms: "single mattress cover", ts: "single topper cover", pc: "pillow cover", dc: "duvet cover", bed: "bedding set" };
  // 도장 하나의 넣은 수 → { hand, auto } (없으면 null = 수 기록 없음)
  function linen(st) {
    if (!st || (st.ln !== "std" && st.ln !== "edit")) return null;
    const m = st.lnc && st.lnc.m, cnt = (st.lnc && st.lnc.cnt) || [], hand = {}, auto = {};
    HL().ALL.forEach(k => { const n = HL().N(st[k]), tw = HL().TW.includes(k); if (!n && !tw) return;
      (m === "each" || m === "same" || (m === "diff" && cnt.includes("ln." + k)) ? hand : auto)[k] = n; });
    return { hand, auto };
  }
  const lnTxt = (o, en) => HL().ALL.filter(k => o[k] != null).map(k => `${en ? LEN[k] : HL().SH[k]} ${o[k]}`).join(" · ");

  // 하루 · 한 방의 청소. w = { from, to } 이 손님이 있던 시각. 돌려줌 = 줄 또는 null
  function cleanOf(x, w) {
    if (!x) return null;
    const end = [x.done, x.cleaned].filter(s => s && s.at).sort((a, b) => a.at - b.at)[0] || null, s = x.start && x.start.at ? x.start : null, one = end || s;
    if (!one) return null;
    const src = [x.done, x.cleaned].find(z => z && (z.ln === "std" || z.ln === "edit"));
    const r = { at: one.at, start: s ? s.at : 0, end: end ? end.at : 0, by: one, fo: !!(end && end.role !== "HK"), kind: (x.done && x.done.kind) || (x.cleaned && x.cleaned.kind) || "", ln: linen(src), dirty: !!((x.done && x.done.dirty) || (x.cleaned && x.cleaned.dirty)) };
    r.min = r.start && r.end > r.start ? mins(r.end - r.start) : null;
    r.side = one.at < w.from ? "before" : one.at > w.to ? "after" : "in";
    return r;
  }

  /* o = { segs:[{rid,from,to,ci,out}], docsOf(rid) → Map(날짜 → 청소 기록), reqOf(날짜, rid) → 청소표 요청 {from,to}|null, deliv:[불출], others:[{k,at,rid,h}], today, now, wait(rid) → "busy"|"err"|"" } */
  function build(o) {
    const segs = o.segs.slice().sort((a, b) => a.from - b.from), ci = segs.reduce((m, s) => s.ci < m ? s.ci : m, segs[0].ci), out = segs.reduce((m, s) => s.out > m ? s.out : m, segs[0].out);
    const last = out < o.today ? out : o.today, days = [], sum = { clean: 0, fo: 0, sheet: 0, sx: 0, hand: {}, auto: {}, noLn: 0, got: {}, part: 0, fail: 0, none: 0, no: 0, went: 0, dlv: 0, wait: "" };
    const ymd = OPS.ymd, nx = d => OPS.Rooms.addDays(d, 1);
    const dv = (o.deliv || []).filter(d => !d.cancel && segs.some(s => s.rid === d.roomId && d.at >= s.from && d.at <= s.to));
    for (let d = ci, n = 0; d <= last && n < 400; d = nx(d), n++) {
      if (o.only && d !== o.only) continue;
      const t0 = new Date(d + "T00:00:00").getTime(), t1 = new Date(nx(d) + "T00:00:00").getTime(), S = segs.filter(s => s.from < t1 && s.to >= t0);
      const D = { d, n: n + 1, wd: WD[new Date(t0).getDay()], in: d === ci, out: d === out, today: d === o.today, rids: S.map(s => s.rid), rows: [], clean: 0, wait: "" };
      (S.length ? S : segs.slice(-1)).forEach(s => {
        const w = o.wait ? o.wait(s.rid) : ""; if (w) { D.wait = w; sum.wait = sum.wait === "err" ? "err" : w; }
        const x = o.docsOf(s.rid).get(d), c = [cleanOf(x, s)].concat(x && x.was && OPS.Svc.wasList ? OPS.Svc.wasList(x).reverse().map(w => cleanOf(w, s)) : []).filter(Boolean).sort((a, b) => (b.side === "in") - (a.side === "in"))[0] || null;
        if (c && c.side === "in") {
          D.rows.push({ k: "clean", at: c.at, rid: s.rid, c }); D.clean++;
          if (c.end) { sum.clean++; if (c.fo) sum.fo++; if (c.ln) ["hand", "auto"].forEach(h => Object.keys(c.ln[h]).forEach(k => add(sum[h], k, c.ln[h][k]))); else sum.noLn++; }
        } else if (c && c.side === "before" && c.end && d === s.ci) D.rows.push({ k: "pre", at: c.at, rid: s.rid, c });   // 들어오시기 전 청소(합계에 안 넣음)
        // 최종 청소표(579): OPS에 끝난 기록이 없는 날만. 입실일의 완료 = 들어오시기 전 준비, 퇴실일의 객실청소 = 나가신 뒤(보이지 않음)
        // 배달만 함(622): 못 들어감과 같이 이력에서 모은다(되돌린 것은 뺌). OPS에 직접 누른 기록이라 최종 청소표의 완료보다 먼저
        const DV = []; ((x && x.log) || []).slice().sort((a, b) => a.at - b.at).forEach(l => { if (l && l.act === "배달만 함") DV.push(l); else if (l && l.act === "배달만 함 되돌림") DV.pop(); });
        if (!DV.length && x && x.stillIn && x.stillIn.why === "deliv") DV.push(x.stillIn);
        const dv1 = DV.filter(l => l.at >= s.from && l.at <= s.to).pop(); if (dv1) { D.rows.push({ k: "dlv", at: dv1.at, rid: s.rid, by: dv1 }); D.dlv = true; }
        const z = !(c && c.end) && !dv1 && o.sheetOf ? o.sheetOf(d, s.rid) : null;
        const lastD = d === s.out || (!o.only && d === ymd(s.to)), pre = d === s.ci || (!o.only && d === ymd(s.from));   // 룸체인지로 들어온 날 · 나간 날도 같게
        if (z && (pre || !(lastD && z.kinds.every(k => k === "객실청소")))) {
          D.rows.push({ k: z.st ? "sheet" : "sheetx", at: t1 - 1, rid: s.rid, z, pre }); if (c && c.side === "in") c.sh = true;
          if (!pre && z.st) { D.clean++; sum.clean++; sum.sheet++; sum.noLn++; } else if (!pre) D.sx = true; }
        if (!x) { const q = o.reqOf && o.reqOf(d, s.rid); if (q && !D.in) D.rows.push({ k: "req", at: t0, rid: s.rid, q: { sheet: q } }); return; }
        ((Array.isArray(x.lnAdd) && x.lnAdd) || []).filter(z => z && z.at >= s.from && z.at <= s.to).forEach(z => { const h = {}; HL().KEYS.forEach(k => { const v = HL().N(z[k]); if (v) { h[k] = v; add(sum.hand, k, v); } }); D.rows.push({ k: "lnadd", at: z.at, rid: s.rid, by: z, hand: h }); });
        const q = o.reqOf && o.reqOf(d, s.rid);
        if (!D.in && !D.out && (x.reply || q)) D.rows.push({ k: "req", at: x.reply ? x.reply.at : t0, rid: s.rid, q: { r: x.reply || null, sheet: x.reply ? null : q } });
        if (x.sent && x.sent.at >= s.from && x.sent.at <= s.to) D.rows.push({ k: "sent", at: x.sent.at, rid: s.rid, by: x.sent });
        // 못 들어감(554): 칸에는 마지막 것만 있으므로 그날 이력(log)에서 간 때마다 모은다(취소한 것은 뺌)
        const NE = /^못 들어감 · (.+)$/, went = []; (x.log || []).slice().sort((a, b) => a.at - b.at).forEach(l => { const m = l && NE.exec(l.act || ""); if (m) went.push({ l, t: m[1] }); else if (l && l.act === "못 들어감 되돌림") went.pop(); });
        went.filter(w => w.l.at >= s.from && w.l.at <= s.to).forEach(w => D.rows.push({ k: "still", at: w.l.at, rid: s.rid, by: w.l, why: w.t }));
        if (x.stillIn && x.stillIn.why !== "deliv" && !went.length && x.stillIn.at >= s.from && x.stillIn.at <= s.to) D.rows.push({ k: "still", at: x.stillIn.at, rid: s.rid, by: x.stillIn, why: (OPS.Svc && OPS.Svc.NOENT || {})[x.stillIn.why] || "" });
        if (!c) { const u = (x.log || []).find(l => l && l.act === "완료 취소" && l.at >= s.from && l.at <= s.to); if (u) D.rows.push({ k: "undo", at: u.at, rid: s.rid, by: u }); }
      });
      dv.filter(z => ymd(z.at) === d).forEach(z => { D.rows.push({ k: "got", at: z.at, rid: z.roomId, d: z });
        if (z.done && z.done.partial) sum.part++; else if (z.done) Object.keys(z.items || {}).forEach(k => add(sum.got, k, +z.items[k] || 0)); else if (z.fail) sum.fail++; });
      (o.others || []).filter(z => ymd(z.at) === d).forEach(z => D.rows.push(Object.assign({}, z, { k: z.k, x: 1 })));
      // 입실 · 퇴실 날은 재실 청소가 없는 것이 보통이라 "청소 기록 없음"을 세지 않는다
      const no = !D.clean && !D.in && !D.out && D.rows.some(r => r.k === "req" && r.q.r && r.q.r.type === "refuse");
      if (no) sum.no++;   // 손님이 청소 안 함이라고 한 날 = "기록 없음"과 다르다(그래도 청소했으면 청소로 센다)
      const sx = !no && !D.clean && D.sx; if (sx) sum.sx++;
      const dlv = !no && !D.clean && D.dlv; if (dlv) sum.dlv++;   // 622: 청소로 세지 않지만 "기록 없음"도 아니다
      const went = !no && !sx && !dlv && !D.clean && D.rows.some(r => r.k === "still" && r.why); if (went) sum.went++;   // 갔는데 못 들어간 날(554) = "기록 없음"과 다르다
      D.none = !no && !went && !sx && !dlv && !D.clean && !D.in && !D.out && !D.wait; if (D.none && !D.today) sum.none++;
      D.rows.sort((a, b) => a.at - b.at); days.push(D);
    }
    return { days, sum, ci, out, many: new Set(segs.map(s => s.rid)).size > 1 };
  }

  // ---------- 그리기 ----------
  const F = [["all", "전체"], ["clean", "청소"], ["got", "비품"], ["fm", "시설"], ["task", "업무"], ["lost", "분실물"], ["etc", "인수인계 · 채팅"]];
  const fOf = r => ["clean", "pre", "req", "sent", "still", "dlv", "undo", "lnadd", "sheet", "sheetx"].includes(r.k) ? "clean" : r.k === "got" ? "got" : r.k === "hand" || r.k === "chat" ? "etc" : r.k;
  const who = (h, o) => { const n = o ? h.name(o) : ""; return n ? ` · <span data-noi18n>${esc(n)}</span>` : ""; };
  const lnHtml = (l, en) => {
    const has = z => Object.keys(z).length;
    return [has(l.hand) ? `<span class="rsln"><b data-noi18n>${esc(lnTxt(l.hand, en))}</b> <span class="rstag hand">직접 센 수</span></span>` : "",
      has(l.auto) ? `<span class="rsln"><span data-noi18n>${esc(lnTxt(l.auto, en))}</span> <span class="rstag auto">기본값 · 세지 않음</span></span>` : ""].join("");
  };
  // 「완료 · 청소표」 한 줄(객실 이력 · 객실 기록 · 지난 기록 전부가 같이 씀). z = { kinds, st, who }
  const sheetHtml = (z, kind) => z.st ? `${z.kinds.map(kind).join(" ")} <b>완료 · 청소표</b>${z.who ? ` <span class="w">청소표 담당 <span data-noi18n>${esc(z.who)}</span></span>` : ""}`
    : `${z.kinds.map(kind).join(" ")} <b class="rsno">청소표에 완료 · 메모는 청소 안 함</b> <span class="w">청소로 세지 않음</span>`;
  function rowHtml(r, h, many) {
    const rm = many ? `<span class="rsrm" data-noi18n>${esc(h.room(r.rid))}</span> ` : "";
    if (r.k === "clean" || r.k === "pre") { const c = r.c, kd = c.kind ? h.kind(c.kind) : "<b>청소</b>";
      const t = c.end ? c.start && c.min != null ? `<b data-noi18n>${hm(c.start)}~${hm(c.end)}</b> (<span data-noi18n>${durT(h, c.min)}</span>)` : `<b data-noi18n>${hm(c.end)}</b> 완료 <span class="w">시작 시각 기록 없음</span>` : `<b data-noi18n>${hm(c.start)}</b> 시작${c.sh ? "" : ` · <span class="warnt">완료 기록 없음</span>`}`;
      return `${rm}${r.k === "pre" ? `<span class="w">입실 전</span> ` : ""}${kd} ${t}${who(h, c.by)}${c.dirty ? " · 더티룸" : ""}${c.fo ? ` <span class="rstag fo">프론트가 대신 누름 — 실제 청소 시각과 다를 수 있음</span>` : ""}${r.k === "pre" || !c.end ? "" : c.ln ? `<span class="rslnw">넣은 수건 · 린넨 ${lnHtml(c.ln, h.en)}</span>` : `<span class="rslnw w">넣은 수건 · 린넨 수 기록 없음</span>`}`; }
    if (r.k === "sheet" || r.k === "sheetx") return `${rm}${r.pre ? `<span class="w">입실 전</span> ` : ""}${sheetHtml(r.z, h.kind)}`;
    if (r.k === "lnadd") return `${rm}<b>린넨 더 넣음</b> <span data-noi18n>${hm(r.at)}</span>${who(h, r.by)}<span class="rslnw">${lnHtml({ hand: r.hand, auto: {} }, h.en)}</span>`;
    if (r.k === "req") { const q = r.q.r, s = r.q.sheet;
      if (!q) return `${rm}<b>청소 요청</b> <span data-noi18n>${esc(s.from)}~${esc(s.to)}</span> <span class="w">청소표에 적힌 시간</span>`;
      if (q.type === "time") return `${rm}<b>청소 요청</b> <span data-noi18n>${esc(q.window)}</span> · ${esc((q.kinds || ["정비"]).join(" · "))} <span class="w"><span data-noi18n>${hm(q.at)}</span> 적음${who(h, q)}</span>`;
      return `${rm}<b class="rsno">${q.type === "refuse" ? q.items ? "청소는 안 함 · 수건 등만 요청" : "손님이 청소 안 함 요청" : "청소 안내에 답 없음"}</b> <span class="w"><span data-noi18n>${hm(q.at)}</span> 적음${who(h, q)}</span>`; }
    if (r.k === "sent") return `${rm}<b>청소 안내 보냄</b> <span data-noi18n>${hm(r.at)}${r.by.via ? " · " + esc(r.by.via) : ""}</span>${who(h, r.by)}`;
    if (r.k === "still") return `${rm}<b class="rsno">${r.why ? `방문했지만 못 들어감 · ${esc(r.why)}` : "방문했는데 손님이 안에 계심"}</b> <span data-noi18n>${hm(r.at)}</span>${who(h, r.by)}`;
    if (r.k === "dlv") return `${rm}<b>배달만 함</b> <span data-noi18n>${hm(r.at)}</span>${who(h, r.by)} <span class="w">청소로 세지 않음</span>`;
    if (r.k === "undo") return `${rm}<b>청소 완료를 눌렀다가 취소함</b> <span data-noi18n>${hm(r.at)}</span>${who(h, r.by)}`;
    if (r.k === "got") { const d = r.d, D = OPS.Desk, m = d.done ? mins(d.done.at - d.at) : 0, mt = D.methodName(d.method, h.en);
      const nx = d.done ? (m ? `요청 ${hm(d.at)} → <b>전달 ${hm(d.done.at)}</b> (<span data-noi18n>${durT(h, m)}</span>)` : `<b>전달 ${hm(d.done.at)}</b>`) + who(h, d.done) : d.fail ? `요청 ${hm(d.at)} → <span class="warnt">못 드림 ${hm(d.fail.at)}</span>${d.fail.why ? ` · <span data-noi18n>${esc(d.fail.why)}</span>` : ""}${who(h, d.fail)}` : `요청 ${hm(d.at)} · <span class="warnt">${d.go ? "가는 중" : "아직 전달 기록 없음"}</span>`;
      return `${rm}<b data-noi18n>${esc(D.line(d, h.en))}</b> ${nx}${d.done && d.done.partial ? ` <span class="rstag auto">일부만 · <span data-noi18n>${esc(d.done.note || "")}</span></span>` : ""}${d.done && d.done.role === "FO" ? ` <span class="rstag fo">프론트 처리</span>` : ""}${mt ? ` <span class="w">요청한 방법: <span data-noi18n>${esc(mt)}</span></span>` : ""}`; }
    return `${rm}<span data-noi18n>${hm(r.at)}</span> ${r.h}${r.tail || ""}`;
  }
  // ---------- 하루 · 여러 방(보관함 「객실 기록」) ----------
  /* o = { cells:[{ rid, date, doc, req, sheet(청소표 종류), deliv:[], others:[] }], now, wait } → 칸마다 { rid, date, rows, none } — 셈은 위 build와 같은 규칙 */
  function cells(o) {
    const sum = { clean: 0, fo: 0, sheet: 0, sx: 0, no: 0, went: 0, dlv: 0, got: 0, gotDone: 0, fm: 0, task: 0, lost: 0, none: [] };
    const L = o.cells.map(c => {
      const t0 = new Date(c.date + "T00:00:00").getTime(), nx = OPS.Rooms.addDays(c.date, 1);
      const V = build({ segs: [{ rid: c.rid, ci: OPS.Rooms.addDays(c.date, -1), out: nx, from: t0, to: new Date(nx + "T00:00:00").getTime() - 1 }], docsOf: () => new Map(c.doc ? [[c.date, c.doc]] : []), reqOf: () => c.req || null, sheetOf: () => c.sd || null, deliv: c.deliv, others: c.others, today: nx, only: c.date });
      const rows = V.days[0].rows; sum.clean += V.sum.clean; sum.fo += V.sum.fo; sum.sheet += V.sum.sheet; sum.sx += V.sum.sx; sum.no += V.sum.no; sum.went += V.sum.went; sum.dlv += V.sum.dlv;
      rows.forEach(r => { if (r.k === "got") { sum.got++; if (r.d.done) sum.gotDone++; } else if (sum[r.k] != null && r.x) sum[r.k]++; });
      const none = !!c.sheet && !V.days[0].clean && !V.sum.no && !V.sum.went && !V.sum.dlv && !V.sum.sx; if (none) sum.none.push(c);
      return { rid: c.rid, date: c.date, rows, none, sheet: c.sheet };
    });
    return { L, sum };
  }
  const COL = r => { const f = fOf(r); return f === "clean" ? 0 : f === "got" ? 1 : 2; };
  // 호수마다 한 줄 · 세 칸(청소 · 재실 / 비품 / 시설 · 업무 · 분실물). 휴대폰은 위아래로
  function cellsHtml(L, h) {
    const one = r => { const a = h.attr ? h.attr(r) : ""; return `<div ${a || `class="rsr"`} data-rsk="${r.k}">${rowHtml(r, h, false)}</div>`; };
    return `<div class="rlt" role="table"><div class="rlh" role="row"><span>${h.head}</span><span>청소 · 재실</span><span>비품</span><span>시설 · 업무 · 분실물</span></div>${L.map(c => { const C = [[], [], []]; c.rows.forEach(r => C[COL(r)].push(one(r)));
      return `<div class="rlr" role="row"><button type="button" class="rlno" data-rlroom="${esc(c.rid)}" data-noi18n>${h.label(c)}</button>${C.map((x, i) => `<div class="rlc${x.length || (i === 0 && c.none) ? "" : " no"}">${x.join("") || (i === 0 && c.none ? `<p class="rsn">청소 기록 없음</p>` : "")}</div>`).join("")}</div>`; }).join("")}</div>`;
  }
  const gotTxt = (g, en) => Object.keys(g).filter(k => g[k]).map(k => OPS.Desk.itemName(k, en) + " " + g[k]).join(" · ");
  function sumHtml(V, en) {
    const u = (n, k) => en ? n : n + k, s = V.sum, hs = Object.values(s.hand).some(Boolean), as = Object.values(s.auto).some(Boolean), g = gotTxt(s.got, en);
    if (s.wait === "busy") return `<p class="rssum" role="status">청소 기록 불러오는 중… 합계는 다 읽은 뒤에 보입니다.</p>`;
    return `<div class="rssum"><div><span class="rsk">청소</span><span><b>${u(s.clean, "회")}</b>${s.fo ? ` <span class="w">(프론트가 대신 누름 ${s.fo})</span>` : ""}${s.sheet ? ` <span class="w">(청소표로 확인 ${s.sheet})</span>` : ""}${s.sx ? ` · 메모는 청소 안 함 ${u(s.sx, "일")}` : ""}${s.no ? ` · 손님이 안 함 요청 ${u(s.no, "일")}` : ""}${s.went ? ` · 방문했지만 못 들어감 ${u(s.went, "일")}` : ""}${s.dlv ? ` · 배달만 함 ${u(s.dlv, "일")}` : ""}${s.none ? ` · <span class="warnt">청소 기록 없는 날 ${u(s.none, "일")}</span>` : ""}</span></div>
      <div><span class="rsk">청소 때 넣음</span><span>${hs || as ? lnHtml({ hand: hs ? nz(s.hand) : {}, auto: as ? nz(s.auto) : {} }, en) : `<span class="w">수 기록 없음</span>`}${(hs || as) && s.noLn ? `<span class="rsln w">수 기록 없는 청소 ${u(s.noLn, "회")}</span>` : ""}</span></div>
      <div><span class="rsk">따로 받은 비품</span><span>${g ? `<b data-noi18n>${esc(g)}</b>` : `<span class="w">전달 기록 없음</span>`}${s.part ? ` · 일부만 전달 ${u(s.part, "건")}(수량은 아래)` : ""}${s.fail ? ` · 못 드림 ${u(s.fail, "건")}` : ""}</span></div></div>`;
  }
  const nz = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => v || HL().TW.includes(k)));
  // h = { name(도장) → 이름, room(rid) → "본관 201호", kind(종류) → 꼬리표 HTML, attr(줄) → 누를 수 있으면 속성, f, copy }
  function html(V, h) {
    const cnt = {}; V.days.forEach(D => D.rows.forEach(r => { const k = fOf(r); cnt[k] = (cnt[k] || 0) + 1; }));
    const f = h.f && h.f !== "all" && cnt[h.f] ? h.f : "all";
    const chips = F.filter(([k]) => k === "all" || cnt[k]).map(([k, n]) => `<button type="button" data-rsf="${k}" aria-pressed="${f === k}">${n}</button>`).join("");
    const day = D => {
      const R = D.rows.filter(r => f === "all" || fOf(r) === f), nc = D.none && (f === "all" || f === "clean");
      if (f !== "all" && !R.length && !nc && !(f === "clean" && D.wait)) return "";
      const md = +D.d.slice(5, 7) + "/" + +D.d.slice(8);
      return `<li class="rsday${nc && !R.length ? " none" : ""}"><div class="rsd"><b data-noi18n>${md}</b> <span data-noi18n>${D.wd[h.en ? 1 : 0]}</span>${D.in ? ` <span class="rst">입실</span>` : ""}${D.out ? ` <span class="rst">퇴실</span>` : D.today ? ` <span class="rst">오늘</span>` : ""}</div><div class="rsb">
        ${nc ? `<p class="rsn">${D.today ? "아직 청소 기록 없음" : "청소 기록 없음"}</p>` : ""}${D.wait ? `<p class="rsn">${D.wait === "busy" ? "청소 기록 불러오는 중…" : "청소 기록을 읽지 못했습니다"}</p>` : ""}
        ${R.map(r => { const a = h.attr ? h.attr(r) : ""; return `<div ${a || `class="rsr"`} data-rsk="${r.k}">${rowHtml(r, h, V.many)}</div>`; }).join("")}${!R.length && !nc && !D.wait ? `<p class="rsn">기록 없음</p>` : ""}</div></li>`; };
    return `${sumHtml(V, h.en)}
      <p class="sub rsnote">「기록 없음」은 OPS에 적힌 것이 없다는 뜻입니다. 청소를 안 했다는 뜻이 아닙니다.</p>
      ${h.copy ? `<div class="acts rscopy"><button type="button" class="btn sm" data-rscopy="ko">손님에게 보낼 글 복사</button><button type="button" class="btn sm" data-rscopy="en" data-noi18n>Copy in English</button></div>` : ""}
      ${chips ? `<div class="chips rhf" role="group" aria-label="투숙 기록 거르기">${chips}</div>` : ""}
      <ol class="rsl">${V.days.map(day).join("")}</ol>`;
  }

  // ---------- 손님에게 보낼 글: 확인된 것만(직원 이름 · 메모 · 기본값 수 · 방법 없음). 넣을 것이 없으면 "" ----------
  const KEN = { "재실청소": ["객실 청소", "Room cleaning"], "전체재실": ["객실 전체 청소", "Full room cleaning"], "객실청소": ["객실 청소", "Room cleaning"] };
  // 손님 글의 못 들어간 날(결정 554, 타워 정리 2026-12-27) — 까닭만, 직원 이름 없음
  const GO_TXT = { "방해 금지": ["방문했으나 방해 금지 표시가 있어 청소하지 못했습니다", "We visited, but could not clean because of the Do Not Disturb sign"], "손님이 거절": ["방문했으나 손님께서 원하지 않으셔서 청소하지 않았습니다", "We visited, and cleaning was declined"], "안에 계심": ["방문했으나 객실에 손님이 계셔서 청소하지 못했습니다", "We visited, but could not clean because a guest was in the room"] };
  function text(V, lang, room) {
    const en = lang === "en", L = [];
    V.days.forEach(D => D.rows.forEach(r => {
      const md = +D.d.slice(5, 7) + "/" + +D.d.slice(8), rm = V.many ? (en ? "Room " + room(r.rid, true) + " " : room(r.rid) + " ") : "";
      const hand = o => Object.keys(o).filter(k => o[k]).map(k => (en ? LEN[k] : HL().IT[k]) + " " + o[k]).join(", ");
      if (r.k === "clean" && r.c.end) { const c = r.c, t = c.fo ? "" : " " + (c.min != null ? hm(c.start) + "~" + hm(c.end) : hm(c.end)), n = c.ln ? hand(c.ln.hand) : "";
        L.push(`- ${md} ${rm}${(KEN[c.kind] || KEN["재실청소"])[en ? 1 : 0]}${t}${n ? ` (${n})` : ""}`); }
      else if (r.k === "sheet" && !r.pre) L.push(`- ${md} ${rm}${(KEN[r.z.kinds[0]] || KEN["재실청소"])[en ? 1 : 0]}`);   // 청소표에는 시각 · 수가 없다
      else if (r.k === "still" && GO_TXT[r.why]) L.push(`- ${md} ${rm}${GO_TXT[r.why][en ? 1 : 0]} ${hm(r.at)}`);
      else if (r.k === "dlv") L.push(`- ${md} ${rm}${en ? "Linen left at the door, no cleaning" : "문 앞에 린넨 전달, 청소는 하지 않음"} ${hm(r.at)}`);
      else if (r.k === "lnadd") L.push(`- ${md} ${rm}${en ? "Extra linen provided" : "린넨 추가"} ${hm(r.at)} (${hand(r.hand)})`);
      else if (r.k === "got" && r.d.done && !r.d.done.partial) { const it = Object.keys(r.d.items || {}).filter(k => r.d.items[k]).map(k => OPS.Desk.itemName(k, en) + " " + r.d.items[k]).join(", ");   // 직접 적은 글(other)은 내부 메모라 넣지 않는다
        if (it) L.push(`- ${md} ${rm}${it} ${en ? "delivered" : "전달"} ${hm(r.d.done.at)}`); }
    }));
    return L.length ? (en ? "Hello. Here is the service record for your stay.\n" : "안녕하세요. 투숙 기간 동안의 서비스 기록을 안내해 드립니다.\n") + L.join("\n") : "";
  }
  // ---------- 최종 청소표의 완료 읽기(대표 결정 579 · DB 규칙 0111 clean_sheet_done) ----------
  //   방 하나(최근 400일) 또는 하루(두 동)를 열었을 때만 한 번 읽어 10분 기억. 오늘 것은 없음(다음 날 아침에 들어옴). roomSvc에 섞지 않는다 — 정산 · 린넨 · 청소 시간 · 알림은 이 값을 모른다
  //   함수가 없거나(0111 전) 못 읽으면 예전 화면 그대로. read는 시험에서 바꿔 끼운다
  const SD = { C: new Map(), TTL: 10 * 60e3, read: null, on: null };   // on = 도착하면 부름(app.js가 넣음)
  const sdRead = (a, b, bld, no) => SD.read ? SD.read(a, b, bld, no) : OPS.SB ? OPS.SB.rpc("clean_sheet_done", { p_from: a, p_to: b, p_bld: bld, p_no: no }).then(({ data, error }) => { if (error) throw error; return data; }) : null;
  const sdPut = (m, L) => (L || []).forEach(([d, b, no, kind, st]) => { const k = d + "|" + b + "|" + no, x = m.get(k); if (!x) m.set(k, { kinds: [kind], st }); else if (st > x.st) m.set(k, { kinds: [kind], st }); else if (st === x.st && !x.kinds.includes(kind)) x.kinds.push(kind); });
  function sdGet(key, a, b, bld, no) {
    const c = SD.C.get(key); if (c && (c.busy || Date.now() - c.at < SD.TTL)) return c;
    let p; try { p = sdRead(a, b, bld, no); } catch (e) { p = Promise.reject(e); } if (!p) return null;
    const e = { at: Date.now(), busy: true, m: c ? c.m : new Map(), fin: c ? c.fin : {} }; SD.C.set(key, e);
    Promise.resolve(p).then(r => { const m = new Map(); sdPut(m, r && r.rows); e.m = m; e.fin = {}; SD.ok = true; ((r && r.days) || []).forEach(([d, b, f]) => { e.fin[d + "|" + b] = f; }); }, () => { e.err = true; })
      .then(() => { e.busy = false; e.at = Date.now(); if (SD.on && !e.err) SD.on(key); });
    return e;
  }
  const ago = (d, n) => OPS.Rooms.addDays(d, -n), T0 = () => OPS.ymd(Date.now());
  SD.room = r => r && /^\d{3,4}$/.test(String(r.no)) ? sdGet("r|" + r.b + "|" + r.no, ago(T0(), 400), ago(T0(), 1), r.b, String(r.no)) : null;
  SD.day = d => d && d < T0() ? sdGet("d|" + d, d, d, null, null) : null;
  // 받아 둔 것에서 찾기: { kinds, st } | null
  SD.of = (d, r) => { if (!r) return null; const k = d + "|" + r.b + "|" + r.no; for (const x of ["r|" + r.b + "|" + r.no, "d|" + d]) { const c = SD.C.get(x), v = c && c.m.get(k); if (v) return v; } return null; };
  SD.days = r => { const c = r && SD.C.get("r|" + r.b + "|" + r.no); return c ? [...c.m.keys()].map(k => k.slice(0, 10)) : []; };
  // 그날 최종본이 아직 안 들어왔나(어제만 — 그날 아침에 읽은 중간본이거나 없음)
  SD.wait = d => { if (d === T0()) { SD.day(ago(d, 1)); return !!SD.ok; } const c = SD.C.get("d|" + d); return d === ago(T0(), 1) && !!c && !c.busy && !c.err && !["main", "annex"].every(b => c.fin[d + "|" + b] === 1); };
  // CSV: 기간 전부. 못 읽으면 오류(반쪽 파일을 만들지 않음), 함수가 아직 없으면 null
  SD.range = async (a, b) => { const m = new Map(), end = b < T0() ? b : ago(T0(), 1); for (let x = a; x <= end; x = ago(x, -31)) { const y = ago(x, -30); let r;
    try { r = await sdRead(x, y < end ? y : end, null, null); } catch (e) { if (/^(42883|PGRST202)$/.test(String((e && e.code) || ""))) return null; throw new Error("청소표 완료를 읽지 못했습니다. 잠시 뒤 다시 눌러 주세요."); } if (!r) return null; sdPut(m, r.rows); } return m; };
  OPS.SheetDone = SD;
  OPS.RoomStay = { sheetHtml, cells, cellsHtml, fOf, linen, cleanOf, build, html, text };
})(typeof window !== "undefined" ? window : globalThis);
