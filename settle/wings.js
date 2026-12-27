/* 윙스 한 줄 대조(대표 결정 516 = 가 · 519 = 시안대로, 2026-12-25) — 일일 · 월 정산에서 예약표 · 플랫폼 · 윙스를 함께 본다. 설계 docs/정산-세자료대조-516-설계.md
   - 윙스를 안 올리면 아무 일도 하지 않는다(결과가 예전과 글자까지 같음). 윙스 파일은 이 기기 메모리에서만 쓰고 저장하지 않는다(결정 126). 손님 이름은 읽어도 결과에 옮기지 않는다.
   - 예약표 ↔ 윙스는 「DB 명단」과 같은 함수(settle/db-recon.js compare), 플랫폼 ↔ 윙스는 윙스 「OTA번호」로. 윙스 금액은 보지 않는다(정가로 적힌 줄이 많음).
   - 조기 퇴실: 예약표와 윙스의 퇴실일이 같고 플랫폼만 더 길며 금액이 같음 = 정상. 엔진(js/settle/recon.js)은 고치지 않고, 돌리기 전에 메모리 안 플랫폼 줄의 퇴실일을 실제 퇴실일로 바꾼다(원래 값은 row.early).
   - 돈이 다르거나 취소가 엇갈림 = 빨강, 돈은 맞고 윙스만 틀림 = 주황(soft). 둘 다 그날 정산을 막는다. */
