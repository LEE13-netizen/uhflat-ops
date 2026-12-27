/* 월 정산 계산 묶음 — 정산 재설계 ⑦ (docs/정산엔진-재설계.md 4-9)
   - 계산은 엔진(js/settle/recon.js의 loadSheet · addPlatform · runMonth = na/ "월 매출 정산" mmRun을 글자 그대로 옮긴 것)만 쓴다.
   - 여기서는 엔진 결과를 화면용으로 나눈다: 판정(정상 완료 / 확인 필요), 큰 숫자 셋(예약표 · 플랫폼 · 차액), 채널별 합계, 예외 목록, 자료 부족(파일 없는 채널).
   - 손님 이름 · 연락처 · 결제 정보는 결과에 옮기지 않는다(엔진 안 메모리에만 잠깐). 예약번호는 화면에서만, 저장은 하지 않는다.
   - 지급 내역(통장 · 플랫폼 지급 명세, na/에서도 선택)은 이번 판에 없다. */
(function (G) {
  "use strict";
  const ENGINE_VER = "recon-20261206+fee-20261225";
  const R = () => G.OPS.Settle.recon;
  const YEAR_SHEET = /^\d{4}(\([^)]*\))?$/;
  function isSheet(bytes) { try { return G.XLSX.read(bytes, { type: "array", bookSheets: true }).SheetNames.some(n => YEAR_SHEET.test(String(n).trim())); } catch (e) { return false; } }
  // 날짜(2026-11-04)는 가리지 않는다 — 「2026-11-04 2박」이 긴 숫자로 보여 「…1042박」이 되던 것(2026-12-24)
  const maskLong = s => { const keep = []; return String(s || "").replace(/(^|[^\d-])(20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?![\d-])/g, (m, a, d) => a + "\u0001" + String.fromCharCode(0xE000 + keep.push(d) - 1) + "\u0001")
    .replace(/\d[\d\- ]{7,}\d/g, m => { const d = m.replace(/\D/g, ""); return d.length >= 9 ? "…" + d.slice(-4) : m; }).replace(/\u0001(.)\u0001/g, (m, c) => keep[c.charCodeAt(0) - 0xE000]); };

  // 파일 읽기(엔진) — files: [{name, bytes, sha256}]
  // sync(결정 270): { parts, salt } = 예약표 연동 자료(settle/sheet-mode.js fetch). 있으면 예약표 파일 없이 계산(파일을 함께 올리면 파일이 우선 — 예비)
  let B = null, HAVE = null, PARTS = null, FCH = [], INF = {}, DAY = null;   // DAY = 같은 파일의 일일 대조(날짜 상태 · 한 판정, N7) · INF = 올린 파일 전체의 받은 · 읽은 · 못 읽은 줄
  //   // HAVE = 연동 자료에 칸이 있는 달(재검수 ③), 예약표 파일이면 null
  function load(files, sync, picks, tol) {
    // 일일 대조를 먼저(엔진 입력을 월 대조가 다시 채움) — 월 화면의 날짜 상태와 이 달 판정이 함께 쓴다
    let d = null; try { d = G.SettleDaily && G.SettleDaily.core && G.SettleJudge.verdict ? G.SettleDaily.core(files, tol || 0, sync, picks) : null; } catch (e) { d = null; }
    const out = read(files, sync, picks); DAY = d && !d.errors.length && !d.ask ? d : null; out.day = DAY; return out;
  }
  // 일일 정산이 부르는 월 대조 — 기간에 걸친 달마다 불일치만
  function raw(files, tol, sync, picks, rg) {
    const L = read(files, sync, picks); DAY = null; if (L.errors.length || L.ask) return [];
    return [].concat(...L.months.filter(m => m >= rg[0].slice(0, 7) && m <= rg[1].slice(0, 7)).map(m => month(m, tol).problems));
  }
  function read(files, sync, picks) {
    B = null; HAVE = null; PARTS = null; FCH = []; INF = {};
    const E = R(), out = { files: [], errors: [], months: [] };
    const sheets = [], plats = [], wfs = [];
    files.forEach(f => {
      const info = { name: f.name, sha256: f.sha256, kind: null, rows: 0, total: null, channel: null, msg: "" };
      out.files.push(info);
      let enc = false; try { enc = !!E.isEncryptedOfficeFile(f.bytes); } catch (e) {}
      if (enc) { info.kind = "locked"; info.msg = "비밀번호가 걸린 파일 — 「비밀번호」 칸에 넣고 [잠금 풀기]를 눌러 주세요"; return; }
      if (isSheet(f.bytes)) { info.kind = "sheet"; sheets.push([f, info]); } else if (G.SettleWings && G.SettleWings.is(f.bytes)) { info.kind = "wings"; wfs.push([f, info]); } else {
        const pr = G.SettleInfile ? G.SettleInfile.pre(f.bytes) : null; if (pr) { Object.assign(info, pr); return; }   // 재검수 ③ C19 · C23
        info.kind = "platform"; plats.push([f, info]); }
    });
    const WR = wfs.length ? G.SettleWings.read(wfs.map(x => x[0])) : null; if (G.SettleWings) G.SettleWings.use(null);
    if (WR) { wfs.forEach((x, i) => { x[1].rows = WR.info[i].rows; x[1].w = WR.info[i]; }); if (WR.errors.length) { out.errors.push(...WR.errors); return out; } }
    const useSync = !sheets.length && !!(sync && sync.parts && sync.parts.length && sync.salt);
    if (!sheets.length && !useSync) out.errors.push("예약표 파일이 없습니다 — 예약표 연동 자료가 없어 구글 시트 예약표(연도 이름 시트가 있는 파일)를 함께 올려 주세요.");
    if (sheets.length > 1) out.errors.push("예약표 파일이 " + sheets.length + "개입니다 — 가장 최근 예약표 1개만 올려 주세요.");
    if (!plats.length && out.files.some(f => f.kind === "bad" || f.kind === "locked")) out.errors.push(...out.files.filter(f => f.kind === "bad" || f.kind === "locked").map(f => f.name + ": " + f.msg));
    else if (!plats.length && out.files.some(f => f.kind === "nomethod")) out.errors.push("대조할 수 있는 플랫폼 파일이 없습니다 — 에어비앤비는 대조 방법이 없습니다. 다른 플랫폼 파일을 함께 올려 주세요.");
    else if (WR && !plats.length && !out.errors.length) out.errors.push("윙스 파일은 읽었습니다 — 그 달 플랫폼 정산 파일도 올려 주세요. 윙스와 예약표만 볼 때는 「일일 정산」에 올립니다.");
    else if (!plats.length && !out.errors.length) out.errors.push("플랫폼 예약 파일이 없습니다 — 아고다 · 야놀자 등 채널 예약 목록을 함께 올려 주세요.");
    if (out.errors.length) return out;
    out.source = useSync ? "sync" : "file";
    if (!useSync) {
      const [sf, si] = sheets[0];
      const ls = E.loadSheet(sf.bytes, sf.name), st = E.state();
      if (!ls.rows && !ls.cells) { si.kind = "bad"; si.msg = maskLong(ls.status) || "예약표를 읽지 못했습니다"; out.errors.push(si.name + ": " + si.msg); return out; }
      si.rows = st.sheetRows.length;
    }
    E.clearPlatforms();
    const months = {};
    plats.forEach(([f, info]) => {
      const n0 = E.state().platformFilesData.length, bad = m => { info.kind = "bad"; info.msg = m; info.inf = null; E.state().platformFilesData.splice(n0); }, a = E.addPlatform(f.bytes, f.name), e = E.state().platformFilesData.slice(-1)[0];
      if (a.alerts.length || !a.entry) { bad(maskLong(a.alerts.join(" ")) || "읽지 못했습니다"); return; }
      if (!a.entry.channel) { bad("어느 플랫폼 파일인지 알아보지 못했습니다 — 플랫폼 사이트에서 받은 원본 파일인지 확인해 주세요"); return; }
      info.channel = a.entry.channel; info.rows = a.entry.rows; info.inf = G.SettleInfile ? G.SettleInfile.check(E, e, picks && picks.say) : null;
      if (info.inf && info.inf.noAmt) { bad("금액 칸(" + info.inf.noAmt + ")을 찾지 못했습니다 — 플랫폼에서 받은 원본 파일로 다시 올려 주세요"); return; }   // C20
      (e && e.rows || []).forEach(r => { const m = String(r.checkin || "").slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) months[m] = (months[m] || 0) + 1; });
    });
    // A7(2026-12-24): 못 읽은 파일만 빼고 계속(일일 정산과 같은 규칙)
    { const ok = plats.filter(x => x[1].kind === "platform"); if (!ok.length) { out.errors.push(...plats.map(x => x[1].name + ": " + x[1].msg)); return out; } plats.length = 0; plats.push(...ok); }
    if (G.SettleDirect) G.SettleDirect.setFiles(plats.map(x => x[1].channel));
    // C23: 올린 플랫폼 파일이 모두 0줄이면 예약표 탓으로 말하지 않는다
    if (G.SettleInfile && plats.length && plats.every(x => x[1].kind === "platform" && x[1].inf && !x[1].rows && !x[1].inf.k)) { out.errors.push(G.SettleInfile.zero(plats.map(x => x[1]))); return out; }
    // 재검수 ③ C3: 같은 예약이 파일마다 다르면 사람이 고를 때까지 계산하지 않는다
    { const p = G.SettleFilePick && plats.length > 1 ? G.SettleFilePick.apply(E, plats.map(x => Object.assign(x[1], { at: x[0].at })), picks) : null; if (p && p.ask) { out.ask = p.ask; return out; } if (p) out.pick = p; }
    // 연동 자료: 플랫폼 파일을 읽은 뒤(대신 메모가 플랫폼 값으로 만들어짐) 엔진 입력을 넣는다 — settle/sheet-sync.js
    if (useSync) { B = G.SettleSync.apply(E, sync.parts, sync.salt, G); out.syncStats = B.stats; HAVE = G.SettleSync.monthsOf(sync.parts); PARTS = sync.parts; }
    else if (G.SettleCover) { const p = G.SettleCover.partsOf(E); PARTS = p.length ? p : null; }
    INF = G.SettleInfile ? G.SettleInfile.sum(out.files) : {}; if (G.SettleInfile) INF.badF = G.SettleInfile.badOf(out.files).map(f => f.name);
    FCH = out.files.filter(f => f.kind === "platform" && f.channel).map(f => E.findChannelDef(f.channel) || f.channel);
    if (WR) G.SettleWings.use({ w: WR.w, sync: useSync ? sync : null });   // 결정 516: runMonth 앞에서 조기 퇴실을 정함
    E.setInputs({ mmSettleFiles: [] });      // 지급 내역은 이번 판에 없음
    out.months = Object.keys(months).sort();
    out.monthCount = months;
    return out;
  }

  // 한 달 계산(엔진 runMonth) → 화면용
  function month(M, tol) {
    const E = R(), m = E.runMonth(M, tol || 0), T = m.T, L = E.MM_LABEL;
    // 재검수 ③(Ops 11기): 그 달 연동 자료에 칸이 하나도 없으면 「플랫폼에만 있음」은 틀린 예약이 아니라 자료 부족(대조하지 못함)이다
    const blank = !!HAVE && !HAVE.includes(M), rows = blank ? m.rows.map(r => (r.status === "SHEET_MISS" || r.status === "ZERO" && !(r.cells || []).length ? Object.assign({}, r, { status: "LACK", blank: true }) : r)) : m.rows.slice();
    // 2026-12-24 11월 실제 자료: ① 지난달부터 묵은 예약이 「플랫폼에 없음 · 번호 못 읽음」으로 나오던 것 = 불일치가 아니라 지난달 파일이 필요한 것(대조 못 함)
    //   ② 예약 총액은 맞고 달로 나눈 금액만 2원 안에서 다른 것 = 반올림(엔진은 박수로 똑같이 나눠 견줌) → 확인에서 빼고 수 · 금액은 알림에 보임
    const CK = c => E.findChannelDef(c) || c, rounds = [], prevs = [];
    rows.forEach((r, i) => {
      const is = r.issues || [];
      if (r.kind === "sheet" && (r.status === "PLAT_MISS" || r.status === "MANUAL")) {
        const pm = G.SettleJudge.prevFile({ ci: r.checkin, room: (r.rooms || []).join("·"), ch: CK(r.ch), M, parts: PARTS, chKey: CK });
        if (pm) { rows[i] = Object.assign({}, r, { status: "LACK", issues: [{ code: "LACK", lack: "prev", pm, msg: `지난달부터 묵은 예약으로 보입니다 → ${pm}에 체크인한 예약이 든 ${r.ch} 파일을 함께 올리거나 ${pm} 월 정산에서 확인합니다` }] }); prevs.push(rows[i]); }
      } else if (/^SPLIT/.test(r.status) && Math.abs(r.diff || 0) <= 2 && is.length && is.every(x => /균등 안분|기준 월 귀속과 다름/.test(x.msg || ""))) { rows[i] = Object.assign({}, r, { status: "OK", round: true }); rounds.push(rows[i]); }
    });
    // ②-2 숙박이 예약표 자료 없는 달에 걸친 예약(날짜 · 박수 말고 다른 까닭이 없을 때) → 「대조 못 함」(일일과 같은 함수 settle/judge.js edge)
    { const J = G.SettleJudge, PT = PARTS || (G.SettleCover ? G.SettleCover.partsOf(E) : []); if (J.edge && PT.length) rows.forEach((r, i) => { const is = r.issues || [];
      if (r.kind !== "unit" || r.cancelled || r.status !== "INFO" || !is.every(x => x.code === "LACK" || /^체크인 날짜 불일치 — |^시트 연박\(병합\) 표기는 /.test(x.msg || ""))) return;
      const c = r.cells || [], em = J.edge({ ci: r.checkin, co: r.checkout, cells: c.map(x => ({ d: x.d, n: x.span ? x.span.n : 1 })), S: r.Stot, P: r.P, tol: tol || 0, has: J.hasOf(PT, c.length && Number(c[0].room) >= 3000 ? "annex" : "main") });
      if (em) rows[i] = Object.assign({}, r, { status: "LACK", edge: em, issues: [{ code: "LACK", lack: "edge", msg: J.edgeWhy(em) }] }); }); }
    // ③ 돈은 맞고 예약번호만 틀린 꼴 → 「금액 차이 + 시트 누락」 두 줄 대신 「예약번호 고치기」 한 줄(settle/judge.js paired)
    { const J = G.SettleJudge, d4 = r => String(B ? B.disp(r.resNo || "") : r.resNo || "").replace(/[^A-Za-z0-9]/g, "").slice(-4), drop = new Set(), rmT = x => (Number(x) >= 3000 ? "신관 " + +String(x).slice(1) : String(x));
      rows.forEach((r, i) => { if (r.kind !== "unit" || r.status !== "AMT" || (r.rooms || []).length < 2 || (r.issues || []).some(x => /연박\(병합\) 표기/.test(x.msg || ""))) return;
        const by = {}; (r.cells || []).forEach(c => { by[c.room] = (by[c.room] || 0) + (Number(c.amt) || 0); }); const Y = rows.filter(y => y.status === "SHEET_MISS" && y.kind === "unit" && y.ch === r.ch && y.checkin === r.checkin && y.checkout === r.checkout && !drop.has(y));
        if (!Y.length || !J.paired(Object.values(by), [Number(r.P) || 0].concat(Y.map(y => Number(y.P) || 0)))) return; Y.forEach(y => drop.add(y));
        const C = (r.C_M || 0) + Y.reduce((s, y) => s + (y.C_M || 0), 0); rows[i] = Object.assign({}, r, { status: "NUM", C_M: C, diff: (r.S_M || 0) - C, issues: [{ code: "NUM", msg: J.numWhy(r.rooms.map(rmT), d4(r), Y.map(d4)) }] }); });
      if (drop.size) for (let i = rows.length - 1; i >= 0; i--) if (drop.has(rows[i])) rows.splice(i, 1); }
    // ④ 취소하고 다시 잡은 예약: 한 칸에 취소된 번호가 남음(일일 fixCells와 같은 규칙) → 두 줄 대신 번호만 고칠 한 줄
    { const l = x => "…" + String(B ? B.disp(x || "") : x || "").replace(/[^A-Za-z0-9]/g, "").slice(-4), nr = x => String(E.normRoom ? E.normRoom(x) : x);
      rows.slice().forEach(c => { if (c.kind !== "unit" || !c.cancelled || c.status !== "CANCEL" || !(c.cells || []).length || !(c.Stot > 0)) return; const rm = nr(c.cells[0].room);
        const y = rows.find(q => q !== c && q.kind === "unit" && !q.cancelled && q.ch === c.ch && q.checkin && q.checkout && c.cells.concat(q.cells || []).every(x => nr(x.room) === rm && x.d >= q.checkin && x.d < q.checkout) && Math.abs((q.Stot || 0) + c.Stot - q.P) <= Math.max(0.5, tol || 0)); if (!y) return;
        const S = (y.S_M || 0) + (c.S_M || 0), at = c.cells.map(x => +x.d.slice(5, 7) + "/" + +x.d.slice(8)).join(" · "), f = `메모 번호 ${l(c.resNo)} → ${l(y.resNo)}(${at} 칸)`;
        rows[rows.indexOf(y)] = Object.assign({}, y, { status: "NUM", rooms: [...new Set((y.rooms || []).concat(c.rooms || []))], cells: (y.cells || []).concat(c.cells), S_M: S, Stot: y.P, diff: S - (y.C_M || 0), fixTxt: f, issues: [{ code: "NUM", msg: `돈은 맞고 예약번호만 다릅니다 — 취소하고 다시 잡은 예약입니다. ${at} 칸 메모에 취소된 번호가 남아 있습니다 → ${f}` }] }); rows.splice(rows.indexOf(c), 1); }); }
    const nCmp = rows.filter(r => r.status !== "LACK").length;   // 실제로 대조한 예약
    const ch = {};
    // 2026-12-22 대표 결정 442: 같은 줄을 동으로도 나눔(계산은 그대로) — 동 = 예약표 첫 칸의 객실(3000번대 = 신관) · 없으면 플랫폼 파일 상품명 · 그래도 없으면 none(동 모름)
    const bldOf = r => { const c = (r.cells || []).length ? r.cells : (r.rooms || []).map(room => ({ d: "", room })), f = ((r.u && r.u.rows) || []).find(x => x.bld); return G.SettleBld.home(c, r.bld || (f && f.bld)) || "none"; };   // 일일 정산과 같은 함수(settle/bld.js)
    const chB = { main: {}, annex: {}, none: {} };
    rows.forEach(r => {
      const k = String(r.ch || "(채널 없음)").slice(0, 60);
      [ch, chB[bldOf(r)]].forEach(T => {
      const b = T[k] || (T[k] = { channel: k, sheet_total: 0, platform_total: 0, n_all: 0, n_ok: 0, n_mismatch: 0, n_missing: 0, n_dup: 0, n_lack: 0 });
      b.n_all++;
      // 플랫폼 파일에서 온 예약은 대조 못 했어도 금액을 넣는다(카드 합계 = 표 합계, C15). 예약표에만 있는 자료 부족은 엔진 합계(sheetCmp)에도 없음
      if (r.kind === "unit" || r.status !== "LACK") { b.sheet_total += r.S_M || 0; b.platform_total += r.C_M || 0; }
      if (r.status === "LACK") { b.n_missing++; b.n_lack++; return; }
      if (r.status === "OK") b.n_ok++;
      else if (r.status === "SET_DUP") b.n_dup++;
      else if (r.status === "SHEET_MISS" || r.status === "PLAT_MISS") b.n_missing++;
      else b.n_mismatch++;
      });
    });
    const channels = Object.keys(ch).sort().map(k => Object.assign(ch[k], { diff: ch[k].sheet_total - ch[k].platform_total }));
    // 예외 목록: 정상 · 자료 부족 이외(자료 부족은 채널 묶음으로 따로). 이름 · 결제 칸은 옮기지 않는다
    // 부킹 · 익스피디아 = 실제 요율(대표 결정 517, settle/plat-defs.js — 일일과 같은 함수). 요율과 안 맞는 예약에는 메모 금액 · 총지불금과는 맞는지 한마디
    const PD = G.SettlePlatDefs, rateNote = r => (PD && (r.status === "AMT" || r.status === "SPLIT_ERR") && r.resNo ? PD.rateNote(r.ch, r.resNo, tol, { rooms: r.rooms, ci: r.checkin, co: r.checkout }) : ""), tidy = x => (PD ? PD.tidy(x) : x);
    const s4 = x => s4.full(x).slice(-4); s4.full = x => String(B ? B.disp(x || "") : x || "").replace(/[^A-Za-z0-9]/g, ""); const sf = r => (G.SettleJudge.softMonth ? G.SettleJudge.softMonth(r, s4) : null);
    const problems = rows.filter(r => r.status !== "OK" && r.status !== "LACK").map(r => ({
      soft: !!sf(r), fix: (sf(r) || {}).fix || "",
      status: r.status, label: r.status === "NUM" ? "예약번호 고치기" : L[r.status] || r.status, ch: r.ch || "", bld: bldOf(r) === "none" ? "" : bldOf(r), resNo: B ? B.disp(r.resNo || "") : (r.resNo || ""), rooms: (r.rooms || []).join("·"),
      checkin: r.checkin || "", checkout: r.checkout || "", sheet: r.S_M || 0, plat: r.C_M || 0, diff: r.diff || 0, boundary: !!r.boundary,
      why: maskLong((B ? B.clean : String)([rateNote(r)].concat((r.issues || []).map(i => tidy(i.msg))).filter(Boolean).join(" · ")))
    }));
    // 결정 477: 대조 방법이 없는 플랫폼은 「자료 부족」이 아니라 직접 확인(settle/direct.js) — 파일을 올려도 풀리지 않으므로
    const nm = c => !!(G.SettleDirect && G.SettleDirect.noMethod(E.findChannelDef(c) || c));
    const lack = (m.lackGroups || []).filter(g => !nm(g.ch)).map(g => ({ ch: g.ch, kind: g.kind, n: g.n, amt: g.amt, from: g.minIn, to: g.maxIn }));
    // 대조하지 못한 예약 하나하나(C15 — 펼쳤을 때 빈칸이 되지 않게). kind: nofile 파일 없음 / range 파일 기간 밖 / after 파일 받은 뒤 예약 / sheet 예약표 자료 없음
    const lacks = rows.filter(r => r.status === "LACK" && !nm(r.ch)).map(r => { const is = (r.issues || []).find(i => i.code === "LACK") || {}, b = bldOf(r);
      return { ch: r.ch || "", bld: b === "none" ? "" : b, kind: r.edge ? "edge" : r.kind === "unit" ? "sheet" : is.lack || "nofile", edgeM: r.edge || "", pm: r.edge ? "" : is.pm || (r.checkin && r.checkin.slice(0, 7) < M ? +r.checkin.slice(5, 7) + "월" : ""), unit: r.kind === "unit", resNo: B ? B.disp(r.resNo || "") : (r.resNo || ""), rooms: (r.rooms || []).join("·"), checkin: r.checkin || "", checkout: r.checkout || "",
        sheet: r.S_M || 0, plat: r.C_M || 0, why: r.blank ? `연동 자료에 ${+M.slice(5, 7)}월 예약표 칸이 없습니다` : maskLong((B ? B.clean : String)(is.msg || "")) }; });
    prevs.forEach(r => { const g = lack.find(x => x.ch === r.ch && x.kind === "prev"); if (g) { g.n++; g.amt += r.S_M || 0; } else lack.push({ ch: r.ch || "", kind: "prev", n: 1, amt: r.S_M || 0, from: r.checkin, to: r.checkin }); });
    // 엔진은 자료 없는 달에 걸친 예약을 「예약표 자료 없음」 묶음에 세므로 그 수를 빼고 따로 묶는다
    lacks.filter(x => x.kind === "edge").forEach(x => { const s = lack.find(g => g.ch === x.ch && g.kind === "sheet"); if (s && !--s.n) lack.splice(lack.indexOf(s), 1); let g = lack.find(y => y.ch === x.ch && y.kind === "edge"); if (!g) lack.push(g = { ch: x.ch, kind: "edge", n: 0, amt: 0, from: x.checkin, to: x.checkin, m: x.edgeM }); g.n++; g.amt += x.plat; if (x.checkin < g.from) g.from = x.checkin; if (x.checkin > g.to) g.to = x.checkin; });
    rows.filter(r => r.blank).forEach(r => { let g = lack.find(x => x.ch === r.ch && x.kind === "sheet"); if (!g) lack.push(g = { ch: r.ch, kind: "sheet", n: 0, amt: 0, from: r.checkin, to: r.checkin }); g.n++; if (r.checkin < g.from) g.from = r.checkin; if (r.checkin > g.to) g.to = r.checkin; });
    lack.forEach(g => { if (g.kind === "sheet") g.amt = lacks.filter(x => x.kind === "sheet" && x.ch === g.ch).reduce((a, x) => a + x.plat, 0); });   // 예약표 자료가 없는 예약의 금액 = 플랫폼 파일 금액
    // C8 · C12(settle/cover.js): 표의 「예약표」(그 달 밤 금액 전체)와 엔진이 대조한 금액의 차이 풀이 · 대조 못 한 예약표 예약
    const CV = PARTS && G.SettleCover ? G.SettleCover.month({ parts: PARTS, M, chKey: c => E.findChannelDef(c) || c, fileChs: FCH, rows: rows.map(r => Object.assign({ bldOf: bldOf(r) }, r)) }) : { miss: [], items: [], moves: [], noch: [] };
    // 공통 판정(settle/judge.js): 올린 파일의 이 달 예약 = 대조 + 못 함
    const U = rows.filter(r => r.kind === "unit"), lines = { n: U.length, no: U.filter(r => r.status === "LACK").length }; Object.assign(lines, INF); if (PARTS) lines.noBld = G.SettleSync.noBld(PARTS, [M]);   // 예약표 파일도(신관 탭이 없는 파일, N9)
     lines.ok = lines.n - lines.no;
    const prevS = prevs.reduce((a, r) => a + (r.S_M || 0), 0), dif = T.diff - prevS, rdA = rounds.reduce((a, r) => a + Math.abs(r.diff || 0), 0), s2 = m.s2 || !!rounds.length && !rows.some(r => /^SPLIT/.test(r.status));
    const s3x = Object.assign({}, m.stage3, { lackOk: (m.stage3.lackOk && !prevs.length) || !lacks.length, diffOk: prevs.length || rounds.length ? Math.abs(dif) <= T.tolTotal + rdA : m.stage3.diffOk }), engOk = m.s1 && s2 && s3x.diffOk && s3x.identityOk && s3x.bookOk !== false && s3x.settleOk !== false && s3x.lackOk;   // 엔진 판정과 같은 식, 자료 부족에서 직접 확인할 플랫폼만 뺌
    // 한 판정(N3 · N7): 월 대조 + 같은 파일의 일일 대조(이 달 날짜). 일일에서만 다른 예약도 이 달 불일치로 센다
    const J = G.SettleJudge, D = DAY && !DAY.outRange && DAY.range ? DAY : null, l4 = no => String(no || "").replace(/[^A-Za-z0-9]/g, "").slice(-4);
    if (D && J.twin) D.problems.filter(q => q.soft && q.rno).forEach(q => { const i = problems.findIndex(p => p.status === "PLAT_MISS" && J.twin(q, p)), j = problems.findIndex(p => p.status === "SHEET_MISS" && p.checkin === q.date && l4(p.resNo) === l4(q.resNo)); if (i < 0 || j < 0 || Math.abs(problems[i].sheet - problems[j].plat) >= 1) return;
      const a = problems[i], b = problems[j], k = E.findChannelDef(b.ch) || b.ch; problems[j] = Object.assign({}, b, { status: "NUM", label: "예약번호 고치기", bld: a.bld || b.bld, rooms: a.rooms, sheet: a.sheet, diff: 0, soft: true, fix: q.fix, why: maskLong(q.reason) }); problems.splice(i, 1);
      [channels, chB[a.bld || "none"]].forEach(T => { const c = (Array.isArray(T) ? T : Object.values(T || {})).find(y => (E.findChannelDef(y.channel) || y.channel) === k); if (c && c.n_missing > 1) { c.n_missing -= 2; c.n_mismatch++; } }); });
    if (D && D.wings) { G.SettleWings.month(problems, D.problems); }
    if (D && J.same) D.problems.filter(p => p.date.slice(0, 7) === M).forEach(p => { const k = G.SettleDaily.pk(p);
      if (problems.some(q => J.same({ d: q.checkin, room: q.rooms.split("·").map(x => (Number(x) >= 3000 ? "신관 " + (+String(x).slice(1)) : x)).join(" · "), l4: l4(q.resNo) }, k))) return;
      problems.push({ status: "DAY", dst: p.status, label: p.wname ? p.status : "일일 대조에서 다름", wings: !!p.wings, three: p.three, ch: p.channel || "", bld: p.bld || "", resNo: p.resNo, rooms: String(p.room || "").replace(/\s*[·,]\s*/g, "·"), checkin: p.date, checkout: "", sheet: p.sheetAmount || 0, plat: p.platformAmount || 0, diff: 0, boundary: false, soft: !!p.soft, fix: p.fix || "", why: maskLong(p.reason) });
      [channels, chB[p.bld || "none"]].forEach(T => { const c = Array.isArray(T) ? T.find(y => (E.findChannelDef(y.channel) || y.channel) === p.chKey) : T && Object.values(T).find(y => (E.findChannelDef(y.channel) || y.channel) === p.chKey); if (c) { c.n_mismatch++; if (c.n_ok) c.n_ok--; } }); });
    const more = [], UN = PARTS && G.SettleLedger ? G.SettleLedger.unsorted(PARTS, x => x.slice(0, 7) === M, "all", "night") : { n: 0 }, w0 = n => Math.round(n).toLocaleString("ko-KR") + "원";
    if (UN.t) more.push({ t: `글자로 적힌 금액 ${UN.t}칸`, fix: "예약표 칸을 숫자로 고치기" });
    if (UN.n) more.push({ t: `구분 없는 금액 ${UN.n}칸 ${w0(UN.a)}`, fix: "예약표 칸에 플랫폼 색이나 메모 넣기" });
    if (CV.noch.length) more.push({ t: `채널 모름 ${CV.noch.length}건 ${w0(CV.noch.reduce((a, x) => a + x.amt, 0))}`, fix: "예약표 메모에 플랫폼 · 예약번호 적기" });
    const edges = lacks.filter(x => x.kind === "edge"), oth = lacks.filter(x => x.kind !== "edge"); [...new Set(edges.map(x => x.edgeM))].forEach(m => more.push({ t: `대조 못 한 예약 ${edges.filter(x => x.edgeM === m).length}건(${m} 예약표 자료 없음)`, fix: `${m} 예약표가 들어온 뒤 다시 대조하기` }));
    if (blank) more.push({ t: `연동 자료에 ${+M.slice(5, 7)}월 예약표 칸이 없습니다`, fix: "그 달 예약표 파일을 함께 올리기" });
    else if (oth.some(x => x.pm)) {   // 지난달부터 묵은 예약은 까닭을 따로(「자료 없음」과 섞지 않음)
      const by = {}; oth.forEach(x => { by[x.pm] = (by[x.pm] || 0) + 1; }); Object.keys(by).filter(Boolean).forEach(m => more.push({ t: `${m} 체크인 예약 ${by[m]}건`, fix: `${m} 플랫폼 파일을 함께 올리면 확인됨` }));
      if (by[""]) more.push({ t: `자료가 없어 대조 못 한 예약 ${by[""]}건`, fix: "빠진 플랫폼 파일을 함께 올리기" }); }
    else if (oth.length) more.push({ t: `자료가 없어 대조 못 한 예약 ${oth.length}건`, fix: oth.every(x => x.kind === "prev") ? "지난달 체크인이 든 플랫폼 파일을 함께 올리기" : oth.every(x => x.kind === "range" || x.kind === "after") ? "그 날짜까지 든 플랫폼 파일로 다시 올리기" : "빠진 플랫폼 파일을 함께 올리기" });
    if (!s2) more.push({ t: "월 경계(두 달에 걸친 예약) 분할을 확인해야 합니다", fix: "두 달에 나눠 적은 금액 확인하기" });
    if (!s3x.diffOk && !blank) more.push({ t: "합계 차액이 허용차보다 큽니다", fix: "플랫폼 줄 아래 차이 풀이 보기" });
    if (!s3x.identityOk) more.push({ t: "합계 역검산이 맞지 않습니다", fix: "플랫폼 줄 아래 차이 풀이 보기" });
    if (s3x.bookOk === false) more.push({ t: "예약표 월 집계 칸과 날짜 칸 합이 다릅니다", fix: "예약표 월 집계 칸의 수식 확인하기" });
    if (!engOk && !more.length && !problems.length) more.push({ t: "월 대조 3단계 중 통과하지 못한 것이 있습니다", fix: "플랫폼 줄 아래 차이 풀이 보기" });
    if (D && D.wings) more.push(...D.wings.more);
    const JV = J.verdict ? J.verdict({ problems: problems.length, compared: nCmp, lines, miss: CV.miss.length, more, days: D ? G.SettleDaily.daysOf(D).filter(s => s.d.slice(0, 7) === M && s.cover) : [] }) : null;
    const verdict = (JV ? JV.k === "ok" : engOk && J.status(Object.assign({ problems: problems.length, compared: nCmp }, lines, { miss: CV.miss.length })) === "정상 완료") ? "ok" : "bad";
    return {
      wings: D && D.wings ? Object.assign({}, D.wings, { early: D.wings.early.filter(x => x.d.slice(0, 7) === M || x.out.slice(0, 7) === M) }) : null,
      rates: PD ? PD.rateSum((L => x => L.has(E.normKey(x.resNoFull || x.resNo)))(new Set(U.map(r => E.normKey(r.resNo))))) : null,
      M, verdict, J: JV, uns: UN, s1: blank ? !problems.length : m.s1 || !problems.length, s2, rounds: rounds.map(r => ({ ch: r.ch, v: r.diff || 0 })), s3: blank ? Object.assign({}, m.stage3, { diffOk: true, lackOk: false }) : s3x, nCmp, blank, lines, lacks, miss: CV.miss, items: CV.items, moves: CV.moves, book: PARTS,
      totals: { sheet: T.sheetCmp - prevS, platform: T.platC, diff: dif, sheetAll: T.sheetAllM, tol: T.tolTotal, coverPct: T.coverPct, book: T.book ? { formula: T.book.formula, gap: T.book.gap } : null, identityGap: T.identityGap },
      channels, problems, lack, nRows: rows.length,
      channelsB: Object.fromEntries(Object.entries(chB).map(([b, T]) => [b, Object.keys(T).sort().map(k => Object.assign(T[k], { diff: T[k].sheet_total - T[k].platform_total }))])),
      status: verdict === "ok" ? "정상 완료" : (problems.length ? "불일치 있음" : "확인 대기"),
      engine_ver: ENGINE_VER
    };
  }

  G.SettleMonth = { load, raw, month, isSheet, maskLong, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
