/* DB 변환 계산 묶음 — 정산 재설계 ⑧ (docs/정산엔진-재설계.md 4-10)
   - 읽기 · 변환은 엔진(js/settle/sdb.js = na/ "서초 DB 변환" SDB를 글자 그대로 옮긴 것)만 쓴다.
   - 결과(예약자 성함 · 연락처가 든 16열 행)는 **내려받기 파일 · 행 복사에만** 나간다(대표 결정 4 "연락처 칸 = 내려받기 파일에만").
     화면에는 건수 · 확인 필요(동 · 윙스 객실 · 체크인 · 예약번호 뒤 4자리 · 내용)만 보이고, 이 기기 · 서버에는 이름 · 연락처를 저장하지 않는다.
   - 안전장치(엔진 밖에서 한 번 더): 연락처 칸에 카드번호처럼 보이는 13자리 이상 숫자가 있으면 비우고 확인 필요로 돌린다(엔진도 카드번호 줄은 뺀다). */
(function (G) {
  "use strict";
  const ENGINE_VER = "sdb-20261206";
  const D = () => G.OPS.Settle.sdb;
  const BN = { main: "본관", annex: "신관" };
  const last4 = v => { const s = String(v || "").replace(/[^A-Za-z0-9]/g, ""); return s ? "…" + s.slice(-4) : ""; };
  // 날짜(2026-11-04)는 가리지 않는다 — 「2026-11-04 2박」이 긴 숫자로 보여 「…1042박」이 되던 것(2026-12-24)
  const maskLong = s => { const keep = []; return String(s || "").replace(/(^|[^\d-])(20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?![\d-])/g, (m, a, d) => a + "\u0001" + String.fromCharCode(0xE000 + keep.push(d) - 1) + "\u0001")
    .replace(/\d[\d\- ]{7,}\d/g, m => { const d = m.replace(/\D/g, ""); return d.length >= 9 ? "…" + d.slice(-4) : m; }).replace(/\u0001(.)\u0001/g, (m, c) => keep[c.charCodeAt(0) - 0xE000]); };

  // 어떤 파일인지: 윙스 전체 고객 목록 / 예약표(본관 · 신관 연도 시트) / 모름
  function kindOf(bytes) {
    const X = G.XLSX;
    let names = [];
    try { names = X.read(bytes, { type: "array", bookSheets: true }).SheetNames; } catch (e) { return { kind: "bad" }; }
    const nm = D().pickSheet({ SheetNames: names }, "본관"), na = D().pickSheet({ SheetNames: names }, "신관");
    if (nm && na) return { kind: "sheet", nm, na };
    try { const wb = X.read(bytes, { type: "array" }), w = D().readWings(wb); if (!w.error) { const R = G.SettleDbRecon; w.ota = R ? R.addOta(w.rows, wb, X) : { has: false, n: 0 }; return { kind: "wings", w }; } return { kind: "bad", msg: w.error }; } catch (e) { return { kind: "bad" }; }   // 2026-12-22: 「OTA번호」 칸도(db-recon addOta)
  }
  // [2026-12-22 재검수 C6] 윙스 파일 여러 개 = 합쳐서 하나로(예전에는 마지막 파일만 남고 앞 파일이 조용히 사라짐). list = [{ name, w: readWings 결과 }]
  //   같은 예약번호가 두 파일에 있으면: 줄이 모두 같음 = 한 번만(dup) / 하나라도 다름 = 어느 쪽이 맞는지 모르므로 clash로 돌려주고 화면이 멈춘다.
  //   돌려줌 = { w, dup: [파일마다 겹친 줄 수], clash: [{ dong, no, ci, what, a, b }] } — 이름 · 금액 값은 clash에 넣지 않는다
  const CMP = [["status", "상태"], ["dong", "객실"], ["room", "객실"], ["ci", "입실일"], ["co", "퇴실일"], ["name", "고객명"], ["amount", "금액"], ["partner", "거래처"], ["guests", "인원"], ["type", "객실타입"], ["nation", "국적"], ["booked", "예약일자"], ["ota", "OTA번호"]];
  function mergeWings(list) {
    if (list.length === 1) return { w: list[0].w, dup: [0], clash: [] };
    const seen = new Map(), rows = [], dup = [], clash = [], sig = w => CMP.map(([k]) => String(w[k] == null ? "" : w[k])).join("\t");
    list.forEach(({ name, w }) => {
      const by = new Map(); w.rows.forEach(x => { const k = keyOf(x.resNo) || String(x.resNo); if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
      let d = 0;
      by.forEach((mine, k) => {
        const old = seen.get(k); if (!old) { seen.set(k, { name, rows: mine }); return; }
        const A = old.rows.map(sig).sort(), B = mine.map(sig).sort();
        if (A.join("\n") === B.join("\n")) { d += mine.length; mine.forEach(x => { x.dupOut = true; }); return; }
        const q = mine[0], what = old.rows.length !== mine.length ? ["줄 수"] : [...new Set(CMP.filter(([f]) => old.rows.map(x => String(x[f])).sort().join("\t") !== mine.map(x => String(x[f])).sort().join("\t")).map(x => x[1]))];
        clash.push({ dong: q.dong, no: q.room, ci: q.ci, what: (what.length ? what : ["줄 짝"]).join(" · "), a: old.name, b: name });
      });
      w.rows.forEach(x => { if (!x.dupOut) rows.push(x); else delete x.dupOut; }); dup.push(d);
    });
    rows.forEach((x, i) => { x.order = i; });
    const o = list.map(x => x.w.ota || {});
    return { w: { rows, prop: list[0].w.prop, isSeocho: list.every(x => x.w.isSeocho), ota: { has: o.some(x => x.has), n: rows.filter(x => x.ota).length, rows: rows.length, total: o.reduce((a, x) => a + (x.total || 0), 0), lost: lostOf(o, seen) } }, dup, clash };
  }
  // 여러 파일의 못 읽은 줄: 같은 줄은 한 번만, 다른 파일에서 제대로 읽힌 예약이면 뺀다
  function lostOf(otas, seen) {
    const got = new Set();
    return otas.flatMap(o => o.lost || []).filter(x => { const k = [keyOf(x.no), x.room, x.ci, x.co, x.dateRaw].join("|"); if (got.has(k) || (x.no && seen.has(keyOf(x.no)))) return false; got.add(k); return true; });
  }
  function readSheet(bytes, k) {
    const wb = G.XLSX.read(bytes, { type: "array", sheets: [k.nm, k.na] });
    const m = { main: D().readMatrix(wb.Sheets[k.nm]), annex: D().readMatrix(wb.Sheets[k.na]) };
    if (m.main.error || m.annex.error) return { error: "예약표 형식 오류: " + (m.main.error || m.annex.error) };
    return { mats: m, label: `${k.nm} ${Object.keys(m.main.rooms).length}실 · ${k.na} ${Object.keys(m.annex.rooms).length}실` };
  }

  function convert(wings, mats, opts) {
    const r = D().convert(wings.rows, mats, opts);
    // 안전장치: 연락처 칸(15번째)에 13자리 이상 숫자 → 비우고 확인 필요
    let cardFix = 0;
    ["main", "annex"].forEach(b => r.res[b].forEach(x => {
      const c = String(x.row[14] == null ? "" : x.row[14]);
      // 2026-12-22 Ops 후속: 카드번호 모양으로 비운 칸도 "못 구한 연락처" → 내보낼 때 객실 호수(sheetRow)
      if (/(?:\d[ -]?){13,}/.test(c)) { x.row[14] = ""; x.src = Object.assign({}, x.src, { contact: "객실번호(카드번호 모양 비움)" }); cardFix++; r.issues.push({ b, w: x.w || {}, text: "연락처 칸에 카드번호처럼 보이는 숫자가 있어 객실 호수로 바꿨습니다 — 예약표 메모 확인" }); }
    }));
    r.issues = r.issues.filter(i => isOut(i.w));   // 취소 줄 · 여러 방 줄은 시트로 나가지 않으므로 16칸 확인도 하지 않음(결정 470)
    return { r, cardFix };
  }
  // [2026-12-17 대표 지시 "윙스 자료 넣으면 바로 출력" · "필요한건 고객 성함 체크인아웃 날짜 리드타임 뭐 금액 투숙객단위 … 해봐야 연락처정도"]
  //   예약표 파일 없이 윙스 + OPS 객실 정보(예약표 연동이 저장한 ops_docs property main의 호수별 예약표 타입 이름)로 16열을 만든다. 엔진(sdb.js)은 그대로 쓰고 결과만 고친다.
  //   칸별 출처: 체크인 · 체크아웃 · 성함 · 플랫폼 · 예약날짜 · 리드타임 · 숙박일 · 숙박비 · ADR = 윙스 / 객실타입 · 투숙 인원 = OPS 객실 정보 /
  //             국적 = 윙스 국적 칸(없거나 OTH면 KOR) / 연락처 = 객실번호(예약표 메모가 없으므로 — 예약표 파일을 더 올리면 메모에서 채움) / 지역 · 투숙/취소 · 구성 = 고정값(엔진 그대로)
  //   저장 · 새 DB 규칙 없음(국적도 저장하지 않음 — 결정 184 그대로).
  function matsFromMaster(M) {
    const rooms = (M && M.rooms) || {}, out = { main: { rooms: {}, commentAt: () => null }, annex: { rooms: {}, commentAt: () => null } };
    let n = 0;
    Object.keys(rooms).forEach(id => { const r = rooms[id] || {}, b = r.b === "annex" || r.building === "신관" || /^annex-/.test(id) ? "annex" : r.b === "main" || r.building === "본관" || /^main-/.test(id) ? "main" : "";
      if (!b || !r.no) return; const tl = String(r.sheetType || r.type || "").trim(); out[b].rooms[String(+r.no || r.no)] = { typeLabel: tl, cap: D().capOf(tl) }; n++; });
    return { mats: out, n };
  }
  // [2026-12-17 결정 258 · DB 규칙 0071] OPS 손님 목록 연락처(guest_contacts 결과)로 16열 연락처 칸을 채운다 — 같은 동 · 호수 · 입실일, 예약번호가 양쪽에 있으면 같아야 함.
  //   못 찾은 줄은 지금처럼 객실번호. 번호는 화면 글자에는 넣지 않는다(내려받기 · 행 복사에만, 정산 재설계 결정 ④ 그대로)
  const fmtPhone = p => { const s = String(p || ""); if (/^01\d{9}$/.test(s)) return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7)}`; if (/^0\d{9}$/.test(s)) return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`; return s; };
  const keyOf = t => String(t || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  function fillContacts(out, list) {
    const map = new Map(); let n = 0;
    // [2026-12-18 결정 329 = 가 · DB 규칙 0083] 번호가 없으면 메신저(0062 msgKind + msgId)를 예전 예약표 메모 꼴 "왓츠앱 아이디"로 — 타일은 「메신저」로 셈
    const msgOf = g => { const k = String(g.msgKind || "").trim(), id = String(g.msgId || "").trim(); return id ? (k ? k + " " + id : id) : ""; };
    (list || []).forEach(g => { const s = String(g.room || ""), i = s.lastIndexOf("-"), b = s.slice(0, i), no = s.slice(i + 1); if (i < 0 || !(g.phone1 || msgOf(g))) return; map.set(b + "|" + String(+no || no) + "|" + g.ci, g); });
    ["main", "annex"].forEach(b => { const S = out.r.stats[b];
      out.r.res[b].forEach(x => { const w = x.w || {}, g = map.get(b + "|" + String(+w.room || w.room) + "|" + w.ci); if (!g) return;
        const R = G.SettleDbRecon, wks = R ? R.resKeysOf(w) : [keyOf(w.resNo)]; if (g.resKey && wks.length && !wks.includes(g.resKey) && g.resKey !== keyOf(w.resNo)) return;   // 2026-12-22: 윙스 자체 번호가 아니라 OTA번호로 비교(2026-12-25: 예약표에 윙스 자체 번호를 적은 예약도 같은 예약)
        const kind = g.phone1 ? "휴대폰" : "메신저", old = x.src.contact; x.row[14] = g.phone1 ? fmtPhone(g.phone1) : msgOf(g); x.src.contact = kind; n++;
        S["연락처:" + old] = Math.max(0, (S["연락처:" + old] || 0) - 1); S["연락처:" + kind] = (S["연락처:" + kind] || 0) + 1; }); });
    return n;
  }
  function convertNoSheet(wings, master, opts, contacts) {
    const m = matsFromMaster(master), out = convert(wings, m.mats, opts), r = out.r;
    const NO_ROOM = "예약표에 이 호수가 없음", NO_CM = "코멘트 없음";
    r.issues = r.issues.filter(i => !String(i.text).includes(NO_CM)).map(i => String(i.text).startsWith(NO_ROOM) ? Object.assign({}, i, { text: m.n ? "OPS 객실 정보에 이 호수가 없음 — 객실타입 · 인원 비움(예약표 연동 확인)" : "OPS 객실 정보를 읽지 못함 — 객실타입 · 인원 비움" }) : i);
    ["main", "annex"].forEach(b => {
      const S = r.stats[b]; ["코멘트 없음", "국적:예약표", "국적:KOR 기본값", "국적:KOR 기본값인데 윙스는 외국"].forEach(k => delete S[k]);
      r.res[b].forEach(x => {
        const nat = String((x.w && x.w.nation) || "").trim().toUpperCase();
        if (/^[A-Z]{3}$/.test(nat) && nat !== "OTH") { x.row[11] = nat; S["국적:윙스"] = (S["국적:윙스"] || 0) + 1; x.src.nation = "윙스"; }
        else { x.row[11] = "KOR"; S["국적:KOR 기본값"] = (S["국적:KOR 기본값"] || 0) + 1; }
        if (/유에이치플랫/.test(String(x.row[5]))) r.issues.push({ b, w: x.w, text: "직접결제 · 스테이션 구분은 예약표 메모에 있음 — 시트에서 플랫폼 확인" });
      });
    });
    out.noSheet = true; out.masterRooms = m.n;
    out.contacts = contacts && contacts.rows ? { filled: fillContacts(out, contacts.rows) } : { err: (contacts && contacts.err) || "" };
    return out;
  }
  // [2026-12-23 대표 결정 470 = 가] 시트로 나가는 모든 길(날짜 복사 · 행 복사 · 엑셀)에서 윙스 취소 줄은 빼고, 노쇼는 투숙/취소 칸 「노쇼」 + 금액 그대로.
  //   모르는 상태 글자는 「체크인」으로 단정하지 않고 그 칸을 비워 둠(화면이 "모르는 상태 n건"). 상태 칸이 없는 파일은 예전처럼 「체크인」(화면이 "취소 확인 못 함").
  //   판정은 대조 카드와 같은 함수(db-recon wState · wKnown, 원칙 4). 엔진(sdb.js, 원본 복사)은 상태를 보지 않으므로 여기서 처리
  function stOf(w) { const R = G.SettleDbRecon; if (!R || !w || w.noSts) return "nosts"; const s = R.wState(w.status); return s !== "live" ? s : w.stsOk || R.wKnown(w.status) ? "live" : "unknown"; }
  // 2026-12-23 Ops 검토(#804): 실제 윙스 상태 글자를 아직 확인하지 못했다(질문 133) — 정상 예약 글자가 아는 목록에 없으면 모든 줄의 칸이 비므로,
  //   모르는 글자(빈칸 포함)라도 취소 · 노쇼로 읽힐 말이 없고 상태 칸이 있는 줄의 30% 이상이면 정상 예약으로 보고(stsOk) 화면이 한 줄로 밝힌다. 10줄보다 적으면 비율을 믿을 수 없어 그대로 모름.
  const BAD_STS = /취소|cancel|cxl|cncl|노쇼|no[\s_-]?show|미도착|void|무효|환불|refund|삭제|delete|거절|거부|reject|decline|denied|철회|만료|expire|실패|fail|보류|대기|wait|pending|미확정/i;
  function commonSts(rows) {
    const L = (rows || []).filter(w => !w.noSts), R = G.SettleDbRecon, m = new Map(); L.forEach(w => { w.stsOk = false; const k = String(w.status || "").trim(); m.set(k, (m.get(k) || 0) + 1); });
    const ok = !R || L.length < 10 ? [] : [...m].filter(([k, n]) => !R.wKnown(k) && !BAD_STS.test(k) && n >= L.length * 0.3);
    L.forEach(w => { w.stsOk = ok.some(([k]) => k === String(w.status || "").trim()); });
    return ok.sort((a, b) => b[1] - a[1]).map(([k, n]) => [k || "(빈칸)", n]);
  }
  // 방이 여러 개인 줄(재검수 C10)도 뺀다 — "33073507호" 같은 없는 방으로 나가지 않게, 직원이 방마다 직접 적음
  const many = w => !!(w && G.SettleDbRecon && G.SettleDbRecon.multiRoom(w));
  const isOut = w => stOf(w) !== "cancel" && !many(w);
  const outRows = (out, b, ci, year) => out.r.res[b].filter(x => isOut(x.w) && (ci == null || x.w.ci === ci) && (!year || String(x.w.ci).slice(0, 4) === year));
  // 상태별 줄(취소 · 노쇼 · 모름) — 화면 안내용(이름 없음)
  function stateRows(out, kind, ci, b) { return !out ? [] : ["main", "annex"].filter(k => !b || k === b).flatMap(k => out.r.res[k].filter(x => stOf(x.w) === kind && !many(x.w) && (ci == null || x.w.ci === ci)).map(x => ({ b: k, no: String(x.w.room), ci: x.w.ci, status: x.w.status || "(빈칸)" }))); }
  // 체크인 해(시트 탭이 해마다 다름 — A26). 취소만 있는 해는 빼고
  const years = (out, b) => !out ? [] : [...new Set((b ? [b] : ["main", "annex"]).flatMap(k => outRows(out, k).map(x => String(x.w.ci).slice(0, 4))))].sort();
  // 화면에 보일 것(이름 · 연락처 없음)
  function view(out) {
    const S = out.r.stats, g = (b, k) => S[b][k] || 0;
    const tiles = ["main", "annex"].map(b => ({ b, name: BN[b], rows: out.r.res[b].length, wings: g(b, "윙스"),
      phone: g(b, "연락처:휴대폰"), msg: g(b, "연락처:메신저"), room: g(b, "연락처:객실번호") + g(b, "연락처:객실번호(종류 불명 번호 있음)"),
      natSheet: g(b, "국적:예약표"), natWings: g(b, "국적:윙스"), natDef: g(b, "국적:KOR 기본값"), natWarn: g(b, "국적:KOR 기본값인데 윙스는 외국"), cardLines: g(b, "카드번호 줄 제외") }));
    const issues = out.r.issues.map(i => ({ b: BN[i.b] || "", room: (i.w && i.w.wingsRoom) || "", ci: (i.w && i.w.ci) || "", res: last4(i.w && i.w.resNo), text: maskLong(i.text) }));
    return { tiles, issues, cardFix: out.cardFix, noSheet: !!out.noSheet, masterRooms: out.masterRooms || 0, contacts: out.contacts || null };
  }
  // 내려받기 파일(na/ sdbXlsx와 같은 모양: 본관 · 신관 DB 시트 + 확인 필요)
  function xlsx(out) {
    const X = G.XLSX, E = D(), wb = X.utils.book_new();
    const ys = years(out), parts = ["main", "annex"].flatMap(b => ys.length > 1 ? ys.map(y => [b, y]) : [[b, ""]]);   // 해가 섞이면 시트도 해마다(A26)
    parts.forEach(([b, y]) => {
      const aoa = [E.HEAD].concat(outRows(out, b, null, y).map(sheetRow)), ws = X.utils.aoa_to_sheet(aoa);
      for (let r = 1; r < aoa.length; r++) for (const c of [0, 1, 6]) { const a = X.utils.encode_cell({ r, c }); if (ws[a] && ws[a].t === "n") ws[a].z = "yyyy-mm-dd"; }
      ws["!cols"] = [12, 12, 8, 8, 22, 12, 12, 8, 6, 12, 12, 7, 7, 9, 26, 10].map(w => ({ wch: w }));
      X.utils.book_append_sheet(wb, ws, `${y ? y + "년 " : ""}서초(${BN[b]}) DB`);
    });
    const iss = [["동", "윙스 객실", "체크인", "체크아웃", "예약번호", "내용"]].concat(out.r.issues.map(i => [BN[i.b], i.w && i.w.wingsRoom, i.w && i.w.ci, i.w && i.w.co, i.w && i.w.resNo, i.text]))
      .concat(["cancel", "noshow", "unknown"].flatMap(k => stateRows(out, k).map(x => [BN[x.b], x.no, x.ci, "", "", k === "cancel" ? "윙스 취소 — DB 시트에서 뺌" : k === "noshow" ? "노쇼로 넣음" : `모르는 윙스 상태 "${x.status}" — 투숙/취소 칸 비움`])));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(iss), "확인 필요");
    const first = outRows(out, "main")[0] || outRows(out, "annex")[0];
    return { bytes: X.write(wb, { type: "array", bookType: "xlsx" }), name: `서초_DB변환_${first ? E.isoOfSerial(first.row[0]) : ""}.xlsx` };
  }
  // [2026-12-17 대표 결정 271 = 가 "모두 권장안"] 못 구한 칸은 내보낼 때 빈칸: 국적을 못 찾아 KOR로 채운 칸(연락처는 2026-12-22부터 호수 — 아래).
  //   엔진(js/settle/sdb.js, na/ 그대로)의 기본값 채우기는 건드리지 않고, 시트로 나가는 모든 길(행 복사 · 날짜 복사 · 엑셀)이 이 함수 하나를 거친다. 화면 노란 "16열 확인"은 그대로
  function sheetRow(x) {
    const r = x.row.slice(), s = x.src || {};
    // [2026-12-22 대표 지시 — 결정 271 중 연락처만 바꿈] 못 구한 연락처 = 빈칸 → 객실 호수(본관 · 신관 모두, 윙스 표기 "3xxx"가 아니라 실제 호수)
    if (/^객실번호/.test(String(s.contact || ""))) r[14] = x.w && x.w.room ? String(x.w.room) : String(r[14] == null ? "" : r[14]).replace(/^3(\d{3,4})$/, (m, d) => String(+d));
    if (s.nation === "기본값") r[11] = "";
    if (typeof r[10] === "number" && isFinite(r[10])) r[10] = Math.round(r[10]);   // C23: 3박 100,000원 → 33333.333… 그대로 시트에 붙던 것(원 단위로)
    { const k = stOf(x.w); if (k === "noshow") r[13] = "노쇼"; else if (k === "unknown") r[13] = ""; }   // 결정 470
    return r;
  }
  // 행 복사(머리글 없이 16열 탭 구분) — 날짜 복사와 같은 함수(rowsDate)
  function tsv(out, b, year) { return rowsDate(out, b, null, year).map(r => r.join("\t")).join("\n"); }
  // [2026-12-15 대표 지시 · 결정 248~250] 날짜별 명단: 체크인 날짜(248 = 가)마다 본관 · 신관 줄 + 어긋남(249 = 가: 대조 + 16열 확인 필요).
  //   입력은 이미 화면에 있는 값뿐(윙스 줄 · 변환 결과 · 대조 결과) — 저장 · 서버 호출 없음. 이름 · 연락처 번호는 넣지 않는다(연락처는 있음/없음만).
  //   wings = readWings rows, out = convert 결과(없으면 null), probs = 대조 probs([확인함] 뺀 것, 없으면 []), split = 목록 객실 id → { dong, no }
  function byDate(wings, out, probs, split, lost, unk) {
    const W = wings || [], days = new Map(), idx = new Map();
    W.forEach((w, i) => idx.set(w, i));
    const day = ci => { if (!days.has(ci)) days.set(ci, { ci, main: [], annex: [], other: [], bad: 0, warn: 0 }); return days.get(ci); };
    // 2026-12-21: 윙스 객실 칸이 호수 꼴(3~4자리)이 아니면(여러 객실 · 배정 전) "윙스 객실 배정 전" — 동은 모름(db-recon.js와 같은 규칙)
    const okNo = w => /^\d{3,4}$/.test(String(+w.room || w.room || ""));
    const lines = W.map((w, i) => ({ wi: i, dong: okNo(w) ? w.dong : "", room: okNo(w) ? (w.wingsRoom || w.room) : "윙스 객실 배정 전", no: okNo(w) ? String(+w.room || w.room) : "", bad: !okNo(w), ci: w.ci, co: w.co, partner: w.partner || "", status: w.status || "", nat: "", tel: null, marks: [] }));
    if (out) ["main", "annex"].forEach(b => out.r.res[b].forEach(x => { const i = idx.get(x.w); if (i == null) return; const L = lines[i];
      L.nat = String(x.row[11] == null ? "" : x.row[11]); L.tel = String(x.row[14] == null ? "" : x.row[14]).trim() !== ""; L.row16 = true; }));
    if (out) out.r.issues.forEach(it => { const i = idx.get(it.w); if (i == null) return; lines[i].marks.push({ t: "warn", text: maskLong(it.text), fix: "예약표 메모 · 윙스 확인" }); });
    // 재검수 C10: 상태를 모르는 줄 · 여러 방 줄도 그날을 "맞음"으로 두지 않음
    W.forEach((w, i) => { if (stOf(w) === "unknown") lines[i].marks.push({ t: "warn", text: `모르는 윙스 상태 "${w.status || "(빈칸)"}"`, fix: "투숙/취소 칸 직접 적기" }); if (many(w) && stOf(w) !== "cancel") { lines[i].room = "여러 방 " + (w.roomRaw || w.wingsRoom); lines[i].marks.push({ t: "warn", text: "방이 여러 개라 복사에서 뺌", fix: "방마다 시트에 직접 적기" }); } });
    const extra = (lost || []).filter(x => x.ci).map(x => ({ wi: -1, dong: "", room: x.room || "객실 빈칸", no: "", ci: x.ci, co: x.co, partner: "", status: x.status, nat: "", tel: null, marks: [{ t: "warn", text: x.why === "room" ? "윙스 객실 빈칸 — 읽지 못함" : x.why === "resno" ? "윙스 예약번호 빈칸 — 읽지 못함" : "윙스 날짜를 읽지 못함", fix: "윙스 확인" }] }));
    (probs || []).forEach(p => {
      const m = { t: "bad", text: p.lines.map(l => l.f ? `${l.f}: 예약표 ${l.s} ↔ WINGS ${l.w}` : `${l.s} · ${l.w}`).join(" · "), fix: p.fix, id: p.id };
      if (p.wi >= 0 && lines[p.wi]) lines[p.wi].marks.push(m);
      else { const r = split ? split(p.roomId) : { dong: "", no: "" }; extra.push({ wi: -1, dong: r.dong, room: p.room, no: r.no, ci: p.ci, co: "", partner: "", status: "예약표에만", nat: "", tel: null, marks: [m] }); }
    });
    // 2026-12-25: 달을 걸친 예약인데 이어지는지 확인하지 못한 줄 — 그날을 "맞음"으로 두지 않음(대조 unk)
    (unk || []).forEach(u => { if (lines[u.wi]) lines[u.wi].marks.push({ t: "warn", text: u.text, fix: u.fix }); });
    lines.concat(extra).forEach(L => { if (!L.ci) return; const d = day(L.ci); (L.dong === "main" ? d.main : L.dong === "annex" ? d.annex : d.other).push(L);
      if (L.marks.some(m => m.t === "bad")) d.bad++; else if (L.marks.length) d.warn++; });
    const byRoom = (a, b) => (+a.no || 0) - (+b.no || 0) || String(a.no).localeCompare(String(b.no));
    const list = [...days.values()].sort((a, b) => a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0);
    list.forEach(d => { d.main.sort(byRoom); d.annex.sort(byRoom); d.other.sort(byRoom); });
    const first = list.find(d => d.bad + d.warn > 0) || list[0] || null;   // 250 = 가: 어긋남이 있는 첫 날짜
    return { days: list, first: first ? first.ci : "" };
  }
  // [2026-12-17 대표 결정 269 = 나 "일단 나로 쓰다가 가로 바꿔보자"] 서초 DB 시트에 넣을 16칸 줄을 만드는 곳은 여기 한 곳.
  //   지금(나) = 화면 [서초(본관) 복사] · [서초(신관) 복사]가 탭 구분 글로 복사. 나중(가) = 구글 스크립트가 시트 탭에 직접 쓸 때도 이 함수의 줄을 그대로 쓴다.
  //   칸 순서 = 시트 머리(2행)와 같은 HEAD 16칸: 체크인 · 체크아웃 · 객실타입 · 투숙 인원 · 예약자 성함 · 플랫폼 · 예약날짜 · 리드타임 · 숙박일 · 숙박비 · ADR · 국적 · 지역 · 투숙/취소 · 연락처 · 투숙인 구성.
  //   날짜 = yyyy-mm-dd, 숫자 = 쉼표 없는 숫자 글자(na/ tsv와 같음). 머리 줄은 넣지 않는다.
  function rowsDate(out, b, ci, year) {
    const E = D(), iso = n => n === "" || n === null || n === undefined ? "" : E.isoOfSerial(n);
    return outRows(out, b, ci, year).map(x => sheetRow(x).map((v, i) => i === 0 || i === 1 || i === 6 ? iso(v) : String(v === null || v === undefined ? "" : v).replace(/[\t\r\n]+/g, " ")));
  }
  // 이 날짜(체크인)만 행 복사 — tsv와 같은 모양
  function tsvDate(out, b, ci) { return rowsDate(out, b, ci).map(r => r.join("\t")).join("\n"); }
  // [2026-12-22 대표 지시] 날짜별 DB 복사: 변환 결과의 체크인 날짜마다 본관 · 신관 줄 수(날짜 순)
  function copyDays(out) {
    const m = new Map(); if (!out) return [];
    ["main", "annex"].forEach(b => out.r.res[b].forEach(x => { const ci = x.w && x.w.ci; if (!ci) return; const e = m.get(ci) || { ci, main: 0, annex: 0 }; if (isOut(x.w)) e[b]++; m.set(ci, e); }));
    return [...m.values()].sort((a, b) => (a.ci < b.ci ? -1 : 1));
  }
  // 여러 날짜 한 번에: 체크인 날짜 순으로 이어 붙임
  function rowsDates(out, b, cis) { return cis.slice().sort().reduce((a, ci) => a.concat(rowsDate(out, b, ci)), []); }
  // [재검수 C10 · C22] 다 읽지 못한 것 한 곳: 날짜 · 예약번호 못 읽음 = 늘 확인, 객실 빔 = 입실일이 오늘까지면 확인 · 내일부터는 "배정 전" 안내만, 취소 줄은 세지 않음. 여러 방 줄 · 완전히 같은 줄도
  function unread(w, today) {
    const R = G.SettleDbRecon, ota = (w && w.ota) || {}, L = (ota.lost || []).filter(x => R.wState(x.status) !== "cancel"), rows = ((w && w.rows) || []).filter(x => stOf(x) !== "cancel");
    const sig = x => CMP.map(([k]) => String(x[k] == null ? "" : x[k])).join("\t") + "\t" + (keyOf(x.resNo) || x.resNo), n = new Map(); rows.forEach(x => { const k = sig(x); n.set(k, (n.get(k) || []).concat([x])); });
    return { date: L.filter(x => x.why === "date"), resno: L.filter(x => x.why === "resno"), late: L.filter(x => x.why === "room" && x.ci <= today), early: L.filter(x => x.why === "room" && x.ci > today),
      multi: rows.filter(many), same: [...n.values()].filter(a => a.length > 1).map(a => Object.assign({ n: a.length }, a[0])), nCancel: (ota.lost || []).length - L.length };
  }
  // 윙스 상태 글자마다 건수 — 취소를 뜻하는 모르는 글자가 있으면 사람이 알아볼 수 있게(질문 133)
  function statusWords(rows) { const m = {}; (rows || []).forEach(w => { const k = w.status || "(빈칸)"; m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
  const HEAD16 = () => D().HEAD.slice();
  G.SettleDb = { kindOf, mergeWings, readSheet, convert, convertNoSheet, matsFromMaster, view, xlsx, tsv, tsvDate, rowsDate, rowsDates, copyDays, stOf, stateRows, years, unread, isOut, commonSts, statusWords, sheetRow, HEAD16, byDate, last4, maskLong, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
