/* [web] 2026-12-15 인보이스 자동 생성(대표 지시 · 결정 251~256, docs/인보이스-자동생성-설계메모.md) — DB 변경 없음
   - 객실 창 「예약자 정보」의 [인보이스](프론트 · 관리 · OWNER 개인 계정만, 254 = 가) → 창 하나.
   - 손님 이름 · 예약번호 · 연락처 · 입퇴실 · 객실 · 타입 = 이미 열린 객실 창 값(guest_get 화면 메모리)으로 채움(251 = 가). 직원은 금액 + 통화만.
     결제 문구를 붙여 넣으면 금액 · 통화를 찾아 채움(화면 안 규칙만, 사진 글자 읽기 · 외부 AI 없음). 붙여 넣은 글은 저장하지 않는다.
   - 내보내기 = 인쇄(PDF로 저장) · Word(.doc) (252 = 가). 발행 기록 = audit_note 한 줄(객실 · 통화 · 금액 · 형식, 253 = 가).
     손님 이름 · 예약번호 · 파일은 서버 · 이 기기 저장(localStorage)에 남기지 않는다.
   - 발행처(숙소 이름 · 주소 · 대표자 · 사업자번호 등) = 설정 settings/main.invoice 한 곳(원칙 4). 고치는 사람 = SYSTEM OWNER(서버 규칙 0032).
   - 통화(255 = 가): 목록에서 고름, 원 · 엔 · 동 소수 없음 · 그 밖 둘째 자리, 환산 없음 */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CUR = [["KRW", "원 KRW", 0], ["USD", "달러 USD", 2], ["EUR", "유로 EUR", 2], ["JPY", "엔 JPY", 0], ["CNY", "위안 CNY", 2], ["GBP", "파운드 GBP", 2], ["HKD", "홍콩달러 HKD", 2],
    ["TWD", "대만달러 TWD", 2], ["SGD", "싱가포르달러 SGD", 2], ["AUD", "호주달러 AUD", 2], ["CAD", "캐나다달러 CAD", 2], ["THB", "바트 THB", 2], ["VND", "동 VND", 0]];
  const DEC = Object.fromEntries(CUR.map(c => [c[0], c[2]]));
  // [web] 2026-12-17 대표 "발행처 정보 자동으로 준 양식으로 반영해줘": 지금 쓰는 인보이스 템플릿(구글 문서)의 칸을 그대로 —
  //   머리 두 줄(상호 · 영문/한글 이름) · 부가세 안내 줄 · Account/Company/Address/E-Mail 기본값을 더함. 값은 설정(settings/main.invoice)에만
  const ISSUER = [["name", "숙소 이름(상호)"], ["name2", "둘째 줄(영문 · 한글 이름)"], ["addr", "주소"], ["email", "이메일"], ["tel", "전화"], ["fax", "팩스"], ["ceo", "대표자"], ["bizNo", "사업자등록번호"],
    ["vat", "부가세 안내 줄(머리 아래)"], ["dAcct", "Account 기본값"], ["dCompany", "Company 기본값"], ["dAddr", "Address 기본값"], ["dEmail", "E-Mail 기본값"], ["note", "책임 문구(아래쪽)"]];
  const NEED = ["name", "addr", "ceo", "bizNo"];
  const MAXL = 6;

  // ── 금액 · 통화 ───────────────────────────────────────────
  const dec = c => (DEC[c] == null ? 2 : DEC[c]);
  const round = (n, c) => { const k = Math.pow(10, dec(c)); return Math.round(n * k) / k; };
  const fmt = (n, c) => (isFinite(n) ? Number(n) : 0).toLocaleString("en-US", { minimumFractionDigits: dec(c), maximumFractionDigits: dec(c) });
  // "1,234.50" · "1.234,50" · "1 234,50" · "12,000" → 숫자
  function num(s, c) {
    s = String(s || "").replace(/[\s ']/g, "");
    if (!/\d/.test(s)) return NaN;
    const lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
    if (lc >= 0 && ld >= 0) { const d = lc > ld ? "," : "."; s = s.split(d === "," ? "." : ",").join(""); if (d === ",") s = s.replace(",", "."); }
    else if (lc >= 0) { const tail = s.length - lc - 1, groups = s.split(",").length - 1; s = (groups === 1 && tail <= 2 && dec(c) > 0) ? s.replace(",", ".") : s.split(",").join(""); }   // 12,50 = 소수 · 12,000 = 천 단위
    else if (ld >= 0) { const tail = s.length - ld - 1, groups = s.split(".").length - 1; if (groups > 1 || tail === 3) s = s.split(".").join(""); }   // 1.234.567 · 12.500 = 천 단위
    const n = parseFloat(s); return isFinite(n) ? n : NaN;
  }
  // 통화 찾기(코드 · 기호 · 한글). 앞에 있는 것부터, 같은 자리면 긴 표기 우선
  const CPAT = [["HKD", /HK\$|HKD|홍콩\s?달러/i], ["TWD", /NT\$|TWD|대만\s?달러/i], ["SGD", /S\$|SGD|싱가포르\s?달러/i], ["AUD", /A\$|AUD|호주\s?달러/i], ["CAD", /C\$|CAD|캐나다\s?달러/i],
    ["KRW", /₩|￦|KRW|(?:\d|\s)원(?![가-힣])|\bwon\b/i], ["JPY", /JPY|円|(?:\d|\s)엔(?![가-힣])|\byen\b/i], ["CNY", /CNY|RMB|元|위안/i], ["EUR", /€|EUR|유로|\beuros?\b/i], ["GBP", /£|GBP|파운드/i],
    ["THB", /฿|THB|바트/i], ["VND", /₫|VND|\bdong\b/i], ["USD", /US\$|USD|\$|달러|dollars?/i], ["JPY", /¥|￥/]];
  function findCur(t) {
    let best = null;
    CPAT.forEach(([c, re]) => { const m = re.exec(t); if (m && (!best || m.index < best.i)) best = { c, i: m.index }; });
    return best ? best.c : "";
  }
  const KEY = /total|합계|총액|총\s*금액|결제\s*금액|결제|paid|payment|amount|charged|청구|grand|금액|합\s*계/i;
  const NOT = /(\d{4}[-./]\d{1,2}[-./]\d{1,2})|(\d{1,2}[-./]\d{1,2}[-./]\d{2,4})|(\d{2,4}[- ]\d{3,4}[- ]\d{4})|(\d{1,2}:\d{2})/g;
  // 붙여 넣은 결제 문구 → { cur, amount } (못 찾으면 빈 값). 글은 어디에도 남기지 않는다
  function parse(text) {
    const t = String(text || "").slice(0, 4000);
    const cur = findCur(t);
    const lines = t.split(/\r?\n/).map(l => l.replace(NOT, " "));
    const pick = (ls, needCur) => {
      let best = NaN;
      ls.forEach(l => {
        const re = /([₩￦$€£¥￥฿₫]|US\$|HK\$|NT\$|S\$|A\$|C\$|[A-Z]{3})?\s*(\d{1,3}(?:[,.\s ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(원|엔|円|元|[A-Z]{3})?/g;
        let m;
        while ((m = re.exec(l))) {
          const raw = m[2], digits = raw.replace(/\D/g, "");
          if (!/[,.\s]/.test(raw) && digits.length >= 7 && !m[1] && !m[3]) continue;   // 예약번호 · 카드번호 꼴
          if (needCur && !m[1] && !m[3] && !/[,.]/.test(raw)) continue;
          const n = num(raw, cur || "USD");
          if (isFinite(n) && n > 0 && (!isFinite(best) || n > best)) best = n;
        }
      });
      return best;
    };
    let a = pick(lines.filter(l => KEY.test(l)), false);
    if (!isFinite(a)) a = pick(lines, true);
    return { cur, amount: isFinite(a) ? round(a, cur || "USD") : null };
  }

  // ── 상태 ───────────────────────────────────────────────
  const S = { d: null, msg: "", info: "", setOpen: false };
  const setGet = () => { try { return (G.OPS_SET && G.OPS_SET.get && G.OPS_SET.get()) || {}; } catch (e) { return {}; } };
  const issuer = () => Object.assign({}, setGet().invoice || {});
  const owner = () => !!(OPS.Auth && OPS.Auth.owner);
  const can = () => !!(OPS.Guest && OPS.Guest.can && OPS.Guest.can());
  const ymd = () => { const t = new Date(Date.now() + 9 * 3600e3); return t.toISOString().slice(0, 10); };
  const nights = (a, b) => { const x = Date.parse(a + "T00:00:00Z"), y = Date.parse(b + "T00:00:00Z"); return isFinite(x) && isFinite(y) && y > x ? Math.round((y - x) / 864e5) : 0; };

  // 객실 창 단추(app.js guestBox가 부름). sp = {start, co} · 없으면 단추 없음
  function btn(id, sp, info) {
    if (!can()) return "";
    return `<button type="button" class="btn sm" data-inv="${esc(id)}" data-ci="${esc((sp && sp.start) || "")}" data-out="${esc((sp && sp.co) || "")}" data-no="${esc((info && info.no) || "")}" data-type="${esc((info && info.type) || "")}" data-date="${esc((info && info.date) || "")}">인보이스</button>`;
  }

  function dlg() {
    let d = document.getElementById("invDlg");
    if (!d) { d = document.createElement("dialog"); d.id = "invDlg"; d.className = "invdlg"; d.setAttribute("aria-label", "인보이스 만들기"); document.body.appendChild(d); }
    return d;
  }
  function open(b) {
    if (!can()) return;
    const id = b.dataset.inv, date = b.dataset.date;
    const x = OPS.Guest.peek(id, date), r = (x && x.row) || {};
    const ci = r.ci || b.dataset.ci || "", co = r.out || b.dataset.out || "", n = nights(ci, co);
    S.d = {
      room: id, date: date || "", no: b.dataset.no || "", type: b.dataset.type || "", rooms: b.dataset.no || "",
      name: r.name || "", resNo: r.resNo || "", phone: (r.phone1 && OPS.Guest.show(r.phone1)) || "", ci, co,
      company: issuer().dCompany || "", account: issuer().dAcct || "", addr: issuer().dAddr || "", email: issuer().dEmail || "", cur: "KRW", paste: "",
      lines: [{ date: ci && co ? `${ci} ~ ${co}` : "", desc: n ? `Accommodation (${n} night${n > 1 ? "s" : ""})` : "Accommodation", amt: "" }]
    };
    S.msg = ""; S.info = ""; S.dl = null; S.busy = false; S.gOff = !gCan(); S.setOpen = owner() && !NEED.every(k => issuer()[k]);
    draw(); const d = dlg(); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
    const f = d.querySelector("#invPaste"); if (f) f.focus();
  }
  const total = () => (S.d ? round(S.d.lines.reduce((s, l) => s + (isFinite(num(l.amt, S.d.cur)) ? num(l.amt, S.d.cur) : 0), 0), S.d.cur) : 0);

  function draw() {
    const d = dlg(), D = S.d; if (!D) return;
    const I = issuer(), miss = NEED.filter(k => !I[k]);
    const inp = (k, label, extra) => `<label>${label}<input data-ik="${k}" value="${esc(D[k])}" autocomplete="off" data-noi18n${extra || ""}></label>`;
    const iss = !S.gOff ? `<p class="sub">원본 양식(구글 「인보이스 템플릿」) 그대로 만듭니다 — 발행처 · 로고 · 서명란은 원본 그대로.</p>` : miss.length
      ? `<p class="rhwarn" role="alert">발행처 정보가 비어 있습니다(${miss.map(k => ISSUER.find(z => z[0] === k)[1]).join(" · ")}). ${owner() ? "아래 「발행처 정보」를 채워 저장하세요." : "SYSTEM OWNER에게 설정을 요청하세요 — 채워지기 전에는 발행할 수 없습니다."}</p>`
      : `<p class="sub">발행처: <b data-noi18n>${esc(I.name)}</b>${owner() ? "" : " · 고치기는 SYSTEM OWNER"}</p>`;
    const setBox = owner() && S.gOff ? `<details class="invset"${S.setOpen ? " open" : ""}><summary>발행처 정보(SYSTEM OWNER · 모든 인보이스에 같이 쓰임)</summary>
        <form id="invSetForm">${ISSUER.map(([k, l]) => k === "note" ? `<label>${l}<textarea data-sk="${k}" rows="2" maxlength="400" data-noi18n>${esc(I[k] || "")}</textarea></label>` : `<label>${l}<input data-sk="${k}" maxlength="120" value="${esc(I[k] || "")}" autocomplete="off" data-noi18n></label>`).join("")}
        <div class="acts"><button class="btn" type="submit">발행처 정보 저장</button></div></form></details>` : "";
    const rows = D.lines.map((l, i) => `<div class="invline" data-li="${i}">
        <label>날짜<input data-lk="date" value="${esc(l.date)}" maxlength="40" data-noi18n></label>
        <label>내용(Description)<input data-lk="desc" value="${esc(l.desc)}" maxlength="80" data-noi18n></label>
        <label>금액<input data-lk="amt" value="${esc(l.amt)}" inputmode="decimal" maxlength="20" data-noi18n></label>
        ${D.lines.length > 1 ? `<button type="button" class="btn sm" data-invdel="${i}" aria-label="이 줄 빼기">빼기</button>` : ""}</div>`).join("");
    d.innerHTML = `<div class="invbox">
      <div class="invhead"><h3>인보이스 만들기</h3><button type="button" class="btn sm" data-invclose="1">닫기</button></div>
      <p class="sub">손님 · 예약 · 객실은 예약자 정보에서 채웠습니다. <b>금액과 통화만</b> 넣고 → [PDF 저장 · 인쇄] 또는 [Word 받기].</p>
      ${iss}${setBox}
      <div class="invpaste"><label>결제 문구 붙여 넣기(선택)<textarea id="invPaste" rows="3" maxlength="4000" placeholder="예: Total paid USD 1,234.50 — 붙여 넣으면 금액 · 통화를 찾아 아래에 넣습니다" data-noi18n>${esc(D.paste)}</textarea></label>
        ${S.info ? `<p class="invinfo" role="status">${esc(S.info)}</p>` : ""}</div>
      <div class="invgrid">
        ${inp("name", "Guest Name(손님 이름)")}${inp("resNo", "Booking No.(예약번호)")}
        ${inp("ci", "Arrival(입실)", ' placeholder="YYYY-MM-DD"')}${inp("co", "Departure(퇴실)", ' placeholder="YYYY-MM-DD"')}
        ${inp("no", "Room No.(호수)")}${inp("type", "Room Type(타입)")}
        ${inp("phone", "Contact No.(연락처)")}${inp("rooms", "객실 목록(여러 객실이면 쉼표 — 예: 1203,1204)")}
      </div>
      <details class="invopt"><summary>추가 칸(선택): Company · Account · Address · E-Mail</summary><div class="invgrid">
        ${inp("company", "Company")}${inp("account", "Account")}${inp("addr", "Address")}${inp("email", "E-Mail")}</div></details>
      <div class="invcur"><label>통화<select id="invCur">${CUR.map(c => `<option value="${c[0]}"${c[0] === D.cur ? " selected" : ""}>${esc(c[1])}</option>`).join("")}</select></label>
        <span class="sub">${dec(D.cur) ? "소수 둘째 자리까지" : "소수 없음"} · 환산하지 않습니다</span></div>
      <div class="invlines">${rows}${D.lines.length < MAXL ? `<button type="button" class="btn sm" data-invadd="1">+ 줄 추가</button>` : ""}</div>
      <p class="invtotal">Total Amount <b id="invTotal" data-noi18n>${esc(D.cur)} ${esc(fmt(total(), D.cur))}</b></p>
      ${S.msg ? `<p class="invmsg" role="status">${esc(S.msg)}</p>` : ""}
      ${S.dl ? `<p class="invdl"><a class="btn" href="${esc(S.dl.url)}" download="${esc(S.dl.name)}" data-noi18n>${esc(S.dl.name)} 다시 받기</a></p>` : ""}
      ${S.gOff ? `<div class="acts"><button type="button" class="btn main" data-invgo="pdf">화면 인쇄(예비) · PDF 저장</button><button type="button" class="btn" data-invgo="word">Word 받기(예비)</button></div>`
        : `<div class="acts"><button type="button" class="btn main" data-invgo="gpdf"${S.busy ? " disabled" : ""}>원본 양식 PDF 받기</button><button type="button" class="btn" data-invgo="gdocx"${S.busy ? " disabled" : ""}>원본 양식 Word 받기</button></div>`}
      <p class="sub">손님 이름 · 예약번호 · 파일은 OPS에 저장하지 않습니다. 발행했다는 사실(객실 · 통화 · 금액)만 감사 기록에 남습니다.</p>
    </div>`;
  }
  function refreshTotal() { const t = document.getElementById("invTotal"); if (t && S.d) t.textContent = S.d.cur + " " + fmt(total(), S.d.cur); }

  // ── 문서(A4 한 장) ───────────────────────────────────────
  // R = 문서 뿌리 선택자: Word 파일은 body, 화면 인쇄는 #invPrint(이 페이지 안 인쇄 전용 칸)
  function docCss(R) {
    return `${R}{font-family:"Malgun Gothic","Apple SD Gothic Neo",Arial,sans-serif;color:#111;font-size:10.5pt;margin:0;background:#fff}
      ${R} .pg{width:180mm;margin:0 auto;padding:12mm 0}${R} h1{font-size:22pt;letter-spacing:.12em;text-align:center;margin:0 0 6mm;color:#111}
      ${R} .iss{text-align:center;font-size:9.5pt;line-height:1.5;margin-bottom:6mm}${R} .iss b{font-size:12pt}
      ${R} table{width:100%;border-collapse:collapse;margin-bottom:5mm}${R} th,${R} td{border:1px solid #444;padding:2mm 2.5mm;vertical-align:top;text-align:left;color:#111}
      ${R} .info th{width:32mm;background:#f2f2f2;font-weight:600}${R} .items th{background:#f2f2f2}${R} .r{text-align:right;white-space:nowrap}
      ${R} .tot td{font-weight:700;font-size:12pt}${R} .sig{margin-top:12mm;display:flex;justify-content:space-between;gap:10mm}
      ${R} .sig div{flex:1;border-top:1px solid #444;padding-top:2mm;text-align:center;font-size:9pt}${R} .note{font-size:8.5pt;color:#333;margin-top:6mm;white-space:pre-wrap}`;
  }
  function docBody() {
    const D = S.d, I = issuer(), T = total();
    const row = (k, v) => `<tr><th>${k}</th><td>${esc(v) || "&nbsp;"}</td></tr>`;
    const ref = [D.name, D.type, D.no].filter(Boolean).map(esc).join("<br>");
    const lines = D.lines.filter(l => l.date || l.desc || l.amt).map(l => `<tr><td>${esc(l.date)}</td><td>${esc(l.desc)}</td><td class="r">${isFinite(num(l.amt, D.cur)) ? esc(D.cur + " " + fmt(round(num(l.amt, D.cur), D.cur), D.cur)) : ""}</td><td>${ref}</td></tr>`).join("");
    const half = (a) => `<table class="info">${a.join("")}</table>`;
    return `<div class="pg"><h1>INVOICE</h1>
      <div class="iss"><b>${esc(I.name)}</b>${I.name2 ? `<br>${esc(I.name2)}` : ""}<br>${esc(I.addr)}${I.email ? `<br>${esc(I.email)}` : ""}<br>${[I.tel && "Tel. " + I.tel, I.fax && "Fax. " + I.fax].filter(Boolean).map(esc).join(" · ")}<br>${[I.ceo && "CEO " + I.ceo, I.bizNo && "Business Reg. No. " + I.bizNo].filter(Boolean).map(esc).join(" · ")}${I.vat ? `<br><i>${esc(I.vat)}</i>` : ""}</div>
      ${half([row("Guest Name", D.name), row("Booking No.", D.resNo), row("Account", D.account), row("Company", D.company), row("Arrival", D.ci), row("Departure", D.co), row("Address", D.addr), row("E-Mail", D.email), row("Contact No.", D.phone), row("Date of Issue", ymd())])}
      <table class="items"><tr><th style="width:34mm">Date</th><th>Description</th><th style="width:36mm">Amount</th><th style="width:42mm">Reference</th></tr>${lines}
      <tr class="tot"><td colspan="2" class="r">Total Amount</td><td class="r">${esc(D.cur + " " + fmt(T, D.cur))}</td><td></td></tr></table>
      <div class="sig"><div>Guest Signature</div><div>Authorized Signature<br>${esc(I.name)}</div></div>
      ${I.note ? `<p class="note">${esc(I.note)}</p>` : ""}</div>`;
  }
  function docHtml(word) {
    const css = docCss("body") + "@page{size:A4;margin:10mm}", body = docBody();
    return word
      ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Invoice</title><style>${css}</style></head><body>${body}</body></html>`
      : `<!doctype html><html><head><meta charset="utf-8"><title>Invoice</title><style>${css}</style></head><body>${body}</body></html>`;
  }
  const fileName = ext => `Invoice_${(S.d.no || "room").replace(/[^0-9A-Za-z가-힣-]/g, "")}_${ymd().replace(/-/g, "")}.${ext}`;

  // 내보내기 창구(시험이 바꿔 끼울 수 있음)
  // [web] 2026-12-17 Safari "pdf 저장 및 다운 인쇄가 먹통"(대표 지적, Ops 9기 전달) 고침:
  //   전에는 0×0 숨긴 iframe에 그리고 250ms 뒤(타이머) iframe.print() → Safari는 누른 직후가 아닌 인쇄를 막거나 빈 쪽을 냄.
  //   이제 이 페이지 안 인쇄 전용 칸(#invPrint)에 그리고, 누른 그 자리에서(같은 클릭 처리 안) window.print() 1번.
  //   인쇄할 때는 #invPrint만 보이고 나머지(열린 창 포함)는 숨김(@media print). 화면에서는 #invPrint가 안 보인다.
  //   Word 받기: 내려받기 링크를 열린 창(<dialog>) 안에 붙여 누름(모달 창 밖 요소는 Safari에서 눌리지 않는 inert) · 파일 주소는 60초 뒤 지움(바로 지우면 Safari 내려받기 실패)
  const PRINT_CSS = `@media screen{#invPrint{display:none!important}}
    @media print{html,body{background:#fff!important;margin:0!important;padding:0!important;min-height:0!important;height:auto!important;overflow:visible!important}
      body>*:not(#invPrint){display:none!important}#invPrint{display:block!important}@page{size:A4;margin:10mm}}`;
  const IO = {
    print() {
      let box = document.getElementById("invPrint");
      if (!box) { box = document.createElement("div"); box.id = "invPrint"; box.setAttribute("aria-hidden", "true"); document.body.appendChild(box); }
      box.innerHTML = `<style>${PRINT_CSS}${docCss("#invPrint")}</style>${docBody()}`;
      G.print();
    },
    save(html, name) {
      const blob = new Blob(["\ufeff", html], { type: "application/msword" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.rel = "noopener"; a.style.display = "none";
      (document.getElementById("invDlg") || document.body).appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60e3);
    }
  };

  function go(kind) {
    const D = S.d; if (!D) return;
    const I = issuer(), miss = NEED.filter(k => !I[k]), T = total(), why = [];
    if (miss.length) why.push("발행처 정보");
    if (!String(D.name).trim()) why.push("손님 이름");
    if (!(T > 0)) why.push("금액");
    if (D.lines.some(l => String(l.amt).trim() && !isFinite(num(l.amt, D.cur)))) why.push("금액 모양(숫자만)");
    if (why.length) { S.msg = `먼저 채워 주세요: ${why.join(" · ")}`; draw(); return; }
    // 기록 · 안내 줄을 먼저 그린 뒤, 같은 클릭 처리 안에서 바로 내보낸다(Safari: 누른 직후여야 인쇄 · 내려받기 허용)
    try { if (OPS.Audit) OPS.Audit.note("invoice", { kind: "invoice", room: D.room, target: D.cur, n: T, fmt: kind }); } catch (e) {}
    S.msg = kind === "word" ? `✓ Word 파일을 받았습니다(${fileName("doc")}) — 메일 · 메신저로 손님에게 보내세요.` : "✓ 인쇄 창을 열었습니다 — 「PDF로 저장」(맥: 왼쪽 아래 PDF ▾)을 고르면 파일이 됩니다.";
    draw();
    if (kind === "word") IO.save(docHtml(true), fileName("doc")); else IO.print();
  }

  // ── 원본 양식(구글 문서) 경로 — 대표 결정 260 = 가(2026-12-17 "기존 폼 그대로 사용해야하는데 그냥 그대로 입력값만 넣고 저장하거나 출력가능하게") ──
  //   서버 함수 invoice-make → 회사 계정 스크립트(Invoice.gs)가 「인보이스 템플릿」 사본에 값을 채워 PDF · Word로 돌려줌. 이 화면은 파일만 받는다.
  //   서버 함수가 없거나(배포 전) 연결이 꺼져 있으면(503 off) 예비 = 화면 인쇄(위 IO.print) · Word(.doc)
  const gCan = () => !!(OPS.SB && OPS.SB.functions && typeof OPS.SB.functions.invoke === "function");
  const md = iso => (/^\d{4}-(\d{2})-(\d{2})$/.test(iso || "") ? iso.slice(5, 7) + "/" + iso.slice(8, 10) : String(iso || ""));
  function gValues() {
    const D = S.d, list = String(D.rooms || D.no || "").split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
    return { GUEST: D.name, BOOKING: D.resNo, ACCOUNT: D.account, COMPANY: D.company, ADDRESS: D.addr, EMAIL: D.email,
      ROOMNO: list.length > 1 ? list.length + " ROOM" : (list[0] || D.no), ARRIVAL: md(D.ci), DEPARTURE: md(D.co), CONTACT: D.phone,
      RES_NAME: D.name, ROOM_TYPE: D.type, ROOMS: list.join(","), TOTAL: D.cur + " " + fmt(total(), D.cur) };
  }
  async function gError(error) {
    let o = null;
    try { const res = error && error.context; if (res && typeof res.json === "function") o = await res.json(); } catch (e) {}
    return { t: (o && o.error) || "원본 양식으로 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.", off: !!(o && o.code === "off") || /Failed to send|not found|404/i.test(String(error && error.message || "")) };
  }
  async function gGo(f) {
    const D = S.d; if (!D || S.busy) return;
    const T = total(), why = [];
    if (!String(D.name).trim()) why.push("손님 이름");
    if (!(T > 0)) why.push("금액");
    if (D.lines.some(l => String(l.amt).trim() && !isFinite(num(l.amt, D.cur)))) why.push("금액 모양(숫자만)");
    if (why.length) { S.msg = `먼저 채워 주세요: ${why.join(" · ")}`; draw(); return; }
    const v = gValues(), key = JSON.stringify(v);
    const body = { room: D.room, date: D.date, fmt: f };
    if (D.made && D.made.key === key) body.fileId = D.made.fileId; else body.v = v;   // 같은 값이면 만든 파일을 다른 형식으로만(새로 복사 안 함)
    S.busy = true; S.msg = "원본 양식으로 만드는 중… (10~30초)"; draw();
    let data = null, err = null;
    try { const r = await OPS.SB.functions.invoke("invoice-make", { body }); data = r.data; err = r.error; } catch (e) { err = e; }
    S.busy = false;
    if (!S.d) return;   // 그 사이 창을 닫음
    if (err || !data || !data.b64) {
      const w = err ? await gError(err) : { t: "원본 양식으로 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.", off: false };
      if (w.off) { S.gOff = true; S.msg = "원본 양식 연결이 아직 준비되지 않았습니다 — 아래 [화면 인쇄(예비)]로 만들 수 있습니다."; }
      else S.msg = w.t;
      draw(); return;
    }
    D.made = { key, fileId: data.fileId };
    const bin = atob(data.b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    if (S.dl) { try { URL.revokeObjectURL(S.dl.url); } catch (e) {} }
    S.dl = { url: URL.createObjectURL(new Blob([u8], { type: data.mime || "application/octet-stream" })), name: String(data.name || ("Invoice." + f)).replace(/[\\/:*?"<>|]/g, " ") };
    try { if (OPS.Audit) OPS.Audit.note("invoice", { kind: "invoice", room: D.room, target: D.cur, n: T, fmt: f }); } catch (e) {}
    S.msg = f === "pdf" ? "✓ 원본 양식 PDF를 받았습니다 — 열어서 인쇄하거나 손님에게 보내세요. 파일은 구글 「인보이스」 폴더에도 남습니다." : "✓ 원본 양식 Word를 받았습니다 — 구글 「인보이스」 폴더에도 남습니다.";
    draw();
    const a = document.createElement("a"); a.href = S.dl.url; a.download = S.dl.name; a.style.display = "none";
    (document.getElementById("invDlg") || document.body).appendChild(a); a.click(); setTimeout(() => a.remove(), 1000);   // 안 받아지면 위 [다시 받기]
  }

  async function saveIssuer(form) {
    if (!owner() || !G.OPS_SET || !G.OPS_SET.save) return;
    const v = {}; form.querySelectorAll("[data-sk]").forEach(e => { const t = String(e.value || "").trim(); if (t) v[e.dataset.sk] = t.slice(0, e.dataset.sk === "note" ? 400 : 120); });
    try { await G.OPS_SET.save({ invoice: v }); S.msg = "✓ 발행처 정보를 저장했습니다 — 모든 인보이스에 같이 쓰입니다."; S.setOpen = false; }
    catch (e) { S.msg = "발행처 정보를 저장하지 못했습니다: " + ((e && e.message) || e); }
    draw();
  }

  // ── 이벤트 ───────────────────────────────────────────────
  if (typeof document !== "undefined") {
    document.addEventListener("click", e => {
      const t = e.target.closest && e.target.closest("[data-inv],[data-invclose],[data-invadd],[data-invdel],[data-invgo]"); if (!t) return;
      if (t.dataset.inv) { e.preventDefault(); open(t); return; }
      if (!S.d) return;
      e.preventDefault();
      if (t.dataset.invclose) { const d = dlg(); if (d.open) d.close(); S.d = null; if (S.dl) { try { URL.revokeObjectURL(S.dl.url); } catch (x) {} S.dl = null; } const pb = document.getElementById("invPrint"); if (pb) pb.remove(); return; }   // 인쇄 칸의 손님 값도 함께 지움
      if (t.dataset.invadd) { if (S.d.lines.length < MAXL) S.d.lines.push({ date: "", desc: "", amt: "" }); draw(); return; }
      if (t.dataset.invdel != null) { S.d.lines.splice(+t.dataset.invdel, 1); draw(); return; }
      if (t.dataset.invgo === "gpdf" || t.dataset.invgo === "gdocx") { gGo(t.dataset.invgo === "gpdf" ? "pdf" : "docx"); return; }
      if (t.dataset.invgo) go(t.dataset.invgo);
    });
    document.addEventListener("input", e => {
      if (!S.d || !e.target.closest || !e.target.closest("#invDlg")) return;
      const el = e.target;
      if (el.dataset.ik) { S.d[el.dataset.ik] = el.value; return; }
      if (el.dataset.lk) { const i = +el.closest("[data-li]").dataset.li; S.d.lines[i][el.dataset.lk] = el.value; if (el.dataset.lk === "amt") refreshTotal(); return; }
      if (el.id === "invPaste") S.d.paste = el.value;
    });
    document.addEventListener("change", e => {
      if (!S.d || !e.target.closest || !e.target.closest("#invDlg")) return;
      if (e.target.id === "invCur") { S.d.cur = e.target.value; draw(); return; }
      if (e.target.id === "invPaste") readPaste(e.target.value);
    });
    // 붙여 넣는 순간 바로 읽기(누름 0) — 값은 다음 틱에 들어온다
    document.addEventListener("paste", e => { if (S.d && e.target && e.target.id === "invPaste") setTimeout(() => readPaste(e.target.value), 0); });
    document.addEventListener("submit", e => { if (e.target && e.target.id === "invSetForm") { e.preventDefault(); saveIssuer(e.target); } });
  }
  function readPaste(v) {
        S.d.paste = v;
        const p = parse(v);
        if (p.cur) S.d.cur = p.cur;
        if (p.amount != null) S.d.lines[0].amt = String(p.amount);
        S.info = p.amount != null ? `찾은 값: ${p.cur || S.d.cur} ${fmt(p.amount, p.cur || S.d.cur)}${p.cur ? "" : " (통화는 못 찾음 — 아래에서 고르세요)"} — 맞는지 확인하세요.` : "금액을 찾지 못했습니다 — 아래 금액 칸에 직접 넣어 주세요.";
        draw();
  }

  G.OPS_INV = { btn, parse, num, fmt, IO, docHtml: w => (S.d ? docHtml(w) : ""), state: () => S.d };
})(typeof window !== "undefined" ? window : globalThis);
