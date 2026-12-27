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
  const COL = { issue: "naIssue", imp: "naImport", err: "naErr" };   // err(2026-12-03, DB 규칙 0024) = 기입 오류자만 따로. 관리자급 · 적은 본인만 읽는다
  const KIND = "uhc-staff-export";
  const pad = n => String(n).padStart(2, "0");
  const kstYmd = ms => { const d = new Date(ms + 9 * 36e5); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };
  // 야간 근무일: 보낸 시각(한국 시간)에서 12시간을 뺀 날짜. 12/01 06:10에 보낸 파일 = 11/30 밤 근무
  const shiftOf = ms => kstYmd(ms - 12 * 36e5);
  const num = v => { const n = Number(String(v == null ? "" : v).replace(/[,\s원]/g, "")); return isFinite(n) ? n : 0; };
  const numOk = v => { const t = String(v == null ? "" : v).replace(/[,\s원]/g, ""); return t === "" || isFinite(Number(t)); };   // 빈 칸은 괜찮다(금액 없음)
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
    [/이상값|오타/, "금액·글자 오타"], [/미기재|정보/, "정보 누락"], [/환불/, "환불 대기"], [/취소/, "취소건이 매출로 남음"], [/기타/, "기타 예약 오류"]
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
      // 확인할 점(2026-12-02): 금액을 숫자로 못 읽으면 0원으로 들어간다 → 표시. 증감이 정정 전·후와 다르면 전·후 기준으로 세고 표시
      const dBA = hasBA && num(after) !== num(before) ? (num(after) > num(before) ? "+" : "-") : "", dIn = dirOf(r.impactDir, null, null);
      const warn = [];
      if (!numOk(r.amount) || (hasBA && (!numOk(before) || !numOk(after)))) warn.push("금액을 읽지 못함(0원으로 셈)");
      if (dBA && dIn && dBA !== dIn) warn.push("증감이 정정 전·후 금액과 다름(전·후 기준으로 셈)");
      if (warn.length) base.warn = warn;
      return Object.assign(base, { typeRaw: String(r.type || ""), type: reType(r.type), ch: chName(r.platform), amt, dir: dBA || dIn,
        before: hasBA ? num(before) : null, after: hasBA ? num(after) : null, stRaw: String(r.status || ""), s: reState(r.status || ""),
        content: mask(r.content), remark: mask(r.remark), errBy: String(r.errorBy || "").trim() });
    }
    return Object.assign(base, { typeRaw: String(r.type || ""), type: "컴플레인 · " + (r.type || "기타"), cat: String(r.category || ""), ch: "", amt: 0, dir: "",
      sev: String(r.severity || ""), time: String(r.time || ""), fu: String(r.followUp || ""), fuDone: String(r.followUpDone || ""), stRaw: String(r.status || ""),
      s: cpState(r.status || "", r.followUp, r.followUpDone), content: mask(r.content), action: mask(r.action), remark: mask(r.note), handler: String(r.handler || "").trim() });
  }
  const SAME_KEYS = ["date", "room", "type", "typeRaw", "ch", "amt", "dir", "before", "after", "stRaw", "s", "content", "remark", "errBy", "sev", "fu", "fuDone", "action", "cat", "time", "handler"];
  const FORM_KEYS = SAME_KEYS.concat(["due"]);   // OPS에서 직접 적은 기록을 고칠 때 비교하는 칸(처리 예정일 포함 — 파일에는 없는 칸이라 파일 비교에는 넣지 않는다)
  const FIELD_LABEL = { date: "날짜", room: "객실", type: "유형", ch: "채널", amt: "금액", dir: "증감", before: "정정 전", after: "정정 후", stRaw: "상태", content: "내용", remark: "비고", errBy: "기입 오류자", sev: "심각도", fu: "후속 조치", fuDone: "후속 완료일", action: "조치", cat: "구분", time: "시각", handler: "처리자" };

  // 파일 읽기
  function parse(text, fileName) {
    let p; try { p = JSON.parse(text); } catch (e) { throw new Error(fileName + ": JSON 파일이 아닙니다."); }
    if (p && p.kind === "uhc-na-leftover" && p.ops && p.ops.kind === KIND) p = p.ops;   // 2026-12-08 na/ "남은 기록 내보내기" 파일: OPS용 부분(ops)만 읽는다(보관 원문 data는 쓰지 않음)
    if (!p || p.kind !== KIND) throw new Error(fileName + ": 나이트 오딧 \"OPS로 자료 전달\"(예전 이름: 관리자에게 보내기)로 만든 파일이 아닙니다.");
    const recs = p.records || {};
    const meta = { file: String(fileName || ""), by: String(p.by || "(미상)"), device: String(p.device || "x"), exportedAt: Number(p.exportedAt) || 0, build: String(p.build || ""), v: p.v || 1 };
    meta.shift = /^\d{4}-\d{2}-\d{2}$/.test(p.shiftDate || "") ? p.shiftDate : (meta.exportedAt ? shiftOf(meta.exportedAt) : "");
    const rows = [];
    ["reservationErrors", "nightComplaints"].forEach(col => (recs[col] || []).forEach(r => { if (r && r.localId && r.date) rows.push(clean(col, r, meta)); }));
    meta.noIssue = rows.length === 0;   // 0건 파일 = "이상 없음"으로 보냄
    meta.skipped = ["reservationErrors", "nightComplaints"].reduce((n, c) => n + (recs[c] || []).filter(r => !(r && r.localId && r.date)).length, 0);
    meta.badAmt = rows.filter(r => (r.warn || []).some(w => /금액을 읽지/.test(w))).length;
    meta.dirConflict = rows.filter(r => (r.warn || []).some(w => /증감이/.test(w))).length;
    return { meta, rows };
  }

  // 무엇을 할지(새 기록 · 바뀐 기록 · 같은 기록)
  // canErr(cur) = 그 기록의 기입 오류자를 내가 볼 수 있는가(기본: 모두 — 관리자 화면). 못 보는 기록은 기입 오류자를 비교하지 않는다(값을 모르므로)
  function plan(parsed, existing, canErr) {
    const ex = existing instanceof Map ? existing : new Map((existing || []).map(x => [x.id, x]));
    const out = { meta: parsed.meta, items: [], n: { new: 0, upd: 0, same: 0 } };
    const seen = new Set();
    parsed.rows.forEach(r => {
      const id = docId(r.dev, r.lid); if (seen.has(id)) return; seen.add(id);
      const cur = ex.get(id);
      if (!cur) { out.items.push({ id, kind: "new", data: r }); out.n.new++; return; }
      if ((r.uAt || 0) > (cur.uAt || 0)) {
        const eq = (k, a, b) => k === "errBy" ? (a || "") === (b || "") : JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
        const ch = SAME_KEYS.filter(k => (k !== "errBy" || !canErr || canErr(cur)) && !eq(k, cur[k], r[k])).map(k => [k, cur[k] == null ? null : cur[k], r[k] == null ? null : r[k]]);
        if (ch.length) { out.items.push({ id, kind: "upd", data: r, prevUAt: cur.uAt == null ? null : cur.uAt, prevUid: cur.uid ? String(cur.uid) : "", ch }); out.n.upd++; return; }
      }
      out.items.push({ id, kind: "same" }); out.n.same++;
    });
    return out;
  }

  // 저장: 새 기록은 한 번만(addOnce), 바뀐 기록은 "내가 본 수정 시각이 그대로일 때만"(mergeIf) 덮어쓰고 이력을 남긴다
  // own = { uid }(2026-12-03): 야간 직원이 자기 파일을 직접 올릴 때. 기록마다 올린 사람 계정(uid)을 남긴다 → 직원은 자기가 올린 기록만 읽고 고친다(DB 규칙 0022).
  //   기록 번호는 관리자가 올릴 때와 같다(기기 + 고유번호) → 같은 파일을 관리자가 또 올려도 중복되지 않는다.
  //   다른 사람(관리자·다른 직원)이 이미 올린 기록은 직원에게 보이지 않으므로 "새 기록"으로 계산되지만, 저장할 때 걸러진다(conflict로 셈 — 덮어쓰지 못함)
  // ---------- 기입 오류자(2026-12-03, DB 규칙 0024) ----------
  // 야간 기록(naIssue)은 야간 파트가 함께 본다. 기입 오류자는 관리자급 · 적은 본인만 보도록 문서를 나눠(naErr, 같은 번호) 저장한다
  const noErr = d => { const o = Object.assign({}, d); delete o.errBy; return o; };
  async function saveErr(Store, id, uid, errBy, prev, who, now) {
    errBy = String(errBy || "").trim(); prev = String(prev || "").trim();
    if (errBy === prev) return false;
    await Store.merge(COL.err, id, Object.assign(uid ? { uid: String(uid) } : {}, { errBy, uAt: now, uBy: who, log: [{ at: now, who, act: "기입 오류자", ch: [["errBy", prev || null, errBy || null]] }] }));
    return true;
  }
  const errTry = async (res, fn) => { try { await fn(); } catch (e) { res.errFail = (res.errFail || 0) + 1; } };   // 기입 오류자 저장만 실패해도 기록 자체는 들어간 것으로 센다
  // 기록 목록에 기입 오류자를 붙인다. errs = 내가 읽을 수 있는 naErr 문서들, can(x) = 화면에서도 보여 줄 기록인가(서버 규칙과 같은 조건)
  function withErr(list, errs, can) {
    const m = new Map((errs || []).map(e => [e.id, e]));
    return (list || []).map(x => { const e = m.get(x.id), v = e && (!can || can(x)) ? String(e.errBy || "") : ""; return (x.errBy || "") === v && x.errBy != null ? x : Object.assign({}, x, { errBy: v }); });
  }
  async function apply(Store, pl, admin, own) {
    const now = Date.now(), m = pl.meta, fileRef = { file: m.file, by: m.by, dev: m.device, at: m.exportedAt };
    const U = own && own.uid ? { uid: String(own.uid) } : {};
    const res = { new: 0, upd: 0, same: pl.n.same, conflict: 0, fail: 0 };
    for (const it of pl.items) {
      if (it.kind === "same") continue;
      try {
        if (it.kind === "new") {
          const ok = await Store.addOnce(COL.issue, it.id, Object.assign(noErr(it.data), U, { firstFile: fileRef, lastFile: fileRef, inAt: now,
            log: [{ at: now, who: admin, act: "받음", file: m.file }] }));
          if (ok) { res.new++; if (it.data.errBy) await errTry(res, () => saveErr(Store, it.id, U.uid, it.data.errBy, "", admin, now)); }
          else if (U.uid) res.dup = (res.dup || 0) + 1; else res.conflict++;   // 직원: 내게 안 보이는 기록 = 다른 사람이 먼저 올림(겹쳐 저장하지 않음)
        } else {
          // 고칠 때는 처음 올린 사람의 기록으로 남긴다(야간 파트 동료 · 관리자가 올린 기록을 내가 다시 올려도 주인이 바뀌지 않는다 — 0023)
          const keep = it.prevUid != null ? (it.prevUid ? { uid: it.prevUid } : {}) : U;
          // 기입 오류자는 야간 기록 문서 · 이력에 넣지 않고 따로 저장한다(0024)
          const chI = it.ch.filter(c => c[0] !== "errBy"), chE = it.ch.find(c => c[0] === "errBy");
          const ok = !chI.length ? true : await Store.mergeIf(COL.issue, it.id, Object.assign(noErr(it.data), keep, { lastFile: fileRef,
            log: [{ at: now, who: admin, act: "정정", file: m.file, ch: chI.slice(0, 12).map(([k, a, b]) => [k, typeof a === "string" ? a.slice(0, 120) : a, typeof b === "string" ? b.slice(0, 120) : b]) }] }), { uAt: it.prevUAt });
          if (ok) { res.upd++; if (chE) await errTry(res, () => saveErr(Store, it.id, it.prevUid != null ? it.prevUid : U.uid, chE[2], chE[1], admin, now)); } else res.conflict++;
        }
      } catch (e) { res.fail++; res.err = e && e.message; }
    }
    // 받은 파일 기록: 같은 파일(기기 + 보낸 시각)을 다시 올리면 새 줄을 만들지 않고 "다시 올림"만 센다
    const impId = safeId("imp_" + m.device + "_" + m.exportedAt);
    const rec = { file: m.file, by: m.by, dev: m.device, exportedAt: m.exportedAt, shift: m.shift, build: m.build, noIssue: m.noIssue, total: pl.items.length,
      n: { new: res.new, upd: res.upd, same: res.same }, at: now, admin };
    if (U.uid) Object.assign(rec, U, { self: true });   // self = 직원이 직접 올림(관리자 화면의 "올린 사람" 칸에 그렇게 보인다)
    const first = await Store.addOnce(COL.imp, impId, rec);
    if (!first) {
      try { const cur = await Store.get(COL.imp, impId); await Store.merge(COL.imp, impId, Object.assign({ again: ((cur && cur.again) || 0) + 1, lastAt: now, lastAdmin: admin, lastN: rec.n }, U.uid ? Object.assign({ dev: m.device }, cur ? (cur.uid ? { uid: cur.uid } : {}) : { uid: U.uid }) : {})); }
      catch (e) { if (!U.uid) throw e; res.others = true; }   // 직원: 같은 파일을 다른 사람이 이미 올림(내 것이 아니라 고칠 수 없음) — 기록 자체는 이미 들어가 있다
    }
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
      // 안 받음 = 시스템을 쓰기 시작한(첫 파일) 뒤, 이미 지난 날인데 그 밤 파일(또는 OPS 야간 마감)이 없음
      // OPS에서 직접 적은 기록이 있는 날은 파일·마감이 없어도 "받음"
      const nd = L.filter(x => x.date === iso && x.dev === OPS_DEV).length;
      const k = iso >= today ? "fut" : got.length ? (got.every(x => x.noIssue) && !n ? "none" : "got") : nd ? "got" : (!firstShift || iso < firstShift) ? "pre" : "miss";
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
    if (S.noFile) return "야간 기록에서 적는 즉시 반영 · 기록 날짜(야간 근무일) 기준";   // 2026-12-27 대표 지시 537: 나이트 오딧 파일은 더 받지 않음
    if (!S.latest) return "아직 받은 나이트 오딧 파일이 없습니다";
    const d = new Date((S.latest.exportedAt || 0) + 9 * 36e5);
    return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}에 ${S.latest.direct ? "마감한 기록" : "보낸 파일"}까지 받은 자료 기준(${mdOf(S.lastShift)} 밤 근무까지) · 기록 날짜(야간 근무일) 기준 · 같은 기록은 한 번만 셈 · OPS에서 직접 적은 기록은 적는 즉시 반영`;
  }
  function reportText(S) {
    const T = (rows, head) => [head.join("\t")].concat(rows).join("\n");
    const amtCell = g => g.net || !g.undir ? signed(g.net) + (g.undir ? ` (방향 미기록 ${won(g.undir)})` : "") : won(g.undir) + " (방향 미기록)";
    const lines = [`[${S.noFile ? "시설·컴플레인 기록" : "나이트 오딧 특이사항"} · ${S.ym}] ${headline(S)}`, basisText(S),
      `예약 오류 ${S.re.length}건 · 컴플레인 ${S.cp.length}건 · 가장 많은 유형: ${S.top ? S.top.k + " " + S.top.n + "건" : "없음"}${S.noFile ? "" : ` · 파일 안 받은 날 ${S.miss}일`}`, "",
      "■ 유형별", T(S.byType.map(g => [g.k, g.n, amtCell(g), g.pend].join("\t")), ["유형", "건수", "금액 영향(원)", "미처리"]), "",
      "■ 채널별(예약 오류)", T(S.byCh.map(g => [g.k, g.n, amtCell(g), g.pend].join("\t")), ["채널", "건수", "금액 영향(원)", "미처리"]), "",
      "■ 처리할 것", T(S.todo.slice(0, 20).map(x => [mdOf(x.date), x.room || "-", x.ch || "-", x.type, x.amt ? (x.dir ? signed(x.dir === "-" ? -x.amt : x.amt) : won(x.amt)) : "-", STATE_LABEL[x.s]].join("\t")), ["날짜", "객실", "채널", "유형", "금액(원)", "상태"])];
    if (S.todo.length > 20) lines.push(`외 ${S.todo.length - 20}건`);
    return lines.join("\n");
  }

  // ---------- OPS에서 직접 적는 야간 기록(2026-12-02) ----------
  // 직원이 나이트 오딧에서 적어 파일로 보내던 예약 오류·컴플레인을 OPS에서 바로 적는다. 저장 모양은 파일로 받은 기록과 같다(관리자 화면이 그대로 읽음).
  // - 같은 가림 규칙(mask)·같은 유형·같은 상태. 기기 번호 자리는 "ops", 적은 사람 계정(uid)을 함께 남긴다 → 직원은 자기 기록만 읽고 고친다(DB 규칙 0017)
  // - 금액을 못 읽으면 0으로 넣지 않고 막는다. 정정 전·후와 증감이 서로 다르면 막는다(파일로 받을 때는 걸러내지 못하던 것)
  const OPS_DEV = "ops";
  const RE_TYPES = ["① 판매금액↔입금가 혼동", "② 중복 입력(2개 방)", "③ 예약 완전 누락", "④ 월경계 분할 오류", "⑤ 날짜 오입력", "⑥ 방 배정 불일치(vs 실PMS)", "⑦ 이상값/오타", "⑧ 정보 미기재", "⑨ 취소건 누락(플랫폼 취소인데 시트에 매출로 남음)", "⑩ 기타",
    "⑪ 환불 대기(취소됐고 환불·정산 전)"];   // 2026-12-03 OPS에서만 고르는 유형: 취소일과 환불 처리일 사이에 금액이 안 맞는 건(나이트 오딧 파일에는 없음 — 거기서는 ⑨·⑩에 적는다)
  const RE_STATUS = ["미해결", "확인필요", "보류", "해결"];
  const CH_FORM = ["아고다", "익스피디아", "부킹닷컴", "트립닷컴", "디다트래블", "웹베즈", "스테이션", "야놀자", "여기어때", "네이버", "에어비앤비", "트래블로카", "현장결제", "B2B", "기타"];
  const CPL = { cats: ["시설", "컴플레인", "기타"], types: ["냉방/난방", "수도/배관", "전기/조명", "전자기기/IT", "소음", "안전/보안", "청소/위생", "예약/정산", "직원응대", "기타"], sevs: ["일반", "주의", "긴급"], status: ["처리완료", "처리중", "보고필요"] };
  const newLid = now => (now || Date.now()).toString(36) + Math.random().toString(36).slice(2, 7);
  const opsId = (uid, lid) => docId(OPS_DEV + "_" + String(uid || "x").replace(/[^A-Za-z0-9]/g, "").slice(0, 8), lid);
  // 금액 칸: 비었으면 null, 숫자(쉼표·원 허용)면 숫자, 그 밖이면 오류
  function money(v, label) {
    const t = String(v == null ? "" : v).trim(); if (!t) return null;
    const c = t.replace(/[,\s원]/g, "");
    if (!/^-?\d+(\.\d+)?$/.test(c)) throw new Error(`${label}은 숫자로 적어 주세요(예: 120000). 지금 값: ${t}`);
    return Number(c);
  }
  // 화면에서 받은 값 → 저장할 기록. kind = "re"(예약 오류) | "cp"(시설·컴플레인). who = { uid, name }, prev = 고칠 때의 이전 기록
  function fromForm(kind, f, who, now, prev) {
    now = now || Date.now();
    const t = v => String(v == null ? "" : v).trim();
    const date = t(f.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("날짜를 골라 주세요.");
    if (date > kstYmd(now)) throw new Error("내일 이후 날짜로는 적을 수 없습니다. 날짜를 확인해 주세요.");
    if (t(f.content).length < 2) throw new Error("내용을 적어 주세요(무슨 일인지 한 줄).");
    const room = t(f.room).replace(/호$/, "");
    if (room && !/^[0-9A-Za-z가-힣 ,·\-]{1,30}$/.test(room)) throw new Error("객실 번호를 확인해 주세요(예: 1015).");
    const base = { localId: prev ? prev.lid : newLid(now), date, room, content: t(f.content), createdAt: prev ? prev.cAt : now, updatedAt: now, createdBy: prev ? prev.by : who.name, updatedBy: who.name };
    let r;
    if (kind === "re") {
      if (!RE_TYPES.includes(f.type)) throw new Error("유형을 골라 주세요.");
      const amount = money(f.amount, "영향 금액"), before = money(f.before, "정정 전 금액"), after = money(f.after, "정정 후 금액");
      if ((before === null) !== (after === null)) throw new Error("정정 전 금액과 정정 후 금액은 둘 다 적거나 둘 다 비워 주세요.");
      const d = dirOf(f.dir, null, null);
      if (before !== null && after !== null && before !== after && d && d !== (after > before ? "+" : "-")) throw new Error(`증감이 금액과 맞지 않습니다: 정정 전 ${won(before)}원 → 후 ${won(after)}원이면 ${after > before ? "증가" : "감소"}입니다.`);
      if (amount !== null && amount < 0) throw new Error("영향 금액은 크기만 적고, 늘었는지 줄었는지는 증감에서 골라 주세요.");
      const due = t(f.due); if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error("처리 예정일을 확인해 주세요.");
      if (due && due < date) throw new Error("처리 예정일이 기록 날짜보다 앞섭니다. 날짜를 확인해 주세요.");
      base.due = due;
      r = clean("reservationErrors", Object.assign(base, { type: f.type, platform: t(f.platform), amount: amount === null ? 0 : amount, impactDir: before !== null ? "" : d,
        amountBefore: before === null ? "" : before, amountAfter: after === null ? "" : after, status: RE_STATUS.includes(f.status) ? f.status : "미해결", remark: t(f.remark), errorBy: t(f.errorBy) }), { device: OPS_DEV });
    } else {
      if (!CPL.cats.includes(f.category)) throw new Error("구분을 골라 주세요.");
      if (!CPL.types.includes(f.type)) throw new Error("유형을 골라 주세요.");
      const time = t(f.time); if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("시각은 24시간제로 적어 주세요(예: 23:40).");
      const fuDone = t(f.followUpDone); if (fuDone && !/^\d{4}-\d{2}-\d{2}$/.test(fuDone)) throw new Error("후속 조치 완료일을 확인해 주세요.");
      r = clean("nightComplaints", Object.assign(base, { time, category: f.category, type: f.type, severity: CPL.sevs.includes(f.severity) ? f.severity : "일반", followUp: f.followUp === "필요" ? "필요" : "불필요",
        followUpDone: fuDone, action: t(f.action), handler: t(f.handler) || who.name, status: CPL.status.includes(f.status) ? f.status : "처리완료", note: t(f.remark) }), { device: OPS_DEV });
    }
    return Object.assign(r, { uid: String(who.uid || ""), direct: true }, kind === "re" ? { due: base.due || "" } : {});
  }
  // 저장: 새 기록은 한 번만, 고친 기록은 바뀐 칸과 이력을 남긴다
  async function saveDirect(Store, rec, who, prev, now) {
    now = now || Date.now();
    const id = prev ? prev.id : opsId(rec.uid, rec.lid);
    if (prev) rec = Object.assign({}, rec, { uid: prev.uid, lid: prev.lid });   // 고쳐도 처음 적은 사람의 기록으로 남는다
    if (!prev) {
      const ok = await Store.addOnce(COL.issue, id, Object.assign(noErr(rec), { inAt: now, log: [{ at: now, who: who.name, act: "기록" }] })); if (!ok) throw new Error("같은 기록이 이미 있습니다. 화면을 새로 고친 뒤 다시 해 주세요.");
      if (rec.errBy) await saveErr(Store, id, rec.uid, rec.errBy, "", who.name, now);   // 기입 오류자는 따로(0024)
      return { id, kind: "new" };
    }
    const nz = v => v == null || v === "" ? null : v;
    const ch = FORM_KEYS.filter(k => JSON.stringify(nz(prev[k])) !== JSON.stringify(nz(rec[k]))).map(k => [k, prev[k] == null ? null : prev[k], rec[k] == null ? null : rec[k]]);
    if (!ch.length) return { id, kind: "same" };
    const chI = ch.filter(c => c[0] !== "errBy"), chE = ch.find(c => c[0] === "errBy");
    if (chI.length) await Store.merge(COL.issue, id, Object.assign(noErr(rec), { log: [{ at: now, who: who.name, act: "수정", ch: chI.slice(0, 12).map(([k, a, b]) => [k, typeof a === "string" ? a.slice(0, 120) : a, typeof b === "string" ? b.slice(0, 120) : b]) }] }));
    if (chE) await saveErr(Store, id, prev.uid, chE[2], chE[1], who.name, now);
    return { id, kind: "upd", ch };
  }
  // 상태만 바꾸기(적은 사람·관리자). 예약 오류 = 미해결/확인필요/보류/해결, 시설·컴플레인 = 처리중/보고필요/처리완료
  async function setStatus(Store, x, stRaw, who, now) {
    now = now || Date.now();
    const s = x.src === "cp" ? cpState(stRaw, x.fu, x.fuDone) : reState(stRaw);
    if (x.stRaw === stRaw) return false;
    // dev·uid를 함께 보낸다: 저장 함수(ops_merge)는 "넣기"를 먼저 시도하므로, 이 두 칸이 없으면 DB 규칙 0017이 직원의 저장을 막는다
    await Store.merge(COL.issue, x.id, { dev: x.dev, uid: x.uid, stRaw, s, doneAt: s === "done" ? now : null, uAt: now, uBy: who.name, log: [{ at: now, who: who.name, act: "상태", ch: [["stRaw", x.stRaw || null, stRaw]] }] });
    return true;
  }
  // 처리 예정일만 바꾸기(관리자 · 적은 사람). 파일로 받은 기록에도 붙일 수 있다(파일에는 없는 칸이라 다시 받아도 지워지지 않는다). 수정 시각(uAt)은 건드리지 않는다 → 파일 정정 비교에 영향 없음
  async function setDue(Store, x, due, who, now) {
    now = now || Date.now(); due = String(due || "").trim();
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error("처리 예정일을 확인해 주세요.");
    if ((x.due || "") === due) return false;
    await Store.merge(COL.issue, x.id, { dev: x.dev, uid: x.uid, due, log: [{ at: now, who: who.name, act: "예정일", ch: [["due", x.due || null, due || null]] }] });
    return true;
  }
  // ---------- 아직 안 끝난 특이사항 전체(2026-12-03) ----------
  // 달과 상관없이 "해결·처리완료가 아닌" 기록을 모두 모은다(미해결 · 확인 필요 · 보류). 예: 12/4 취소 → 12/18 환불처럼 처리까지 시간이 걸려 그 사이 금액이 안 맞는 건.
  // 달 화면(month)은 그 달 기록만 보여 주고 보류는 "미처리"에서 빼므로, 지난달에서 넘어온 건·보류로 둔 건이 눈에서 사라진다 → 여기서 한 번에 본다.
  // 순서: 예정일 지남 → 오래된 것 → 금액 큰 것. ym = 지금 보는 달(그 달보다 앞선 기록 수 = 넘어온 것)
  const dayDiff = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
  function openAll(issues, now, ym) {
    const today = kstYmd(now || Date.now());
    const L = (issues || []).filter(x => x && x.date && x.s !== "done").map(x => Object.assign({}, x, { age: Math.max(0, dayDiff(x.date, today)), over: !!(x.due && x.due < today), left: x.due ? dayDiff(today, x.due) : null }))
      .sort((a, b) => (b.over - a.over) || (b.age - a.age) || ((b.amt || 0) - (a.amt || 0)) || String(a.id).localeCompare(String(b.id)));
    const re = L.filter(x => x.src === "re"), sum = (arr, d) => arr.filter(x => d === "" ? !x.dir : x.dir === d).reduce((a, x) => a + (x.amt || 0), 0);
    const plus = sum(re, "+"), minus = sum(re, "-"), undir = sum(re, "");
    const m = new Map();
    re.forEach(x => { const g = m.get(x.ch) || { k: x.ch, n: 0, net: 0, undir: 0, amt: 0 }; g.n++; g.amt += x.amt || 0; g.net += x.dir === "+" ? x.amt : x.dir === "-" ? -x.amt : 0; if (!x.dir) g.undir += x.amt || 0; m.set(x.ch, g); });
    return { L, n: L.length, re: re.length, cp: L.length - re.length, plus, minus, net: plus - minus, undir, hasDir: re.some(x => x.dir),
      over: L.filter(x => x.over).length, noDue: re.filter(x => !x.due).length, hold: L.filter(x => x.s === "hold").length, old30: L.filter(x => x.age >= 30).length,
      carried: ym ? L.filter(x => x.date.slice(0, 7) < ym).length : 0, oldest: L.reduce((a, x) => Math.max(a, x.age), 0),
      byCh: [...m.values()].sort((a, b) => b.amt - a.amt || b.n - a.n || a.k.localeCompare(b.k)), today };
  }
  function openHeadline(O) {
    if (!O.n) return "아직 안 끝난 특이사항 없음";
    const amt = O.hasDir || !O.undir ? `금액 영향 ${signed(O.net)}원${O.undir ? `(방향 미기록 ${won(O.undir)}원 별도)` : ""}` : `영향 금액 ${won(O.undir)}원(증감 방향 미기록)`;
    return `아직 안 끝난 특이사항 ${O.n}건 · ${amt}${O.over ? ` · 예정일 지남 ${O.over}건` : ""}${O.carried ? ` · 지난달 이전에서 넘어온 것 ${O.carried}건` : ""} · 가장 오래된 것 ${O.oldest}일째`;
  }
  function openText(O) {
    if (!O.n) return "";
    const amtOf = x => x.amt ? (x.dir ? signed(x.dir === "-" ? -x.amt : x.amt) : won(x.amt)) : "-";
    const lines = [`[아직 안 끝난 특이사항 전체 · ${mdOf(O.today)} 기준] ${openHeadline(O)}`, "달과 상관없이 해결되지 않은 기록 전부(미해결 · 확인 필요 · 보류). 이 건들이 끝나기 전에는 예약표 매출과 플랫폼 정산 금액이 서로 안 맞을 수 있습니다.", "",
      ["발생일", "며칠째", "객실", "채널", "유형", "금액(원)", "처리 예정일", "상태", "내용"].join("\t")]
      .concat(O.L.slice(0, 60).map(x => [mdOf(x.date), x.age + "일", x.room || "-", x.src === "cp" ? (x.cat || "컴플레인") : (x.ch || "-"), x.type, amtOf(x), x.due ? mdOf(x.due) + (x.over ? "(지남)" : "") : "-", STATE_LABEL[x.s], String(x.content || "").replace(/\s+/g, " ").slice(0, 80)].join("\t")));
    if (O.L.length > 60) lines.push(`외 ${O.L.length - 60}건`);
    if (O.byCh.length) lines.push("", "■ 채널별(예약 오류)", ["채널", "건수", "금액 영향(원)"].join("\t"), ...O.byCh.map(g => [g.k, g.n, g.net || !g.undir ? signed(g.net) + (g.undir ? ` (방향 미기록 ${won(g.undir)})` : "") : won(g.undir) + " (방향 미기록)"].join("\t")));
    return lines.join("\n");
  }
  // 야간 기록 마감(그 밤 근무를 끝냈다는 표시). 기록이 0건이면 "이상 없음". 관리자 화면의 "받은 날"에 잡힌다
  const closeId = (uid, shift) => safeId("imp_" + OPS_DEV + "_" + String(uid || "x").replace(/[^A-Za-z0-9]/g, "").slice(0, 8) + "_" + shift);
  async function closeShift(Store, who, shift, n, now) {
    now = now || Date.now();
    const rec = { file: "OPS 직접 기록", by: who.name, dev: OPS_DEV, uid: String(who.uid || ""), exportedAt: now, shift, build: "ops", noIssue: !n, total: n, n: { new: n, upd: 0, same: 0 }, at: now, admin: "", direct: true };
    const id = closeId(who.uid, shift);
    const first = await Store.addOnce(COL.imp, id, rec);
    if (!first) await Store.merge(COL.imp, id, { dev: OPS_DEV, uid: rec.uid, noIssue: !n, total: n, n: rec.n, exportedAt: now, lastAt: now, by: who.name });
    return { id, again: !first };
  }

  OPS.NA = { COL, KIND, mask, parse, plan, apply, month, headline, basisText, reportText, amountText, docId, shiftOf, kstYmd, reType, chName, STATE_LABEL, FIELD_LABEL, won, signed, mdOf, openAll, openHeadline, openText, setDue,
    OPS_DEV, RE_TYPES, RE_STATUS, CH_FORM, CPL, fromForm, saveDirect, setStatus, closeShift, closeId, opsId, withErr, saveErr };
})(typeof window !== "undefined" ? window : globalThis);
