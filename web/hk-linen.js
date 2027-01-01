/* [web] 2026-12-08 키핑 린넨 · 세탁 고도화 A단계(설계: docs/키핑-린넨세탁-고도화-설계.md 3 · 5 · 12장) — DB 변경 없음
   이 파일 = 새 기능만(Ops 지시: app.js에 붙이지 않음, 기존 린넨 투입 코드는 옮기지 않음).
   app.js 안쪽 값은 인자로 받는다. DOM · 저장을 만지지 않는 순수 계산 + 키핑 화면에서만 쓰는 그리기(HTML 글자)뿐이다.
   ① 걷음(회수): 청소 끝 · 완료 도장에 같이 남는 "그 청소에서 걷어 낸 수건 · 침구"
      기본값 = 퇴실 청소: 투입 기본값(인실 기본 수량) + 이번 숙박 중 완료된 불출의 큰수건 · 작은수건 / 재실 청소: 투입 기본값과 같음(1:1 교체)
      투입 기본값이 없는 방(기준표 없음 · 인실 모르는 방)은 걷음도 기록하지 않는다(틀린 값을 자동으로 넣지 않음, 원칙 8)
   ② 하루 마감 기록(daySnap)에 더할 칸: 점유 객실 · 판매 객실 · 그날 투입 합 · 걷음 합 · 미입력 방
   ③ 사용량 ÷ 점유 객실(OCC): 날짜별 표 + 튀는 날(최근 28일 가운데 값 대비 1.3배 초과 · 0.7배 미만, 비교할 날 7일 이상일 때만) */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const N = v => Math.max(0, Math.min(50, parseInt(v, 10) || 0));
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MODES = ["std", "edit"];
  const SPIKE_HI = 1.3, SPIKE_LO = 0.7, SPIKE_DAYS = 28, SPIKE_MIN = 7;
  // ---------- 품목(2026-12-13 대표 지시 "린넨 / 수건(바스 페이스) 매트리스 커버 퀸침대 싱글침대(침대, 토퍼) 베개 커버 이불커버 이렇게 기본적으로 들어감 이거 기준으로") ----------
  //   결정 124 = 가(3품목)를 바꿈 — Ops 해석: 매트리스 커버 = 퀸 · 싱글 × 침대 · 토퍼 = 4품목, 모두 8품목(대표 확인 중, 질문 232)
  //   키: 바스 = large · 페이스 = small(예전 큰수건 · 작은수건 키 그대로 — 지난 기록 · 불출 · 세탁 대조가 이어짐). bed(침구 세트)는 예전 기록 읽기만
  const ITEMS = [["large", "바스 타월", "바스"], ["small", "페이스 타월", "페이스"], ["mq", "매트리스 커버 퀸(침대)", "퀸 커버"], ["tq", "매트리스 커버 퀸(토퍼)", "퀸 토퍼 커버"],
    ["ms", "매트리스 커버 싱글(침대)", "싱글 커버"], ["ts", "매트리스 커버 싱글(토퍼)", "싱글 토퍼 커버"], ["pc", "베개 커버", "베개 커버"], ["dc", "이불 커버", "이불 커버"]];
  const KEYS = ITEMS.map(i => i[0]), TW = ["large", "small"], BEDK = KEYS.slice(2), ALL = KEYS.concat("bed");
  const IT = Object.assign({ bed: "침구 세트(예전)" }, ...ITEMS.map(([k, n]) => ({ [k]: n })));
  const SH = Object.assign({ bed: "침구 세트(예전)" }, ...ITEMS.map(([k, , n]) => ({ [k]: n })));
  // 모든 품목 칸을 숫자로(없는 칸 = 0)
  const vec = o => { const v = {}; ALL.forEach(k => { v[k] = N(o && o[k]); }); return v; };
  // 침구류 합(장) = 예전 침구 세트 + 새 침구 6품목 — 세탁 대조(서버 0042 = 큰 · 작은 · 침구 3칸)와 하루 마감 bed 칸에 쓴다
  const bedSum = o => ["bed"].concat(BEDK).reduce((a, k) => a + N(o && o[k]), 0);

  // ---------- ① 걷음 ----------
  // 이번 숙박 중 완료된 불출의 수건 수(취소 · 못 함 제외). since = 숙박 시작 시각(ms). 모르면(null) 더하지 않는다
  function towels(deliv, roomId, since) {
    const o = { large: 0, small: 0, n: 0 };
    if (since == null || !roomId) return o;
    (deliv || []).forEach(d => {
      if (!d || d.roomId !== roomId || d.cancel || !d.done || d.lack || !(d.done.at >= since)) return;
      const it = d.items || {}, b = N(it.big), s = N(it.small);
      if (b || s) { o.large += b; o.small += s; o.n++; }
    });
    return o;
  }
  // 걷음 기본값. def = 투입 기본값 {large, small, bed}(없으면 null) · out = 퇴실 청소 · extra = towels() 결과
  function rcDefault(def, out, extra) {
    if (!def) return null;
    const x = out && extra ? extra : { large: 0, small: 0 };
    const v = {}; ALL.forEach(k => { if (def[k] != null) v[k] = N(def[k]); });   // 기본값을 모르는 품목은 칸을 만들지 않는다(참고 표시 없음)
    TW.forEach(k => { if (def[k] != null) v[k] = N(def[k]) + N(x[k]); });
    return v;
  }
  // 기본값과 같은가 — 기본값을 아는 품목만 비교(타입별 표가 없는 방의 침구 6품목은 비교할 것이 없음)
  const sameDef = (v, d) => !!v && !!d && ALL.every(k => d[k] == null || N(v[k]) === N(d[k]));
  // 도장 안의 걷음(rc). m이 없거나 모르는 값이면 미입력(null)
  function ofStamp(s) {
    const r = s && s.rc;
    return r && MODES.includes(r.m) ? Object.assign(vec(r), { mode: r.m }) : null;
  }
  // 지금 누르면 남을 걷음: 그 자리에서 고친 값 > (퇴실 방) 청소 끝 때 남긴 값 > 기본값. 없으면 null(기록 안 함)
  //   o = { def, out, extra, edit, cleaned }
  function pick(o) {
    const d = rcDefault(o.def, o.out, o.extra), e = o.edit, c = o.out ? ofStamp(o.cleaned) : null;
    if (e) return Object.assign(vec(e), { mode: !d || sameDef(e, d) ? "std" : "edit" });   // 기본값 없는 방(인실 모름)은 비교할 것이 없어 std
    if (c) return c;
    return d ? Object.assign({ mode: "std" }, d) : null;
  }
  // 한 줄 글: 수건 2품목은 늘 · 침구류는 0이 아닌 것만(8품목이 다 나오면 줄이 너무 길다) · null(기본 수량을 안 정한 수건)은 0으로 쓰지 않고 뺀다
  const txt = v => TW.filter(k => !(v && v[k] === null)).concat(BEDK.filter(k => N(v && v[k])), N(v && v.bed) ? ["bed"] : []).map(k => `${SH[k]} ${N(v && v[k])}`).join(" · ");
  // 청소 줄 · 누른 뒤 한 줄에 붙일 글(앞에 " · " 포함). 불출 더한 것이 있으면 밝힌다(자동값이 어디서 왔는지 — 원칙 8)
  function lineTxt(v, extra) {
    if (!v) return "";
    const ex = extra && extra.n && v.mode === "std" ? ` (불출 ${extra.large + extra.small}장 포함)` : "";
    return ` · 걷음 ${txt(v)}${v.mode === "edit" ? " (고침)" : ex}`;
  }

  // ---------- ② 하루 마감 칸 ----------
  const DOCS = L => (OPS.Svc && OPS.Svc.wasDocs ? (L || []).flatMap(OPS.Svc.wasDocs) : L || []);   // 613: 앞 손님 재실 청소가 was 칸에 있는 방은 두 청소로 센다
  // svc = 그날 roomSvc 문서들 · oc = { occ, sale } 또는 null(예약표 없음)
  function snapFields(svc, oc) {
    // bed = 침구류 합(장, bedSum) — 세탁 대조 · 예전 마감 기록과 같은 3칸. 품목별 합은 it 칸(새 칸, 읽는 곳이 없어도 남김)
    const z = () => Object.assign({ large: 0, small: 0, bed: 0, rooms: 0, edit: 0 }, { it: vec(null) }), ln = z(), rc = z();
    const add = (o, v) => { o.large += v.large; o.small += v.small; o.bed += bedSum(v); KEYS.forEach(k => { o.it[k] += v[k]; }); o.rooms++; if (v.mode === "edit") o.edit++; };
    let none = 0;
    const plus = (o, v) => { o.large += v.large; o.small += v.small; o.bed += bedSum(v); KEYS.forEach(k => { o.it[k] += v[k]; }); };   // 추가 기입: 방 수 · 고침 수는 세지 않음
    // [web] 2026-12-21 재고 한 곳(결정 389 · 394): 동별 품목 합(bb = { 동: { ln: {품목: 장}, rc: {…} } }) — 「재고」 표의 동별 투입 · 회수. 그 전 날 기록에는 없음
    const bb = {}, bOf = s => String((s && s.roomId) || "").split("-")[0], bv = (b, w) => { const o = bb[b] || (bb[b] = { ln: vec(null), rc: vec(null) }); return o[w]; };
    //   2026-12-22: dl · dr = 투입 · 회수 가운데 "기본대로"(자동값) 남은 장 수 · n = { all: 린넨 기록 방, std: 기본대로 방 } — 자동값 비율을 숨기지 않으려고(원칙 8). 그 전 날 기록에는 없음
    const bAuto = (b, st) => { if (!b) return; const o = bb[b] || (bb[b] = { ln: vec(null), rc: vec(null) }), n = o.n || (o.n = { all: 0, std: 0 }); n.all++; if (st.lnc && st.lnc.m === "std") n.std++;
      [["dl", "ln"], ["dr", "rc"]].forEach(([t, w]) => { const v = autoOf(st, w), z = o[t] || (o[t] = {}); KEYS.forEach(k => { z[k] = (z[k] || 0) + (v ? v[k] : 0); }); }); };
    const bAdd = (b, w, v) => { if (!b || !v) return; const o = bv(b, w); KEYS.forEach(k => { o[k] += N(v[k]); }); };
    DOCS(svc).forEach(s => {
      const a = addSum(s); if (a) { plus(ln, a); plus(rc, a); ln.add = (ln.add || 0) + 1; bAdd(bOf(s), "ln", a); bAdd(bOf(s), "rc", a); }   // 추가 기입 = 걷고 넣음(교체) — 투입 · 걷음 둘 다
      const st = s && (s.done || s.cleaned); if (!st) return;
      const l = lnStamp(s.done) || lnStamp(s.cleaned), r = ofStamp(s.done) || ofStamp(s.cleaned);
      if (!l) { none++; const B = bOf(s); if (B) { const o = bb[B] || (bb[B] = { ln: vec(null), rc: vec(null) }), n = o.n || (o.n = { all: 0, std: 0 }); n.none = (n.none || 0) + 1; } }   // 2026-12-22 린넨을 안 적은 방(동별) — 「재고」가 합계에서 빠졌다고 밝힘
      else { add(ln, l); bAdd(bOf(s), "ln", l); bAuto(bOf(s), lnStamp(s.done) ? s.done : s.cleaned); }
      if (r) { add(rc, r); bAdd(bOf(s), "rc", r); }
    });
    return { hk: { v: 1, occ: oc ? oc.occ : null, sale: oc ? oc.sale : null, ln, rc, none, bb } };
  }
  const lnStamp = s => (s && (s.ln === "std" || s.ln === "edit") ? Object.assign(vec(s), { mode: s.ln }) : null);
  // [린넨 추가 기입](결정 234) 합: 그 방 문서의 lnAdd 줄들 — 없으면 null
  function addSum(s) { const L = s && Array.isArray(s.lnAdd) ? s.lnAdd : []; if (!L.length) return null; const v = vec(null); L.forEach(x => KEYS.forEach(k => { v[k] += N(x && x[k]); })); v.n = L.length; return v; }
  // 추가 기입 창: 품목마다 0~10 한 줄, 하나라도 누르면 [저장]. d = { id, title, v: { 품목: 수 } }
  function addDlg(d) {
    const pad = k => { let h = ""; for (let i = 0; i <= PAD; i++) h += `<button type="button" class="lnpad${N(d.v[k]) === i ? " on" : ""}" data-lnadd-n="${k}.${i}" aria-pressed="${N(d.v[k]) === i}">${i}</button>`; return h; };
    const n = KEYS.reduce((a, k) => a + N(d.v[k]), 0), prev = d.prev ? `<p class="sub">이 방 오늘 추가 기입 <b data-noi18n>${d.prev.n}</b>번 — <span>${esc(txt(d.prev))}</span></p>` : "";
    return `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>린넨 추가 기입 <span class="ipc">${esc(d.title)}</span></h3>
      <p class="sub">${d.dlv ? "문 앞에 드린 수만 누릅니다(걷은 수 = 넣은 수). 불출로 요청받아 드린 것은 적지 않습니다." : "정비 중 더 갈은 수만 누릅니다(걷은 수 = 넣은 수). 청소 때 센 수에 더해집니다."}</p>${prev}
      <div class="lncrs">${KEYS.map(k => `<div class="lncr${N(d.v[k]) ? "" : " na0"}"><span class="lnci">${IT[k]}</span><div class="lnpads" role="group" aria-label="${IT[k]}">${pad(k)}</div></div>`).join("")}</div>
      <div class="acts dacts"><button type="button" class="btn main" data-lnadd-ok="1"${n ? "" : " disabled"}>${n ? `저장 (${n}장)` : d.dlv ? "드린 수를 누르세요" : "더 갈은 수를 누르세요"}</button></div>`;
  }

  // ---------- ③ 사용량 ÷ 점유 객실 ----------
  const median = a => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  // snaps = 하루 마감 기록 목록(자동 기록만 씀). 새 칸(hk)이 없는 날은 "자료 없음"
  function usage(snaps, days) {
    const L = (snaps || []).filter(s => s && s.kind !== "manual" && /^\d{4}-\d{2}-\d{2}$/.test(s.date || "")).sort((a, b) => (a.date < b.date ? -1 : 1));
    const rows = L.map(s => {
      const h = s.hk;
      if (!h || !h.ln) return { date: s.date, none: true };
      const tw = (+h.ln.large||0) + (+h.ln.small||0), clean = h.ln.rooms == null ? null : (+h.ln.rooms||0);
      return { date: s.date, occ: h.occ == null ? null : (+h.occ||0), sale: h.sale == null ? null : (+h.sale||0), tw, rcTw: h.rc ? (+h.rc.large||0) + (+h.rc.small||0) : null, clean, miss: +h.none||0,
        perOcc: h.occ ? Math.round(tw / h.occ * 100) / 100 : null, perClean: clean ? Math.round(tw / clean * 100) / 100 : null };
    });
    rows.forEach((r, i) => {
      if (r.none || r.perOcc == null) return;
      const prev = rows.slice(0, i).filter(x => !x.none && x.perOcc != null && x.date >= addDays(r.date, -SPIKE_DAYS)).map(x => x.perOcc);
      if (prev.length < SPIKE_MIN) { r.few = true; return; }
      const m = median(prev); r.base = Math.round(m * 100) / 100;
      if (m > 0 && r.perOcc > m * SPIKE_HI) r.spike = "hi"; else if (m > 0 && r.perOcc < m * SPIKE_LO) r.spike = "lo";
    });
    return rows.slice(-(days || 14)).reverse();
  }
  const addDays = (d, n) => { const t = new Date(d + "T00:00:00"); t.setDate(t.getDate() + n); return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); };
  // ③-2 [일 | 주 | 월] 합계(2026-12-09 대표 "린넨 관리 주별로" — DB 변경 없음, 하루 마감 기록 hk 칸만 씀)
  //   주 = 월요일 ~ 일요일. 점유 객실당 = 그 기간 투입 수건 합 ÷ 그 기간 점유 객실 합(객실 · 밤). 자료 없는 날(hk 칸 없음)은 합에서 빼고 날 수로 밝힘
  const monOf = d => { const t = new Date(d + "T00:00:00"), w = (t.getDay() + 6) % 7; return addDays(d, -w); };
  const VIEWS = [["d", "일"], ["w", "주"], ["m", "월"]];
  // ext(선택) = { disc: { 날짜: 확인된 폐기 장 수 }, cost: { 날짜: { exp: 우리 예상 금액, diff: 업체 − 우리 차이 } } } — 그 카드를 볼 수 있는 사람에게만 화면이 넘김
  function period(snaps, unit, count, ext) {
    const G = {}, key = d => (unit === "m" ? d.slice(0, 7) : monOf(d));
    usage(snaps, 4000).slice().reverse().forEach(r => {
      const k = key(r.date), g = G[k] || (G[k] = { key: k, from: unit === "m" ? k + "-01" : k, to: unit === "m" ? k + "-31" : addDays(k, 6), days: 0, none: 0, occ: 0, sale: 0, tw: 0, rcTw: 0, rcDays: 0, clean: 0, miss: 0, spike: 0, gap: 0 });
      if (r.none) { g.none++; return; }
      g.days++; g.occ += r.occ || 0; g.sale += r.sale || 0; g.tw += r.tw; g.clean += r.clean; g.miss += r.miss;
      if (r.rcTw != null) { g.rcTw += r.rcTw; g.rcDays++; g.gap += r.tw - r.rcTw; }   // 투입 − 회수(걷음을 센 날만): 돌아오지 않은 수건(149 = 가)
      if (r.spike) g.spike++;
    });
    if (ext) {   // 폐기 · 세탁 비용은 하루 마감 기록이 있는 주 · 달에만 더한다(자료 없는 기간을 새로 만들지 않음)
      Object.keys(ext.disc || {}).forEach(d => { const g = G[key(d)]; if (g) g.disc = (g.disc || 0) + ext.disc[d]; });
      Object.keys(ext.cost || {}).forEach(d => { const g = G[key(d)], c = ext.cost[d]; if (!g || !c) return; if (c.exp != null) g.exp = (g.exp || 0) + c.exp; if (c.diff != null) { g.diff = (g.diff || 0) + c.diff; g.diffN = (g.diffN || 0) + 1; } });
    }
    return Object.values(G).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, count || 8).map(g => Object.assign(g, {
      label: unit === "m" ? g.key : `${g.from.slice(5)}~${addDays(g.from, 6).slice(5)}`,
      perOcc: g.occ ? Math.round(g.tw / g.occ * 100) / 100 : null, perClean: g.clean ? Math.round(g.tw / g.clean * 100) / 100 : null }));
  }
  // ③-3 창고 재고 대조 알림(2026-12-09 대표 149 = 가 — 새 입력 0 · DB 변경 없음): 지난 주(다 끝난 주) "투입 − 회수"가
  //   그 앞 4주 평균보다 크면 알림. 앞 주가 2주 이상 있어야 비교한다. 한계: 창고 실제 수량과는 대조하지 않는다(화면에 밝힘)
  const GAP_PREV = 4, GAP_MIN_PREV = 2;
  function gapAlert(snaps, today) {
    const W = period(snaps, "w", 4000).filter(g => g.rcDays && g.to < today);
    if (W.length < 1 + GAP_MIN_PREV) return null;
    const last = W[0], prev = W.slice(1, 1 + GAP_PREV);
    const avg = Math.round(prev.reduce((a, g) => a + g.gap, 0) / prev.length);
    return last.gap > 0 && last.gap > avg ? { label: last.label, gap: last.gap, avg, n: prev.length } : null;
  }
  const todayOf = () => ymdOf(Date.now());
  // 튀는 날 이유 후보(사람이 확인할 곳을 짚어 줌)
  const why = r => [r.miss ? `미입력 ${r.miss}실` : "", r.occ != null && r.occ < 10 ? "점유 객실이 적음" : ""].filter(Boolean).join(" · ");
  function usageCard(snaps, csv, view, ext) {
    const V = view === "w" || view === "m" ? view : "d";
    const R = usage(snaps, 14), spk = R.filter(r => r.spike).length;
    const body = !R.length ? `<p class="sub">아직 하루 마감 기록이 없습니다. 자정이 지나면 그날 숫자가 저절로 쌓입니다.</p>`
      : `<div class="lntw"><table class="lnt hkuse"><thead><tr><th scope="col">날짜</th><th scope="col">점유</th><th scope="col">수건 투입</th><th scope="col">점유 객실당</th><th scope="col">청소 객실당</th><th scope="col">걷음</th></tr></thead><tbody>${R.map(r => r.none
        ? `<tr><th scope="row" data-noi18n>${esc(r.date.slice(5))}</th><td colspan="5" class="sub">자료 없음(이 기능 전의 마감 기록)</td></tr>`
        : `<tr${r.spike ? ` class="hkspk"` : ""}><th scope="row" data-noi18n>${esc(r.date.slice(5))}</th><td data-noi18n>${r.occ == null ? "—" : `${r.occ}/${r.sale}`}</td><td data-noi18n>${r.tw}</td><td><b data-noi18n>${r.perOcc == null ? "—" : r.perOcc}</b>${r.spike ? ` <span class="warnt">${r.spike === "hi" ? "많음" : "적음"}(보통 ${r.base})</span>${why(r) ? ` <span class="sub">${esc(why(r))}</span>` : ""}` : r.few ? ` <span class="sub">비교할 날 부족</span>` : ""}</td><td data-noi18n>${r.perClean == null ? "—" : r.perClean}</td><td data-noi18n>${r.rcTw == null ? "—" : r.rcTw}</td></tr>`).join("")}</tbody></table></div>`;
    const P = V === "d" ? null : period(snaps, V, V === "w" ? 8 : 6, ext);
    const hasD = !!(ext && ext.disc), hasC = !!(ext && ext.cost), won = n => (n == null ? "—" : (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ko-KR") + "원");
    const pBody = !P ? "" : !P.length ? `<p class="sub">아직 하루 마감 기록이 없습니다.</p>`
      : `<div class="lntw"><table class="lnt hkuse hkper"><thead><tr><th scope="col">${V === "w" ? "주(월~일)" : "달"}</th><th scope="col">점유(객실·밤)</th><th scope="col">수건 투입</th><th scope="col">점유 객실당</th><th scope="col">청소 객실당</th><th scope="col">걷음</th><th scope="col">투입 − 회수</th>${hasD ? `<th scope="col">폐기(확인)</th>` : ""}${hasC ? `<th scope="col">세탁 예상 금액</th><th scope="col">업체 차이</th>` : ""}<th scope="col">자료</th></tr></thead><tbody>${P.map(g => `<tr${g.spike ? ` class="hkspk"` : ""}><th scope="row" data-noi18n>${esc(g.label)}</th><td data-noi18n>${g.days ? g.occ : "—"}</td><td data-noi18n>${g.tw}</td><td><b data-noi18n>${g.perOcc == null ? "—" : g.perOcc}</b>${g.spike ? ` <span class="warnt">튄 날 ${g.spike}일</span>` : ""}</td><td data-noi18n>${g.perClean == null ? "—" : g.perClean}</td><td data-noi18n>${g.rcDays ? g.rcTw : "—"}</td><td data-noi18n>${g.rcDays ? g.gap : "—"}</td>${hasD ? `<td data-noi18n>${g.disc || 0}</td>` : ""}${hasC ? `<td data-noi18n>${won(g.exp == null ? null : g.exp)}</td><td data-noi18n>${g.diffN ? won(g.diff) : "—"}</td>` : ""}<td class="sub">${g.days}일${g.none ? ` · 자료 없음 ${g.none}일` : ""}${g.miss ? ` · 미입력 ${g.miss}실` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    const GA = gapAlert(snaps, todayOf()), W4 = V === "w" ? period(snaps, "w", 4).filter(g => g.rcDays) : [];
    const gapLine = (GA ? `<p class="lnwarn" role="status">수건이 덜 돌아온 주 — <span data-noi18n>${esc(GA.label)}</span> 투입 − 회수 <b data-noi18n>${GA.gap}</b>장(앞 ${GA.n}주 평균 <span data-noi18n>${GA.avg}</span>장보다 많음). 회수를 빠뜨렸는지 · 수건이 객실 밖으로 나갔는지 확인합니다.</p>` : "")
      + (V === "w" && W4.length ? `<p class="sub hint">최근 4주 투입 − 회수(청소 기록 합계, 돌아오지 않은 수건 — [이상 없음] 방은 기본값) <b data-noi18n>${W4.reduce((a, g) => a + g.gap, 0)}</b>장. 창고에 실제로 남은 수량과는 대조하지 않습니다.</p>` : "");
    const vChips = `<div class="chips" role="group" aria-label="보기">${VIEWS.map(([v, t]) => `<button type="button" data-hkview="${v}" aria-pressed="${v === V}">${t}</button>`).join("")}</div>`;
    return `<section class="card" id="hkUse"><h2>린넨 사용량</h2>
      <p class="sub hint">하루 마감 기록에서 자동으로 계산합니다(입력 없음). 점유 객실당 = 그날 넣은 수건 ÷ 그날 밤 점유 객실. 최근 28일 가운데 값보다 1.3배 넘게 많거나 0.7배보다 적으면 붉게 보입니다.</p>
      ${vChips}${gapLine}${spk ? `<p class="lnwarn" role="status">최근 14일 튀는 날 <b>${spk}</b>일 — 미입력 · 고침이 많았는지 먼저 확인합니다.</p>` : ""}${V === "d" ? body : pBody + `<p class="sub hint">${V === "w" ? "최근 8주" : "최근 6달"} · 점유 객실당 = 기간 투입 합 ÷ 기간 점유 객실 합.${hasD || hasC ? " 폐기 = 부서장이 확인한 것만 · 세탁 예상 금액 = 센 걷음 × 그날 단가 · 업체 차이 = 업체 숫자를 적은 날의 차이 합." : " 폐기 · 세탁 비용 칸은 키핑 부서장 · 상세 등급에게만 보입니다."}</p>`}${csv ? csvBox(csv) : ""}</section>`;
  }

  // ---------- ④ [더티룸] 표시(2026-12-08 대표 결정 43 · 49 = 가 + "신관도 더티룸" → 본관 · 신관, docs/키핑정산-더티룸-설계.md 1-3) ----------
  //   저장 = 완료 도장 done.dirty === true(정산 #167이 읽음). 재실 방만(설계 "더티룸 1실 = 재실 청소 1 + 배달 1"). 더티룸일 때만 1번 더 누름, 다시 누르면 끔
  const dirtyBtn = (id, on, cls) => `<button type="button" class="${cls || "btn sm"} hkdirty${on ? " on" : ""}" data-hkdirty="${esc(id)}" aria-pressed="${on ? "true" : "false"}" title="아주 더러운 방(더티룸)일 때만 누릅니다. 다시 누르면 꺼집니다">${on ? "✓ 더티룸 켜짐" : "더티룸"}</button>`;   // 2026-12-19 켠 상태를 색만이 아니라 글자로도(Ops 10기 · 시안 #623 결함 1)
  //   2026-12-14 결정 231: 퇴실 정비의 청소 끝 도장(cleaned.dirty)도 더티룸(예전 재실 기록 = done.dirty)
  const isDirty = s => !!(s && ((s.done && s.done.dirty === true) || (s.cleaned && s.cleaned.dirty === true)));

  // ---------- ⑦ 린넨 기록(2026-12-22 대표 결정 — 기본값 그대로 + 다를 때만, docs/키핑-린넨세탁-고도화-설계.md 3-6) ----------
  //   2026-12-09의 "모두 직접 세기"(122 = 나 [회수와 같음])를 대신한다. [이상 없음 — 기본대로] 1번 = 투입 · 회수 모두 기본값,
  //   [다르게 넣었음] = 기본값이 채워진 채 −/+로 다른 품목만. 둘 다 안 누르면 [청소 완료]가 켜지지 않는다(안 적은 것과 이상 없음을 구분).
  //   기본값을 모르는 품목(타입별 표 없음 · 인실 모름)은 0으로 몰래 남기지 않고 "기본 수량 없음"으로 밝히고 그 품목만 센다.
  //   d = { want: {품목: 이번 청소에 들어가는가}, def: 투입 기본값, rcDef: 회수 기본값(이번 숙박 불출 더함), pick: null | "std" | "diff", ln · rc: 사람이 누른 값만(null = 안 누름), split: 걷은 수 따로 }
  const DEV = 2, PAD = 10;
  // 기본값과 ±DEV 넘게 다른 칸(기본값 모르면 없음). v = { rc: {...}, ln: {...} } · def = 투입 기본값 · rcDef = 회수 기본값(불출 더함)
  function devOf(v, def, rcDef) {
    const o = [];
    ALL.forEach(k => {
      if (rcDef && rcDef[k] != null && Math.abs(N(v.rc[k]) - N(rcDef[k])) > DEV) o.push("rc." + k);
      if (def && def[k] != null && Math.abs(N(v.ln[k]) - N(def[k])) > DEV) o.push("ln." + k);
    });
    return o;
  }
  const devTxt = (dev, v) => (dev || []).map(d => { const [w, k] = d.split("."); return `${w === "rc" ? "회수" : "투입"} ${IT[k] || k} ${N(((v || {})[w] || {})[k])}`; }).join(" · ");
  // 오늘 "기본과 크게 다른 방"(부서장 화면 모음): 도장 안 lnc.dev가 있는 방
  function devToday(svcObj, roomNo) {
    const L = [];
    DOCS(Object.values(svcObj || {})).forEach(s => {
      const st = s && (s.done || s.cleaned), c = st && st.lnc; if (!c || !(c.dev || []).length) return;
      const id = s.roomId || String(s.id || "").split("__")[1] || "";
      L.push({ id, no: (roomNo && roomNo(id)) || id, txt: devTxt(c.dev, { rc: st.rc || {}, ln: vec(st) }), by: st.by || "" });
    });
    return L.sort((a, b) => String(a.no).localeCompare(String(b.no), "ko", { numeric: true }));
  }
  const known = (d, k) => !!(d.def && d.def[k] != null);
  const lnBase = (d, k) => (known(d, k) ? N(d.def[k]) : 0), rcBase = (d, k) => (known(d, k) && d.rcDef && d.rcDef[k] != null ? N(d.rcDef[k]) : lnBase(d, k));
  // 지금 남을 값(null = 아직 안 셈). 걷은 수는 따로 누르지 않으면 기본값 그대로(덜 넣는 흔한 까닭 = 부족이라 걷은 수는 그대로, 같이 움직이면 투입 − 회수가 늘 0이 됨 — Ops 정리).
  // 기본값이 없는 품목 · 이번 청소에 해당 없는데 갈아 넣은 품목만 걷은 수 = 넣은 수
  const lnOf = (d, k) => (d.ln[k] != null ? N(d.ln[k]) : d.want[k] && !known(d, k) ? null : lnBase(d, k));
  const rcOf = (d, k) => { if (d.rc[k] != null) return N(d.rc[k]); return d.want[k] && known(d, k) ? rcBase(d, k) : lnOf(d, k); };
  const groups = d => ({ K: KEYS.filter(k => d.want[k] && known(d, k)), U: KEYS.filter(k => d.want[k] && !known(d, k)), NA: KEYS.filter(k => !d.want[k]) });
  // 사람이 정한 칸(기본값과 다르거나 기본값이 없어 센 칸) — 나머지는 "기본대로" 남은 자동값(집계에서 비율로 밝힘, 원칙 8)
  const byHand = (d, w, k, v) => (known(d, k) ? v !== (w === "rc" ? rcBase(d, k) : lnBase(d, k)) : !!d.want[k] || v > 0);
  const changed = d => KEYS.some(k => (d.want[k] ? known(d, k) : true) && (byHand(d, "ln", k, lnOf(d, k) || 0) || byHand(d, "rc", k, rcOf(d, k) || 0)));
  const shTxt = (L, f) => L.map(k => `${SH[k]} ${f(k)}`).join(" · ");
  // [이상 없음] · [다르게] 고르기. 이상 없음으로 돌아가면 기본값이 있는 품목 · 해당 없는 품목에 누른 수를 지운다(기본값 없는 품목에 센 수는 그대로)
  function choose(d, v) {
    d.pick = v;
    if (v === "std") { d.split = false; KEYS.forEach(k => { d.rc[k] = null; if (!d.want[k] || known(d, k)) d.ln[k] = null; }); }
  }
  // −/+ 한 번. w = "ln"(넣은 수) | "rc"(걷은 수)
  function step(d, w, k, by) { d[w][k] = Math.max(0, Math.min(20, (w === "rc" ? rcOf(d, k) : lnOf(d, k)) + by)); }
  // 기록 창 HTML. embed = 「청소 기록」 화면 안(제목 · 닫기 · [이대로 …] 없이 칸만)
  function countDlg(d, embed) {
    const { K, U, NA } = groups(d), diff = d.pick === "diff";
    const stp = (w, k) => { const v = w === "rc" ? rcOf(d, k) : lnOf(d, k), b = w === "rc" ? rcBase(d, k) : lnBase(d, k), t = w === "rc" ? "걷은 수" : "넣은 수";
      return `<div class="lncr stp${v !== b ? " chg" : ""}"><span class="lnci">${IT[k]}${known(d, k) && d.want[k] ? ` <span class="lnref"><span>기본</span> <span data-noi18n>${b}</span></span>` : ""}</span><span class="lnstp" role="group" aria-label="${t} ${IT[k]}"><button type="button" class="btn" data-lnst="${w}.${k}.-1" aria-label="하나 줄이기"${v ? "" : " disabled"}>−</button><b data-noi18n>${v}</b><button type="button" class="btn" data-lnst="${w}.${k}.1" aria-label="하나 늘리기">+</button></span></div>`; };
    const pad = k => { const cur = lnOf(d, k), top = cur > 6 ? PAD : 6; let h = ""; for (let i = 0; i <= top; i++) h += `<button type="button" class="lnpad${cur === i ? " on" : ""}" data-lnc="ln.${k}.${i}" aria-pressed="${cur === i}">${i}</button>`; if (top < PAD) h += `<button type="button" class="lnpad more" data-lnc="ln.${k}.7" aria-label="7 이상">7+</button>`; return h; };
    const cnt = k => `<div class="lncr${lnOf(d, k) == null ? " need" : ""}"><span class="lnci">${IT[k]}</span><div class="lnpads one" role="group" aria-label="${IT[k]}">${pad(k)}</div></div>`;
    const rcDiff = K.some(k => rcBase(d, k) !== lnBase(d, k));
    const head = !K.length ? "" : `<div class="lndef"><p class="lndl"><span>이 방 기본</span> <b>${esc(shTxt(K, k => lnBase(d, k)))}</b></p>
      ${rcDiff ? `<p class="sub"><span>걷은 것</span> <b>${esc(shTxt(K, k => rcBase(d, k)))}</b> <span>(이번 숙박에 더 드린 수건 포함)</span></p>` : ""}
      <div class="lnpick" role="group" aria-label="린넨 기록"><button type="button" class="btn lnstd${d.pick === "std" ? " on" : ""}" data-lnpick="std" aria-pressed="${d.pick === "std"}">${d.pick === "std" ? "✓ " : ""}<span>이상 없음 — 기본대로</span></button><button type="button" class="btn lndiff${diff ? " on" : ""}" data-lnpick="diff" aria-pressed="${diff}">${diff ? "✓ " : ""}<span>다르게 넣었음</span></button></div></div>`;
    const un = !U.length ? "" : `<div class="lnblk"><p class="lnwarn">기본 수량 없음 — 이 품목은 센 수를 누릅니다(걷은 수 = 넣은 수)</p><div class="lncrs">${U.map(cnt).join("")}</div></div>`;
    const naB = !NA.length || (!diff && K.length) ? "" : d.naOpen ? NA.map(k => stp("ln", k)).join("")
      : `<div class="lncr na lncnas"><span class="lnci">이번 청소 해당 없음 · 0</span><span class="sub">${esc(NA.map(k => SH[k]).join(" · "))}</span><button type="button" class="btn sm" data-lncnaopen="1">바꿨으면 펼치기</button></div>`;
    const dif = diff || naB ? `<div class="lnblk">${diff ? `<p class="lnbh">넣은 것</p><p class="sub">다른 품목만 − / + 로 고칩니다.</p>` : ""}<div class="lncrs">${(diff ? K.map(k => stp("ln", k)).join("") : "") + naB}</div></div>` : "";
    const R = KEYS.filter(k => (d.want[k] && (known(d, k) ? diff : lnOf(d, k) != null)) || lnOf(d, k) > 0), canSplit = diff || (U.length && !U.some(k => lnOf(d, k) == null));
    const spl = !canSplit ? "" : d.split ? `<div class="lnblk"><p class="lnbh">걷은 것(세탁으로 나감)</p><div class="lncrs">${R.map(k => stp("rc", k)).join("")}</div></div>`
      : `<p class="sub"><span>${diff ? "걷은 수는 기본대로입니다." : "걷은 수는 넣은 수와 같습니다."}</span> <button type="button" class="lnk" data-lnsplit="1">걷은 수도 다름 ▸</button></p>`;
    const ok = !countWhy(d), T = KEYS.filter(k => d.want[k] || lnOf(d, k) > 0 || rcOf(d, k) > 0);
    // 기록할 값: [이상 없음]만 고른 방은 위 "이 방 기본" 줄이 곧 기록할 값이라 다시 쓰지 않는다. 두 값이 같으면 한 번만
    const lt = shTxt(T, k => lnOf(d, k)), rt = shTxt(T, k => rcOf(d, k));
    const sum = ok && (diff || U.length) ? `<p class="okline lnsum"><span>기록할 값</span> — ${lt === rt ? `<span>넣은 것 = 걷은 것</span> <b>${esc(lt)}</b>` : `<span>넣은 것</span> <b>${esc(lt)}</b> / <span>걷은 것</span> <b>${esc(rt)}</b>`}</p>` : "";
    const disc = d.canDisc ? `<p class="sub lncdisc">${OPS.LinenLedger && OPS.LinenLedger.flowOn() ? "못 쓰거나 더럽거나 없어진 린넨이 있으면" : "찢어지거나 못 쓰는 린넨이 있으면"} <button type="button" class="lnk" data-lgnew="1" data-lgroom="1">${OPS.LinenLedger ? OPS.LinenLedger.btnName() : "🗑 폐기 적기"}</button>(이 방으로 적히고, 저장하면 여기로 돌아옵니다)</p>` : "";
    const body = head + dif + un + spl + sum;
    if (embed) return body + disc;
    return `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>린넨 기록</h3>
      <p class="fsttl"><b>${esc(d.title)}</b></p>${body}
      ${d.fail ? `<p class="lnwarn wkfail" role="alert"><b>저장 안 됨</b> · <span>고른 것은 그대로 있습니다.</span> <span>${esc(d.fail)}</span></p>` : ""}
      <div class="acts dacts"><button type="button" class="btn main" data-lncok="1"${ok ? "" : " disabled"}>${ok ? d.fail ? "저장 안 됨 · 다시 보내기" : "이대로 " + esc(d.act) : "린넨을 먼저 고르세요"}</button></div>${disc}`;
  }
  // 다 골랐는가(작업 화면의 [청소 완료]를 켜는 조건): "" = 다 됨, 아니면 안내 한 줄(빠진 품목 이름까지 — 2026-12-14 대표 지적)
  function countWhy(d) {
    const { K, U } = groups(d);
    if (K.length && !d.pick) return "린넨: [이상 없음] 또는 [다르게 넣었음]을 누르세요";
    const miss = U.filter(k => lnOf(d, k) == null).map(k => IT[k]).join(" · "); if (miss) return "기본 수량이 없는 품목을 누르세요: " + miss;
    return d.pick === "diff" && !changed(d) ? "다른 품목의 수를 고치세요(같으면 [이상 없음])" : "";
  }
  // 입력값 → 도장에 넘길 값. m: std = 기본대로 · diff = 다르게 · each = 기본값이 없어 모두 셈 / cnt = 사람이 정한 칸(나머지는 기본대로)
  function countVal(d) {
    const rc = {}, ln = {}, cnt = [];
    KEYS.forEach(k => { ln[k] = N(lnOf(d, k)); rc[k] = N(rcOf(d, k)); });
    ["ln", "rc"].forEach(w => KEYS.forEach(k => { if (byHand(d, w, k, (w === "rc" ? rc : ln)[k])) cnt.push(w + "." + k); }));
    return { rc, ln, m: groups(d).K.length ? d.pick : "each", cnt, dev: devOf({ rc, ln }, d.def, d.rcDef) };
  }
  // 도장에서 "기본대로" 남은 품목별 장 수(자동값) — lnc.m이 std · diff인 새 기록만, 사람이 정한 칸(cnt)은 뺀다
  function autoOf(st, w) {
    const c = st && st.lnc; if (!c || (c.m !== "std" && c.m !== "diff")) return null;
    const src = w === "rc" ? st.rc : st, v = {}; KEYS.forEach(k => { v[k] = (c.cnt || []).includes(w + "." + k) ? 0 : N(src && src[k]); }); return v;
  }
  // 어떻게 적었나(기록 줄 · CSV): 기본대로 / 고침 / 센 값(2026-12-09~12-22 기록 포함) / ""(그 전 자동 기록)
  const howOf = s => { const m = s && s.lnc && s.lnc.m; return m === "std" ? "기본대로" : m === "diff" ? "다르게" : m ? "센 값" : ""; };

  // ---------- ⑥ CSV 내려받기(2026-12-08, 설계 docs/자료-내보내기-CSV-설계.md 3장 1 · 2번) — 공통 함수 OPS.Csv(web/csv.js) ----------
  // 자료 2가지 × 기간. 다음 할 일 하나: 자료 고르기 → 기간 → [CSV 내려받기](단추 이름은 어디서나 하나)
  const CSV_KINDS = [["rc", "객실별 투입 · 걷음"], ["use", "날짜별 사용량"], ["wk", "주별 합계"], ["mo", "월별 합계"]];
  const CSV_P = [["7", "7일"], ["30", "30일"], ["tm", "이번 달"], ["lm", "지난 달"]];
  function csvBox(c) {
    const chip = (attr, list, cur) => list.map(([v, t]) => `<button type="button" ${attr}="${v}" aria-pressed="${v === cur}">${t}</button>`).join("");
    return `<div class="hkcsv"><h3 class="hvoh">CSV 내려받기 <small>엑셀에서 바로 열림</small></h3>
      <div class="chips" role="group" aria-label="자료">${chip("data-hkcsvk", CSV_KINDS, c.k)}</div>
      <div class="chips" role="group" aria-label="기간">${chip("data-hkcsvp", CSV_P, c.p)}</div>
      <div class="acts"><button type="button" class="btn main" data-hkcsv="go"${c.busy ? " disabled" : ""}>${c.busy ? "불러오는 중…" : "CSV 내려받기"}</button></div>
      <p class="sub hint">손님 정보 · 메모는 들어가지 않습니다. 기간 안의 하루라도 기록을 받지 못하면 파일을 만들지 않습니다.</p></div>`;
  }
  const ymdOf = t => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  // 기간 → [시작, 끝](끝 = 오늘 또는 지난달 말일)
  function csvRange(p, today) {
    if (p === "tm") return [today.slice(0, 8) + "01", today];
    if (p === "lm") { const d = new Date(today.slice(0, 8) + "01T00:00:00"); d.setDate(0); const e = ymdOf(d); return [e.slice(0, 8) + "01", e]; }
    const n = p === "7" ? 7 : 30; return [addDays(today, -(n - 1)), today];
  }
  function dates(from, to) { const L = []; for (let d = from; d <= to; d = addDays(d, 1)) L.push(d); return L; }
  // ① 객실별 투입 · 걷음: 청소 끝 · 완료 도장 한 줄 = 한 방 · 한 날. 손님 정보 · 추가 내용 · 재실 요청 글 · 비번 제공은 칸이 없다
  const hm = t => { if (!t) return ""; const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const RC_COLS = [
    { k: "date", h: "날짜" }, { k: "bld", h: "동" }, { k: "no", h: "호수" }, { k: "kind", h: "청소 종류" }, { k: "rtype", h: "객실구분" },
    { k: "lnState", h: "린넨 기록" },
    // 2026-12-13 8품목: 키 inL · inS · inB(= 침구류 합 장) · rcL · rcS · rcB는 예전 그대로 두고 품목별 칸을 더한다(예전 파일과 칸 이름이 이어짐)
    { k: "inL", h: "투입 바스 타월", num: true }, { k: "inS", h: "투입 페이스 타월", num: true }, ...BEDK.map(k => ({ k: "in_" + k, h: "투입 " + IT[k], num: true })), { k: "inB", h: "투입 침구류 합(장)", num: true }, { k: "inEdit", h: "투입 고침" },
    { k: "rcL", h: "걷음 바스 타월", num: true }, { k: "rcS", h: "걷음 페이스 타월", num: true }, ...BEDK.map(k => ({ k: "rc_" + k, h: "걷음 " + IT[k], num: true })), { k: "rcB", h: "걷음 침구류 합(장)", num: true }, { k: "rcEdit", h: "걷음 고침" },
    { k: "dirty", h: "더티룸" }, { k: "at", h: "완료 시각" }, { k: "by", h: "누른 사람" },
    // 2026-12-19 점검 C1: [＋ 린넨] 추가 기입(결정 234, 걷은 수 = 넣은 수)도 칸으로 — 예전에는 사용량 합에만 들어가고 방별로는 안 나왔다
    { k: "addN", h: "추가 기입 횟수", num: true }, ...KEYS.map(k => ({ k: "add_" + k, h: "추가 기입 " + IT[k], num: true })),
    { k: "how", h: "기록 방법" }];   // 2026-12-22: 기본대로(자동값) · 다르게(일부만 고침) · 센 값(직접 셈)
  // perDate = { 날짜: [roomSvc 문서…] } · roomOf = 객실 id → { bld, no }
  function rcRows(perDate, roomOf) {
    const R = [];
    Object.keys(perDate).sort().forEach(date => DOCS(perDate[date]).forEach(s => {
      const st = s && (s.done || s.cleaned), a = addSum(s); if (!st && !a) return;   // 추가 기입만 있는 방(청소 시작 뒤 · 끝 전)도 한 줄
      const id = s.roomId || String(s.id || "").split("__")[1] || "", r = (roomOf && roomOf(id)) || {};
      const l = st && (lnStamp(s.done) || lnStamp(s.cleaned)), c = st && (ofStamp(s.done) || ofStamp(s.cleaned));
      R.push({ date, bld: r.bld || "", no: r.no || id, kind: (st && st.kind) || "", rtype: (st && st.rtype) || "", lnState: !st ? "추가 기입만(청소 끝 전)" : l ? (c ? "기록" : "걷음 미입력") : "미입력",
        how: l ? howOf(lnStamp(s.done) ? s.done : s.cleaned) : "", addN: a ? a.n : "", ...Object.assign({}, ...KEYS.map(k => ({ ["add_" + k]: a ? a[k] : "" }))),
        inL: l ? l.large : "", inS: l ? l.small : "", inB: l ? bedSum(l) : "", inEdit: l && l.mode === "edit" ? "고침" : "",
        rcL: c ? c.large : "", rcS: c ? c.small : "", rcB: c ? bedSum(c) : "", rcEdit: c && c.mode === "edit" ? "고침" : "",
        ...Object.assign({}, ...BEDK.map(k => ({ ["in_" + k]: l ? l[k] : "", ["rc_" + k]: c ? c[k] : "" }))),
        dirty: isDirty(s) ? "더티룸" : "", at: st ? hm(st.at) : "", by: st ? st.by || "" : "" });
    }));
    return R.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.bld + a.no).localeCompare(b.bld + b.no, "ko", { numeric: true })));
  }
  // ② 날짜별 사용량: 하루 마감 기록(hk 칸)에서 — 화면 카드와 같은 계산(usage)
  const USE_COLS = [
    { k: "date", h: "날짜" }, { k: "occ", h: "점유 객실", num: true }, { k: "sale", h: "판매 객실", num: true }, { k: "tw", h: "투입 수건", num: true },
    { k: "rcTw", h: "걷음 수건", num: true }, { k: "clean", h: "린넨 기록 객실", num: true }, { k: "miss", h: "미입력 방", num: true },
    { k: "perOcc", h: "점유 객실당 수건", num: true }, { k: "perClean", h: "청소 객실당 수건", num: true }, { k: "base", h: "보통(28일 가운데 값)", num: true },
    { k: "spikeTxt", h: "튐" }, { k: "state", h: "자료" }];
  function useRows(snaps, from, to) {
    return usage(snaps, 400).filter(r => r.date >= from && r.date <= to).reverse()
      .map(r => Object.assign({}, r, { spikeTxt: r.spike === "hi" ? "많음" : r.spike === "lo" ? "적음" : r.few ? "비교할 날 부족" : "", state: r.none ? "자료 없음(이 기능 전)" : "" }));
  }

  // ③ 주별 · 월별 합계(화면 [주 | 월]과 같은 계산 — period). 기간과 겹치는 주 · 달 전체를 넣는다(잘린 주를 만들지 않음)
  const PER_COLS = [
    { k: "label", h: "기간" }, { k: "from", h: "시작" }, { k: "days", h: "자료 있는 날", num: true }, { k: "none", h: "자료 없는 날", num: true },
    { k: "occ", h: "점유 객실(객실·밤)", num: true }, { k: "sale", h: "판매 객실(객실·밤)", num: true }, { k: "tw", h: "투입 수건", num: true },
    { k: "rcTw", h: "걷음 수건", num: true }, { k: "gap", h: "투입 − 회수", num: true }, { k: "clean", h: "린넨 기록 객실", num: true }, { k: "miss", h: "미입력 방", num: true },
    { k: "perOcc", h: "점유 객실당 수건", num: true }, { k: "perClean", h: "청소 객실당 수건", num: true }, { k: "spike", h: "튄 날", num: true }];
  function perRows(snaps, unit, from, to) {
    return period(snaps, unit, 4000).filter(g => g.to >= from && g.from <= to).reverse()
      .map(g => Object.assign({}, g, { rcTw: g.rcDays ? g.rcTw : "", gap: g.rcDays ? g.gap : "", perOcc: g.perOcc == null ? "" : g.perOcc, perClean: g.perClean == null ? "" : g.perClean }));
  }

  // ---------- ⑤ 오늘 걷음 합계 · 튄 날 수(2026-12-08, 설계 5-3 · 6-2 — DB 변경 없음) ----------
  // svcObj = 오늘 청소 기록(객실 id → 문서). 린넨(투입) 표시가 있는 도장만 센다. 투입은 있는데 걷음이 없으면 "걷음 미입력"(A단계 전 기록 등)
  function rcToday(svcObj) {
    const o = Object.assign(vec(null), { rooms: 0, edit: 0, none: 0 });
    DOCS(Object.values(svcObj || {})).forEach(s => {
      const a = addSum(s); if (a) KEYS.forEach(k => { o[k] += a[k]; });   // 추가 기입도 걷음
      if (!s || !(s.done || s.cleaned)) return;
      if (!(lnStamp(s.done) || lnStamp(s.cleaned))) return;
      const r = ofStamp(s.done) || ofStamp(s.cleaned);
      if (!r) { o.none++; return; }
      ALL.forEach(k => { o[k] += r[k]; }); o.rooms++; if (r.mode === "edit") o.edit++;
    });
    return o;
  }
  const rcTodayTxt = o => (o && (o.rooms || o.none) ? ` · 걷음 ${txt(o)} · ${o.rooms}실${o.edit ? ` (고침 ${o.edit}실)` : ""}${o.none ? ` · 걷음 미입력 ${o.none}실` : ""}` : "");
  // 키핑 부서장 "다음 할 일" 맨 뒤 묶음: 사용량 카드(최근 14일)와 같은 숫자를 쓴다(한 곳에서 계산 — 원칙 4). 0일이면 null(줄 자체가 안 보임)
  function spikeDays(snaps) { return usage(snaps, 14).filter(r => r.spike).length; }

  OPS.HkLinen = { addSum, addDlg, ITEMS, KEYS, TW, BEDK, ALL, IT, SH, vec, bedSum, gapAlert, todayOf, DEV, devOf, devTxt, devToday, countDlg, countVal, countWhy, choose, step, autoOf, howOf, sameDef, VIEWS, period, PER_COLS, perRows, CSV_KINDS, CSV_P, csvRange, dates, RC_COLS, rcRows, USE_COLS, useRows, rcToday, rcTodayTxt, spikeDays, dirtyBtn, isDirty, towels, rcDefault, pick, ofStamp, txt, lineTxt, snapFields, usage, usageCard, N, SPIKE_HI, SPIKE_LO };
})(typeof window !== "undefined" ? window : globalThis);
