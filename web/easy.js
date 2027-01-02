/* [web] 2027-01-01 대표 지시 634 「쉬운 화면」(원문은 CLAUDE.md) — 어르신 메이드용. 직함이 「룸메이드 간편」(OPS.EZ_TITLE, js/model.js)이면 늘 이 화면
   화면 = 내 방 카드만: 시작 전 → 청소 중 → 인스펙 대기 / 끝. 단추 = [청소 시작] · [청소 끝] · [되돌리기] · [문제 있음]뿐. 글자 20px 이상, 단추 64px 이상
   - 저장은 모두 지금 길 그대로(svcAct · dutyMark · 채팅 보내기). 여기는 그리기와 "쓴 글을 어디로 보낼지"만 정한다. app.js 안쪽 값은 인자 A로 받는다
   - 인스펙 체크가 없다 → 청소 끝 도장에 ez 표시 → 부서장 · 하우스맨 「인스펙 대기」 카드에 "메이드 체크 없음"
   - 린넨은 기본 수량으로 남고(대표 답 "문제가 없으면 수건 린넨 등 기본 량으로"), 린넨 글이 있으면 짐작으로 고치지 않고 lnAsk 칸 → 부서장 카드 「린넨 확인」 */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let A = null, P = null; const draft = {};   // A = app.js가 준 함수들 · P = 열린 [문제 있음] 창
  const en = () => A.en(), W = (ko, e) => (en() ? e : ko);

  // ---------- 쓴 글 읽기(순수 계산) ----------
  const STILL = /손님(?:이|은|께서)? ?(?:아직 ?)?(?:방에 ?|안에 ?)?(?:있(?:음|어|습|으세)|계(?:심|세|셔|십)|안 ?나(?:감|가|갔|오)|주무|자고|자요)|아직 ?(?:안 ?나(?:감|갔|가)|손님)|퇴실 ?안 ?(?:함|했|하)|guest.{0,12}(?:still|inside|in (?:the )?room|not (?:left|out|gone))|still (?:in|inside|here)(?![a-z])/i;
  const NOSTILL = /손님.{0,8}(?:물건|짐|가방|지갑|핸드폰|휴대폰|요청|말씀)|손님 ?(?:없|나갔|나감|나가심)/;
  const DND = /방해 ?금지|청소 ?(?:하지|금지)|d\.?n\.?d\.?(?![a-z])|do not disturb/i, REFUSE = /거절|청소 ?(?:안 ?해도|필요 ?없|괜찮)|(?:no|don'?t|doesn'?t) (?:want|need).{0,12}clean/i;
  const LINEN = /수건|타[월올]|시트|커버|패드|린넨|바스|페이스|towel|sheet|linen|cover|duvet/i;
  // 넣은 수 · 버린 것을 알리는 마디 = 갖다 달라는 말이 아님(쉬운 화면에서는 "넣었어요"도 청소하며 넣은 것)
  const LNOTE = /넣(?:음|었|어 ?(?:놨|둠|뒀))|안 ?넣|못 ?넣|갈았|교체(?:함|했)|버(?:림|렸)|오염|찢(?:어|김)|얼룩|더러|only put|put (?:only|in)|threw|stain|torn|dirty/i, ASK = /주세|부탁|갖다|가져다|올려|보내|필요|please|need|bring/i;
  const ROOMISH = /(?<![0-9])[0-9]{3,4}(?![0-9])/;
  // text → { body, pz(해석), ln(린넨 글?), still: "" | "co"(프론트 소리 · 풍선) | "stay"(못 들어감) | "fo"(프론트에 글), why, tell(부서장을 부를까) }
  function read(text, x, name, parse) {
    const t = String(text || "").replace(/\s+/g, " ").trim(), o = { body: `${name}호 ${t}`, pz: { kind: "chat" }, ln: LINEN.test(t), still: "", why: "", tell: false };
    if (!t) return Object.assign(o, { body: `${name}호 문제 있음`, tell: true });
    const s = x.s || {}, before = !s.start && !s.cleaned && !s.done, X = t.split(/[.,!\n]+|(?<=음|함|됨|림|힘|짐)\s+(?=\S)/).map(z => z.trim()).filter(Boolean);
    const isStill = z => STILL.test(z) && !NOSTILL.test(z), rest = [];
    X.forEach(z => {
      if (isStill(z)) { o.still = x.type === "out" && !s.co && !s.done ? "co" : x.type === "stay" && before ? "stay" : "fo"; o.why = "in"; return; }
      if (x.type === "stay" && before && (DND.test(z) || REFUSE.test(z)) && !ASK.test(z)) { o.still = "stay"; o.why = DND.test(z) ? "dnd" : "refuse"; return; }
      if (LINEN.test(z) && LNOTE.test(z) && !ASK.test(z)) return;   // 린넨 수 알림 → 글로만 + 린넨 확인
      rest.push(z);
    });
    if (o.still === "fo") o.body = `프론트 확인 부탁드립니다 — ${o.body}`;
    const body = rest.join(", ");
    if (!body) return o;
    const p = parse ? parse(`${name}호 ${body}`) : null, L = !p ? [] : p.kind === "multi" ? p.list : [p], REC = ["deliv", "defect", "lost"], ok = q => REC.includes(q.kind) && !q.need && !q.left;
    if (L.length && L.some(ok)) o.pz = p; else if (p && p.sos) o.pz = Object.assign({ kind: "chat" }, { sos: p.sos, urgent: true });
    o.tell = !(L.length && L.every(ok)) && !(o.ln && rest.every(z => LINEN.test(z)));   // 못 알아본 것이 있으면 부서장을 부른다(린넨 글은 부서장 카드에 따로 나옴)
    if (ROOMISH.test(body) && !(L.length && L.every(ok))) o.tell = true;
    return o;
  }

  // ---------- 보낸 글 · 온 답(이 기기: 글 번호 · 시각만, 글은 적어 두지 않음) ----------
  const KEY = "ezSent", day = () => OPS.ymd(Date.now()), me = () => (OPS.Auth && OPS.Auth.uid) || "";
  const box = () => { try { const o = JSON.parse(A.mem.get(KEY, "") || "null"); if (o && o.d === day() && o.u === me()) return o; } catch (e) {} return { d: day(), u: me(), L: [], ok: [] }; };
  const save = o => A.mem.set(KEY, JSON.stringify(o));
  const txt = {}, asked = {};
  const msgs = () => (OPS.Chat && OPS.Chat.msgs ? OPS.Chat.msgs() : []);
  function sentOf(rid) {
    const z = box().L.filter(y => y.r === rid).pop(); if (!z) return null;
    if (txt[z.m] == null) { const m = msgs().find(y => y.id === z.m); if (m) txt[z.m] = m.body; else if (!asked[z.m] && OPS.ChatData && OPS.ChatData.one) { asked[z.m] = 1; OPS.ChatData.one(z.m).then(y => { if (y && y.body) { txt[z.m] = y.body; A.soon(); } }).catch(() => {}); } }
    return { at: z.at, t: String(txt[z.m] || "").replace(/^프론트 확인 부탁드립니다 — /, "").replace(/^(?:\S+ )?\d+호 /, "") };
  }
  // 답 = 나를 부른 글 + 내가 오늘 문제를 보낸 방에 그 뒤 올라온 다른 사람 글(자동 글 제외)
  function answers() {
    const o = box(), u = me(); if (!u) return [];
    return msgs().filter(m => m && m.uid !== u && m.kind === "user" && !m.deleted_at && OPS.ymd(Date.parse(m.at)) === o.d && !o.ok.includes(m.id)
      && ((m.mention_uids || []).includes(u) || o.L.some(z => m.id > z.m && ((m.rooms || []).includes(z.r) || m.reply_to === z.m)))).slice(0, 5);
  }
  const trOf = m => { const r = m.tr; if (!r) return ""; const v = typeof r === "string" ? r : en() ? r.en : r.ko; return v && v !== m.body ? v : ""; };

  // ---------- 그리기 ----------
  const UNDO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>`;
  const kindW = x => (x.type === "out" ? W("퇴실 청소", "Check-out clean") : x.kind === "전체재실" ? W("전체재실 청소", "Full stay clean") : W("재실 청소", "Stay clean"));
  const hm = o => esc(A.tAt(o));
  function stateOf(x) {
    const s = x.s || {}, blk = A.fsBlock(x), ne = OPS.Svc.noEnt(x), dz = OPS.Svc.dlvOnly(x);
    if (s.done) return "done"; if (x.type === "out" && s.cleaned) return "wait";
    if (blk && !s.start) return "stop"; if (s.start) return "ing"; if (dz) return "dlv"; if (ne) return "ne";
    return x.type === "out" && !s.co ? "before2" : "before";
  }
  function card(x, twoB) {
    const s = x.s || {}, id = esc(x.id), no = esc(x.r.no), k = stateOf(x), blk = A.fsBlock(x), b = A.pastLock() ? null : A.bkOf(x), ask = A.st.bkAsk === x.id && b && b.stop, just = A.st.ezJust === x.id && k === "ing", snt = sentOf(x.id);
    const go = (act, label, ok) => `<button type="button" class="go${ok ? " ok" : ""}" data-ez="${act}|${id}"${A.st.ezBusy === x.id ? " disabled" : ""}>${label}</button>`;
    let cls = "", line = "", btn = "", undo = b && !ask ? `data-fsback="${id}"` : "";
    if (k === "done") { cls = "fin"; line = `${W("끝", "Done")} <small>${hm(s.done)}</small>`; }
    else if (k === "wait") line = `${W("인스펙 대기", "Waiting for check")}<br><small>${W("부서장이 확인합니다. 더 할 일은 없습니다", "The supervisor will check. Nothing more to do")}</small>`;
    else if (k === "ing") { cls = "ing"; line = `${W("청소 중", "Cleaning")} <small>${W(`${hm(s.start)} 시작`, `started ${hm(s.start)}`)}</small>`; btn = just ? `<p class="memo"><b>${W("방금 시작한 방입니다. 청소가 끝났나요?", "You just started this room. Is it finished?")}</b></p>${go("yes", W("네, 끝났습니다", "Yes, finished"), true)}<button type="button" class="s wide" data-ez="no|${id}">${W("아니요", "No")}</button>` : go("end", W("청소 끝", "Finish cleaning"), true); }
    else if (k === "stop") { cls = "stop";
      if (blk.sent) { line = `${W("프론트가 확인 중입니다", "Front desk is checking")}<br><small>${W("기다려 주세요", "Please wait")}</small>`; if (s.stillIn && s.stillIn.uid === me()) undo = `data-fsun="still|${id}|0"`; }
      else line = `${W("들어가지 마세요", "Do not enter")}<br><small>${blk.k === "fix" ? W("고치는 중인 방입니다", "This room is under repair") : blk.at ? W(`${esc(blk.at)}부터 들어갈 수 있습니다`, `You can enter from ${esc(blk.at)}`) : ""}</small>`; }
    else if (k === "ne") { const n = OPS.Svc.noEnt(x); line = `${W("못 들어감", "Could not enter")} <small>${esc(W(OPS.Svc.NOENT[n.why], { dnd: "Do not disturb", refuse: "Guest said no", in: "Guest inside" }[n.why] || ""))} · ${hm(n)}</small>`; btn = go("start", W("청소 시작", "Start cleaning")); undo = `data-svc="unnoent" data-id="${id}"`; }
    else if (k === "dlv") { line = `${W("배달만 함", "Delivery only")} <small>${hm(OPS.Svc.dlvOnly(x))}</small>`; undo = `data-svc="undlv" data-id="${id}"`; }
    else if (k === "before2") { line = `${W("시작 전", "Not started")}<br><small>${W("손님이 나갔는지 먼저 보세요", "Check that the guest has left")}</small>`; btn = go("left", W("손님 나감 · 청소 시작", "Guest left · Start")); }
    else { line = W("시작 전", "Not started"); btn = go("start", W("청소 시작", "Start cleaning")); }
    const r = s.reply, req = r && r.type === "time" ? [r.window ? `<span data-noi18n>${esc(r.window)}</span>` : "", ...(r.kinds || []).map(z => `<span>${esc(z)}</span>`), r.noRet ? W("돌아오는 시간 모름", "Return time unknown") : "", r.items ? `<span data-noi18n>${esc(r.items)}</span>` : ""].filter(Boolean).join(" · ") : "";
    const late = ["before", "before2", "ne", "ing", "stop"].includes(k), N = !late ? [] : [
      s.prio ? `<b>${W(`먼저 해 주세요 · ${esc(s.prio.time)} 손님 들어옴`, `Do this first · guest arrives ${esc(s.prio.time)}`)}</b>` : x.type === "out" && x.sameDayIn ? `<b>${W("오늘 손님이 들어옵니다", "New guest arrives today")}</b>` : "", A.vip(x.id) ? `<b>${W("VIP 방입니다", "VIP room")}</b>` : "",
      s.redo && !s.cleaned && !s.done ? `<b>${W("다시 청소해 주세요", "Please clean again")}</b>${s.redo.why ? ` · <span data-noi18n>${esc(s.redo.why)}</span>` : ""}` : "", req, s.memo && s.memo.text ? `<span data-noi18n>${esc(s.memo.text)}</span>` : "", x.fmemo ? `<span data-noi18n>${esc(x.fmemo)}</span>` : ""].filter(Boolean);
    const sm = late ? A.smHtml(x, { cls: "fs" }) : "";
    const stopBox = !ask ? "" : (() => { const fo = b.stop === "pw", sent = (A.st.bkSent || {})[x.id]; return `<div class="memo" role="alert"><b>${W("되돌릴 수 없습니다", "Cannot undo")}</b><br><span>${A.BK_WHY[b.stop]}</span></div>${sent ? `<p class="sent">✓ ${W("말했습니다", "Sent")} ${esc(sent)}</p>` : A.chatOn() ? `<button type="button" class="go" data-fsbkask="${id}"${A.st.bkBusy === x.id ? " disabled" : ""}>${fo ? W("프론트에 말하기", "Tell the front desk") : W("부서장에게 말하기", "Tell the supervisor")}</button>` : ""}<button type="button" class="s wide" data-fsbkx="1">${W("닫기", "Close")}</button>`; })();
    return `<section class="c ${cls}" data-fsrow="${id}" data-ezst="${k}" aria-label="${no}"><div class="l1">${twoB ? `<span class="k">${esc(A.bName(x.r.b))}</span>` : ""}<span class="no" data-noi18n>${no}</span><span class="k">${kindW(x)}</span></div><p class="st">${line}</p>
      ${N.map(z => `<p class="memo">${z}</p>`).join("")}${sm}${snt ? `<p class="sent">${W("보낸 글", "You sent")}: ${snt.t ? `<span data-noi18n>${esc(snt.t.slice(0, 80))}</span> · ` : ""}${hm(snt)}</p>` : ""}${btn}${stopBox}
      ${ask ? "" : `<div class="two">${undo ? `<button type="button" class="s" ${undo}${A.st.bkBusy === x.id ? " disabled" : ""}>${UNDO}${W("되돌리기", "Undo")}</button>` : ""}${A.y() ? "" : `<button type="button" class="s p" data-ez="prob|${id}">${W("문제 있음", "Problem")}</button>`}</div>`}</section>`;
  }
  const nos = L => L.map(x => esc(x.r.no)).join(" · ");
  const ORDER = ["ing", "before", "before2", "ne", "dlv", "wait", "stop", "done"];
  function view(api) {
    A = api; const st = A.st, SC = A.fsScope(), Q = A.fsParts(SC.L), L = [].concat(Q.todo, Q.wait, Q.ne, Q.dl, Q.done), seen = new Set(), R = L.filter(x => !seen.has(x.id) && seen.add(x.id)), duty = A.myDuty(), twoB = A.multiB() && new Set(R.map(x => x.r.b)).size > 1;
    const G0 = {}; ORDER.forEach(k => { G0[k] = []; }); R.forEach(x => G0[stateOf(x)].push(x));
    const canDo = G0.ing.length + G0.before.length + G0.before2.length + G0.ne.length, left = canDo + G0.stop.filter(x => A.fsBlock(x).k !== "fix").length, Y = A.y();
    const AD = SC.pick || Y ? { fresh: [], gone: [] } : A.asgDiff(), inWb = x => !SC.wb || x.r.b === SC.wb, D = { fresh: AD.fresh.filter(inWb), gone: AD.gone.filter(inWb) }; A.asgTell(D);
    const fr = new Set(D.fresh.map(x => x.id)), news = Y ? [] : SC.L.filter(x => OPS.Svc.hkNeedsAck(x) && !fr.has(x.id)), nOut = news.filter(x => x.type === "out"), nStay = news.filter(x => x.type !== "out");
    { const ids = news.map(x => x.id), was = st.fsNewsSeen; st.fsNewsSeen = new Set(ids); if (was && ids.some(i => !was.has(i)) && !st.locked) A.buzz("new"); }
    const line = (t, L2) => (L2.length ? `<p>${t}<br><b data-noi18n>${nos(L2)}</b></p>` : "");
    const nw = D.fresh.length + D.gone.length + news.length ? `<section class="msg" role="alert" id="ezNew">${line(W("새 방이 왔습니다", "New room for you"), D.fresh)}${line(W("다른 사람이 합니다. 하지 마세요", "Someone else will do it. Do not clean"), D.gone)}${line(W("손님이 나갔습니다", "Guest has left"), nOut)}${line(W("새 요청이 왔습니다", "New request"), nStay)}<button type="button" class="go" data-ez="seen|">${W("확인했습니다", "I see it")}</button></section>` : "";
    const ans = Y ? [] : answers(), fresh = ans.filter(m => !(st.ezAns || (st.ezAns = new Set())).has(m.id)); fresh.forEach(m => st.ezAns.add(m.id)); if (fresh.length && st.ezAnsOn && !st.locked) A.buzz("new"); st.ezAnsOn = true;
    const an = ans.map(m => `<section class="msg" role="alert" data-ezans="${m.id}"><p>${W("답이 왔습니다", "You got a reply")} · <span data-noi18n>${esc(m.name || "")}</span><br><b data-noi18n>${esc(trOf(m) || m.body)}</b>${trOf(m) ? `<br><small data-noi18n>${esc(m.body)}</small>` : ""}</p><button type="button" class="go" data-ez="ans|${m.id}">${W("확인했습니다", "I see it")}</button></section>`).join("");
    const yL = A.fsYRows(), yN = A.fsYDone();
    const yb = Y ? `<section class="msg"><p><b>${W("어제 방입니다", "Yesterday's rooms")}</b></p><button type="button" class="go" data-fsy="0">${W("오늘 방으로", "Back to today")}</button></section>` : yL.length ? `<section class="msg"><p>${W("어제 못 끝낸 방", "Not finished yesterday")}<br><b data-noi18n>${nos(yL)}</b></p><button type="button" class="go" data-fsy="1">${W("이어서 끝내기", "Finish it")}</button></section>` : "";
    const list = SC.pick ? `${A.hbAskMsg()}<div class="pick">${A.bPickBtns()}</div>`
      : !A.fsReady() ? `<section class="c" aria-busy="true"><p class="st">${W("내 방을 불러오는 중입니다", "Loading my rooms")}</p></section>`
      : !SC.L.length ? `<section class="c"><p class="st">${W("방을 기다리는 중입니다", "Waiting for rooms")}<br><small>${W("부서장이 방을 정하면 여기에 나옵니다. 방을 받았는데 안 보이면 부서장에게 말해 주세요", "Rooms appear here when the supervisor assigns them. If you have rooms but see none, tell the supervisor")}</small></p></section>`
      : ORDER.map(k => G0[k].map(x => card(x, twoB)).join("")).join("");
    const off = Q.off.length ? `<p class="note">${W("오늘 청소 안 하는 방", "No cleaning today")}: <b data-noi18n>${nos(Q.off)}</b></p>` : "";
    const nsL = Y || SC.pick || !A.nsMine ? [] : A.nsMine(SC.wb), nsh = nsL.length ? `<section class="c" data-nsline="1"><p class="st"><b data-noi18n>${nos(nsL)}</b><br>${W("손님이 안 왔습니다. 청소하지 마세요", "Guest did not come. Do not clean")}<br><small>${W("쓴 방 같으면 부서장에게 말해 주세요", "If the room looks used, tell the supervisor")}</small></p></section>` : "";   // 642
    const fin = !Y && SC.L.length && !canDo && !G0.stop.length && A.fsReady();
    return `<div class="ez" id="fsView"><div class="top"><b>${W("내 방", "My rooms")}</b><span>${!SC.L.length || Y ? "" : fin ? W("모두 끝났습니다", "All finished") : W(`남은 방 ${left}`, `${left} left`)}</span></div>
      ${yb}${nw}${an}${A.pushOff() ? `<section class="msg"><p>${W("휴대폰 알림이 꺼져 있습니다", "Phone alerts are off")}</p><button type="button" class="go" data-fspush="1">${W("알림 켜기", "Turn on alerts")}</button></section>` : ""}
      ${list}${nsh}${off}
      ${!Y && duty && SC.L.length && !canDo && A.fsReady() ? `<button type="button" class="end" data-duty="end">${W("오늘 일 끝 · 퇴근", "Finish work for today")}</button>` : ""}
      ${yN ? `<button type="button" class="end" data-fsy="all">${W("어제 끝낸 방", "Finished yesterday")} ${yN}</button>` : ""}
      <p class="who" data-noi18n>${esc(A.myName() || "")}${SC.wb ? " · " + esc(A.bName(SC.wb)) : ""}</p>
      <div class="low"><button type="button" data-fslang="1" data-noi18n>${en() ? "한국어" : "English"}</button>${OPS.Auth ? `<button type="button" data-fslogout="1" data-noi18n>${W("로그아웃", "Log out")}</button>` : ""}</div></div>`;
  }

  // ---------- [문제 있음] 창 ----------
  const rowOf = id => A.svcRows().find(x => x.id === id), nameOf = x => (A.multiB() ? A.bName(x.r.b) + " " : "") + x.r.no;
  function probOpen(id) {
    const x = rowOf(id); if (!x) return;
    if (!A.chatOn() || !OPS.ChatData) { A.oldReport(id); return; }   // 채팅이 꺼진 서버: 지금의 [문제 알리기] 창
    P = draft[id] || (draft[id] = { id, text: "", key: "", blob: null, err: "", busy: false });
    probDraw(true); if (!$("dlg").open) $("dlg").showModal(); const t = $("ezText"); if (t) t.focus({ preventScroll: true });
  }
  function probDraw(first) {   // first = 새로 여는 것 — 닫힌 창에 남은 앞 글을 다시 읽지 않는다(보낸 글이 되살아나 두 번 보내지 않게)
    const x = rowOf(P.id); if (!x) return; const no = esc(x.r.no), t0 = $("ezText"); if (!first && t0 && t0.dataset.id === P.id) P.text = t0.value;
    $("dlgBody").innerHTML = `<div class="ez ezp" data-noi18n><h2>${W(`${no}호 문제 있음`, `${no} — Problem`)}</h2><textarea id="ezText" data-id="${esc(P.id)}" maxlength="300" aria-label="${W("무슨 일인지 써 주세요", "Write what is wrong")}" placeholder="${W("여기에 써 주세요", "Write here")}">${esc(P.text)}</textarea>
      <div class="eg">${W("이렇게 쓰세요", "For example")}<br><b>${W("수건 2장 없음", "2 towels missing")}</b><br><b>${W("변기 막힘", "Toilet blocked")}</b><br><b>${W("손님 있음", "Guest still inside")}</b></div>
      <p class="note">${W("손님 이름과 전화번호는 쓰지 마세요", "Do not write guest names or phone numbers")}</p>
      ${P.err ? `<p class="bad" role="alert"><b>${W("보내지 못했습니다", "Not sent")}</b><br>${esc(P.err)}</p>` : ""}
      <button type="button" class="go" data-ez="send|"${P.busy ? " disabled" : ""}>${P.busy ? W("보내는 중입니다", "Sending") : P.err ? W("다시 보내기", "Send again") : W("보내기", "Send")}</button>
      <div class="two"><button type="button" class="s" data-ez="back|">${W("뒤로", "Back")}</button><label class="s"><input type="file" id="ezPhoto" accept="image/*" capture="environment" hidden>${P.blob ? W("사진 넣음 ✓", "Photo added ✓") : W("사진 넣기", "Add photo")}</label></div>
      ${G.OPS_SOS && G.OPS_SOS.state().on !== false ? `<div class="sosl">${W("사람이 다쳤거나 불이 났으면", "If someone is hurt or there is a fire")}<button type="button" class="s" data-sosbtn="1" data-sossrc="ezText">${W("긴급", "Emergency")}</button></div>` : ""}</div>`;
  }
  const koErr = e => { const m = (e && e.message) || ""; return en() ? "Check the connection and send again. Your text is kept." : /[가-힣]/.test(m) ? m : "연결을 확인하고 다시 보내 주세요. 쓴 글은 그대로 있습니다."; };
  async function probSend() {
    const q = P, t = $("ezText"); if (!q || q.busy) return; if (t) q.text = t.value; const x = rowOf(q.id);
    if (!q.text.trim() && !q.blob) { q.err = W("무슨 일인지 먼저 써 주세요.", "Write what is wrong first."); probDraw(); return; }
    if (!x) return; const D = OPS.ChatData; q.busy = true; q.err = ""; if (!q.key) q.key = "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); probDraw();
    const text = OPS.mask ? OPS.mask(q.text.trim()) : q.text.trim();
    let r, out;
    try {
      if (D.roomsWait) await D.roomsWait();
      r = read(text, x, nameOf(x), z => D.parse(z)); const to = r.tell ? await A.heads(x.r.b) : [];
      out = await D.send(r.body, { parse: r.pz, mentions: to, key: q.key }); if (!out || !out.id) throw new Error("");
    } catch (e) { q.busy = false; q.err = koErr(e); if (P === q && $("ezText")) probDraw(); return; }   // 쓴 글 · 같은 보내기 번호 그대로(다시 눌러도 두 번 안 올라감)
    const o = box(); if (!o.L.some(z => z.m === out.id)) { o.L.push({ r: q.id, m: out.id, at: Date.now() }); o.L = o.L.slice(-40); save(o); } txt[out.id] = r.body;
    const bad = [];
    if (q.blob) try { const u = await G.OPS_CHAT_PH.upload(OPS.SB, A.branch(), out.id, [q.blob]); if ((u.failed || []).length) throw 0; } catch (e) { bad.push(W("사진은 올리지 못했습니다", "The photo was not sent")); }
    if (r.still === "co") await A.svcAct("stillin", q.id); else if (r.still === "stay") await A.svcAct("noent", q.id, { dataset: { why: r.why } });   // 퇴실 방 = 프론트 화면 소리 · 풍선(지금 길), 재실 방 = 못 들어감
    if (r.ln) try { await A.lnAsk(q.id, text); } catch (e) { bad.push(W("린넨 확인 표시는 남기지 못했습니다", "Linen note was not saved")); }
    delete draft[q.id]; if (P === q) { P = null; if ($("dlg").open && $("ezText")) $("dlg").close(); } q.busy = false;
    A.render(); A.toast(`✓ ${x.r.no} ${W("보냈습니다", "Sent")}${bad.length ? " · " + bad.join(" · ") : ""}`, bad.length ? "hot" : "ok");
  }

  // ---------- 누름 ----------
  async function stage(act, id, fn) { if (A.st.ezBusy) return; A.st.ezBusy = id; A.render(); try { await fn(); } finally { A.st.ezBusy = ""; A.st.ezJust = ""; A.render(); } }
  const duty1 = () => { if (!A.myDuty() && A.dutyReady() && !A.y()) Promise.resolve().then(() => A.dutyStart()).catch(() => {}); };   // 첫 [청소 시작] = 근무 시작도 함께. 기다리지 않는다 — 근무 기록이 늦거나 실패해도 청소 시작은 그대로 남고, 근무는 다음 [청소 시작] 때 다시
  const endAct = x => (x.type === "out" ? "cleaned" : "done");
  async function finish(id) { const x = rowOf(id); if (!x) return; await stage("end", id, async () => { A.lnStd(x, endAct(x)); await A.svcAct(endAct(x), id); A.lnDrop(id); }); }
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-ez]"); if (!t || !A) return; e.preventDefault(); e.stopPropagation();
    const i = t.dataset.ez.indexOf("|"), k = t.dataset.ez.slice(0, i), id = t.dataset.ez.slice(i + 1);
    if (k === "start" || k === "left") stage(k, id, async () => { duty1(); await A.svcAct(k === "left" ? "hkcostart" : "start", id); });
    else if (k === "end") { const x = rowOf(id); if (x && x.s.start && Date.now() - x.s.start.at < A.JUST_MS) { A.st.ezJust = id; A.render(); } else finish(id); }
    else if (k === "yes") finish(id);
    else if (k === "no") { A.st.ezJust = ""; A.render(); }
    else if (k === "prob") probOpen(id);
    else if (k === "back") { const z = $("ezText"); if (P && z) P.text = z.value; $("dlg").close(); }
    else if (k === "send") probSend();
    else if (k === "seen") A.seenAll(t);
    else if (k === "ans") { const o = box(); o.ok = o.ok.concat(+id).slice(-200); save(o); A.render(); }
  });
  document.addEventListener("input", e => { if (e.target && e.target.id === "ezText" && P) P.text = e.target.value; });
  document.addEventListener("change", async e => { const t = e.target; if (!t || t.id !== "ezPhoto" || !P) return; const f = t.files && t.files[0], q = P; if (!f) return; try { q.blob = await A.phShrink(f); q.err = ""; } catch (er) { q.err = koErr(er); } if (P === q && $("ezText")) probDraw(); });
  addEventListener("ops:chatmsg", () => { if (A && A.on()) A.soon(); });
  const sosBody = t => { const x = P && rowOf(P.id); return x ? `${nameOf(x)}호 ${t}`.trim() : t; };   // [긴급]에도 어느 방인지 늘 들어가게
  OPS.Easy = { view, read, sentOf, answers, sosBody };
  if (typeof module !== "undefined" && module.exports) module.exports = { read };
})(typeof window !== "undefined" ? window : globalThis);
