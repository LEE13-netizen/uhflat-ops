/* 나이트 오딧 특이사항 가져오기(2026-12-01) — 관리자 월정산용
   - 나이트 오딧 직원용 "관리자에게 보내기" 파일(UHC_직원기록_*.json, kind = "uhc-staff-export")을 읽는다.
   - 같은 기록 = 기기 번호 + 고유번호(localId). 나이트 오딧 관리자용 "합치기"와 같은 규칙이라 두 곳의 기록이 1:1로 맞는다.
   - 파일에는 그 기기의 기록 전체가 매번 들어 있다 → 수정 시각(updatedAt)이 더 새로운 것만 덮어쓰고, 무엇이 바뀌었는지 이력(log)을 남긴다.
   - 카드번호·연락처·메신저 아이디·이메일·투숙객 이름·예약번호는 저장하기 전에 가린다(뒤 4자리 등 대조에 필요한 만큼만 남김).
   - 금액: 나이트 오딧 "확인 영향금액"(크기). 새 나이트 오딧은 증감(impactDir)·정정 전/후 금액(amountBefore/After)을 함께 보낸다.
     예전 파일(방향 없음)은 "방향 미기록"으로 따로 더한다 — 크기를 +로 섞지 않는다.
   화면과 분리한 순수 계산(시험 가능). 저장은 넘겨받은 Store로만 한다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const COL = { issue: "naIssue", imp: "naImport" };
  const KIND = "uhc-staff-export";
  const pad = n => String(n).padStart(2, "0");
  const kstYmd = ms => { const d = new Date(ms + 9 * 36e5); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };
  // 야간 근무일: 보낸 시각(한국 시간)에서 12시간을 뺀 날짜. 12/01 06:10에 보낸 파일 = 11/30 밤 근무
  const shiftOf = ms => kstYmd(ms - 12 * 36e5);
  const num = v => { const n = Number(String(v == null ? "" : v).replace(/[,\s원]/g, "")); return isFinite(n) ? n : 0; };
  const safeId = s => String(s).replace(/[^A-Za-z0-9_\-]/g, "_").slice(0, 180);
  const docId = (dev, lid) => safeId("na_" + (dev || "x") + "_" + (lid || ""));

  // ---------- 가리기 ----------
  const star = (s, keep) => { const t = String(s); const k = Math.max(0, Math.min(keep, t.length - 1)); return "*".repeat(Math.max(1, t.length - k)) + t.slice(t.length - k); };
  const digitsMask = (s, keep) => { let left = (s.match(/\d/g) || []).length - keep; return s.replace(/\d/g, d => (left-- > 0 ? "*" : d)); };
  const nameMask = w => w.split(/(\s+)/).map(p => /\s/.test(p) || !p ? p : p[0] + "*".repeat(Math.max(1, p.length - 1))).join("");
  const NAME_LABEL = "(?:투숙객\\s*이름|투숙객\\s*성명|투숙객명|예약자\\s*이름|예약자명|예약자|고객명|고객\\s*이름|성명|guest\\s*name|customer\\s*(?:first|last)?\\s*name|first\\s*name|last\\s*name|이름)";
  const RES_LABEL = "(?:예약\\s*번호|예약번호|예약\\s*no\\.?|확인\\s*번호|booking\\s*(?:number|no\\.?|id)|reservation\\s*(?:number|no\\.?|id)|itinerary\\s*(?:id|number)|order\\s*(?:id|no\\.?)|confirmation\\s*(?:number|no\\.?))";
  const MSG_LABEL = "(?:위챗|wechat|라인|line|왓츠앱|와츠앱|whatsapp|카톡|카카오톡|kakao(?:talk)?|텔레그램|telegram|인스타|instagram)";
  function mask(text) {
    if (text == null || text === "") return text == null ? "" : text;
    let s = String(text);
    // 이메일
    s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, m => m[0] + "***@" + m.split("@")[1].replace(/^[^.]+/, "***"));
    // 예약번호(표시 붙은 것): 뒤 4자리만
    s = s.replace(new RegExp(RES_LABEL + "(\\s*[:：#]?\\s*)([A-Za-z0-9][A-Za-z0-9\\-]{3,})", "gi"), (m, sep, v) => m.slice(0, m.length - sep.length - v.length) + sep + star(v, 4));
    s = s.replace(/\bHTL-[A-Z]{2,4}-\d{5,}\b/g, m => star(m, 4));
    // 메신저 아이디
    s = s.replace(new RegExp("(" + MSG_LABEL + "\\d?\\s*[:：\\-]?\\s*)([^\\s,·/]{2,})", "gi"), (m, lab, v) => lab + v[0] + "***");
    // 긴 숫자 덩어리(띄어쓰기·하이픈·괄호로 이어진 숫자 9자리 이상) = 카드·전화·예약번호. 붙어 있는 번호는 한 덩어리로 가린다(덜 가리는 것보다 더 가리는 쪽)
    //   전화(01x로 시작하거나 앞에 +, 9~12자리) → 뒤 2자리, 그 밖(카드·예약번호) → 뒤 4자리. 쉼표 금액(1,120,000)·날짜(2026-11-30)는 그대로
    s = s.replace(/(\+\s?)?(?<![\d,.*])\(?\d[\d \-().]*\d(?![\d,])/g, (m, plus) => {
      const n = (m.match(/\d/g) || []).length; if (n < 9) return m;
      const body = plus ? m.slice(plus.length) : m;
      const phone = !!plus || (/^\(?0\s?1/.test(body) && n <= 12);
      return (plus || "") + digitsMask(body, phone ? 2 : 4);
    });
    // 투숙객 이름(표시 붙은 것): 한글 2~4자 또는 영문 1~3단어
    s = s.replace(new RegExp(NAME_LABEL + "(\\s*[:：]?\\s*)([가-힣]{2,4}|[A-Za-z][A-Za-z'\\-]*(?:\\s+[A-Za-z][A-Za-z'\\-]*){0,2})", "gi"), (m, sep, v) => m.slice(0, m.length - sep.length - v.length) + sep + nameMask(v));
    // 이름+출생연도(손은미86), "김여진 외 1명"
    s = s.replace(/([가-힣]{2,4})(\d{2})(?!\d)/g, (m, nm, y) => (/^(본관|신관|객실|커플|친구|가족|부부|여자|남자|일행|성인|아동|서울|경기|충남|충북|경북|경남|전남|전북|대구|대전|광주|부산|인천|울산|제주|강원|중국|일본|대만|홍콩|미국|외국)/.test(nm) ? m : nm[0] + "*".repeat(nm.length - 1)));
    s = s.replace(/([가-힣]{2,4})(\s*외\s*\d+\s*(?:명|인))/g, (m, nm, rest) => nm[0] + "*".repeat(nm.length - 1) + rest);
    return s;
  }

  // ---------- 관리자 보고 용어 ----------
  const RE_TYPE = [
    [/판매금액|입금가/, "판매금액·입금가 혼동"], [/중복/, "중복 입력(두 방)"], [/완전\s*누락|예약\s*누락/, "예약 누락"],
    [/월\s*경계|월경계/, "월 경계 나눔 오류"], [/날짜/, "날짜 잘못 입력"], [/방\s*배정|PMS/i, "방 배정이 PMS와 다름"],
    [/이상값|오타/, "금액·글자 오타"], [/미기재|정보/, "정보 누락"], [/취소/, "취소건이 매출로 남음"], [/기타/, "기타 예약 오류"]
  ];
  const reType = t => { const s = String(t || "").replace(/^[\s①-⑳]+/, ""); const hit = RE_TYPE.find(([re]) => re.test(s)); return hit ? hit[1] : (s || "유형 미기재"); };
  const CH = [[/아고다|agoda/i, "아고다"], [/익스|expedia/i, "익스피디아"], [/부킹|booking/i, "부킹닷컴"], [/트립|trip\.?com/i, "트립닷컴"], [/디다|dida/i, "디다트래블"],
    [/여기어때/, "여기어때"], [/야놀자/, "야놀자"], [/에어비|airbnb/i, "에어비앤비"], [/네이버|naver/i, "네이버"], [/트래블로카|traveloka/i, "트래블로카"],
    [/스테이션|station/i, "스테이션"], [/웹베즈|webbeds/i, "웹베즈"], [/현장/, "현장결제"], [/b2b/i, "B2B"]];
  const chName = p => { const s = String(p || "").trim(); if (!s) return "채널 미기재"; const hit = CH.find(([re]) => re.test(s)); return hit ? hit[1] : s; };
  // 상태: open 미해결(위험) · chk 확인 필요/보고 필요(주의) · hold 보류 · done 해결(완료)
  const reState = s => /미해결/.test(s) ? "open" : /확인/.test(s) ? "chk" : /보류/.test(s) ? "hold" : /해결|완료/.test(s) ? "done" : "chk";
  const cpState = (s, fu, fuDone) => /처리중/.test(s) ? "open" : /보고/.test(s) ? "chk" : (/필요/.test(fu || "") && !fuDone) ? "chk" : /완료/.test(s) ? "done" : "chk";
  const STATE_LABEL = { open: "미해결", chk: "확인 필요", hold: "보류", done: "해결" };
  const dirOf = (d, before, after) => {
    const t = String(d == null ? "" : d).trim();
    if (/^(\+|증가|매출\s*증가|plus|up)$/i.test(t)) return "+";
    if (/^(-|−|감소|매출\s*감소|minus|down)$/i.test(t)) return "-";
    if (before !== "" && after !== "" && before != null && after != null && isFinite(num(before)) && isFinite(num(after)) && num(after) !== num(before)) return num(after) > num(before) ? "+" : "-";
    return "";
  };

  // 파일 한 줄 → 저장할 모양(가린 뒤)
  function clean(col, r, meta) {
    const base = { src: col === "nightComplaints" ? "cp" : "re", dev: meta.device || "", lid: String(r.localId || ""), date: String(r.date || "").slice(0, 10),
      room: String(r.room || "").trim(), by: String(r.createdBy || r.handler || "").trim(), cAt: Number(r.createdAt) || 0, uAt: Number(r.updatedAt || r.createdAt) || 0, uBy: String(r.updatedBy || "").trim() };
    if (base.src === "re") {
      const before = r.amountBefore, after = r.amountAfter;
      const hasBA = before !== undefined && before !== "" && after !== undefined && after !== "";
      const amt = hasBA ? Math.abs(num(after) - num(before)) : Math.abs(num(r.amount));
      return Object.assign(base, { typeRaw: String(r.type || ""), type: reType(r.type), ch: chName(r.platform), amt, dir: dirOf(r.impactDir, hasBA ? before : null, hasBA ? after : null),
        before: hasBA ? num(before) : null, after: hasBA ? num(after) : null, stRaw: String(r.status || ""), s: reState(r.status || ""),
        content: mask(r.content), remark: mask(r.remark), errBy: String(r.errorBy || "").trim() });
    }
    return Object.assign(base, { typeRaw: String(r.type || ""), type: "컴플레인 · " + (r.type || "기타"), cat: String(r.category || ""), ch: "", amt: 0, dir: "",
      sev: String(r.severity || ""), time: String(r.time || ""), fu: String(r.followUp || ""), fuDone: String(r.followUpDone || ""), stRaw: String(r.status || ""),
      s: cpState(r.status || "", r.followUp, r.followUpDone), content: mask(r.content), action: mask(r.action), remark: mask(r.note), handler: String(r.handler || "").trim() });
  }
  const SAME_KEYS = ["date", "room", "type", "typeRaw", "ch", "amt", "dir", "before", "after", "stRaw", "s", "content", "remark", "errBy", "sev", "fu", "fuDone", "action", "cat", "time", "handler"];
  const FIELD_LABEL = { date: "날짜", room: "객실", type: "유형", ch: "채널", amt: "금액", dir: "증감", before: "정정 전", after: "정정 후", stRaw: "상태", content: "내용", remark: "비고", errBy: "기입 오류자", sev: "심각도", fu: "후속 조치", fuDone: "후속 완료일", action: "조치", cat: "구분", time: "시각", handler: "처리자" };

  // 파일 읽기
  function parse(text, fileName) {
    let p; try { p = JSON.parse(text); } catch (e) { throw new Error(fileName + ": JSON 파일이 아닙니다."); }
    if (!p || p.kind !== KIND) throw new Error(fileName + ": 나이트 오딧 직원용 \"관리자에게 보내기\"로 만든 파일이 아닙니다.");
    const recs = p.records || {};
    const meta = { file: String(fileName || ""), by: String(p.by || "(미상)"), device: String(p.device || "x"), exportedAt: Number(p.exportedAt) || 0, build: String(p.build || ""), v: p.v || 1 };
    meta.shift = /^\d{4}-\d{2}-\d{2}$/.test(p.shiftDate || "") ? p.shiftDate : (meta.exportedAt ? shiftOf(meta.exportedAt) : "");
    const rows = [];
    ["reservationErrors", "nightComplaints"].forEach(col => (recs[col] || []).forEach(r => { if (r && r.localId && r.date) rows.push(clean(col, r, meta)); }));
    meta.noIssue = rows.length === 0;   // 0건 파일 = "이상 없음"으로 보냄
    meta.skipped = ["reservationErrors", "nightComplaints"].reduce((n, c) => n + (recs[c] || []).filter(r => !(r && r.localId && r.date)).length, 0);
    return { meta, rows };
  }

  // 무엇을 할지(새 기록 · 바뀐 기록 · 같은 기록)
  function plan(parsed, existing) {
    const ex = existing instanceof Map ? existing : new Map((existing || []).map(x => [x.id, x]));
    const out = { meta: parsed.meta, items: [], n: { new: 0, upd: 0, same: 0 } };
    const seen = new Set();
    parsed.rows.forEach(r => {
      const id = docId(r.dev, r.lid); if (seen.has(id)) return; seen.add(id);
      const cur = ex.get(id);
      if (!cur) { out.items.push({ id, kind: "new", data: r }); out.n.new++; return; }
      if ((r.uAt || 0) > (cur.uAt || 0)) {
        const ch = SAME_KEYS.filter(k => JSON.stringify(cur[k] == null ? null : cur[k]) !== JSON.stringify(r[k] == null ? null : r[k])).map(k => [k, cur[k] == null ? null : cur[k], r[k] == null ? null : r[k]]);
        if (ch.length) { out.items.push({ id, kind: "upd", data: r, prevUAt: cur.uAt == null ? null : cur.uAt, ch }); out.n.upd++; return; }
      }
      out.items.push({ id, kind: "same" }); out.n.same++;
    });
    return out;
  }

  // 저장: 새 기록은 한 번만(addOnce), 바뀐 기록은 "내가 본 수정 시각이 그대로일 때만"(mergeIf) 덮어쓰고 이력을 남긴다
  async function apply(Store, pl, admin) {
    const now = Date.now(), m = pl.meta, fileRef = { file: m.file, by: m.by, dev: m.device, at: m.exportedAt };
    const res = { new: 0, upd: 0, same: pl.n.same, conflict: 0, fail: 0 };
    for (const it of pl.items) {
      if (it.kind === "same") continue;
      try {
        if (it.kind === "new") {
          const ok = await Store.addOnce(COL.issue, it.id, Object.assign({}, it.data, { firstFile: fileRef, lastFile: fileRef, inAt: now,
            log: [{ at: now, who: admin, act: "받음", file: m.file }] }));
          if (ok) res.new++; else res.conflict++;
        } else {
          const ok = await Store.mergeIf(COL.issue, it.id, Object.assign({}, it.data, { lastFile: fileRef,
            log: [{ at: now, who: admin, act: "정정", file: m.file, ch: it.ch.slice(0, 12).map(([k, a, b]) => [k, typeof a === "string" ? a.slice(0, 120) : a, typeof b === "string" ? b.slice(0, 120) : b]) }] }), { uAt: it.prevUAt });
          if (ok) res.upd++; else res.conflict++;
        }
      } catch (e) { res.fail++; res.err = e && e.message; }
    }
    // 받은 파일 기록: 같은 파일(기기 + 보낸 시각)을 다시 올리면 새 줄을 만들지 않고 "다시 올림"만 센다
    const impId = safeId("imp_" + m.device + "_" + m.exportedAt);
    const rec = { file: m.file, by: m.by, dev: m.device, exportedAt: m.exportedAt, shift: m.shift, build: m.build, noIssue: m.noIssue, total: pl.items.length,
      n: { new: res.new, upd: res.upd, same: res.same }, at: now, admin };
    const first = await Store.addOnce(COL.imp, impId, rec);
    if (!first) { const cur = await Store.get(COL.imp, impId); await Store.merge(COL.imp, impId, { again: ((cur && cur.again) || 0) + 1, lastAt: now, lastAdmin: admin, lastN: rec.n }); }
    res.impId = impId; res.again = !first;
    return res;
  }

  // ---------- 월 요약 ----------
  const RANK = { open: 0, chk: 1, hold: 2, done: 3 };
  function month(issues, imports, ym, now) {
    now = now || Date.now();
    const today = kstYmd(now);
    const L = (issues || []).filter(x => (x.date || "").slice(0, 7) === ym);
    const pend = x => x.s === "open" || x.s === "chk";
    const re = L.filter(x => x.src === "re"), cp = L.filter(x => x.src === "cp");
    const plus = re.filter(x => x.dir === "+").reduce((a, x) => a + x.amt, 0), minus = re.filter(x => x.dir === "-").reduce((a, x) => a + x.amt, 0);
    const undir = re.filter(x => !x.dir).reduce((a, x) => a + x.amt, 0);
    const group = (arr, key) => { const m = new Map(); arr.forEach(x => { const k = key(x); const g = m.get(k) || { k, n: 0, amt: 0, net: 0, undir: 0, pend: 0 }; g.n++; g.amt += x.amt || 0; g.net += x.dir === "+" ? x.amt : x.dir === "-" ? -x.amt : 0; if (!x.dir) g.undir += x.amt || 0; if (pend(x)) g.pend++; m.set(k, g); }); return [...m.values()].sort((a, b) => b.n - a.n || b.amt - a.amt || a.k.localeCompare(b.k)); };
    const byType = group(L, x => x.type), byCh = group(re, x => x.ch);
    const todo = L.filter(pend).sort((a, b) => RANK[a.s] - RANK[b.s] || (b.amt || 0) - (a.amt || 0) || String(a.date).localeCompare(String(b.date)));
    const imps = (imports || []).filter(x => x.shift);
    const firstShift = imps.reduce((a, x) => (!a || x.shift < a ? x.shift : a), "");
    const y = +ym.slice(0, 4), mo = +ym.slice(5, 7), dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const days = [];
    for (let d = 1; d <= dim; d++) {
      const iso = ym + "-" + pad(d), got = imps.filter(x => x.shift === iso), n = L.filter(x => x.date === iso).length;
      // 안 받음 = 시스템을 쓰기 시작한(첫 파일) 뒤, 이미 지난 날인데 그 밤 파일이 없음
      const k = iso >= today ? "fut" : got.length ? (got.every(x => x.noIssue) && !n ? "none" : "got") : (!firstShift || iso < firstShift) ? "pre" : "miss";
      days.push({ iso, d, k, n, files: got.length });
    }
    const latest = (imports || []).reduce((a, x) => (!a || (x.exportedAt || 0) > (a.exportedAt || 0) ? x : a), null);
    const lastShift = imps.reduce((a, x) => (x.shift > a ? x.shift : a), "");
    return { ym, L, re, cp, total: L.length, pend: L.filter(pend).length, hold: L.filter(x => x.s === "hold").length,
      pendBy: { open: L.filter(x => x.s === "open").length, chk: L.filter(x => x.s === "chk").length },
      amtAll: re.reduce((a, x) => a + (x.amt || 0), 0), plus, minus, net: plus - minus, undir, hasDir: re.some(x => x.dir),
      byType, byCh, top: byType[0] || null, todo, days, miss: days.filter(x => x.k === "miss").length, gotDays: days.filter(x => x.k === "got" || x.k === "none").length,
      latest, lastShift, today };
  }

  // ---------- 보고 문장 ----------
  const won = n => Math.round(Math.abs(n || 0)).toLocaleString("ko-KR");
  const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "") + won(n);
  const mdOf = iso => iso ? (+iso.slice(5, 7)) + "/" + (+iso.slice(8, 10)) : "";
  function amountText(S) {
    if (S.hasDir && S.undir) return `금액 영향 ${signed(S.net)}원(방향 미기록 ${won(S.undir)}원 별도)`;
    if (S.hasDir) return `금액 영향 ${signed(S.net)}원`;
    return `영향 금액 ${won(S.undir)}원(증감 방향 미기록)`;
  }
  function headline(S) {
    const m = +S.ym.slice(5, 7);
    return `${m}월 특이사항 ${S.total}건 · ${amountText(S)} · 미처리 ${S.pend}건`;
  }
  function basisText(S) {
    if (!S.latest) return "아직 받은 나이트 오딧 파일이 없습니다";
    const d = new Date((S.latest.exportedAt || 0) + 9 * 36e5);
    return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}에 보낸 파일까지 받은 자료 기준(${mdOf(S.lastShift)} 밤 근무까지) · 기록 날짜(야간 근무일) 기준 · 같은 기록은 한 번만 셈`;
  }
  function reportText(S) {
    const T = (rows, head) => [head.join("\t")].concat(rows).join("\n");
    const amtCell = g => g.net || !g.undir ? signed(g.net) + (g.undir ? ` (방향 미기록 ${won(g.undir)})` : "") : won(g.undir) + " (방향 미기록)";
    const lines = [`[나이트 오딧 특이사항 · ${S.ym}] ${headline(S)}`, basisText(S),
      `예약 오류 ${S.re.length}건 · 컴플레인 ${S.cp.length}건 · 가장 많은 유형: ${S.top ? S.top.k + " " + S.top.n + "건" : "없음"} · 파일 안 받은 날 ${S.miss}일`, "",
      "■ 유형별", T(S.byType.map(g => [g.k, g.n, amtCell(g), g.pend].join("\t")), ["유형", "건수", "금액 영향(원)", "미처리"]), "",
      "■ 채널별(예약 오류)", T(S.byCh.map(g => [g.k, g.n, amtCell(g), g.pend].join("\t")), ["채널", "건수", "금액 영향(원)", "미처리"]), "",
      "■ 처리할 것", T(S.todo.slice(0, 20).map(x => [mdOf(x.date), x.room || "-", x.ch || "-", x.type, x.amt ? (x.dir ? signed(x.dir === "-" ? -x.amt : x.amt) : won(x.amt)) : "-", STATE_LABEL[x.s]].join("\t")), ["날짜", "객실", "채널", "유형", "금액(원)", "상태"])];
    if (S.todo.length > 20) lines.push(`외 ${S.todo.length - 20}건`);
    return lines.join("\n");
  }

  OPS.NA = { COL, KIND, mask, parse, plan, apply, month, headline, basisText, reportText, amountText, docId, shiftOf, kstYmd, reType, chName, STATE_LABEL, FIELD_LABEL, won, signed, mdOf };
})(typeof window !== "undefined" ? window : globalThis);
