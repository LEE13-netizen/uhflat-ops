/* [web] PAPA 밴 예약(대표 결정 545 · 548 · 550 · 551, DB 규칙 0109, 설계 docs/PAPA-연동-545-설계메모.md 2장)
   - 구글 시트의 서초 픽업 · 샌딩 예약을 각 호수에 보인다. 읽는 곳은 서버(papa_list)뿐, 시트는 바꾸지 않는다
   - 보는 곳: 커맨드 센터 「PAPA」 탭(오늘 · 내일 예약이나 「호수 확인」이 있을 때만) · 배치도 「P」 · 객실 창 한 줄 · 1시간 전 띠 · 보관함 「PAPA」
   - 볼 사람: 프론트 · 관리 · OWNER 개인 계정(서버가 다시 막음). 성함 · 연락처 · 금액은 줄을 펼칠 때만 받고(조회 기록) 이 기기에 저장하지 않는다
   - 0109 전(함수 없음)이면 아무것도 보이지 않는다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, D = document;
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = { on: false, off: false, rows: [], sync: null, seg: "", open: null, pax: new Map(), msg: "", undo: null, busy: false, dlg: null, arch: new Map(), at: 0 };
  const may = () => !!(OPS.SB && OPS.Guest && OPS.Guest.can());   // 받을 수 있는 계정(서버와 같은 기준) — 자료 받기 · 알림을 눌러 열기
  const can = () => may() && !["HK", "FM"].includes(OPS.viewRole ? OPS.viewRole() : "");   // 화면에 보일지: OWNER가 부서를 키핑 · 시설로 바꿔 보면 실제 그 부서 화면처럼 숨김(2026-12-28 대표 지적)
  const kst = ms => new Date((ms == null ? Date.now() : ms) + 9 * 36e5).toISOString();
  const today = () => kst().slice(0, 10), plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const at = r => r.date && r.time ? Date.parse(r.date + "T" + r.time + ":00+09:00") : null;
  const day = d => (+d.slice(5, 7)) + "/" + (+d.slice(8)) + "(" + "일월화수목금토"[new Date(d + "T00:00:00Z").getUTCDay()] + ")";
  const no = id => { const [b, n] = String(id).split("-"); return (b === "main" ? "본 " : b === "annex" ? "신 " : "") + n; }, num = id => String(id).split("-").pop();
  const KIND = { send: "샌딩", pickup: "픽업" }, CAR = { papa: "배차 완료", ext: "배차 완료 · 외부", wait: "배차 대기", fail: "배차 실패" };
  const car = r => CAR[r.car] || "배차 확인 안 됨";
  const place = r => r.rooms && r.rooms.length ? r.rooms.map(no).join(" · ") : (r.bld === "annex" ? "신관" : "본관") + " · 호수 없음";
  const left = r => { const t = at(r); return t == null ? null : Math.ceil((t - Date.now()) / 6e4); }, near = r => { const m = left(r); return m != null && m >= 0 && m <= 60 && ["our", "check"].includes(r.st); };
  const past = r => { const m = left(r); return m != null && m < 0; };
  const leftTxt = r => { const m = left(r); return (m < 1 ? "곧" : m + "분 뒤") + (r.kind === "pickup" ? " 도착" : " 출발"); };
  const WHY = r => { const n = (r.rooms || []).map(num).join(" · "), a = [];
    a.push(r.why === "noroom" ? (r.rcode === "text" ? "시트의 호수를 읽지 못함" : "시트에 호수가 비어 있음") : r.why === "stay" ? n + "호는 이날 투숙 기간이 아님" : r.why === "moved" ? "같은 손님이 다른 방에 있음" : r.why === "changed" ? "시트가 바뀜 — 다시 확인" : r.why === "date" ? "시트의 탑승일을 읽지 못함" : "");
    if ((r.flag || []).includes("dow")) a.push("시트의 날짜와 요일이 다름"); if ((r.flag || []).includes("time")) a.push("시각 확인"); return a.filter(Boolean).join(" · "); };
  const BY = { phone: "연락처", name: "성함" }, byTxt = b => (Array.isArray(b) ? b : []).map(x => BY[x] || x).join(" · ") + " 같음";
  const CODE = { gperm: "시트 보기 권한 없음", header: "시트의 칸이 바뀜", budget: "구글 실행 한도", gapi: "구글 시트 읽기 실패", script: "연동 오류" };
  // 시트 확인 시각: 하루 1번(07시) 확인한다. 실패 까닭이 있거나 26시간이 넘으면 멈춤으로
  const DAILY = "하루 한 번(아침 7시) 확인합니다. 그 뒤에 들어온 당일 예약은 여기에 없으니 PAPA 시트를 보고 직접 챙겨 주세요.";
  function sync() {
    const y = S.sync; if (!y || !y.okAt) return { bad: true, t: "시트를 아직 받지 못함" + (y && y.code ? " — " + (CODE[y.code] || "연동 오류") : "") };
    const m = Math.max(0, Math.round((Date.now() - Date.parse(y.okAt)) / 6e4)), ago = m < 60 ? m + "분 전" : m < 1440 ? Math.floor(m / 60) + "시간 전" : Math.floor(m / 1440) + "일 전", bad = !!y.code || m > 1560;
    return { bad, t: "시트 확인 " + ago + (bad ? " · 멈춤" + (y.code ? "(" + (CODE[y.code] || "연동 오류") + ")" : "") + " — 시트에서 직접 확인" : y.held ? " · 시트의 줄이 크게 줄어 없어진 예약은 반영하지 않음" : "") };
  }

  // ---- 서버 ----
  const fail = e => { const m = e && e.message; return m && /[가-힣]/.test(m) ? m : "PAPA 예약을 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요."; };
  async function rpc(fn, a) { const { data, error } = await OPS.SB.rpc(fn, a || {}); if (error) { if (error.code === "PGRST202" || error.code === "42883" || /Could not find the function|does not exist/.test(error.message || "")) S.off = true; throw error; } return data; }
  async function load() {
    if (!may() || S.off) { if (S.on) { S.on = false; S.rows = []; S.pax.clear(); changed(); } return; }
    try { const d = await rpc("papa_list"); S.on = true; S.rows = d.rows || []; S.sync = d.sync; S.at = Date.now(); } catch (e) { if (e && e.code === "42501") { S.on = false; S.rows = []; } }
    changed();
  }
  const changed = () => { paintDlg(); try { D.dispatchEvent(new Event("ops:papa")); D.dispatchEvent(new Event("ops:cctabs")); } catch (e) {} };
  function pax(id) {   // 성함 · 연락처 · 금액: 펼칠 때 한 번 받아 10분만 기억
    const x = S.pax.get(id); if (x && (x.busy || Date.now() - x.at < 6e5)) return x;
    const n = { busy: true, at: Date.now() }; S.pax.set(id, n);
    rpc("papa_get", { p_id: id }).then(d => { S.pax.set(id, Object.assign({ at: Date.now() }, d)); changed(); }, e => { S.pax.set(id, { at: Date.now() - 57e4, err: fail(e) }); changed(); });
    return n;
  }
  const put = r => { S.rows = S.rows.map(x => x.id === r.id ? r : x); S.arch.forEach(a => { if (a.rows) a.rows = a.rows.map(x => x.id === r.id ? r : x); }); };
  async function act(id, what, room) {
    if (S.busy) return; S.busy = true; S.msg = ""; S.undo = null; changed();
    try { const r = await rpc("papa_act", { p_id: id, p_act: what, p_room: room || null }); put(r); S.undo = what === "undo" ? null : id; S.dlg = null;
      S.msg = what === "pick" ? "✓ " + no(room) + "호로 정함 — 배치도와 객실 창에 보입니다" : what === "other" ? "✓ 「우리 객실 아님」으로 옮김 — 보관함 「PAPA」에 남습니다" : "✓ 되돌렸습니다"; }
    catch (e) { S.msg = fail(e); S.bad = true; await load().catch(() => {}); }
    S.busy = false; changed();
  }

  // ---- 줄 ----
  function details(r) {
    const x = pax(r.id), v = (a, t) => a ? `<b data-noi18n>${esc(a)}</b>` : `<span class="w0">${t || "시트에 없음"}</span>`;
    return `<dl class="ppo">${x.busy ? `<dt>성함</dt><dd>불러오는 중…</dd>` : x.err ? `<dt>성함</dt><dd>${esc(x.err)}</dd>` : `<dt>성함</dt><dd>${v(x.name)}</dd><dt>연락처</dt><dd>${v(x.phone, x.phoneGone ? "3개월이 지나 지웠음" : "")}</dd><dt>금액</dt><dd>${v(x.amount)}</dd>`}<dt>시트</dt><dd>${r.n}번${r.booked ? " · 예약 " + esc(day(r.booked)) : ""}</dd></dl>`
      + (r.mark ? `<p class="ppb2">${esc(r.markBy || "직원")}님이 ${r.mark === "pick" ? "방을 정함" : "「우리 객실 아님」으로 옮김"} <button type="button" class="btn sm" data-ppact="undo" data-id="${r.id}">되돌리기</button></p>` : "");
  }
  function row(r, o) {
    o = o || {}; const op = o.open || S.open === r.id, dead = r.st === "fail", nr = near(r), info = [r.kind === "pickup" ? (r.airport ? r.airport + " 도착" : "") : r.airport, r.flight, r.people != null ? r.people + "명" : "", r.bags ? (/[^\d\s]/.test(r.bags) ? r.bags : "캐리어 " + r.bags) : ""].filter(Boolean).map(z => `<span class="ppnw">${esc(z)}</span>`).join(" · ");
    const chk = r.st === "check", may = chk && r.may;
    return `<div class="ppr${nr ? " near" : ""}${dead || past(r) ? " off" : ""}" data-pp="${r.id}"><button type="button" class="pph" data-ppopen="${r.id}" aria-expanded="${op}"><span class="t${r.time ? "" : " w"}">${r.time ? esc(r.time) : "시각 확인"}</span><span class="h">${esc(place(r))}<i>${KIND[r.kind] || ""}</i></span><span class="c ${dead ? "" : /완료/.test(car(r)) ? "ok" : "wait"}">${dead ? "배차 실패(이용 불가)" : car(r)}</span><span class="m">${o.date && r.date ? esc(day(r.date)) + " · " : ""}${nr ? `<span class="nr">${leftTxt(r)}</span> · ` : ""}${info || "편명 · 인원 없음"}</span></button>${op ? details(r) : ""}${chk ? `<div class="ppy">${may ? `<b>혹시 ${esc(num(may))}호?</b> ${esc(byTxt(r.mayBy))}<br>` : ""}${esc(WHY(r))} <span class="w0">· 시트 ${r.n}번</span></div><div class="a">${may ? `<button type="button" class="btn main" data-ppact="pick" data-id="${r.id}" data-pproom="${esc(may)}">${esc(num(may))}호 맞음</button><button type="button" class="btn" data-pppick="${r.id}">다른 방</button>` : r.date ? `<button type="button" class="btn main" data-pppick="${r.id}">방 고르기</button>` : ""}<button type="button" class="btn" data-ppact="other" data-id="${r.id}">우리 객실 아님</button></div>` : o.open && (r.flag || []).length ? `<div class="ppy">${esc(WHY(r))}</div>` : ""}</div>`;
  }
  const msgH = () => S.msg ? `<p class="ppmsg" role="status">${esc(S.msg)}${S.undo ? ` <button type="button" class="btn sm" data-ppact="undo" data-id="${S.undo}">되돌리기</button>` : ""}</p>` : "";
  const chkRows = () => S.rows.filter(r => r.st === "check" && !past(r)), soon = () => { const t = today(), e = plus(t, 1); return S.rows.filter(r => r.date && r.date <= e && ["our", "fail"].includes(r.st)); };
  // 탭: 볼 것이 없는 날은 null. n = 오늘 남은 예약 + 「호수 확인」(겹치면 한 번)
  function tab() {
    if (!S.on || !can()) return null; const chk = chkRows(), near2 = soon(); if (!chk.length && !near2.length) return null;
    const t = today(), ours = S.rows.filter(r => ["our", "fail"].includes(r.st) && r.date && r.date <= plus(t, 7)), n = new Set(chk.concat(S.rows.filter(r => r.date === t && r.st === "our" && !past(r))).map(r => r.id)).size;
    const seg = S.seg || (near2.length ? "our" : "chk"), L = (seg === "our" ? ours : chk).slice().sort((a, b) => (a.date || "9").localeCompare(b.date || "9") || (a.st === "fail") - (b.st === "fail") || (a.time || "99").localeCompare(b.time || "99")), days = [...new Set(L.map(r => r.date || ""))], y = sync();
    const live = ours.filter(r => r.st === "our" && !past(r)).length;
    return { n, html: `<div class="pp"><div class="seg" role="group" aria-label="PAPA 예약"><button type="button" data-ppseg="our" aria-pressed="${seg === "our"}">우리 객실<b>${live}</b></button><button type="button" data-ppseg="chk" aria-pressed="${seg === "chk"}">호수 확인<b>${chk.length}</b></button></div>${msgH()}<p class="age${y.bad ? " bad" : ""}">${esc(y.t)} · 줄을 누르면 성함 · 연락처</p><p class="age">${DAILY}</p>${days.map(d => `<h4>${d === t ? "오늘 " : d === plus(t, 1) ? "내일 " : ""}${d ? esc(day(d)) : "날짜 확인"}</h4>${L.filter(r => (r.date || "") === d).map(r => row(r)).join("")}`).join("") || `<p class="chempty">${seg === "our" ? "7일 안에 우리 객실 예약이 없습니다." : "확인할 호수가 없습니다."}</p>`}<button type="button" class="ppm" data-pparch="1">지난 것 · 전체는 보관함 「PAPA」에서 ›</button></div>` };
  }
  // 배치도 칸(오늘 것만): 휴대폰은 「P」, PC는 「P 10:40」. 배차 실패는 넣지 않는다
  const ofRoom = id => S.on && can() ? S.rows.filter(r => r.st === "our" && r.date === today() && (r.rooms || []).includes(id)) : [];
  function mark(id) { const L = ofRoom(id); if (!L.length) return ""; const r = L.find(x => !past(x)) || L[L.length - 1]; return `<span class="ppb" aria-hidden="true">P${r.time ? `<i> ${esc(r.time)}</i>` : ""}</span>`; }
  const say = id => { const L = ofRoom(id); return L.length ? "오늘 PAPA " + L.map(r => (KIND[r.kind] || "") + (r.time ? " " + r.time : "")).join(" · ") : ""; };
  const legend = () => S.on && can() && S.rows.some(r => r.st === "our" && r.date === today()) ? `<li class="ppk"><span class="ppb">P</span>오늘 PAPA</li>` : "";
  // 객실 창: 그 손님(입실일)의 예약만
  function room(id, from, to) {
    if (!S.on || !can() || !from || !to) return "";
    return S.rows.filter(r => ["our", "fail"].includes(r.st) && (r.rooms || []).includes(id) && r.date >= from && r.date <= to && (!r.gci || !r.gci[id] || r.gci[id] === from)).map(r => {
      const dead = r.st === "fail", x = dead ? null : pax(r.id), hd = `<b>${KIND[r.kind] || ""} ${esc(day(r.date))}${r.time ? " " + esc(r.time) : " 시각 확인"}</b>`;
      return `<div class="gl ppg1${dead ? " off" : ""}"><span class="gk">PAPA</span><span class="gv">${hd}${dead ? " · 배차 실패(이용 불가)" : `${[r.airport, r.flight, r.people != null ? r.people + "명" : "", r.bags ? (/[^\d\s]/.test(r.bags) ? r.bags : "캐리어 " + r.bags) : ""].filter(Boolean).map(z => " · " + esc(z)).join("")} · <span class="${/완료/.test(car(r)) ? "ok" : "wait"}">${car(r)}</span><span class="ppx">${x.busy ? "성함 불러오는 중…" : x.err ? esc(x.err) : `성함 <b data-noi18n>${esc(x.name || "없음")}</b> · 연락처 <span data-noi18n>${esc(x.phone || "없음")}</span> · 금액 <span data-noi18n>${esc(x.amount || "없음")}</span>`}</span>`}</span></div>`; }).join("");
  }
  // 1시간 전 띠(빨강 아님)
  function band() { if (!S.on || !can()) return null; const L = S.rows.filter(near).sort((a, b) => at(a) - at(b)); if (!L.length) return null; const r = L[0];
    return { papa: r.id, id: "papa", n: 0, label: `PAPA ${KIND[r.kind] || ""} ${left(r) < 1 ? "곧" : left(r) + "분 뒤"} · ${r.st === "check" ? (r.bld === "annex" ? "신관" : "본관") + " 호수 확인" : place(r)} · ${car(r)}${L.length > 1 ? " 외 " + (L.length - 1) + "건" : ""}`, title: "누르면 이 예약이 열립니다" }; }

  // ---- 창: 예약 하나 · 방 고르기 ----
  function dlg() { let d = D.getElementById("ppDlg"); if (!d) { d = D.createElement("dialog"); d.id = "ppDlg"; d.className = "ppd"; d.setAttribute("aria-label", "PAPA 예약"); d.addEventListener("close", () => { S.dlg = null; }); D.body.appendChild(d); } return d; }
  const find = id => S.rows.find(r => r.id === id) || [...S.arch.values()].flatMap(a => a.rows || []).find(r => r.id === id);
  function paintDlg() {
    const d = D.getElementById("ppDlg"); if (!S.dlg) { if (d && d.open) d.close(); return; }
    const el = dlg(), r = find(S.dlg.id); let h;
    if (!r) h = `<h3>PAPA 예약</h3><p>${S.dlg.wait ? "불러오는 중…" : "이 예약을 찾지 못했습니다. 보관함 「PAPA」에서 찾아 주세요."}</p>`;
    else if (S.dlg.pick) { const p = S.dlg.pick;
      h = `<h3>이 손님의 방 고르기</h3>${p.err ? `<p>${esc(p.err)}</p>` : p.busy ? `<p>손님 목록을 불러오는 중…</p>` : `<p>${r.bld === "annex" ? "신관" : "본관"} · ${KIND[r.kind]} ${esc(day(r.date))}${r.time ? " " + esc(r.time) : ""}<br>탑승자 <b data-noi18n>${esc(p.name || "없음")}</b> · <span data-noi18n>${esc(p.phone || "연락처 없음")}</span> · 시트 ${r.n}번<br>같은 손님을 누르세요. 시트는 바뀌지 않습니다.</p>${(p.rows || []).length ? `<div class="ppg">${p.rows.map(x => `<button type="button" data-ppact="pick" data-id="${r.id}" data-pproom="${esc(x.room)}"><b>${esc(num(x.room))}</b><span class="nm" data-noi18n>${esc(x.name || "성함 없음")}</span><span class="by">${x.by ? esc(byTxt(x.by)) + " · " : ""}${esc(day(x.ci))} ~ ${esc(day(x.out))}</span></button>`).join("")}</div>` : `<p><b>그날 ${r.bld === "annex" ? "신관" : "본관"}에 묵는 손님이 없습니다.</b> 우리 손님이 아니면 [우리 객실 아님]을 누르세요.</p><button type="button" class="btn" data-ppact="other" data-id="${r.id}">우리 객실 아님</button>`}`}`; }
    else h = `<h3>PAPA 예약</h3>${msgH()}<div class="pp">${row(r, { open: true, date: true })}</div>${r.st === "other" ? `<p>우리 객실 아님${r.why === "notlist" ? " · OPS 객실 목록에 없는 방" : ""}</p>` : r.st === "gone" ? `<p>시트에서 없어진 예약입니다.</p>` : ""}`;
    const s = el.scrollTop; el.innerHTML = h + `<button type="button" class="btn ppclose" data-ppclose="1">닫기</button>`; if (!el.open) el.showModal(); el.scrollTop = s;
  }
  function openRide(id) { id = +id; if (!id || !may()) return; S.msg = ""; S.undo = null; S.dlg = { id, wait: !find(id) }; if (S.dlg.wait) load().then(() => { if (S.dlg) S.dlg.wait = false; paintDlg(); }); paintDlg(); }
  function pick(id) { const p = { busy: true }; S.dlg = { id, pick: p }; paintDlg(); rpc("papa_pick_list", { p_id: id }).then(d => { Object.assign(p, d, { busy: false }); paintDlg(); }, e => { p.err = fail(e); p.busy = false; paintDlg(); }); }

  // ---- 보관함 「PAPA」 ----
  const PER = [["week", "앞뒤 7일"], ["next", "앞으로 1년"], ["m1", "지난 31일"], ["y1", "지난 1년"]], ST = [["", "전체"], ["our", "우리 객실"], ["check", "호수 확인"], ["other", "우리 객실 아님"], ["fail", "배차 실패"], ["gone", "시트에서 없어짐"]];
  function arch(chipRow, per, f) {
    per = PER.some(x => x[0] === per) ? per : "week"; const t = today(), R = { week: [-7, 7], next: [0, 365], m1: [-31, 0], y1: [-365, 0] }[per].map(n => plus(t, n)), k = R.join("|"), a = S.arch.get(k);
    if (!a || (!a.busy && Date.now() - a.at > 6e4)) { const o = Object.assign({}, a, { busy: true, at: Date.now() }); S.arch.set(k, o); rpc("papa_list", { p_from: R[0], p_to: R[1] }).then(d => { S.arch.set(k, { at: Date.now(), rows: d.rows || [] }); S.sync = d.sync; changed(); }, e => { S.arch.set(k, { at: Date.now(), err: fail(e) }); changed(); }); }
    const all = a && a.rows, c = s => all.filter(r => !s || r.st === s).length, y = sync(), dt = r => r.date || r.booked || "";
    const L = all ? all.filter(r => !f || r.st === f).sort((x, z) => (per === "next" ? 1 : -1) * ((dt(x) + (x.time || "")).localeCompare(dt(z) + (z.time || "")))) : [];
    const what = r => (r.st === "check" ? "호수 확인 · 시트 " + r.n + "번" : r.st === "other" ? "우리 객실 아님" + (r.why === "notlist" ? " · 목록에 없는 방" : r.markBy ? " · " + r.markBy : "") : r.st === "fail" ? "배차 실패(이용 불가)" : r.st === "gone" ? "시트에서 없어짐" : "우리 객실 · " + car(r));
    return `<section class="card"><h2>PAPA <span class="c">${all ? L.length : ""}</span></h2><p class="sub${y.bad ? " ppbad" : ""}">${esc(y.t)} · 탑승일에서 연락처 3개월 · 나머지 1년 뒤 자동 삭제</p><p class="sub">${DAILY}</p><div class="abar">${chipRow(PER, per, "data-ppper")}</div>${a && a.err ? `<p class="rhwarn" role="alert">${esc(a.err)}</p>` : !all ? `<p class="sub">불러오는 중…</p>` : `<div class="abar">${chipRow(ST.filter(x => !x[0] || c(x[0]) || f === x[0]).map(x => [x[0], x[1] + " " + c(x[0])]), f || "", "data-ppst")}</div>${L.length ? `<div class="alist">${L.map(r => `<div class="arow${r.st === "check" ? " ppw" : r.st === "our" ? "" : " ppx"}" tabindex="0" role="button" data-ppride="${r.id}"><span class="ad">${r.date ? esc(day(r.date)) : "날짜 확인"}${r.time ? " " + esc(r.time) : ""}</span><span class="ar">${esc(place(r))}</span><span class="at">${[KIND[r.kind], r.airport, r.people != null ? r.people + "명" : ""].filter(Boolean).map(esc).join(" · ")}</span><span class="am">${esc(what(r))}</span></div>`).join("")}</div>` : `<div class="empty">이 기간에 예약이 없습니다.</div>`}`}</section>`;
  }

  // ---- 누르기 ----
  D.addEventListener("click", e => {
    const q = s => e.target.closest && e.target.closest(s); let b;
    if (q("[data-ppclose]")) { S.dlg = null; paintDlg(); return; }
    if ((b = q("[data-ppact]"))) { e.preventDefault(); act(+b.dataset.id, b.dataset.ppact, b.dataset.pproom); return; }
    if ((b = q("[data-pppick]"))) { pick(+b.dataset.pppick); return; }
    if ((b = q("[data-ppseg]"))) { S.seg = b.dataset.ppseg; S.msg = ""; S.undo = null; changed(); return; }
    if ((b = q("[data-ppopen]"))) { if (b.closest("#ppDlg")) return; const id = +b.dataset.ppopen; S.open = S.open === id ? null : id; changed(); const n = D.querySelector(`#chatTabP [data-ppopen="${id}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if ((b = q("[data-ppride]"))) openRide(b.dataset.ppride);
  });
  D.addEventListener("keydown", e => { const b = (e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("div[data-ppride]"); if (b) { e.preventDefault(); openRide(e.target.dataset.ppride); } });
  function param(u) { const p = new URLSearchParams(u), id = p.get("papa"); if (!id || !/^\d+$/.test(id)) return ""; openRide(id); return id; }
  function mount() {
    if (S.t || !may()) return; const first = new URLSearchParams(location.search).get("papa");
    load().then(() => { if (!S.on || !first) return; param(location.search); const p = new URLSearchParams(location.search); p.delete("papa"); try { history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash); } catch (e) {} });
    S.t = setInterval(() => { if (D.hidden) return; if (Date.now() - S.at > 5 * 6e4) load(); else if (S.rows.some(r => { const m = left(r); return m != null && m > -2 && m < 62; })) changed(); }, 6e4);
    D.addEventListener("visibilitychange", () => { if (!D.hidden && Date.now() - S.at > 6e4) load(); });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.opsPush && /papa=/.test(e.data.u || "")) load().then(() => param(e.data.u)); });
  }
  OPS.Papa = { tab, mark, say, legend, room, band, arch, open: openRide, load, state: () => ({ on: S.on && can(), n: S.rows.length }) };
  G.OPS_PAPA = { mount };
})(typeof window !== "undefined" ? window : globalThis);