(function (G) {
  "use strict";
  const DAY = 864e5, X = () => G.SettleDbRecon, norm = v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase(), l4 = v => { const s = norm(v); return s ? "…" + s.slice(-4) : ""; };
  const iso = d => (d && d.toISOString ? d.toISOString() : String(d || "")).slice(0, 10), nn = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY), md = d => +d.slice(5, 7) + "/" + +d.slice(8, 10);
  const gone = s => s === "cancel" || s === "noshow";
  let S = null, HM = { salt: "", m: new Map() }; const CACHE = typeof WeakMap === "function" ? new WeakMap() : null;

  // 머리글만 보고 윙스 「전체 고객 목록」인지
  const HD = [["예약번호", "rsvnno", "rsvnno."], ["객실번호", "roomno", "roomno."], ["입실일자", "arrdate"]];
  function is(bytes) {
    try { const wb = G.XLSX.read(bytes, { type: "array", sheetRows: 15 }), ws = wb.Sheets[wb.SheetNames[0]]; if (!ws || !ws["!ref"]) return false;
      return G.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }).some(r => { const h = Array.from(r || [], x => String(x == null ? "" : x).replace(/\s+/g, "").toLowerCase()); return HD.every(n => n.some(k => h.includes(k))); }); } catch (e) { return false; }
  }
  // files = [{ name, bytes }] → { w, errors:[글], info:[{ rows, from, to }] }
  function read(files) {
    const list = [], out = { w: null, errors: [], info: [] };
    files.forEach(f => { let k = CACHE && CACHE.get(f.bytes); if (!k) { k = G.SettleDb.kindOf(f.bytes); if (CACHE) CACHE.set(f.bytes, k); }
      if (k.kind !== "wings") { out.errors.push(f.name + ": " + (k.msg || "윙스 파일을 읽지 못했습니다")); out.info.push({ rows: 0, bad: true }); return; }
      const d = k.w.rows.map(r => r.ci).sort(); out.info.push({ rows: k.w.rows.length, cxl: k.w.rows.filter(r => gone(X().wState(r.status))).length, from: d[0], to: d[d.length - 1] }); list.push({ name: f.name, w: k.w }); });
    if (!list.length || out.errors.length) return out;
    const m = G.SettleDb.mergeWings(list); if (m.clash.length) { out.errors.push(`윙스 파일끼리 같은 예약의 내용이 다릅니다(${m.clash.length}건, 예: ${(m.clash[0].dong === "annex" ? "신관 " : "") + m.clash[0].no}호 ${md(m.clash[0].ci)} ${m.clash[0].what}) — 가장 최근 윙스 파일만 올려 주세요`); return out; }
    out.w = m.w; return out;
  }

  // 이번 계산에 쓸 윙스. o = { w, sync(연동 자료 { parts, salt }) 또는 null = 올린 예약표 파일 }
  function use(o) { S = o && o.w ? { w: o.w, sync: o.sync || null, C: null } : null; return S; }
  const on = () => !!S;

  // 번호로 윙스 줄 찾기: ① 비교 번호(OTA번호 · 윙스 번호) ② 없으면 OTA번호의 토막(스테이션 = 뒤 5자리, 웹베즈 = 긴 글 안쪽 번호) — 토막은 짧아 우연히 같을 수 있으므로 입실일도 같고 한 예약뿐일 때만
  const runs = v => (String(v || "").match(/\d{5,}/g) || []), put = (M, k, w) => { const a = M.get(k) || M.set(k, []).get(k); if (!a.includes(w)) a.push(w); };
  const keysOf = w => [...new Set([].concat(...[w].concat(w.also || []).map(x => X().resKeysOf(x).concat(norm(x.resNo), norm(x.ota)))))].filter(Boolean);
  function finder(W) {
    const M = new Map(), D = new Map(); W.forEach(w => { keysOf(w).forEach(k => put(M, k, w)); runs(w.ota).forEach(k => put(D, k, w)); });
    return (ks, ci) => { const o = []; ks.forEach(k => (M.get(k) || []).forEach(w => { if (!o.includes(w)) o.push(w); })); if (o.length || !ci) return o.length ? o : null;
      for (const k of ks) for (const q of [k].concat(runs(k))) { const a = (D.get(q) || []).filter(w => w.ci === ci); if (a.length && new Set(a.map(w => norm(w.ota))).size === 1) return a; } return null; };
  }
  // 윙스가 한 예약을 여러 줄로 나눈 것(같은 번호 · 이어지는 날짜) → 한 줄. 같은 방끼리 먼저, 그다음 방을 옮긴 것. 겹치는 줄(두 방)은 그대로
  function joinW(W, own) {   // own(줄) = 예약표에 그 방 · 그 날 시작하는 예약이 따로 있음 → 절대 합치지 않음
    const by = new Map(), out = []; W.forEach(w => { const k = norm(w.ota) || norm(w.resNo); if (gone(w.st) || X().multiRoom(w)) { out.push(w); return; } put(by, k, Object.assign({}, w, { rooms: [w.dong + "-" + +w.room] })); });
    by.forEach(L => { const chain = same => { L.sort((a, b) => (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0)); for (let i = 0; i < L.length; i++) for (let j; (j = L.findIndex(q => q !== L[i] && q.ci === L[i].co && (!same || q.rooms[0] === L[i].rooms[0]))) >= 0;) { const q = L[j]; L[i].co = q.co; L[i].rooms = [...new Set(L[i].rooms.concat(q.rooms))]; L.splice(j, 1); if (j < i) i--; } }; chain(true); chain(false); out.push(...L); });
    // 번호 꼴이 달라도(짧은 번호 · 긴 번호) 8자리 넘는 토막이 같고 같은 방에서 이어지면 한 예약. 그 토막이 다른 줄에도 있으면 거래처(계약) 번호일 수 있어 쓰지 않는다
    const live = w => !gone(w.st) && !X().multiRoom(w) && w.ota, six = w => runs(w.ota).filter(k => k.length >= 8 && cnt.get(k) === 2), cnt = new Map(); out.forEach(w => new Set(runs(w.ota)).forEach(k => cnt.set(k, (cnt.get(k) || 0) + 1)));
    const byCi = new Map(), used = new Set(); out.filter(live).forEach(w => put(byCi, w.ci, w));
    out.slice().sort((a, b) => (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0)).forEach(a => { if (used.has(a) || !live(a)) return; for (let q; (q = (byCi.get(a.co) || []).find(b => b !== a && !used.has(b) && !own(b) && b.rooms[0] === a.rooms[a.rooms.length - 1] && six(b).some(k => six(a).includes(k))));) { a.co = q.co; a.also = (a.also || []).concat(q); used.add(q); } });
    return out.filter(w => !used.has(w));
  }
  // 예약표에서 묵는 중 방을 옮긴 예약: 같은 번호의 칸이 다른 방에 바로 이어짐(금액은 첫 방, 다음 방은 0원) → 한 숙박
  function joinB(B) {
    const T = new Map(); B.filter(b => !b.head && b.tok).forEach(b => put(T, b.tok, b)); B.forEach(b => { b.rooms = [b.room]; b.end = b.end || b.co; });
    T.forEach(L => { if (L.length < 2) return; L.sort((a, b) => (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0)); L.forEach(a => { if (a.head) return; for (let q; (q = L.find(x => x !== a && !x.head && x.ci === a.end && x.ci > a.ci));) { a.end = q.end; if (q.open) a.open = q.open; a.rooms = [...new Set(a.rooms.concat(q.rooms))]; q.head = a.ci; } }); });
  }

  // 예약표 숙박(달을 걸친 칸은 이음) + 윙스 줄을 이어 둔다. 예약번호는 윙스 번호와 같은 것만 안다(연동 자료는 뒤섞은 값이라)
  function ctx(E) {
    if (S.C) return S.C;
    const R = X(), raw = S.w.rows, parts = S.sync ? S.sync.parts : G.SettleCover.partsOf(E), SS = G.SettleSync, B = R.sheetBookings(parts), byTok = new Map(); joinB(B);
    let tokOf = k => k, r4 = {}, memo = null;
    if (S.sync) { const mac = SS.hmacFn(S.sync.salt), rm = {}; parts.forEach(p => { Object.assign(rm, (p.payload || {}).rmap || {}); Object.assign(r4, (p.payload || {}).r4 || {}); }); if (HM.salt !== S.sync.salt) HM = { salt: S.sync.salt, m: new Map() }; tokOf = k => { let h = HM.m.get(k); if (h === undefined) HM.m.set(k, h = SS.tk(mac, "R", k)); return rm[h] || ""; }; memo = R.memoIndex(parts, S.sync.salt, SS); }
    else { const M = new Map(); (E.state().sheetCells || []).forEach(c => { const n = Number(c.room), k = n >= 3000 ? "annex-" + +String(n).slice(1) : "main-" + n; (M.get(k) || M.set(k, []).get(k)).push({ d: iso(c.date), t: "" + (c.rawComment || "") }); });
      memo = (room, from, to, keys) => (M.get(room) || []).some(c => c.d >= from && c.d < to && (c.t.match(/[A-Za-z0-9][A-Za-z0-9-]{4,}/g) || []).some(x => keys.includes(norm(x)))); }
    raw.forEach(w => { w.st = R.wState(w.status); });
    R.compare(raw, [], {});   // markShared(여러 예약에 공통인 조각 빼기)를 여기서 한 번
    const own = new Set(B.filter(b => !b.head).map(b => b.room + "|" + b.ci)), W = joinW(raw, w => own.has(w.dong + "-" + +w.room + "|" + w.ci)), find = finder(W), weak = new Map();
    // 예약표 메모의 뒤섞은 번호 → 윙스 번호. 토막(weak)은 입실일이 같을 때만
    W.forEach(w => { const k0 = R.resKeysOf(w)[0] || norm(w.resNo); let got = false; for (const k of keysOf(w)) { const t = tokOf(k); if (t) { got = true; if (!byTok.has(t)) byTok.set(t, k0); } if (got && !w.also) break; } if (got) return; const g = String(w.ota || "").split(/[-_\s/]+/).filter(Boolean), jn = g.map((x, n) => norm(g.slice(0, n + 1).join(""))).filter(k => k.length >= 8); [...new Set(runs(w.ota).concat(jn))].forEach(k => { const t = tokOf(k); if (t) put(weak, t, w); }); });
    const near = b => { const a = (weak.get(b.tok) || []).filter(w => w.ci === b.ci); return a.length && new Set(a.map(w => norm(w.ota))).size === 1 ? R.resKeysOf(a[0])[0] || norm(a[0].resNo) : ""; };
    const chB = new Map(); parts.forEach(p => ((p.payload || {}).nights || []).forEach(n => { const k = (p.bld === "annex" ? "annex-" + +String(n[1]).slice(1) : "main-" + +n[1]) + "|" + iso(n[6] || n[0]); if (n[4] && !chB.has(k)) chB.set(k, String(n[4])); }));
    B.forEach(b => { if (b.tok) b.key = byTok.get(b.tok) || near(b); });
    const bCi = new Map(), wCo = new Map(), bKey = new Map(); B.forEach(b => { put(bCi, b.ci, b); if (b.key) put(bKey, b.key, b); }); W.forEach(w => put(wCo, w.co, w)); const on = d => bCi.get(d) || [];
    // 방을 옮긴 다음 칸(0원)의 메모에 플랫폼이 없거나 번호가 둘이라 번호를 못 읽은 것: 메모에 그 예약의 윙스 번호가 있으면 이음
    B.forEach(b => { if (b.head || !b.key) return; const w = (find([b.key], b.ci) || [])[0], ks = w ? keysOf(w) : [b.key]; for (let q; (q = on(b.end).find(x => x !== b && !x.head && x.ci > b.ci && !x.amt && x.key !== b.key && memo && memo(x.room, x.ci, x.co, ks)));) { b.end = q.end; b.rooms = [...new Set(b.rooms.concat(q.rooms))]; q.head = b.ci; } });
    // 현장결제처럼 번호 없이 두 칸으로 나눠 적은 같은 방 · 이어지는 날짜 · 같은 구분: 윙스가 한 줄로 더 길면 한 숙박
    W.forEach(w => { if (gone(w.st) || R.multiRoom(w)) return; const k = w.dong + "-" + +w.room, b = on(w.ci).find(x => !x.head && !x.tok && x.room === k), ch = b && chB.get(k + "|" + b.ci); if (!b || !ch) return; for (let q; b.end < w.co && (q = on(b.end).find(x => !x.head && !x.tok && x.room === k && chB.get(k + "|" + x.ci) === ch));) { b.end = q.end; b.open = q.open === "unread" ? q.open : ""; q.head = b.ci; } if (b.end === w.co && b.open === "nono") b.open = ""; });
    // OTA번호가 빈 이음 줄(연장): 바로 앞 줄과 같은 방. 예약표가 그 날까지 같은 예약이면 합치고, 앞에서 끝나면 「윙스에 번호 없는 연장」
    const tails = []; W.slice().forEach(t => { if (gone(t.st) || t.ota || R.multiRoom(t) || !W.includes(t)) return; const k = t.dong + "-" + +t.room, a = (wCo.get(t.ci) || []).find(x => x !== t && !gone(x.st) && x.ota && x.co === t.ci && x.rooms && x.rooms.includes(k)); if (!a || on(t.ci).some(x => !x.head && x.room === k)) return;
      const ks = keysOf(a), b = [].concat(...ks.map(q => bKey.get(q) || [])).find(x => !x.head) || on(a.ci).find(x => !x.head && a.rooms.includes(x.room)); if (!b) return;
      // 그 날짜 그 방에 예약표가 다른 손님을 적어 두었거나, 예약표가 앞에서 끝나는데 2박이 넘으면 연장으로 보지 않는다(윙스 줄 그대로 → 「윙스에만 있음」)
      const other = B.some(x => x !== b && !x.head && x.room === k && x.ci < t.co && x.end > t.ci), n = nn(t.ci, t.co), same = b.end >= t.co; if (other || !same && n > 1) return;
      W.splice(W.indexOf(t), 1); if (same) a.co = t.co; else tails.push({ a, n }); });
    const at = new Map(B.map(b => [b.room + "|" + b.ci, b]));
    B.forEach(b => { b.key = b.tok ? byTok.get(b.tok) || near(b) || (S.sync ? "" : b.tok) : ""; b.r4 = b.key ? b.key.slice(-4) : r4[b.tok] || ""; });
    // 목록 = 숙박마다 한 줄. 번호 없이 이어진 칸(nono)은 끝까지 이은 날짜를 함께 보아 「틀림」이 아니라 「확인 못 함」이 되게
    const L = B.filter(b => !b.head && (b.tok || b.amt)).map(b => { let e = b.end || b.co; if (b.alt) e = b.alt.co; else if (b.open === "nono") for (let i = 0; i < 40; i++) { const q = at.get(b.room + "|" + e); if (!q || q.tok && b.tok && q.tok !== b.tok) break; e = q.end || q.co; } return { room: b.room, rooms: b.rooms, tok: b.tok, ci: b.ci, out: e, state: "stay", platform: "", resLast4: b.r4, resKey: b.key }; });
    const mon = new Set(); parts.forEach(p => { if ((p.payload && p.payload.nights || []).length) mon.add(String(p.ym || p.payload.ym).slice(0, 7)); });
    const ds = raw.map(w => w.ci).sort();
    return (S.C = { nX: raw.filter(w => gone(w.st)).length, W, B, L, find, on, bKey, chB, tails, rev: new Map(), parts, memo, mon, lo: ds[0], hi: ds[ds.length - 1] });
  }
  const roomKey = r => { const n = Number(r); return n >= 3000 ? "annex-" + +String(n).slice(1) : "main-" + n; };
  const rTxt = k => (/^annex/.test(k) ? "신관 " : "") + k.split("-")[1];
  // 한 예약의 윙스 줄 → { st, ci, co, n, rooms, rows } — 살아 있는 줄이 있으면 그것만
  function wSum(rows) {
    if (!rows || !rows.length) return null; const live = rows.filter(w => !gone(w.st)), L = live.length ? live : rows, ci = L.map(w => w.ci).sort()[0], co = L.map(w => w.co).sort().pop();
    return { st: live.length ? "live" : L.some(w => w.st === "noshow") ? "noshow" : "cancel", ci, co, n: nn(ci, co), rooms: [...new Set([].concat(...L.map(w => (X().multiRoom(w) ? ["배정 전"] : (w.rooms || [w.dong + "-" + +w.room]).map(rTxt)))))], rows: L };
  }
  const nos = (E, r) => [...new Set([r.resNo, r.resNoFull].concat(r.altIds || []).filter(v => v !== null && v !== undefined && v !== "").map(E.normKey).filter(Boolean))];
  const wOf = (C, ks, ci) => wSum(C.find(ks, ci));
  function each(E, fn) { (E.state().platformFilesData || []).forEach(e => { if (!e.needsPassword) (e.rows || []).forEach(r => { if (!r.__dupOf) fn(r, e.channelType); }); }); }

  // 엔진을 돌리기 직전(plat-defs.js가 요율을 정한 뒤 부름): 조기 퇴실이면 플랫폼 줄의 퇴실일을 실제 퇴실일로. 금액이 다르면 바꾸지 않고 「환불 확인」으로만 적어 둔다
  function before(E, tol) {
    if (!S) return; const C = ctx(E), by = new Map(); C.refund = C.refund || new Map();
    each(E, (r, ch) => { if (r.cancelled || !r.checkin || !r.checkout || r.amount === null || r.amount === undefined || r.early) return; const k = ch + "|" + E.normKey(r.resNo); (by.get(k) || by.set(k, []).get(k)).push(r); });
    by.forEach(rows => {
      const ks = [...new Set([].concat(...rows.map(r => nos(E, r))))], pci = rows.map(r => iso(r.checkin)).sort()[0], w = wOf(C, ks, pci); if (!w || w.st !== "live") return;
      const pco = rows.map(r => iso(r.checkout)).sort().pop(); if (w.ci !== pci || w.co >= pco) return;
      // 예약표 숙박: 메모 번호가 같은 것, 없으면 윙스와 같은 방 · 입실일(그 칸에 다른 번호가 없을 때만)
      let s = [...new Set([].concat(...[...new Set(ks.concat(...w.rows.map(keysOf)))].map(k => C.bKey.get(k) || [])))].filter(b => !b.head); if (!s.length) s = C.on(w.ci).filter(b => !b.head && !b.tok && w.rows.some(x => b.room === (x.dong === "annex" ? "annex-" : "main-") + +x.room && b.ci === x.ci));
      if (!s.length || s.some(b => b.ci !== pci || (b.end || b.co) !== w.co)) return;
      const amt = (E.state().sheetCells || []).reduce((a, c) => { const d = iso(c.date), k = roomKey(c.room); return a + (s.some(b => b.rooms.includes(k) && d >= b.ci && d < w.co) ? Number(c.amount) || 0 : 0); }, 0), p = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0), d = amt - p;
      if (Math.abs(d) <= Math.max(0.5, tol || 0, Math.abs(rows.reduce((a, r) => a + (r.snap || 0), 0)))) rows.forEach(r => { r.early = { co: iso(r.checkout), n: nn(iso(r.checkin), iso(r.checkout)) }; r.checkout = w.co; r.nights = w.n; });
      else if (d < 0) ks.forEach(k => C.refund.set(k, { sheet: amt, plat: p, w, pn: nn(pci, pco) }));
    });
  }

  // 윙스 날짜를 예약표에 맞추는 글 — 다른 날짜만 적는다(같은 날짜를 고치라고 하지 않음)
  const fixDay = (w, L) => [w.ci !== L.ci ? `윙스 입실일 ${md(w.ci)} → ${md(L.ci)}` : "", w.co !== L.out ? `윙스 퇴실일 ${md(w.co)} → ${md(L.out)}` : ""].filter(Boolean).join(" · ");
  const wTxt = w => (w.st === "live" ? `윙스 ${md(w.ci)}~${md(w.co)} ${w.n}박 · ${w.rooms.join(" · ")}` : `윙스 ${w.st === "cancel" ? "취소" : "노쇼"}`);
  // 일일 대조 결과(out)에 윙스를 얹는다. o = { rg, tol, chKey, resShown, roomText }
  function day(E, out, o) {
    if (!S || !o.rg) return; const C = ctx(E), R = X(), rg = o.rg, inR = d => d >= rg.from && d <= rg.to, seen = d => d >= C.lo && d <= C.hi, K = c => E.findChannelDef(c) || c;
    const WG = out.wings = { n: S.w.rows.length, from: C.lo, to: C.hi, early: [], by: {}, noSee: 0, unk: [], lost: (S.w.ota && S.w.ota.lost || []).filter(x => !gone(R.wState(x.status))).length, cxlIn: C.nX, cxl: C.nX + (S.w.ota && S.w.ota.lost || []).filter(x => gone(R.wState(x.status))).length, odd: C.W.filter(w => !R.wKnown(w.status) && inR(w.ci)).length, noOta: !(S.w.ota && S.w.ota.has), add: 0 };
    const P = out.problems, chOf = new Map(), live = new Map(), dead = new Map();
    each(E, (r, ch) => { if (!r.checkin) return; const d = iso(r.checkin), ks = nos(E, r), k = K(ch); ks.forEach(x => { chOf.set(x, k); (r.cancelled ? dead : live).set(x, r); }); if (r.cancelled || !inR(d)) return;
      const t = WG.by[d] || (WG.by[d] = {}), e = t[k] || (t[k] = { n: 0, hit: 0, no: 0 }), w = wOf(C, ks, d); e.n++; if (w) { e.hit++; w.rows.forEach(x => keysOf(x).forEach(y => { if (!C.rev.has(y)) C.rev.set(y, ks[0]); })); } else if (!seen(d)) { e.no++; WG.noSee++; }
      if (r.early) WG.early.push({ d, ch: k, resNo: o.resShown(r.resNo), room: w ? w.rooms.join(" · ") : "", pn: r.early.n, co: r.early.co, n: nn(d, iso(r.checkout)), out: iso(r.checkout), amount: Number(r.amount) || 0 }); });
    const keyP = p => norm(p.resNo), roomsOf = t => String(t || "").split(/\s*[·,]\s*/).filter(Boolean), sameRoom = (p, t) => roomsOf(p.roomText).some(x => roomsOf(t).includes(x));
    const note = (p, t) => { p.reason = (p.reason ? p.reason + " · " : "") + t; };
    P.forEach(p => { const k = keyP(p), w = k ? wOf(C, live.has(k) ? nos(E, live.get(k)) : [k], p.date) : null, f = C.refund && C.refund.get(k); if (!w && !f) return; p.w = w;
      if (f) { p.status = "환불 확인"; p.wname = true; p.soft = false; p.fix = `플랫폼 환불 내역 확인(예약표 ${f.w.n}박 · 플랫폼 ${f.pn}박)`; note(p, `예약표와 윙스는 ${md(f.w.co)} 퇴실로 같고 플랫폼만 ${f.pn}박, 예약표 금액이 적음`); return; }
      if (p.status === "취소건" && w.st === "live") note(p, "윙스에도 예약이 살아 있음(" + wTxt(w) + ")"); });

    const cmp = R.compare(C.W, C.L, { short: true, sheet: C.B, memoHas: C.memo });
    const push = q => { P.push(Object.assign({ rno: false, sheetAmount: null, platformAmount: null, diff: null, soft: true, wings: true, wname: true }, q)); WG.add++;
      const b = q.bld || "none"; [out.byDate, out.byDateB && out.byDateB[b]].forEach(T => { const e = T && T[q.date] && T[q.date][q.chKey]; if (e) { e.n_bad = (e.n_bad || 0) + 1; if (e.n_ok) e.n_ok--; } }); const c = out.channels.find(y => y.channel === q.chKey); if (c) { c.n_mismatch++; if (c.n_ok) c.n_ok--; } };
    const chB = C.chB;
    cmp.unk.filter(u => inR(u.ci)).forEach(u => WG.unk.push(u));
    cmp.probs.forEach(p => {
      if (!inR(p.ci) || !C.mon.has(p.ci.slice(0, 7))) return; const w = p.wi >= 0 ? C.W[p.wi] : null, L = p.li >= 0 ? C.L[p.li] : null, ks = [...new Set((w ? R.resKeysOf(w).concat(norm(w.resNo)) : []).concat(L && L.resKey ? [L.resKey] : []))].filter(Boolean); ks.slice().forEach(k => { const v = C.rev.get(k); if (v && !ks.includes(v)) ks.push(v); }); const pk = ks.find(k => live.has(k) || dead.has(k)) || "";
      const ws = w ? wOf(C, ks, w.ci) || wSum([w]) : null, sn = L ? nn(L.ci, L.out) : null, pr = pk && live.get(pk), pn = pr ? (pr.early ? pr.early.n : pr.checkout ? nn(iso(pr.checkin), iso(pr.checkout)) : null) : null;
      // 방을 옮긴 예약: 윙스 객실이 옮긴 방 가운데 하나면 맞음(윙스는 마지막 방 한 줄로 적기도 한다)
      if (w && L && !R.multiRoom(w)) { const wr = w.rooms || [w.dong + "-" + +w.room]; if (L.rooms.length > 1 || wr.length > 1) { p.lines = p.lines.filter(x => x.f !== "호수" || !wr.some(k => L.rooms.includes(k))); if (!p.lines.length) return; } }
      // 「윙스에 없음」이라고 하기 전에: 번호로 파일 전체를 다시 찾고, 윙스 파일보다 먼저 들어온 손님인지 본다
      if (L && !w) { const lk = [C.rev.get(L.resKey), L.resKey].filter(Boolean), f = lk.length ? wOf(C, lk, L.ci) : null, pp = lk.map(k => live.get(k)).find(Boolean), q0 = { ci: L.ci, room: (/^annex/.test(L.room) ? "3" + L.room.split("-")[1].padStart(3, "0") : L.room.split("-")[1]), ch: K(chB.get(L.room + "|" + L.ci) || ""), M: L.ci.slice(0, 7), parts: C.parts, chKey: K };
        // 윙스만 올렸을 때: 시트는 달이 바뀌면 칸이 나뉘므로, 파일 첫날이 1일이면 그날 칸은 지난달부터 묵은 예약일 수 있다(「예약 넣기」를 따라 하면 두 번 들어감)
        if (o.prev && !f && L.ci === C.lo && L.ci.slice(8) === "01") { o.prev.push({ ci: L.ci, room: rTxt(L.room), r4: l4(L.resKey || L.resLast4) }); return; }
        if (pp && iso(pp.checkin) < C.lo || L.ci.slice(8) === "01" && G.SettleJudge.prevFile && G.SettleJudge.prevFile(q0)) { WG.noSee++; return; }
        if (f && f.st === "live") { if (f.ci === L.ci && f.co === L.out) return; const hit = P.some(q => !q.wings && lk.includes(keyP(q))); if (!hit && !f.used) push({ date: L.ci, room: rTxt(L.room), roomText: rTxt(L.room), bld: /^annex/.test(L.room) ? "annex" : "main", channel: chOf.get(lk[0]) || chB.get(L.room + "|" + L.ci) || "", chKey: chOf.get(lk[0]) || K(chB.get(L.room + "|" + L.ci) || "") || "채널 미확인", resNo: lk[0], w: f, status: "윙스 날짜 다름", fix: `날짜 확인: 예약표 ${md(L.ci)}~${md(L.out)} · 윙스 ${md(f.ci)}~${md(f.co)}`, reason: wTxt(f) }); return; }
        if (f) { push({ date: L.ci, room: rTxt(L.room), roomText: rTxt(L.room), bld: /^annex/.test(L.room) ? "annex" : "main", channel: chOf.get(lk[0]) || "", chKey: chOf.get(lk[0]) || K(chB.get(L.room + "|" + L.ci) || "") || "채널 미확인", resNo: lk[0], w: f, status: "취소 확인", soft: false, fix: "윙스 취소가 맞는지 확인 → 맞으면 예약표 고치기", reason: "윙스는 취소, 예약표에는 예약이 남아 있음" }); return; } }
      const say = p.lines.map(x => `${x.f ? x.f + " " : ""}예약표 ${x.s} · 윙스 ${x.w}`).join(", "), hit = P.filter(q => !q.wings).find(q => (keyP(q) && ks.includes(keyP(q))) || (q.date === p.ci && sameRoom(q, p.room.replace(/호$/, ""))));
      const st = p.lines.find(x => x.f === "상태"), stay = p.lines.find(x => x.f === "박수" || x.f === "퇴실일");
      if (hit) { hit.w = hit.w || ws; if (hit.wname) return;
        // 예약표만 줄이고 윙스는 플랫폼과 같음: 돈이 맞으면 「윙스 박수만 안 줄음」
        if (stay && hit.soft && pn !== null && ws && ws.st === "live" && ws.n === pn && sn < pn) { hit.status = "윙스 박수만 안 줄음"; hit.wname = true; hit.fix = fixDay(ws, L) + "(손님이 더 묵었으면 예약표)"; }
        else if (!/윙스/.test(hit.reason)) note(hit, "윙스도 다름 — " + say); return; }
      const dn = w && w.dong === "annex" || L && /^annex/.test(L.room) ? "annex" : w && R.multiRoom(w) && !L ? "" : "main", ch = pk ? chOf.get(pk) : (L && chB.get(L.room + "|" + L.ci)) || (w && w.partner) || "", key = K(ch) || "채널 미확인", rt = (L ? (/^annex/.test(L.room) ? "신관 " : "") + L.room.split("-")[1] : p.room.replace(/호$/, "")), base = { date: p.ci, room: rt, roomText: rt, bld: dn, channel: String(ch), chKey: E.findChannelDef(ch) || (L && ch ? key : "채널 미확인"), resNo: pk || ks[0] || (L && L.resLast4) || "", w: ws };
      if (w && !L) push(Object.assign(base, { status: "윙스에만 있음", fix: R.multiRoom(w) ? "윙스 객실 배정 · 예약표 확인" : "예약표에 예약 적기(취소됐으면 윙스 취소)", reason: `${wTxt(ws)} — 예약표에 없음` }));
      else if (!w) push(Object.assign(base, { status: "윙스에 없음", fix: "윙스에 예약 넣기(취소됐으면 예약표)", reason: `예약표 ${md(L.ci)}~${md(L.out)} — 윙스 파일에 없음` }));
      else if (st && ws.st === "cancel") push(Object.assign(base, { status: "취소 확인", soft: false, fix: "윙스 취소가 맞는지 확인 → 맞으면 예약표 고치기", reason: "윙스는 취소, 예약표에는 예약이 남아 있음" + (pr ? " · 플랫폼은 확정" : "") }));
      else if (st) push(Object.assign(base, { status: "윙스 노쇼", fix: "노쇼가 맞는지 확인", reason: say }));
      else if (stay && pn !== null && ws.n === pn && sn < pn) push(Object.assign(base, { status: "윙스 박수만 안 줄음", fix: fixDay(ws, L) + "(손님이 더 묵었으면 예약표)", reason: say }));
      else { const x = p.lines[0], nm = stay || x.f === "입실일" ? "윙스 날짜 다름" : x.f === "호수" ? "윙스 객실 다름" : /예약번호|겹침/.test(x.f) ? "윙스 번호 다름" : "윙스 내용 다름"; push(Object.assign(base, { status: nm, fix: pr && nm === "윙스 날짜 다름" && sn === pn && iso(pr.checkin) === L.ci && fixDay(ws, L) ? fixDay(ws, L) : `${x.f} 확인: 예약표 ${x.s} · 윙스 ${x.w}`, reason: say })); }
    });
    C.tails.forEach(({ a, n }) => { if (!inR(a.ci)) return; const ks = keysOf(a), k = ks.map(x => C.rev.get(x) || (live.has(x) ? x : "")).find(Boolean), rm = rTxt(a.rooms[a.rooms.length - 1]); push({ status: `윙스에 번호 없는 연장 ${n}박`, date: a.ci, room: rm, roomText: rm, bld: a.dong === "annex" ? "annex" : "main", channel: k ? chOf.get(k) : a.partner || "", chKey: k ? chOf.get(k) : "채널 미확인", resNo: k || ks[0], w: wSum([a]), fix: "연장이면 예약표에 적기(아니면 윙스 확인)", reason: `윙스 ${md(a.co)}부터 ${n}박이 예약번호 없이 이어짐` }); });
    // 플랫폼은 취소, 예약표에는 없는데 윙스만 살아 있음(돈이 잘못 잡힐 수 있음)
    const did = new Set(); dead.forEach((r, k) => { if (live.has(k)) return; const d = iso(r.checkin), w = wOf(C, nos(E, r), d); if (!inR(d) || !w || w.st !== "live") return; const n = E.normKey(r.resNo); if (did.has(n)) return; did.add(n);
      const q = P.find(x => norm(x.resNo) === n || nos(E, r).includes(norm(x.resNo))); if (q) { if (q.wings) { q.status = "취소 확인"; q.soft = false; q.fix = "플랫폼 취소 · 위약금 확인 → 윙스 취소"; q.reason = "플랫폼은 취소, " + q.reason; } return; }
      const rm = w.rooms.join(" · "); push({ status: "취소 확인", soft: false, date: d, room: rm, roomText: rm, bld: w.rows[0].dong === "annex" ? "annex" : "main", channel: chOf.get(k), chKey: chOf.get(k), resNo: o.resShown(r.resNo), w, fix: "플랫폼 취소 · 위약금 확인 → 윙스 취소", reason: "플랫폼은 취소, " + wTxt(w) + " — 살아 있음" }); });
    // 세 자료 값(펼친 줄 · 근거) — 예약표 숙박은 메모 번호 또는 같은 방 · 입실일로, 플랫폼은 파일의 원래 박수
    P.forEach(p => { const k = keyP(p), rm = roomsOf(p.roomText).map(x => (/신관/.test(x) ? "annex-" : "main-") + x.replace(/\D/g, "")), b = (C.bKey.get(k) || []).find(x => !x.head) || C.on(p.date).find(x => !x.head && rm.includes(x.room)), r = k ? live.get(k) || dead.get(k) : null, st = (a, z) => ({ ci: a, co: z, n: nn(a, z) });
      p.three = { s: b ? st(b.ci, b.end || b.co) : null, p: r && r.checkout ? Object.assign(st(iso(r.checkin), r.early ? r.early.co : iso(r.checkout)), { x: !!r.cancelled }) : null, w: p.w ? { ci: p.w.ci, co: p.w.co, n: p.w.n, st: p.w.st, room: p.w.rooms.join(" · ") } : null }; delete p.w; });
    // 합친 뒤 셋의 날짜가 모두 같으면 날짜 문제로 내지 않는다
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i], t = q.three, eq = (a, b) => a && b && a.ci === b.ci && a.co === b.co; if (!q.soft || !/^윙스 (날짜 다름|박수만 안 줄음)$/.test(q.status) || !t.w || t.w.st !== "live" || !eq(t.s, t.w) || t.p && !eq(t.p, t.w)) continue; P.splice(i, 1); if (q.wings) WG.add--;
      [out.byDate, out.byDateB && out.byDateB[q.bld || "none"]].forEach(T => { const e = T && T[q.date] && T[q.date][q.chKey]; if (e && e.n_bad) { e.n_bad--; e.n_ok = (e.n_ok || 0) + 1; } }); const c = out.channels.find(y => y.channel === q.chKey); if (c && c.n_mismatch) { c.n_mismatch--; c.n_ok++; } }
    P.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    WG.early.sort((a, b) => (a.d < b.d ? -1 : 1));
    // 하나라도 남으면 「정상 완료」가 아님
    WG.more = [WG.lost ? { t: `윙스에서 못 읽은 줄 ${WG.lost}건`, fix: "윙스에서 그 줄의 날짜 · 객실 확인하기" } : null, WG.odd ? { t: `윙스 상태 글자를 모르는 예약 ${WG.odd}건`, fix: "윙스 상태 확인하기" } : null, WG.unk.length ? { t: `칸이 나뉜 예약 ${WG.unk.length}건의 박수를 확인 못 함`, fix: WG.unk[0].fix } : null].filter(Boolean);
  }
  // 플랫폼 파일 없이 윙스만(2026-12-25 Ops 11기): 예약표 ↔ 윙스만 본다. 돈 · 조기 퇴실은 플랫폼 파일이 있어야 알므로 「정상 완료」가 될 수 없고 저장하지 않는다
  //   prev = 파일 첫날(1일) 칸인데 윙스에 없는 예약(지난달부터 묵었을 수 있음 — 고칠 것으로 세지 않음)
  //   → { from, to, prev, list:[{ d, room, bld, st, r4, s, w, fix, side }], seen(맞춰 본 윙스 예약), out(예약표 자료가 없는 달의 윙스 예약), unk, more }. side = 고칠 곳(sheet · wings · ask)
  function alone(E, o) {
    S = o; const C = ctx(E), T = { problems: [], channels: [] }, prev = []; if (!C.lo) return null; day(E, T, { rg: { from: C.lo, to: C.hi }, resShown: x => x, prev });
    const W = C.W.filter(w => !gone(w.st)), inM = w => C.mon.has(w.ci.slice(0, 7)), g = T.wings;
    const list = T.problems.map(p => ({ d: p.date, room: p.roomText, bld: p.bld, st: p.status, r4: l4(p.resNo), s: sTxt(p.three.s), w: tw(p), fix: p.fix, side: !p.soft ? "ask" : /^윙스에만 있음|번호 없는 연장/.test(p.status) ? "sheet" : "wings" }));
    return { from: C.lo, to: C.hi, list, prev, seen: W.filter(inM).length, out: W.filter(w => !inM(w)).length, unk: g.unk, more: g.more };
  }
  // 윙스만 올렸을 때의 칸. inn = 그 동 줄만
  function aloneHtml(a, bld) {
    if (!a) return ""; const inB = x => bld === "all" || !x.bld || x.bld === bld, L = a.list.filter(inB), inR2 = u => bld === "all" || (bld === "annex") === /신관/.test(u.room), U = a.unk.filter(inR2), PV = a.prev.filter(inR2), n = k => L.filter(x => x.side === k).length;
    const left = [a.out ? `예약표 자료가 없는 달의 윙스 예약 ${a.out}건은 못 봄` : "", PV.length ? `지난달부터 묵은 예약일 수 있음 ${PV.length}건` : "", ...a.more.map(m => m.t)].filter(Boolean), ok = !L.length && !left.length && a.seen > 0;
    const big = L.length ? `고칠 것 ${L.length}건 · 플랫폼 대조 전` : ok ? "윙스와는 맞음 · 플랫폼 대조 전" : a.seen ? "윙스와 다른 줄은 없음 · 못 본 것 있음 · 플랫폼 대조 전" : "윙스와 맞춰 본 예약 없음 · 플랫폼 대조 전";
    const sub = [n("ask") ? `확인할 취소 ${n("ask")}건` : "", n("wings") ? `윙스 고칠 것 ${n("wings")}건` : "", n("sheet") ? `예약표 고칠 것 ${n("sheet")}건` : "", ...left].filter(Boolean).join(" · ");
    const li = x => `<li><span>${esc(md(x.d))} · ${esc(x.room || "객실 없음")} · <b>${esc(x.st)}</b> ${esc(x.r4)}</span><br>예약표 ${esc(x.s)} ↔ 윙스 ${esc(x.w)}<br>고칠 곳 <b>${esc(x.fix)}</b></li>`;
    return `<h2>윙스 ↔ 예약표</h2><p class="sub">입실 ${md(a.from)}~${md(a.to)}</p><div class="verdict wait" role="status">${esc(big)}${sub ? `<small>${esc(sub)}</small>` : ""}</div><div class="w-more"><ul>${L.slice().sort((x, y) => (x.side === "ask" ? 0 : 1) - (y.side === "ask" ? 0 : 1)).map(li).join("")}</ul></div>` + (PV.length ? `<details class="nt w-more"><summary>지난달부터 묵은 예약일 수 있음 ${PV.length}건 — 지난달 윙스 파일로 확인</summary><ul>${PV.map(x => `<li>${esc(md(x.ci))} 칸 · ${esc(x.room)} ${esc(x.r4)}</li>`).join("")}</ul></details>` : "") + moreHtml({ early: [], unk: U }, () => true) + '<p class="sub">금액과 조기 퇴실은 플랫폼 파일을 올리면 함께 봅니다. 이 결과는 저장하지 않습니다.</p>';
  }
  // 월 대조 줄에 일일에서 붙인 이름을 옮긴다(같은 예약)
  function month(list, dayList) { (dayList || []).filter(q => !q.wings).forEach(q => { const k = norm(q.resNo).slice(-4), p = k && list.find(x => norm(x.resNo).slice(-4) === k && x.checkin === q.date); if (!p) return; p.three = q.three; if (q.wname) { p.wname = true; p.label = q.status; p.soft = q.soft; p.fix = q.fix; if (!/윙스/.test(p.why)) p.why += (p.why ? " · " : "") + q.reason; } }); }
  // ---------- 화면(일일 · 월이 같은 것을 씀) ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])), won = n => Math.round(n).toLocaleString("ko-KR") + "원";
  const NOSEE = "윙스 확인 못 함", sTxt = x => (x ? `${md(x.ci)}~${md(x.co)} ${x.n}박` : "없음"), tw = (p, off) => (p.three.w ? (p.three.w.st === "live" ? sTxt(p.three.w) : p.three.w.st === "cancel" ? "취소" : "노쇼") : off ? NOSEE : "없음"), tp = p => (p.three.p ? (p.three.p.x ? "취소" : sTxt(p.three.p)) : "없음");
  const wOff = (p, g) => !!g && (((p.date || p.checkin) < g.from) || ((p.date || p.checkin) > g.to));
  // 예약 줄의 가운데 글: 윙스를 올렸으면 숙박을 세 자료로
  const rowTxt = (p, g) => { if (!g || !p.three) return ""; const T = [sTxt(p.three.s), tp(p), tw(p, wOff(p, g))]; return `<span class="w3">${T[0] === T[1] && T[1] === T[2] ? `숙박은 셋 다 ${esc(T[0])}` : `예약표 ${esc(T[0])} ↔ 플랫폼 ${esc(T[1])} ↔ 윙스 ${esc(T[2])}`}</span>`; };
  // [근거 보기]의 윙스 칸
  const evRows = (p, g) => (g && p.three ? [["숙박", sTxt(p.three.s), tp(p), "", tw(p, wOff(p, g)) + (p.three.w && p.three.w.st === "live" ? " · " + p.three.w.room : "")], ["윙스 금액", "", "", "", "보지 않음(정가로 적힌 줄이 많음)"]] : []);
  // 플랫폼 줄의 「윙스 n/m」. 기간 밖 예약은 따로
  function chTxt(g, dates, ch) { if (!g) return ""; let n = 0, h = 0, o = 0; dates.forEach(d => { const e = (g.by[d] || {})[ch]; if (e) { n += e.n; h += e.hit; o += e.no; } }); return n ? `윙스 ${h}/${n - o}` + (o ? ` · ${NOSEE} ${o}` : "") : ""; }
  // 표 아래 접힌 한 줄: 「조기 퇴실 n건 — 정상」. 확인 못 한 예약도 여기
  function moreHtml(g, inn) {
    if (!g) return ""; const L = g.early.filter(inn), U = g.unk.filter(u => inn({ d: u.ci })), chip = (t, h) => `<details class="nt w-more"><summary>${t}</summary><ul>${h}</ul></details>`;
    return (L.length ? chip(`조기 퇴실 ${L.length}건 — 정상`, L.map(e => `<li>${md(e.d)} · ${esc(e.room)} · ${esc(e.ch)} ${esc(l4(e.resNo))} — ${e.pn}박 예약 중 ${e.n}박(${md(e.out)} 퇴실, 플랫폼은 ${md(e.co)}) · 금액 ${won(e.amount)} 그대로</li>`).join("")) : "")
      + (U.length ? chip(`칸이 나뉘어 윙스와 박수를 못 맞춘 예약 ${U.length}건`, U.map(u => `<li>${md(u.ci)} · ${esc(u.room)} — ${esc(u.text)} → ${esc(u.fix)}</li>`).join("")) : "");
  }
  // CSV: 숙박 세 칸 + 조기 퇴실(정상) 줄 — 플랫폼 칸에는 원래 박수
  const csvCols = g => (g ? [["s3", "숙박(예약표)", p => (p.three ? sTxt(p.three.s) : "")], ["p3", "숙박(플랫폼)", p => (p.three ? tp(p) : "")], ["w3", "숙박(윙스)", p => (p.three ? tw(p, wOff(p, g)) : "")]].map(([k, h, v]) => ({ k, h, v })) : []);
  const csvEarly = (g, inn) => (g ? g.early.filter(inn || (() => true)).map(e => ({ status: "조기 퇴실(정상)", label: "조기 퇴실(정상)", wname: true, soft: true, fix: "없음", date: e.d, checkin: e.d, checkout: e.out, roomText: e.room, rooms: e.room.replace(/신관 /g, "3").replace(/ /g, ""), channel: e.ch, ch: e.ch, resNo: e.resNo, sheetAmount: e.amount, platformAmount: e.amount, diff: 0, sheet: null, plat: null, three: { s: { ci: e.d, co: e.out, n: e.n }, p: { ci: e.d, co: e.co, n: e.pn }, w: { ci: e.d, co: e.out, n: e.n, st: "live" } } })) : []);
  // 기준 줄의 「윙스 파일」 칸
  function srcHtml(files) { const F = (files || []).filter(f => f.kind === "wings"), W = F.map(f => f.w).filter(w => w && !w.bad); if (!F.length) return `<span class="av-dot n"></span>없음(선택)`; if (!W.length) return `<span class="av-dot h"></span>못 읽음`; return `<span class="av-dot"></span>${W.reduce((a, w) => a + w.rows - (w.cxl || 0), 0)}줄 · 입실 ${md(W.map(w => w.from).sort()[0])}~${md(W.map(w => w.to).sort().pop())}`; }
  // 윙스와 나머지를 따로 바꾼다(윙스를 나중에 올려도 플랫폼 파일이 남고, 플랫폼 파일을 다시 올려도 윙스가 남음). 공용 PIN 계정은 윙스를 올리지 못함(「DB 명단」과 같음)
  function mix(old, add, me) {
    const err = [], up = Date.now() + Math.random(); add.forEach(f => { f.up = up; }); let L = add;
    if (me && me.legacy && add.some(f => kind(f) === "wings")) { err.push("윙스 파일은 개인 계정으로 로그인해야 올릴 수 있습니다 — 플랫폼 파일만 계산합니다."); L = add.filter(f => kind(f) !== "wings"); }
    // 윙스(또는 잠긴 파일)만 더 올림 = 나머지는 그대로(아직 안 푼 파일도) · 플랫폼이나 예약표를 올림 = 예전처럼 그것들만 새로, 윙스는 남음. 같은 파일(지문)을 다시 올리면 하나만
    const kinds = new Set(L.map(kind)), only = L.length && [...kinds].every(k => k === "wings" || k === "lock"), same = new Set(L.map(f => f.sha256).filter(Boolean)); return { files: (old || []).filter(f => !same.has(f.sha256) && (kind(f) === "wings" ? !kinds.has("wings") : only)).concat(L), err };
  }
  const kind = f => f.kd || (f.kd = locked(f) ? "lock" : G.SettleDaily.isSheet(f.bytes) ? "sheet" : is(f.bytes) ? "wings" : "plat");
  const locked = f => { try { return !!G.OPS.Settle.recon.isEncryptedOfficeFile(f.bytes); } catch (e) { return false; } };
  // 비밀번호 걸린 파일(플랫폼 · 예약표 · 윙스): 입력 칸에서만 쓰고 저장 · 기록하지 않는다. 푸는 도구는 필요할 때만 불러온다
  const TOOL = [["https://cdn.jsdelivr.net/npm/node-forge@1.4.0/dist/forge.min.js", "sha384-wX64sW+w67fcBkYc40eYEvKyZMtpFujAPnxJPPMvE6fT3WDOJDZOAAny4rWgoBYq"], ["../js/office-crypto.js?v=dev", ""]];
  const load = async () => { for (const [src, sri] of TOOL) await new Promise((ok, no) => { if (G.document.querySelector(`script[src="${src}"]`)) return ok(); const s = G.document.createElement("script"); s.src = src; if (sri) { s.integrity = sri; s.crossOrigin = "anonymous"; } s.onload = ok; s.onerror = () => { s.remove(); no(new Error("TOOL")); }; G.document.head.appendChild(s); }); };
  //   푼 뒤 종류는 mix와 같은 kind()가 정하고, 까닭(어느 플랫폼인지 모름 등)은 잠기지 않은 파일과 똑같이 계산이 말한다. files = 지금 올린 파일 목록(제자리에서 고침)
  function askPw(box, files, me, done) {
    box.innerHTML = ""; files.filter(locked).forEach(f => {
      const el = G.document.createElement("div"); el.className = "pwbox"; el.innerHTML = `<label>${esc(f.name)} — 비밀번호 <input type="password" autocomplete="off" data-pw></label><button type="button" class="btn">잠금 풀기</button><span class="failed" data-m role="status"></span>`; box.appendChild(el);
      const m = el.querySelector("[data-m]"), inp = el.querySelector("[data-pw]"), go = async () => { if (box.dataset.busy) return; const pw = inp.value; if (!pw) { m.textContent = "비밀번호를 넣어 주세요."; return; }
        box.dataset.busy = "1"; m.textContent = "푸는 중… 몇 초 걸릴 수 있습니다"; await new Promise(r => setTimeout(r, 20));
        try { let b; try { await load(); } catch (e) { m.textContent = "잠금 푸는 도구를 받지 못했습니다 — 인터넷 연결을 확인한 뒤 다시 눌러 주세요."; return; }
          try { b = G.OPS.decryptOfficeFile(f.bytes, pw); } catch (e) { m.textContent = e && e.message === "WRONG_PASSWORD" ? "비밀번호가 틀렸습니다. 다시 넣어 주세요." : "이 파일의 잠금 방식은 풀지 못합니다 — 엑셀에서 비밀번호를 없앤 뒤 다시 올려 주세요."; return; }
          const k = kind({ bytes: b });
          if (k === "wings" && me && me.legacy) { m.textContent = "윙스 파일은 개인 계정으로 로그인해야 올릴 수 있습니다 — 이 파일은 계산에서 뺐습니다."; inp.disabled = true; el.querySelector("button").disabled = true; const i = files.indexOf(f); if (i >= 0) files.splice(i, 1); if (files.length) await done(); return; }
          // 예약표 · 윙스는 한 벌만: 앞서 올린 것이 있으면 방금 푼 것으로 바꿈. 플랫폼 파일은 모두 남김
          if (k !== "plat") for (let i = files.length - 1; i >= 0; i--) if (files[i] !== f && kind(files[i]) === k && files[i].up !== f.up) files.splice(i, 1);
          f.bytes = b; f.kd = k; el.remove(); await done(); }
        finally { inp.value = ""; delete box.dataset.busy; } };
      el.querySelector("button").onclick = go; inp.addEventListener("keyup", e => { if (e.key === "Enter") go(); }); });
  }
  G.SettleWings = { alone, aloneHtml, finder, rowTxt, evRows, chTxt, moreHtml, csvCols, csvEarly, srcHtml, mix, askPw, is, read, use, on, before, day, month, wTxt };
})(typeof window !== "undefined" ? window : globalThis);
