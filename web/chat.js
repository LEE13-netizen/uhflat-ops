/* [web] 2026-12-18 업무 채팅 — 지점마다 전체 방 하나(대표 결정 289 · 291 · 292 · 293 · 294, 설계 docs/업무채팅-웹푸시-설계메모.md)
   - 서버 = DB 규칙 0074(chat_msgs · chat_reads · chat_send · chat_read · chat_delete). 0074 전이면 단추를 보이지 않는다(빈 화면 금지).
   - 들어가는 곳: 머리줄 [업무 대화] 단추(안 읽은 수) · 키핑 · 시설 단순 화면은 오른쪽 아래 둥근 단추. 주소 ?chat=<글 번호>로 열면 그 글로(푸시 누름).
   - 보내기: 고르는 것 없이 쓰고 [보내기] 1번. 호수 · 동 · 부른 부서는 서버가 붙인다. 같은 보내기 번호(client_id)는 서버가 1줄로 → 연타 · 다시 보내기 안전.
   - 공용 PIN 계정 = 읽기만(서버도 거절). 지우기 = 본인 5분 안 · 부서장 · OWNER(서버가 다시 판정).
   - 거르기 칩: 전체 · 내 동 · 내 부서 · 나(+ 해석 칸이 생기면 하자 · 분실물 · 인수인계). 처음 고른 칩 = 키핑 · 시설 [내 동], 그 밖 [전체](설계 13장 C). 고른 칩은 이 기기에 기억.
   - 글 본문은 영문 화면 사전으로 바꾸지 않는다(data-noi18n). 손님 정보는 시스템이 덧붙이지 않는다. 입력 칸 아래 "손님 연락처 · 카드 정보는 올리지 마세요". */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = x => String(x).padStart(2, "0");
  const kst = iso => new Date(new Date(iso).getTime() + 9 * 3600e3);
  const hm = iso => { const t = kst(iso); return pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()); };
  const dayKey = iso => kst(iso).toISOString().slice(0, 10);
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const dayName = k => { const t = new Date(k + "T00:00:00Z"); return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${WD[t.getUTCDay()]})`; };
  const DN = { FO: "프론트", HK: "키핑", FM: "시설", MG: "관리" };
  const BN = { main: "본관", annex: "신관", common: "공통" };
  const COLS = "id,at,uid,name,dept,kind,body,lang,tr,rooms,bld,mention_uids,mention_depts,parse,parse_src,ref_col,ref_id,photos,deleted_at,deleted_by";
  const PAGE = 80, DEL_MS = 5 * 60e3;
  const CHIPS = [["all", "전체"], ["bld", "내 동"], ["dept", "내 부서"], ["me", "나"], ["defect", "하자"], ["lost", "분실물"], ["hand", "인수인계"]];
  const KEY_CHIP = "ops.chat.chip";
  const KEY_AUTO = "opsFrameUi:ccauto";
  // [web] 2026-12-20 보내지 못한 글 보관(조사: 운영 11:43 대표 글이 서버에 닿지 않고 화면에만 있다가 사라짐 — 「기록이 하나도 사라지면 안 됨」).
  //   보내기 전에 이 기기에 계정별로 적어 두고, 서버가 글 번호를 돌려준 뒤에만 지운다. 새로 불러오면 되살려 1번 자동으로 다시 보냄(같은 보내기 번호 → 서버 1줄).
  //   손님 정보가 섞일 수 있어: 계정 열쇠마다 따로(다른 계정으로 들어오면 안 보임) · 24시간 지나면 모든 계정 것을 지움 · 사진은 남기지 않음(다시 고르라는 안내만)
  const KEY_UNSENT = "ops.chat.unsent.", UNSENT_TTL = 24 * 3600e3, SEND_MS = 15000;   // 커맨드 센터 「자동 기록」 칸 열림 · 닫힘(이 기기만, 결정 363)
  const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12.5a7.5 7.5 0 0 1-11.1 6.6L4 20.5l1.4-4.6A7.5 7.5 0 1 1 20 12.5z"/></svg>';
  const CAM = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  // 사진(DB 규칙 0077 · 결정 293 ⑤ · 2026-12-19 대표 지적 "사진 찍어서 올리는 기능이 없네 휴대폰"): 휴대폰에서 긴 변 1280px · 1MB 아래로 줄여 올림, 1년 보관
  //   한 글 최대 PH_MAX장(2026-12-21 대표 결정 423 = 가 "20장까진가능하게해야지" — 서버 DB 규칙 0094와 같은 값, 이 한 곳만 고침) · 동시에 PH_CONC장씩 올림
  //   글 안에는 PH_FOLD장까지 줄인 칸(4열)으로 보이고 나머지는 "+n"(누르면 모두), 받기는 보이는 칸만
  const PH_MAX = 20, PH_CONC = 3, PH_FOLD = 8, PH_PX = 1280, PH_BYTES = 1000000;
  const PH_NOTE = "손님 얼굴 · 문서 · 도어락 화면은 찍지 마세요. 사진은 1년 뒤 자동으로 지워집니다.";
  const SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';

  const S = {
    on: false, ready: false, off: false, msgs: new Map(), order: [], minId: null, maxId: 0, syncId: 0, more: true,
    lastRead: 0, readSent: 0, unread: 0, chip: null, open: false, pending: new Map(), people: [], mentions: new Set(),
    ch: null, focus: null, msg: "", busyOld: false, sel: null, ref: new Map(), aiDone: new Set(), refSeen: new Map(), dirty: new Set(), dirtyT: null, readT: null, refBusy: false, refAgain: false, fail: new Map(), how: new Map(), need: new Map(), needOnly: false,
    pins: new Map(), pinMsg: new Map(), pinOff: false,
    att: [], purl: new Map(), phFail: new Map(), phProg: new Map(), phOpen: new Set(),   // 사진: 보낼 사진(줄인 것) · 글 사진 주소(잠깐 쓰는 서명 주소) · 글은 갔는데 사진을 못 올린 글 번호 → 사진
    autoOpen: new Set(),   // 펼친 자동 글 묶음(묶음 첫 글 번호)
    auOn: null,
    trOpen: new Set(),
    ctab: "chat",   // 결정 367 = 가: 커맨드 센터 채팅 탭 — chat 업무 대화 | ntc 공지 | todo 오늘 업무 | alert 알림   // 결정 366: 커맨드 센터에서 펼친 번역(글 번호)
    stf: null,   // 커맨드 센터 상태 띠 거르기(결정 363 = 가 · 297): null | "doing" 진행 중 | "late" 기한 지남 | "done" 오늘 완료. 「확인 필요」는 needOnly 그대로   // 커맨드 센터 「자동 기록」 칸(결정 363 = 가): null = 아직 안 정함(PC 열림 · 휴대폰 닫힘)
    stk: new Map(), stkEdit: null, replyTo: null,   // [web] 2026-12-21 재고(0092): 글 번호 → 확정 상태 · 고치는 중인 글 · [답하기]로 고른 재고 물음
    cst: new Map()   // 청소 요청(결정 326): 글 번호 → 오늘 그 방 재실 요청 상태 {mine, other, none, done}   // 「중요」 고정(0081, 결정 298): 글 번호 → 고정 줄 · 띠에 쓸 글(불러온 범위 밖 글 포함)
  };
  const CD = () => OPS.ChatData || null;   // 데이터 층(web/chat-data.js): 해석 · 기록 만들기 · 연결 · 상태
  const A = () => OPS.Auth || null;
  const me = () => (A() && A().uid) || "";
  const personal = () => !!(A() && A().kind === "personal");
  const myDept = () => { const a = A(); return a ? (a.owner ? "MG" : a.dept) : ""; };
  const myB = () => { const a = A(); return a && a.dept === "HK" && a.homeB ? a.homeB : ""; };
  const canDelAny = () => { const a = A(); return !!(a && a.kind === "personal" && (a.owner || a.head)); };
  const $ = id => document.getElementById(id);
  const missing = e => e && (e.code === "PGRST205" || e.code === "PGRST202" || e.code === "42P01" || e.code === "42883" || /Could not find the (table|function)|does not exist/.test(e.message || ""));
  const errText = e => e && e.message && /[가-힣]/.test(e.message) ? e.message : "보내지 못했습니다. 연결을 확인하고 다시 보내 주세요.";
  const unKey = () => KEY_UNSENT + me();
  function unsentSave() {
    if (!me()) return;
    try {
      const L = [...S.pending.values()].filter(p => p.uid === me()).map(p => ({ k: p.k, body: p.body, at: p.at, ment: p.ment || [], ph: (p.att && p.att.length) || p.ph || 0 }));
      if (L.length) localStorage.setItem(unKey(), JSON.stringify(L)); else localStorage.removeItem(unKey());
    } catch (e) {}
  }
  function unsentLoad() {   // 모든 계정의 24시간 지난 것은 지우고, 내 것만 돌려줌
    const now = Date.now(); let mine = [];
    try {
      Object.keys(localStorage).filter(k => k.indexOf(KEY_UNSENT) === 0).forEach(k => {
        let L = []; try { L = JSON.parse(localStorage.getItem(k)) || []; } catch (e) {}
        L = (Array.isArray(L) ? L : []).filter(x => x && x.k && x.body && now - Date.parse(x.at || 0) < UNSENT_TTL);
        if (!L.length) localStorage.removeItem(k); else { localStorage.setItem(k, JSON.stringify(L)); if (k === unKey()) mine = L; }
      });
    } catch (e) {}
    return mine;
  }
  async function unsentRestore() {
    if (!personal()) return;
    const L = unsentLoad(); if (!L.length) return;
    L.forEach(x => { if (!S.pending.has(x.k)) S.pending.set(x.k, { k: x.k, body: x.body, at: x.at, err: "", ment: x.ment || [], att: [], ph: x.ph || 0, uid: me(), back: true }); });
    if (S.open) paint(true);
    for (const x of L) await send(x.body, x.k);   // 1번만 자동 — 또 실패하면 [다시 보내기]
  }
  const withTO = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(Math.round(ms / 1000) + "초 안에 서버 답이 없어 보내지 못했습니다. [다시 보내기]를 눌러 주세요(이미 갔으면 두 번 올라가지 않습니다).")), ms); })]).finally(() => clearTimeout(t)); };

  // ---- 자료 ---------------------------------------------------------------
  function put(rows) {
    let added = false;
    (rows || []).forEach(r => {
      if (!r || r.id == null) return;
      if (!S.msgs.has(r.id)) added = true;
      S.msgs.set(r.id, r);
      if (r.id > S.maxId) S.maxId = r.id;
      if (S.minId == null || r.id < S.minId) S.minId = r.id;
    });
    if (added) S.order = [...S.msgs.keys()].sort((a, b) => a - b);
    countUnread();
  }
  function countUnread() {
    const u = me(); let n = 0;
    S.msgs.forEach(m => { if (m.id > S.lastRead && m.uid !== u && !m.deleted_at && (m.kind === "user" || hitMe(m))) n++; });
    S.unread = n; paintBadge();
  }
  const hitMe = m => (m.mention_uids || []).includes(me()) || (m.mention_depts || []).includes(myDept());

  const rdT = q => OPS.readT ? OPS.readT(q) : q;   // 읽기 15초 제한(js/model.js 한 곳) — 끝나지 않는 요청 하나 때문에 채팅이 열리지 않거나 빠진 글을 못 채우지 않게
  async function loadLatest() {
    const { data, error } = await rdT(OPS.SB.from("chat_msgs").select(COLS).order("id", { ascending: false }).limit(PAGE));
    if (error) throw error;
    S.more = (data || []).length === PAGE;
    put(data); S.syncId = S.maxId; aiCatch();
  }
  async function loadOlder() {
    if (S.busyOld || !S.more || S.minId == null) return;
    S.busyOld = true; paint();
    try {
      const { data, error } = await rdT(OPS.SB.from("chat_msgs").select(COLS).lt("id", S.minId).order("id", { ascending: false }).limit(PAGE));
      if (error) throw error;
      S.more = (data || []).length === PAGE; put(data);
    } catch (e) { S.msg = "이전 글을 불러오지 못했습니다."; }
    S.busyOld = false;   // 그리기는 부르는 쪽의 paint("old") — 여기서 paint(true)를 하면 맨 아래로 튀었다(2026-12-28 질문 570)
  }
  // 빠진 글 채우기(설계 10장). [web] 2026-12-24 50명 점검 12장: 실시간으로 받은 가장 큰 번호(maxId)가 아니라 "빠짐없이 읽은 번호"(syncId) 다음부터 읽는다
  //   — 예전에는 빠진 글 뒤에 새 글이 하나라도 오면 maxId가 넘어가 그 글이 새로 열 때까지 안 보였다. 앞 30개를 겹쳐 읽어 늦게 저장된 글 · 그 사이 바뀐 글(지움 · 해석)도 맞춘다
  let cuBusy = false, cuMore = false;
  async function catchUp() {
    if (!S.ready) return;
    if (cuBusy) { cuMore = true; return; }   // 읽는 중에 또 부르면 끝난 뒤 한 번 더(실제 준비됨 신호를 놓치지 않게)
    cuBusy = true;
    try {
      let from = Math.max(0, S.syncId - 30), diff = false;
      for (let k = 0; k < 10; k++) {
        const { data, error } = await rdT(OPS.SB.from("chat_msgs").select(COLS).gt("id", from).order("id", { ascending: true }).limit(500));
        if (error) throw error;
        const L = data || []; if (!L.length) break;
        const news = L.filter(r => { const o = S.msgs.get(r.id); return !o ? r.id > S.syncId || r.id >= (S.minId || 0) : JSON.stringify(o) !== JSON.stringify(r); });
        if (news.length) { put(news); diff = true; }
        from = L[L.length - 1].id; S.syncId = Math.max(S.syncId, from);
        if (L.length < 500) break;
      }
      if (diff) { aiCatch(); paint(); }
    } catch (e) {}
    cuBusy = false; if (cuMore) { cuMore = false; return catchUp(); }
  }
  async function loadRead() {
    if (!personal()) { try { S.lastRead = +(localStorage.getItem("ops.chat.read." + me()) || 0); } catch (e) {} return; }
    const { data } = await rdT(OPS.SB.from("chat_reads").select("last_id").eq("uid", me()).maybeSingle());
    S.lastRead = data ? +data.last_id || 0 : 0; S.readSent = S.lastRead;
  }
  async function loadPeople() {
    try {
      const { data } = await OPS.SB.from("profiles").select("user_id,name,title,dept_id,active").eq("active", true).order("name").limit(300);
      S.people = (data || []).filter(p => p.user_id !== me());
    } catch (e) { S.people = []; }
  }
  function subscribe() {
    if (S.ch) return;
    S.ch = OPS.rtChannel(OPS.SB, "chat:msgs", c => c
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_msgs" }, p => { put([p.new]); arrived(p.new); })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_msgs" }, p => { put([p.new]); aiMake(p.new); if (p.new && (p.new.ref_id || multiOf(p.new) || cleanOf(p.new))) soon(p.new.id); if (p.new && S.pins.has(p.new.id)) pinsChanged(); if (S.open) paint(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_pins" }, () => loadPins()),
      why => { if (why !== "tick") loadPins(); return catchUp(); });   // 구독 응답 · 실제 준비됨 · 1분 안전망(OPS.rtChannel)
  }
  // AI 결과가 오면(서버가 parse_src = ai로 채움) 내 글이면 이 화면이 기록을 만든다 — 규칙 해석과 같은 길(단톡 재생 F3). 글 하나에 한 번만.
  //   화면을 닫았거나 이 기기가 꺼져 있으면 못 만든다 → 3분 뒤 「확인 필요 · 기록을 만들지 못함」 [다시 만들기](그대로). 다시 열면 10분 안의 내 글은 한 번 더 봄(aiCatch)
  function aiMake(m) {
    const D = CD(); if (!D || !D.makeAi || !m || m.parse_src !== "ai" || m.ref_id || m.uid !== me() || S.aiDone.has(m.id)) return;
    if (Date.now() - Date.parse(m.at || 0) > 10 * 60 * 1000) return;
    S.aiDone.add(m.id);
    D.makeAi(m).then(async r => {
      if (!r) return;
      const ok = r.made.filter(x => x && (x.id || x.clean)).length;
      failsIn(m.id, r); (r.made || []).forEach(x => setHow(m.id, x && x.idx, x));
      S.msg = r.err ? r.err : ok ? "✓ AI 해석으로 " + (ok > 1 ? ok + "건 " : "") + "기록을 만들었습니다 — 틀리면 글을 눌러 [취소]" : S.msg;
      const row = await D.one(m.id).catch(() => null); if (row) put([row]); soon(m.id); refreshNeed(); if (S.open) paint();
    }).catch(() => {});
  }
  function aiCatch() { S.order.slice(-50).forEach(id => aiMake(S.msgs.get(id))); }
  function arrived(m) {
    if (cleanOf(m)) soon(m.id);   // 다른 사람이 쓴 청소 요청도 바로 상태(넣음 · 아직) — 모아서 한 번(soon)
    if (S.open) { const atEnd = nearEnd(); paint(atEnd); if (atEnd) markRead(); }
  }

  async function markRead() {
    if (!S.open || document.hidden || !S.maxId || S.maxId <= S.lastRead) return;
    S.lastRead = S.maxId; countUnread();
    if (!personal()) { try { localStorage.setItem("ops.chat.read." + me(), String(S.lastRead)); } catch (e) {} return; }
    if (S.readSent >= S.lastRead) return;
    // 서버 읽음 표시: 처음 1번은 바로, 그 뒤 5초 안에 더 읽은 것은 모아 한 번(단톡 재생 F2: 글이 몰릴 때 화면마다 글 하나에 1번씩 부르던 것). 화면 숫자는 바로 바뀜
    if (S.readT) return;
    const go = async () => { if (S.readSent >= S.lastRead) return; S.readSent = S.lastRead; try { await OPS.SB.rpc("chat_read", { p_last: S.lastRead }); } catch (e) {} };
    S.readT = setTimeout(() => { S.readT = null; go(); }, 5000);
    await go();
  }

  // ---- 보내기 --------------------------------------------------------------
  // 기록 저장 실패(재검수 A18): 아래 한 줄은 다음 안내에 지워짐 → 그 글(여러 건이면 그 건) 결과 줄에 까닭 + 다시 누를 단추. 이 기기 기억만(새로 열면 3분 뒤 「확인 필요 · 기록을 만들지 못함」이 맡음)
  const koErr = (e, d) => e && e.message && /[가-힣]/.test(e.message) ? e.message : d;
  const failKey = (id, idx) => idx == null || idx === "" ? String(id) : id + ":" + idx;
  const setFail = (id, idx, e) => S.fail.set(failKey(id, idx), String(koErr(e, "연결이 불안정해 저장하지 못했습니다")).replace(/[.\s]+$/, ""));
  const failOf = (id, idx) => S.fail.get(failKey(id, idx)) || "";
  // 새 불출인지 이미 있는 불출에 연결됐는지(대표 결정 472 = 가) — 결과 줄에 분명히. 이 기기가 만든 것은 기억, 그 밖은 앞선 글이 같은 불출을 가리키면 연결
  const setHow = (id, idx, r) => { if (r && r.col === "deliveries" && !r.already && !r.done) S.how.set(failKey(id, idx), r.joined ? "join" : "new"); };
  const howTxt = (m, idx) => { const h = S.how.get(failKey(m.id, idx)); if (h) return h === "join" ? "이미 있는 불출에 연결" : "새 불출";
    return idx == null && m.ref_col === "deliveries" && m.ref_id && S.order.some(i => { const x = i < m.id && S.msgs.get(i); return x && x.ref_id === m.ref_id; }) ? "이미 있는 불출에 연결" : ""; };
  const failsIn = (id, r) => (r && r.errs || []).forEach(x => setFail(id, x.idx, { message: x.msg }));
  const cid = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  async function send(text, keyId, ln) {   // ln = 접힌 한 줄(현황판 아래)에서 — 채팅 칸에 쓰던 글 · 고른 사진 · 답하던 글은 건드리지 않음
    const old = keyId ? S.pending.get(keyId) : null; if (old && old.ln) ln = true;
    if (old && old.busy) return;   // 같은 글을 보내는 중(연타 · 되살리기와 겹침)
    const ph = old ? (old.att || []) : ln ? [] : S.att.slice();
    const body = String(text || "").trim() || (ph.length ? "📷 사진 " + ph.length + "장" : "");
    if (!body || !personal()) return;
    const k = keyId || cid();
    const ment = old ? (old.ment || []) : ln ? lineMent(body) : [...S.mentions].filter(u => S.people.some(p => p.user_id === u && body.includes("@" + p.name)));
    S.pending.set(k, { k, body, at: old ? old.at : new Date().toISOString(), err: "", ment, att: ph, ph: old ? old.ph || 0 : ph.length, uid: me(), back: !!(old && old.back), busy: true, ln: !!ln });
    unsentSave();   // 보내기 전에 이 기기에 먼저 — 요청이 멈추거나 화면을 새로 불러와도 글이 남는다
    if (!keyId && !ln) { const t = $("chatIn"); if (t) { t.value = ""; grow(t); } S.mentions.clear(); const pv = $("chatPrev"); if (pv) pv.innerHTML = ""; S.att = []; paintAtt(); }
    try { paint(true); } catch (e) { try { console.error(e); } catch (x) {} }   // 화면 그리기 오류가 보내기를 막지 않게
    try {
      let data, made = null;
      if (CD()) {   // 해석을 실어 보내고, 해석이 불출 · 시설 · 분실물이면 지금 저장 함수로 기록을 만들어 연결(서버 권한 그대로)
        const rq = old ? old.rq || null : ln ? noReply(() => replyParseFor(body)) : replyParseFor(body); if (!old && !ln) { S.replyTo = null; } const pw = S.pending.get(k); if (pw) pw.rq = rq;
        const r = await CD().send(body, { key: k, mentions: ment, reply: rq ? rq.id : null, replyParse: rq ? rq.parse : null });
        data = { id: r.id, dup: r.dup }; made = r;
        if (r.err) S.msg = r.err; if (r.id != null) { failsIn(r.id, r); [].concat(r.made || []).forEach(x => setHow(r.id, x && x.idx, x)); }
      } else {
        const x = await withTO(OPS.SB.rpc("chat_send", { p_body: body, p_client_id: k, p_mentions: ment }), SEND_MS);
        if (x.error) throw x.error; data = x.data;
      }
      const was = S.pending.get(k);
      S.pending.delete(k); unsentSave();
      if (was && was.ph && !ph.length) S.msg = "글은 보냈습니다. 사진 " + was.ph + "장은 새로 불러오면서 빠졌습니다 — 글을 눌러 다시 올려 주세요.";
      if (data && data.id != null && !S.msgs.has(data.id)) {
        const { data: row } = await OPS.SB.from("chat_msgs").select(COLS).eq("id", data.id).maybeSingle();
        if (row) put([row]);
      }
      if (!ln && data && data.id > S.lastRead) { S.lastRead = Math.max(S.lastRead, data.id); }
      if (ph.length && data && data.id != null) await upPhotos(data.id, ph.map(x => x.blob));
      if (!(made && made.parse && made.parse.kind && made.parse.kind !== "none" && made.parse.kind !== "chat")) await doneByText(body).catch(() => {});
      setTimeout(refreshNeed, 1500);
      if (made && made.parse && made.parse.kind === "stock") stockRefresh().then(() => paint()).catch(() => {});   // 재고(0092): 보낸 글 결과 줄에 바로 [확정]
      { const J = made && made.made ? [].concat(made.made).filter(x => x && x.joined) : [];   // 같은 불출 겹침 막기(354)
        if (J.length) S.msg = "✓ 이미 " + (J[0].by ? J[0].by + "님이" : "다른 분이") + " 올린 불출에 연결함" + (J.length > 1 ? ` 외 ${J.length - 1}건` : "") + " — 새로 만들지 않았습니다"; }
      if (made && made.made && made.made.done) S.msg = "✓ " + roomTxt(made.parse).trim() + (itemTxt(made.parse) ? " " + itemTxt(made.parse) : "") + " 불출 완료로 기록 — 키핑 할 일에는 올리지 않았습니다";
      if (made && made.made && data && data.id != null) { const row = await (CD() ? CD().one(data.id) : null); if (row) put([row]); refreshRefs(); }
      if (made && made.clean) { S.msg = cleanMsg(made.parse, made.clean); await refreshClean(); }
      if (ln) lineSent(data && data.id);
      paint(true); markRead();
    } catch (e) {
      const p = S.pending.get(k); if (p) { p.err = errText(e); p.busy = false; } unsentSave();
      try { paint(true); } catch (x) {}
    }
  }
  async function del(id) {
    try {
      const { error } = await OPS.SB.rpc("chat_delete", { p_id: id });
      if (error) throw error;
      const { data: row } = await OPS.SB.from("chat_msgs").select(COLS).eq("id", id).maybeSingle();
      if (row) put([row]);
      S.sel = null; S.msg = "글을 지웠습니다. 지운 기록은 남습니다."; if (S.pins.has(id)) pinsChanged();
    } catch (e) { S.msg = e && e.message && /[가-힣]/.test(e.message) ? e.message : "지우지 못했습니다."; }
    paint();
  }

  // ---- 사진 -----------------------------------------------------------------
  async function shrink(file) {   // app.js phShrink와 같은 규칙(긴 변 1280px JPEG, 1MB 넘으면 화질 낮춤)
    if (!file || !/^image\//.test(file.type || "")) throw new Error("사진 파일이 아닙니다");
    let src;
    try { src = await createImageBitmap(file); }
    catch (e) { src = await new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error("사진을 읽지 못했습니다")); }; im.src = u; }); }
    const w = src.width, h = src.height; if (!w || !h) throw new Error("사진을 읽지 못했습니다");
    const r = Math.min(1, PH_PX / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); if (src.close) src.close();
    for (const q of [0.8, 0.65, 0.5, 0.35]) { const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", q)); if (b && b.size <= PH_BYTES) return b; }
    throw new Error("사진이 너무 큽니다");
  }
  async function addFiles(list) {
    const files = [...(list || [])]; let skip = 0, bad = "";
    for (const f of files) {
      if (S.att.length >= PH_MAX) { skip++; continue; }
      try { const blob = await shrink(f); S.att.push({ blob, url: URL.createObjectURL(blob) }); } catch (e) { bad = e.message || "사진을 읽지 못했습니다"; }
    }
    S.msg = bad || (skip ? "사진은 한 글에 " + PH_MAX + "장까지입니다." : "");
    paintAtt(); if (S.open) $("chatMsg") && ($("chatMsg").textContent = S.msg, $("chatMsg").hidden = !S.msg);
  }
  function paintAtt() {
    const box = $("chatAtt"); if (!box) return;
    box.hidden = !S.att.length;
    box.innerHTML = S.att.length ? `<div class="chatt-l">${S.att.map((a, i) => `<div class="chatt-i"><img src="${esc(a.url)}" alt="보낼 사진 ${i + 1}"><button type="button" class="btn sm" data-chatrm="${i}">빼기</button></div>`).join("")}</div>
      <p class="chatt-n">사진 ${S.att.length}/${PH_MAX}장 · ${esc(PH_NOTE)}</p>` : "";
  }
  // 올리기 한 벌(chat-data.js photos도 이것을 부름): blobs[i] = i+1번(null = 이미 올라감) · 동시에 PH_CONC장 · 돌려줌 { names, failed: 못 올린 번호(0부터) }
  async function phUpload(cli, br, msgId, blobs, opt) {
    const o = opt || {}, L = [].concat(blobs || []).slice(0, PH_MAX), todo = [], failed = [];
    L.forEach((b, i) => { if (b) todo.push(i); });
    let done = L.length - todo.length; if (o.onProg) o.onProg(done, L.length);
    const st = cli.storage.from("work-photos"), nm = i => br + "/c/" + msgId + "-" + (i + 1) + ".jpg";
    const one = async i => {
      let ok = false;
      try { const { error } = await st.upload(nm(i), L[i], { contentType: "image/jpeg", upsert: false });
        ok = !error || /exist|duplicate|409/i.test((error.message || "") + (error.statusCode || "")); } catch (e) {}   // 이미 올라간 것(다시 올리기) = 올린 것
      if (!ok) failed.push(i);
      done++; if (o.onProg) o.onProg(done, L.length);
    };
    const q = todo.slice();
    await Promise.all(Array.from({ length: Math.min(PH_CONC, q.length) }, async () => { while (q.length) await one(q.shift()); }));
    const all = L.map((_, i) => nm(i)).filter((_, i) => !failed.includes(i));   // 서버(chat_photo_set)가 저장 칸에 실제로 있는 것만 남김
    let names = [];
    if (all.length) { const { data, error } = await cli.rpc("chat_photo_set", { p_id: msgId, p_names: all }); if (error) throw error; names = data || []; }
    return { names, failed: failed.sort((x, y) => x - y) };
  }
  G.OPS_CHAT_PH = { MAX: PH_MAX, CONC: PH_CONC, upload: phUpload };
  async function upPhotos(id, blobs) {
    const prog = (d, n) => { S.phProg.set(id, { d, n }); const el = document.querySelector(`[data-chphprog="${id}"]`); if (el) el.textContent = `사진 올리는 중 ${d}/${n}`; else paint(); };
    try {
      const r = CD() ? await CD().photos(id, blobs, { onProg: prog })
        : await phUpload(OPS.SB, String((G.OPS_CONFIG && G.OPS_CONFIG.branch) || "SEOCHO"), id, blobs, { onProg: prog });
      if (r.failed.length) {
        S.phFail.set(id, blobs.map((b, i) => r.failed.includes(i) ? b : null));   // 다시 올리기 = 못 올린 장만
        S.msg = "글은 보냈지만 사진 " + r.failed.length + "장(" + r.failed.map(i => i + 1).join(", ") + "번)을 올리지 못했습니다. 글 아래 [못 올린 사진 다시 올리기]를 눌러 주세요.";
      } else S.phFail.delete(id);
    } catch (e) {
      S.phFail.set(id, blobs);
      S.msg = "글은 보냈지만 " + (e && e.message && /[가-힣]/.test(e.message) ? e.message : "사진을 올리지 못했습니다. 글 아래 [못 올린 사진 다시 올리기]를 눌러 주세요.");
    }
    S.phProg.delete(id);
    try { const { data: row } = await OPS.SB.from("chat_msgs").select(COLS).eq("id", id).maybeSingle(); if (row) put([row]); } catch (e) {}
  }
  async function phRetry(id, btn) {
    const bl = S.phFail.get(id); if (!bl) return;
    if (btn) { btn.disabled = true; btn.textContent = "올리는 중…"; }
    S.msg = ""; await upPhotos(id, bl);
    if (!S.phFail.has(id)) S.msg = "✓ 사진을 올렸습니다.";
    paint();
  }
  // 사진 보이기(2026-12-21 고침): 서명 주소(createSignedUrls) 대신 업무 사진(0049)과 같은 download → 기기 안 주소(blob).
  //   까닭: 0077 읽기 정책은 보기 · 받기만 허용하고 서명 동작은 허용하지 않아, 서명은 장마다 "Either the object does not exist…"(signedURL null)로 거절됐다.
  //   그 실패 표시값 "x"가 그대로 <img src="x">로 그려져 깨진 그림이 됐다(운영 12/21 키핑 5장). 이제 S.purl 값 = blob 주소 · "" (받는 중) · "x"(못 받음).
  const PH_KEEP = 120;   // 기기 안 주소는 쓰지 않을 때까지 남는다 — 이만큼 넘으면 오래된 것부터 놓음
  const phOk = u => !!u && u !== "x";
  function photosHtml(m) {
    const L = Array.isArray(m.photos) ? m.photos : [];
    const pg = S.phProg.get(m.id), prog = pg ? `<p class="chphprog" data-chphprog="${m.id}" role="status">사진 올리는 중 ${pg.d}/${pg.n}</p>` : "";
    if (!L.length) return prog;
    const all = S.phOpen.has(m.id) || L.length <= PH_FOLD, show = all ? L : L.slice(0, PH_FOLD - 1), more = L.length - show.length;
    const want = show.filter(p => !S.purl.has(p)); if (want.length) loadUrls(want);   // 받기는 보이는 칸만(접힌 사진은 펼치거나 크게 볼 때)
    return `<div class="chphs${L.length > 1 ? " grid" : ""}">${show.map((p, i) => { const u = S.purl.get(p);
      return phOk(u) ? `<button type="button" class="chph" data-chph="${esc(p)}" data-chphm="${m.id}" aria-label="사진 ${i + 1}/${L.length} 크게 보기"><img src="${esc(u)}" alt="사진 ${i + 1}" data-chimg="${esc(p)}"></button>`
        : u === "x" ? `<button type="button" class="chph ld bad" data-chphload="${esc(p)}" aria-label="사진 ${i + 1} 다시 불러오기">사진을 불러오지 못했습니다<b>다시</b></button>`
        : `<span class="chph ld">사진…</span>`; }).join("")}${more ? `<button type="button" class="chph more" data-chphmore="${m.id}" aria-label="사진 ${more}장 더 보기">+${more}</button>` : ""}</div>${prog}`;
  }
  function phDrop(p) { const u = S.purl.get(p); if (phOk(u)) { try { URL.revokeObjectURL(u); } catch (e) {} } S.purl.delete(p); }
  async function loadUrls(paths) {
    paths.forEach(p => S.purl.set(p, ""));
    const st = OPS.SB && OPS.SB.storage ? OPS.SB.storage.from("work-photos") : null;
    await Promise.all(paths.map(async p => {
      let u = "x";
      try { if (st) { const { data, error } = await st.download(p); if (!error && data && data.size) u = URL.createObjectURL(data); } } catch (e) {}
      if (S.purl.has(p)) S.purl.set(p, u); else if (phOk(u)) URL.revokeObjectURL(u);   // 받는 사이 지워졌으면 놓음
    }));
    if (S.purl.size > PH_KEEP) [...S.purl.keys()].slice(0, S.purl.size - PH_KEEP).forEach(phDrop);
    paint(); phViewFill();
  }
  function phReload(p) { phDrop(p); loadUrls([p]); paint(); }
  function viewPhoto(p, mid) {
    let v = $("chatView");
    if (!v) { v = document.createElement("div"); v.id = "chatView"; v.className = "chview"; v.setAttribute("role", "dialog"); v.setAttribute("aria-label", "사진 크게 보기"); document.body.appendChild(v); }
    v.dataset.p = p; v.dataset.m = mid != null ? String(mid) : ""; v.hidden = false; phViewFill();
  }
  function phViewList() { const v = $("chatView"), m = v && v.dataset.m ? S.msgs.get(+v.dataset.m) : null; return m && Array.isArray(m.photos) ? m.photos : []; }
  function phViewStep(d) {
    const v = $("chatView"), L = phViewList(); if (!v || L.length < 2) return;
    const i = L.indexOf(v.dataset.p); v.dataset.p = L[(i + d + L.length) % L.length]; phViewFill();
  }
  function phViewFill() {
    const v = $("chatView"); if (!v || v.hidden || !v.dataset.p) return;
    const p = v.dataset.p, u = S.purl.get(p), L = phViewList(), i = L.indexOf(p);
    if (u === undefined) { loadUrls([p]); }
    const nav = L.length > 1 ? `<div class="chvnav"><button type="button" class="btn" data-chvstep="-1" aria-label="앞 사진">‹</button><span class="num">${i + 1}/${L.length}</span><button type="button" class="btn" data-chvstep="1" aria-label="다음 사진">›</button></div>` : "";
    v.innerHTML = (phOk(u) ? `<img src="${esc(u)}" alt="사진" data-chimg="${esc(p)}">`
      : u === "x" ? `<p class="chvmsg">사진을 불러오지 못했습니다</p><button type="button" class="btn" data-chphload="${esc(p)}">다시</button>`
      : `<p class="chvmsg">사진 불러오는 중…</p>`) + nav + `<button type="button" class="btn" data-chvclose="1">닫기</button>`;
  }
  // 그림 파일이 깨졌을 때(받았지만 그림으로 못 읽음): 깨진 그림 대신 "못 불러옴 · [다시]"
  document.addEventListener("error", e => {
    const im = e.target; if (!im || im.tagName !== "IMG" || !im.dataset || !im.dataset.chimg) return;
    const p = im.dataset.chimg, u = S.purl.get(p); if (phOk(u)) { try { URL.revokeObjectURL(u); } catch (x) {} } S.purl.set(p, "x");
    paint(); phViewFill();
  }, true);

  // ---- 거르기 --------------------------------------------------------------
  const parsedAny = () => { for (const m of S.msgs.values()) if (m.parse && m.parse.kind) return true; return false; };
  const chips = () => CHIPS.filter(c => ["all", "bld", "dept", "me"].includes(c[0]) ? (c[0] !== "bld" || !!myB()) && (c[0] !== "dept" || !!myDept()) && (c[0] !== "me" || personal()) : parsedAny());
  function chipNow() {
    if (S.chip && chips().some(c => c[0] === S.chip)) return S.chip;
    let v = ""; try { v = localStorage.getItem(KEY_CHIP) || ""; } catch (e) {}
    if (!chips().some(c => c[0] === v)) v = (myDept() === "HK" || myDept() === "FM") && myB() ? "bld" : "all";
    return (S.chip = v);
  }
  function pass(m, c) {
    if (c === "all") return true;
    if (c === "bld") return m.bld === myB() || m.bld === "common";
    if (c === "dept") return m.dept === myDept() || (m.mention_depts || []).includes(myDept()) || (m.parse && m.parse.dept === myDept());
    if (c === "me") return m.uid === me() || (m.mention_uids || []).includes(me());
    const k = m.parse && m.parse.kind;
    return c === "defect" ? k === "defect" : c === "lost" ? k === "lost" : c === "hand" ? k === "hand" : true;
  }

  // ---- 그리기 --------------------------------------------------------------
  const nearEnd = () => { const f = $("chatFeed"); return !f || f.scrollHeight - f.scrollTop - f.clientHeight < 80; };
  // 영어 화면(대표 지시 576): 옮긴 글이 있으면 그것, 없으면 "" — 한국어 화면 · web/chat-en.js가 없으면 늘 ""
  const EN = () => { const E = OPS.ChatEn; return E && E.on() ? E : null; };
  const enOf = m => { const E = EN(); return E ? E.of(m) : ""; };
  function bodyHtml(m, en) {
    // 호수 칩: 서버가 객실 목록으로 확인한 호수만 굵게(글 자체는 그대로)
    let h = esc(en || m.body);
    (m.rooms || []).forEach(r => { const no = String(r).split("-").slice(1).join("-"); if (no) h = h.replace(new RegExp("(^|[^0-9])(" + no.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![0-9])", "g"), '$1<b class="chroom">$2</b>'); });
    return h.replace(/\n/g, "<br>");
  }
  // 해석 → 기록(2차-나): 보내기 전 미리보기 한 줄 · 보낸 뒤 결과 줄(기록 상태는 chat_ref_status, 0076)
  const KN = { deliv: "불출", defect: "시설", lost: "분실물" };
  // 청소 요청(결정 326 = 가): 글의 해석(서버 0082 전에는 비어 있음 → 이 기기에서 같은 규칙으로 다시 읽음)
  const todayKey = () => dayKey(new Date().toISOString());   // 한국 날짜(글 날짜와 같은 기준)
  function cleanOf(m) {
    if (!m || m.kind !== "user" || m.deleted_at) return null;
    let p = m.parse && m.parse.kind === "clean" ? m.parse : null;
    if (!p && !(m.parse && m.parse.kind && m.parse.kind !== "none") && CD()) { const q = CD().parse(m.body || "", { at: m.at }); if (q && q.kind === "clean") p = q; }
    if (!p) return null;
    if (dayKey(m.at) !== todayKey()) return Object.assign({ old: true }, p);   // 오늘 것만 청소표에 넣음
    return p;
  }
  function cleanTxt(p) {
    const w = p.only ? (p.only === "none" ? "청소 안 함" : "수건만(청소 X)") + ((p.kinds || []).some(k => k !== "정비" && k !== "전체 정비") ? " + " + p.kinds.filter(k => k !== "정비" && k !== "전체 정비").join(" + ") : "") : (p.from ? (p.to ? p.from + "~" + p.to : p.from + "~(복귀 모름)") : p.to ? p.to + " 전까지" : "시간 없음 → 넣어 둔 시간(없으면 기본 정비 시간대)") + " · " + ((p.kinds || []).length ? p.kinds.join(" + ") : "정비");
    return "청소 요청 · " + roomTxt(p) + " · " + w + (p.pm ? " · ⚠ 오후로 봄" : "");
  }
  // 실제로 저장된 시간(재검수 A4) — 청소표에 들어간 값 그대로
  const savedTxt = r => r && r.type === "time" && r.window ? " · 저장 " + r.window + (r.noRet ? "(복귀 모름)" : "") + (r.items ? " · 메모 " + r.items : "") : r && r.type === "refuse" && r.items && r.items !== "수건만" ? " · " + r.items : "";
  // 청소 요청이 「확인 필요」인 까닭(재검수 A3 · A4 · A11)
  const CWHY = { past: "오늘은 지난 시간 — 내일 요청인가요? 확인 필요(청소표에 넣지 않음)", time: "청소 시각을 못 읽음 — \"11~15\"처럼 적어 다시 보내 주세요(청소표에 넣지 않음)",
    nobld: "글에 쓴 동에 그 호수가 없음 — 동이나 호수를 고쳐 다시 보내 주세요(청소표에 넣지 않음)", delay: "청소를 미루라는 말 — 몇 시인지 적어 다시 보내 주세요(청소표에 넣지 않음)", mixed: "청소를 하라는 말인지 하지 말라는 말인지 모름 — 다시 적어 주세요(청소표에 넣지 않음)", late: "정비가 끝난 시각 — 오늘이면 \"오늘\"을 넣어, 내일 것이면 내일 다시 보내 주세요(청소표에 넣지 않음)", day: "오늘 것만 청소표에 넣습니다 — 확인 필요" };
  const cleanWhyTxt = (p, m, i) => CWHY[CD() && CD().cleanWhy ? CD().cleanWhy(p, m && m.body, m && m.at, i) : ""] || CWHY.day;
  const bldAsk = p => !!p.room && !p.rid && (p.need === "bld" || (!p.need && p.kind === "clean"));   // 두 동에 같은 호수라 동을 골라야 하는 건
  const bldBtns = (m, p, i) => `<span class="chbld">${["main", "annex"].map(b => `<button type="button" class="btn sm" data-chbld="${m.id}${i == null ? "" : "|" + i}|${b}">${BN[b]} ${esc(p.room)}</button>`).join("")}</span>`;
  const ST = { open: "접수", doing: "진행 중", done: "✓ 완료", cancel: "취소", fail: "못 함" };
  // 2026-12-24 책자 만들며 찾음: 하우스맨이 [일부만]으로 끝내도 여기에는 「✓ 완료」로만 보여 프론트가 덜 간 것을 몰랐다 → 일부 완료 · 못 함은 적은 까닭까지. 서버 상태(chat_ref_status)는 그대로
  // 2026-12-28 시설이 [완료 보고]만 한 업무도 「✓ 완료」로 보였다 → 요청 부서의 [완료 확인]이 남은 것을 보인다(서버 상태는 그대로 done)
  const dlvEnd = (col, ref, st) => { const t = col === "tasks" && st === "done" && OPS.taskDoc ? OPS.taskDoc(ref) : null; if (t && t.status === "완료 대기") return ["doing", `완료 보고 — ${OPS.deptName(t.fromDept)} 확인 남음`, ""]; const d = col === "deliveries" && (st === "done" || st === "fail") && OPS.dlvDoc ? OPS.dlvDoc(ref) : null; return !d ? null : d.done && d.done.partial ? ["fail", "일부 완료", d.done.note] : d.fail ? ["fail", ST.fail, d.fail.why] : null; };
  const refSt = (r, d, m) => { const s = r ? (r.gone ? "cancel" : r.state) : d, c = r && (r.col || m.ref_col); return s === "done" && c === "tasks" && dlvEnd(c, r.ref || m.ref_id, s) ? "doing" : s; };
  const endTxt = (col, ref, st) => { const e = dlvEnd(col, ref, st); return `<b>${esc(e ? e[1] : ST[st] || st)}</b>${e && e[2] ? " — " + esc(e[2]) : ""}`; };
  const endCls = (col, ref, st) => (dlvEnd(col, ref, st) || [st])[0];
  const itemTxt = p => (p.items || []).map(x => { const D = OPS.Desk, it = D && (D.ITEMS.concat(D.TASKS || [])).find(i => i.id === x.id); return (it ? it.ko : x.id) + (x.qty > 1 ? " " + x.qty : ""); }).join(" · ");
  const roomTxt = p => p.rid ? (BN[String(p.rid).split("-")[0]] || "") + " " + (p.room || String(p.rid).split("-").slice(1).join("-")) : "";
  const NEED = { room: "호수를 넣으면 기록으로 보냅니다", bld: "본관 · 신관 — 보낸 뒤 1번 고르기", check: "확인 필요" };
  // 99를 넘거나 못 읽은 수(2026-12-22 대표 지적 "생수 100병 → 1병"): 실제로 읽은 수를 그대로 보이고 불출은 만들지 않음(원칙 8)
  function qtyWarn(p, body, i) {
    const D = CD(), L = D && D.badQty ? D.badQty(p, body, i) : null; if (!L || !L.length) return "";
    const over = L.filter(x => x.n != null), un = L.filter(x => x.n == null), nm = x => itemTxt({ items: [{ id: x.id, qty: 1 }] });
    return [over.length ? over.map(x => nm(x) + " " + Number(x.n).toLocaleString("ko-KR") + (x.unit || "")).join(" · ") + " — 99를 넘어 확인 필요" : "",
      un.length ? un.map(x => nm(x) + (x.raw ? ` "${x.raw}"` : "")).join(" · ") + " — 수를 못 읽어 확인 필요" : ""].filter(Boolean).join(" / ");
  }
  const norec = p => p.rid ? NOREC : " · 어느 동인지도 몰라 불출은 안 만들어짐 — 본관 · 신관을 붙여 다시 보내 주세요";
  // 100~999(결정 465): 수를 그대로 쓴 단추 1개 — 글 쓴 사람 · 부서장 · OWNER가 누르면 그 수로 기록
  function qtyAsk(m, p, i) {
    const D = CD(), L = D && D.okQty ? D.okQty(p, m.body, i) : null; if (!L) return "";
    const t = L.map(x => itemTxt({ items: [{ id: x.id, qty: 1 }] }) + (x.qty > 1 ? " " + Number(x.qty).toLocaleString("ko-KR") + (x.unit || "") : "")).join(" · "), can = personal() && (m.uid === me() || isHead());
    return `${esc(t)} 맞나요? ${can ? `<button type="button" class="btn sm" data-chqok="${m.id}${i == null ? "" : "|" + i}">${esc(t)} 불출</button> 아니면 고쳐서 다시 보내 주세요` : "글 쓴 사람이 확인하면 기록합니다"}`;
  }
  async function qtyOk(v, btn) {
    const D = CD(), [id, i] = v.split("|"), m = S.msgs.get(+id); if (!m || !D) return;
    if (btn) btn.disabled = true;
    try { const r = await D.confirmQty(+id, m.body, i == null ? undefined : +i); setHow(id, i, r); S.need.delete(+id); S.msg = r && r.joined ? "✓ 이미 " + (r.by ? r.by + "님이 " : "") + "올린 불출에 연결함" : "✓ 불출로 기록했습니다"; }
    catch (e) { setFail(id, i, e); S.msg = koErr(e, "기록하지 못했습니다. 다시 눌러 주세요."); if (btn) btn.disabled = false; }
    try { const row = await D.one(+id); if (row) put([row]); } catch (e) {}
    paint(); refreshRefs();
  }
  const AMB = "어느 방 것인지 몰라 기록 안 만듦 — 방마다 따로 적어 다시 보내 주세요";   // 호수가 나란한 글("1203 1204 생수 2병") — 짐작하지 않음(원칙 8)
  const noBldBtn = (m, i, no) => { const b = m.uid === me() && personal() && CD() && CD().otherBld ? CD().otherBld(m, i) : ""; return b ? ` <button type="button" class="btn sm" data-chbld="${m.id}${i == null ? "" : "|" + i}|${b}">${BN[b]} ${esc(no)}호로</button>` : ""; };   // 물려받은 · 잘못 쓴 동 → 사람이 1번 눌러야 다른 동에 기록
  const noBldTxt = (b, no) => `${BN[b] || ""}에 ${no}호가 없습니다 — 기록하지 않았습니다. 동이나 호수를 고쳐 다시 보내 주세요`;   // 재검수 D1: 다른 동 방으로 넘기지 않음
  const NOREC = " · 불출은 안 만들어짐(잘못 적었으면 고쳐서 다시 보내기)";
  // 쓰는 동안 미리 보기(588 뒤 Ops 판단): 「확인 필요」이거나 글에 없는 것을 시스템이 정했을 때만. 글과 똑같이 읽었으면 아무것도 안 보임
  function prevLine(text) {
    const h = prevFull(text); if (S.all || !/chpv/.test(h.replace(replyHead(), "")) || /class="chpv need"/.test(h)) return h;
    const D = CD(), rq = replyParseFor(text), p = D.parse(text, { replyTo: rq ? rq.parse : null }) || {}, m = { id: 0, kind: "user", body: text, parse: p, ref_id: "0", at: new Date().toISOString() };
    const say = p.sup || p.done || (p.kind === "stock" ? !p.ask && p.b && !OPS.ChatParse.textBld(text.toLowerCase(), "") : p.kind === "clean" ? p.pm || (!p.only && !p.from && !p.to) || addOf(m).length
      : p.kind === "multi" ? addOf(m).length || p.list.some(q => q.kind === "deliv" && (q.nq || []).length) : addOf(m).length);
    return !say ? replyHead() : p.kind === "deliv" && !p.done && (p.nq || []).length ? h.replace(/<\/span>$/, " · 안 쓴 수는 1로 봄</span>") : h;
  }
  function prevFull(text) {
    const D = CD(); const rp = replyHead(); if (!D || !text.trim()) return rp;
    const rq = replyParseFor(text), p = D.parse(text, { replyTo: rq ? rq.parse : null });
    if (p && p.kind === "chat" && p.sup) return rp + `<span class="chpv">→ ${esc(supTxt(p.sup))}</span>`;
    if (p && p.kind === "stock") {   // 재고(결정 389): 보내면 결과 줄에서 두 쪽이 [확정]
      if (p.ask) return rp + `<span class="chpv">→ 재고 물음${p.lines.length ? " · " + esc(p.lines.map(l => SKN(l.id)).join(" · ")) : ""} — 답한 글을 두 쪽이 확정하면 재고에 남음</span>`;
      return rp + `<span class="chpv${p.need ? " need" : ""}">→ 재고 · ${p.b ? BN[p.b] : "동?"} · ${esc(linesTxt(p))}${p.sup ? " · " + esc(supTxt(p.sup)) : ""}${rq ? ` · ↳ ${esc(rq.name || "")}님 물음에 답` : ""} — 보낸 뒤 [확정]${p.need === "check" ? " · 품목 · 수 확인 필요" : ""}</span>`;
    }
    if (p && p.kind === "multi") {   // 한 글 여러 건(결정 350): "이 글에서 n건: 1203 불출 · 1507 불출 · 1810 시설"
      const nd = p.list.filter(q => q.need).length;
      return `<span class="chpv${nd || p.over ? " need" : ""}">→ 이 글에서 ${p.list.length}건: ${esc(p.list.map(q => (q.room || "?") + " " + (KN[q.kind] || (q.kind === "clean" ? "청소" : "확인"))).join(" · "))}${nd ? ` · 확인 필요 ${nd}` : ""}${esc(p.list.map((q, i) => { const w = qtyWarn(q, "", i); return w ? ` · ${q.room} ${w}` : ""; }).join(""))}${p.list.some(q => q.amb) ? " · " + p.list.filter(q => q.amb).map(q => esc(q.room)).join(" · ") + " " + AMB : ""}${p.list.some(q => q.left) ? ` · 이 부분은 기록 안 됨: ${esc(p.list.filter(q => q.left).map(q => q.left).join(" · "))} — 보낸 뒤 1번 고르기` : ""}${p.over ? ` · ⚠ 10건 넘음 — 나머지 ${p.over}건은 나눠 보내 주세요` : ""}</span>`;
    }
    if (p && p.kind === "clean") {
      if (p.need === "check") return `<span class="chpv need">→ 청소 요청 · ${esc(CWHY[p.why] || CWHY.day)}</span>`;
      if (p.need === "bld") return `<span class="chpv need">→ 청소 요청 · 본관 · 신관 — 보낸 뒤 1번 고르기</span>`;
      return `<span class="chpv${p.pm ? " need" : ""}">→ ${esc(cleanTxt(p))}${D.canClean() ? "" : " · 프론트가 청소표에 넣음"}</span>`;
    }
    if (p && p.left) return `<span class="chpv need">→ 이 부분은 기록 안 됨: ${esc(p.left)} — 보낸 뒤 1번 고르기</span>`;
    if (p && p.nobld) return `<span class="chpv need">→ ${esc(noBldTxt(p.nobld, p.room))}</span>`;
    if (p && p.need === "room" && p.urgent) return `<span class="chpv need">→ 긴급 · 호수가 없음 — 호수를 적으면 바로 기록합니다</span>`;
    if (!p || !KN[p.kind]) return "";
    const qw = qtyWarn(p, text);
    if (p.need) return `<span class="chpv need">→ ${KN[p.kind]} · ${qw ? esc(p.room + " · " + qw + (D.okQty && D.okQty(p, text) ? " — 보낸 뒤 단추 1번이면 그 수로 기록" : norec(p))) : esc(NEED[p.need] || "확인 필요")}</span>`;
    if (p.kind === "deliv" && p.done) return `<span class="chpv">→ ${esc(roomTxt(p))}${itemTxt(p) ? " · " + esc(itemTxt(p)) : ""} · 불출 <b>완료로 기록</b>(키핑 할 일에 안 올림)</span>`;
    return `<span class="chpv">→ ${KN[p.kind]} · ${esc(roomTxt(p))}${itemTxt(p) ? " · " + esc(itemTxt(p)) : ""}${p.urgent ? " · 긴급" : ""}</span>`;
  }
  function cleanLine(m, p) {
    if (p.old) return `<div class="chres s-cancel">→ ${esc(cleanTxt(p))} · <b>지난 날짜 — 청소표에 넣지 않음</b></div>`;
    if (p.need === "check") return `<div class="chres need">→ 청소 요청 · ${esc(roomTxt(p) || p.room || "")} · ${esc(cleanWhyTxt(p, m))}</div>`;
    if (bldAsk(p)) return `<div class="chres need">→ 청소 요청 · ${esc(p.room)}호는 어느 동? ${personal() && (m.uid === me() || (CD() && CD().canClean())) ? bldBtns(m, p) : "글 쓴 사람이나 프론트가 고르면 청소표에 넣습니다"}</div>`;   // 재검수 A5: 불출 · 하자와 같은 [본관 | 신관]
    const c = S.cst.get(m.id), can = CD() && CD().canClean() && p.rid;
    const fw = !(c && c.mine) && failOf(m.id);
    if (fw) return `<div class="chres need">→ ${esc(cleanTxt(p))} · <b>청소표에 못 넣음</b> — ${esc(fw)}${can && !(c && c.done) ? ` <button type="button" class="btn sm" data-chcput="${m.id}">다시 넣기</button>` : ""}</div>`;
    const st = !c ? "" : c.mine ? (c.done ? "✓ 청소 끝" : "✓ 청소표에 넣음") : c.other ? "청소표에서 다른 값으로 바뀜" : "아직 청소표에 없음";
    const btn = !c ? "" : c.mine && !c.done && m.uid === me() ? `<button type="button" class="btn sm" data-chcundo="${m.id}">되돌리기</button>`
      : !c.mine && !c.done && can ? `<button type="button" class="btn sm" data-chcput="${m.id}">${c.other ? "이 글대로 다시 넣기" : "청소표에 넣기"}</button>` : "";
    return `<div class="chres s-${c && c.mine ? "done" : "open"}">→ ${esc(cleanTxt(p))}${st ? ` · <b>${esc(st + (c.mine ? savedTxt(c.reply) : ""))}</b>` : ""}${btn ? " " + btn : ""}</div>`;
  }
  const cleanMsg = (p, r) => "✓ " + cleanTxt(p) + " — 청소표에 넣었습니다" + savedTxt(r.reply) + (r.kept ? "(넣어 둔 시간 그대로)" : r.dflt ? "(기본 정비 시간대)" : "") + (r.add ? " · 먼저 넣은 종류 · 메모에 더함(" + ((r.reply || {}).kinds || []).join(" + ") + ")" : "");
  async function cleanPut(id, btn) {
    const m = S.msgs.get(+id), p = cleanOf(m); if (!p || !CD()) return;
    if (btn) btn.disabled = true;
    try { const r = await CD().applyClean(m.id, p); S.fail.delete(failKey(m.id)); S.msg = cleanMsg(p, r); }
    catch (e) { setFail(m.id, null, e); S.msg = koErr(e, "청소표에 넣지 못했습니다. 다시 눌러 주세요."); if (btn) btn.disabled = false; }
    await refreshClean(); paint();
  }
  async function cleanUndo(id, btn) {
    const m = S.msgs.get(+id), p = cleanOf(m); if (!p || !CD()) return;
    if (btn) btn.disabled = true;
    try {
      const ok = await CD().undoClean(p, pv => G.confirm("청소표에 넣은 이 요청을 되돌립니다.\n\n" + cleanTxt(p) + "\n\n" + ((pv && pv.note) || "OPS 안의 기록만 되돌립니다. 이 일도 감사 기록에 남습니다.")));
      S.msg = ok ? "되돌렸습니다 — 청소표가 넣기 전으로 돌아갔습니다(감사 기록에 남음)" : "";
    } catch (e) { S.msg = e && e.message && /[가-힣]/.test(e.message) ? e.message : "되돌리지 못했습니다."; }
    if (btn) btn.disabled = false;
    await refreshClean(); paint();
  }
  // 청소 상태: 글마다 roomSvc 1건씩 읽던 것을 한 번 읽기로(chat-data cleanStates, 단톡 재생 F2 2026-12-20). only = 이 글들만(실시간으로 바뀐 글)
  function cleanJobs(ms) {
    const J = [];
    for (const m of ms) {
      if (!m) continue;
      const p = cleanOf(m); if (p && !p.old && p.rid) J.push({ key: m.id, msgId: m.id, pz: p });
      const mp = multiOf(m); if (!mp || dayKey(m.at) !== todayKey()) continue;   // 여러 건 글의 청소 건(350) — 오늘 것만
      mp.list.forEach((q, i) => { if (q.kind === "clean" && q.rid && !q.need) J.push({ key: m.id + ":" + i, msgId: m.id, pz: q }); });
    }
    return J;
  }
  async function refreshClean(only) {
    const D = CD(); if (!D) return;
    const ms = only ? only.map(i => S.msgs.get(i)) : S.order.slice(-200).map(i => S.msgs.get(i));
    const J = cleanJobs(ms); if (!J.length) return;
    try { (await D.cleanStates(J)).forEach((c, k) => S.cst.set(k, c)); } catch (e) {}
  }
  // 실시간으로 바뀐 글(연결 · AI 결과 · 새 청소 요청)은 1.5초 모아 그 글들만 다시 읽는다(단톡 재생 F2) — 전체 다시 읽기는 30초마다 · 화면을 열 때 · 내가 누른 뒤 그대로
  function soon(id) {
    S.dirty.add(id);
    if (S.dirtyT) return;
    S.dirtyT = setTimeout(async () => {
      S.dirtyT = null; const ids = [...S.dirty]; S.dirty.clear();
      const D = CD(); if (!D) return;
      // 기록 상태는 연결이 새로 생기거나 바뀐 글만(AI 결과 · 번역처럼 연결은 그대로인 UPDATE는 안 읽음 — 기록 쪽 변화는 30초 전체 읽기가 맡음)
      const refs = ids.filter(i => { const m = S.msgs.get(i); if (!m) return false;
        if (m.ref_id) { const k = m.ref_col + ":" + m.ref_id; if (S.refSeen.get(i) === k && S.ref.has(i)) return false; S.refSeen.set(i, k); return true; }
        const mp = multiOf(m); return !!mp && mp.list.some((q, j) => !S.ref.has(i + ":" + j)); });
      await Promise.all([
        refreshClean(ids),
        refs.length ? D.refStatus(refs).then(L => (L || []).forEach(r => S.ref.set(r.idx != null ? r.id + ":" + r.idx : r.id, r))).catch(() => {}) : null
      ]);
      if (S.open) paint(); if (refs.length) pinsChanged();
    }, 1500);
  }
  // ---- 한 글 여러 건(결정 350 = 가, DB 규칙 0088) -------------------------------------------------
  //   서버 해석이 multi면 그것, 0088 전(서버가 비움)이면 이 기기에서 같은 규칙으로 다시 읽음. 건 상태 = chat_ref_status의 idx 줄(S.ref "글:건")
  function multiOf(m) {
    if (!m || m.kind !== "user" || m.deleted_at) return null;
    if (m.parse && m.parse.kind === "multi") return m.parse;
    if (!m.parse && CD()) { const q = CD().parse(m.body || "", { at: m.at }); if (q && q.kind === "multi") return q; }
    return null;
  }
  const isHead = () => { const a = A(); return !!(a && (a.owner || a.head)); };
  const deskMe = () => { const a = A() || {}; return { uid: a.uid, dept: a.dept, head: a.head, owner: a.owner }; };
  // 결과 줄 [취소]: 불출 = 결정 489(프론트 누구나, OPS.Desk.canCancel 한 곳) · 시설 업무 = 결정 387 그대로(글 쓴 본인 · 부서장 · OWNER)
  const cxOk = (m, col) => personal() && (col === "deliveries" ? !!OPS.Desk && OPS.Desk.canCancel({ uid: m.uid }, deskMe()) : col === "tasks" && (m.uid === me() || isHead()));
  function multiLine(m, mp) {
    const mine = m.uid === me() && personal();
    const rows = mp.list.map((q, i) => {
      const k = m.id + "|" + i, head = `${i + 1}. ${KN[q.kind] || (q.kind === "clean" ? "청소" : "확인")} · ${esc(roomTxt(q) || q.room || "")}`;
      { const nb = q.need === "check" && CD() && CD().noBld ? CD().noBld(m, i) : ""; if (nb) return `<li class="need">${i + 1}. ${esc(noBldTxt(nb, q.room))}${noBldBtn(m, i, q.room)}</li>`; }
      if (q.need && CD() && CD().ambRoom && CD().ambRoom(q, m.body, i)) return `<li class="need">${head}${itemTxt(q) ? " · " + esc(itemTxt(q)) : ""} · ${AMB}</li>`;
      if (bldAsk(q)) return `<li class="need">${head}${itemTxt(q) ? " · " + esc(itemTxt(q)) : ""} · 어느 동? ${personal() && (mine || (q.kind === "clean" && CD() && CD().canClean())) ? bldBtns(m, q, i) : "글 쓴 사람이 고르면 기록합니다"}</li>`;
      if (q.kind === "clean") {
        if (q.need) return `<li class="need">${head} · ${esc(q.need === "check" ? cleanWhyTxt(q, m, i) : NEED[q.need] || "확인 필요")}</li>`;
        const c = S.cst.get(m.id + ":" + i), fw = !(c && c.mine) && failOf(m.id, i);
        if (fw) return `<li class="need">${esc("→ " + cleanTxt(q))} · <b>청소표에 못 넣음</b> — ${esc(fw)}${CD() && CD().canClean() && !(c && c.done) ? ` <button type="button" class="btn sm" data-chmk="${k}">다시 넣기</button>` : ""}</li>`;
        return `<li>${esc("→ " + cleanTxt(q))}${c ? ` · <b>${c.mine ? (c.done ? "✓ 청소 끝" : "✓ 청소표에 넣음") + esc(savedTxt(c.reply)) : c.other ? "청소표에서 다른 값으로 바뀜" : "아직 청소표에 없음"}</b>` : ""}</li>`;
      }
      if (!KN[q.kind] && !q.need) return `<li>${head.replace("확인 ·", "대화 ·")} · 기록 없이 둠</li>`;
      { const lt = !KN[q.kind] && CD() && CD().leftTxt ? CD().leftTxt(m, i) : ""; if (lt) return `<li class="need">${i + 1}. ${esc(roomTxt(q) || q.room || "")} · <b>이 부분은 기록 안 됨: <span data-noi18n data-orig>${esc(lt)}</span></b>${cxlBtn(m, i) || mine || isHead() ? cxlBtn(m, i) || leftBtns(m, i, q.rid) : " — 글 쓴 사람이 고르면 기록합니다"}</li>`; }
      if (!KN[q.kind]) return `<li class="need">${head} · ${esc(NEED[q.need] || "무슨 일인지 못 알아봄 — 확인 필요")}</li>`;
      if (q.need) { const w = qtyWarn(q, m.body, i), ask = w && qtyAsk(m, q, i); if (ask) return `<li class="need">${head} · ${ask}</li>`; return `<li class="need">${head}${!w && itemTxt(q) ? " · " + esc(itemTxt(q)) : ""} · ${esc(w ? w + norec(q) : q.need === "check" ? "기록 안 만듦 — 이 건만 따로 적어 다시 보내 주세요" : NEED[q.need] || "확인 필요")}</li>`; }
      const r = S.ref.get(m.id + ":" + i);
      if (!r) return `<li class="need">${head}${itemTxt(q) ? " · " + esc(itemTxt(q)) : ""} · ${failOf(m.id, i) ? "<b>기록 안 됨</b> — " + esc(failOf(m.id, i)) : "기록 없음"}${mine || isHead() ? ` <button type="button" class="btn sm" data-chmk="${k}">다시 만들기</button>` : ""}</li>`;
      const st = r.gone ? "cancel" : r.state, open = st === "open" || st === "doing";
      const can = open && canDone(r.col), cx = open && cxOk(m, r.col);
      const hw = howTxt(m, i); return `<li class="s-${esc(endCls(r.col, r.ref, st))}">${head}${itemTxt(q) ? " · " + esc(itemTxt(q)) : ""}${hw ? " · " + hw : ""} · ${endTxt(r.col, r.ref, st)}${can ? ` <button type="button" class="btn sm chdone" data-chdone="${k}">${r.col === "lostFound" ? "받았음" : "완료"}</button>` : ""}${cx ? ` <button type="button" class="btn sm" data-chcx="${k}">취소</button>` : ""}</li>`;
    }).join("");
    return `<div class="chres chmulti">→ 이 글에서 ${mp.list.length}건${mp.over ? ` · ⚠ 10건 넘음 — 나머지 ${mp.over}건은 다시 보내 주세요` : ""}<ol>${rows}</ol></div>`;
  }
  // 기록에 안 쓰인 요청 토막(재검수 2026-12-23): [불출로 · 시설로 · 그냥 대화] 1번. v = 글|건("" = 한 건 글)|종류
  const leftBtns = (m, i, rid) => ` <span class="chneeda">${(rid ? [["deliv", "불출로"], ["defect", "시설로"]] : []).concat([["none", "그냥 대화"]]).map(([k, t]) => `<button type="button" class="btn sm" data-chleft="${m.id}|${i == null ? "" : i}|${k}">${t}</button>`).join("")}</span>`;
  // 취소할 수 없는 직원에게는 [불출 취소]를 처음부터 보이지 않는다(원칙 5). 프론트 · 부서장 · OWNER는 늘, 그 밖의 글쓴이는 자기가 올린 열린 불출이 있을 때만
  const cxMine = new Map();
  const cxCan = (m, i) => {
    if (OPS.Desk.canCancel({}, deskMe())) return true;
    if (m.uid !== me()) return false;
    const k = m.id + "|" + (i == null ? "" : i), e = cxMine.get(k);
    if (!e || (!e.wait && Date.now() - e.at > 15e3)) {
      cxMine.set(k, { ok: !!(e && e.ok), at: Date.now(), wait: true });
      CD().cxlFind(CD().cxlOf(m, i)).then(L => L.some(d => OPS.Desk.canCancel(d, deskMe())), () => false).then(ok => { const was = !!(e && e.ok); if (cxMine.size > 200) cxMine.clear(); cxMine.set(k, { ok, at: Date.now() }); if (ok !== was) paint(); });
    }
    return !!(e && e.ok);
  };
  const cxlBtn = (m, i) => {
    if (!personal() || !CD() || !CD().cxlOf || !CD().cxlOf(m, i)) return "";
    const can = cxCan(m, i); if (!can && m.uid !== me()) return "";
    return `${can ? ` <button type="button" class="btn sm" data-chcxl="${m.id}|${i == null ? "" : i}">불출 취소</button>` : " — 취소는 올린 분이나 프론트 · 부서장이 합니다"}${leftBtns(m, i, "")}`;   // 취소할 것이 없으면 [그냥 대화]로 정리
  };
  async function cancelAsked(v, btn) {
    const D = CD(), [id, i] = v.split("|"), m = S.msgs.get(+id), idx = i === "" ? null : +i, c = D && D.cxlOf(m, idx); if (!c) return;
    if (btn) btn.disabled = true;
    try {
      const L = await D.cxlFind(c), no = c.rid.split("-")[1];
      const d = L[0], more = d ? Object.keys(d.items || {}).filter(k => d.items[k] && !c.ids.includes(k)).map(k => OPS.Desk.itemName(k) + " " + d.items[k]).concat(Object.keys(d.tasks || {}).filter(k => d.tasks[k]).map(k => OPS.Desk.itemName(k)), d.other ? [d.other] : []) : [];
      if (L.length === 1 && !OPS.Desk.canCancel(d, deskMe())) S.msg = `${d.by ? d.by + "님이" : "다른 분이"} 올린 불출입니다 — 그분이나 프론트 · 부서장이 취소할 수 있습니다`;   // 결정 387 · 489
      else if (L.length === 1 && more.length) S.msg = `${more.join(" · ")}도 같이 있는 불출이라 취소하지 않았습니다 — 통째로 취소한 뒤 남길 물건만 다시 올려 주세요(그 글을 누르면 [취소])`;   // 재검수 X1
      else if (L.length !== 1) S.msg = L.length ? `${no}호에 열린 불출이 ${L.length}건입니다 — 취소할 글을 눌러 [취소]를 눌러 주세요` : `${no}호에 취소할 열린 불출이 없습니다(이미 끝났거나 취소됨)`;
      else if (G.confirm(`${OPS.Desk.whose(L[0])}을 취소합니다.\n\n${no}호 · ${OPS.Desk.line(L[0])}\n\nOPS 안의 기록만 바뀌고, 감사 기록에 남습니다.`)) { await OPS.Desk.cancel(L[0], actor()); await D.fixLeft(m, idx, "none", ""); S.need.delete(+id); S.msg = `✓ ${no}호 · ${OPS.Desk.line(L[0])} 불출을 취소했습니다`; }
      if (btn) btn.disabled = false;
    } catch (e) { S.msg = koErr(e, "취소하지 못했습니다. 다시 눌러 주세요."); if (btn) btn.disabled = false; }
    try { const row = await D.one(+id); if (row) put([row]); } catch (e) {}
    paint(); refreshRefs();
  }
  async function fixLeft(v, btn) {
    const D = CD(), [id, i, k] = v.split("|"), m = S.msgs.get(+id), idx = i === "" ? null : +i; if (!m || !D) return;
    if (btn) btn.disabled = true;
    try { const txt = D.leftTxt(m, idx), r = await D.fixLeft(m, idx, k, txt); if (r) setHow(id, idx, r); S.fail.delete(failKey(id, idx)); S.need.delete(+id); S.msg = k === "none" ? "그냥 대화로 두었습니다" : "✓ " + (k === "deliv" ? "키핑 불출로" : "시설 업무로") + " 보냈습니다"; }
    catch (e) { S.msg = koErr(e, "정리하지 못했습니다. 다시 눌러 주세요."); if (btn) btn.disabled = false; }
    try { const row = await D.one(+id); if (row) put([row]); } catch (e) {}
    paint(); refreshRefs();
  }
  // 그 건 취소 = 만든 기록을 「취소」로(지우지 않음 · 0039 감사 기록) — 글 쓴 사람 · 부서장 · OWNER(서버 규칙이 다시 판정)
  //   [web] 2026-12-21 결정 387 = 가: 한 건짜리 글 결과 줄에도 같은 [취소](v = 글 번호만, "|" 없음) — 기록 = 글의 ref_col · ref_id, 누를 수 있는 사람 · 막는 규칙 그대로
  async function cancelItem(v, btn) {
    const one = !String(v).includes("|"), [id, i] = String(v).split("|"), key = one ? +id : id + ":" + i, m = S.msgs.get(+id);
    const r0 = S.ref.get(key), r = one && m ? Object.assign({ col: m.ref_col, ref: m.ref_id }, r0 || {}) : r0;
    if (!r || !r.col || !r.ref || !m || !OPS.Store) return;
    const q = one ? (m.parse || {}) : (multiOf(m) || { list: [] }).list[+i] || {};
    const what = (KN[q.kind] || "") + " · " + (q.room || "") + (itemTxt(q) ? " · " + itemTxt(q) : "");
    // [web] 2026-12-21 결정 420 · 424 C2: 받은 쪽이 이미 가는 중(진행 중)인 불출을 취소하면 공통 경고 창(문제 한 줄 + [그래도 취소]). 진행 중 업무는 원래 취소가 안 돼(서버 · Core) 그대로
    const dv = r.col === "deliveries" ? await OPS.Store.get(r.col, r.ref).catch(() => null) : null;
    if (r.state === "doing" && r.col === "deliveries" && OPS.Warn) {
      const ws = [{ k: "going", ko: "키핑이 이미 가는 중입니다(진행 중) — " + what + ".", en: "Housekeeping is already on the way." }, { k: "", ko: (one ? "" : "다른 건은 그대로입니다. ") + "OPS 안의 기록만 바뀌고, 감사 기록에 남습니다.", en: "Only the OPS record changes; it stays in the audit log." }];
      if (!(await OPS.Warn.ask({ room: q.room || "", ws, act: "chatcx", q: "그래도 이 건을 취소할까요?", go: "취소", qEn: "Cancel this item anyway?", goEn: "cancel item", no: "닫기", noEn: "Close" }))) return;
    } else if (!G.confirm((dv ? OPS.Desk.whose(dv) + "을" : "이 건을") + " 취소합니다.\n\n" + what + "\n\n" + (one ? "" : "다른 건은 그대로입니다. ") + "OPS 안의 기록만 바뀌고, 감사 기록에 남습니다.")) return;
    if (btn) btn.disabled = true;
    try {
      const doc = await OPS.Store.get(r.col, r.ref); if (!doc) throw new Error("기록을 찾지 못했습니다");
      const d = Object.assign({ id: r.ref }, doc), who = actor();
      // 같은 불출 겹침 막기(354)로 남이 먼저 올린 불출에 연결된 건이면 취소하지 않음 — 그 사람의 불출까지 취소되기 때문(연결만 푸는 서버 길은 아직 없음)
      if (r.col === "deliveries" && !OPS.Desk.canCancel(d, deskMe()) && OPS.Desk.isOpen(d)) throw new Error(`이 건은 ${doc.by ? doc.by + "님이" : "다른 분이"} 먼저 올린 불출에 연결된 것이라 여기서 취소하면 그 불출까지 취소됩니다 — 취소하지 않았습니다. 필요 없으면 그 불출을 올린 분이나 프론트에 알려 주세요`);
      if (r.col === "deliveries") await OPS.Desk.cancel(d, who);
      else { if (!OPS.Core.canMove(d, "취소", who.role)) throw new Error("이미 시작한 업무라 여기서 취소할 수 없습니다 — 담당 부서에 알려 주세요"); await OPS.Core.move(d, "취소", who); }
      S.ref.set(key, Object.assign({}, r, { state: "cancel" })); S.msg = "✓ " + (q.room || "") + " 건 취소" + (one ? " — 처리 대기 · 현황판에서도 빠집니다" : " — 다른 건은 그대로입니다");
    } catch (e) { S.msg = e && e.message && /[가-힣]/.test(e.message) ? e.message : "취소하지 못했습니다. 다시 눌러 주세요."; if (btn) btn.disabled = false; }
    paint(); refreshRefs();
  }
  async function remakeItem(v, btn) {
    const [id, i] = v.split("|"), m = S.msgs.get(+id), mp = multiOf(m), D = CD(); if (!m || !mp || !D) return;
    const q = mp.list[+i]; if (!q) return;
    const local = D.parse(m.body || ""), frag = local && local.kind === "multi" && local.list[+i] && local.list[+i].room === q.room ? local.list[+i].frag : m.body;
    if (btn) btn.disabled = true;
    try {
      if (q.kind === "clean") { S.msg = cleanMsg(q, await D.applyClean(+id, q)); await refreshClean(); }
      else { setHow(id, i, await D.make(+id, frag, q, +i)); S.msg = "기록으로 보냈습니다 — " + (q.room || "") + " " + (KN[q.kind] || ""); }
      S.fail.delete(failKey(id, i));
    }
    catch (e) { setFail(id, i, e); S.msg = koErr(e, "만들지 못했습니다. 다시 눌러 주세요."); if (btn) btn.disabled = false; }
    paint(); refreshRefs();
  }
  // ---- 재고(결정 389 · 390~397, DB 규칙 0092) ------------------------------------------------------
  //   결과 줄: 보낸 사람(수를 센 사람) + 물어본 사람(묻는 글이 없으면 재고 관리자) 두 쪽이 [확정] → 재고에 남음(교차 확인 — 대표 말).
  //   확정한 사람 중 그 동 재고 관리자가 있으면 실사, 없으면 참고(393). 쪽 · 권한은 서버(stock_chat_confirm)가 정하고, 화면은 단추를 보일지만.
  const STK_NAME = { large: "바스", small: "페이스", mq: "퀸 커버", tq: "퀸 토퍼 커버", ms: "싱글 커버", ts: "싱글 토퍼 커버", pc: "베개 커버", dc: "이불 커버", dcs: "이불 커버 S", dcq: "이불 커버 Q", mcs: "매트 커버 S", mcq: "매트 커버 Q", pds: "패드 S", pdq: "패드 Q", dfs: "이불솜 S", dfq: "이불솜 Q",
    water: "생수", roll: "롤휴지", tissue: "각티슈", pillow: "베개", blanket: "이불", topper: "토퍼", detergent: "세제", bag: "쓰레기봉투", hanger: "옷걸이", iron: "스팀다리미", mat: "발매트", scent: "발향기" };
  const SKN = id => { const x = (CD() && CD().stockItems || []).find(i => i.id === id); return x ? x.name : STK_NAME[id] || id; };
  const linesTxt = p => (p.lines || []).map(l => SKN(l.id) + (l.qty != null ? " " + Number(l.qty).toLocaleString("ko-KR") + (l.unit || "") : "")).join(" · ");
  const SIDE = { writer: "보낸 사람", asker: "물어본 사람", mgr: "재고 관리자" };
  function stockMgr(b) {
    if (OPS.Stock && OPS.Stock.canMgr) return OPS.Stock.canMgr(b);
    const a = A(); if (!a || a.kind !== "personal") return false; if (a.owner) return true;
    return !!((a.head && (a.dept === "HK" || a.dept === "FO")) || a.lead) && (a.dept !== "HK" || !a.homeB || !b || a.homeB === b);
  }
  // 답할 재고 물음: [답하기]로 고른 글 · 없으면 최근 3시간 안의 아직 답이 없는 재고 물음 중 이 글이 품목 · 수로 짝지어지는 것(가장 최근)
  function replyParseFor(text) {
    const D = CD(); if (!D) return null;
    const pick = id => { const q = S.msgs.get(+id); return q && q.parse && q.parse.kind === "stock" && q.parse.ask ? { id: q.id, name: q.name, parse: q.parse } : null; };
    if (S.replyTo) return pick(S.replyTo);
    const now = Date.now(), answered = new Set([...S.msgs.values()].filter(x => x.reply_to).map(x => +x.reply_to));
    const asks = S.order.slice(-200).map(id => S.msgs.get(id)).filter(q => q && !q.deleted_at && q.parse && q.parse.kind === "stock" && q.parse.ask && q.uid !== me()
      && now - Date.parse(q.at) < 3 * 3600e3 && !answered.has(q.id)).reverse();
    for (const q of asks) { const p = D.parse(text, { replyTo: q.parse }); if (p && p.kind === "stock" && !p.ask && (p.lines || []).some(l => l.qty != null)) return { id: q.id, name: q.name, parse: q.parse }; }
    return null;
  }
  function replyHead() { const q = S.replyTo && S.msgs.get(+S.replyTo); return q ? `<span class="chpv">↳ ${esc(q.name || "")}님 재고 물음에 답하는 중 <button type="button" class="lnk" data-chsreply="">그만</button></span> ` : ""; }
  // 비품 재고(2026-12-25 대표 지시로 「재고」에서 뺌): 확정 없이 글로만. AI가 읽은 글은 서버 해석에 비품이 남아 있어 여기서도 가른다
  const supTxt = L => `비품(${L.map(l => SKN(l.id) + (l.qty != null ? " " + Number(l.qty).toLocaleString("ko-KR") + (l.unit || "") : "")).join(" · ")}) 재고는 따로 세지 않습니다 — 글로만 남음`;
  const SUPW = /재고|수량|몇|남|있는|실사|세어|카운트|inventory|stock|how many/i;
  // 거둔 물건을 알리는 글(558): 서버에는 대화로만 남음 → 이 기기에서 같은 글을 다시 읽음
  function backOf(m) { if (!OPS.Avail || !m || m.kind !== "user" || !m.parse || m.parse.kind !== "chat" || !/회수|수거|반납|돌려/.test(m.body || "") || !CD()) return null; const g = CD().parse(m.body, { at: m.at }); return g && g.kind === "chat" && g.back ? g : null; }
  const avTxt = (p, st, m) => p.kind === "deliv" && OPS.Avail && (st === "open" || st === "doing") && m && new Date(m.at).toDateString() === new Date().toDateString() ? OPS.Avail.resTxt(p) : "";   // 「오늘 가능」 남은 수
  function supOf(m) { if (!m || m.kind !== "user" || !m.parse || m.parse.kind !== "chat" || m.parse_src === "edit" || !SUPW.test(m.body || "") || !CD()) return null; const g = CD().parse(m.body, { at: m.at }); return g && g.kind === "chat" && g.sup || null; }
  function stockLine(m, p0) {
    const p = CD() && CD().noSup ? CD().noSup(p0) : p0; if (p.kind === "chat") return `<div class="chres">→ ${esc(supTxt(p.sup))}</div>`;
    let sup = p.sup; if (!sup && m.parse_src !== "edit" && CD() && CD().parse && SUPW.test(m.body || "")) { const g = CD().parse(m.body, { at: m.at }); sup = g && g.kind === "stock" && g.sup || null; }
    const h = stockLine1(m, p); return sup && S.stkEdit !== m.id ? h.replace(/<\/div>$/, ` <span class="sub">· ${esc(supTxt(sup))}</span></div>`) : h;
  }
  function stockLine1(m, p) {
    if (p.ask) return `<div class="chres">→ 재고 물음${p.lines && p.lines.length ? " · " + esc(p.lines.map(l => SKN(l.id)).join(" · ")) : ""}${personal() && m.uid !== me() ? ` <button type="button" class="btn sm" data-chsreply="${m.id}">답하기</button>` : ""}</div>`;
    if (S.stkEdit === m.id) return stockEditor(m, p);
    const s = S.stk.get(m.id) || null, b = p.b, head = `→ 재고 · ${b ? BN[b] : "동?"} · ${esc(linesTxt(p))}`;
    const fix = personal() && (m.uid === me() || stockMgr(b)) ? ` <button type="button" class="btn sm" data-chsfix="${m.id}">고치기</button>` : "";
    if (p.need === "bld" || !b) return `<div class="chres need">${head} — 어느 동인가요?${personal() && (m.uid === me() || stockMgr(null)) ? " " + ["main", "annex"].map(x => `<button type="button" class="btn sm" data-chsbld="${m.id}|${x}">${BN[x]}</button>`).join("") : ""}${fix}</div>`;
    if (!s) return `<div class="chres">${head}${fix}</div>`;
    const ok = s.ok || {}, sides = s.sides || [];
    const sideTxt = sides.map(x => ok[x] ? `${SIDE[x]} ✓ ${esc(ok[x].by || "")}` : `${SIDE[x]} ○`).join(" · ");
    if (s.done) return `<div class="chres s-done">✓ 재고에 남음(${s.kind === "count" ? "실사" : "참고"}) · ${esc(linesTxt(p))} · ${sideTxt}${stockMgr(b) ? ` <button type="button" class="btn sm" data-chsundo="${m.id}">되돌리기</button>` : ""}</div>`;
    const mine = m.uid === me() ? "writer" : s.asker && s.asker === me() ? "asker" : sides.includes("mgr") && stockMgr(b) ? "mgr" : "";
    const btn = personal() && mine ? (ok[mine] ? ` <button type="button" class="btn sm" data-chsundo="${m.id}">내 확정 취소</button>` : ` <button type="button" class="btn sm main" data-chsok="${m.id}">확정</button>`) : "";
    const not = personal() && m.uid === me() && !Object.keys(ok).length ? ` <button type="button" class="btn sm" data-chsnot="${m.id}">재고 아님</button>` : "";
    return `<div class="chres need">${head} — 몇 개가 맞나요? ${sideTxt}${btn}${fix}${not}</div>`;
  }
  function stockEditor(m, p) {
    const opts = sel => (CD() && CD().stockItems && CD().stockItems.length ? CD().stockItems.filter(x => x.cat !== "supply").map(x => [x.id, x.name]) : Object.keys(STK_NAME).slice(0, 8).map(k => [k, STK_NAME[k]]))
      .map(([id, n]) => `<option value="${esc(id)}"${id === sel ? " selected" : ""}>${esc(n)}</option>`).join("");
    const rows = (p.lines || []).concat([{ id: "", qty: null }]).slice(0, 12).map((l, i) => `<span class="chsrow"><select data-chsi="${i}" aria-label="품목 ${i + 1}"><option value="">—</option>${opts(l.id)}</select><input type="number" inputmode="numeric" min="0" max="99999" data-chsq="${i}" value="${l.qty == null ? "" : l.qty}" aria-label="수 ${i + 1}"></span>`).join("");
    return `<div class="chres need chsedit" data-keep>재고 고치기 · <select id="chsB-${m.id}" aria-label="동">${["main", "annex"].map(x => `<option value="${x}"${x === p.b ? " selected" : ""}>${BN[x]}</option>`).join("")}</select> ${rows}
      <button type="button" class="btn sm main" data-chssave="${m.id}">저장</button> <button type="button" class="btn sm" data-chsfix="">닫기</button></div>`;
  }
  async function stockRefresh() {
    const D = CD(); if (!D) return;
    const ids = S.order.slice(-300).filter(id => { const m = S.msgs.get(id); return m && m.parse && m.parse.kind === "stock" && !m.parse.ask; });
    if (!ids.length) return;
    const r = await D.stockStatus(ids); Object.keys(r || {}).forEach(k => S.stk.set(+k, r[k]));
  }
  async function stockAct(kind, v, btn) {
    const D = CD(); if (!D) return;
    const [id0, x] = String(v).split("|"), id = +id0, m = S.msgs.get(id);
    if (btn) btn.disabled = true;
    try {
      if (kind === "ok") {
        const nz = m && m.parse && D.noSup(m.parse);   // AI가 읽은 섞인 글: 린넨만 남긴 해석으로 고친 뒤 확정(서버는 글의 모든 줄을 재고에 남김)
        if (nz && nz.kind === "stock" && nz.sup) { const pz = Object.assign({}, nz); delete pz.sup; await D.edit(id, pz); m.parse = pz; m.parse_src = "edit"; }
        const r = await D.stockConfirm(id);
        S.msg = r && r.done ? `✓ 두 쪽 확정 — 재고에 ${r.kind === "count" ? "실사" : "참고"}로 남았습니다(「재고」 화면)` : `✓ 확정했습니다 → 다음: ${(r && r.wait || []).map(w => SIDE[w] || w).join(" · ")} 확정 기다림`;
      } else if (kind === "undo") {
        const r = await D.stockUndo(id); S.msg = r && r.voided ? "되돌렸습니다 — 재고 기록을 「취소」로 남겼습니다(감사 기록)" : "내 확정을 취소했습니다";
      } else if (kind === "not") {
        await D.edit(id, { kind: "chat" }); if (m) m.parse = { kind: "chat" }; S.msg = "재고가 아닌 글로 고쳤습니다 — 확인 필요에서 빠집니다";
      } else if (kind === "bld" && m && m.parse) {
        const pz = Object.assign({}, m.parse, { b: x }); delete pz.need; await D.edit(id, pz); m.parse = pz; S.msg = `${BN[x]}으로 고쳤습니다 → 다음: 두 쪽 [확정]`;
      } else if (kind === "save" && m && m.parse) {
        const lines = []; G.document.querySelectorAll(".chsedit [data-chsi]").forEach(sl => { const i = sl.dataset.chsi, q = G.document.querySelector(`.chsedit [data-chsq="${i}"]`); const n = q && String(q.value).trim();
          if (sl.value && n !== "") lines.push({ id: sl.value, qty: Math.max(0, Math.min(99999, parseInt(n, 10) || 0)) }); });
        if (!lines.length) throw new Error("품목과 수를 하나 이상 넣어 주세요.");
        const b = (G.document.getElementById("chsB-" + id) || {}).value || m.parse.b || "";
        const pz = { kind: "stock", b, lines }; await D.edit(id, pz); m.parse = pz; S.stkEdit = null; S.msg = "고쳤습니다 → 다음: 두 쪽 [확정]";
      }
      await stockRefresh(); refreshNeed();
    } catch (e) { S.msg = e && e.message && /[가-힣]/.test(e.message) ? e.message : "처리하지 못했습니다. 다시 눌러 주세요."; if (btn) btn.disabled = false; }
    paint();
  }
  function resLine(m) {
    { const sp = supOf(m); if (sp) return `<div class="chres">→ ${esc(supTxt(sp))}</div>`; }
    if (m.parse && m.parse.kind === "stock") return stockLine(m, m.parse);
    { const bk = backOf(m); if (bk) return OPS.Avail.backLine(bk); }   // "토퍼 회수했습니다" → [회수함](558)
    const mp = multiOf(m); if (mp) return multiLine(m, mp);
    const cp = cleanOf(m); if (cp) return cleanLine(m, cp);
    const p = m.parse; if (!p || !KN[p.kind]) return "";
    if (!m.ref_id && p.need === "bld" && m.uid === me() && personal() && p.room) return `<div class="chres need">→ ${KN[p.kind]} · ${esc(p.room)}호는 어느 동? <span class="chbld">${["main", "annex"].map(b => `<button type="button" class="btn sm" data-chbld="${m.id}|${b}">${BN[b]} ${esc(p.room)}</button>`).join("")}</span></div>`;   // 두 동 같은 호수 → 1번 고르면 기록으로
    if (!m.ref_id) { const w = p.need ? qtyWarn(p, m.body) : "", ask = w && qtyAsk(m, p); if (ask) return `<div class="chres need">→ ${KN[p.kind]} · ${esc(roomTxt(p))} · ${ask}</div>`; return p.need ? `<div class="chres need">→ ${KN[p.kind]} · ${esc(w ? (roomTxt(p).trim() || p.room || "") + " · " + w + norec(p) : NEED[p.need] || "확인 필요")}</div>`
      : failOf(m.id) ? `<div class="chres need">→ ${KN[p.kind]} · ${esc(roomTxt(p))}${itemTxt(p) ? " · " + esc(itemTxt(p)) : ""} · <b>기록 안 됨</b> — ${esc(failOf(m.id))}${m.uid === me() || isHead() ? ` <button type="button" class="btn sm" data-chfix="${m.id}|make">다시 만들기</button>` : ""}</div>` : ""; }
    const r = S.ref.get(m.id), st = r ? (r.gone ? "cancel" : r.state) : "open";
    if (p.kind === "deliv" && doneOf(m) && (st === "done" || st === "cancel")) return st === "done"   // 이미 한 불출(331): 완료로 기록 · 글 쓴 사람만 [되돌리기]
      ? `<div class="chres s-done">✓ ${esc(roomTxt(p).trim())}${itemTxt(p) ? " " + esc(itemTxt(p)) : ""} 불출 완료로 기록${m.uid === me() && personal() ? ` <button type="button" class="btn sm" data-chdundo="${m.id}">되돌리기</button>` : ""}</div>`
      : `<div class="chres s-cancel">→ ${esc(roomTxt(p).trim())}${itemTxt(p) ? " " + esc(itemTxt(p)) : ""} 불출 · <b>되돌림(취소)</b></div>`;
    const open = st === "open" || st === "doing", can = open && canDone(m.ref_col);
    const cx = open && cxOk(m, m.ref_col);   // 결정 387 = 가: 여러 건 줄과 같은 조건
    const hw = howTxt(m); return `<div class="chres s-${esc(endCls(m.ref_col, m.ref_id, st))}">→ ${KN[p.kind]} · ${esc(roomTxt(p))}${itemTxt(p) ? " · " + esc(itemTxt(p)) : ""}${hw ? " · " + hw : ""} · ${endTxt(m.ref_col, m.ref_id, st)}${avTxt(p, st, m)}${can ? ` <button type="button" class="btn sm chdone" data-chdone="${m.id}">${m.ref_col === "lostFound" ? "받았음" : "완료"}</button>` : ""}${cx ? ` <button type="button" class="btn sm" data-chcx="${m.id}">취소</button>` : ""}</div>`;
  }
  // ---- 글 끝 상태 한 낱말 · 사람이 할 일만(2026-12-28 대표 지시, 질문 588) ----------------------------------
  //   원문 "여기 채팅창 하단에 뜨는게 너무 많아서 저거 없애야 사람들이 안헷갈려할거같은데 / 생수 4병만 딱뜨고 / ai 인식 되었는데 뭐 따로 작업이 필요한것만 두고 완료 표시 만 뜨게하거나 최대한 없애돼 기능만 남겨주는형식"
  //   resLine · needLine이 만드는 것 = 「자세히」(글을 누르면). 평소에는 거기서 상태 한 낱말(stOf)과 사람이 눌러야 하는 단추(askOf)만 꺼내 보인다 → 단추 · 권한 판정은 한 곳 그대로
  const DETONLY = /data-ch(?:cx|done|sfix|snot|sreply|cundo|sundo|dundo)=/;   // 자세히에서만: 취소 · 완료 · 고치기 · 재고 아님 · 답하기 · 되돌리기
  const btnsOf = h => (String(h || "").match(/<button[\s\S]*?<\/button>/g) || []).filter(b => !DETONLY.test(b)).join("");
  const QW = { open: "접수", doing: "가는 중", done: "✓ 완료", cancel: "취소됨", fail: "못 함", part: "일부만", wait: "확인 남음" };
  function oneSt(col, ref, r) {   // 기록 하나 → [색, 낱말]
    const st = r ? (r.gone ? "cancel" : r.state) : "open", e = dlvEnd(col, ref, st), k = !e ? st : e[0] === "doing" ? "wait" : e[1] === ST.fail ? "fail" : "part";
    return [k === "part" ? "fail" : k === "wait" ? "doing" : k, k === "doing" && col !== "deliveries" ? "진행 중" : QW[k] || k];
  }
  const cleanSt = c => !c ? null : c.mine ? (c.done ? ["done", QW.done] : ["open", QW.open]) : c.other ? ["doing", "바뀜"] : ["doing", "넣기 전"];
  function stOf(m) {
    if (m.parse && m.parse.kind === "stock") { const s = S.stk.get(m.id), ok = s && s.ok || {}, n = s && (s.sides || []).length; return !s || m.parse.ask || m.parse.need || !m.parse.b ? null : s.done ? ["done", QW.done] : n ? ["doing", `확정 ${s.sides.filter(x => ok[x]).length}/${n}`] : null; }
    const mp = multiOf(m);
    if (mp) {
      const L = mp.list.map((q, i) => { if (q.kind === "clean") return cleanSt(S.cst.get(m.id + ":" + i)); const r = S.ref.get(m.id + ":" + i); return r ? oneSt(r.col, r.ref, r) : null; }).filter(Boolean), n = k => L.filter(x => x[0] === k).length, live = L.length - n("cancel"), d = n("done"), f = n("fail");
      if (!L.length) return null; if (!live) return ["cancel", QW.cancel];
      return d === live ? ["done", live > 1 ? `✓ ${d}/${live}` : QW.done] : [f ? "fail" : d ? "doing" : "open", (d ? `✓ ${d}/${live}` : `접수 ${live}`) + (f ? ` · 못 함 ${f}` : "")];
    }
    const cp = cleanOf(m); if (cp) return cp.old || cp.need || !cp.rid ? null : cleanSt(S.cst.get(m.id));
    if (!m.ref_id || !m.parse || !KN[m.parse.kind]) return null;
    const r = S.ref.get(m.id); if (!r && !S.refAt) return null;   // 아직 상태를 읽기 전 — 끝난 일이 「접수」로 번쩍이지 않게
    return oneSt(m.ref_col, m.ref_id, r);
  }
  // 글에 없는 것을 시스템이 정했을 때만 그 낱말을 상태 옆에 작게(원칙 8): 동 · 호수 · 안 쓴 수 · "수건" = 바스 · 오후로 본 시각 · 넣어 둔 정비 시간 · AI가 읽은 뜻
  const twin = no => { const R = CD() && CD().rooms || []; return R.includes("main-" + no) && R.includes("annex-" + no); };
  const has = (m, no) => new RegExp("(?<![0-9])" + String(no).replace(/[^0-9A-Za-z]/g, "") + "(?![0-9])").test(m.body || "");
  function addOf(m) {
    const P = OPS.ChatParse, mp = multiOf(m), cp = mp ? null : cleanOf(m), p = cp || m.parse || {}, L = [], low = String(m.body || "").toLowerCase();
    if (cp && (cp.old || cp.need)) return L;
    const bl = q => q.rid && q.room && !q.need && twin(q.room) && !(P && (P.roomBlds(m.body, q.room).length || P.textBld(low, q.room))) ? BN[String(q.rid).split("-")[0]] : "";
    if (mp) { [...new Set(mp.list.map(bl).filter(Boolean))].forEach(x => L.push(x)); return L; }
    if (p.kind !== "clean" && (!KN[p.kind] || !m.ref_id)) return L;
    const b = bl(p); if (b) L.push(b);
    if (p.room && !has(m, p.room)) L.push(p.room);
    if (p.kind === "clean") {
      const c = S.cst.get(m.id), w = c && c.mine && c.reply && c.reply.window;
      if (!p.only) { if (!p.from && !p.to && w) L.push(w); else if (p.pm) L.push([p.from, p.to].filter(Boolean).join("~")); }
      return L;
    }
    if (m.parse_src === "ai") { L.push(p.kind === "deliv" ? itemTxt(p) || KN.deliv : KN[p.kind]); return L; }
    if (p.kind === "deliv" && m.parse_src !== "edit") {
      const g = CD() ? CD().parse(m.body || "", { at: m.at }) : null, nq = g && g.kind === "deliv" && (g.nq || []).filter(id => !((OPS.Desk && OPS.Desk.TASKS) || []).some(t => t.id === id)) || [], tw = (p.items || []).filter(x => x.id === "big" || x.id === "small");
      if (tw.length && !/바스|페이스|큰|작은|대형|소형|bath|face|big|small|large/i.test(low)) L.push(itemTxt({ items: tw }).replace(/ 타월/g, "") + (nq.includes(tw[0].id) && tw[0].qty === 1 ? " 1" : ""));
      else if (nq.length) L.push("1");
      if (S.how.get(failKey(m.id)) === "join") L.push("이미 있음");
    }
    return L;
  }
  const CWS = { past: "지난 시간", time: "시각을 못 읽음", nobld: "그 동에 없는 호수", delay: "몇 시인지 모름", mixed: "할지 말지 모름", late: "정비가 끝난 시각", day: "오늘 것만 됩니다" };
  function shortOf(h) {   // 「자세히」의 확인 필요 줄 → 짧은 한 마디(없으면 "확인 필요")
    const lt = h.match(/기록 안 됨: (<span[\s\S]*?<\/span>)/); if (lt) return "기록 안 됨: " + lt[1];
    if (/어느 동/.test(h)) return "어느 동?";
    if (/맞나요\? </.test(h) || /몇 개가 맞나요/.test(h)) return "맞나요?";
    if (/못 넣음|기록 안 됨<|· 기록 없음|만들지 못함/.test(h)) return "저장 안 됨";
    if (/어느 방 것인지/.test(h)) return "어느 방? 방마다 따로 적어 주세요";
    if (/호가 없습니다/.test(h)) return "없는 호수";
    const c = Object.keys(CWHY).find(k => h.includes(esc(CWHY[k]))); if (c) return CWS[c] + " · 다시 적어 주세요";
    if (/못 읽어 확인|99를 넘어/.test(h)) return "수 확인 · 다시 적어 주세요";
    if (/호수가 없음|호수를 넣으면/.test(h)) return "호수가 없음 · 다시 적어 주세요";
    if (/못 알아봄|해석하지 못함/.test(h)) return "무슨 일인가요?";
    if (/이 건만 따로/.test(h)) return "이 건만 다시 적어 주세요";
    return "확인 필요";
  }
  function askOf(m, R, N) {   // 사람이 눌러야 하는 것만. 누를 것이 없는 다른 직원에게는 "확인 필요" 낱말만(stOf 자리)
    const rows = [], mine = m.uid === me(), put = (h, no) => { const b = btnsOf(h), t = shortOf(h); if (b || (mine && personal())) rows.push(`<div class="chaskr"><span>${no ? `<b>${esc(no)}</b> ` : ""}${t}</span>${b}</div>`); else rows.push(""); };
    if (/class="chres chmulti"/.test(R)) {
      const mp = multiOf(m);
      (R.match(/<li class="need">[\s\S]*?<\/li>/g) || []).forEach(h => {
        const i = +(h.match(/data-ch(?:mk|bld|cxl|left|qok)="\d+\|(\d+)/) || h.match(/<li class="need">(\d+)\./) || [])[1], ix = /data-ch(?:mk|bld|cxl|left|qok)="\d+\|\d/.test(h) ? i : i - 1, q = mp && mp.list[ix] || {};
        if (/· 기록 없음/.test(h) && (!S.refAt || Date.now() - Date.parse(m.at) < 8000)) return;   // 아직 읽는 · 만드는 중
        put(h, q.room || "");
      });
      if (mp && mp.over) rows.push(mine ? `<div class="chaskr"><span>10건 넘음 · 나머지 ${mp.over}건은 다시 보내 주세요</span></div>` : "");
    }
    else if (/data-av="got"/.test(R)) { const no = ((R.match(/data-r="([^"]+)"/) || [])[1] || "").split("-").slice(1).join("-"); rows.push(`<div class="chaskr">${no && !has(m, no) ? `<b>${esc(no)}</b> ` : ""}${btnsOf(R)}</div>`); }
    else if (/data-chsok=/.test(R) || (/class="chres need"/.test(R) && !(m.parse && m.parse.kind === "stock" && !btnsOf(R)))) put(R);
    else if (/data-chcput=/.test(R)) rows.push(`<div class="chaskr">${btnsOf(R)}</div>`);
    if (N && !(rows.length && !btnsOf(N))) { const has1 = rows.length === 1 && /<button/.test(rows[0]); if (rows.length && !has1 && !rows.some(x => /<button/.test(x))) rows.length = 0; if (has1) rows[0] = rows[0].replace(/<\/div>$/, btnsOf(N) + "</div>"); else put(N); }   // 같은 까닭이 두 줄이 되지 않게
    return rows;
  }
  // 그 일을 실제로 끝낼 사람에게만 [완료]를 늘 보임(588 뒤 Ops 판단 — 근거 "뭐 따로 작업이 필요한것만 두고"): 열린 불출 = 그 동 키핑 부서장 · 책임자 · 하우스맨, 열린 시설 업무 = 시설 직원. 누를 수 있는 사람 · 저장은 그대로
  function myJob(col, ref, rid) {
    const a = A(); if (!personal() || a.owner || !canDone(col)) return false;
    if (col === "tasks") { const t = OPS.taskDoc ? OPS.taskDoc(ref) : null; return a.dept === "FM" && (!t || t.toDept === "FM"); }
    return col === "deliveries" && a.dept === "HK" && !!(a.head || a.lead || String(a.title || "").trim() === "하우스맨") && (!a.homeB || !rid || String(rid).split("-")[0] === a.homeB);
  }
  const doneBtn = v => `<button type="button" class="btn sm chdone" data-chdone="${v}">완료</button>`, isOpenR = r => !!r && !r.gone && (r.state === "open" || r.state === "doing");
  function myDone(m) {   // { one: 글 끝 단추, rows: 여러 건이면 건마다 한 줄 }
    const mp = multiOf(m);
    if (mp) return { one: "", rows: mp.list.map((q, i) => { const r = S.ref.get(m.id + ":" + i); return isOpenR(r) && myJob(r.col, r.ref, q.rid) ? `<div class="chaskr"><span><b>${esc(q.room || "")}</b>${itemTxt(q) ? " " + esc(itemTxt(q)) : ""}</span>${doneBtn(m.id + "|" + i)}</div>` : ""; }).filter(Boolean) };
    const r = m.ref_id && m.parse && KN[m.parse.kind] ? S.ref.get(m.id) : null;
    return { one: isOpenR(r) && myJob(m.ref_col, m.ref_id, m.parse.rid) ? doneBtn(m.id) : "", rows: [] };
  }
  const endWho = (col, ref) => {   // 자세히: 누가 언제 끝냈는지
    const d = col === "deliveries" && OPS.dlvDoc ? OPS.dlvDoc(ref) : col === "tasks" && OPS.taskDoc ? OPS.taskDoc(ref) : null; if (!d) return "";
    const x = col === "tasks" ? (d.doneAt ? { at: d.doneAt, by: d.doneBy || d.assignee || "" } : null) : d.cancel || d.fail || d.done || d.go; if (!x || !x.at) return "";
    return `<div class="chend"><span data-noi18n data-orig>${esc(x.by || "")}</span> ${hm(new Date(x.at).toISOString())}</div>`;
  };
  function tailOf(m) {   // { st: 글 오른쪽 끝, low: 글 아래 }
    const R = resLine(m), N = needLine(m), det = S.all || S.sel === m.id || S.stkEdit === m.id, rows = askOf(m, R, N), st = !det && rows.some(x => /data-chcput=/.test(x)) ? null : stOf(m), wait = !st && rows.some(x => !x);
    const av = /class="avt w"/.test(R) ? "남은 수 없음" : "", add = st ? addOf(m) : [], w = st || (wait ? ["doing", "확인 필요"] : null);
    const dn = det ? { one: "", rows: [] } : myDone(m); rows.push(...dn.rows);
    return { st: w ? `<span class="chq s-${w[0]}">${add.map(x => `<small>${esc(x)}</small> `).join("")}${av ? `<small class="w">${av}</small> ` : ""}<b>${esc(w[1])}</b></span>${dn.one}` : "",
      low: det ? R + (m.ref_id ? endWho(m.ref_col, m.ref_id) : "") + N : rows.join("") ? `<div class="chask">${rows.join("")}</div>` : "" };
  }
  // 이미 한 불출(결정 331 = 가): 글에 한 일을 쓴 말이 있으면(서버는 done 칸을 남기지 않음 → 이 기기에서 같은 규칙으로 다시 읽음)
  const doneOf = m => !!(m && m.kind === "user" && CD() && (m.parse && m.parse.done || (CD().parse(m.body || "") || {}).done));
  async function doneUndo(id, btn) {
    const m = S.msgs.get(+id); if (!m || !CD()) return;
    if (!G.confirm("이 불출 기록을 되돌립니다(「취소」로 바뀜).\n\n" + (m.parse ? roomTxt(m.parse).trim() + " " + itemTxt(m.parse) : "") + "\n\nOPS 안의 기록만 바뀌고, 이 일도 감사 기록에 남습니다.")) return;
    if (btn) btn.disabled = true;
    try { await CD().undoDoneDeliv(+id); S.ref.set(+id, Object.assign({}, S.ref.get(+id) || {}, { id: +id, state: "cancel" })); S.msg = "되돌렸습니다 — 이 불출 기록을 「취소」로 바꿨습니다(감사 기록에 남음)"; }
    catch (e) { S.msg = e && e.message && /[가-힣]/.test(e.message) ? e.message : "되돌리지 못했습니다."; if (btn) btn.disabled = false; }
    paint(); refreshRefs();
  }
  // 채팅 쪽에서 끝내기(296 = 가): 결과 줄 [완료] 또는 "1713 완료"(그 방에 열린 일이 하나일 때). 저장은 지금 함수 그대로 → 처리 대기 · 현황판에도 같은 기록
  //   누가 끝낼 수 있나 = 지금 화면 규칙 그대로: 불출 = 키핑 · 관리, 시설 업무 = 그 업무의 다음 단계가 '완료'인 부서(OPS.Core.actions), 분실물 [받았음] = 프론트 · 관리. 서버 규칙이 다시 막는다
  const actor = () => { const a = A(); return a ? { name: a.name || "", uid: a.uid || "", role: a.owner ? (a.dept || "FO") : a.dept } : null; };
  function canDone(col) {
    const a = A(); if (!a || a.kind !== "personal") return false;
    const d = a.owner ? "MG" : a.dept;
    return col === "deliveries" ? d === "HK" || d === "MG" : col === "lostFound" ? d === "FO" || d === "MG" : col === "tasks";
  }
  async function finish(v) {
    const [id, ix] = String(v).split("|");
    if (ix != null) {   // 여러 건 글의 그 건(350)
      const r = S.ref.get(id + ":" + ix), m0 = S.msgs.get(+id); if (!r || !m0) return;
      const q = (multiOf(m0) || { list: [] }).list[+ix] || {};
      await finish1({ id: +id, ref_col: r.col, ref_id: r.ref, parse: q }, id + ":" + ix); return;
    }
    const m = S.msgs.get(+id); if (!m || !m.ref_id || !OPS.Store) return;
    await finish1(m, m.id);
  }
  async function finish1(m, key) {
    if (!OPS.Store) return;
    const doc = await OPS.Store.get(m.ref_col, m.ref_id); if (!doc) throw new Error("기록을 찾지 못했습니다");
    const me = actor(), d = Object.assign({ id: m.ref_id }, doc);
    if (m.ref_col === "deliveries") await OPS.Desk.done(d, me);
    else if (m.ref_col === "lostFound") await OPS.Desk.seenLost(d, me);
    else if (m.ref_col === "tasks") {
      const to = (OPS.Core.actions(d, me.role) || []).map(x => x.to).find(x => x === "완료" || x === "완료 대기");
      if (!to) throw new Error("이 업무는 지금 화면에서 끝낼 수 없습니다(담당 부서가 끝냅니다)");
      let cur = d; if (cur.status !== "진행 중" && to !== "완료") cur = await OPS.Core.move(cur, "진행 중", me) || cur;
      await OPS.Core.move(Object.assign({ id: m.ref_id }, await OPS.Store.get("tasks", m.ref_id)), to, me);
    }
    S.ref.set(key, Object.assign({}, S.ref.get(key) || {}, { id: m.id, state: "done" }));
    S.msg = "✓ " + (KN[m.parse && m.parse.kind] || "") + " " + (m.parse && m.parse.room || "") + " 완료 — 처리 대기 · 현황판에도 같은 기록";
  }
  async function doneClick(id, btn) {
    if (btn) btn.disabled = true;
    try { await finish(id); } catch (e) { S.msg = e && e.message && /[가-힣]/.test(e.message) ? e.message : "끝내지 못했습니다. 다시 눌러 주세요."; if (btn) btn.disabled = false; }
    paint(); refreshRefs();
  }
  // "1713 완료" · "1713호 완료" — 그 방에 내가 끝낼 수 있는 열린 일이 하나면 바로, 둘 이상이면 결과 줄 [완료]로 고르게
  async function doneByText(body) {
    const x = String(body || "").trim().match(/^(\d{3,4})\s*호?\s*(완료|끝|done)\s*!?$/i); if (!x) return false;
    const L = S.order.map(i => S.msgs.get(i)).filter(m => m && m.ref_id && m.parse && m.parse.room === x[1] && canDone(m.ref_col) && ["open", "doing"].includes((S.ref.get(m.id) || { state: "open" }).state));
    if (L.length === 1) { try { await finish(L[0].id); } catch (e) { S.msg = e.message; } return true; }
    if (L.length > 1) { S.msg = x[1] + "호에 열린 일이 " + L.length + "개입니다 — 끝낼 글을 눌러 [완료]를 눌러 주세요"; return true; }
    return false;
  }
  async function pickBld(v, btn) {
    const D = CD(); if (!D) return;
    const x = v.split("|"), id = x[0], b = x[x.length - 1], idx = x.length > 2 ? +x[1] : undefined, m = S.msgs.get(+id); if (!m) return;   // "글|동" · 여러 건 글 = "글|건|동"
    const whole = idx != null ? multiOf(m) : m.parse && m.parse.kind !== "none" ? m.parse : cleanOf(m); if (!whole) return;
    if (btn) btn.disabled = true;
    try {
      const q = await D.pickBld(+id, whole, b, idx); let msg = "";
      if (q.kind === "clean") { if (D.canClean()) msg = cleanMsg(q, await D.applyClean(+id, q)); else msg = BN[b] + " " + q.room + "로 골랐습니다 → 다음: 프론트가 청소표에 넣음"; }
      else { const loc = idx == null ? null : D.parse(m.body || ""), lq = loc && loc.kind === "multi" ? loc.list[idx] : null; setHow(id, idx, await D.make(+id, lq && lq.room === q.room && lq.frag || m.body, q, idx)); }
      S.fail.delete(failKey(id, idx)); const row = await D.one(+id); if (row) put([row]); S.msg = msg; await refreshRefs(); await refreshClean();
    }
    catch (e) { setFail(id, idx, e); S.msg = koErr(e, "기록을 만들지 못했습니다. 다시 눌러 주세요."); try { const row = await D.one(+id); if (row) put([row]); } catch (x) {} if (btn) btn.disabled = false; }
    paint();
  }
  // 「확인 필요」(0076 chat_need, Ops 10기 정리문 ①): 규칙 · AI가 기록으로 못 만든 글 → 1번으로 정리. 그냥 두면 하루 끝 "놓친 것"
  const WHY = { noroom: "호수가 없음 — 호수를 적어 다시 보내 주세요", bld: "두 동에 같은 호수", check: "확실하지 않음 — 해석을 확인해 주세요", stock: "재고 확정 대기", unlinked: "기록을 만들지 못함", unknown: "무슨 일인지 못 알아봄", slow: "아직 해석하지 못함 — 무슨 일인지 골라 주세요" };
  async function refreshNeed() {
    const D = CD(); if (!D || !personal()) return;
    try { const L = await D.need(); S.need = new Map((L || []).filter(x => { const q = x.kind === "stock" && (S.msgs.get(x.id) || {}).parse, z = q && D.noSup(q); return !(z && z.kind === "chat"); }).map(x => [x.id, x])); paint(); } catch (e) {}
  }
  function needLine(m) {
    if (!personal() || m.ref_id || m.deleted_at || m.kind !== "user" || multiOf(m)) return "";
    { const nb = m.parse_src !== "edit" && CD() && CD().noBld ? CD().noBld(m, null) : ""; if (nb) { const g = CD().parse(m.body, { at: m.at }) || {}; return `<div class="chneed"><span>${g.urgent ? "긴급 · " : ""}확인 필요 · ${esc(noBldTxt(nb, g.room))}</span>${noBldBtn(m, null, g.room)}</div>`; } }
    // 규칙이 못 알아본 글(재검수): AI 답을 기다리지 않고 바로 보임 — AI가 읽으면 결과 줄로 바뀌고, AI가 멈춰도 사라지지 않음
    { const lt = m.parse_src !== "edit" && !(Date.now() - Date.parse(m.at) > 12 * 3600e3) && CD() && CD().leftTxt ? CD().leftTxt(m, null) : ""; if (lt) { const g = CD().parse(m.body, { at: m.at }) || {}; return `<div class="chneed"><span>확인 필요 · 이 부분은 기록 안 됨: <span data-noi18n data-orig>${esc(lt)}</span></span>${cxlBtn(m, null) || m.uid === me() || isHead() ? cxlBtn(m, null) || leftBtns(m, null, (m.parse && m.parse.rid) || g.rid || ((m.rooms || []).length === 1 ? m.rooms[0] : "")) : ""}</div>`; } }
    // AI 답이 3분 넘게 없는 글(호수 있음): AI가 멈춰도 사라지지 않게 — AI가 "모르겠음"이라 한 글과 같은 단추
    const age = Date.now() - Date.parse(m.at), slow = !m.parse && !m.parse_src && (m.rooms || []).length && String(m.body || "").trim() && age > 3 * 60e3 && age < 12 * 3600e3 && !(CD() && CD().doneSay && CD().doneSay(m.body));
    const n = S.need.get(m.id) || (slow ? { id: m.id, why: "slow" } : null); if (!n) return "";   // 여러 건 글은 결과 줄에서 건마다
    if (n.why === "unlinked" && failOf(m.id)) return "";   // 결과 줄에 까닭 + [다시 만들기]가 이미 있음(A18)
    if (n.why === "bld" || n.why === "stock") return "";   // 결과 줄의 [본관 | 신관] · 재고 [확정]으로(결정 389)
    const rid = (m.rooms || [])[0] || (m.parse && m.parse.rid) || "", btn = (k, t) => `<button type="button" class="btn sm" data-chfix="${m.id}|${k}">${t}</button>`;
    const p = m.parse || {}, asIs = n.why === "check" && KN[p.kind] && p.rid && !qtyWarn(p, m.body) ? btn("make", "이대로 " + KN[p.kind] + (p.kind === "deliv" && itemTxt(p) ? " · " + esc(itemTxt(p)) : "")) : "";   // 2026-12-22 리허설 B4: "수건 셋"처럼 해석은 됐지만 확실하지 않은 글 = 그 해석 그대로 1번에(틀리면 그냥 대화 · 다른 칸)
    const acts = n.why === "noroom" ? "" : qtyAsk(m, p) ? btn("none", "그냥 대화") : n.why === "unlinked" ? btn("make", "다시 만들기") : rid ? asIs + (p.kind === "defect" && asIs ? "" : btn("defect", "시설로")) + (p.kind === "lost" && asIs ? "" : btn("lost", "분실물로")) + btn("none", "그냥 대화") : btn("none", "그냥 대화");
    return `<div class="chneed"><span>${p.urgent ? "<b>긴급</b> · " : ""}확인 필요 · ${esc(WHY[n.why] || "")}</span>${acts ? `<span class="chneeda">${acts}</span>` : ""}</div>`;
  }
  async function fixNeed(v, btn) {
    const D = CD(); if (!D) return;
    const [id, k] = v.split("|"), m = S.msgs.get(+id); if (!m) return;
    if (btn) btn.disabled = true;
    try {
      if (k === "none") await D.edit(+id, { kind: "none" });
      else {
        const rid = (m.rooms || [])[0] || (m.parse && m.parse.rid) || "";
        const pz = k === "make" ? Object.assign({}, m.parse) : { kind: k, rid, room: String(rid).split("-").slice(1).join("-"), items: [] };
        if (k === "make" && pz.need === "check") { delete pz.need; await D.edit(+id, pz); }   // 사람이 「이대로」 확인 = 확인 필요 표시를 걷음(B4)
        if (k !== "make") await D.edit(+id, pz);
        setHow(id, null, await D.make(+id, m.body, pz));
      }
      const row = await D.one(+id); if (row) put([row]);
      S.need.delete(+id); S.fail.delete(failKey(id)); S.msg = k === "none" ? "그냥 대화로 두었습니다" : "기록으로 보냈습니다";
      refreshRefs();
    } catch (e) { if (k === "make") setFail(id, null, e); S.msg = koErr(e, "정리하지 못했습니다. 다시 눌러 주세요."); if (btn) btn.disabled = false; }
    paint();
  }
  async function refreshRefs() {
    const D = CD(); if (!D) return;
    if (S.refBusy) { S.refAgain = true; return; }   // 이미 읽는 중이면 끝난 뒤 한 번만 더(겹쳐 부르지 않음)
    S.refBusy = true;
    try { await refreshRefs1(D); } finally { S.refBusy = false; S.refAt = 1; if (S.refAgain) { S.refAgain = false; refreshRefs(); } }
  }
  // 2026-12-28 끝난 것을 바로: 앱이 실시간으로 받은 기록(불출 · 시설 업무 · 분실물) 목록으로 결과 줄 상태를 고친다 — 전에는 30초마다 읽을 때까지 「접수」로 남았다.
  //   서버에 다시 묻지 않음. 상태 나누기는 서버 private.chat_ref_st(0088)와 같다. 30초 읽기는 안전망으로 그대로
  const isO = v => !!v && typeof v === "object";
  const docSt = (col, d) => (col === "deliveries" ? (isO(d.cancel) ? "cancel" : isO(d.fail) ? "fail" : isO(d.done) ? "done" : isO(d.go) ? "doing" : "open")
    : col === "tasks" ? (d.status === "완료" || d.status === "완료 대기" ? "done" : d.status === "취소" ? "cancel" : d.status === "진행 중" || d.status === "보류" ? "doing" : "open") : isO(d.seen) ? "done" : "open");
  const docSig = new Map();   // 상태가 같아도 까닭(못 함 · 일부만)이 나중에 오면 다시 그린다(30초 읽기가 실시간보다 먼저 닿은 때)
  function docs(col, list) {
    if (!S.on || !S.msgs.size) return;
    const by = new Map((list || []).map(d => [d.id, d])); let n = 0;
    const put1 = (k, id, ref, idx) => { const d = by.get(ref); if (!d) return; const s = docSt(col, d), o = S.ref.get(k), g = s + "|" + (isO(d.fail) ? d.fail.why : isO(d.done) && d.done.partial ? d.done.note : col === "tasks" ? d.status : ""); if (o && !o.gone && o.ref === ref && o.state === s && docSig.get(k) === g) return; docSig.set(k, g); S.ref.set(k, Object.assign({}, o || {}, { id, col, ref, state: s, gone: false }, idx == null ? {} : { idx })); n++; };
    S.order.slice(-300).forEach(id => { const m = S.msgs.get(id); if (m && m.ref_col === col && m.ref_id) put1(id, id, m.ref_id); });
    [...S.ref].forEach(([k, r]) => { if (typeof k === "string" && r.col === col && r.ref) put1(k, r.id, r.ref, r.idx); });   // 여러 건 글의 건마다(350)
    if (n) { paint(); pinsChanged(); }
  }
  async function refreshRefs1(D) {
    refreshClean().then(() => { if (S.open) paint(); });
    stockRefresh().then(() => { if (S.open) paint(); }).catch(() => {});
    const ids = S.order.slice(-300).filter(id => { const m = S.msgs.get(id); return m && (m.ref_id || multiOf(m)); });
    S.pins.forEach((p, id) => { const m = pinMsgOf(id); if (m && m.ref_id && !ids.includes(id)) ids.push(id); });
    if (!ids.length) return;
    try { (await D.refStatus(ids)).forEach(r => S.ref.set(r.idx != null ? r.id + ":" + r.idx : r.id, r)); if (S.open) paint(); pinsChanged(); } catch (e) {}   // 여러 건 = "글:건"
  }
  // ---- 「중요」 고정(DB 규칙 0081, 결정 298 = 가) ------------------------------------
  //   부서장 · OWNER(개인 계정)가 글을 고정 → 메인 알림 띠(js/app.js chatPins)에 긴급으로 최대 3개. 서버가 권한 · 20개 한도를 다시 판정.
  //   띠에서 빠지는 것: 내린 고정 · 지운 글 · 연결 기록이 끝남(✓ 완료 · 취소 · 못 함). 서버 줄은 그대로(누가 내렸는지 남김).
  const canPin = () => canDelAny();
  // 2026-12-19 공지(0087, 결정 345 · 348): 공지가 켜지면 직원 눈에는 「공지」 하나 — 「중요」로 고정 → [공지로 올리기](개인 계정 누구나, 받는 곳 기본 = 내 부서).
  //   이미 고정된 옛 「중요」 줄은 그대로 두고 이름만 「공지」로 보이며, 부서장 · OWNER가 [공지에서 내리기]로 내린다(새로 고정하는 단추는 없음)
  const NT = () => !!(OPS.Notices && OPS.Notices.state && OPS.Notices.state().on);
  const ntcOf = id => NT() && OPS.Notices.ofMsg ? OPS.Notices.ofMsg(id) : null;
  const canNtc = () => NT() && personal() && OPS.Notices.canWrite && OPS.Notices.canWrite();
  const pinMsgOf = id => S.msgs.get(id) || S.pinMsg.get(id) || null;
  const pinEnded = m => { if (!m || m.deleted_at) return true; if (!m.ref_id) return false; const r = S.ref.get(m.id); return !!r && (r.gone || ["done", "cancel", "fail"].includes(r.state)); };
  function pinsChanged() { try { document.dispatchEvent(new Event("ops:chatpins")); } catch (e) {} }
  async function loadPins() {
    if (S.pinOff) return;
    try {
      const { data, error } = await OPS.SB.from("chat_pins").select("msg_id,by_name,at").is("off_at", null).order("at", { ascending: false }).limit(20);
      if (error) throw error;
      S.pins = new Map((data || []).map(p => [+p.msg_id, p]));
      const miss = [...S.pins.keys()].filter(id => !S.msgs.has(id) && !S.pinMsg.has(id));
      if (miss.length) { const { data: R } = await OPS.SB.from("chat_msgs").select(COLS).in("id", miss); (R || []).forEach(m => S.pinMsg.set(m.id, m)); }
    } catch (e) { if (missing(e)) { S.pinOff = true; S.pins = new Map(); } }
    pinsChanged(); if (S.open) paint();
    if (S.pins.size) refreshRefs();
  }
  async function pinSet(id, on, btn) {
    if (btn) btn.disabled = true;
    try {
      const { error } = await OPS.SB.rpc("chat_pin", { p_id: +id, p_on: !!on });
      if (error) throw error;
      S.msg = on ? "「중요」로 고정했습니다 — 메인 알림 띠 맨 앞에 보입니다" : "고정을 내렸습니다";
      await loadPins();
    } catch (e) { S.msg = missing(e) ? "「중요」 고정은 아직 준비 중입니다." : e && e.message && /[가-힣]/.test(e.message) ? e.message : "고정하지 못했습니다. 다시 눌러 주세요."; if (btn) btn.disabled = false; }
    S.sel = null; paint();
  }
  function pinLabel(m) {
    const p = m.parse, k = p && KN[p.kind];
    if (k && p.rid) return k + " " + roomTxt(p).trim() + (itemTxt(p) ? " · " + itemTxt(p) : "");
    return String(enOf(m) || m.body || "").replace(/\s+/g, " ").trim();
  }
  // 띠(app.js)가 읽는 모양: [{id, label, b, at(ms), by, title}] — 끝난 것 · 내린 것 · 지운 글은 뺌
  function pinList() {
    const out = [];
    S.pins.forEach((p, id) => {
      const m = pinMsgOf(id); if (!m || pinEnded(m)) return;
      out.push({ id, label: pinLabel(m).slice(0, 24), b: m.bld === "main" || m.bld === "annex" ? m.bld : "", at: new Date(p.at).getTime() || 0, by: p.by_name || "", title: String(enOf(m) || m.body || "").slice(0, 120) });
    });
    return out.sort((a, b) => b.at - a.at);
  }
  function pinOpen(id) {
    const n = +id; if (!n) return;
    const m = pinMsgOf(n);
    if (m && !S.msgs.has(n)) put([m]);   // 불러온 범위 밖의 오래된 글이면 흐름에 넣어 그 자리로
    open(n);
  }
  // 기록 흐름 꼬리표(시안 v4 커맨드 센터): 해석된 종류 → 업무 이름. 해석 없는 대화 글은 꼬리표 없음
  // [web] 2026-12-19 대표 지시(원문 "dlv 는 무엇인지 명확하지않은데"): 영어 약어(DLV · FIX · LOST · HND · ASK · CLN · AUTO) → 하는 일 그대로의 한국어 이름(원칙 6).
  //       class(dlv · fix …)는 색 · 시험이 읽는 값이라 그대로 두고 글자만 바꿈. 거르기 칩과 같은 말(하자 · 분실물 · 인수인계)
  const LAB = { deliv: ["dlv", "불출"], defect: ["fix", "하자"], lost: ["lost", "분실물"], hand: ["hnd", "인수인계"], ask: ["ask", "요청"], clean: ["cln", "청소"] };
  const labOf = m => m.kind === "auto" ? ["auto", "자동"] : (m.parse && LAB[m.parse.kind]) || (cleanOf(m) ? LAB.clean : null);
  const labHtml = m => { const l = labOf(m); return l ? `<span class="chlab ${l[0]}">${l[1]}</span>` : ""; };
  // 보낸 사람 줄 = [부서 아이콘] 부서 · 계정 이름. 동(본관 · 신관)은 넣지 않음 — 채팅은 동 구분 없는 한 방(결정 284 채팅 원문 "본관 신관 구별 상관없어")
  const whoHtml = (m, ment) => `<span class="who">${OPS.deptIcon && DN[m.dept] ? `<span class="chdi">${OPS.deptIcon(m.dept, 13)}</span>` : ""}${esc(DN[m.dept] || "")}${DN[m.dept] ? " · " : ""}<b data-noi18n>${esc(m.name || "")}</b>${ment}</span>`;
  // ---- 상태 띠 · 업무 카드(결정 363 = 가 — 커맨드 센터만) ----
  //   글 하나에 연결된 기록의 상태(한 칸 연결 = S.ref 글 번호, 여러 건 = "글:건")를 모아 진행 중 · 기한 지남 · 완료를 셈. 서버 · 저장은 그대로(보이는 것만)
  const LATE_MIN = 20;   // 기한 지남 = 접수 · 진행 중으로 20분 넘게 남은 업무 — 0076 다시 울림의 부서장 단계(20분)와 같은 값(Ops 정리 값, 대표 결정 아님)
  function jobStates(m) {
    if (!m || m.kind !== "user" || m.deleted_at) return [];
    const mp = multiOf(m);
    if (mp) return (mp.list || []).map((q, i) => { return refSt(S.ref.get(m.id + ":" + i), null, m); }).filter(Boolean);
    if (!m.ref_id) return [];
    return [refSt(S.ref.get(m.id), "open", m)];
  }
  // 글에 연결된 업무마다 [같은 기록이면 같은 열쇠, 상태] — [완료 보고]만 한 업무는 결과 줄(dlvEnd)과 같게 아직 진행 중으로 센다
  function jobKeys(m) {
    if (!m || m.kind !== "user" || m.deleted_at) return [];
    const mp = multiOf(m), one = (k, r, d) => { const st = refSt(r, d, m); return st ? [[r && r.ref ? (r.col || "") + "|" + r.ref : k, st]] : []; };
    if (mp) return (mp.list || []).flatMap((q, i) => one(m.id + ":" + i, S.ref.get(m.id + ":" + i), null));
    return m.ref_id ? one((m.ref_col || "") + "|" + m.ref_id, S.ref.get(m.id), "open") : [];
  }
  function jobOf(m) {
    const L = jobStates(m); if (!L.length) return null;
    const open = L.some(x => x === "open" || x === "doing");
    const late = open && Date.now() - new Date(m.at).getTime() > LATE_MIN * 60000;
    const done = !open && L.some(x => x === "done") && dayKey(m.at) === todayKey();
    return { open, late, done };
  }
  const stPass = m => { if (!S.stf) return true; const j = jobOf(m); return !!j && (S.stf === "doing" ? j.open : S.stf === "late" ? j.late : j.done); };
  // ---- 채팅 탭(결정 367 = 가, 시안 v7 남색 판): [업무 대화 | 공지 | 오늘 업무 | 알림] — 커맨드 센터(embed)만.
  //   공지 = 0087 공지 목록(누르면 지금 공지 창 · [확인했습니다] 그대로), 오늘 업무 = 처리 대기 줄(같은 단추 · 같은 저장), 알림 = 미마감 띠 항목(같은 가는 곳). 새 저장 경로 없음(Ops 11기 "한곳에서 업무를 전체 처리")
  const CT = () => OPS.CCTabs || null;
  function ntcList() { const N = OPS.Notices; return N && N.state && N.state().on && typeof N.list === "function" ? N.list() : null; }
  function tabsHtml() {
    const ct = CT(), nl = ntcList(), td = ct ? ct.todo() : null, al = ct ? ct.alerts() : null, inB = new Set(nl && typeof OPS.Notices.band === "function" ? OPS.Notices.band().map(x => x.id) : []);
    const ar = ct && typeof ct.arr === "function" ? ct.arr() : null;   // 2026-12-20 「금일 입실」(프론트 · 관리 · OWNER)
    const pp = OPS.Papa ? OPS.Papa.tab() : null;   // 결정 545: 오늘 · 내일 PAPA 예약이나 「호수 확인」이 있는 날만
    const L = [["chat", "업무 대화", 0]].concat(ar ? [["arr", "금일 입실", ar.n]] : []).concat(pp ? [["papa", "PAPA", pp.n]] : []).concat(nl ? [["ntc", "공지", nl.filter(n => n.unread).length, nl.some(n => n.unread && !inB.has("n:" + n.id))]] : []).concat(td ? [["todo", "오늘 업무", td.n, td.hot]] : []).concat(al ? [["alert", "알림", al.n]] : []);
    if (!L.some(x => x[0] === S.ctab)) S.ctab = "chat";
    // 결정 520: 탭 숫자는 회색 — 위 긴급 줄 · 미마감 띠에 없는 것(긴급 아닌 업무 · 직원이 쓴 부서 공지)이 있을 때만 빨강
    return L.map(([k, nm, n, hot]) => `<button type="button" role="tab" data-chtab="${k}" aria-selected="${S.ctab === k}">${nm}${n ? ` <b class="num${hot ? " hot" : ""}">${n}</b>` : ""}</button>`).join("");
  }
  function tabBody() {
    const ct = CT();
    if (S.ctab === "arr") { const a = ct && typeof ct.arr === "function" ? ct.arr() : null; return a ? a.html : ""; }
    if (S.ctab === "papa") { const p = OPS.Papa && OPS.Papa.tab(); return p ? p.html : ""; }
    if (S.ctab === "todo") { const t = ct && ct.todo(); return t ? (t.html || `<p class="chempty">지금 처리할 것이 없습니다.</p>`) : ""; }
    if (S.ctab === "alert") { const a = ct && ct.alerts(); return a ? (a.html || `<p class="chempty">미마감 알림이 없습니다.</p>`) : ""; }
    if (S.ctab === "ntc") { const L = ntcList() || []; return `<p class="chntcw"><button type="button" class="btn sm" data-ntcopen="1">공지 쓰기 · 지난 공지</button></p>` + (L.length ? `<ul class="chntc">${L.map(n => `<li><button type="button" class="chntci${n.unread ? " un" : ""}" data-ntcopen="${esc(String(n.id))}"><span class="to">${esc(n.scopeName || "")}</span><span class="tt" data-noi18n>${esc(n.title || "")}</span><span class="mt">${n.unread ? "확인 전" : "확인함 ✓"}${n.by ? " · " + esc(n.by) : ""}</span></button></li>`).join("")}</ul>` : `<p class="chempty">공지가 없습니다.</p>`); }
    return "";
  }
  function paintTabs() { const ct = CT(); return ct && ct.once ? ct.once(paintTabsNow) : paintTabsNow(); }
  function paintTabsNow() {
    const tb = $("chatTabs"), tp = $("chatTabP"), P = $("chatPane"); if (!tb || !tp || !P) return;
    const on = !!S.embed && !!(CT() || ntcList());
    tb.hidden = !on; placeAuto(); if (!on) { S.ctab = "chat"; tp.hidden = true; P.classList.remove("tab-x"); return; }
    tb.innerHTML = tabsHtml(); tb.classList.toggle("t6", tb.childElementCount > 5);   // 탭이 여섯이면 세 개씩 두 줄(550)
    // 2026-12-21: 탭을 다시 그려도 쓰던 찾기 칸(금일 입실 #arrQ 등)의 글자 · 커서를 그대로 — 다시 그린 뒤 금일 입실 거르기(OPS.arrFilter)
    const ae = document.activeElement, keep = ae && tp.contains(ae) && ae.id ? { id: ae.id, a: ae.selectionStart, b: ae.selectionEnd } : null;
    const x = S.ctab !== "chat"; P.classList.toggle("tab-x", x); tp.hidden = !x; tp.innerHTML = x ? tabBody() : "";   // 닫힌 탭의 줄(손님 · PAPA)은 남기지 않음
    if (x && S.ctab === "arr" && typeof OPS.arrFilter === "function") OPS.arrFilter();
    if (keep) { const el = $(keep.id); if (el) { try { el.focus({ preventScroll: true }); if (keep.a != null) el.setSelectionRange(keep.a, keep.b); } catch (e) {} } }
  }
  // 2026-12-21 대표 지시(원문 "자동기록 칸이 상단 자리를 침범함 교정 필요"): PC에서 [자동 기록 n]이 칸 머리(absolute)에 떠서 탭 「오늘 업무 · 알림」을 덮음 →
  //   2026-12-23 E12(재검수): 탭 줄에 두니 칸이 400px일 때 탭 「공지 · 오늘 업무 · 알림」이 그 단추에 밀려 안 보임 → 거르기 칩 줄(.chchiprow) 끝으로. 칩이 한 줄에 안 들어가면 다음 줄로(밀어야 보이는 칩 0)
  //   탭이 보일 때는 [자동 기록 n]을 그 자리(겹침 0)로 옮기고, 탭이 없으면 칸 머리로 되돌림. 단추 · 동작 · 결정 365(처음 닫힘)는 그대로
  function placeAuto() {
    const row = $("chatTabRow"), tb = $("chatTabs"), hb = $("chatAutoBtn"), hd = document.querySelector("#chatPane .chhead"), cr = $("chatChipRow"); if (!row || !tb || !hb || !hd || !cr) return;
    const inRow = !!S.embed && !tb.hidden; row.hidden = !!tb.hidden;
    if (inRow && hb.parentNode !== cr) cr.appendChild(hb); else if (!inRow && hb.parentNode !== hd) hd.appendChild(hb);
  }
  document.addEventListener("ops:cctabs", () => { if (S.embed) paintTabs(); });
  addEventListener("ops:notices", () => { if (S.embed) paintTabs(); });
  function statHtml(part) {
    let doing = 0, late = 0, done = 0;
    // 2026-12-23 재검수 A15: 글 수가 아니라 업무 수 — 한 글에 3건이면 3, 두 글이 같은 불출에 연결됐으면(결정 354) 1. 거르기는 지금처럼 그 업무가 있는 글
    const J = new Map();
    S.order.forEach(id => { const m = S.msgs.get(id), at = m ? new Date(m.at).getTime() : 0; jobKeys(m).forEach(([k, s]) => { const o = J.get(k); if (!o || at < o.at) J.set(k, { s, at, day: o ? o.day || dayKey(m.at) === todayKey() : dayKey(m.at) === todayKey() }); else if (dayKey(m.at) === todayKey()) o.day = true; }); });
    J.forEach(o => { if (o.s === "open" || o.s === "doing") { doing++; if (Date.now() - o.at > LATE_MIN * 60000) late++; } else if (o.s === "done" && o.day) done++; });
    const t = (k, nm, n, cls, extra) => `<button type="button" class="chst${cls ? " " + cls : ""}${n ? "" : " zero"}" ${extra || `data-chstf="${k}"`} aria-pressed="${k === "need" ? S.needOnly : S.stf === k}"><span>${nm}</span> <b>${n}</b></button>`;
    // 2026-12-23 결정 473 = 가: 숫자 칸 8 → 5 — 커맨드 센터 위 칸에는 「답 늦음」만, 진행 중 · 확인 필요 · 오늘 완료는 채팅 거르기 칩으로(누르면 거르는 것은 그대로). 0인 칩은 고를 것이 없어 숨김
    //   이름(E4): 「기한 지남」 → 「20분 넘은 업무」 — 처리 대기의 「기한 초과」(업무 기한) · 띠의 「퇴실 시간 지남」과 다른 뜻
    const lateT = t("late", LATE_MIN + "분 넘은 업무", late, "hot");
    if (part === "kpi") return lateT;
    const c = (k, nm, n, on, at) => n || on ? `<button type="button" class="chstc${k === "need" ? " warn" : ""}" ${at} aria-pressed="${on}">${nm} <b>${n}</b></button>` : "";
    const chipsH = c("doing", "진행 중", doing, S.stf === "doing", `data-chstf="doing"`) + c("need", "확인 필요", S.need.size, S.needOnly, `data-chneed="1"`) + c("done", "오늘 완료", done, S.stf === "done", `data-chstf="done"`);
    if (part === "chips") return chipsH;
    return t("doing", "진행 중", doing, "") + t("need", "확인 필요", S.need.size, "warn", `data-chneed="1"`) + lateT + t("done", "오늘 완료", done, "ok");
  }
  function roomOf(m) {
    const mp = multiOf(m); if (mp) { const L = [...new Set((mp.list || []).map(q => q.room).filter(Boolean))]; return L.length ? L.slice(0, 3).join(" · ") + (L.length > 3 ? " …" : "") : ""; }
    const c = cleanOf(m); if (c && c.room) return c.room;
    return (m.parse && m.parse.room) || "";
  }
  const autoTxt = b => { const E = EN(), a = E && E.auto(b); return a ? esc(a.h) + `<span data-orig>${esc(a.r)}</span>` : esc(b); };   // 자동 글: 머리말만 영어, 이름 · 제목은 그대로
  // 영어 화면의 글 칸: 영어가 위(큰 글씨), 한국어 원문은 아래 작게. 아직 옮긴 것이 없으면 원문 + 작은 상태 한 줄
  function bubEn(m, E) {
    const en = E.of(m), nt = en ? "" : E.note(m);
    return en ? `<div class="chen">${bodyHtml(m, en)}</div><div class="chko" lang="ko" data-orig>${esc(m.body).replace(/\n/g, "<br>")}</div>` : `<div${/[가-힣]/.test(m.body || "") ? ' lang="ko"' : ""} data-orig>${bodyHtml(m)}</div>${nt ? `<div class="chtrs">${nt}</div>` : ""}`;
  }
  function msgHtml(m) {
    const mine = m.uid && m.uid === me();
    if (m.kind === "auto") return `<div class="chsys" data-cid="${m.id}"><span class="t">${hm(m.at)}</span>${labHtml(m)}<span data-noi18n>${autoTxt(m.body)}</span></div>`;
    if (m.deleted_at) return `<div class="chmsg${mine ? " me" : ""} del" data-cid="${m.id}"><span class="who" data-noi18n>${esc(m.name || "")}</span><div class="bub">지운 글</div><span class="meta">${hm(m.at)}</span></div>`;
    const canDel = personal() && (canDelAny() || (mine && m.kind === "user" && Date.now() - new Date(m.at).getTime() < DEL_MS));
    const E = EN(), tr = !E && m.tr && (document.documentElement.lang === "en" ? m.tr.en : m.tr.ko);
    const sel = S.sel === m.id, pinned = S.pins.has(m.id) && !pinEnded(m);
    const ment = (m.mention_uids || []).includes(me()) ? ' <span class="chat-me">나를 부름</span>' : "";
    const lab = S.embed && labOf(m), j = lab && jobOf(m), q = tailOf(m);   // 커맨드 센터: 업무 글 = 카드(종류 색 띠 · 상태 테두리). 글 위 꼬리표 · 큰 호수는 뺌(588) — 호수는 글 안에서 굵게
    const jc = lab ? ` job k-${lab[0]}${j ? (j.late ? " s-late" : j.open ? " s-open" : j.done ? " s-done" : "") : ""}` : "";
    return `<div class="chmsg${mine ? " me" : ""}${sel ? " sel" : ""}${jc}" data-cid="${m.id}">
      ${whoHtml(m, mine ? "" : ment)}
      <div class="bub" data-noi18n data-chsel="${m.id}" tabindex="0"><div class="chqr${/chdone/.test(q.st) ? " b" : ""}"><div class="chqb">${E ? bubEn(m, E) : bodyHtml(m)}</div>${q.st}</div>${photosHtml(m)}${tr && tr !== m.body ? (S.embed ? `<details class="chtr"${S.trOpen.has(m.id) ? " open" : ""}><summary data-chtr="${m.id}">번역 보기</summary><div>${esc(tr)}</div></details>` : `<div class="chtr">${esc(tr)}</div>`) : ""}${q.low}</div>
      ${mine && S.phFail.has(m.id) ? `<span class="meta"><span class="err">사진 ${S.phFail.get(m.id).filter(Boolean).length}장을 올리지 못했습니다</span> <button type="button" class="btn sm" data-chphre="${m.id}">못 올린 사진 다시 올리기</button></span>` : ""}
      <span class="meta">${pinned ? `<span class="chpin" title="${esc((S.pins.get(m.id).by_name || "") + " 님이 고정")}">${NT() ? "공지" : "중요"}</span> ` : ntcOf(m.id) ? `<span class="chpin" title="공지로 올린 글">공지</span> ` : ""}${hm(m.at)}</span>
      ${sel && NT() && (canDel || canNtc() || (canPin() && S.pins.has(m.id))) ? `<div class="chact">${canPin() && !S.pinOff && S.pins.has(m.id) ? `<button type="button" class="btn sm" data-chpin="${m.id}|0">공지에서 내리기</button>` : canNtc() && !ntcOf(m.id) && m.kind === "user" ? `<button type="button" class="btn sm" data-chntc="${m.id}">공지로 올리기</button>` : ""}${canDel ? `<button type="button" class="btn sm" data-chdel="${m.id}">이 글 지우기</button>` : ""}</div>`
      : sel && (canDel || canPin()) ? `<div class="chact">${canPin() && !S.pinOff ? (S.pins.has(m.id) ? `<button type="button" class="btn sm" data-chpin="${m.id}|0">고정 내리기</button>` : `<button type="button" class="btn sm" data-chpin="${m.id}|1">「중요」로 고정</button>`) : ""}${canDel ? `<button type="button" class="btn sm" data-chdel="${m.id}">이 글 지우기</button>` : ""}</div>` : ""}
    </div>`;
  }
  function pendHtml(p) {
    // 아직 서버에 없는 글 = 점선 카드 + "아직 안 보내짐"(보낸 글과 헷갈리지 않게). 실패 = 빨강 + [다시 보내기]
    const st = p.err ? `<span class="err">아직 안 보내짐 · ${esc(p.err)}</span> <button type="button" class="btn sm" data-chre="${esc(p.k)}">다시 보내기</button>`
      : `<span class="wait">아직 안 보내짐 · ${p.back ? "다시 보내는 중…" : "보내는 중…"}</span>`;
    const phn = p.ph && !(p.att && p.att.length) ? `<span class="wait"> · 사진 ${p.ph}장은 다시 골라야 합니다</span>` : "";
    return `<div class="chmsg me pend${p.err ? " fail" : ""}" data-pk="${esc(p.k)}"><span class="meta">${st}${phn}</span><div class="bub" data-noi18n data-orig>${esc(p.body).replace(/\n/g, "<br>")}${p.att && p.att.length ? `<div class="chphs${p.att.length > 1 ? " grid" : ""}">${p.att.slice(0, p.att.length > PH_FOLD ? PH_FOLD - 1 : PH_FOLD).map((a, i) => `<span class="chph"><img src="${esc(a.url)}" alt="보내는 사진 ${i + 1}"></span>`).join("")}${p.att.length > PH_FOLD ? `<span class="chph more">+${p.att.length - PH_FOLD + 1}</span>` : ""}</div>` : ""}</div></div>`;
  }
  // 돌려줌 = 조각 목록(조각 하나 = #chatFeed 바로 아래 칸 하나). patchFeed가 바뀐 칸만 갈아 끼운다
  function feedParts() {
    if (S.needOnly && !S.need.size) S.needOnly = false;
    // [web] 2026-12-19 결정 363 = 가(대표 원문 "권장안으로"): 커맨드 센터(embed)에서는 업무 흐름 = 사람 글만, 자동 글은 옆 「자동 기록」 칸(autoHtml). 떠 있는 창은 지금처럼 접기
    const c = chipNow(), L = S.order.map(id => S.msgs.get(id)).filter(m => (!S.embed || m.kind !== "auto") && (S.needOnly ? S.need.has(m.id) : pass(m, c) && (!S.embed || stPass(m))));
    const out = []; let lastDay = "", run = null, newOn = false;
    // [web] 2026-12-19 대표 지시(원문 "오토 자동저장된건 너무 채팅방을 가려서 차지하니 처리해주고"): 이어진 자동 글 2건 이상 = 한 줄 "자동 기록 n건 ▸"(기본 접힘, 누르면 펼침).
    //       묶음 열쇠 = 묶음 첫 글 번호 → 새 자동 글이 들어와도 같은 묶음 · 접힌 채 숫자만 늘어 화면이 튀지 않음. 글 · 거르기 · 업무 상태는 그대로(화면만)
    const flush = () => {
      if (!run) return;
      if (run.ids.length === 1) out.push(run.html);
      else {
        const on = S.autoOpen.has(run.key) || (S.focus != null && run.ids.includes(+S.focus));
        out.push(`<div class="chsysg" data-chautog="${run.key}"><button type="button" class="chsysb" data-chauto="${run.key}" aria-expanded="${on}"><span class="chlab auto">자동</span><span>자동 기록 ${run.ids.length}건</span><span class="chsysa" aria-hidden="true">${on ? "▾" : "▸"}</span><span class="t">${hm(run.last)}</span></button><div class="chsysl"${on ? "" : " hidden"}>${run.html}</div></div>`);
      }
      run = null;
    };
    if (S.more) out.push(`<button type="button" class="btn sm chold" data-chold="1">${S.busyOld ? "불러오는 중…" : "이전 글 더 보기"}</button>`);
    L.forEach(m => {
      const d = dayKey(m.at);
      if (d !== lastDay) { flush(); out.push(`<div class="chday">${dayName(d)}</div>`); lastDay = d; }
      if (m.id > S.lastRead && lastDay && !newOn && m.uid !== me() && m.kind !== "auto" && S.lastRead > 0) { flush(); newOn = true; out.push(`<div class="chnew">여기부터 새 글</div>`); }
      if (m.kind === "auto" && !m.deleted_at) { if (!run) run = { key: m.id, ids: [], html: "", last: m.at }; run.ids.push(m.id); run.html += msgHtml(m); run.last = m.at; return; }
      flush();
      out.push(msgHtml(m));
    });
    flush();
    S.pending.forEach(p => { if (!p.uid || p.uid === me()) out.push(pendHtml(p)); });
    if (!L.length && !S.pending.size) out.push(`<p class="chempty">${S.stf ? "이 상태의 업무가 없습니다. 같은 칸을 한 번 더 누르면 전체로 돌아갑니다." : c === "all" ? "아직 글이 없습니다. 아래 칸에 쓰고 [보내기]를 누르면 지점 전체가 봅니다." : "이 거르기에 맞는 글이 없습니다. [전체]를 눌러 보세요."}</p>`);
    return out;
  }
  // [web] 2026-12-28 질문 570: 새 글 하나 · 30초 상태 읽기마다 채팅 칸을 통째로 다시 만들어, 밀던 손가락 아래 글이 사라지며 끊겼다 → 글자가 달라진 칸만 바꾼다.
  //   눌러서 잠긴 단추(저장 실패 뒤 풀려야 함) · 찾은 글 표시(hit) · 직원이 고치던 칸이 있는 글은 늘 새로. 처음이거나 칸 수가 안 맞으면 통째로(true)
  let feedP = null;
  function patchFeed(f) {
    const N = feedParts(), P = feedP; feedP = N;
    if (!P || P.length !== f.children.length || !N.length) { f.innerHTML = N.join(""); if (f.children.length !== N.length) feedP = null; return true; }
    const K = [...f.children], BAD = ":disabled,input,select,textarea,.hit", stale = e => e.matches(BAD) || !!e.querySelector(BAD);
    const same = (i, j) => P[i] === N[j] && !stale(K[i]);
    const mk = L => { const t = document.createElement("template"); t.innerHTML = L.join(""); return t.content; };
    let a = 0, z = 0; const most = Math.min(P.length, N.length);
    if (P.length === N.length) { for (let i = 0; i < N.length; i++) if (!same(i, i)) K[i].replaceWith(mk([N[i]])); return false; }
    while (a < most && P[a] === N[a]) a++;
    while (z < most - a && P[P.length - 1 - z] === N[N.length - 1 - z]) z++;
    for (let i = 0; i < a; i++) if (stale(K[i])) K[i].replaceWith(mk([N[i]]));
    for (let i = 1; i <= z; i++) if (stale(K[K.length - i])) K[K.length - i].replaceWith(mk([N[N.length - i]]));
    const end = z ? f.children[P.length - z] : null; K.slice(a, P.length - z).forEach(e => e.remove());
    f.insertBefore(mk(N.slice(a, N.length - z)), end);
    return false;
  }
  // ---- 영어 화면(576): 지금 화면에 보이는 글 중 번역이 없는 것만 모아 부른다(web/chat-en.js) — 그리기 · 스크롤이 멎은 뒤 한 번. 한국어 화면은 바로 끝남
  let enT = 0;
  const enSoon = () => { if (!EN() || enT) return; enT = setTimeout(() => { enT = 0; enLook(); }, 350); };
  function enLook() {
    const E = EN(), L = []; if (!E || document.hidden) return;
    const f = S.open && $("chatFeed"), q = f && f.offsetParent ? f.querySelectorAll(".chtrs") : [];
    if (q.length) { const b = f.getBoundingClientRect(), top = Math.max(0, b.top), bot = Math.min(innerHeight, b.bottom);
      q.forEach(e => { const c = e.closest(".chmsg"), r = c.getBoundingClientRect(); if (r.bottom > top && r.top < bot) { const m = S.msgs.get(+c.dataset.cid); if (m) L.push(m); } }); }
    if (lineHost()) { const m = lineTop().m; if (m && E.need(m)) L.push(m); }
    if (L.length) E.ask(L.reverse(), got => { if (S.open) paint(); else lineSoon(); if (got.length) enSoon(); });
  }
  // ---- 「자동 기록」 칸(결정 363 = 가) — 단추를 누르면 생긴 자동 글(청소 시작 · 입실 · 불출 완료 …)만, 새것 위. 글 · 서버는 그대로(보이는 자리만)
  const auDef = () => false;   // 2026-12-19 결정 365 = 가: PC도 처음 닫힘 — [자동 기록 n] 1번으로 열고, 연 · 닫은 상태는 이 기기에 기억
  const auOn = () => { if (S.auOn == null) { let v = ""; try { v = localStorage.getItem(KEY_AUTO) || ""; } catch (e) {} S.auOn = v ? v === "on" : auDef(); } return S.auOn; };
  const autoList = () => S.order.map(id => S.msgs.get(id)).filter(m => m && m.kind === "auto" && !m.deleted_at);
  const today = () => dayKey(new Date().toISOString());
  function autoHtml() {
    const L = autoList().reverse(); let out = "", lastDay = "";
    L.slice(0, 300).forEach(m => {
      const d = dayKey(m.at); if (d !== lastDay) { out += `<div class="chday">${dayName(d)}</div>`; lastDay = d; }
      out += `<div class="chsys chau" data-cid="${m.id}"><span class="t">${hm(m.at)}</span><span data-noi18n>${autoTxt(m.body).replace(/^▶\s*/, "")}</span></div>`;
    });
    return out || `<p class="chempty">아직 자동 기록이 없습니다. 청소 시작 · 입실 · 불출 완료 같은 단추를 누르면 여기에 쌓입니다.</p>`;
  }
  function autoBtn() {
    const n = autoList().filter(m => dayKey(m.at) === today()).length, on = auOn();
    return `<button type="button" class="chautot" data-chautot="1" aria-expanded="${on}" aria-controls="chatAuto">자동 기록 <b>${n}</b><span aria-hidden="true">${on ? "▾" : "▸"}</span></button>`;
  }
  function paintAuto() {
    const pane = $("chatPane"), box = $("chatAuto"), hb = $("chatAutoBtn"); if (!pane || !box || !hb) return;
    const on = !!S.embed && auOn();
    pane.classList.toggle("au-on", on); document.body.classList.toggle("cc-auto", on);
    hb.hidden = !S.embed; hb.innerHTML = S.embed ? autoBtn() : ""; placeAuto();
    box.hidden = !on;
    if (on) { const top = box.scrollTop; box.innerHTML = `<div class="chauh">자동 기록 · 새것 위<small>단추를 누르면 여기로만 — 업무 흐름에는 끼지 않음</small></div>` + autoHtml(); box.scrollTop = top; }
    else box.innerHTML = "";
  }
  function inputHtml() {
    const sosB = G.OPS_SOS && G.OPS_SOS.btnHtml ? G.OPS_SOS.btnHtml() : "";   // [긴급] 단추(결정 486, web/sos.js) — 공용 계정도
    if (!personal()) return `<div class="chin ro">${sosB}<span>공용 계정은 읽기만 합니다. 글은 개인 계정으로 보내 주세요. <span class="sosro">사람이 위험하거나 불이 나면 [긴급].</span></span></div>`;
    return `<div id="chatAv"></div><div class="chatt" id="chatAtt" hidden></div><div class="chin">
      <div class="chpick" id="chatPick" hidden></div>
      <div class="chprev" id="chatPrev" aria-live="polite"></div>
      ${sosB}<button type="button" class="chcam" id="chatCam" aria-label="사진 찍기 · 앨범에서 고르기">${CAM}</button><input type="file" id="chatFile" accept="image/*" multiple hidden>
      <textarea id="chatIn" rows="1" maxlength="2000" placeholder="글 쓰기 · @이름" aria-label="업무 대화 글"></textarea>
      <button type="button" class="chsend" id="chatSend" aria-label="보내기">${SEND}<span>보내기</span></button>
    </div><p class="chhint">손님 연락처 · 카드 정보는 올리지 마세요.</p>`;
  }
  function paint(stick) {
    if (!S.open) return lineSoon();
    const pane = $("chatPane"); if (!pane) return;
    const f = $("chatFeed"), atEnd = stick === true || nearEnd(), prevH = f ? f.scrollHeight : 0, prevTop = f ? f.scrollTop : 0;
    const c = chipNow();
    $("chatChips").innerHTML = chips().map(x => `<button type="button" data-chchip="${x[0]}" aria-pressed="${x[0] === c && !S.needOnly && !S.stf}">${x[1]}</button>`).join("") + (S.embed && $("ccKpiChat") ? statHtml("chips") : "")
      + (S.need.size && !S.embed ? `<button type="button" class="chneedc" data-chneed="1" aria-pressed="${S.needOnly}">확인 필요 <b>${S.need.size}</b></button>` : "");
    // 결정 367 = 가: 커맨드 센터 KPI 한 줄(#ccKpiChat, js/app.js ccKpiHtml)이 있으면 상태 칸은 거기로 — 채팅 안 띠는 숨김(같은 숫자 두 번 안 보이게)
    paintTabs();
    const kc = S.embed && $("ccKpiChat"); if (kc) kc.innerHTML = statHtml("kpi");
    const sb = $("chatStat"); if (sb) { sb.hidden = !S.embed || !!kc; sb.innerHTML = S.embed && !kc ? statHtml() : ""; }
    $("chatMsg").textContent = S.msg || ""; $("chatMsg").hidden = !S.msg;
    if (S.embed && S.focus != null) { const fm = S.msgs.get(+S.focus); if (fm && fm.kind === "auto") S.auOn = true; }   // 다른 화면에서 자동 글로 오면 칸을 열고 그 줄로(기억은 안 바꿈)
    const whole = patchFeed(f);
    enSoon();
    paintAuto();
    if (S.focus != null && S.embed) { const el = $("chatAuto") && $("chatAuto").querySelector(`[data-cid="${S.focus}"]`); if (el) { el.classList.add("hit"); el.scrollIntoView({ block: "center" }); S.focus = null; return; } }
    if (S.focus != null) { const el = f.querySelector(`[data-cid="${S.focus}"]`); if (el) { el.classList.add("hit"); el.scrollIntoView({ block: "center" }); S.focus = null; return; } }
    if (atEnd) { const end = () => { if (f.scrollHeight - f.clientHeight - f.scrollTop > 1) f.scrollTop = f.scrollHeight; }; end(); if (EN()) Promise.resolve().then(end); }   // 영어 화면은 화면 사전이 글을 바꾼 뒤 길이가 달라져 한 번 더
    else if (stick === "old") f.scrollTop = f.scrollHeight - prevH + prevTop;
    else if (whole) f.scrollTop = prevTop;   // 바뀐 칸만 갈았으면 자리를 다시 쓰지 않는다(쓰면 아이폰에서 미끄러지던 화면이 멈춤)
  }
  function paintBadge() {
    lineSoon();
    const n = S.unread, t = n > 99 ? "99+" : String(n);
    document.querySelectorAll(".chbadge").forEach(b => { b.textContent = n ? t : ""; b.hidden = !n; });
    document.querySelectorAll("[data-chopen]").forEach(b => b.setAttribute("aria-label", (b.id === "chatFab" ? fabName() : "업무 대화") + (n ? ` · 안 읽은 글 ${n}개` : "")));
  }
  // [web] 2026-12-19 대표 지시(Ops 11기 전달, 원문 "메이드 우측 채팅 톡방을 커맨드센터로 표기 확실하기 해서. 구현"):
  //   룸메이드 단순 화면(#fsView.fshk)에서는 오른쪽 아래 둥근 단추 = 커맨드 센터 아이콘 + 글자 「커맨드 센터」, 열린 창 제목도 「커맨드 센터」(한 화면 한 이름 — 원칙 6).
  //   다른 화면(머리줄 [업무 대화] · 시설 단순 화면 등)의 이름은 그대로 — 바꿀지는 대표에게 따로 묻는다(Ops 11기)
  // [web] 2026-12-23 E2(재검수 — 결정 467): 떠 있던 둥근 단추가 [+ 린넨] · [✔ 입실 가능] · [오늘 가능]을 가림 → 단순 화면 맨 아래 단추 줄(.fsbar)의 한 칸으로.
  //   js/app.js가 줄을 그릴 때 OPS.chatBarBtn()을 넣는다. 이름 · 누름 1번 · 안 읽은 수는 그대로
  const maidCC = () => !!document.querySelector("#fsView.fshk");
  const fabName = () => maidCC() ? "커맨드 센터" : "업무 대화";
  OPS.chatBarBtn = hk => { if (!S.on) return ""; const nm = hk ? "커맨드 센터" : "업무 대화", n = S.unread;
    return `<button type="button" id="chatFab" class="fshelp fscc" data-chopen="1" aria-label="${nm}${n ? ` · 안 읽은 글 ${n}개` : ""}"><span class="chfi">${hk && OPS.Icons ? OPS.Icons.svg("center") : ICON}</span><span class="chft">${nm}</span><em class="chbadge"${n ? "" : " hidden"}>${n > 99 ? "99+" : n || ""}</em></button>`; };
  function ccLabel() {
    const nm = fabName();
    const p = $("chatPane"); if (p) { p.setAttribute("aria-label", nm); const h = p.querySelector(".chhead h2"); if (h && h.firstChild && h.firstChild.nodeType === 3 && h.firstChild.nodeValue !== nm) h.firstChild.nodeValue = nm; }
  }

  // ---- 열기 · 닫기 ------------------------------------------------------------
  function build() {
    if ($("chatPane")) return;
    const p = document.createElement("section");
    p.id = "chatPane"; p.className = "chatpane"; p.hidden = true; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "업무 대화");
    p.innerHTML = `<div class="chhead"><button type="button" class="chback" data-chclose="1" aria-label="닫기"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>
        <h2>업무 대화<small><i class="chlive" aria-hidden="true"></i>지점 전체 방 · 글은 1년 보관</small></h2><span id="chatAutoBtn" hidden></span></div>
      <div class="chtabrow" id="chatTabRow" hidden><div class="chtabs" id="chatTabs" role="tablist" aria-label="커맨드 센터 칸" hidden></div></div><div class="chtabp" id="chatTabP" role="tabpanel" hidden></div>
      <div class="chstat" id="chatStat" role="group" aria-label="업무 상태" hidden></div>
      <div class="chchiprow" id="chatChipRow"><div class="chchips" id="chatChips" role="group" aria-label="거르기"></div></div>
      <p class="chmsgline" id="chatMsg" role="status" hidden></p>
      <div class="chbody"><div class="chfeed" id="chatFeed" aria-live="polite"></div><aside class="chauto" id="chatAuto" aria-label="자동 기록" hidden></aside></div>
      <div id="chatInBox">${inputHtml()}</div>`;
    document.body.appendChild(p); if (OPS.Avail) OPS.Avail.refresh();
    const f = $("chatFeed");
    f.addEventListener("scroll", () => { enSoon(); if (nearEnd()) markRead(); if (f.scrollTop < 40 && S.more && !S.busyOld) loadOlder().then(() => paint("old")); }, { passive: true });
  }
  function open(focusId) {
    if (!S.ready) { S.wantOpen = focusId == null ? true : focusId; return; }
    if (!S.embed && OPS.centerGo && OPS.centerGo()) { if (focusId != null && focusId !== true) { S.focus = +focusId; paint(); } return; }   // 커맨드 센터가 있으면 그 화면으로(채팅을 따로 띄우지 않음)
    build(); ccLabel(); S.open = true; S.msg = "";
    if (focusId != null && focusId !== true) S.focus = +focusId;
    $("chatPane").hidden = false; document.body.classList.add("chat-on");
    paint(true); markRead();
    const t = $("chatIn"); if (t && matchMedia("(min-width: 900px)").matches) t.focus();
    try { history.pushState({ chat: 1 }, ""); S.pushed = true; } catch (e) {}
  }
  // 휴대폰 알림을 눌러 그 글로(2026-12-28): 앱이 이미 열려 있으면 창만 앞으로 오고 글은 열리지 않던 것. 아직 안 받은 글이면 받아 온 뒤에 연다. 거르기 · 찾기 때문에 그 글이 가려지지 않게 전체로
  async function pushOpen(id) {
    if (!S.ready) { S.wantOpen = id; return; }
    if (!S.msgs.has(id)) { try { const { data } = await OPS.SB.from("chat_msgs").select(COLS).eq("id", id).maybeSingle(); if (data) put([data]); } catch (e) {} }
    S.needOnly = false; S.stf = null; S.chip = "all"; S.ctab = "chat"; if (OPS.chatShow) OPS.chatShow();
    if (S.embed && OPS.centerGo && OPS.centerGo()) { S.focus = id; paint(); return; }
    open(id);
  }
  if ("serviceWorker" in navigator && navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", e => { const q = e.data && e.data.opsPush && new URLSearchParams(String(e.data.u || "")).get("chat"); if (q && /^\d+$/.test(q)) pushOpen(+q); });
  function close(fromPop) {
    if (!S.open || S.embed) return;   // 커맨드 센터에 붙어 있으면 닫지 않음(메뉴로 다른 화면에 가면 detach)
    S.open = false; S.sel = null;
    $("chatPane").hidden = true; document.body.classList.remove("chat-on");
    if (!fromPop && S.pushed) { S.pushed = false; try { history.back(); } catch (e) {} }
    S.pushed = false;
  }
  addEventListener("popstate", () => { if (S.open && !S.embed) close(true); });
  // 커맨드 센터(app.js ccPaint): #ccChat 안에 붙여 그 화면의 기록 흐름으로 씀. 화면을 다시 그려도 이 덩어리는 그대로(쓰던 글 · 스크롤 유지)
  function attach(host) {
    if (!S.ready || !host) return;
    if (S.open && !S.embed) close(true);
    build(); const p = $("chatPane"), first = !S.embed;
    if (p.parentNode !== host) host.appendChild(p);
    p.hidden = false; p.classList.add("embed"); S.embed = true; S.open = true;
    if (first) { paint(true); markRead(); }
  }
  function detach() {
    if (!S.embed) return;
    const p = $("chatPane"); S.embed = false; S.open = false; S.sel = null;
    if (p) { p.hidden = true; p.classList.remove("embed", "au-on"); document.body.appendChild(p); }
    document.body.classList.remove("cc-auto");
  }

  // ---- 접힌 한 줄(2026-12-24 결정 493 새 배치 ②): 채팅이 없는 「현황판 크게」 · 휴대폰 [배치도]의 도면 아래 -------------
  //   새 글 수 · 가장 급한 글 하나(확인 필요 → 없으면 마지막 글) · 글 쓰는 칸 · [펼치기]. 보내기는 위 send() 그대로(새 저장 길 없음).
  //   읽음 표시는 하지 않는다 — 한 줄만 본 것은 읽은 것이 아님. [긴급]은 채팅 칸과 같은 단추(web/sos.js, 공용 계정도). 사진 · 결과 고치기는 펼친 채팅에서
  const lineHost = () => S.line && S.line.isConnected ? S.line : null;
  const noReply = fn => { const k = S.replyTo; S.replyTo = null; try { return fn(); } finally { S.replyTo = k; } };
  const lineMent = body => { const w = new Set((body.match(/@[^\s@]+/g) || []).map(x => x.slice(1))); return S.people.filter(p => w.has(p.name)).map(p => p.user_id); };   // 고르는 창이 없어 이름이 똑같을 때만
  const bare = h => String(h || "").replace(/<button[\s\S]*?<\/button>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  function lineSent(id) { const m = S.msgs.get(id); S.lineMsg = { t: Date.now(), h: S.msg ? esc(S.msg) : "✓ 보냈습니다 " + (m ? (q => bare(q.st) || bare(q.low))(tailOf(m)) : "") }; setTimeout(lineSoon, 10100); lineSoon(); }
  function lineTop() {
    const L = S.order.slice(-60).map(i => S.msgs.get(i)).filter(m => m && m.kind === "user" && !m.deleted_at), N = L.filter(m => S.need.has(m.id) || needLine(m));
    const u = m => (m.parse && m.parse.urgent ? 1 : 0); N.sort((a, b) => u(b) - u(a) || a.id - b.id);   // 긴급 먼저, 그다음 오래 기다린 것
    return { m: N[0] || L[L.length - 1] || null, need: N.length };
  }
  function lineSoon() { if (!lineHost() || S.lineT) return; S.lineT = requestAnimationFrame(() => { S.lineT = 0; linePaint(); }); }
  function linePaint() {
    const h = lineHost(), t = h && h.querySelector(".chlt"); if (!t) return;
    const { m, need } = lineTop(), rm = m && (roomOf(m) || String((m.rooms || [])[0] || "").split("-")[1] || "");
    const H = `${ICON}<b class="chln${S.unread ? " on" : ""}">새 글 ${S.unread > 99 ? "99+" : S.unread}</b>${need ? `<em class="chlk">${m.parse && m.parse.urgent ? "긴급 · " : ""}확인 필요 ${need}</em>` : ""}${m ? `<span class="chlb" data-noi18n${enOf(m) ? "" : " data-orig"}>${rm && !String(m.body).includes(rm) ? `<b>${esc(rm)}</b> ` : ""}${esc(enOf(m) || m.body)}</span><small>${hm(m.at)}</small>` : ""}`;
    if (t._h !== H) t.innerHTML = t._h = H; t.dataset.chlgo = m ? m.id : "";
    lineTip();
  }
  function lineTip() {   // 칸 위 작은 줄: 못 보낸 글 → 쓰는 동안 미리 보기 · 안내 → 방금 보낸 결과(10초)
    const h = lineHost(), b = h && h.querySelector(".chlp"), i = $("chLineIn"); if (!b || !i) return;
    const bad = [...S.pending.values()].filter(p => p.uid === me() && p.err).pop(), v = i.value, on = v.trim() || document.activeElement === i, ok = S.lineMsg && Date.now() - S.lineMsg.t < 10000;
    const H = bad ? `<span class="err">못 보냈습니다 — ${esc(bad.err)}</span> <button type="button" class="btn sm" data-chlre="${esc(bad.k)}">다시 보내기</button>`
      : v.trim() ? noReply(() => prevLine(v)) || HINT : ok ? S.lineMsg.h : [...S.pending.values()].some(p => p.ln && p.busy) ? "보내는 중…" : on ? HINT : "";
    if (b._h !== H) b.innerHTML = b._h = H; b.hidden = !H;
  }
  const HINT = "손님 연락처 · 카드 정보는 올리지 마세요.";
  function line(host, mode) {   // host = 도면 아래 빈 칸(없으면 끔) · mode = [펼치기]가 여는 보기
    const was = S.line; S.line = host || null; if (!host || !S.on) { if (host) host.innerHTML = ""; return; }
    if (host !== was || !host.firstElementChild) {
      const sosB = G.OPS_SOS && G.OPS_SOS.btnHtml ? G.OPS_SOS.btnHtml() : "";
      host.innerHTML = `<div class="chline" role="group" aria-label="업무 대화"><button type="button" class="chlt" data-ccmode="${mode}" title="누르면 채팅을 펼쳐 이 글로"></button><div class="chlw"><div class="chlp" aria-live="polite" hidden></div>${sosB}${personal()
        ? `<input type="text" id="chLineIn" maxlength="2000" autocomplete="off" enterkeyhint="send" placeholder="바로 글 쓰기" aria-label="업무 대화 글"><button type="button" class="chsend" id="chLineSend" aria-label="보내기">${SEND}<span>보내기</span></button>` : `<span class="chlro">공용 계정은 읽기만 합니다. <span class="sosro">사람이 위험하거나 불이 나면 [긴급].</span></span>`}</div><button type="button" class="btn chlx" data-ccmode="${mode}">펼치기</button></div>`;
      const i = $("chLineIn"); if (i) i.value = S.lineTxt || "";
      refreshRefs(); refreshNeed();
    }
    linePaint(); enSoon();
  }
  function lineSend() { const i = $("chLineIn"); if (!i || !i.value.trim()) return; const v = i.value; i.value = S.lineTxt = ""; S.msg = ""; S.lineMsg = null; send(v, null, true); i.focus(); lineTip(); }
  document.addEventListener("input", e => { if (e.target.id === "chLineIn") { S.lineTxt = e.target.value; lineTip(); } });
  ["focusin", "focusout"].forEach(k => document.addEventListener(k, e => { if (e.target.id === "chLineIn") setTimeout(lineTip, 0); }));
  document.addEventListener("keydown", e => { if (e.target.id === "chLineIn" && e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); lineSend(); } });
  document.addEventListener("click", e => {   // 펼치기 자체는 app.js data-ccmode가 함 — 여기서는 그 전에(capture) 쓰던 글을 채팅 칸으로 옮기고 갈 글을 정함
    const h = lineHost(), t = e.target.closest && e.target.closest("button"); if (!h || !t || !(h.contains(t) || t.dataset.ccmode)) return;
    if (t.id === "chLineSend") return lineSend();
    if (t.dataset.chlre) { const p = S.pending.get(t.dataset.chlre); if (p) { p.err = ""; send(p.body, p.k); lineTip(); } return; }
    if (!t.dataset.ccmode || t.dataset.ccmode === "map") return;
    if ((S.lineTxt || "").trim()) { build(); const c = $("chatIn"); if (c) { c.value = (c.value.trim() ? c.value + "\n" : "") + S.lineTxt; grow(c); const pv = $("chatPrev"); if (pv) pv.innerHTML = prevLine(c.value); S.lineTxt = ""; } }
    if (t.dataset.chlgo) { S.focus = +t.dataset.chlgo; S.needOnly = false; S.stf = null; S.chip = "all"; S.ctab = "chat"; }
  }, true);

  // ---- 입력 · 누름 ------------------------------------------------------------
  function grow(t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 140) + "px"; }
  function pickPaint(t) {
    const box = $("chatPick"); if (!box || !t) return;
    const v = t.value.slice(0, t.selectionStart), m = v.match(/@([^\s@]{0,10})$/);
    if (!m) { box.hidden = true; return; }
    const q = m[1], L = S.people.filter(p => !q || p.name.includes(q)).slice(0, 6);
    if (!L.length) { box.hidden = true; return; }
    box.innerHTML = L.map(p => `<button type="button" data-chpick="${esc(p.user_id)}">@${esc(p.name)}${p.title ? ` <small>${esc(p.title)}</small>` : ""}</button>`).join("");
    box.hidden = false;
  }
  document.addEventListener("change", e => { if (e.target && e.target.id === "chatFile") { const fl = e.target.files; addFiles(fl).finally(() => { e.target.value = ""; }); } });
  document.addEventListener("input", e => { if (e.target && e.target.id === "chatIn") { grow(e.target); pickPaint(e.target); const pv = $("chatPrev"); if (pv) pv.innerHTML = prevLine(e.target.value); } });
  document.addEventListener("keydown", e => {
    if (!S.open) return;
    if (e.key === "Escape" && $("chatView") && !$("chatView").hidden) { $("chatView").hidden = true; return; }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && $("chatView") && !$("chatView").hidden) { e.preventDefault(); phViewStep(e.key === "ArrowLeft" ? -1 : 1); return; }
    if (e.key === "Escape") { if ($("chatPick") && !$("chatPick").hidden) $("chatPick").hidden = true; else close(); return; }
    if (e.target && e.target.id === "chatIn" && e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(min-width: 900px)").matches) { e.preventDefault(); send(e.target.value); }
  });
  document.addEventListener("click", e => {
    const t = e.target;
    const pl = t.closest("[data-chphload]"); if (pl) { e.stopPropagation(); phReload(pl.dataset.chphload); return; }   // 사진 못 불러옴 → [다시]
    const vs = t.closest("[data-chvstep]"); if (vs) { e.stopPropagation(); phViewStep(+vs.dataset.chvstep); return; }   // 크게 보기 ‹ ›(창은 열린 채)
    if (t.closest("#chatView")) { $("chatView").hidden = true; return; }   // 사진 크게 보기: 아무 곳이나 누르면 닫힘
    const op = t.closest("[data-chopen]"); if (op) { e.preventDefault(); open(); return; }
    if (!S.open) return;
    if (t.closest("[data-chclose]")) { close(); return; }
    if (t.closest("#chatSend")) { const i = $("chatIn"); if (i) send(i.value); return; }
    const ch = t.closest("[data-chchip]"); if (ch) { S.needOnly = false; S.stf = null; S.chip = ch.dataset.chchip; try { localStorage.setItem(KEY_CHIP, S.chip); } catch (x) {} paint(true); return; }
    const re = t.closest("[data-chre]"); if (re) { const p = S.pending.get(re.dataset.chre); if (p) { p.err = ""; send(p.body, p.k); } return; }
    const dl = t.closest("[data-chdel]"); if (dl) { del(+dl.dataset.chdel); return; }
    const nc = t.closest("[data-chntc]"); if (nc) { const m = S.msgs.get(+nc.dataset.chntc); if (m && OPS.Notices) { S.sel = null; paint(); OPS.Notices.compose(m); } return; }   // 채팅 글 → 공지(0087)
    const pn = t.closest("[data-chpin]"); if (pn) { const [id, on] = pn.dataset.chpin.split("|"); pinSet(id, on === "1", pn); return; }
    if (t.closest("[data-chold]")) { loadOlder().then(() => paint("old")); return; }
    if (t.closest("[data-chautot]")) { S.auOn = !auOn(); try { localStorage.setItem(KEY_AUTO, S.auOn ? "on" : "off"); } catch (x) {} paintAuto(); return; }   // 「자동 기록」 칸 열기 · 닫기(이 기기에 기억)
    const au = t.closest("[data-chauto]");
    if (au) {   // 자동 글 묶음 펼치기 · 접기 — 다시 그리지 않고 그 자리만(스크롤 그대로)
      const k = +au.dataset.chauto, on = au.getAttribute("aria-expanded") !== "true", l = au.nextElementSibling, a = au.querySelector(".chsysa");
      if (on) S.autoOpen.add(k); else S.autoOpen.delete(k);
      au.setAttribute("aria-expanded", String(on)); if (l) l.hidden = !on; if (a) a.textContent = on ? "▾" : "▸";
      return;
    }
    const pk = t.closest("[data-chpick]");
    if (pk) {
      const i = $("chatIn"), p = S.people.find(x => x.user_id === pk.dataset.chpick); if (!i || !p) return;
      const pos = i.selectionStart, v = i.value, b = v.slice(0, pos).replace(/@([^\s@]{0,10})$/, "@" + p.name + " ");
      i.value = b + v.slice(pos); i.setSelectionRange(b.length, b.length); i.focus(); S.mentions.add(p.user_id); $("chatPick").hidden = true; grow(i); return;
    }
    if (t.closest("#chatCam")) { const fi = $("chatFile"); if (fi) fi.click(); return; }
    const rm = t.closest("[data-chatrm]"); if (rm) { const a = S.att.splice(+rm.dataset.chatrm, 1)[0]; if (a) URL.revokeObjectURL(a.url); paintAtt(); return; }
    const pr = t.closest("[data-chphre]"); if (pr) { e.stopPropagation(); phRetry(+pr.dataset.chphre, pr); return; }
    const ph = t.closest("[data-chph]"); if (ph) { e.stopPropagation(); viewPhoto(ph.dataset.chph, ph.dataset.chphm); return; }
    const pm = t.closest("[data-chphmore]"); if (pm) { e.stopPropagation(); S.phOpen.add(+pm.dataset.chphmore); paint(); return; }   // "+n" → 이 글 사진 모두
    const lf = t.closest("[data-chleft]"); if (lf) { e.stopPropagation(); fixLeft(lf.dataset.chleft, lf); return; }
    const fx = t.closest("[data-chfix]"); if (fx) { e.stopPropagation(); fixNeed(fx.dataset.chfix, fx); return; }
    const nd = t.closest("[data-chneed]"); if (nd) { S.needOnly = !S.needOnly; if (S.needOnly) S.stf = null; paint(true); return; }
    const tb = t.closest("[data-chtab]"); if (tb) { S.ctab = tb.dataset.chtab; paintTabs(); return; }   // 결정 367 = 가: 커맨드 센터 채팅 탭
    const sf = t.closest("[data-chstf]"); if (sf) { const k = sf.dataset.chstf; S.stf = S.stf === k ? null : k; S.needOnly = false; paint(true); return; }   // 상태 띠 칸 1번 = 그 업무만, 다시 누르면 전체
    const cu = t.closest("[data-chcundo]"); if (cu) { e.stopPropagation(); cleanUndo(cu.dataset.chcundo, cu); return; }
    const cpu = t.closest("[data-chcput]"); if (cpu) { e.stopPropagation(); cleanPut(cpu.dataset.chcput, cpu); return; }
    const sk = t.closest("[data-chsok],[data-chsundo],[data-chsnot],[data-chsbld],[data-chssave],[data-chsfix],[data-chsreply]");   // [web] 2026-12-21 재고(0092)
    if (sk) { e.stopPropagation(); const d = sk.dataset;
      if (d.chsfix != null) { S.stkEdit = d.chsfix ? +d.chsfix : null; paint(); return; }
      if (d.chsreply != null) { S.replyTo = d.chsreply ? +d.chsreply : null; const ti = $("chatIn"), pv = $("chatPrev"); if (pv) pv.innerHTML = prevLine(ti ? ti.value : "") || replyHead(); if (ti && S.replyTo) ti.focus(); return; }
      stockAct(d.chsok ? "ok" : d.chsundo ? "undo" : d.chsnot ? "not" : d.chsbld ? "bld" : "save", d.chsok || d.chsundo || d.chsnot || d.chsbld || d.chssave, sk); return; }
    const du = t.closest("[data-chdundo]"); if (du) { e.stopPropagation(); doneUndo(du.dataset.chdundo, du); return; }
    const dn = t.closest("[data-chdone]"); if (dn) { e.stopPropagation(); doneClick(dn.dataset.chdone, dn); return; }
    const cl = t.closest("[data-chcxl]"); if (cl) { e.stopPropagation(); cancelAsked(cl.dataset.chcxl, cl); return; }
    const cx = t.closest("[data-chcx]"); if (cx) { e.stopPropagation(); cancelItem(cx.dataset.chcx, cx); return; }   // 여러 건의 그 건 취소(350)
    const qk = t.closest("[data-chqok]"); if (qk) { e.stopPropagation(); qtyOk(qk.dataset.chqok, qk); return; }
    const mk = t.closest("[data-chmk]"); if (mk) { e.stopPropagation(); remakeItem(mk.dataset.chmk, mk); return; }
    const bl = t.closest("[data-chbld]"); if (bl) { e.stopPropagation(); pickBld(bl.dataset.chbld, bl); return; }
    const tro = t.closest("[data-chtr]"); if (tro) { e.preventDefault(); const id = +tro.dataset.chtr; if (S.trOpen.has(id)) S.trOpen.delete(id); else S.trOpen.add(id); paint(); return; }   // 결정 366: 번역 접기 — 글 고르기(아래)와 섞이지 않게 먼저
    if (t.closest(".chsedit")) return;   // 재고 고치는 칸을 눌러 글이 접히지 않게
    const s = t.closest("[data-chsel]"); if (s) { const id = +s.dataset.chsel; S.sel = S.sel === id ? null : id; S.msg = ""; paint(); return; }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { catchUp(); markRead(); } });
  addEventListener("online", catchUp);
  // 아직 안 보내진 글이 있으면 닫기 · 새로 불러오기 전에 브라우저가 한 번 묻는다(글은 이 기기에 남아 다음에 다시 보냄). 잠금으로 나갈 때는 묻지 않음(OPS_LEAVING)
  addEventListener("beforeunload", e => { if (G.OPS_LEAVING || ![...S.pending.values()].some(p => p.uid === me())) return; e.preventDefault(); e.returnValue = ""; });
  addEventListener("ops:notices", () => { if (S.open) paint(); });   // 공지(0087)가 바뀌면 글의 「공지」 꼬리표 · [공지로 올리기] 다시

  // ---- 붙이기 ----------------------------------------------------------------
  function placeButtons() {
    if (!S.on) return;
    const top = document.querySelector(".top"), fd = $("findBtn");
    if (top && !$("chatBtn")) {
      const b = document.createElement("button"); b.type = "button"; b.id = "chatBtn"; b.className = "tgl chatbtn"; b.dataset.chopen = "1";
      b.innerHTML = `${ICON}<span>업무 대화</span><em class="chbadge" hidden></em>`;
      top.insertBefore(b, fd && fd.parentNode === top ? fd : null);
    }
    ccLabel(); paintBadge();
  }
  async function mount() {
    const a = A();
    if (!a || !OPS.SB || S.on || S.off) return;
    try {
      await loadLatest();
    } catch (e) { if (missing(e)) { S.off = true; return; } setTimeout(() => { S.on = false; mount(); }, 30000); return; }
    S.on = true;
    try { await loadRead(); } catch (e) {}
    countUnread();
    S.ready = true;
    subscribe(); placeButtons(); loadPeople(); loadPins();
    unsentRestore();   // 지난번에 못 보낸 글(이 계정 것만) — 되살려 1번 다시 보냄
    if (CD()) { CD().loadRooms(); CD().loadDict(); if (CD().loadStockItems) CD().loadStockItems(); refreshRefs(); refreshNeed(); setInterval(() => { if (document.hidden) return; if (S.open || lineHost()) { refreshRefs(); refreshNeed(); } else if (S.pins.size) refreshRefs(); }, 30000); }   // 해석 재료 · 기록 상태(다른 화면에서 끝내면 30초 안에 ✓)
    setInterval(placeButtons, 5000);   // 머리줄을 다시 그리는 화면에서도 단추 자리 지키기
    const q = new URLSearchParams(location.search).get("chat");
    try { dispatchEvent(new Event("ops-chat-on")); } catch (e) {}   // app.js: 메뉴에 커맨드 센터 · 첫 화면
    if (S.wantOpen || q) open(q && /^\d+$/.test(q) ? +q : S.wantOpen);
  }
  OPS.ChatPins = { list: pinList, open: pinOpen, set: pinSet, reload: loadPins };
  OPS.Chat = { mount, open, close, attach, detach, line, tab: k => { S.ctab = k || "chat"; paintTabs(); },   // 2026-12-21 리허설 R4: 다른 화면에서 「오늘 업무」 탭으로 바로(불출 대기 칩)
    repaint: () => paint(), docs, all: on => { S.all = !!on; paint(); }, /* 시험용: 모든 글을 「자세히」로 */ tabs: () => { if (S.open) paintTabs(); },
    kpi: part => (S.on && S.embed ? statHtml(part || "kpi") : ""), refresh: () => Promise.all([refreshRefs(), refreshNeed()]), state: () => ({ on: S.on, off: S.off, unread: S.unread, n: S.msgs.size, open: S.open, embed: !!S.embed }) };
  G.OPS_CHAT = { mount };
})(window);
