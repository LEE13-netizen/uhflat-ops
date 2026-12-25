/* [web] 2026-12-09 린넨 폐기 장부 화면(설계 docs/키핑-린넨세탁-고도화-설계.md 2장 · DB 규칙 0042 linen_log — 운영 적용 2026-12-09)
   - 키핑 직원(개인 계정): [폐기 적기] → 품목 1 → 수량(기본 1) → 사유 1 → [저장]. 글 입력 0칸.
   - 확인하는 사람(키핑 부서장 · OWNER · 프론트 책임 매니저, 결정 54 · 57): "폐기 확인 대기 n건" → [모두 확인] 1번, 틀린 건만 [돌려보내기] + 사유.
   - 되돌리기(결정 61 · 62): 기록은 지우지 않고 "취소" 줄을 더한다. 적은 본인은 확인 전까지, 부서장은 언제나. 취소의 취소는 서버가 막는다.
   - 저장 창구: 로그인(OPS.SB)이 있으면 서버 표 linen_log(지점 · 작성자 · 시각은 서버가 채움, 서버 규칙이 마지막 관문).
     로그인이 없는 시험판은 이 기기 저장(opsFrame:v1:linenLog) + 같은 규칙 흉내.
   - 화면 코드(DOM · 이벤트)는 js/app.js의 연결 몇 줄만. 이 파일은 저장 · 상태 계산 · HTML 글자. 손님 정보 칸 없음(0028 조건 3) */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ITEMS = [["large", "바스 타월"], ["small", "페이스 타월"], ["cover_m", "매트리스 커버"], ["cover_d", "이불 커버"], ["cover_p", "베개 커버"]];
  const WHYS = [["dirty", "오염"], ["torn", "찢어짐"], ["stain", "변색"], ["foreign", "남의 것"]];
  // 2026-12-22 결정 463 = 가(DB 규칙 0096): 줄마다 구분 — 폐기(버림) · 오염(세탁해 다시 씀, 총재고 그대로 · 확인 없음) · 분실 · 타지점 불출(재고 관리자만). 0096이 없는 서버면 예전 폐기 화면 그대로
  const FLOWS = [["discard", "폐기", "버립니다"], ["soil", "오염", "세탁해 다시 씁니다 — 재고는 그대로"], ["lost", "분실", "찾지 못했습니다"], ["out", "타지점 불출", "다른 지점으로 보냅니다"]];
  const FN = Object.fromEntries(FLOWS.map(([k, n]) => [k, n]));
  const flowOf = r => r.flow || "discard";
  let FLOW = null;   // null = 아직 모름 · true = 0096 있음(시험판도) · false = 없음
  const flowOn = () => FLOW === true || !(OPS.SB && typeof OPS.SB.from === "function");
  // 품목: 0096이 있으면 재고 품목(0092 stock_items)의 린넨 줄 — 품목을 더하면 여기도 저절로. 아직 못 읽었으면 기본 8품목
  function items() {
    if (!flowOn()) return ITEMS;
    const S0 = (OPS.Stock && OPS.Stock.S.items) || [], L = (S0.length ? S0 : SRV.rows).filter(x => x.on && x.cat === "linen").map(x => [x.id, x.name]);
    return L.length ? L : (OPS.HkLinen ? OPS.HkLinen.ITEMS.map(x => [x[0], x[1]]) : ITEMS);
  }
  // 「재고」를 열지 않는 화면(룸메이드)도 서버 품목표를 읽는다(0104 = 11품목). 10분마다 · 거절되면 바로 다시. 못 읽으면 기본 8품목
  const SRV = { rows: [], at: 0 };
  async function loadItems(force) {
    if (!(OPS.SB && typeof OPS.SB.from === "function") || (!force && Date.now() - SRV.at < 600000)) return;
    try { const { data, error } = await OPS.SB.from("stock_items").select("id, cat, name, unit, sort, on_").order("sort"); if (error || !Array.isArray(data)) return;
      SRV.rows = data.map(x => ({ id: x.id, cat: x.cat, name: x.name, unit: x.unit, sort: x.sort, on: x.on_ })); SRV.at = Date.now(); if (force && OPS.Stock && OPS.Stock.S.items.length) OPS.Stock.S.items = SRV.rows; }
    catch (e) { /* 다음에 다시 */ }
  }
  const NAME = Object.fromEntries(ITEMS.concat(WHYS));
  const allItems = () => ((OPS.Stock && OPS.Stock.S.items) || []).concat(SRV.rows);   // 끈 옛 품목도(지난 기록 · CSV의 이름)
  const itemName = k => (flowOn() && (allItems().find(x => x.id === k) || {}).name) || NAME[k] || (OPS.HkLinen && OPS.HkLinen.IT[k]) || k;
  const btnName = () => (flowOn() ? "🗑 폐기 · 오염 · 분실" : "🗑 폐기 적기");   // 룸메이드 아래 줄 · 청소 기록 창 단추 = 여는 창과 같은 낱말(원칙 6)
  const mineName = () => (flowOn() ? "내가 적은 폐기 · 오염 · 분실" : "내가 적은 폐기");
  const whyName = k => (k === "dirty" && flowOn() ? "오염(못 씀)" : NAME[k] || k || "");   // 구분 「오염(다시 씀)」과 헷갈리지 않게
  const LATE_H = 24;   // 확인 없이 24시간 넘으면 붉게(설계 2-3)
  const K = "opsFrame:v1:linenLog";
  const LONG = /(\+?\d[\d \-().]*\d)/g;
  const longDigits = t => { if (!t) return false; const s = String(t).replace(/\d{4}-\d{2}-\d{2}/g, " "); let m; LONG.lastIndex = 0; while ((m = LONG.exec(s))) if (m[1].replace(/\D/g, "").length >= 9) return true; return false; };

  // ---------- 상태 계산(서버 · 이 기기 같은 계산) ----------
  // rows = 보이는 줄 전부. 폐기 기입마다 { row, st: wait|ok|back|void, by: 처리 줄, voidable } 을 만든다
  function states(rows) {
    const L = (rows || []).slice().sort((a, b) => (a.at < b.at ? -1 : 1)), refs = {};
    L.forEach(r => { if (r.ref) (refs[r.ref] || (refs[r.ref] = [])).push(r); });
    const voided = id => (refs[id] || []).some(x => x.kind === "void");
    return L.filter(r => r.kind === "discard").map(r => {
      if (voided(r.id)) return { row: r, st: "void" };
      if (flowOf(r) === "soil") return { row: r, st: "soil" };   // 오염 = 확인 없이 바로(재고가 줄지 않음)
      const live = (refs[r.id] || []).filter(x => (x.kind === "ok" || x.kind === "back") && !voided(x.id)).pop();
      return { row: r, st: live ? live.kind : "wait", by: live || null };
    });
  }
  const hoursSince = (at, now) => (now - new Date(at).getTime()) / 3600000;

  // ---------- 저장 창구 ----------
  function korErr(e) {
    const m = String((e && e.message) || e || ""), code = e && e.code;
    const msg = code === "42501" || /row-level security|permission denied|권한|개인 계정|부서장/.test(m) ? (/[가-힣]/.test(m) ? m : "이 일은 권한이 있는 직원만 할 수 있습니다.")
      : code === "22023" || /긴 숫자|이미|취소/.test(m) ? m
      : /Failed to fetch|NetworkError|network/i.test(m) ? "저장하지 못했습니다 — 인터넷 연결을 확인한 뒤 다시 눌러 주세요." : "저장하지 못했습니다 — " + m;
    const x = new Error(msg); x.ko = true; x.code = code; return x;
  }
  // me = { uid, name, dept, owner, head, lead, personal } (화면이 넘김). 시험판의 규칙 흉내에만 쓴다 — 서버에서는 서버가 정한다
  const COLS = "id, b, kind, ref, item, qty, why, room, note, by_uid, by_name, by_dept, at";
  const old1st = L => (L || []).slice().sort((a, b) => (String(a.at) < String(b.at) ? -1 : String(a.at) > String(b.at) ? 1 : 0));
  function api(me) {
    const SB = OPS.SB;
    if (SB && typeof SB.from === "function") return {
      mode: "server",
      async list(sinceIso) {
        const get = cols => SB.from("linen_log").select(cols).gte("at", sinceIso).order("at", { ascending: false }).limit(2000);   // 2026-12-23 B17: 줄이 한도를 넘으면 최신이 아니라 가장 오래된 줄이 빠지게(받은 뒤 오래된 순으로)
        if (FLOW !== false) {
          const { data, error } = await get(COLS + ", flow, dest");
          if (!error) { FLOW = true; return old1st(data); }
          if (error.code !== "42703" && !/column .*(flow|dest).* does not exist/i.test(error.message || "")) throw korErr(error);
          FLOW = false;   // 0096 적용 전 서버
        }
        const { data, error } = await get(COLS);
        if (error) throw korErr(error); return old1st(data);
      },
      async add(x) {
        const { data, error } = await SB.from("linen_log").insert(x).select(FLOW ? COLS + ", flow, dest" : COLS).single();
        if (error) throw korErr(error); return data;
      }
    };
    const load = () => { try { return JSON.parse(localStorage.getItem(K) || "[]") || []; } catch (e) { return []; } };
    const save = L => localStorage.setItem(K, JSON.stringify(L));
    const deny = m => { const e = new Error(m); e.code = "42501"; throw korErr(e); };
    const bad = m => { const e = new Error(m); e.code = "22023"; throw korErr(e); };
    const reviewOk = () => !!(me.owner || (me.personal && me.dept === "HK" && me.head) || (me.personal && me.dept === "FO" && me.lead) || me.local);
    const cfgOk = () => !!(me.owner || (me.dept === "HK" && me.head) || me.local);
    const readAll = () => !!(me.owner || (me.personal && me.dept === "HK" && (me.head || me.lead)) || reviewOk());
    return {
      mode: "local",
      async list(sinceIso) {
        const L = load().filter(r => r.at >= sinceIso);
        if (readAll()) return L;
        const mine = new Set(L.filter(r => r.by_uid === me.uid).map(r => r.id));
        return L.filter(r => r.by_uid === me.uid || (r.ref && mine.has(r.ref)));
      },
      async add(x) {
        const L = load(), r = Object.assign({ id: "ll-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), by_uid: me.uid, by_name: me.name || "", by_dept: me.dept || "" }, x);
        if (longDigits(r.note)) bad('"사유" 칸에 전화번호 · 예약번호 같은 긴 숫자를 적을 수 없습니다');
        if (r.kind === "discard" && r.flow === "out") { if (!(me.out || me.owner || me.local)) deny("타지점 불출은 키핑 부서장 · 책임 매니저 · 프론트 부서장 · SYSTEM OWNER가 적습니다(키핑은 담당 동만)"); if (!r.dest || longDigits(r.dest)) bad("받는 곳을 적어 주세요(긴 숫자는 적지 않습니다)"); }
        else if (r.kind === "discard") { if (!((me.personal && me.dept === "HK") || me.owner || me.local)) deny("폐기는 키핑 개인 계정으로 적습니다"); }
        else {
          const t = L.find(y => y.id === r.ref); if (!t) bad("가리키는 폐기 기록이 없습니다");
          r.b = t.b; r.flow = flowOf(t); const voided = id => L.some(v => v.ref === id && v.kind === "void");
          if (r.kind === "ok" || r.kind === "back") {
            if (t.kind !== "discard") bad("확인 · 돌려보내기는 폐기 기입에만 합니다");
            if (flowOf(t) === "soil") bad("오염은 확인하지 않습니다(재고가 줄지 않는 기록)");
            if (!reviewOk()) deny("폐기 확인은 키핑 부서장 · 프론트 책임 매니저 · OWNER가 합니다");
            if (voided(t.id)) bad("취소된 폐기 기록입니다");
            const live = L.find(y => y.ref === t.id && (y.kind === "ok" || y.kind === "back") && !voided(y.id));
            if (live) bad(`이미 ${live.kind === "ok" ? "확인" : "돌려보냄"} 처리된 기록입니다 — 먼저 그 처리를 취소하세요`);
            if (r.kind === "back" && !r.note) bad("돌려보낼 때는 사유를 적습니다");
          } else {
            if (t.kind === "void") bad("취소를 다시 취소할 수 없습니다");
            if (voided(t.id)) bad("이미 취소된 기록입니다");
            const handled = L.some(y => y.ref === t.id && (y.kind === "ok" || y.kind === "back") && !voided(y.id));
            if (!cfgOk() && !(t.by_uid === me.uid && (t.kind !== "discard" || !handled))) deny(t.kind === "discard" ? "확인된 폐기는 키핑 부서장이 취소합니다" : "이 처리는 처리한 사람이나 키핑 부서장이 취소합니다");
          }
        }
        L.push(r); save(L); return r;
      }
    };
  }

  // ---------- 그리기(HTML 글자) ----------
  const ago = (at, now) => { const h = hoursSince(at, now); return h < 1 ? Math.max(1, Math.round(h * 60)) + "분 전" : h < 48 ? Math.round(h) + "시간 전" : Math.round(h / 24) + "일 전"; };
  const line = (r, roomNo) => `${flowOf(r) !== "discard" ? `<span class="tag">${FN[flowOf(r)]}</span> ` : ""}${r.room ? `<b data-noi18n>${esc(roomNo ? roomNo(r) : r.room)}</b> · ` : ""}<span>${esc(itemName(r.item))}</span> <b data-noi18n>${r.qty}</b><span>장</span>${r.why ? ` · <span>${esc(whyName(r.why))}</span>` : ""}${r.dest ? ` → <span data-noi18n>${esc(r.dest)}</span>` : ""}`;
  // 폐기 사진(0055 · 결정 51): ph = 사진이 붙은 폐기 id 모음(못 받았으면 null → 아무것도 쓰지 않음). 있으면 [사진 보기], 없으면 "사진 없음"
  const phTag = (r, ph) => ( !ph || r.kind !== "discard" || !(flowOf(r) === "discard" || flowOf(r) === "soil") ? "" : ph.has(String(r.id)) ? ` <button type="button" class="lnk lgph" data-phview="d:${esc(r.id)}">📷 사진 보기</button><span class="phimg" id="phImg-d:${esc(r.id)}"></span>` : ` <span class="sub lgnoph">사진 없음</span>`);
  // c = { rows, now, can: { write, review, cfg }, uid, roomNo, busy, msg, ph }
  function card(c) {
    const S = states(c.rows), now = c.now, wait = S.filter(s => s.st === "wait"), mine = S.filter(s => s.row.by_uid === c.uid);
    const ymOf = v => { const t = new Date(v).getTime(); return t > 0 ? new Date(t + 324e5).toISOString().slice(0, 7) : ""; };   // 2026-12-23 B17: 한국 시각의 달(매월 1일 00~09시에 지난달로 보이던 것)
    const ym = ymOf(now), month = {}, mf = {};
    S.filter(s => (s.st === "ok" || s.st === "soil") && ymOf(s.row.at) === ym).forEach(s => { const f = flowOf(s.row); if (f === "discard") month[s.row.item] = (month[s.row.item] || 0) + s.row.qty; else mf[f] = (mf[f] || 0) + s.row.qty; });
    const monthTxt = Object.keys(month).map(k => `${itemName(k)} ${month[k]}`).join(" · ") || "없음", fl = flowOn();
    const mfTxt = FLOWS.filter(([k]) => mf[k]).map(([k, n]) => `${n} ${mf[k]}장`).join(" · ");
    const late = wait.filter(s => hoursSince(s.row.at, now) > LATE_H).length;
    const row = (s, acts) => `<li class="lgrow${s.st === "wait" && hoursSince(s.row.at, now) > LATE_H ? " late" : ""}"><span>${line(s.row, c.roomNo)} <span class="sub">${esc(s.row.by_name || "")} · ${esc(ago(s.row.at, now))}</span>${phTag(s.row, c.ph)}${s.st === "back" && s.by ? ` <span class="warnt">돌려보냄: ${esc(s.by.note || "")}</span>` : s.st === "ok" ? ` <span class="okt">확인됨</span>` : s.st === "soil" ? ` <span class="sub">재고 그대로</span>` : s.st === "void" ? ` <span class="sub">취소됨</span>` : ""}</span>${acts}</li>`;
    const reviewBox = c.can.review ? (wait.length
      ? `<div class="lgwait"><p class="lnwarn" role="status">폐기 확인 대기 <b>${wait.length}</b>건${late ? ` · <b>${late}</b>건은 ${LATE_H}시간 넘음` : ""} — 맞으면 [모두 확인], 틀린 건만 [돌려보내기].</p>
        <ul class="lglist">${wait.map(s => row(s, `<button type="button" class="btn sm" data-lgback="${esc(s.row.id)}">돌려보내기</button>`)).join("")}</ul>
        <div class="acts"><button type="button" class="btn main" data-lgall="1"${c.busy ? " disabled" : ""}>모두 확인 (${wait.length}건)</button></div></div>`
      : `<p class="okline">확인할 폐기가 없습니다.</p>`) : "";
    const canVoid = s => s.st !== "void" && (c.can.cfg || (s.row.by_uid === c.uid && s.st !== "ok"));
    const recent = (c.can.review ? S.filter(s => s.st !== "wait") : mine).slice(-15).reverse();
    return `<section class="card" id="lgCard"><h2>${fl ? "폐기 · 오염 · 분실" : "폐기"} <small>(폐수건 · 찢어진 커버)</small></h2>
      <p class="sub hint">${fl ? "[폐기 · 오염 · 분실 적기] → 구분 · 품목 · 수량을 누릅니다(폐기는 사유도). 폐기 · 분실 · 타지점 불출은 부서장이 확인하면 총재고에서 빠지고, 오염은 세탁해 다시 쓰므로 그대로입니다." : "버릴 린넨을 발견하면 [폐기 적기] → 품목 · 수량 · 사유를 누릅니다(글 입력 없음). 부서장이 확인하면 폐기 합계에 들어갑니다."}</p>
      ${c.msg ? `<p class="msg" role="status">${esc(c.msg)}</p>` : ""}
      ${c.can.write || (fl && c.can.out) ? `<div class="acts">${c.can.write ? `<button type="button" class="btn main" data-lgnew="1">${fl ? "폐기 · 오염 · 분실 적기" : "폐기 적기"}</button>` : ""}${fl && c.can.out ? `<button type="button" class="btn" data-lgnew="out">타지점 불출 적기</button>` : ""}</div>` : ""}
      ${reviewBox}
      <p class="lgmon">이번 달 확인된 폐기: <b data-noi18n>${esc(monthTxt)}</b>${mfTxt ? ` / <b data-noi18n>${esc(mfTxt)}</b>` : ""}</p>
      ${recent.length ? `<details class="hfold"><summary>${c.can.review ? "최근 처리" : mineName()} ${recent.length}건</summary><ul class="lglist">${recent.map(s => row(s, canVoid(s) ? `<button type="button" class="btn sm" data-lgvoid="${esc(s.row.id)}">취소</button>` : "")).join("")}</ul></details>` : ""}
    </section>`;
  }
  // 단순 화면(키핑 직원)용 "내 폐기" 한 묶음: 확인 대기 · 돌려보냄이 있을 때만(빈 묶음 금지). 돌려보냄 사유를 적은 사람에게 보인다(설계 2-3)
  function mine(c) {
    const S = states(c.rows).filter(s => s.row.by_uid === c.uid && (s.st === "wait" || s.st === "back" || (s.st === "soil" && hoursSince(s.row.at, Date.now()) < 24))).slice(-8).reverse();
    if (!S.length) return "";
    const back = S.filter(s => s.st === "back").length, wait = S.filter(s => s.st === "wait").length;
    return `<details class="fsfold lgmine"${back ? " open" : ""}><summary><span>${mineName()}</span>${wait ? ` <span>확인 대기</span> <b>${wait}</b>` : ""}${back ? ` <span class="warnt">돌려보냄 ${back}</span>` : ""}</summary><ul class="lglist">${S.map(s => `<li class="lgrow"><span>${line(s.row, c.roomNo)}${phTag(s.row, c.ph)}${s.st === "back" && s.by ? ` <span class="warnt">돌려보냄: ${esc(s.by.note || "")}</span>` : s.st === "soil" ? ` <span class="sub">재고 그대로</span>` : ` <span class="sub">확인 대기</span>`}</span>${s.st !== "back" ? `<button type="button" class="btn sm" data-lgvoid="${esc(s.row.id)}">취소</button>` : ""}</li>`).join("")}</ul></details>`;
  }
  // 적기 창. d = { flow, item, qty, why, dest, b, room, roomTxt, last, photo, out(타지점 불출을 적을 수 있나), blds([[id, 이름]] — 동을 고를 수 있을 때) } — photo = 사진 고르기 칸 HTML(화면이 넘김, 0055 · 선택)
  const qMax = d => (d.flow === "out" ? 500 : 50);
  function dlgWhy(d) {   // "" = 저장할 수 있음
    if (!d.item) return "품목을 고르세요";
    if ((d.flow || "discard") === "discard" && !d.why) return "사유를 고르세요";
    if (d.flow === "out" && String(d.dest || "").trim().length < 2) return "받는 곳을 적으세요";
    return d.flow === "out" && longDigits(d.dest) ? "받는 곳에 긴 숫자는 적지 않습니다" : "";
  }
  function dlg(d) {
    const fl = flowOn(), f = d.flow || "discard", order = fl ? items() : ITEMS.slice().sort((a, b) => (a[0] === d.last ? -1 : b[0] === d.last ? 1 : 0));
    const chip = (attr, L, cur) => L.map(([k, n]) => `<button type="button" class="lgchip${cur === k ? " on" : ""}" ${attr}="${esc(k)}" aria-pressed="${cur === k}">${esc(n)}</button>`).join("");
    const why = dlgWhy(d), FL = FLOWS.filter(([k]) => k !== "out" || d.out), F = FLOWS.find(x => x[0] === f);
    let n = 0; const no = () => "①②③④⑤⑥"[n++];
    return `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>${f === "out" ? "타지점 불출 적기" : fl ? "폐기 · 오염 · 분실 적기" : "폐기 적기"}</h3>
      ${d.roomTxt ? `<p class="fsttl"><b>${esc(d.roomTxt)}</b></p>` : f === "out" ? "" : `<p class="sub">객실 밖(린넨실 등)에서 발견했으면 객실 없이 적습니다.</p>`}
      ${fl && f !== "out" ? `<div class="chips lgchips" role="group" aria-label="구분">${chip("data-lgf", FL.filter(([k]) => k !== "out"), f)}</div><p class="sub">${F[2]}</p>` : ""}
      ${d.blds && !d.room ? `<div class="chips lgchips" role="group" aria-label="동">${chip("data-lgb", d.blds, d.b)}</div>` : ""}
      <p class="fsttl">${no()} 품목</p><div class="chips lgchips" role="group" aria-label="품목">${chip("data-lgi", order, d.item)}</div>
      <p class="fsttl">${no()} 수량</p><div class="lnr"><span></span>${f === "out" ? `<button type="button" class="btn lnpm" data-lgq="-10" aria-label="열 줄이기">−10</button>` : ""}<button type="button" class="btn lnpm" data-lgq="-1" aria-label="하나 줄이기">−</button><b data-noi18n>${d.qty}</b><button type="button" class="btn lnpm" data-lgq="1" aria-label="하나 늘리기">+</button>${f === "out" ? `<button type="button" class="btn lnpm" data-lgq="10" aria-label="열 늘리기">+10</button>` : ""}</div>
      ${f === "discard" ? `<p class="fsttl">${no()} 사유</p><div class="chips lgchips" role="group" aria-label="사유">${chip("data-lgw", WHYS.map(([k]) => [k, whyName(k)]), d.why)}</div>` : ""}
      ${f === "out" ? `<label class="f">${no()} 받는 곳(지점 이름)<input data-lgdest maxlength="40" value="${esc(d.dest || "")}" placeholder="예: ○○점" autocomplete="off"></label>` : ""}
      ${d.photo && (f === "discard" || f === "soil") ? `<p class="fsttl">${no()} 사진 <small>(선택 — 없어도 저장됩니다)</small></p>${d.photo}` : ""}
      <div class="acts dacts"><button type="button" class="btn main" data-lgsave="1"${why ? " disabled" : ""}>${why || "저장"}</button></div>`;
  }
  // 저장할 줄(구분마다 필요한 칸만). 0096이 없는 서버에는 새 칸을 보내지 않는다
  function rowOf(d, b) {
    const f = d.flow || "discard", r = { b, kind: "discard", item: d.item, qty: d.qty };
    if (f === "discard") r.why = d.why; if (d.room && f !== "out") r.room = d.room;
    if (flowOn()) { r.flow = f; if (f === "out") r.dest = String(d.dest || "").trim(); }
    return r;
  }
  // CSV(결정 85 · 86 · 설계 docs/자료-내보내기-CSV-설계.md): 폐기 기입 한 줄 = 한 건. 돌려보낸 사유 글은 내보내지 않는다(메모 본문, 0028 조건 3)
  const ST_TXT = { wait: "확인 대기", ok: "확인", back: "돌려보냄", void: "취소", soil: "재고 그대로" };
  const CSV_COLS = [{ k: "date", h: "날짜" }, { k: "time", h: "시각" }, { k: "bld", h: "동" }, { k: "room", h: "객실" }, { k: "item", h: "품목" }, { k: "qty", h: "수량", num: true }, { k: "reason", h: "사유" },
    { k: "state", h: "상태" }, { k: "writer", h: "적은 사람" }, { k: "checker", h: "처리한 사람" }, { k: "checkedAt", h: "처리 시각" }, { k: "flow", h: "구분" }, { k: "dest", h: "받는 곳" }];
  const loc = t => { const d = new Date(t); return { date: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), time: String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") }; };
  function csvRows(rows, from, to, bName) {
    return states(rows).map(s => { const a = loc(s.row.at), c = s.by ? loc(s.by.at) : null;
      return { date: a.date, time: a.time, bld: (bName && bName(s.row.b)) || s.row.b || "", room: s.row.room || "", item: itemName(s.row.item), qty: s.row.qty, reason: whyName(s.row.why), flow: FN[flowOf(s.row)] || "", dest: s.row.dest || "",
        state: ST_TXT[s.st] || s.st, writer: s.row.by_name || "", checker: s.by ? s.by.by_name || "" : "", checkedAt: c ? c.date + " " + c.time : "" }; })
      .filter(r => r.date >= from && r.date <= to);
  }
  // 저장 뒤 한 줄. done = 적은 사람이 바로 확인까지 했나(부서장)
  function savedTxt(d, done) {
    const f = d.flow || "discard", q = `${itemName(d.item)} ${d.qty}장`;
    if (f === "soil") return `${q} 오염을 적었습니다. 세탁해 다시 쓰므로 재고는 그대로입니다.`;
    if (f === "discard") return done ? `${q} 폐기를 적고 확인했습니다(폐기 합계에 들어감).` : `${q} 폐기를 적었습니다. 부서장이 확인하면 반영됩니다.`;
    return done ? `${q} ${FN[f]}을 적고 확인했습니다(총재고에서 빠짐).` : `${q} ${FN[f]}을 적었습니다. 부서장이 확인하면 총재고에서 빠집니다.`;
  }
  OPS.LinenLedger = { loadItems, btnName, CSV_COLS, csvRows, ITEMS, WHYS, NAME, FLOWS, FN, flowOf, flowOn, items, itemName, dlgWhy, rowOf, qMax, LATE_H, states, api, card, mine, dlg, savedTxt, longDigits, hoursSince };
})(typeof window !== "undefined" ? window : globalThis);
