/* 현장 요청(서초 키핑·시설 톡방 11/2~11/25 분석 반영)
   1) 불출 요청: 프론트 → 키핑. 톡방에서 가장 많은 요청(수건·생수·휴지·베개…)이고,
      키핑의 "완료" 답장에 객실 번호가 거의 없어 어느 요청이 끝났는지 다시 묻는 일이 잦았다.
      → 요청 한 건 = 한 문서. 키핑이 그 요청에서 "완료"를 누른다. 프론트 확인 단계는 두지 않는다(건수가 많음).
      야간 키핑과 영어로 소통하는 경우가 많아 품목·방법은 한/영 함께 보인다.
   2) 수건 재고: 매일 "수건 수량 알려 주세요"를 묻던 것을 키핑이 숫자로 남기고 모두가 본다.
   3) 분실물: 객실·날짜·물건·보관 위치·상태. 고객 이름은 적지 않는다.
   저장: deliveries / stock(문서 id = 날짜__동id) / lostFound */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const S = () => OPS.Store, C = () => OPS.COL;

  const ITEMS = [
    { id: "big", ko: "바스 타월", en: "bath towel" },
    { id: "small", ko: "페이스 타월", en: "face towel" },
    { id: "water", ko: "생수", en: "water" },
    { id: "roll", ko: "롤휴지", en: "toilet paper" },
    { id: "tissue", ko: "각티슈", en: "tissue box" },
    { id: "pillow", ko: "베개", en: "pillow" },
    { id: "blanket", ko: "이불", en: "duvet" },
    { id: "topper", ko: "토퍼", en: "topper" },
    { id: "detergent", ko: "세제", en: "detergent" },
    { id: "bag", ko: "쓰레기봉투", en: "trash bag" },
    { id: "hanger", ko: "옷걸이", en: "hanger" },
    { id: "iron", ko: "스팀다리미", en: "steam iron" },
    { id: "mat", ko: "발매트", en: "bath mat" },   // 2026-12-27 결정 558 · 560: 「오늘 가능」 품목(대표가 말한 두 가지)
    { id: "scent", ko: "발향기", en: "scent diffuser" }
  ];
  // 수량이 아니라 할 일인 것
  const TASKS = [
    { id: "trash", ko: "쓰레기 수거", en: "collect trash" },
    { id: "swap", ko: "수건 교체", en: "replace towels" },
    { id: "collect", ko: "사용 수건 수거", en: "collect used towels" }
  ];
  const METHODS = [
    { id: "hang", ko: "문고리", en: "door handle" },
    { id: "hangbell", ko: "문고리+벨링", en: "door handle + ring bell" },
    { id: "hand", ko: "직접 전달(벨링)", en: "ring bell, hand to guest" },
    { id: "enter", ko: "부재중 입실", en: "guest out, enter room" },
    { id: "front", ko: "프론트로", en: "bring to front desk" }
  ];
  const itemName = (id, en) => { const x = ITEMS.concat(TASKS).find(i => i.id === id); return x ? (en ? x.en : x.ko) : id; };
  const methodName = (id, en) => { const x = METHODS.find(m => m.id === id); return x ? (en ? x.en : x.ko) : ""; };

  const clean = (v, n) => OPS.mask(String(v == null ? "" : v).trim()).slice(0, n);
  const by = (actor, extra) => Object.assign({ at: Date.now(), by: actor.name || "", uid: actor.uid || "", role: actor.role }, extra || {});
  const qcap = () => (OPS.ChatParse && OPS.ChatParse.QCAP) || 999;   // 불출 한 품목 상한(결정 465) — 값은 js/chatparse.js QCAP 한 곳
  const qty = v => { const n = Math.max(0, parseInt(v, 10) || 0); if (n > qcap()) throw new Error(`한 품목은 한 번에 ${qcap()}까지입니다 — ${n.toLocaleString("ko-KR")}을(를) 줄여 저장하지 않았습니다. 수를 확인해 주십시오.`); return n; };
  const cnt = v => Math.max(0, Math.min(99999, parseInt(v, 10) || 0));   // 린넨실 재고 — 2026-12-21 999 → 99,999(재고 실사와 같은 범위, 결정 389 "천 장" · 0092 stock_moves qty)

  // 요청 내용을 한 줄로: "바스 타월 2 · 생수 4 · 쓰레기 수거"
  function line(d, en) {
    const parts = [];
    ITEMS.forEach(i => { const n = (d.items || {})[i.id]; if (n) parts.push((en ? i.en : i.ko) + " " + n); });
    TASKS.forEach(t => { if ((d.tasks || {})[t.id]) parts.push(en ? t.en : t.ko); });
    if (d.other) parts.push(d.other);
    return parts.join(" · ");
  }

  function status(d) {
    if (d.cancel) return "취소";
    if (d.done) return d.done.partial ? "일부 완료" : "완료";
    if (d.fail) return "불가";
    if (d.go) return "가는 중";
    return "요청";
  }
  const isOpen = d => !d.cancel && !d.done && !d.fail;

  // 같은 객실의 아직 안 끝난 요청(중복 요청 확인용)
  const openFor = (list, roomId) => list.filter(d => d.roomId === roomId && isOpen(d));

  // 같은 방에 먼저 온 열린 불출 중 물건 · 할 일이 겹치는 것(대표 결정 472 = 가: 수가 다르거나 "더"면 새 불출 → 키핑이 겹친 것을 알아보게). d = 이 불출
  const shares = (a, b) => ["items", "tasks"].some(k => Object.keys((a || {})[k] || {}).some(i => a[k][i] && ((b || {})[k] || {})[i]));
  const sameOpen = (list, d) => openFor(list || [], d.roomId).filter(x => x.id !== d.id && (x.at < d.at || (x.at === d.at && String(x.id) < String(d.id))) && shares(x, d));

  function sortOpen(list) {
    const due = d => (d.due && /^\d{1,2}:\d{2}$/.test(d.due)) ? +d.due.slice(0, 2) * 60 + +d.due.slice(3) : 24 * 60;
    return list.slice().sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || due(a) - due(b) || a.at - b.at);
  }

  async function request(input, actor) {
    const items = {}; let n = 0;
    ITEMS.forEach(i => { const v = qty((input.items || {})[i.id]); if (v) { items[i.id] = v; n++; } });
    const tasks = {}; TASKS.forEach(t => { if ((input.tasks || {})[t.id]) { tasks[t.id] = true; n++; } });
    const other = clean(input.other, 80);
    if (!n && !other) throw new Error("품목이나 할 일을 하나 이상 골라 주십시오.");
    if (!input.roomId) throw new Error("객실을 골라 주십시오.");
    const due = /^\d{1,2}:\d{2}$/.test(input.due || "") ? input.due : "";
    const doc = {
      propertyId: OPS.CTX.propertyId, date: OPS.ymd(Date.now()),
      roomId: input.roomId, b: input.b || "", building: clean(input.building, 20), no: clean(input.no, 8),
      items, tasks, other, method: METHODS.some(m => m.id === input.method) ? input.method : "hang",
      guestIn: !!input.guestIn, urgent: !!input.urgent, due,
      at: Date.now(), by: actor.name || "", uid: actor.uid || "", role: actor.role,
      ...(input.lack ? { lack: true } : {}),   // 2027-01-01 634: 키핑이 "없음 · 부족"이라 써서 생긴 불출 = 청소하며 채워 넣을 것(손님이 더 달라고 한 것이 아님) → 걷음 기본값에 더하지 않는다
      ...(input.via === "form" ? { via: "form" } : {})   // 2026-12-28 결정 572(DB 규칙 0113): 「다른 부서에 맡기기」로 올린 것 → 서버가 키핑 휴대폰에 알림. 채팅에서 생긴 불출은 적지 않는다(채팅 알림이 따로 울림)
    };
    const id = await S().add(C().deliveries, doc);
    return Object.assign({ id }, doc);
  }
  const patch = (d, p) => S().update(C().deliveries, d.id, Object.assign({ updatedAt: Date.now() }, p));
  // [web] 2026-12-19 50명 동시 사용 점검 11-2 X3: 두 사람이 같은 불출을 동시에 [완료] · [불가]로 누르면 둘 다 저장돼 완료와 불가가 함께 남았다.
  //   출발 · 완료 · 불가는 "아직 끝나지 않은 불출"(완료 · 불가 · 취소 칸이 비어 있음)일 때만 서버에서 저장한다(ops_merge_if, DB 변경 없음).
  //   늦게 누른 사람은 "이미 ○○님이 완료했습니다"를 본다. 서버에 그 함수가 없는 DB(옛 시험판)면 예전처럼 저장한다
  const OPEN = { done: null, fail: null, cancel: null };
  async function patchOpen(d, p) {
    const S0 = S(), body = Object.assign({ updatedAt: Date.now() }, p);
    let ok = null;
    if (S0.mergeIf) { try { ok = await S0.mergeIf(C().deliveries, d.id, body, OPEN); } catch (e) { if (!/PGRST202|ops_merge_if|Could not find the function/i.test(String(e && (e.code || "") + " " + (e.message || "")))) throw e; } }
    if (ok === null) return S0.update(C().deliveries, d.id, body);
    if (ok) return;
    let cur = null; try { cur = await S0.get(C().deliveries, d.id); } catch (e) {}
    const who = x => (x && x.by ? x.by + "님이 " : "다른 사람이 ");
    const err = new Error(!cur ? "이 불출을 찾지 못했습니다. 화면을 새로 확인해 주십시오."
      : cur.cancel ? `이미 ${who(cur.cancel)}취소했습니다. 저장하지 않았습니다.`
      : cur.done ? `이미 ${who(cur.done)}완료했습니다. 저장하지 않았습니다.`
      : cur.fail ? `이미 ${who(cur.fail)}불가로 처리했습니다(${cur.fail.why || "사유 없음"}). 저장하지 않았습니다.`
      : "다른 사람이 먼저 이 불출을 바꿨습니다. 화면을 확인하고 다시 눌러 주십시오.");
    err.conflict = true; err.cur = cur; throw err;
  }
  const go = (d, actor) => patchOpen(d, { go: by(actor) });
  const done = (d, actor, note) => patchOpen(d, { done: by(actor, { partial: !!note, note: clean(note, 80) }) });
  const fail = (d, actor, why) => { const w = clean(why, 80); if (!w) throw new Error("못 하는 이유를 적어 주십시오. 예: 바스 타월 재고 없음"); return patchOpen(d, { fail: by(actor, { why: w }) }); };
  const reopen = (d, actor) => patch(d, { done: null, fail: null, go: null, reopened: by(actor) });
  // [web] 2026-12-23 재검수 ① X2: 확인 창이 떠 있는 사이 키핑이 완료하면 완료 · 취소가 함께 남았다 → 취소도 "아직 끝나지 않은 불출"일 때만
  const cancel = (d, actor) => patchOpen(d, { cancel: by(actor) });
  // 불출 취소를 누를 수 있는 사람 — 여기 한 곳(대표 결정 387 + 489 = 가, 2026-12-23): 올린 본인 · 부서장 · OWNER · 프론트(관리) 누구나. 끝나지 않은 불출만. a = { uid, dept, head, owner }
  const canCancel = (d, a) => !!(d && a && isOpen(d) && (a.owner || a.head || a.dept === "FO" || a.dept === "MG" || (!!a.uid && d.uid === a.uid)));
  // 확인 창에 보일 말: "○○님이 14:02에 올린 불출"
  const whose = d => { const t = d && d.at ? new Date(d.at) : null; return `${d && d.by ? d.by + "님이 " : ""}${t ? String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0") + "에 " : ""}올린 불출`; };
  // 이미 한 불출(채팅 "남겼어요", 결정 331)을 되돌릴 때만: 완료된 기록을 「취소」로
  const undoDone = (d, actor) => patch(d, { cancel: by(actor) });

  // 수건 재고: 동마다 하루 한 문서, 마지막 값만 의미가 있다
  async function setStock(date, b, input, actor, cur) {
    const big = cnt(input.big), small = cnt(input.small), dry = clean(input.dry, 40);
    const doc = Object.assign({}, cur || {}, { date, b, propertyId: OPS.CTX.propertyId, big, small, dry, at: Date.now(), by: actor.name || "", uid: actor.uid || "", role: actor.role });
    delete doc.id;
    doc.hist = [{ at: doc.at, big, small }].concat((cur && cur.hist) || []).slice(0, 8);
    await S().set(C().stock, date + "__" + b, doc);
    return doc;
  }

  // 분실물
  const PLACES = ["린넨실 분실물 카트", "본관 프론트", "신관 프론트", "객실 냉장고", "기타"];
  const LOST_ST = ["보관", "고객 전달", "폐기"];
  async function addLost(input, actor) {
    const item = clean(input.item, 80);
    if (!item) throw new Error("물건을 적어 주십시오. 예: 검정 충전기");
    if (!input.roomId) throw new Error("객실을 골라 주십시오.");
    const doc = {
      propertyId: OPS.CTX.propertyId, date: /^\d{4}-\d{2}-\d{2}$/.test(input.date || "") ? input.date : OPS.ymd(Date.now()),
      roomId: input.roomId, b: input.b || "", building: clean(input.building, 20), no: clean(input.no, 8),
      item, place: PLACES.includes(input.place) ? input.place : "기타", photo: !!input.photo, status: "보관",
      at: Date.now(), by: actor.name || "", uid: actor.uid || "", role: actor.role, log: []
    };
    const id = await S().add(C().lostFound, doc);
    return Object.assign({ id }, doc);
  }
  function setLost(d, st, actor) {
    if (!LOST_ST.includes(st)) throw new Error("상태가 올바르지 않습니다.");
    return S().update(C().lostFound, d.id, { status: st, updatedAt: Date.now(), log: [by(actor, { to: st })].concat(d.log || []).slice(0, 8) });
  }

  // [web] 2026-12-09 분실물 사진(대표 결정 106 · DB 규칙 0049): 파일은 저장 칸에, 문서에는 "사진 있음"과 누가 · 언제만. 지운 것도 남긴다(photoDel)
  function lostPhoto(id, actor, on, why) {
    const who = { at: Date.now(), by: actor.name || "", uid: actor.uid || "", role: actor.role };
    return S().update(C().lostFound, id, on ? { photo: true, photoAt: who.at, photoBy: who.by, photoUid: who.uid, photoRole: who.role, photoDel: null }
      : { photo: false, photoDel: Object.assign(who, { why: clean(why, 40) }) });   // updatedAt은 건드리지 않는다(보관함의 "끝난 날"이 바뀌지 않게)
  }

  // [web] 2026-12-09 새 분실물 · [받았음](대표 지시 "분실물 등록도 룸메이드가 바로바로 넘길 수 있게"): 다른 부서가 등록한 보관 중 분실물을 프론트가 아직 받지 않았으면 "새 분실물"
  //   프론트가 직접 등록한 것은 이미 아는 것이라 뺀다. 받은 사람 · 시각만 문서에 남기고 상태(보관) · updatedAt(보관함의 "끝난 날")은 건드리지 않는다
  const lostNew = x => !!x && x.status === "보관" && !x.seen && x.role !== "FO";
  function seenLost(d, actor) { return d.seen ? Promise.resolve() : S().update(C().lostFound, d.id, { seen: by(actor) }); }
  function unseenLost(d) { return d.seen ? S().update(C().lostFound, d.id, { seen: null }) : Promise.resolve(); }
  function placeLost(d, place, actor) {
    if (!PLACES.includes(place)) throw new Error("보관 위치가 올바르지 않습니다.");
    if (place === d.place) return Promise.resolve();
    return S().update(C().lostFound, d.id, { place, placeFix: by(actor, { from: d.place || "" }) });   // log(상태 이력 — 보관함이 마지막 줄을 "끝난 상태"로 읽는다)에는 넣지 않는다
  }

  OPS.Desk = { qcap, ITEMS, TASKS, METHODS, PLACES, LOST_ST, itemName, methodName, line, status, isOpen, openFor, sameOpen, sortOpen,
    request, go, done, fail, reopen, cancel, canCancel, whose, undoDone, setStock, addLost, setLost, lostPhoto, lostNew, seenLost, unseenLost, placeLost };
})(typeof window !== "undefined" ? window : globalThis);
