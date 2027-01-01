/* [web] 2026-12-15 인보이스 자동 생성(대표 지시 · 결정 251~256, docs/인보이스-자동생성-설계메모.md) — DB 변경 없음
   - 객실 창 「예약자 정보」의 [인보이스](프론트 · 관리 · OWNER 개인 계정만, 254 = 가) → 창 하나.
   - 손님 이름 · 예약번호 · 연락처 · 입퇴실 · 객실 · 타입 = 이미 열린 객실 창 값(guest_get 화면 메모리)으로 채움(251 = 가). 직원은 금액 + 통화만.
     결제 문구를 붙여 넣으면 금액 · 통화를 찾아 채움(화면 안 규칙만, 사진 글자 읽기 · 외부 AI 없음). 붙여 넣은 글은 저장하지 않는다.
   - 내보내기 = 인쇄(PDF로 저장) · Word(.doc) (252 = 가). 발행 기록 = audit_note 한 줄(객실 · 통화 · 금액 · 형식, 253 = 가).
     손님 이름 · 예약번호 · 파일은 서버 · 이 기기 저장(localStorage)에 남기지 않는다.
   - 발행처(숙소 이름 · 주소 · 대표자 · 사업자번호 등) = 설정 settings/main.invoice 한 곳(원칙 4). 고치는 사람 = SYSTEM OWNER(서버 규칙 0032).
     2026-12-26 대표 지시 "인보이스에 고객님 메일이랑 연락처 넣는 칸 필요함": 「E-Mail Address」 · 「Contact No.」 = 손님 값.
     연락처는 객실 창에 이미 보이는 그 손님 값으로 채우고(없으면 빈칸), 이메일은 직접 입력. 둘 다 어디에도 저장하지 않는다
   - 2026-12-29 대표 결정 610 = 가: 0원(무료 투숙)은 0을 직접 넣었을 때만 발행 · [메일로 보내기] = PDF를 만들고 메일 앱을 열어 줌(OPS가 보내지 않음, 받는 사람 주소는 저장 안 함)
   - 2027-01-01 대표 지적 "메일 보내가 하면 창이 안열리네 … 미리보기 화면만 바로 뜨고": PC는 누른 그 순간 Gmail 새 메일을 새 탭으로 열고, PDF는 그 뒤 [PDF 받기]로 받음
   - 2027-01-01 대표 결정 625 = 가 "바로 보내기": 연결(서버 함수 invoice-mail)이 켜져 있으면 [메일로 보내기] → 주소 · 객실 · 금액 확인 → [보내기] 1번으로 숙소 Gmail이 PDF를 붙여 보냄.
     연결이 꺼져 있으면 위 방식 그대로(예비)
   - 2027-01-01 대표 물음 "인보이스 보내기전 미리보기 화면은 불가능한가 ?": [메일로 보내기]를 누르면 붙을 PDF의 그 그림이 바로 보이고, 보낼 때 그 PDF를 그대로 쓴다.
     미리보기를 만들지 못하면 보내지 못한다. 그림은 이 기기 메모리에만(값을 고치거나 창을 닫으면 지움)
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
    ["vat", "부가세 안내 줄(머리 아래)"], ["dAcct", "Account 기본값"], ["dCompany", "Company 기본값"], ["dAddr", "Address 기본값"], ["note", "책임 문구(아래쪽)"]];
  // 2026-12-26 전에 쓰던 E-Mail · Contact No. 기본값(숙소 쪽): 이제 인보이스에 쓰지 않아 칸을 뺐다. 저장된 값은 지우지 않고 그대로 넘긴다(saveIssuer)
  const KEEP = ["logo", "gdoc", "dEmail", "dContact"];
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
  // 객실 타입 이름은 객실 목록에서 40자로 잘려 들어온다(js/rooms.js) → 끝에 닫히지 않은 "[…" 조각이 있으면 뺀다(예: "… [Main Buildi" → "…"). 창에서 고칠 수 있음.
  const cleanType = t => { t = String(t || "").trim(); const i = t.lastIndexOf("["); return i > 0 && t.indexOf("]", i) < 0 ? t.slice(0, i).trim() : t; };
  function btn(id, sp, info) {
    if (!can()) return "";
    return `<button type="button" class="btn sm" data-inv="${esc(id)}" data-ci="${esc((sp && sp.start) || "")}" data-out="${esc((sp && sp.co) || "")}" data-no="${esc((info && info.no) || "")}" data-type="${esc((info && info.type) || "")}" data-date="${esc((info && info.date) || "")}" data-qd="${esc((info && (info.qd || info.date)) || "")}"${info && info.dup ? ' data-dup="1"' : ""}>인보이스</button>`;
  }

  function dlg() {
    let d = document.getElementById("invDlg");
    if (!d) { d = document.createElement("dialog"); d.id = "invDlg"; d.className = "invdlg"; d.setAttribute("aria-label", "인보이스 만들기"); document.body.appendChild(d); d.addEventListener("close", () => { if (!d.open) wipe(); }); }   // Esc · 뒤로가기로 닫아도 손님 값을 지운다
    return d;
  }
  function wipe() {
    S.d = null; S.mail = null; pvDrop(); if (S.dl) { try { URL.revokeObjectURL(S.dl.url); } catch (x) {} S.dl = null; }
    const pb = document.getElementById("invPrint"); if (pb) pb.remove();   // 인쇄 칸의 손님 값도 함께
  }
  // 손님 연락처 = 객실 창에 보이는 값 그대로: 번호(주 → 보조) → 없으면 메신저 "종류 아이디" → 없으면 빈칸. 새로 읽지 않는다(r = 이미 받은 줄)
  const MSG = { "라인": "LINE", "왓츠앱": "WhatsApp", "위챗": "WeChat", "카톡": "KakaoTalk" };
  function contactOf(r) {
    const n = r.phone1 || r.phone2; if (n) return OPS.Guest.show ? OPS.Guest.show(n) : n;
    return r.msgId ? `${MSG[r.msgKind] || r.msgKind || ""} ${r.msgId}`.trim() : "";
  }
  const mailOdd = v => { v = String(v || "").trim(); return !!v && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@.,;]{2,}$/.test(v); };
  function open(b) {
    if (!can()) return;
    const id = b.dataset.inv, date = b.dataset.date;
    // [web] 2026-12-23 재검수 A6: 객실 창에 보이던 그 손님 줄만(qd = 그 줄을 부른 날짜). 입실일이 다르면 다른 손님이므로 쓰지 않는다
    // 2026-12-26 손님 줄이 여러 건(dup): 객실 창도 이름 · 번호를 숨긴다 → 어느 줄도 쓰지 않고 직접 넣게 한다(틀린 손님 이름으로 발행 방지)
    const dup = !!b.dataset.dup, x = dup ? null : OPS.Guest.peek(id, b.dataset.qd || date), r = (x && x.row && (!b.dataset.ci || x.row.ci === b.dataset.ci) && x.row) || {};
    const ci = r.ci || b.dataset.ci || "", co = r.out || b.dataset.out || "", n = nights(ci, co);
    S.d = {
      room: id, date: date || "", no: b.dataset.no || "", type: cleanType(b.dataset.type || ""), rooms: b.dataset.no || "",
      name: r.name || "", resNo: r.resNo || "", phone: contactOf(r), email: "", dup, ci, co,   // 2026-12-26 손님 연락처 · 이메일
      company: issuer().dCompany || "", account: issuer().dAcct || "", addr: issuer().dAddr || "", cur: "KRW", paste: "",
      lines: [{ date: ci && co ? `${ymdS(ci)} ~ ${ymdS(co)}` : "", desc: n ? `Accommodation (${n} night${n > 1 ? "s" : ""})` : "Accommodation", amt: "" }]
    };
    S.msg = ""; S.info = ""; S.dl = null; S.mail = null; pvDrop(); S.mlang = ""; S.busy = false; S.gOff = !(gCan() && issuer().gdoc); if (S.gOff) mailProbe(); S.setOpen = owner() && !NEED.every(k => issuer()[k]);
    draw(); const d = dlg(); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
    const f = d.querySelector("#invPaste"); if (f) f.focus();
  }
  // [web] 2026-12-29 대표 결정 610 = 가("인보이스 0원 가능 (무료 투숙 건도 있음 )"): 합계 0원은 직원이 0을 직접 넣었을 때만(빈칸 · 다른 글자 · +/− 상쇄 · 반올림 0은 막음)
  const typed = () => (S.d ? S.d.lines.map(l => String(l.amt).trim()).filter(Boolean) : []);
  const amtOk = T => { const t = typed(); return T > 0 || (T === 0 && t.length > 0 && t.every(x => /^0+([.,]0+)?$/.test(x))); };
  const totalTxt = () => S.d.cur + " " + (typed().length ? fmt(total(), S.d.cur) : "—");   // 아직 안 넣음과 0원을 구분
  function lack(T) {   // 발행 전 빠진 것(두 양식 길이 같이 씀)
    const D = S.d, why = [];
    if (!String(D.name).trim()) why.push("손님 이름");
    if (!amtOk(T)) why.push("금액(무료면 0)");
    if (D.lines.some(l => String(l.amt).trim() && !isFinite(num(l.amt, D.cur)))) why.push("금액 모양(숫자만)");
    return why;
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
        <div class="acts"><button class="btn" type="submit">발행처 정보 저장</button></div></form>
        <div class="invlogo"><span class="sub">로고(왼쪽 위, 그림 1장)</span>${I.logo ? `<img src="${esc(I.logo)}" alt="로고">` : `<span class="sub">없음 — 로고 자리를 비워 둡니다</span>`}
          <label class="btn sm">로고 그림 올리기<input type="file" id="invLogo" accept="image/png,image/jpeg,image/webp" hidden></label></div></details>` : "";
    const rows = D.lines.map((l, i) => `<div class="invline" data-li="${i}">
        <label${S.gOff ? " hidden" : ""}>날짜<input data-lk="date" value="${esc(l.date)}" maxlength="40" data-noi18n></label>
        <label${S.gOff ? " hidden" : ""}>내용(Description)<input data-lk="desc" value="${esc(l.desc)}" maxlength="80" data-noi18n></label>
        <label>금액${S.gOff && D.lines.length > 1 ? " " + (i + 1) : ""}<input data-lk="amt" value="${esc(l.amt)}" inputmode="decimal" maxlength="20" data-noi18n></label>
        ${D.lines.length > 1 ? `<button type="button" class="btn sm" data-invdel="${i}" aria-label="이 줄 빼기">빼기</button>` : ""}</div>`).join("");
    d.innerHTML = `<div class="invbox">
      <div class="invhead"><h3>인보이스 만들기</h3><button type="button" class="btn sm" data-invclose="1">닫기</button></div>
      ${D.dup ? `<p class="rhwarn" role="alert">손님 줄이 여러 건 — 이름과 예약번호를 직접 넣으세요(입실 · 퇴실 날짜도 확인).</p>` : ""}
      <p class="sub">${D.dup ? "객실은 채웠습니다." : "손님 · 예약 · 객실은 예약자 정보에서 채웠습니다."} <b>금액 · 통화</b>를 넣고(무료 투숙은 0) → [PDF 저장] · [메일로 보내기] · [인쇄] 가운데 하나.</p>
      ${iss}${setBox}
      <div class="invpaste"><label>결제 문구 붙여 넣기(선택)<textarea id="invPaste" rows="3" maxlength="4000" placeholder="예: Total paid USD 1,234.50 — 붙여 넣으면 금액 · 통화를 찾아 아래에 넣습니다" data-noi18n>${esc(D.paste)}</textarea></label>
        ${S.info ? `<p class="invinfo" role="status">${esc(S.info)}</p>` : ""}</div>
      <div class="invgrid">
        ${inp("name", "Guest Name(손님 이름)")}${inp("resNo", "Booking No.(예약번호)")}
        <div class="invf">${inp("email", "손님 이메일(선택)", ' type="text" inputmode="email" maxlength="120" autocapitalize="off" spellcheck="false" aria-describedby="invMailW"')}<p class="invwarn" id="invMailW" role="status"${mailOdd(D.email) ? "" : " hidden"}>이메일 모양이 이상합니다 — 한 번 더 확인하세요(그대로 발행할 수 있습니다).</p></div>${inp("phone", "손님 연락처", ' type="text" inputmode="tel" maxlength="60" spellcheck="false"')}
        ${inp("ci", "Arrival(입실)", ' placeholder="YYYY-MM-DD"')}${inp("co", "Departure(퇴실)", ' placeholder="YYYY-MM-DD"')}
        ${inp("rooms", "Room No.(여러 객실이면 쉼표 — 예: 1203,1204)")}${inp("type", "Room Type(타입)")}
      </div>
      <details class="invopt"><summary>숙소 쪽 칸(설정 값으로 채움): Account · Company · Address</summary><div class="invgrid">
        ${inp("account", "Account")}${inp("company", "Company")}${inp("addr", "Address")}</div></details>
      <div class="invcur"><label>통화<select id="invCur">${CUR.map(c => `<option value="${c[0]}"${c[0] === D.cur ? " selected" : ""}>${esc(c[1])}</option>`).join("")}</select></label>
        <span class="sub">${dec(D.cur) ? "소수 둘째 자리까지" : "소수 없음"} · 환산하지 않습니다</span></div>
      <div class="invlines">${rows}${D.lines.length < MAXL ? `<button type="button" class="btn sm" data-invadd="1">+ 줄 추가</button>` : ""}</div>
      <p class="invtotal">Total Amount <b id="invTotal" data-noi18n>${esc(totalTxt())}</b></p>
      ${S.msg ? `<p class="invmsg" role="status">${esc(S.msg)}</p>` : ""}
      ${S.dl ? `<p class="invdl"><a class="btn" href="${esc(S.dl.url)}" download="${esc(S.dl.name)}" data-noi18n>${esc(S.dl.name)} 다시 받기</a></p>` : ""}
      ${mailBox()}
      ${S.gOff ? `<div class="acts"><button type="button" class="btn${S.mail ? "" : " main"}" data-invgo="pdf"${S.busy ? " disabled" : ""}>PDF 저장</button><button type="button" class="btn" data-invgo="mail"${S.busy ? " disabled" : ""}>메일로 보내기</button><button type="button" class="btn" data-invgo="print">인쇄</button><button type="button" class="btn sm" data-invgo="word">Word 받기</button></div>`
        : `<div class="acts"><button type="button" class="btn main" data-invgo="gpdf"${S.busy ? " disabled" : ""}>원본 양식 PDF 받기</button><button type="button" class="btn" data-invgo="gdocx"${S.busy ? " disabled" : ""}>원본 양식 Word 받기</button></div>`}
      <p class="sub">손님 이름 · 예약번호 · 이메일 · 연락처 · 파일은 OPS에 저장하지 않습니다. 발행했다는 사실(객실 · 통화 · 금액)만 감사 기록에 남습니다.</p>
    </div>`;
  }
  function refreshTotal() { const t = document.getElementById("invTotal"); if (t && S.d) t.textContent = totalTxt(); }

  // ── 문서(A4 한 장) ───────────────────────────────────────
  // R = 문서 뿌리 선택자: Word 파일은 body, 화면 인쇄는 #invPrint(이 페이지 안 인쇄 전용 칸)
  // [web] 2026-12-17 대표 "인보이스 양식도 줬으니 이걸로 바로 기입만하면 pdf 출력 및 저장 가능하게"(Word 「Invoice_-1.docx」, Ops 9기 전달 구조):
  //   A4 세로 · 여백 위/아래/오른쪽 12.7mm · 왼쪽 10mm · 전부 맑은 고딕 계열(숙소 이름도 Word run 글꼴 = Malgun Gothic) 7~10.5pt
  //   맨 위 왼쪽 로고(설정 invoice.logo) · 오른쪽 숙소 이름 두 줄 → 주소 → 이메일 → Tel./Fax.(한 줄 양쪽) → 대표자/사업자번호(한 줄 양쪽) → 부가세 안내(오른쪽 작게)
  //   손님 칸 두 열("항목 : 값") → 내역 표 Date | Description | Amount | Reference → Total Amount → 책임 문구 + Guest Signature
  // (2026-12-17 Ops 9기 전달 — 대표 "인보이스 양식대로 출력이 안되고 다르던데 ?") Word document.xml 그대로:
  //   문서 전체가 표 1개(10칸 격자, twips 1080·525·3030·450·660·360·855·1830·1455·660 = 192.6mm). 선 = 칸별 tcBorders 그대로(바깥 틀 · 로고 상자 1.5pt, 머리 아래 · 내역 아래 · 서명 위 0.5pt, 서명 칸 왼쪽 1pt, 맨 아래 2.25pt, 안쪽 빈 칸은 선 없음)
  //   (대표가 보낸 Word 「Invoice_-1.docx」 document.xml에서 값 없이 직접 읽음, 2026-12-18). Total Amount는 따로 줄이 아니라 큰 칸 안 10번째 단락.
  //   머리 = 왼쪽 3칸 세로 합침(로고) + 오른쪽 7칸 · 손님 칸 = 항목 2칸 · 값 3칸 · 빈 2칸 · 오른쪽 항목 1칸 · 값 2칸
  //   내역 머리 회색 #D9D9D9(Amount 가운데) · 내역 큰 칸(≈84mm, 가운데 6칸) 안 단락 11개 = Guest Name · Room Type · Room No. · Total Amount(굵게 10pt) · 책임 문구 + Guest Signature
  const TW = [1080, 525, 3030, 450, 660, 360, 855, 1830, 1455, 660], mm = tw => (tw * 25.4 / 1440).toFixed(2) + "mm";
  const PAGE_W = +(TW.reduce((a, b) => a + b, 0) * 25.4 / 1440).toFixed(2);   // 192.6mm (Word처럼 오른쪽 여백 쪽으로 조금 나감)
  const PDF_X = 10.8;   // 왼쪽 여백 10mm + 표 들여쓰기(45 twips)
  function docCss(R) {
    // 앱 화면 CSS(숫자 배지 .nb · 안내 .note · 표 칸 여백 · 자간)가 양식에 섞이지 않게 먼저 모두 되돌린 뒤 양식 값만 넣는다(2026-12-23). Word 파일은 앱 CSS가 없어 필요 없음
    const cut = R === "body" ? "" : `${R}{all:initial;display:block}${R} *{all:revert}`;
    return cut + `${R}{font-family:"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo","Noto Sans KR",Arial,sans-serif;color:#000;font-size:10pt;line-height:1.25;margin:0;background:#fff}
      ${R} .pg{width:${PAGE_W}mm;padding:1px;box-sizing:content-box;background:#fff}
      ${R} table.wd{width:${PAGE_W}mm;border-collapse:collapse;table-layout:fixed}
      ${R} table.wd td{padding:0 1.9mm;vertical-align:top;text-align:left;color:#000;overflow-wrap:anywhere;word-break:break-word}
      ${R} table.wd td.logo{vertical-align:middle;text-align:center}${R} .logo img{max-width:35.9mm;max-height:31.1mm}
      ${R} table.wd td.mid{vertical-align:middle}${R} table.wd td.bot{vertical-align:bottom}
      ${R} .nm{font-size:10pt;font-weight:700}${R} .nm2{font-size:7pt}
      ${R} .s8{font-size:8pt}${R} .s7{font-size:7pt}${R} .s9{font-size:9pt}${R} .s105{font-size:10.5pt}${R} .b{font-weight:700}
      ${R} .gh td{background:#D9D9D9;font-size:9pt}${R} table.wd td.c{text-align:center}
      ${R} .big{font-weight:700;font-size:10pt}${R} .big .ivn{font-weight:400}${R} .tp .tc{font-size:10.5pt}${R} .big p{margin:0;min-height:1.25em}${R} .big p.tp{display:flex;align-items:baseline}${R} .tp .tc{margin-left:auto}${R} .tp .ta{margin-left:12mm;margin-right:4mm;white-space:nowrap}
      ${R} .brk{word-break:break-all}
      ${R} .ivnote{font-size:8pt}`;
  }
  const ymdS = iso => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.replace(/-/g, "/") : String(iso || ""));
  const roomList = () => String((S.d && (S.d.rooms || S.d.no)) || "").split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
  // 칸별 선 = Word tcBorders 그대로("T12L0B0R12" = 위 · 왼쪽 · 아래 · 오른쪽, 숫자 = sz 1/8pt, 0 = 선 없음)
  const bs = sp => (sp.match(/[TLBR]\d+/g) || []).map(x => { const k = { T: "top", L: "left", B: "bottom", R: "right" }[x[0]], n = +x.slice(1);
    return n ? `border-${k}:${n / 8}pt solid #000` : `border-${k}:0`; }).join(";");
  // 로고 크기(px) = 원본 양식 자리 35.9 × 31.0mm(135 × 117px) 안에 비율대로. Word는 CSS max-width를 안 지킬 수 있어 width · height로도 적는다(PNG 머리에서 크기를 읽음, 못 읽으면 CSS만)
  function logoWH(u) {
    try {
      const b = atob(String(u).split(",")[1].slice(0, 32)), n = i => ((b.charCodeAt(i) << 24) | (b.charCodeAt(i + 1) << 16) | (b.charCodeAt(i + 2) << 8) | b.charCodeAt(i + 3)) >>> 0;
      if (b.slice(1, 4) !== "PNG" || !n(16) || !n(20)) return "";
      const k = Math.min(135 / n(16), 117 / n(20)); return ` width="${Math.round(n(16) * k)}" height="${Math.round(n(20) * k)}"`;
    } catch (e) { return ""; }
  }
  function docBody() {
    const D = S.d, I = issuer(), T = total(), rl = roomList();
    const td = (n, h, sp, cls, rs) => `<td${n > 1 ? ` colspan="${n}"` : ""}${rs ? ` rowspan="${rs}"` : ""}${cls ? ` class="${cls}"` : ""} style="${bs(sp || "")}">${h || ""}</td>`;
    const tr = (twH, cells, cls) => `<tr${cls ? ` class="${cls}"` : ""}${twH ? ` style="height:${mm(twH)}"` : ""}>${cells}</tr>`;
    const Z = "T0L0B0R0", cv = v => ": " + esc(v), cvs = (v, c) => `: <span class="${c}">${esc(v)}</span>`;   // 콜론 10pt + 값 크기(Word run 크기 그대로)
    // 긴 이메일 · 번호: 한 줄에 들어가게 글자만 줄이고(10 → 9 → 8pt), 그래도 길면 칸 안에서 줄바꿈(자르지 않음)
    const fit = (v, a, b) => { v = String(v || "").trim(); return v.length > b ? "s8" : v.length > a ? "s9" : ""; };
    const cvf = (v, a, b) => { const c = fit(v, a, b); return c ? cvs(String(v).trim(), c === "s8" ? "s8 brk" : c) : cv(String(v || "").trim()); };
    // 내역 큰 칸(6칸 폭) 안 단락 11개 — Word 순서 그대로(빈 단락 포함), 모두 굵게 10pt
    const P = ["", `<b>Guest Name : </b><span class="s105 ivn">${esc(D.name)}</span>`, "", `Room Type : ${rl.length || 1} × ${esc(D.type ? "[" + D.type + "]" : "")}`, `Room No. ${esc(rl.join(", "))}`, "", "", "", "",
      `<span>Total Amount:</span><span class="tc">${esc(D.cur)}</span><span class="ta">${esc(fmt(T, D.cur))}</span>`, ""].map((t, i) => `<p${i === 9 ? ' class="tp"' : ""}>${t}</p>`).join("");
    return `<div class="pg"><table class="wd"><colgroup>${TW.map(w => `<col style="width:${mm(w)}">`).join("")}</colgroup>
      ${tr(1020, td(3, I.logo ? `<img src="${esc(I.logo)}"${logoWH(I.logo)} alt="">` : "", "T12L12B4R12", "logo", 7) + td(7, `<div class="nm">${esc(I.name)}</div>${I.name2 ? `<div class="nm2">${esc(I.name2)}</div>` : ""}`, "T12L0B0R12", "mid"))}
      ${tr(176, td(7, "", "T0L0B0R12", "s9"))}
      ${tr(0, td(7, esc(I.addr), "T0L0B0R12", "s8"))}
      ${tr(0, td(4, esc(I.email || ""), Z, "s8") + td(1, "", Z) + td(1, "", Z) + td(1, "", "T0L0B0R12"))}
      ${tr(0, td(4, I.tel ? "Tel. " + esc(I.tel) : "", Z, "s8") + td(3, I.fax ? "Fax. " + esc(I.fax) : "", "T0L0B0R12", "s8"))}
      ${tr(0, td(4, esc(I.ceo), Z, "s8") + td(3, esc(I.bizNo), "T0L0B0R12", "s8"))}
      ${tr(137, td(1, "", "T0L0B4R0", "s7") + td(6, esc(I.vat || ""), "T0L0B4R12", "s7"))}
      ${tr(802, td(2, "Guest Name", "T4L12B0R0", "mid") + td(3, cvs(D.name, "s105"), "T4L0B0R0", "mid") + td(1, "", "T4L0B0R0", "mid") + td(1, "", "T4L0B0R0", "mid") + td(1, "Booking No.", "T4L0B0R0", "mid") + td(2, cvs(D.resNo, "s105"), "T4L0B0R12", "mid"))}
      ${tr(375, td(2, "Account", "T0L12B0R0") + td(4, cv(D.account), Z) + td(1, "", Z) + td(1, "", Z) + td(2, "", "T0L0B0R12"))}
      ${tr(496, td(2, "Company", "T0L12B0R0") + td(4, cv(D.company), Z) + td(1, "", Z) + td(1, "Arrival", Z) + td(2, cv(ymdS(D.ci)), "T0L0B0R12"))}
      ${tr(497, td(2, "Address", "T0L12B0R0") + td(3, cvs(D.addr, "s9"), Z) + td(1, "", Z) + td(1, "", Z) + td(1, "Departure", Z) + td(2, cv(ymdS(D.co)), "T0L0B0R12"))}
      ${tr(824, td(2, "E-Mail Address", "T0L12B0R0") + td(4, cvf(D.email, 34, 38), Z) + td(1, "", Z) + td(1, "Contact No.", Z) + td(2, ": " + `<b${fit(D.phone, 14, 16) ? ` class="${fit(D.phone, 14, 16)}"` : ""}>${esc(String(D.phone || "").trim())}</b>`, "T0L0B0R12"))}
      ${tr(191, td(1, "Date", "T0L12B0R0") + td(2, "Description", Z) + td(1, "", Z) + td(1, "", Z) + td(1, "", Z) + td(2, "Amount", Z, "c") + td(1, "Reference", Z) + td(1, "", "T0L0B0R12"), "gh")}
      ${tr(296, td(1, "", "T0L12B0R0") + td(1, "", Z) + td(3, "", Z) + td(1, "", Z) + td(1, "", Z) + td(1, "", Z) + td(1, "", Z) + td(1, "", "T0L0B0R12"))}
      ${tr(4783, td(1, "", "T0L12B0R0") + td(1, "", Z) + td(6, P, Z, "big") + td(1, "", Z) + td(1, "", "T0L0B0R12"))}
      ${tr(620, td(1, "", "T0L12B4R0") + [1, 1, 1, 1, 1].map(() => td(1, "", "T0L0B4R0")).join("") + td(2, "", "T0L0B4R0") + td(1, "", "T0L0B4R0") + td(1, "", "T0L0B4R12"))}
      ${tr(0, td(1, "", "T4L12B0R0") + [1, 1, 1, 1, 1, 1].map(() => td(1, "", "T4L0B0R0")).join("") + td(1, "", "T4L0B0R8") + td(2, "Guest Signature", "T4L8B0R12", "sg bot s9"))}
      ${tr(0, td(8, esc(I.note || ""), "T0L12B18R12", "ivnote", 3) + td(1, "", "T0L8B0R0") + td(1, "", "T0L0B0R12"))}
      ${tr(0, td(1, "", "T0L8B0R0") + td(1, "", "T0L0B0R12"))}
      ${tr(930, td(2, "", "T0L8B18R12", "mid"))}
    </table></div>`;
  }
  function docHtml(word) {
    const css = docCss("body") + "@page{size:A4;margin:12.7mm 6mm 12.7mm 10.8mm}", body = docBody();
    return word
      ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Invoice</title><style>${css}</style></head><body>${body}</body></html>`
      : `<!doctype html><html><head><meta charset="utf-8"><title>Invoice</title><style>${css}</style></head><body>${body}</body></html>`;
  }
  // 파일 이름 = Invoice_객실_입실일 (손님 이름은 넣지 않음)
  const fileName = ext => `Invoice_${(roomList()[0] || S.d.no || "room").replace(/[^0-9A-Za-z가-힣-]/g, "")}_${String(S.d.ci || ymd()).replace(/-/g, "")}.${ext}`;

  // 내보내기 창구(시험이 바꿔 끼울 수 있음)
  // [web] 2026-12-17 Safari "pdf 저장 및 다운 인쇄가 먹통"(대표 지적, Ops 9기 전달) 고침:
  //   전에는 0×0 숨긴 iframe에 그리고 250ms 뒤(타이머) iframe.print() → Safari는 누른 직후가 아닌 인쇄를 막거나 빈 쪽을 냄.
  //   이제 이 페이지 안 인쇄 전용 칸(#invPrint)에 그리고, 누른 그 자리에서(같은 클릭 처리 안) window.print() 1번.
  //   인쇄할 때는 #invPrint만 보이고 나머지(열린 창 포함)는 숨김(@media print). 화면에서는 #invPrint가 안 보인다.
  //   Word 받기: 내려받기 링크를 열린 창(<dialog>) 안에 붙여 누름(모달 창 밖 요소는 Safari에서 눌리지 않는 inert) · 파일 주소는 60초 뒤 지움(바로 지우면 Safari 내려받기 실패)
  const PRINT_CSS = `@media screen{#invPrint{display:none!important}}
    @media print{html,body{background:#fff!important;margin:0!important;padding:0!important;min-height:0!important;height:auto!important;overflow:visible!important}
      body>*:not(#invPrint){display:none!important}#invPrint{display:block!important}@page{size:A4;margin:12.7mm 6mm 12.7mm 10.8mm}}`;
  // [web] 2026-12-17 [PDF 저장] = 이 기기 안에서 양식을 그림으로 그려 PDF 파일 1개로 내려받음(인쇄 창 없이 1번). 서버 · 외부로 손님 값을 보내지 않음.
  //   도구 = html2canvas 1.4.1 · jsPDF 2.5.1(cdnjs, 판 고정 — 엑셀 도구와 같은 방식). 못 불러오면 [인쇄]로 대신(인쇄 창 → PDF로 저장).
  //   (보안 점검 C1, 2026-12-18) 주소 = npm 원본 그대로 주는 jsDelivr + 무결성 확인(SRI). 해시는 tools/qa/sri-test.js가 맞춰 봄
  const PDF_LIB = [["html2canvas", "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js", "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H"], ["jspdf", "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js", "sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk"]];
  function libs() {
    return Promise.all(PDF_LIB.map(([g, u, sri]) => G[g] ? null : new Promise((ok, no) => { const sc = document.createElement("script"); sc.integrity = sri; sc.crossOrigin = "anonymous"; sc.src = u; sc.onload = ok; sc.onerror = () => no(new Error("lib")); document.head.appendChild(sc); })));
  }
  const IO = {
    print() {
      let box = document.getElementById("invPrint");
      if (!box) { box = document.createElement("div"); box.id = "invPrint"; box.setAttribute("aria-hidden", "true"); document.body.appendChild(box); }
      box.innerHTML = `<style>${PRINT_CSS}${docCss("#invPrint")}</style>${docBody()}`;
      // 인쇄 창에서 「PDF로 저장」을 고를 때 파일 이름 = 문서 제목(크롬 · 사파리) → 잠깐 Invoice_객실_입실일로 바꿨다가 되돌림
      const t0 = document.title, nm = fileName("pdf").replace(/\.pdf$/, "");
      document.title = nm;
      const back = () => { if (document.title === nm) document.title = t0; G.removeEventListener && G.removeEventListener("afterprint", back); };
      if (G.addEventListener) G.addEventListener("afterprint", back);
      try { G.print(); } finally { setTimeout(back, 60e3); }
    },
    async pdf(name) { IO.saveBlob(await IO.pdfBlob(), name); },
    async pdfBlob() { return (await IO.pdfMake()).blob; },
    // { blob: PDF 파일, jpg: 그 PDF에 들어간 바로 그 그림, x · y · w · h: 쪽(210 × 297mm) 안 자리 } — 미리보기는 jpg를 같은 자리에 보인다(따로 그리지 않음)
    async pdfMake() {
      await libs();
      const box = document.createElement("div"); box.id = "invPdf"; box.setAttribute("aria-hidden", "true");
      box.style.cssText = "position:fixed;left:-10000px;top:0;width:" + (PAGE_W + 2) + "mm;background:#fff";
      box.innerHTML = `<style>${docCss("#invPdf")}</style>${docBody()}`;
      document.body.appendChild(box);
      try {
        const cv = await G.html2canvas(box.querySelector(".pg"), { scale: 2, backgroundColor: "#ffffff", logging: false, useCORS: false });
        const doc = new G.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
        let w = PAGE_W, h = cv.height * w / cv.width;
        const maxH = 297 - 12.7 * 2; if (h > maxH) { w = w * maxH / h; h = maxH; }   // 한 장에 맞춤
        const jpg = cv.toDataURL("image/jpeg", 0.95); if (!/^data:image\/jpeg;base64,./.test(jpg)) throw new Error("canvas");
        doc.addImage(jpg, "JPEG", PDF_X, 12.7, w, h);
        return { blob: doc.output("blob"), jpg, x: PDF_X, y: 12.7, w, h };
      } finally { box.remove(); }
    },
    // 새 탭으로 열기: 누른 그 처리 안에서 바로 불러야 막히지 않는다. 막히면 false(설치한 앱은 열려도 빈 값을 줄 수 있어 화면에 여는 단추를 함께 둔다)
    tab(url) { let w = null; try { w = G.open(url, "_blank"); if (w) w.opener = null; } catch (e) {} return !!w; },
    touch() { try { return !!(G.matchMedia && G.matchMedia("(pointer:coarse)").matches); } catch (e) { return false; } },
    // 메일 쓰기 창: 이 기기의 메일 앱(또는 Gmail을 기본으로 정한 브라우저)을 연다. mailto는 파일을 붙이지 못한다
    mail(url) { const a = document.createElement("a"); a.href = url; a.style.display = "none"; (document.getElementById("invDlg") || document.body).appendChild(a); a.click(); a.remove(); },
    // 휴대폰 공유 창에 파일을 넘길 수 있는지(PC의 공유 창에는 메일이 없는 일이 많아 PC는 늘 메일 쓰기 창)
    canShare(file) { try { return !!(IO.touch() && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } },
    share: o => navigator.share(o),
    saveBlob(blob, name) {
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.rel = "noopener"; a.style.display = "none";
      (document.getElementById("invDlg") || document.body).appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60e3);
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
    const I = issuer(), miss = NEED.filter(k => !I[k]), T = total(), why = (miss.length ? ["발행처 정보"] : []).concat(lack(T));
    if (kind === "mail" && !String(D.email).trim()) why.push("손님 이메일");
    if (why.length) { S.msg = `먼저 채워 주세요: ${why.join(" · ")}`; draw(); return; }
    // 기록 · 안내 줄을 먼저 그린 뒤, 같은 클릭 처리 안에서 바로 내보낸다(Safari: 누른 직후여야 인쇄 · 내려받기 허용)
    if (kind === "mail" && S.mail && S.mail.gmail && Math.abs(Date.now() - S.gmAt) < 1500) return;   // 두 번 누름
    dropMail();
    if (kind === "mail" && MAILON) { S.mail = { direct: true, T, lang: mailLang(), st: "make", id: reqId() }; S.msg = ""; mailMake(); return; }
    if (kind === "mail") { if (IO.touch()) mailGo(T); else gmailGo(T); return; }
    if (kind === "pdf") { pdfGo(T); return; }
    try { if (OPS.Audit) OPS.Audit.note("invoice", { kind: "invoice", room: D.room, target: D.cur, n: T, fmt: kind }); } catch (e) {}
    S.msg = kind === "word" ? `✓ Word 파일을 받았습니다(${fileName("doc")}) — 메일 · 메신저로 손님에게 보내세요.` : "✓ 인쇄 창을 열었습니다 — 프린터로 인쇄하거나 「PDF로 저장」을 고르세요.";
    draw();
    if (kind === "word") IO.save(docHtml(true), fileName("doc")); else IO.print();
  }
  async function pdfGo(T) {
    const D = S.d; if (S.busy) return;
    S.busy = true; S.msg = "PDF 만드는 중…"; draw();
    let ok = true;
    try { await IO.pdf(fileName("pdf")); } catch (e) { ok = false; }
    S.busy = false; if (!S.d) return;
    if (ok) {
      try { if (OPS.Audit) OPS.Audit.note("invoice", { kind: "invoice", room: D.room, target: D.cur, n: T, fmt: "pdf" }); } catch (e) {}
      S.msg = `✓ PDF 파일을 받았습니다(${fileName("pdf")}) — 손님에게 보내거나 열어서 인쇄하세요. (아이폰: 공유 → 파일에 저장)`;
    } else S.msg = "PDF 도구를 불러오지 못했습니다(인터넷 확인) — [인쇄]를 누르고 「PDF로 저장」을 고르면 같은 파일이 됩니다.";
    draw();
  }

  // ── [메일로 보내기](2026-12-29 대표 결정 610 = 가 "메일 앱으로 열기") ──────────────────
  //   (바로 보내기 연결이 꺼져 있을 때의 예비 길 — 켜져 있으면 아래 directBox) 이 길에서 OPS는 메일을 보내지 않는다: PDF를 만들고 메일 앱을 열어 줄 뿐, 보내기는 직원이 메일 앱에서 누른다 → "보냈습니다"라고 쓰지 않는다.
  //   PC(2027-01-01 고침) = ① 누른 그 순간 Gmail 새 메일(새 탭, 받는 사람 · 제목 · 본문 채움) ② 돌아와 [PDF 받기] → 직접 붙임.
  //     전에는 PDF를 먼저 받고 mailto를 열었다 → 맥은 받은 PDF가 「미리보기」로 앞에 뜨고, 기본 메일 앱이 없으면 mailto는 아무 일도 하지 않았다
  //   휴대폰이 두 번 누름인 까닭: PDF를 만드는 몇 초 뒤에는 아이폰이 공유 창을 막는다(누른 직후에만 열림) → ① PDF 만들기 ② 준비되면 메일 열기
  //   휴대폰 = 공유 창에 PDF를 넘김(받는 사람은 못 채움 → [주소 복사]) · 공유가 안 되는 휴대폰 = PDF를 받고 메일 앱(mailto)
  //   제목 · 본문은 주소(URL)에 들어가므로 숙소 이름 · 입퇴실만(손님 이름 · 예약번호 · 금액 없음). 이메일 · 파일은 저장하지 않는다
  const MAILT = {   // 메일 글 한 곳
    en: { l: "English", s: (h, d) => `Invoice - ${h}${d ? ` (${d})` : ""}`, b: (h, d) => `Dear Guest,\n\nPlease find attached the invoice for your stay${d ? ` (${d})` : ""} at ${h}.\nIf anything needs to be corrected, please reply to this email.\n\nBest regards,\n${h}` },
    ko: { l: "한국어", s: (h, d) => `인보이스 - ${h}${d ? ` (${d})` : ""}`, b: (h, d) => `안녕하세요, ${h}입니다.\n\n숙박${d ? `(${d})` : ""} 인보이스를 첨부해 드립니다.\n고칠 내용이 있으면 이 메일로 답장해 주세요.\n\n감사합니다.\n${h}` }
  };
  // 서버 함수 invoice-mail과 같은 손질(숙소 이름 한 줄 100자 · 제목 200자) — 어긋나면 tools/qa/invoice-mail-test.js가 멈춘다
  function mailOf(lang, name, d) { const t = MAILT[lang], h = String(name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 100); return { subject: t.s(h, d).slice(0, 200), body: t.b(h, d) }; }
  function mailText() {
    const D = S.d, d = D.ci && D.co ? `${ymdS(D.ci)} ~ ${ymdS(D.co)}` : "", m = mailOf(S.mail.lang, issuer().name, d);
    return { to: String(D.email).trim(), subject: m.subject, body: m.body };
  }
  const mailUrl = m => `mailto:${encodeURIComponent(m.to).replace(/%40/g, "@")}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body.replace(/\n/g, "\r\n"))}`;
  const gmailUrl = m => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(m.to)}&su=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
  const mailKey = () => JSON.stringify([S.d, issuer()]);
  // 값을 고치면 만들어 둔 PDF는 옛 값이다 → 버린다(틀린 인보이스를 보내지 않게)
  function dropMail(say) {
    if (!S.mail) return;
    S.mail = null; pvDrop(); const b = document.getElementById("invMail"); if (b) b.remove();
    if (say) { S.msg = "값이 바뀌었습니다 — [메일로 보내기]를 다시 누르세요."; let m = document.querySelector("#invDlg .invmsg"); const t = document.querySelector("#invDlg .invtotal"); if (!m && t) { m = document.createElement("p"); m.className = "invmsg"; m.setAttribute("role", "status"); t.after(m); } if (m) m.textContent = S.msg; }
  }
  // ── 보내기 전 미리보기(2027-01-01 대표 물음) ────────────────────────
  //   S.pv = 지금 값으로 만든 PDF 1개 { key 값, blob 파일, url 그 PDF에 든 그림 } — 미리보기 · 보내기 · [PDF 받기]가 모두 이것 하나를 쓴다
  function pvDrop() { const v = S.pv; S.pv = null; S.pvJob = null; if (v) { if (v.view) v.view.close(); try { URL.revokeObjectURL(v.url); } catch (e) {} } }
  function pvMake() {   // 같은 값이면 다시 만들지 않는다(만드는 중이면 그것을 기다림)
    const key = mailKey(); if (S.pv && S.pv.key === key) return Promise.resolve(S.pv);
    if (S.pvJob && S.pvJob.key === key) return S.pvJob.p;
    pvDrop(); const job = S.pvJob = { key };
    job.p = (async () => {
      let tm = 0, url = "";
      try {
        const o = await Promise.race([IO.pdfMake(), new Promise((_, no) => { tm = setTimeout(() => no(new Error("slow")), 40e3); })]);
        const bin = atob(o.jpg.split(",")[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        url = URL.createObjectURL(new Blob([u8], { type: "image/jpeg" }));
        await new Promise((ok, no) => { const im = new Image(); im.onload = ok; im.onerror = () => no(new Error("image")); im.src = url; });   // 실제로 보이는 그림인지
        if (S.pvJob !== job) throw new Error("old");
        const pc = (n, t) => (n * 100 / t).toFixed(3) + "%";
        return S.pv = { key, url, blob: o.blob, css: `left:${pc(o.x, 210)};top:${pc(o.y, 297)};width:${pc(o.w, 210)};height:${pc(o.h, 297)}` };
      } catch (e) { if (url) URL.revokeObjectURL(url); throw e; } finally { clearTimeout(tm); if (S.pvJob === job) S.pvJob = null; }
    })();
    return job.p;
  }
  const PVERR = "미리보기를 만들지 못했습니다(인터넷 확인).";
  function pvBox(M) {
    const v = S.pv;
    if (v) return `<button type="button" class="invpv" data-invzoom="1" aria-label="붙는 PDF 크게 보기"><span class="invpg"><img src="${esc(v.url)}" style="${v.css}" alt="붙는 PDF 미리보기"></span><span class="invpvz">${PVZ}눌러서 크게</span></button>`;
    return `<div class="invpv"><span class="invpg"><span class="invpvm" role="status">${M.nopv ? PVERR : "미리보기 만드는 중…"}</span></span></div>`;
  }
  const PVZ = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21M8 11h6M11 8v6"/></svg>`;
  function pvZoom() {
    const v = S.pv; if (!v || !OPS.PhotoView) return;
    v.view = OPS.PhotoView.open({ src: () => v.url, title: "붙는 PDF", onclose: () => { v.view = null; } });
  }
  // 바로 보내기 · Gmail 예비 길: 칸을 먼저 보이고 그 안에서 만든다. 다 되면 메일 칸만 다시 그린다(위 입력 칸을 건드리지 않음)
  async function mailMake() {
    const M = S.mail, D = S.d; if (!M || (M.direct && S.busy)) return;
    M.nopv = false; if (M.direct) { S.busy = true; M.st = "make"; } mailShow();
    let ok = true; try { await pvMake(); } catch (e) { ok = false; }
    if (S.mail !== M) { if (M.direct && S.d === D && D) { S.busy = false; document.querySelectorAll("#invDlg [data-invgo]").forEach(b => { b.disabled = false; }); } return; }   // 그 사이 값을 고침 · 닫음
    if (M.direct) { S.busy = false; M.st = ok ? "ask" : "nopv"; }
    M.nopv = !ok; mailPaint();
  }
  function mailPaint() {
    const b = document.getElementById("invMail"); if (!b) return; const a = document.activeElement, mine = !a || a === document.body || b.contains(a);
    b.outerHTML = mailBox(); document.querySelectorAll("#invDlg [data-invgo]").forEach(x => { x.disabled = S.busy && x.dataset.invgo !== "print" && x.dataset.invgo !== "word"; });
    const s = document.querySelector("#invMail [data-invsend]"); if (mine && s) s.focus({ preventScroll: true });
  }
  function txtBox(M) {   // 메일 제목 · 글(고른 언어)
    const m = mailText(), on = M.txt == null ? wide() : M.txt;
    return `<details class="invtxt" data-invtxt="1"${on ? " open" : ""}><summary><span>메일 제목 · 글</span></summary><p class="invtx" data-noi18n><b>${esc(m.subject)}</b>${esc(m.body)}</p></details>`;
  }
  const wide = () => { try { return !!G.matchMedia("(min-width:640px)").matches; } catch (e) { return false; } };
  function mailBox() {
    const M = S.mail; if (!M) return "";
    const odd = mailOdd(S.d.email) ? `<p class="invwarn" role="alert">이메일 모양이 이상합니다 — 주소를 확인하세요.</p>` : "";
    const to = `<div class="invto"><span class="sub">받는 사람</span><b data-noi18n>${esc(String(S.d.email).trim())}</b><button type="button" class="btn sm" data-invcopy="1">주소 복사</button></div>`;
    const lang = `<div class="seg invseg" role="group" aria-label="메일 글 언어"><span class="sub">메일 글</span>${Object.keys(MAILT).map(k => `<button type="button" data-invlang="${k}" aria-pressed="${M.lang === k}" data-noi18n>${MAILT[k].l}</button>`).join("")}</div>`;
    if (M.direct) return directBox(M, odd, to, lang);
    if (M.gmail) {
      const from = String(issuer().email || "").trim();
      const link = `<a class="btn${M.opened ? " sm" : " main"}" href="${esc(gmailUrl(mailText()))}" target="_blank" rel="noopener noreferrer" data-invgm="1">${M.opened ? "Gmail 다시 열기" : "Gmail 새 메일 열기"}</a>`;
      return `<section class="invmail" id="invMail" aria-label="메일로 보내기">
        <p class="invmailh">${M.opened ? "새 메일을 열었습니다 — 아직 보내지 않았습니다" : "메일 창이 안 보이면 아래 단추를 누르세요"}</p>
        ${odd}${M.opened ? "" : link}
        <div class="invtwo">${pvBox(M)}<div class="invside">
        ${to}
        <p class="invhow">① [PDF 받기] → ② 받은 파일 <b data-noi18n>${esc(fileName("pdf"))}</b>를 새 메일에 끌어다 붙이고 [보내기]. 파일은 저절로 붙지 않습니다.${from ? ` 보내는 주소가 <b data-noi18n>${esc(from)}</b>인지도 보세요.` : ""}</p>
        <button type="button" class="btn${M.opened && !M.got ? " main" : ""}" data-invsend="1"${S.busy || (!S.pv && !M.nopv) ? " disabled" : ""}>${M.nopv ? "미리보기 다시 만들기" : M.got ? "PDF 다시 받기" : "PDF 받기"}</button>
        ${lang}
        <div class="invalt">${M.opened ? link : ""}<button type="button" class="btn sm" data-invapp="1">기본 메일 앱으로 열기</button></div>
        </div></div>
      </section>`;
    }
    return `<section class="invmail" id="invMail" aria-label="메일로 보내기">
        <p class="invmailh">${M.share ? "PDF 준비됨 — 아직 보내지 않았습니다" : "PDF 받음 — 아직 보내지 않았습니다"}</p>
        ${odd}
        <div class="invtwo">${pvBox(M)}<div class="invside">
        ${to}
        ${lang}
        <p class="invhow">${M.share ? "① [주소 복사] → ② [메일 앱 고르기] → 메일 앱에서 받는 사람에 붙여 넣고 [보내기]. 받는 사람은 저절로 채워지지 않습니다."
          : `① [메일 쓰기 창 열기] → ② 받은 파일 <b data-noi18n>${esc(M.file.name)}</b>를 메일에 끌어다 붙이고 [보내기]. 파일은 저절로 붙지 않습니다.`}</p>
        <button type="button" class="btn main" data-invsend="1">${M.share ? "메일 앱 고르기" : "메일 쓰기 창 열기"}</button>
        ${M.share ? "" : `<p class="sub">창이 안 열리면 [주소 복사] 뒤 쓰는 메일(Gmail 등)에서 새 메일을 여세요.</p>`}
        </div></div>
      </section>`;
  }
  function mailShow() { draw(); const b = document.querySelector("#invMail [data-invsend]"), x = document.getElementById("invMail"); if (b) b.focus({ preventScroll: true }); if (x) x.scrollIntoView({ block: x.offsetHeight > dlg().clientHeight ? "start" : "nearest" }); }
  function mailNote(M, T) { if (M.noted) return; M.noted = true; try { if (OPS.Audit) OPS.Audit.note("invoice", { kind: "invoice", room: S.d.room, target: S.d.cur, n: T, fmt: "mail" }); } catch (e) {} }
  // ── 바로 보내기(2027-01-01 대표 결정 625 = 가) ─────────────────────────────
  //   화면이 만든 PDF → 서버 함수 invoice-mail(권한 · 정한 문구 · 감사 기록) → 숙소 Gmail 스크립트. 메일 서버가 받았다는 답이 온 뒤에만 "보냈습니다".
  //   요청 번호(M.id) 하나 = 많아야 한 통: 연타 · [다시 확인]은 같은 번호를 보내므로 두 통이 되지 않는다
  let MAILON = false; const SENT = {};   // SENT = 이 화면을 켜 둔 동안 보낸 인보이스(객실 · 입실일 · 금액만, 주소 없음)
  const reqId = () => (G.crypto && crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join(""));
  const sentKey = () => [S.d.room, S.d.ci, S.d.cur, total()].join("|");
  async function mailProbe() {
    if (MAILON || !gCan()) return;
    try { const r = await OPS.SB.functions.invoke("invoice-mail", { body: { act: "status" } }); MAILON = !!(r && r.data && r.data.on === true); } catch (e) {}
  }
  const hm = t => new Date(t).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });
  function directBox(M, odd, to, lang) {
    const D = S.d, was = SENT[sentKey()], st = M.st, done = st === "ok", odds = st === "unknown" || st === "stuck";
    const head = { make: "보내기 전에 확인하세요", nopv: "미리보기를 만들지 못해 보낼 수 없습니다", ask: "보내기 전에 확인하세요", busy: "보내는 중… 창을 닫지 마세요", ok: `✓ 보냈습니다 · ${hm(M.at)}`, fail: "보내지 않았습니다", unknown: "갔는지 확인하지 못했습니다", stuck: "갔는지 확인하지 못했습니다" }[st];
    const gm = "숙소 Gmail이 이 PDF를 붙여 바로 보냅니다. 보낸 메일은 되돌릴 수 없습니다.";
    const why = { make: gm, ask: gm, nopv: "인터넷을 확인하고 다시 만드세요. 메일은 보내지 않았습니다.", busy: "", ok: "없는 주소였다면 반송 메일이 숙소 Gmail로 옵니다.", fail: M.why || "",
      unknown: "[다시 확인]을 눌러도 한 통만 갑니다. 계속 이러면 숙소 Gmail의 보낸 편지함을 보세요.", stuck: "숙소 Gmail의 보낸 편지함을 보고, 없을 때만 아래 단추로 직접 보내세요." }[st];
    const warn = (st === "ask" || st === "make") && was ? `<p class="invwarn" role="alert">${was.st === "ok" ? `이 인보이스는 ${hm(was.at)}에 이미 보냈습니다. 또 보내면 한 통 더 갑니다.` : `${hm(was.at)}에 보낸 결과를 확인하지 못했습니다. 보낸 편지함을 먼저 보세요.`}</p>` : "";
    const act = { make: "보내기", nopv: "미리보기 다시 만들기", ask: "보내기", busy: "보내는 중…", fail: "다시 보내기", unknown: "다시 확인" }[st];
    return `<section class="invmail${done ? " ok" : st === "fail" || st === "nopv" || odds ? " bad" : ""}" id="invMail" aria-label="메일로 보내기">
        <p class="invmailh" role="status">${head}</p>
        ${warn}${done ? "" : odd}
        ${done ? "" : `<div class="invtwo">${pvBox(M)}<div class="invside">`}
        ${to}
        <dl class="invsum"><dt>객실</dt><dd data-noi18n>${esc(D.rooms || D.no)}</dd><dt>금액</dt><dd data-noi18n>${esc(totalTxt())}</dd></dl>
        ${why ? `<p class="invhow">${esc(why)}</p>` : ""}
        ${act ? `<button type="button" class="btn main" data-invsend="1"${st === "busy" || st === "make" ? " disabled" : ""}>${act}</button>` : ""}
        ${st === "ask" || st === "make" ? lang + txtBox(M) : ""}
        ${st === "ask" || st === "fail" || st === "stuck" ? `<div class="invalt"><button type="button" class="btn sm" data-invself="1">${IO.touch() ? "메일 앱으로 직접 보내기" : "Gmail로 직접 보내기"}</button></div>` : ""}
        ${done ? "" : "</div></div>"}
      </section>`;
  }
  const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(",")[1] || ""); f.onerror = () => no(new Error("read")); f.readAsDataURL(blob); });
  async function directSend() {
    const M = S.mail, D = S.d; if (!M || S.busy) return;
    if (M.st === "nopv") { mailMake(); return; }
    if (!["ask", "fail", "unknown"].includes(M.st)) return;
    if (!S.pv || S.pv.key !== mailKey()) { mailMake(); return; }   // 보여 준 미리보기와 값이 다르면 보내지 않고 다시 보인다
    const again = M.st === "unknown", key = mailKey(), sk = sentKey();
    const end = (st, why, at) => {   // 창을 닫았거나 값을 고쳤어도 결과는 잃지 않는다
      S.busy = false; M.st = st; M.why = why || ""; M.at = at || Date.now();
      if (st === "ok" || st === "unknown" || st === "stuck") SENT[sk] = { st, at: M.at };
      if (S.mail === M) { S.msg = ""; mailShow(); return; }
      if (S.d) { S.msg = st === "ok" ? `✓ 앞서 누른 메일을 보냈습니다(${hm(M.at)}).` : st === "fail" ? `앞서 누른 메일은 보내지 않았습니다. ${M.why}` : "앞서 누른 메일이 갔는지 확인하지 못했습니다. 숙소 Gmail의 보낸 편지함을 보세요."; draw(); }
    };
    S.busy = true; M.st = "busy"; S.msg = ""; mailShow();
    if (!M.body) {   // 미리보기로 보여 준 그 파일
      let pdf = ""; try { pdf = await b64(S.pv.blob); } catch (e) { end("fail", "PDF를 읽지 못했습니다. 다시 누르세요."); return; }
      if (S.mail !== M || S.d !== D || mailKey() !== key) { if (S.d === D) S.busy = false; if (S.d) { S.msg = "만드는 사이 값이 바뀌어 보내지 않았습니다. [메일로 보내기]를 다시 누르세요."; draw(); } return; }
      M.body = { act: "send", room: D.room, date: D.date, to: String(D.email).trim(), cur: D.cur, n: M.T, ci: D.ci || "", co: D.co || "", lang: M.lang, file: fileName("pdf"), pdf };
    }
    let data = null, err = null;
    SENT[sk] = { st: "unknown", at: Date.now() };
    try { const r = await OPS.SB.functions.invoke("invoice-mail", { body: Object.assign({}, M.body, { id: M.id, again }) }); data = r.data; err = r.error; } catch (e) { err = e; }
    if (data && data.ok === true) { end("ok", "", +data.at); return; }
    let o = null; try { const c = err && err.context; if (c && typeof c.json === "function") o = await c.json(); } catch (e) {}
    const code = (o && o.code) || "unknown";
    if (code === "stuck" || code === "unknown") { end(code); return; }
    if (again) { end("unknown"); return; }   // 다시 확인이 거절된 것(잠깐 바쁨 등)이지 앞의 것이 안 갔다는 뜻은 아니다
    delete SENT[sk];
    if (code === "off") MAILON = false;
    M.id = reqId(); end("fail", String(o.error || "잠시 뒤 다시 누르세요."));
  }

  // PC: 누른 그 처리 안에서 바로 연다(기다렸다 열면 브라우저가 막음). 두 번 빠르게 눌러도 새 메일은 하나
  function gmailGo(T) {
    S.gmAt = Date.now();
    S.mail = { gmail: true, T, lang: mailLang(), opened: false, got: false };
    S.mail.opened = IO.tab(gmailUrl(mailText()));
    if (S.mail.opened) mailNote(S.mail, T);
    S.msg = ""; mailMake();   // 새 메일을 먼저 연 뒤 만든다 — 돌아오면 미리보기가 보이고 [PDF 받기]는 그 파일
  }
  function gmailPdf() {
    const M = S.mail; if (!M || S.busy) return;
    if (M.nopv) { mailMake(); return; }
    if (!S.pv || S.pv.key !== mailKey()) return;
    IO.saveBlob(S.pv.blob, fileName("pdf")); M.got = true; S.msg = "✓ PDF를 받았습니다. 「미리보기」가 뜨면 닫고, 새 메일에 붙여 [보내기]를 눌러야 갑니다.";
    mailShow();
  }
  const mailLang = () => S.mlang || (/[가-힣]/.test(S.d.name) ? "ko" : "en");
  async function mailGo(T) {
    if (S.busy) return;
    const D = S.d, key = mailKey(), name = fileName("pdf");
    S.busy = true; S.msg = "PDF 만드는 중…"; draw();
    let blob = null; try { blob = (await pvMake()).blob; } catch (e) {}
    if (S.d !== D) return; S.busy = false;   // 그 사이 창을 닫거나 다른 손님을 엶
    if (!blob) { S.msg = "PDF 도구를 불러오지 못했습니다(인터넷 확인) — 잠시 뒤 다시 누르세요."; draw(); return; }
    if (mailKey() !== key) { S.msg = "만드는 사이 값이 바뀌었습니다 — [메일로 보내기]를 다시 누르세요."; draw(); return; }
    const file = new File([blob], name, { type: "application/pdf" });
    S.mail = { file, T, share: IO.canShare(file), lang: mailLang() };
    S.msg = "";
    if (!S.mail.share) { IO.saveBlob(blob, name); mailNote(S.mail, T); }
    mailShow();
  }
  async function mailSend() {
    const M = S.mail; if (!M || M.open) return;
    if (M.direct) { directSend(); return; }
    if (M.gmail) { gmailPdf(); return; }
    const m = mailText();
    if (!M.share) { IO.mail(mailUrl(m)); S.msg = `메일 쓰기 창을 열었습니다 — ${M.file.name}를 붙이고 메일에서 [보내기]를 눌러야 갑니다.`; setTimeout(() => { if (S.mail === M) mailShow(); }, 0); return; }
    M.open = true; let r = "";
    try { await IO.share({ files: [M.file], title: m.subject, text: m.body }); } catch (e) { r = e && e.name === "AbortError" ? "x" : "err"; }
    M.open = false; if (S.mail !== M) return;
    if (!r) mailNote(M, M.T);
    if (r === "err") { M.share = false; IO.saveBlob(M.file, M.file.name); mailNote(M, M.T); }   // 공유가 막힌 휴대폰 → PC와 같은 방식
    S.msg = r === "x" ? "공유 창을 닫았습니다 — 다시 누르면 열립니다." : r ? "공유 창을 열지 못해 PDF를 이 기기에 받았습니다 — 아래 순서로 보내세요." : "고른 앱으로 넘겼습니다 — 그 앱에서 받는 사람을 넣고 [보내기]를 눌러야 갑니다.";
    mailShow();
  }
  async function mailCopy(b) {
    let ok = false; const v = String(S.d.email).trim();
    try { await navigator.clipboard.writeText(v); ok = true; } catch (e) {}
    b.textContent = ok ? "✓ 복사함" : "복사 안 됨 — 길게 눌러 복사";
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
    const T = total(), why = lack(T);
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

  // 로고: SYSTEM OWNER가 그림 1장을 올리면 가로 · 세로 최대 360px PNG로 줄여 설정(settings/main.invoice.logo) 한 곳에 둔다. 저장소에는 넣지 않음
  function saveLogo(file) {
    if (!owner() || !G.OPS_SET || !G.OPS_SET.save) return;
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = async () => {
        const k = Math.min(1, 360 / Math.max(im.width, im.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        let url = c.toDataURL("image/png"); if (url.length > 200e3) url = c.toDataURL("image/jpeg", 0.9);
        try { await G.OPS_SET.save({ invoice: Object.assign({}, issuer(), { logo: url }) }); S.msg = "✓ 로고를 저장했습니다 — 모든 인보이스 왼쪽 위에 들어갑니다."; }
        catch (e) { S.msg = "로고를 저장하지 못했습니다: " + ((e && e.message) || e); }
        draw();
      };
      im.onerror = () => { S.msg = "그림 파일을 읽지 못했습니다(PNG · JPG)."; draw(); };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  async function saveIssuer(form) {
    if (!owner() || !G.OPS_SET || !G.OPS_SET.save) return;
    const I0 = issuer(), v = {}; KEEP.forEach(k => { if (I0[k]) v[k] = I0[k]; });   // 로고 · 연결 스위치 · 옛 기본값은 이 칸들과 따로
    form.querySelectorAll("[data-sk]").forEach(e => { const t = String(e.value || "").trim(); if (t) v[e.dataset.sk] = t.slice(0, e.dataset.sk === "note" ? 400 : 120); });
    try { await G.OPS_SET.save({ invoice: v }); S.msg = "✓ 발행처 정보를 저장했습니다 — 모든 인보이스에 같이 쓰입니다."; S.setOpen = false; }
    catch (e) { S.msg = "발행처 정보를 저장하지 못했습니다: " + ((e && e.message) || e); }
    draw();
  }

  // ── 이벤트 ───────────────────────────────────────────────
  if (typeof document !== "undefined") {
    document.addEventListener("click", e => {
      const t = e.target.closest && e.target.closest("[data-inv],[data-invclose],[data-invadd],[data-invdel],[data-invgo],[data-invsend],[data-invcopy],[data-invlang],[data-invgm],[data-invapp],[data-invself],[data-invzoom]"); if (!t) return;
      if (t.dataset.inv) { e.preventDefault(); open(t); return; }
      if (!S.d) return;
      if (t.dataset.invgm) { const M = S.mail; if (M) setTimeout(() => { if (S.mail === M) { M.opened = true; mailNote(M, M.T); mailShow(); } }, 0); return; }   // 진짜 링크 — 브라우저가 새 탭으로 연다
      e.preventDefault();
      if (t.dataset.invself) { const M = S.mail; if (M && !S.busy) { if (IO.touch()) { S.mail = null; mailGo(M.T); } else gmailGo(M.T); } return; }
      if (t.dataset.invapp) { if (S.mail) { IO.mail(mailUrl(mailText())); mailNote(S.mail, S.mail.T); } return; }
      if (t.dataset.invclose) { const d = dlg(); if (d.open) d.close(); wipe(); return; }
      if (t.dataset.invzoom) { pvZoom(); return; }
      if (t.dataset.invsend) { mailSend(); return; }
      if (t.dataset.invcopy) { mailCopy(t); return; }
      if (t.dataset.invlang) { if (S.mail) { S.mail.lang = S.mlang = t.dataset.invlang; mailPaint(); const b = document.querySelector(`#invMail [data-invlang="${S.mlang}"]`); if (b) b.focus({ preventScroll: true }); } return; }
      if (t.dataset.invadd || t.dataset.invdel != null) dropMail();
      if (t.dataset.invadd) { if (S.d.lines.length < MAXL) S.d.lines.push({ date: "", desc: "", amt: "" }); draw(); return; }
      if (t.dataset.invdel != null) { S.d.lines.splice(+t.dataset.invdel, 1); draw(); return; }
      if (t.dataset.invgo === "gpdf" || t.dataset.invgo === "gdocx") { gGo(t.dataset.invgo === "gpdf" ? "pdf" : "docx"); return; }
      if (t.dataset.invgo) go(t.dataset.invgo);
    });
    document.addEventListener("toggle", e => { if (S.mail && e.target.dataset && e.target.dataset.invtxt) S.mail.txt = e.target.open; }, true);   // 펼침을 기억(다시 그려도 그대로)
    document.addEventListener("input", e => {
      if (!S.d || !e.target.closest || !e.target.closest("#invDlg")) return;
      const el = e.target;
      if (el.dataset.ik || el.dataset.lk) dropMail(true);
      if (el.dataset.ik) { S.d[el.dataset.ik] = el.value; if (el.dataset.ik === "email") { const w = document.getElementById("invMailW"); if (w) w.hidden = !mailOdd(el.value); } return; }
      if (el.dataset.lk) { const i = +el.closest("[data-li]").dataset.li; S.d.lines[i][el.dataset.lk] = el.value; if (el.dataset.lk === "amt") refreshTotal(); return; }
      if (el.id === "invPaste") S.d.paste = el.value;
    });
    document.addEventListener("change", e => {
      if (!S.d || !e.target.closest || !e.target.closest("#invDlg")) return;
      if (e.target.id === "invCur") { dropMail(); S.d.cur = e.target.value; draw(); return; }
      if (e.target.id === "invPaste") readPaste(e.target.value);
      if (e.target.id === "invLogo" && e.target.files && e.target.files[0]) saveLogo(e.target.files[0]);
    });
    // 붙여 넣는 순간 바로 읽기(누름 0) — 값은 다음 틱에 들어온다
    document.addEventListener("paste", e => { if (S.d && e.target && e.target.id === "invPaste") setTimeout(() => readPaste(e.target.value), 0); });
    document.addEventListener("submit", e => { if (e.target && e.target.id === "invSetForm") { e.preventDefault(); saveIssuer(e.target); } });
  }
  function readPaste(v) {
        dropMail(); S.d.paste = v;
        const p = parse(v);
        if (p.cur) S.d.cur = p.cur;
        if (p.amount != null) S.d.lines[0].amt = String(p.amount);
        S.info = p.amount != null ? `찾은 값: ${p.cur || S.d.cur} ${fmt(p.amount, p.cur || S.d.cur)}${p.cur ? "" : " (통화는 못 찾음 — 아래에서 고르세요)"} — 맞는지 확인하세요.` : "금액을 찾지 못했습니다 — 아래 금액 칸에 직접 넣어 주세요.";
        draw();
  }

  G.OPS_INV = { cleanType, btn, parse, num, fmt, IO, docHtml: w => (S.d ? docHtml(w) : ""), mailUrl, gmailUrl, MAILT, mailOf, state: () => S.d };
})(typeof window !== "undefined" ? window : globalThis);
