/* 월 정산 계산 묶음 — 정산 재설계 ⑦ (docs/정산엔진-재설계.md 4-9)
   - 계산은 엔진(js/settle/recon.js의 loadSheet · addPlatform · runMonth = na/ "월 매출 정산" mmRun을 글자 그대로 옮긴 것)만 쓴다.
   - 여기서는 엔진 결과를 화면용으로 나눈다: 판정(정상 완료 / 확인 필요), 큰 숫자 셋(예약표 · 플랫폼 · 차액), 채널별 합계, 예외 목록, 자료 부족(파일 없는 채널).
   - 손님 이름 · 연락처 · 결제 정보는 결과에 옮기지 않는다(엔진 안 메모리에만 잠깐). 예약번호는 화면에서만, 저장은 하지 않는다.
   - 지급 내역(통장 · 플랫폼 지급 명세, na/에서도 선택)은 이번 판에 없다. */
(function (G) {
  "use strict";
  const ENGINE_VER = "recon-20261206";
  const R = () => G.OPS.Settle.recon;
  const YEAR_SHEET = /^\d{4}(\([^)]*\))?$/;
  function isSheet(bytes) { try { return G.XLSX.read(bytes, { type: "array", bookSheets: true }).SheetNames.some(n => YEAR_SHEET.test(String(n).trim())); } catch (e) { return false; } }
  const maskLong = s => String(s || "").replace(/\d[\d\- ]{7,}\d/g, m => { const d = m.replace(/\D/g, ""); return d.length >= 9 ? "…" + d.slice(-4) : m; });

  // 파일 읽기(엔진) — files: [{name, bytes, sha256}]
  // sync(결정 270): { parts, salt } = 예약표 연동 자료(settle/sheet-mode.js fetch). 있으면 예약표 파일 없이 계산(파일을 함께 올리면 파일이 우선 — 예비)
  let B = null, HAVE = null, PARTS = null, FCH = [], INF = {};   // INF = 올린 파일 전체의 받은 · 읽은 · 못 읽은 줄
  //   // HAVE = 연동 자료에 칸이 있는 달(재검수 ③), 예약표 파일이면 null
  function load(files, sync, picks) {
    B = null; HAVE = null; PARTS = null; FCH = []; INF = {};
    const E = R(), out = { files: [], errors: [], months: [] };
    const sheets = [], plats = [];
    files.forEach(f => {
      const info = { name: f.name, sha256: f.sha256, kind: null, rows: 0, total: null, channel: null, msg: "" };
      out.files.push(info);
      let enc = false; try { enc = !!E.isEncryptedOfficeFile(f.bytes); } catch (e) {}
      if (enc) { info.kind = "locked"; info.msg = "비밀번호가 걸린 파일 — 비밀번호를 푼 파일로 다시 올려 주세요"; return; }
      if (isSheet(f.bytes)) { info.kind = "sheet"; sheets.push([f, info]); } else {
        const pr = G.SettleInfile ? G.SettleInfile.pre(f.bytes) : null; if (pr) { Object.assign(info, pr); if (pr.kind === "bad") out.errors.push(info.name + ": " + info.msg); return; }   // 재검수 ③ C19 · C23
        info.kind = "platform"; plats.push([f, info]); }
    });
    const useSync = !sheets.length && !!(sync && sync.parts && sync.parts.length && sync.salt);
    if (!sheets.length && !useSync) out.errors.push("예약표 파일이 없습니다 — 예약표 연동 자료가 없어 구글 시트 예약표(연도 이름 시트가 있는 파일)를 함께 올려 주세요.");
    if (sheets.length > 1) out.errors.push("예약표 파일이 " + sheets.length + "개입니다 — 가장 최근 예약표 1개만 올려 주세요.");
    if (!plats.length && out.files.some(f => f.kind === "nomethod")) out.errors.push("대조할 수 있는 플랫폼 파일이 없습니다 — 에어비앤비는 대조 방법이 없습니다. 다른 플랫폼 파일을 함께 올려 주세요.");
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
      const a = E.addPlatform(f.bytes, f.name), e = E.state().platformFilesData.slice(-1)[0];
      if (a.alerts.length || !a.entry) { info.kind = "bad"; info.msg = maskLong(a.alerts.join(" ")) || "읽지 못했습니다"; out.errors.push(info.name + ": " + info.msg); return; }
      if (!a.entry.channel) { info.kind = "bad"; info.msg = "어느 플랫폼 파일인지 알아보지 못했습니다 — 플랫폼 사이트에서 받은 원본 파일인지 확인해 주세요"; out.errors.push(info.name + ": " + info.msg); return; }
      info.channel = a.entry.channel; info.rows = a.entry.rows; info.inf = G.SettleInfile ? G.SettleInfile.check(E, e, picks && picks.say) : null;
      if (info.inf && info.inf.noAmt) { info.kind = "bad"; info.msg = "금액 칸(" + info.inf.noAmt + ")을 찾지 못했습니다 — 플랫폼에서 받은 원본 파일로 다시 올려 주세요"; out.errors.push(info.name + ": " + info.msg); return; }   // C20
      (e && e.rows || []).forEach(r => { const m = String(r.checkin || "").slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) months[m] = (months[m] || 0) + 1; });
    });
    if (out.errors.length) return out;
    // 재검수 ③ C3: 같은 예약이 파일마다 다르면 사람이 고를 때까지 계산하지 않는다
    { const p = G.SettleFilePick && plats.length > 1 ? G.SettleFilePick.apply(E, plats.map(x => Object.assign(x[1], { at: x[0].at })), picks) : null; if (p && p.ask) { out.ask = p.ask; return out; } if (p) out.pick = p; }
    // 연동 자료: 플랫폼 파일을 읽은 뒤(대신 메모가 플랫폼 값으로 만들어짐) 엔진 입력을 넣는다 — settle/sheet-sync.js
    if (useSync) { B = G.SettleSync.apply(E, sync.parts, sync.salt, G); out.syncStats = B.stats; HAVE = G.SettleSync.monthsOf(sync.parts); PARTS = sync.parts; }
    else if (G.SettleCover) { const p = G.SettleCover.partsOf(E); PARTS = p.length ? p : null; }
    INF = G.SettleInfile ? G.SettleInfile.sum(out.files) : {};
    FCH = out.files.filter(f => f.kind === "platform" && f.channel).map(f => E.findChannelDef(f.channel) || f.channel);
    E.setInputs({ mmSettleFiles: [] });      // 지급 내역은 이번 판에 없음
    out.months = Object.keys(months).sort();
    out.monthCount = months;
    return out;
  }

  // 한 달 계산(엔진 runMonth) → 화면용
  function month(M, tol) {
    const E = R(), m = E.runMonth(M, tol || 0), T = m.T, L = E.MM_LABEL;
    // 재검수 ③(Ops 11기): 그 달 연동 자료에 칸이 하나도 없으면 「플랫폼에만 있음」은 틀린 예약이 아니라 자료 부족(대조하지 못함)이다
    const blank = !!HAVE && !HAVE.includes(M), rows = blank ? m.rows.map(r => (r.status === "SHEET_MISS" ? Object.assign({}, r, { status: "LACK", blank: true }) : r)) : m.rows;
    const nCmp = rows.filter(r => r.status !== "LACK").length;   // 실제로 대조한 예약
    const ch = {};
    // 2026-12-22 대표 결정 442: 같은 줄을 동으로도 나눔(계산은 그대로) — 동 = 예약표 객실(3000번대 = 신관) · 없으면 엔진 r.bld · 그래도 없으면 none(동 모름)
    const bldOf = r => { const rm = (r.rooms || []).find(x => x !== null && x !== undefined && x !== ""); if (rm !== undefined) { const n = parseInt(String(rm).replace(/[^0-9]/g, ""), 10); if (!isNaN(n)) return n >= 3000 ? "annex" : "main"; } return r.bld === "main" || r.bld === "annex" ? r.bld : "none"; };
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
    // ③(2026-12-22 독립 검수 · Ops 11기 = 가 — 계산 기준은 그대로, 대표 질문 458 답 전): 월 대조는 파일 수수료 기준이라, 일일 정산(부킹 · 익스피디아 = 예약표 메모
    //   「결제 − 계좌이체」 실제 수수료 기준, 엔진 cmCompare)과 같은 예약이 다르게 보일 수 있다 → 금액 차이 줄에 "그 기준으로는 맞음/다름" 한 줄(엔진 cmPayOf를 부르기만)
    const st = E.state(), nk = E.normKey, memoNote = r => {
      if (r.status !== "AMT" || (r.ch !== "부킹닷컴" && r.ch !== "익스피디아") || !r.resNo) return "";
      const k = nk(r.resNo), fd = d => (d && d.toISOString ? d.toISOString().slice(0, 10) : String(d || "").slice(0, 10));
      // 시트 쪽 = 칸(sheetCells — 파일 · 연동 방식 모두 있음, 월 대조가 쓰는 것). 연동 방식은 sheetRows가 비어 있어 칸으로 찾는다(검수 재검토)
      const cells = (st.sheetCells && st.sheetCells.length ? st.sheetCells : st.sheetRows) || [], memo = g => g.rawComment || g.comment || "";
      let gs = cells.filter(g => g.reservationNo && nk(g.reservationNo) === k);
      // 번호로 못 찾으면(오기입 · 뒤섞인 값): 같은 방 · 숙박 기간 · 같은 플랫폼 칸 — 엔진 월 대조가 이미 이 칸들을 이 예약에 붙였음
      if (!gs.length && r.rooms && r.rooms.length && r.checkin) { const nr = x => String(E.normRoom ? E.normRoom(x) : x), rs = r.rooms.map(nr), co = r.checkout || r.checkin;
        gs = cells.filter(g => rs.includes(nr(g.room)) && fd(g.date) >= r.checkin && (fd(g.date) < co || fd(g.date) === r.checkin) && (E.findChannelDef(g.channel) || g.channel) === r.ch); }
      if (!gs.length) return "";
      let cm = null; for (const g of gs) { cm = E.cmPayOf(memo(g), r.ch); if (cm) break; } if (!cm) return "";
      let raw = 0; (st.platformFilesData || []).forEach(e => { if (e.channelType === r.ch) (e.rows || []).forEach(x => { if (!x.cancelled && (nk(x.resNo) === k || nk(x.resNoFull) === k)) raw += Number(x.rawAmount) || 0; }); });
      const net = cm.f !== null && raw ? Math.round(raw) - cm.f : cm.n, sh = gs.reduce((a, g) => a + (Number(g.amount) || 0), 0);
      if (net === null || net === undefined) return "";
      return Math.abs(sh - net) <= Math.max(1, tol || 0) ? "일일 정산은 메모 계좌이체(실제 수수료) 기준 — 그 기준으로는 맞음" : `일일 정산은 메모 계좌이체(실제 수수료) 기준 — 그 기준으로도 다름(시트 ${Math.round(sh).toLocaleString("ko-KR")}원 ↔ 메모 지불금 ${Math.round(net).toLocaleString("ko-KR")}원)`;
    };
    const problems = rows.filter(r => r.status !== "OK" && r.status !== "LACK").map(r => ({
      status: r.status, label: L[r.status] || r.status, ch: r.ch || "", bld: bldOf(r) === "none" ? "" : bldOf(r), resNo: B ? B.disp(r.resNo || "") : (r.resNo || ""), rooms: (r.rooms || []).join("·"),
      checkin: r.checkin || "", checkout: r.checkout || "", sheet: r.S_M || 0, plat: r.C_M || 0, diff: r.diff || 0, boundary: !!r.boundary,
      why: maskLong((B ? B.clean : String)((r.issues || []).map(i => i.msg).filter(Boolean).concat(memoNote(r) || []).join(" · ")))
    }));
    // 결정 477: 대조 방법이 없는 플랫폼은 「자료 부족」이 아니라 직접 확인(settle/direct.js) — 파일을 올려도 풀리지 않으므로
    const nm = c => !!(G.SettleDirect && G.SettleDirect.noMethod(E.findChannelDef(c) || c));
    const lack = (m.lackGroups || []).filter(g => !nm(g.ch)).map(g => ({ ch: g.ch, kind: g.kind, n: g.n, amt: g.amt, from: g.minIn, to: g.maxIn }));
    // 대조하지 못한 예약 하나하나(C15 — 펼쳤을 때 빈칸이 되지 않게). kind: nofile 파일 없음 / range 파일 기간 밖 / after 파일 받은 뒤 예약 / sheet 예약표 자료 없음
    const lacks = rows.filter(r => r.status === "LACK" && !nm(r.ch)).map(r => { const is = (r.issues || []).find(i => i.code === "LACK") || {}, b = bldOf(r);
      return { ch: r.ch || "", bld: b === "none" ? "" : b, kind: r.kind === "unit" ? "sheet" : is.lack || "nofile", unit: r.kind === "unit", resNo: B ? B.disp(r.resNo || "") : (r.resNo || ""), rooms: (r.rooms || []).join("·"), checkin: r.checkin || "", checkout: r.checkout || "",
        sheet: r.S_M || 0, plat: r.C_M || 0, why: r.blank ? `연동 자료에 ${+M.slice(5, 7)}월 예약표 칸이 없습니다` : maskLong((B ? B.clean : String)(is.msg || "")) }; });
    rows.filter(r => r.blank).forEach(r => { let g = lack.find(x => x.ch === r.ch && x.kind === "sheet"); if (!g) lack.push(g = { ch: r.ch, kind: "sheet", n: 0, amt: 0, from: r.checkin, to: r.checkin }); g.n++; if (r.checkin < g.from) g.from = r.checkin; if (r.checkin > g.to) g.to = r.checkin; });
    lack.forEach(g => { if (g.kind === "sheet") g.amt = lacks.filter(x => x.kind === "sheet" && x.ch === g.ch).reduce((a, x) => a + x.plat, 0); });   // 예약표 자료가 없는 예약의 금액 = 플랫폼 파일 금액
    // C8 · C12(settle/cover.js): 표의 「예약표」(그 달 밤 금액 전체)와 엔진이 대조한 금액의 차이 풀이 · 대조 못 한 예약표 예약
    const CV = PARTS && G.SettleCover ? G.SettleCover.month({ parts: PARTS, M, chKey: c => E.findChannelDef(c) || c, fileChs: FCH, rows: rows.map(r => Object.assign({ bldOf: bldOf(r) }, r)) }) : { miss: [], items: [], moves: [] };
    // 공통 판정(settle/judge.js): 올린 파일의 이 달 예약 = 대조 + 못 함
    const U = rows.filter(r => r.kind === "unit"), lines = { n: U.length, no: U.filter(r => r.status === "LACK").length }; Object.assign(lines, INF); if (HAVE) lines.noBld = G.SettleSync.noBld(PARTS, [M]); lines.ok = lines.n - lines.no;
    const s3x = Object.assign({}, m.stage3, { lackOk: m.stage3.lackOk || !lacks.length }), engOk = m.s1 && m.s2 && s3x.diffOk && s3x.identityOk && s3x.bookOk !== false && s3x.settleOk !== false && s3x.lackOk;   // 엔진 판정과 같은 식, 자료 부족에서 직접 확인할 플랫폼만 뺌
    const verdict = engOk && G.SettleJudge.status(Object.assign({ problems: problems.length, compared: nCmp }, lines, { miss: CV.miss.length })) === "정상 완료" ? "ok" : "bad";
    return {
      M, verdict, s1: blank ? !problems.length : m.s1, s2: m.s2, s3: blank ? Object.assign({}, m.stage3, { diffOk: true, lackOk: false }) : s3x, nCmp, blank, lines, lacks, miss: CV.miss, items: CV.items, moves: CV.moves, book: PARTS,
      totals: { sheet: T.sheetCmp, platform: T.platC, diff: T.diff, sheetAll: T.sheetAllM, tol: T.tolTotal, coverPct: T.coverPct, book: T.book ? { formula: T.book.formula, gap: T.book.gap } : null, identityGap: T.identityGap },
      channels, problems, lack, nRows: rows.length,
      channelsB: Object.fromEntries(Object.entries(chB).map(([b, T]) => [b, Object.keys(T).sort().map(k => Object.assign(T[k], { diff: T[k].sheet_total - T[k].platform_total }))])),
      status: verdict === "ok" ? "정상 완료" : (problems.length ? "불일치 있음" : "확인 대기"),
      engine_ver: ENGINE_VER
    };
  }

  G.SettleMonth = { load, month, isSheet, maskLong, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
