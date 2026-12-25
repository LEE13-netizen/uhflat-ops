/* [web] 2026-12-21 재고 한 곳(대표 결정 389 넓힌 범위 · 390~397 = 가, 설계 docs/채팅-재고기록-389-설계메모.md v2) — 화면 1차
   - 서버: DB 규칙 0092(stock_items · stock_moves · stock_put · stock_fix · stock_item_put · stock_moves_list). 0092가 없는 DB(운영 적용 전)에서는
     함수가 없다는 응답을 받으면 이 카드 전체를 숨긴다(기존 「린넨 · 세탁」 화면 그대로 — 기록 손실 없음).
   - 셈(설계 2장 · 394 = 가): 린넨 총재고 = 마지막 실사 + 그 뒤 입고 − 그 뒤 폐기(확인된 것) · 비품 = 마지막 실사 + 그 뒤 입고 − 그 뒤 불출(완료).
     투입 · 회수(청소 도장)는 도는 양이라 칸으로만. 이미 있는 기록(불출 · 폐기 장부 · 하루 마감 기록)은 다시 입력받지 않고 그대로 센다(원칙 1 · 4).
   - 동별 투입 · 회수: 하루 마감 기록의 동별 칸(hk.bb — web/hk-linen.js snapFields가 2026-12-21부터 남김). 그 전 날은 "동별 자료 없음"으로 센다(원칙 8).
   - 쓰기(실사 · 입고 · 고침 · 기타 품목) = 재고 관리자(391: 키핑 부서장 · 책임 매니저 · 프론트 부서장 · OWNER, 키핑은 담당 동만). 서버가 다시 막는다.
   - 손님 정보 없음. 메모는 40자 · 긴 숫자 막음(서버). CSV = 개인 계정만(OPS.Csv). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => (n == null || n === "" ? "—" : Number(n).toLocaleString("ko-KR"));
  const CATS = [["all", "전체"], ["linen", "린넨"], ["etc", "기타"]];
  // 2026-12-25 대표 지시 "하단에 비품관리는 뺴버려": 비품(생수 · 롤휴지 …)은 이 화면에서만 뺀다 — 품목 줄 · 지난 재고 사건 · 불출 기록은 서버에 그대로
  const shown = () => (S.items || []).filter(it => it.on && it.cat !== "supply");
  const VIEWS = [["d", "일자별"], ["w", "주간"], ["m", "월간"]];
  const BLDS = [["main", "본관"], ["annex", "신관"]];
  const DELIV_KEY = { big: "large", small: "small" };   // 불출 품목 키 → 재고 키(바스 · 페이스는 린넨 키로 묶음)
  // 폐기 장부(0042, 품목 5개) → 8품목 키. 이불 · 베개 커버는 1:1. 매트리스 커버(cover_m)는 장부에 퀸 · 싱글 / 침대 · 토퍼 구분이 없어 어느 품목에서도 빼지 않고 따로 밝힌다(원칙 8)
  const LG_KEY = { large: "large", small: "small", cover_d: "dc", cover_p: "pc" }, MATT = ["mq", "tq", "ms", "ts"];
  // 재고 11품목(0104, 결정 505) ← 청소 기록 8품목: 투입 · 회수를 묶는 표. 이불 커버는 청소 기록에 S · Q가 없어 S 줄에 "S+Q 합"으로 한 번만, 패드 · 이불솜은 청소 때 적지 않아 "—"(0이 아님)
  const LN_OF = { mcq: ["mq", "tq"], mcs: ["ms", "ts"], pds: [], pdq: [], dfs: [], dfq: [], dcs: null, dcq: null }, JOIN = "dc", JOIN_AT = "dcs";
  const lnSum = (o, k) => { const L = k in LN_OF ? LN_OF[k] : [k]; return !L || !L.length ? null : L.reduce((n, x) => n + (+((o || {})[x]) || 0), 0); };
  const lgKey = k => (k === "cover_m" ? null : LG_KEY[k] || k);   // 0096부터는 8품목 키 그대로 적힌다
  // 마지막 실사가 이보다 오래되면 맨 위에서 먼저 알린다(2026-12-22 대표 결정 "실사 주기적으로 유지" — 7일은 Ops 정리: 투입 · 회수가 자동값이라 실사가 유일한 확인 수단, 시험 운영 동안 짧게 — 대표 결정 아님). 바꾸는 곳은 여기 한 곳
  const CHECK_DAYS = 7;
  const S = { on: null, b: "main", view: "w", off: 0, cat: "all", items: [], moves: [], base: [], from: "", to: "", at: 0, busy: false, err: "", form: null, msg: "", draft: {}, note: "", saving: false, edit: null, logN: 5, uid: null, req: null, lost: null };

  const pad2 = x => String(x).padStart(2, "0"), ymdOf = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  const addDays = (s, n) => { const t = new Date(s + "T00:00:00"); t.setDate(t.getDate() + n); return ymdOf(t); };
  const today = () => (OPS.ymd ? OPS.ymd(Date.now()) : ymdOf(new Date()));
  const dayOf = at => ymdOf(new Date(typeof at === "number" ? at : Date.parse(at)));
  // 기간: d = 하루 · w = 월요일 시작 주 · m = 달. off = 0 이번, −1 지난 …
  function period(view, off, t) {
    t = t || today();
    if (view === "d") { const d = addDays(t, off); return { from: d, to: d, label: d.slice(5).replace("-", "/") }; }
    if (view === "m") { const x = new Date(t.slice(0, 8) + "01T00:00:00"); x.setMonth(x.getMonth() + off); const f = ymdOf(x); const e = new Date(x); e.setMonth(e.getMonth() + 1); e.setDate(0);
      return { from: f, to: ymdOf(e), label: f.slice(0, 7).replace("-", "년 ") + "월" }; }
    const d = new Date(t + "T00:00:00"), wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd + off * 7); const f = ymdOf(d), e = addDays(f, 6);
    return { from: f, to: e, label: `${f.slice(5).replace("-", "/")}~${e.slice(5).replace("-", "/")}` };
  }
  const missingFn = e => /PGRST202|42883|Could not find the function|does not exist/i.test(String((e && (e.code || "")) + " " + (e && e.message || "")));
  async function rpc(fn, args) {
    if (!OPS.SB) throw Object.assign(new Error("서버에 연결되지 않았습니다"), { code: "PGRST202" });
    const { data, error } = await OPS.SB.rpc(fn, args);
    if (error) { const x = new Error(error.message && /[가-힣]/.test(error.message) ? error.message : "저장하지 못했습니다 — 잠시 뒤 다시 눌러 주세요"); x.code = error.code; x.raw = error.message; throw x; }
    return data;
  }
  // 저장 요청 번호(DB 규칙 0101 stock_put · stock_fix의 p_req, 대표 결정 474 = 가): 같은 번호는 서버가 한 번만 저장한다.
  //   같은 내용을 다시 누르면 같은 번호, 내용이 바뀌었거나 저장에 성공했거나 창을 새로 열었으면 새 번호(S.req = 마지막 하나만 — 예전 값으로 되돌아온 저장이 옛 결과로 묶이지 않게)
  const newId = () => (G.crypto && G.crypto.randomUUID ? G.crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12));
  const reqOf = sig => { const k = JSON.stringify(sig); if (!S.req || S.req.k !== k) S.req = { k, id: newId() }; return S.req.id; };
  // 0101이 없는 서버는 p_req를 몰라 "함수 없음"으로 답한다(저장 안 됨) → 번호 없이 한 번 더 부른다. 그때 끊기면(e.noReq) 두 번 저장을 서버가 못 막으므로 안내가 다르다
  async function rpcReq(fn, args, sig) {
    try { return await rpc(fn, Object.assign({}, args, { p_req: reqOf(sig) })); }
    catch (e) { if (e.code !== "PGRST202" || !OPS.SB) throw e; }
    try { return await rpc(fn, args); } catch (e) { e.noReq = true; throw e; }
  }
  // 응답을 못 받은 실패(연결 끊김)는 서버에 저장됐을 수도 있다 — 번호를 보냈으면 그대로 다시 눌러도 한 번만 저장되고, 못 보냈으면 기록을 먼저 보게 한다
  const netErr = e => !(e && e.code) && /fetch|network|load failed|timeout|abort/i.test(String((e && (e.raw || e.message)) || ""));
  const LOST_NET = "연결이 끊겨 저장됐는지 모릅니다 — 아래 「최근 실사 · 입고」에 없을 때만 다시 저장해 주세요(적은 수는 그대로 있습니다).";
  const LOST_REQ = "연결이 끊겨 저장됐는지 모릅니다 — 그대로 다시 저장을 눌러 주세요. 이미 저장됐어도 두 번 저장되지 않습니다.";
  // 창을 닫으면 번호를 버린다(진짜 두 번째 입고가 막히지 않게) → 닫았다 다시 열면 기록을 먼저 보라고 10분 동안 알린다. 저장에 성공하면 지움
  const LOST_OPEN = "조금 전 연결이 끊겨 저장됐는지 모릅니다 — 아래 「최근 실사 · 입고」 맨 위를 먼저 보세요.";
  const lostOn = () => !!(S.lost && S.lost.b === S.b && Date.now() - S.lost.at < 600000);
  // 불러오기: 기간 사건 + "지금" 기준(내일부터 본 기준 = 지금까지 마지막 실사 + 그 뒤 입고)
  async function load(force, done) {
    if (S.busy || S.on === false) return;
    const p = period(S.view, S.off);
    if (!force && S.at && S.from === p.from && S.to === p.to && Date.now() - S.at < 60000) return;
    S.busy = true; S.from = p.from; S.to = p.to;   // 오류가 나도 같은 기간은 60초 안에 다시 부르지 않음(그리기 → 불러오기 끝없는 반복 막음)
    try {
      const t1 = addDays(today(), 1);
      // 사건은 늘 오늘까지 읽는다: 지난 기간의 줄을 나중에 고치거나 취소한 것(fix · void)은 그 기간 밖에 있음. 시작은 최근 기록 칸이 쓰는 14일 전까지(서버 상한 400일)
      const d14 = addDays(today(), -14), mf = p.from < d14 ? p.from : d14, lim0 = addDays(mf, 400), mt = p.to > today() ? p.to : today() < lim0 ? today() : lim0;
      // 폐기 · 분실 · 타지점 불출 · 오염 합계 + 기간 시작 · 지금 장부재고(0096, 서버 계산 — 폐기 장부를 못 보는 계정도 총재고가 맞음). 0096이 없는 서버면 null → 예전처럼 화면이 폐기 장부로 셈
      const loss = rpc("linen_loss_list", { p_from: p.from, p_to: p.to }).catch(e => { if (missingFn(e)) return null; throw e; });
      const [a, b, L0] = await Promise.all([rpc("stock_moves_list", { p_from: mf, p_to: mt }), rpc("stock_moves_list", { p_from: t1, p_to: t1 }), loss]);
      S.loss = L0 && Array.isArray(L0.days) ? L0 : null;
      Object.assign(S, { on: true, items: a.items || [], moves: a.moves || [], base: b.base || [], since: b, from: p.from, to: p.to, at: Date.now(), err: "" });
      // "지금" 계산에 쓰는, 기준 뒤 사건(고침 · 취소)은 기간 밖일 수 있어 지금까지 범위를 한 번 더 읽는다(기준이 있는 품목만, 최대 1년)
      const oldest = (S.base || []).reduce((m, x) => (!m || x.at < m ? x.at : m), "");
      if (oldest) { const f = dayOf(oldest), lim = addDays(today(), -365), c = await rpc("stock_moves_list", { p_from: f < lim ? lim : f, p_to: today() }); S.recent = c.moves || []; }
      else S.recent = [];
    } catch (e) { if (missingFn(e)) S.on = false; else { S.err = e.message || String(e); S.at = Date.now(); } }
    finally { S.busy = false; if (done) done(); }
  }
  // 동마다 린넨 실사가 오래된 정도(원칙 3): { b, name, never: 한 번도 안 센 린넨 품목 수, days: 가장 오래된 마지막 실사 뒤 날 수 }. 서버 자료가 없으면 []
  const ageDays = at => Math.round((new Date(today() + "T00:00:00") - new Date(dayOf(at) + "T00:00:00")) / 864e5);
  function stale(only) {
    if (S.on !== true) return [];
    const L = (S.items || []).filter(it => it.on && it.cat === "linen"); if (!L.length) return [];
    return BLDS.filter(([b]) => !only || b === only).map(([b, name]) => { const B = L.map(it => (S.base || []).find(x => x.b === b && x.item === it.id)), ok = B.filter(Boolean);
      return { b, name, n: L.length, never: B.length - ok.length, days: ok.length ? Math.max(...ok.map(x => ageDays(x.at))) : null }; }).filter(x => x.never || x.days >= CHECK_DAYS);
  }
  const staleTxt = x => `${x.name} 린넨 실사 ${[x.never ? (x.never === x.n ? "아직 없음" : `안 센 품목 ${x.never}개`) : "", x.days >= CHECK_DAYS ? `${x.days}일 지남` : ""].filter(Boolean).join(" · ")}`;
  // 폐기 장부를 며칠 전까지 읽어야 총재고가 맞는가(가장 오래된 실사 · 보고 있는 기간) — 화면(app.js lgLoad)이 씀, 최대 400일
  function needDays() { if (S.loss) return 45; const a = (S.base || []).map(x => ageDays(x.at)).concat(S.from ? [ageDays(S.from + "T00:00:00")] : []); return Math.min(400, Math.max(45, ...a.map(n => n + 2))); }
  // 사건 정리: count · in · note 줄마다 고침(fix) 마지막 값 · 취소(void) 반영
  function settle(moves) {
    const refs = {}; (moves || []).forEach(m => { if (m.ref) (refs[m.ref] || (refs[m.ref] = [])).push(m); });
    return (moves || []).filter(m => m.kind === "count" || m.kind === "in" || m.kind === "note").map(m => {
      const R = refs[m.id] || [], v = R.some(x => x.kind === "void"), fx = R.filter(x => x.kind === "fix").sort((a, b) => a.id - b.id).pop();
      return Object.assign({}, m, { qty: fx ? fx.qty : m.qty, fixed: !!fx, void: v });
    }).filter(m => !m.void);
  }
  // ctx = { snaps, deliv, lgOk(확인된 폐기 [{row}]), lgFull(이 계정이 폐기 장부를 다 보고, 필요한 날까지 읽었나), live(오늘 지금까지 = { date, bb } — 하루 마감 전) }
  function calc(ctx, cat) {
    cat = cat || S.cat;
    const b = S.b, P = settle(S.moves).filter(m => m.b === b), R = settle(S.recent || []).filter(m => m.b === b);
    const inP = (m, f, t) => { const d = dayOf(m.at); return d >= f && d <= t; };
    const deliv = (ctx.deliv || []).filter(d => d && d.done && !d.cancel && (d.b || String(d.roomId || "").split("-")[0]) === b);
    const disc = (ctx.lgOk || []).filter(s => s.row && s.row.b === b), L0 = S.loss || null;
    const linIds = new Set((S.items || []).filter(it => it.on && it.cat === "linen").map(it => it.id));   // 켜진 품목에 없는 옛 줄(끈 품목 · 구분 없는 커버)은 합계에만
    // 이 기간 구분별 합(서버 합계): f = discard | soil | lost | out
    const lq = (k, f) => L0.days.filter(x => x.b === b && x.flow === f && (k ? lgKey(x.item) === k : x.item === "cover_m" || !linIds.has(lgKey(x.item)))).reduce((n, x) => n + (+x.qty || 0), 0);
    const lb = (w, k) => { const x = (L0[w] || []).find(y => y.b === b && y.item === k); return x ? +x.qty : null; };
    const bbDays = bbOf(ctx, b, S.from, S.to), live = bbDays.some(s => s.live);
    const last = S.to < today() ? S.to : today(); let days = 0; for (let d = S.from; d <= last; d = addDays(d, 1)) days++;
    const rows = shown().filter(it => cat === "all" || it.cat === cat).map(it => {
      const k = it.id, lin = it.cat === "linen";
      const base = (S.base || []).find(x => x.b === b && x.item === k) || null;
      const delQ = (f, t, after) => deliv.reduce((n, d) => { const at = d.done.at; if ((after != null ? at > after : true) && (f ? dayOf(at) >= f && dayOf(at) <= t : true))
        Object.keys(d.items || {}).forEach(x => { if ((DELIV_KEY[x] || x) === k) n += +d.items[x] || 0; }); return n; }, 0);
      const disQ = (f, t, after) => disc.reduce((n, s) => (lgKey(s.row.item) === k && (after != null ? Date.parse(s.row.at) > after : true) && (f ? dayOf(s.row.at) >= f && dayOf(s.row.at) <= t : true) ? n + (+s.row.qty || 0) : n), 0);
      // 지금 계산 값 = 기준(마지막 실사 + 그 뒤 입고, 서버) − 그 뒤 폐기(린넨) / 불출(비품)
      const bAt = base ? Date.parse(base.at) : null;
      const now = lin && L0 ? lb("now", k) : base ? base.qty + (base.in_after || 0) - (lin ? disQ(null, null, bAt) : delQ(null, null, bAt)) : null;
      const lastC = R.filter(m => m.item === k && m.kind === "count").sort((a, c) => (a.at < c.at ? 1 : -1))[0] || null;
      const pin = P.filter(m => m.item === k && m.kind === "in" && inP(m, S.from, S.to)).reduce((n, m) => n + m.qty, 0);
      const pc = P.filter(m => m.item === k && (m.kind === "count" || m.kind === "note") && inP(m, S.from, S.to)).sort((a, c) => (a.at < c.at ? 1 : -1))[0] || null;
      const per = w => (lin && lnSum({}, k) != null ? bbDays.reduce((n, s) => n + lnSum(s.bb[w], k), 0) : null), ln = per("ln"), rc = per("rc");
      const jn = w => (k === JOIN_AT ? bbDays.reduce((n, s) => n + (+((s.bb[w] || {})[JOIN]) || 0), 0) : null);
      const disP = lin && L0 ? lq(k, "discard") : lin && !MATT.includes(k) && ctx.lgFull !== false ? disQ(S.from, S.to) : null, has = lin && bbDays.length > 0 && ln != null;
      // 로스율 = (폐기 + 분실) ÷ 기간 시작 장부재고(청소표 「린넨」 탭과 같은 식) · 오염률 = 오염 ÷ 이 기간 회수
      const lost = lin && L0 ? lq(k, "lost") : null, outP = lin && L0 ? lq(k, "out") : null, soil = lin && L0 ? lq(k, "soil") : null, start = lin && L0 ? lb("start", k) : null;
      // 실사 차이 = 센 값 − 그때 장부(저장할 때 함께 남긴 계산 값). 그때 계산 값이 없으면(첫 실사) 비교 없음
      const cd = lastC && lastC.calc != null ? lastC.qty - lastC.calc : null;
      return { id: k, name: it.name, unit: it.unit, cat: it.cat, base, last: lastC, now, inP: pin, cntP: pc, disP, delP: delQ(S.from, S.to), ln: has ? ln : null, rc: has ? rc : null, gap: has ? ln - rc : null,
        diff: cd, diffPct: cd != null && lastC.calc ? cd / lastC.calc : null, disPct: disP != null && has && ln ? disP / ln : null,
        noLn: lin && ln == null, join: k === JOIN_AT && bbDays.length ? { ln: jn("ln"), rc: jn("rc") } : null,
        lost, outP, soil, start, lossPct: start > 0 ? (disP + lost) / start : null, soilPct: soil != null && has && rc ? soil / rc : null };
    });
    // 린넨 합계 · 기본대로(자동값) 비율: 분모 = 표시(dl · dr)가 있는 날의 투입 + 회수 장 수
    const LR = rows.filter(r => r.cat === "linen"), add = f => LR.reduce((n, r) => n + (r[f] || 0), 0);
    const inR = r => (r.flow || "discard") === "discard" && (() => { const d = dayOf(r.at); return d >= S.from && d <= S.to; })(), matt = L0 ? lq(null, "discard") : ctx.lgFull === false ? 0 : disc.filter(s => s.row.item === "cover_m" && inR(s.row)).reduce((n, s) => n + (+s.row.qty || 0), 0);
    const dirty = L0 || ctx.lgFull === false ? 0 : disc.filter(s => s.row.why === "dirty" && inR(s.row)).reduce((n, s) => n + (+s.row.qty || 0), 0);
    const jo = (LR.find(r => r.join) || {}).join || { ln: 0, rc: 0 }, tl = bbDays.length ? add("ln") + jo.ln : null, tr = bbDays.length ? add("rc") + jo.rc : null, td = !L0 && ctx.lgFull === false ? null : add("disP") + matt;
    const sum = LR.length ? { now: LR.every(r => r.now != null) ? add("now") : null, ln: tl, rc: tr, gap: tl == null ? null : tl - tr, dis: td, disPct: td != null && tl ? td / tl : null, inP: add("inP"), delP: add("delP"), matt, dirty } : null;
    if (sum && L0) { const st = LR.every(r => r.start != null) ? add("start") : null, soil = add("soil"), lost = add("lost"); Object.assign(sum, { start: st, lost, outP: add("outP"), soil, lossPct: st ? (td + lost) / st : null, soilPct: tr ? soil / tr : null }); }
    const aD = bbDays.filter(s => s.bb.dl), sv = o => Object.keys(o || {}).reduce((n, k) => n + (k === "bed" ? 0 : +o[k] || 0), 0);
    const aAll = aD.reduce((n, s) => n + sv(s.bb.ln) + sv(s.bb.rc), 0), auto = aAll ? { pct: aD.reduce((n, s) => n + sv(s.bb.dl) + sv(s.bb.dr), 0) / aAll, days: aD.length } : null;
    return { rows, days, bbDays: bbDays.length, live, sum, auto, none: bbDays.reduce((n, s) => n + (+((s.bb.n || {}).none) || 0), 0) };
  }
  // 그 동의 투입 · 회수가 있는 날들: 하루 마감 기록 + 오늘(아직 마감 전이면 지금까지). [{ date, bb, live }]
  function bbOf(ctx, b, from, to) {
    const L = (ctx.snaps || []).filter(s => s && s.kind !== "manual" && s.date >= from && s.date <= to && s.hk && s.hk.bb).map(s => ({ date: s.date, bb: s.hk.bb[b] || {} })), v = ctx.live;
    if (v && v.bb && v.date >= from && v.date <= to && !L.some(s => s.date === v.date)) L.push({ date: v.date, bb: v.bb[b] || {}, live: true });   // 그 동 칸이 없음 = 그날 그 동 청소 기록 0
    return L;
  }
  // 재고 관리자(391 = 가) — 화면에서 단추를 보일지만(서버가 다시 막음)
  function canMgr(b) {
    const A = OPS.Auth; if (!A || A.kind !== "personal") return false;
    if (A.owner) return true;
    const ok = (A.head && (A.dept === "HK" || A.dept === "FO")) || A.lead;
    return !!ok && (A.dept !== "HK" || !A.homeB || !b || A.homeB === b);
  }
  function seg(name, list, cur) { return `<span class="seg" role="group" aria-label="${esc(name)}">${list.map(([v, t]) => `<button type="button" data-stk="${esc(name)}|${esc(v)}" aria-pressed="${v === cur}">${esc(t)}</button>`).join("")}</span>`; }
  // 카드. ctx = { snaps, deliv, lgOk, bName(id) }
  const bNm = b => (BLDS.find(x => x[0] === b) || [])[1];
  const typed = () => Object.keys(S.draft).filter(k => String(S.draft[k]).trim() !== "");
  function card(ctx) {
    // 처음 여는 동 = 담당 동(키핑은 자기 동만 적음, 결정 200). 계정이 바뀌면 다시
    const A = OPS.Auth, uid = (A && A.uid) || ""; if (S.uid !== uid) { S.uid = uid; S.b = A && A.dept === "HK" && !A.owner && BLDS.some(x => x[0] === A.homeB) ? A.homeB : "main"; S.form = null; S.draft = {}; S.note = ""; S.edit = null; }
    if (S.on === false) return "";
    if (S.on === null && S.err) { load(false, ctx.render); return `<section class="card stkcard" id="stkCard"><h2>재고</h2><p class="sub">재고 기록을 불러오지 못했습니다 — 잠시 뒤 다시 엽니다. (${esc(S.err)})</p></section>`; }
    if (S.on === null) { load(false, ctx.render); return `<section class="card stkcard" id="stkCard"><h2>재고</h2><p class="sub">불러오는 중…</p></section>`; }
    load(false, ctx.render);
    const cats = CATS.filter(([c]) => c === "all" || shown().some(it => it.cat === c)); if (!cats.some(([c]) => c === S.cat)) S.cat = "all";
    const C = calc(ctx), p = period(S.view, S.off), mgr = (OPS.Stock.canMgr || canMgr)(S.b), bn = (BLDS.find(x => x[0] === S.b) || [])[1];
    const lastAny = C.rows.map(r => r.last).filter(Boolean).sort((a, c) => (a.at < c.at ? 1 : -1))[0];
    const top = `<p class="sub stkwhere">${esc(bn)} · 마지막 실사 ${lastAny ? `<b data-noi18n>${esc(dayOf(lastAny.at).slice(5).replace("-", "/"))}</b> ${esc(lastAny.by || "")}` : mgr ? "<b>아직 없음</b> — [실사 적기]로 처음 센 값을 넣어 주세요" : "<b>아직 없음</b>"} · 투입 · 회수 · 불출(바스 · 페이스) · 폐기는 이미 있는 기록에서 저절로 셉니다</p>`;
    const bar = `<div class="stkbar">${seg("b", BLDS, S.b)}${seg("view", VIEWS, S.view)}<span class="seg" role="group" aria-label="기간 옮기기"><button type="button" data-stk="off|-1" aria-label="이전">◀</button><button type="button" data-stk="off|0" aria-pressed="${S.off === 0}" data-noi18n>${esc(p.label)}</button><button type="button" data-stk="off|1" aria-label="다음"${S.off >= 0 ? " disabled" : ""}>▶</button></span>${cats.length > 2 ? seg("cat", cats, S.cat) : ""}</div>
      <div class="acts stkacts">${mgr ? `<button type="button" class="btn main" data-stk="form|count">실사 적기</button><button type="button" class="btn" data-stk="form|in">입고 적기</button>${S.loss && OPS.LinenLedger && OPS.LinenLedger.flowOn() ? `<button type="button" class="btn" data-lgnew="out">타지점 불출 적기</button>` : ""}` : ""}${OPS.Csv && OPS.Csv.allowed() ? `<button type="button" class="btn" data-stk="csv|1">CSV</button>` : ""}</div>`;
    // 품목 한 줄(대표: 청소표 「린넨」 탭처럼 한눈에) — 왼쪽 = 지금 재고(실사 · 장부 · 차이), 오른쪽 = 고른 기간에 움직인 수
    const pct = x => (x == null ? "—" : (Math.round(x * 1000) / 10).toLocaleString("ko-KR") + "%"), sg = n => (n == null ? "—" : (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n)));
    // 0096이 있으면 폐기율 자리에 로스율 · 분실 · 타지점 불출 · 오염
    const L0 = !!S.loss, soilTd = r => (r.soil ? `${fmt(r.soil)}${r.soilPct == null ? "" : ` <small>(${pct(r.soilPct)})</small>`}` : fmt(r.soil));
    const LH = L0 ? ["폐기", "분실", "타지점 불출", "로스율", "오염(오염률)"] : ["폐기", "폐기율"];
    const lossTds = r => (L0 ? (r.cat && r.cat !== "linen" ? "<td>—</td>".repeat(5) : `<td>${fmt(r.disP)}</td><td>${fmt(r.lost)}</td><td>${fmt(r.outP)}</td><td><b>${r.lossPct == null ? `<small class="sub">시작 재고 없음</small>` : pct(r.lossPct)}</b></td><td>${soilTd(r)}</td>`)
      : `<td>${r.cat && r.cat !== "linen" ? "—" : MATT.includes(r.id) ? `<small class="sub">구분 안 됨</small>` : fmt(r.disP)}</td><td>${pct(r.disPct)}</td>`);
    const th = `<tr class="gh"><th></th><th colspan="4">지금 재고</th><th colspan="${5 + LH.length}">${esc(p.label)} 합계</th></tr><tr><th>품목</th><th>총재고</th><th>실사</th><th>그때 장부</th><th>차이</th><th>투입</th><th>회수</th><th>투입−회수</th>${LH.map(h => `<th>${h}</th>`).join("")}<th>입고</th><th>불출</th></tr>`;
    const grp = c => `<tr class="grp"><td colspan="${10 + LH.length}">${esc((CATS.find(x => x[0] === c) || [])[1])}</td></tr>`;
    let lastCat = "";
    const nd = C.bbDays ? "—" : `<small class="sub">자료 없음</small>`;
    // 이불 커버 S 줄 = S+Q 합(두 줄을 한 칸으로 묶음, 청소 기록에 S · Q 구분이 없음) · Q 줄은 칸 없음
    const two = shown().some(it => it.id === "dcq"), io = r => { if (two && r.id === "dcq") return "";
      if (r.join) { const c = v => `<td${two ? ` rowspan="2"` : ""} class="stkjoin">${v} <small class="sub">S+Q 합</small></td>`; return c(fmt(r.join.ln)) + c(fmt(r.join.rc)) + c(sg(r.join.ln - r.join.rc)); }
      if (r.cat !== "linen" || (r.noLn && C.bbDays && r.id !== JOIN_AT)) return "<td>—</td>".repeat(3);
      return `<td>${r.ln == null ? nd : fmt(r.ln)}</td><td>${r.rc == null ? nd : fmt(r.rc)}</td><td>${r.gap == null ? "—" : sg(r.gap)}</td>`; };
    const tr = r => (S.cat === "all" && cats.length > 2 && r.cat !== lastCat ? (lastCat = r.cat, grp(r.cat)) : "") + `<tr data-stkrow="${esc(r.id)}"><td>${esc(r.name)}${r.cat === "etc" ? ` <span class="tag">기타</span>` : ""} <small class="sub">${esc(r.unit)}</small></td>
      <td><b>${r.now == null ? `<small class="sub">실사 전</small>` : fmt(r.now)}</b></td><td>${r.last ? `${fmt(r.last.qty)} <small class="sub">${esc(dayOf(r.last.at).slice(5).replace("-", "/"))}</small>${r.last.src === "chat" ? ` <span class="tag">채팅</span>` : ""}` : "—"}</td><td>${r.last && r.last.calc != null ? fmt(r.last.calc) : "—"}</td>
      <td${r.diff ? ` class="bad"` : ""}>${sg(r.diff)}${r.diffPct ? ` <small>(${pct(Math.abs(r.diffPct))})</small>` : ""}</td>
      ${io(r)}
      ${lossTds(r)}<td>${fmt(r.inP || null)}</td><td>${fmt(r.delP || null)}</td></tr>`;
    const Z = C.sum, sumRow = !Z ? "" : `<tr class="sum"><td>린넨 합계</td><td><b>${fmt(Z.now)}</b></td><td>—</td><td>—</td><td>—</td><td><b>${Z.ln == null ? nd : fmt(Z.ln)}</b></td><td><b>${Z.rc == null ? nd : fmt(Z.rc)}</b></td><td>${sg(Z.gap)}</td>${lossTds(Object.assign({}, Z, { disP: Z.dis }))}<td>${fmt(Z.inP || null)}</td><td>${fmt(Z.delP || null)}</td></tr>`;
    const LN = C.rows.filter(r => r.cat === "linen"), ET = C.rows.filter(r => r.cat !== "linen");
    const tbl = C.rows.length ? `<p class="sub stkslide">표를 옆으로 밀면 차이 · 투입 · 회수 · ${L0 ? "로스율이" : "폐기율이"} 나옵니다 →</p><div class="tscroll"><table class="stktbl">${th}${LN.map(tr).join("")}${sumRow}${ET.map(tr).join("")}</table></div>` : `<div class="empty">품목이 없습니다.</div>`;
    // 먼저 알릴 것(원칙 3 · 8): 실사가 오래됨 · 자료 없는 날 · 자동값 비율 · 폐기를 못 보는 계정
    const ST = stale(S.b), miss = C.days - C.bbDays;
    const warn = (ST.length && mgr ? `<p class="lnwarn stkold" role="status"><b>${esc(ST.map(staleTxt).join(" · "))}</b> — 총재고가 맞는지 [실사 적기]로 세어 주세요(${CHECK_DAYS}일마다).</p>` : "")
      + (Z && miss ? `<p class="lnwarn stkmiss" role="status">투입 · 회수 자료 없는 날 <b>${miss}</b>일(${C.days}일 중) — 그날 하루 마감 기록이 없어 합계에서 빠졌습니다(0이 아님).</p>` : "")
      + (Z && C.none ? `<p class="lnwarn" role="status">린넨을 안 적고 끝낸 방 <b>${C.none}</b>실 — 투입 · 회수 합계에 없습니다.</p>` : "")
      + (Z && !L0 && ctx.lgFull === false ? `<p class="sub hint stknolg">폐기 기록을 모두 읽지 못했습니다 — 총재고에서 폐기가 덜 빠졌을 수 있습니다(폐기 장부는 키핑 부서장 · 책임 매니저 · OWNER 등만 봅니다).</p>` : "");
    const autoL = Z && C.auto ? `<p class="stkauto">투입 · 회수 가운데 <b data-noi18n>${pct(C.auto.pct)}</b>는 룸메이드가 [이상 없음]으로 남긴 <b>기본값</b>(실제로 센 수가 아님) — 맞는지는 실사 차이로 확인합니다.${C.auto.days < C.bbDays ? ` <span class="sub">표시가 있는 ${C.auto.days}일 기준</span>` : ""}</p>` : "";
    const note = `<p class="sub hint">총재고(창고 + 사용 중 + 오염 + 세탁 중) = 마지막 실사 + 그 뒤 입고 − 그 뒤 ${L0 ? "확인된 폐기 · 분실 · 타지점 불출(린넨)" : "폐기(린넨, 확인된 것)"}. 투입 · 회수는 도는 양이라 총재고에서 빼지 않습니다.${two ? " 청소 기록에는 이불 커버 S · Q 구분이 없어 합으로 보이고, 패드 · 이불솜은 청소 때 적지 않습니다(—)." : ""} <b>차이</b> = 센 값 − 그때 장부, 괄호 = 차이 ÷ 그때 장부. ${L0 ? "<b>로스율</b> = 이 기간 (폐기 + 분실) ÷ 기간 시작 장부재고(확인된 것만). <b>오염률</b> = 이 기간 오염 ÷ 이 기간 회수 — 오염은 세탁해 다시 쓰므로 총재고에서 빼지 않습니다." : "<b>폐기율</b> = 이 기간 폐기 ÷ 이 기간 투입(확인된 폐기만)."}${C.live ? " 오늘은 지금까지의 청소 기록입니다." : ""}${Z && Z.matt ? ` ${shown().some(it => it.id === "mcq") ? "옛 품목 이름으로 적힌" : "매트리스 커버"} 폐기 ${fmt(Z.matt)}장은 폐기 장부에 퀸 · 싱글 구분이 없어 합계에만 넣고 품목 총재고에서는 빼지 못했습니다.` : ""}${Z && Z.dirty ? ` 폐기 가운데 오염 사유 ${fmt(Z.dirty)}장.` : ""}</p>`;
    return `<section class="card stkcard" id="stkCard"><h2>재고 <small>${esc(bn)} · ${esc(p.label)}</small></h2>${top}${bar}${S.form ? form(C) : ""}${S.msg ? `<p class="msg" role="status">${esc(S.msg)}</p>` : ""}${S.err ? `<p class="msg err">${esc(S.err)}</p>` : ""}${S.form ? "" : warn}${autoL}${tbl}${log(mgr)}${note}</section>`;
  }
  // 최근 실사 · 입고(고치기 · 취소 = 재고 관리자, 서버 stock_fix). 지우지 않고 고침 · 취소 줄이 더해진다
  const KN = { count: "실사", in: "입고", note: "참고" };
  function logRows() {
    const M = {}; (S.recent || []).concat(S.moves || []).forEach(m => { M[m.id] = m; });
    const L = Object.values(M), refs = {}; L.forEach(m => { if (m.ref) (refs[m.ref] || (refs[m.ref] = [])).push(m); });
    return L.filter(m => m.b === S.b && KN[m.kind]).map(m => { const R = (refs[m.id] || []).sort((a, c) => a.id - c.id); return Object.assign({}, m, { fx: R.filter(x => x.kind === "fix").pop() || null, vd: R.find(x => x.kind === "void") || null }); })
      .sort((a, c) => (a.at < c.at ? 1 : a.at > c.at ? -1 : c.id - a.id));
  }
  const itOf = id => (S.items || []).find(x => x.id === id) || { name: id, unit: "" };
  const at2 = at => { const d = new Date(at); return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  function log(mgr) {
    const L = logRows(); if (!L.length) return "";
    const li = m => { const it = itOf(m.item), ed = S.edit && S.edit.id === m.id && !m.vd, q = m.fx ? m.fx.qty : m.qty;
      return `<li data-stklog="${m.id}"${m.vd ? ` class="void"` : ""}><span><span class="tag">${KN[m.kind]}</span> <span>${esc(it.name)}</span> <b data-noi18n>${fmt(q)}</b> <small class="sub">${esc(it.unit)}</small>${m.fx ? ` <small class="sub">고침 <span data-noi18n>${fmt(m.qty)} → ${fmt(m.fx.qty)} · ${esc(m.fx.by || "")}</span></small>` : ""} <small class="sub" data-noi18n>${esc(at2(m.at))} · ${esc(m.by || "")}</small>${m.src === "chat" ? ` <span class="tag">채팅</span>` : ""}${m.note ? ` <small class="sub" data-noi18n>${esc(m.note)}</small>` : ""}${m.vd ? ` <small class="sub">취소됨 <span data-noi18n>${esc(m.vd.by || "")}</span></small>` : ""}</span>
        ${!mgr || m.vd ? "" : ed ? `<span class="stkform stked"><input type="number" inputmode="numeric" min="0" max="99999" id="stkFix-${m.id}" data-stkfix="1" value="${esc(S.edit.v)}" aria-label="${esc(it.name)} 맞는 수"><button type="button" class="btn sm main" data-stk="fix|${m.id}"${S.saving ? " disabled" : ""}>${S.saving ? "저장 중…" : "저장"}</button><button type="button" class="btn sm" data-stk="edit|">닫기</button></span>`
          : `<span class="stked"><button type="button" class="btn sm" data-stk="edit|${m.id}"${S.saving ? " disabled" : ""}>고치기</button><button type="button" class="btn sm" data-stk="void|${m.id}"${S.saving ? " disabled" : ""}>취소</button></span>`}</li>`; };
    return `<div class="stklog"><h3>최근 실사 · 입고 <small>${esc(bNm(S.b))}</small></h3>${mgr ? `<p class="sub hint">잘못 적었으면 그 줄에서 [고치기] · [취소] — 지워지지 않고 고친 사람이 남습니다.</p>` : ""}<ul>${L.slice(0, S.logN).map(li).join("")}</ul>${L.length > S.logN ? `<button type="button" class="btn sm" data-stk="more|1">더 보기 (<span data-noi18n>${L.length - S.logN}</span>)</button>` : ""}</div>`;
  }
  // ---------- 시트 표 붙여 넣기(결정 505 · 507, 대표 "정확성은 실수 가능성없어 ?") ----------
  //   순서가 아니라 품목 이름으로 맞춘다. 못 읽은 줄 · 빠진 품목 · 두 번 나온 품목 · 수가 아닌 칸이 하나라도 있으면 아무 칸도 채우지 않고 저장도 막는다(원칙 5 · 8).
  //   읽는 칸 = 제목이 「현재 장부재고」(없으면 「재고(전체 실사)」)인 칸. 제목 줄이 없으면 수 칸이 하나뿐일 때만. 표가 가로로 누워 있어도(품목이 제목 줄) 읽는다
  const nmKey = t => String(t || "").toLowerCase().replace(/[\s()\[\]·._/-]/g, "").replace(/매트리스/g, "매트").replace(/타월|수건/g, "타올").replace(/베개커버/g, "베개피").replace(/싱글/g, "s").replace(/퀸/g, "q").replace(/^(바스|페이스)$/, "$1타올");
  const COLS_OK = ["현재장부재고", "재고전체실사"], SKIP = /^(합계|총계|계|total)$/;
  function tsv(text) {   // 구글 시트 · 엑셀 복사 글(칸 안 줄바꿈은 따옴표로 감싸 옴)
    const R = [[]]; let c = "", q = false; const t = String(text || "").replace(/\r\n?/g, "\n");
    for (let i = 0; i < t.length; i++) { const x = t[i];
      if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
      else if (x === '"' && c === "") q = true; else if (x === "\t" || x === "\n") { R[R.length - 1].push(c.trim()); c = ""; if (x === "\n") R.push([]); } else c += x; }
    R[R.length - 1].push(c.trim()); return R.filter(r => r.some(x => x !== ""));
  }
  const numOf = x => { const v = String(x || "").replace(/,/g, "").replace(/ ?장$/, ""); return /^\d{1,5}$/.test(v) ? +v : null; };
  // items = [{ id, name }] → { ok, col, vals: {id: 수}, from: {id: 시트 이름}, errs: [글] }
  function readSheet(text, items) {
    let R = tsv(text); const K = {}, errs = [], vals = {}, from = {}; items.forEach(x => { K[nmKey(x.name)] = x.id; });
    const bad = m => ({ ok: false, errs: [m], vals: {}, from: {} }), W = Math.max(0, ...R.map(r => r.length)), hit = (rows, c) => rows.filter(r => K[nmKey(r[c])]).length;
    const best = rows => { let b = [0, 0]; for (let c = 0; c < Math.max(0, ...rows.map(r => r.length)); c++) { const n = hit(rows, c); if (n > b[1]) b = [c, n]; } return b; };
    const T = Array.from({ length: W }, (_, c) => R.map(r => r[c] || "")); if (best(T)[1] > best(R)[1]) R = T;
    const [nc, n] = best(R); if (!n) return bad("품목 이름을 찾지 못했습니다 — 품목 이름이 있는 줄까지 함께 복사해 주세요.");
    const first = R.findIndex(r => K[nmKey(r[nc])]), head = R.slice(0, first), body = R.slice(first); let cols = [], col = "";
    for (const w of COLS_OK) { cols = []; head.forEach(r => r.forEach((x, c) => { if (nmKey(x) === w && !cols.includes(c)) cols.push(c); })); if (cols.length) { col = w === COLS_OK[0] ? "현재 장부재고" : "재고(전체 실사)"; break; } }
    if (!cols.length) { for (let c = 0; c < R[first].length || c < W; c++) if (c !== nc && body.some(r => numOf(r[c]) != null)) cols.push(c); if (cols.length > 1) return bad("어느 칸이 재고인지 모릅니다 — 「현재 장부재고」가 적힌 제목 줄까지 함께 복사해 주세요."); }
    if (cols.length > 1) return bad("「" + col + "」 칸이 둘 이상입니다 — 한 동의 표만 복사해 주세요."); if (!cols.length) return bad("수가 있는 칸을 찾지 못했습니다 — 품목 이름과 「현재 장부재고」 칸을 함께 복사해 주세요.");
    const vc = cols[0], nm = id => items.find(x => x.id === id).name;
    body.forEach(r => { const raw = r[nc] || "", id = K[nmKey(raw)], v = r[vc] || "";
      if (!id) { if (!SKIP.test(nmKey(raw)) && r.some((x, c) => c !== nc && numOf(x) != null)) errs.push(`못 읽은 줄: "${(raw || "(이름 없음)").slice(0, 20)}"`); return; }
      if (id in from) { errs.push(`두 번 나온 품목: ${nm(id)}`); return; } from[id] = raw;
      const q = numOf(v); if (q == null) errs.push(`${nm(id)}: ${v ? `"${v.slice(0, 12)}"은(는) 읽을 수 없는 수입니다` : "수가 비어 있습니다"}`); else vals[id] = q; });
    const miss = items.filter(x => !(x.id in from)).map(x => x.name); if (miss.length) errs.push("빠진 품목: " + miss.join(" · "));
    return { ok: !errs.length, col, vals, from, errs };
  }
  const linItems = () => shown().filter(it => it.cat === "linen");
  // 돌려줌 true = 처리함(기본 붙여 넣기를 막음). 수 칸에 한 값만 붙이는 것은 그대로 둔다
  function onPaste(t, text, h) {
    if (!t.dataset || S.saving || S.form !== "count" || !(t.dataset.stkpaste || (t.dataset.stkq != null && /[\t\n]/.test(String(text || "").trim())))) return false;
    S.pst = readSheet(text, linItems()); S.req = null;
    if (S.pst.ok) linItems().forEach(it => { S.draft[it.id] = String(S.pst.vals[it.id]); });
    putInputs(); S.err = ""; S.msg = ""; h.render(); return true;
  }
  // 다시 그리기는 적던 칸(DOM 값)을 되살린다(data-keep) → 그리기 전에 칸을 먼저 새 값으로
  function putInputs() { G.document.querySelectorAll("#stkCard [data-stkq]").forEach(x => { const v = S.draft[x.dataset.stkq]; x.value = v == null ? "" : v; }); }
  function pasteBox() {
    const P = S.pst, L = linItems(), bn = bNm(S.b);
    const box = `<label class="f">시트 표 붙여 넣기(선택)<textarea id="stkPasteIn" data-stkpaste="1" rows="2" placeholder="제목 줄과 품목 이름까지 복사해 여기에 붙여 넣으세요"></textarea></label>`;
    if (!P) return box;
    const x = `<button type="button" class="btn sm" data-stk="pclear|1">붙여 넣은 것 지우기</button>`;
    if (!P.ok) return box + `<div class="lnwarn stkpst" role="alert"><b>채우지 않았습니다 — 저장할 수 없습니다</b><ul>${P.errs.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join("")}</ul>${x}</div>`;
    const ch = L.filter(it => String(S.draft[it.id] == null ? "" : S.draft[it.id]).trim() !== String(P.vals[it.id]));
    return box + `<div class="stkpst" role="status"><p class="okline"><b>${L.length}품목을 이름으로 맞췄습니다</b>${P.col ? ` · 시트 「${esc(P.col)}」 칸` : ""} · <b>${esc(bn)}</b>에 넣습니다</p><ul>${L.map(it => `<li>${esc(P.from[it.id])} → ${esc(it.name)} <b data-noi18n>${fmt(P.vals[it.id])}</b></li>`).join("")}</ul>${ch.length ? `<p class="lnwarn">붙여 넣은 뒤 고친 품목: ${esc(ch.map(it => it.name).join(" · "))}</p>` : ""}${x}</div>`;
  }
  // 저장 뒤 확인: 서버에서 다시 읽은 「총재고」 = 붙여 넣은 수
  function pasteCheck(P, ctx) {
    const R = calc(ctx, "all").rows, ids = Object.keys(P.vals), bad = ids.filter(id => (R.find(r => r.id === id) || {}).now !== P.vals[id]);
    return bad.length ? ` · ⚠ 확인: 화면 숫자가 붙여 넣은 숫자와 다른 품목 ${bad.map(id => `${itOf(id).name}(시트 ${fmt(P.vals[id])} / 화면 ${fmt((R.find(r => r.id === id) || {}).now)})`).join(" · ")}` : ` · ✓ 확인: 화면 숫자 ${ids.length}품목 = 붙여 넣은 숫자 ${ids.length}품목`;
  }
  function form(C) {
    const cnt = S.form === "count", bn = bNm(S.b), hid = typed().filter(k => !C.rows.some(r => r.id === k));
    const dif = r => { const q = parseInt(S.draft[r.id], 10); return !cnt || r.now == null || isNaN(q) ? null : q - r.now; };   // 다시 그려도 차이가 남게
    const rowIn = r => `<tr><td>${esc(r.name)} <small class="sub">${esc(r.unit)}</small></td>${cnt ? `<td>${fmt(r.now)}</td>` : ""}<td><input type="number" inputmode="numeric" min="0" max="99999" id="stkq-${S.b}-${S.form}-${esc(r.id)}" data-stkq="${esc(r.id)}" value="${esc(S.draft[r.id] == null ? "" : S.draft[r.id])}" aria-label="${esc(r.name)} 수"></td>${cnt ? `<td data-stkd="${esc(r.id)}"${dif(r) ? ` class="bad"` : ""}>${dif(r) == null ? "" : (dif(r) > 0 ? "+" : "") + dif(r)}</td>` : ""}</tr>`;
    return `<div class="stkform" data-keep><h3>${cnt ? "실사 적기" : "입고 적기"} · ${esc(bn)} · ${esc(today().slice(5).replace("-", "/"))}</h3>
      <p class="sub">${cnt ? "<b>창고 + 사용 중 + 오염 + 세탁 중</b>을 모두 더한 수를 넣습니다(선반 수만 넣으면 총재고가 작아집니다). 넣은 품목만 저장하고, 옆에 지금 계산 값이 보이고, 다르면 차이가 남습니다." : "새로 산 것만 넣습니다(세탁에서 돌아온 것은 적지 않음 — 원래 우리 재고라 두 번 세어집니다)."}</p>
      ${cnt ? pasteBox() : ""}
      <div class="tscroll"><table class="stktbl"><tr><th>품목</th>${cnt ? "<th>지금 계산</th>" : ""}<th>${cnt ? "센 값" : "들어온 수"}</th>${cnt ? "<th>차이</th>" : ""}</tr>${C.rows.map(rowIn).join("")}</table></div>${hid.length ? `
      <p class="lnwarn" role="status">다른 묶음에 적은 수도 함께 저장됩니다: <b>${esc(hid.map(k => `${itOf(k).name} ${S.draft[k]}`).join(" · "))}</b></p>` : ""}
      <label class="f">메모(선택, 40자 · 손님 정보 · 긴 숫자 안 됨)<input id="stkNote-${S.b}-${S.form}" data-stknote="1" maxlength="40" value="${esc(S.note)}"></label>
      <div class="acts"><button type="button" class="btn main" data-stk="save|${cnt ? "count" : "in"}"${S.saving ? " disabled" : ""}>${S.saving ? "저장 중…" : `${bn}에 ${cnt ? "실사 저장" : "입고 저장"}`}</button><button type="button" class="btn" data-stk="form|">닫기</button></div></div>`;
  }
  // 누름 처리: 돌려줌 true = 처리함. h = { render, ctx() } — 린넨실 선반 수(ops_docs stock)는 더 맞추지 않는다(결정 507: 실사 = 합계라 선반 수와 다른 값)
  async function onClick(t, h) {
    const v = t.dataset.stk; if (!v) return false;
    const [k, x] = v.split("|");
    if (S.saving) return true;   // 저장 중 — 두 번 누름 · 저장 도중 동 바꾸기로 다른 값이 섞이지 않게
    if (k === "b" && x !== S.b) {   // 적던 수는 그 동에서 센 값 — 다른 동으로 옮겨 가지 않게 먼저 묻고 비운다
      if (S.form && (typed().length || S.note.trim()) && !G.confirm(`${bNm(S.b)}에 적던 수가 있습니다(${typed().length}품목). ${bNm(x)}으로 바꾸면 지워집니다. 바꿀까요?`)) return true;
      S.draft = {}; S.note = ""; S.pst = null; S.edit = null; S.logN = 5; S.req = null;
    }
    if (k === "b" || k === "view" || k === "cat") { S[k] = x; if (k !== "cat") { S.off = 0; S.at = 0; } S.msg = ""; h.render(); return true; }
    if (k === "off") { S.off = x === "0" ? 0 : Math.min(0, S.off + +x); S.at = 0; h.render(); return true; }
    if (k === "form") { S.pst = null; S.form = x || null; S.req = null; S.draft = {}; S.note = ""; S.msg = ""; S.err = lostOn() ? LOST_OPEN : ""; h.render(); return true; }
    if (k === "pclear") { S.pst = null; S.draft = {}; S.req = null; S.err = ""; putInputs(); h.render(); return true; }
    if (k === "more") { S.logN += 15; h.render(); return true; }
    if (k === "edit") { S.req = null; const m = x && logRows().find(y => String(y.id) === x); S.edit = m ? { id: m.id, v: String(m.fx ? m.fx.qty : m.qty) } : null; S.err = ""; h.render(); return true; }
    if (k === "fix" || k === "void") {
      const m = logRows().find(y => String(y.id) === x); if (!m || m.vd) return true;
      const it = itOf(m.item), chat = k === "void" && m.src === "chat" && m.msg, same = chat ? logRows().filter(y => y.msg === m.msg && !y.vd) : [m], raw = k === "fix" ? String(S.edit && S.edit.v || "").trim() : "";
      if (k === "fix" && !/^\d{1,5}$/.test(raw)) { S.err = "맞는 수를 0~99,999로 적어 주세요."; h.render(); return true; }
      if (k === "fix" && +raw === (m.fx ? m.fx.qty : m.qty)) { S.edit = null; h.render(); return true; }
      // 채팅에서 확정한 재고는 글 하나 = 여러 품목 → 글의 확정까지 함께 되돌린다(0092 stock_chat_undo). 줄만 취소하면 그 글을 다시 확정할 수 없게 된다
      if (k === "void" && !G.confirm(`${bNm(m.b)} ${KN[m.kind]} — ${same.map(y => `${itOf(y.item).name} ${fmt(y.fx ? y.fx.qty : y.qty)}`).join(" · ")} 기록을 취소할까요?${chat ? " 채팅 글의 확정도 함께 취소됩니다." : ""} 지워지지 않고 "취소됨"으로 남습니다.`)) return true;
      S.saving = true; S.err = ""; S.msg = ""; h.render();
      try {
        try { if (chat) await rpc("stock_chat_undo", { p_msg: m.msg }); else await rpcReq("stock_fix", { p_id: m.id, p_qty: k === "fix" ? +raw : null, p_note: null }, ["fix", m.id, k === "fix" ? +raw : null]); }
        catch (e) {   // 응답만 끊긴 것이면 다시 읽어 이미 들어갔는지 본다 — 들어갔으면 끝난 것으로 이어 간다(취소된 줄에는 다시 누를 단추가 없음)
          S.at = 0; await load(true); const z = logRows().find(y => y.id === m.id);   // 서버가 거절한 것도 여기서 읽어 둔다(그리기가 다시 읽으면서 안내를 지우지 않게)
          if (!netErr(e) || !z || !(k === "void" ? z.vd : z.fx && z.fx.qty === +raw)) throw e;
        }
        S.edit = null; S.req = null; S.at = 0; await load(true);
        S.msg = k === "fix" ? `✓ ${KN[m.kind]} ${it.name} ${fmt(+raw)}(으)로 고쳤습니다 → 총재고가 다시 계산됩니다` : `✓ ${KN[m.kind]} ${same.length}품목을 취소했습니다 → 총재고에서 빠집니다`;
      } catch (e) { S.err = netErr(e) ? !chat && !e.noReq ? LOST_REQ.replace("저장을", k === "fix" ? "[저장]을" : "[취소]를") : "연결이 끊겨 저장됐는지 모릅니다 — 아래 줄이 바뀌었는지 먼저 확인해 주세요." : e.message || String(e); }
      S.saving = false; h.render(); return true;
    }
    if (k === "csv") { csv(h); return true; }
    if (k === "save") {
      // 단추를 누른 순간의 값(동 · 이름 · 적은 수)을 먼저 잡고 잠근다 — 저장하는 동안 다시 눌러도 한 번만
      const b = S.b, pst = x === "count" ? S.pst : null, note = S.note.trim(), D = Object.assign({}, S.draft), keys = typed();
      if (pst && !pst.ok) { S.msg = ""; S.err = "붙여 넣은 표에 고칠 것이 있어 저장하지 않았습니다 — 다시 붙여 넣거나 [붙여 넣은 것 지우기]를 누르세요."; h.render(); return true; }
      if (!keys.length) { S.msg = ""; S.err = "수를 하나 이상 넣어 주세요."; h.render(); return true; }
      S.saving = true; S.err = ""; S.msg = ""; h.render();
      let msg = "";
      try {
          const C = calc(h.ctx(), "all"), lines = keys.map(id => { const r = C.rows.find(y => y.id === id);
            return Object.assign({ item: id, qty: Math.max(0, Math.min(99999, parseInt(D[id], 10) || 0)) }, x === "count" && r && r.now != null ? { calc: r.now } : {}, note ? { note } : {}); });
          await rpcReq("stock_put", { p_kind: x, p_b: b, p_lines: lines }, ["put", x, b, keys.map((id, i) => [id, lines[i].qty]), note]);   // 「지금 계산」 값은 다시 읽으면 바뀌므로 같은 저장인지 볼 때 빼고 본다(서버도 같음)
          msg = `✓ ${bNm(b)} ${x === "count" ? "실사" : "입고"} ${lines.length}품목 저장 → 표의 「총재고」가 새 값으로 바뀝니다 · 잘못 적었으면 아래 「최근 실사 · 입고」에서 고칩니다`;
        S.form = null; S.draft = {}; S.note = ""; S.pst = null; S.req = null; S.lost = null;
        S.at = 0; await load(true); S.msg = msg + (pst ? pasteCheck(pst, h.ctx()) : "");
      } catch (e) { const lost = netErr(e); if (lost) { S.at = 0; await load(true); } if (lost) S.lost = { b, at: Date.now() }; S.err = lost ? e.noReq ? LOST_NET : LOST_REQ : e.message || String(e); }
      S.saving = false; h.render(); return true;
    }
    return false;
  }
  function onInput(t) { if (t.dataset && t.dataset.stknote) { S.note = t.value; return true; } if (t.dataset && t.dataset.stkfix && S.edit) { S.edit.v = t.value; return true; }
    if (t.dataset && t.dataset.stkq != null) { S.draft[t.dataset.stkq] = t.value; const d = G.document.querySelector(`[data-stkd="${t.dataset.stkq}"]`), row = t.closest("tr");
    if (d && row) { const now = parseInt((row.children[1] || {}).textContent.replace(/[^0-9-]/g, ""), 10), q = parseInt(t.value, 10); d.textContent = isNaN(now) || isNaN(q) ? "" : (q - now > 0 ? "+" : "") + (q - now); d.className = !isNaN(now) && !isNaN(q) && q !== now ? "bad" : ""; } return true; } return false; }
  // CSV: 고른 기간 날짜 × 품목(입고 · 실사 · 불출 · 폐기 · 투입 · 회수) — 손님 정보 없음
  function csv(h) {
    try {
      const ctx = h.ctx(), b = S.b, bn = (BLDS.find(x => x[0] === b) || [])[1], P = settle(S.moves).filter(m => m.b === b), rows = [], nz = v => (v == null ? "" : v);
      const items = shown().filter(it => S.cat === "all" || it.cat === S.cat);
      for (let d = S.from; d <= S.to && d <= today(); d = addDays(d, 1)) {
        const bb = (bbOf(ctx, b, d, d)[0] || {}).bb;
        items.forEach(it => {
          const k = it.id, lin = it.cat === "linen";
          const cnt = P.filter(m => m.item === k && m.kind === "count" && dayOf(m.at) === d).pop(), inn = P.filter(m => m.item === k && m.kind === "in" && dayOf(m.at) === d).reduce((n, m) => n + m.qty, 0);
          const del = (ctx.deliv || []).filter(x => x && x.done && !x.cancel && (x.b || String(x.roomId || "").split("-")[0]) === b && dayOf(x.done.at) === d).reduce((n, x) => { Object.keys(x.items || {}).forEach(y => { if ((DELIV_KEY[y] || y) === k) n += +x.items[y] || 0; }); return n; }, 0);
          const lf = f => S.loss.days.filter(x => x.b === b && x.d === d && x.flow === f && lgKey(x.item) === k).reduce((n, x) => n + (+x.qty || 0), 0);
          const dis = S.loss ? lf("discard") : (ctx.lgOk || []).filter(s => s.row && s.row.b === b && lgKey(s.row.item) === k && dayOf(s.row.at) === d).reduce((n, s) => n + (+s.row.qty || 0), 0);
          rows.push({ date: d, bld: bn, item: it.name, unit: it.unit, count: cnt ? cnt.qty : "", inq: inn || "", del: del || "", dis: lin && (S.loss || (!MATT.includes(k) && ctx.lgFull !== false)) ? dis || "" : "", lost: lin && S.loss ? lf("lost") || "" : "", out: lin && S.loss ? lf("out") || "" : "", soil: lin && S.loss ? lf("soil") || "" : "", ln: lin && bb ? nz(lnSum(bb.ln, k)) : "", rc: lin && bb ? nz(lnSum(bb.rc, k)) : "",
            dl: lin && bb && bb.dl ? nz(lnSum(bb.dl, k)) : "", dr: lin && bb && bb.dr ? nz(lnSum(bb.dr, k)) : "", st: !lin ? "" : !bb ? "자료 없음" : k === JOIN_AT ? `이불 커버 S+Q 합: 투입 ${(bb.ln || {})[JOIN] || 0} · 회수 ${(bb.rc || {})[JOIN] || 0}` : k === "dcq" ? "S 줄에 S+Q 합" : k in LN_OF && !LN_OF[k].length ? "청소 때 적지 않음" : "" });
        });
      }
      const r = OPS.Csv.download({ kind: "stock-ledger", title: "재고", from: S.from, to: S.to, rows,
        cols: [{ k: "date", h: "날짜" }, { k: "bld", h: "동" }, { k: "item", h: "품목" }, { k: "unit", h: "단위" }, { k: "count", h: "실사(센 값)", num: true }, { k: "inq", h: "입고", num: true },
          { k: "del", h: "불출", num: true }, { k: "dis", h: "폐기(확인)", num: true }, { k: "ln", h: "투입", num: true }, { k: "rc", h: "회수", num: true },
          { k: "dl", h: "투입 중 기본대로", num: true }, { k: "dr", h: "회수 중 기본대로", num: true }, { k: "st", h: "투입 · 회수 자료" }, { k: "lost", h: "분실(확인)", num: true }, { k: "out", h: "타지점 불출(확인)", num: true }, { k: "soil", h: "오염", num: true }] });
      S.msg = `✓ 재고 CSV ${r.n}줄 내려받음(${S.from} ~ ${S.to})`;
    } catch (e) { S.err = e.message || String(e); }
    h.render();
  }
  OPS.Stock = { S, period, settle, calc, card, onClick, onInput, onPaste, readSheet, load, canMgr, stale, staleTxt, needDays, CHECK_DAYS, DELIV_KEY, LG_KEY };
})(typeof window !== "undefined" ? window : globalThis);
