/* [web] 2026-12-28 업무 채팅 영어(대표 지시 576, 원문 "그 혹시 채팅방은 영어로 구현되게 가능한가 ?" · "지금 안뜨는데 영어로" — 결정 294 = 라 ③의 결함 고침)
   화면 언어가 영어인 사람에게 직원이 쓴 한국어 글을 영어로 먼저 보인다. 한국어 화면은 아무것도 하지 않는다.
   순서: ① 서버에 저장된 번역(chat_msgs.tr.en) ② 이 파일의 사전(흔한 말 · 불출 · 정비 시간 — AI 안 부름) ③ 화면에 실제로 보이는 글만 서버 함수 chat-ai translate로(최대 10개씩, 한 번에 하나)
   - 새 함수는 결과를 글에 저장한다(다른 사람은 다시 부르지 않음). 옛 함수면 글 하나씩 부르고 이 화면 메모리에만 기억(기기 저장 없음 — 새로고침하면 사라짐)
   - 실패 · 상한이면 원문 그대로 + "Translation later", 잠시 쉬었다가 보이는 글부터 다시
   - 사전은 글 전체가 정해진 꼴일 때만 옮긴다(일부만 맞으면 옮기지 않음 — 틀린 뜻보다 AI가 낫다) */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const KO = /[가-힣]/, MAX = 10, CHARS = 3000, LONG = 1000;
  const on = () => typeof document !== "undefined" && document.documentElement.lang === "en";

  // ---- 사전: 글 전체가 이 말일 때 ----------------------------------------------
  const SAY = {
    "네": "Yes", "넵": "Yes", "넹": "Yes", "예": "Yes", "아니요": "No", "아니오": "No", "알겠습니다": "Understood", "알겠어요": "Understood", "확인": "OK", "확인했습니다": "OK, noted", "확인했어요": "OK, noted", "확인하겠습니다": "I will check", "확인 부탁드립니다": "Please check", "확인 부탁드려요": "Please check", "확인해 주세요": "Please check",
    "확인 가능합니다": "Yes, it can be checked", "가능합니다": "Yes, possible", "가능해요": "Yes, possible", "불가능합니다": "Not possible", "감사합니다": "Thank you", "감사해요": "Thank you", "고맙습니다": "Thank you", "네 감사합니다": "Yes, thank you", "넵 감사합니다": "Yes, thank you", "네 알겠습니다": "Yes, understood", "넵 알겠습니다": "Yes, understood", "네 확인했습니다": "Yes, noted", "넵 확인했습니다": "Yes, noted",
    "수고하세요": "Thanks for your work", "수고하셨습니다": "Thank you for your work", "수고 많으셨습니다": "Thank you for your work", "안녕하세요": "Hello", "좋아요": "Good", "좋습니다": "Good", "죄송합니다": "Sorry", "완료": "Done", "완료했습니다": "Done", "완료했어요": "Done", "완료되었습니다": "Done", "완료됐습니다": "Done", "처리했습니다": "Done", "전달했습니다": "Delivered", "전달 완료": "Delivered",
    "지금 갑니다": "On my way", "지금 가겠습니다": "On my way", "올라가겠습니다": "I am going up now", "잠시만요": "One moment", "잠시만 기다려 주세요": "Please wait a moment", "퇴근하겠습니다": "I am leaving for the day", "출근했습니다": "I am at work"
  };
  // 호수 뒤에 올 때만(글 전체 = 호수 + 이 말)
  const ROOM_SAY = { "퇴실": "check-out", "퇴실 완료": "guest checked out", "퇴실했습니다": "guest checked out", "퇴실했어요": "guest checked out", "퇴실하셨습니다": "guest checked out", "퇴실 확인": "check-out confirmed", "퇴실 확인했습니다": "check-out confirmed", "입실": "check-in", "입실 완료": "guest checked in", "입실했습니다": "guest checked in", "입실하셨습니다": "guest checked in",
    "청소 완료": "cleaning done", "청소 완료했습니다": "cleaning done", "청소 끝": "cleaning done", "청소 끝났습니다": "cleaning done", "정비 완료": "cleaning done", "정비 완료했습니다": "cleaning done", "인스펙 완료": "inspection done", "입실 가능": "ready for check-in", "입실 가능합니다": "ready for check-in", "완료": "done", "완료했습니다": "done", "완료했어요": "done", "전달 완료": "delivered", "전달했습니다": "delivered", "확인했습니다": "checked",
    "청소 부탁드립니다": "please clean", "청소 부탁드려요": "please clean", "정비 부탁드립니다": "please clean", "정비 부탁드려요": "please clean", "확인 부탁드립니다": "please check", "확인 부탁드려요": "please check", "확인해 주세요": "please check", "재실": "guest in house" };
  const ITEMS = [["바스 ?타월|바스 ?수건|바스|큰 ?수건", "bath towel", 1], ["페이스 ?타월|페이스 ?수건|페이스|작은 ?수건", "face towel", 1], ["수건|타월", "towel", 1], ["생수", "water", 0], ["롤 ?휴지|휴지|화장지", "toilet paper", 0], ["각 ?티슈|티슈", "tissue box", 2], ["베개", "pillow", 1], ["이불", "duvet", 1], ["토퍼 ?세트|침구 ?세트", "bedding set", 1], ["토퍼", "topper", 1], ["세제", "detergent", 0], ["쓰레기 ?봉투", "trash bag", 1], ["옷걸이", "hanger", 1], ["스팀 ?다리미|다리미", "steam iron", 1], ["발 ?매트", "bath mat", 1], ["발향기", "scent diffuser", 1]];
  const NUM = { "하나": 1, "한": 1, "둘": 2, "두": 2, "셋": 3, "세": 3, "넷": 4, "네": 4 };
  const ROOM = "(?:(본관|신관) ?)?(\\d{3,4}) ?(?:호실|호)?", BLD = { "본관": "Main ", "신관": "New wing " };
  const ASK = "(?: ?(?:좀 ?)?(?:부탁(?:드립니다|드려요|합니다|해요|드릴게요)?|(?:가져다|갖다|전달|전달해)? ?주세요|요청(?:드립니다|합니다|드려요)?|필요(?:합니다|해요|하십니다|하시대요)?))?";
  const IT = "(" + ITEMS.map(x => x[0]).join("|") + ")(?: ?(?:(\\d{1,3})|(하나|한|둘|두|셋|세|넷|네)) ?(?:개|장|병|롤|세트|셋트|박스|통)?)?";
  const R_ROOM = new RegExp("^" + ROOM + "[ ,:·-]*(.*)$"), R_IT = new RegExp("^" + IT + "(?=$|[ ,·+&/]|부탁|주세요|요청|필요|이랑|하고|과|와|랑)"), R_ASK = new RegExp("^" + ASK + "$"), R_JOIN = /^ ?(?:[,·+&/]|이랑|하고|랑|과|와|및)? ?/;
  const R_CLEAN = new RegExp("^(\\d{1,2})(?::(\\d\\d))? ?(?:시)? ?[~\\-–] ?(\\d{1,2})(?::(\\d\\d))? ?(?:시)? ?(?:사이)?(?:에)? ?(?:재실 ?)?(?:정비|청소)" + ASK + "$");
  const hhmm = (h, m) => h + (m ? ":" + m : "");
  function items(t) {   // "생수 2병, 수건..." — 남는 말이 하나라도 있으면 null
    const out = []; let r = t, k = 0;
    while (r && k++ < 8) {
      const m = r.match(R_IT); if (!m) break;
      const it = ITEMS.find(x => new RegExp("^(?:" + x[0] + ")$").test(m[1])), n = m[2] ? +m[2] : m[3] ? NUM[m[3]] : 0;
      out.push(!n ? it[1] : !it[2] ? it[1] + " × " + n : n + " " + it[1] + (n > 1 ? it[2] === 2 ? "es" : "s" : "")); r = r.slice(m[0].length);
      if (R_ASK.test(r)) return { t: out.join(", "), ask: !!r.trim() };
      const j = r.match(R_JOIN); if (!j || !j[0]) return null; r = r.slice(j[0].length);
    }
    return null;
  }
  const norm = s => String(s || "").replace(/\s+/g, " ").replace(/[\s.!~^ㅎㅋㅠㅜ]+$/g, "").trim();
  function quick(body) {
    const pm = /^📷 사진 (\d+)장$/.exec(String(body || "").trim()); if (pm) return "📷 " + pm[1] + (pm[1] === "1" ? " photo" : " photos");
    if (/[?？]/.test(body) || String(body).length > 120) return "";
    const t = norm(body); if (!t) return ""; if (SAY[t]) return SAY[t];
    const m = t.match(R_ROOM); if (!m || !m[3]) return "";
    const who = (BLD[m[1]] || "") + m[2] + ": ", r = m[3];
    if (ROOM_SAY[r]) return who + ROOM_SAY[r];
    const c = r.match(R_CLEAN); if (c && +c[1] < 25 && +c[3] < 25) return who + "please clean between " + hhmm(c[1], c[2]) + " and " + hhmm(c[3], c[4]);
    const i = items(r); return i ? who + i.t + (i.ask ? ", please" : "") : "";
  }

  // ---- 자동 글(DB 규칙 0075 · 0079 · 0107이 만든 글) — 머리말만 옮기고 사람 이름 · 업무 제목은 그대로 --------------------------
  const HEAD = [["✓ 청소 끝 · 인스펙 대기", "✓ Cleaned · to inspect"], ["✓ 인스펙 완료 · 입실 가능", "✓ Inspected · ready"], ["▶ 청소 시작", "▶ Cleaning started"], ["✓ 청소 완료", "✓ Cleaning done"], ["↗ 퇴실 확인", "↗ Checked out"], ["↘ 입실", "↘ Checked in"], ["⚠ 손님 아직 있음", "⚠ Guest still inside"], ["⏱ 레이트", "⏱ Late check-out"], ["↻ 연장", "↻ Extended"], ["✕ 노쇼", "✕ No-show"], ["더티룸 표시", "Marked as dirty room"], ["재실 청소 요청", "Stay-over cleaning requested"], ["↩ 취소", "↩ Cancelled"], ["불출 요청", "Supplies requested"], ["불출", "Supplies updated"], ["업무 생김", "New task"], ["✓ 업무 완료", "✓ Task done"], ["업무 보류 · 취소", "Task on hold or cancelled"], ["분실물 발견", "Lost item found"], ["인수인계 보냄", "Handover sent"], ["↩ 되돌림", "↩ Undone"]];
  function auto(body) {   // → { h: 옮긴 머리(+ n실), r: 나머지(이름 · 제목 — 원문) } 또는 null(모르는 머리)
    const s = String(body || ""), h = HEAD.find(x => s === x[0] || s.startsWith(x[0] + " ")); if (!h) return null;
    const r = s.slice(h[0].length), n = r.match(/^ (\d+)(실|건)/);
    return { h: h[1] + (n ? " · " + n[1] + (n[2] === "실" ? " rooms" : "") : ""), r: n ? r.slice(n[0].length) : r };
  }

  // ---- 글 하나의 영어 ------------------------------------------------------------
  const M = new Map();     // 글 번호 → { b: 본문, en } — 사전 · 옛 함수의 결과(이 화면 메모리만)
  const BAD = new Map();   // 글 번호 → 본문: 다시 물어도 소용없는 글(서버가 못 옮긴다고 답함)
  const stored = m => m && m.tr && typeof m.tr.en === "string" ? m.tr.en.trim() : "";
  // 보일 영어("" = 없음). 영어로 쓴 글은 "" — 그대로 보임
  function of(m) {
    if (!m || m.deleted_at || !m.body) return "";
    const ko = KO.test(m.body), t = stored(m);
    if (t) return t !== m.body && (ko || (m.lang && m.lang !== "en")) ? t : "";
    if (!ko) return "";
    let c = M.get(m.id);
    if (!c || c.b !== m.body) { c = { b: m.body, en: quick(m.body) }; if (M.size > 2000) M.clear(); M.set(m.id, c); }
    return c.en;
  }
  const can = () => { const a = OPS.Auth; return !!(a && a.kind === "personal" && OPS.SB && OPS.SB.functions); };
  const need = m => !!m && m.kind === "user" && typeof m.id === "number" && !m.deleted_at && !!m.body && KO.test(m.body) && !of(m);
  const T = { busy: false, until: 0, old: false, t: 0, wait: new Set() };
  // 글 아래 작은 상태(한국어 — 화면 사전이 옮긴다)
  const note = m => !need(m) ? "" : T.wait.has(m.id) ? "번역하는 중…" : "번역은 잠시 뒤에 나옵니다";
  const REST = { rate_user: 60e3, rate: 60e3, timeout: 30e3, net: 60e3, limit: 30 * 60e3, off: 30 * 60e3, nolimit: 10 * 60e3, key: 30 * 60e3, perm: 60 * 60e3 };
  async function call(L) {
    const f = L[0], branch = OPS.ChatData && OPS.ChatData.branch ? await OPS.ChatData.branch() : "SEOCHO";
    // text · msgId = 옛 함수도 알아듣는 꼴(첫 글만 옮김), items = 새 함수
    const { data, error } = await OPS.SB.functions.invoke("chat-ai", { body: { act: "translate", branch, to: "en", msgId: String(f.id), text: f.body, items: L.map(m => ({ msgId: String(m.id), text: m.body })) } });
    if (error) { const st = error.context && error.context.status; return { ok: false, code: st === 401 || st === 403 ? "perm" : "net" }; }
    return data || { ok: false, code: "net" };
  }
  // 지금 보이는 글(list) 중 번역이 없는 것만 부른다. done(바뀐 글 번호) = 다시 그리기
  async function ask(list, done) {
    if (!on() || !can() || T.busy || Date.now() < T.until) return;
    const L = []; let n = 0;
    for (const m of list) { if (L.length >= (T.old ? 1 : MAX)) break; if (!need(m) || BAD.get(m.id) === m.body || m.body.length > (T.old ? LONG : 2000)) continue; if (L.length && n + m.body.length > CHARS) break; L.push(m); n += m.body.length; }
    if (!L.length) return;
    T.busy = true; L.forEach(m => T.wait.add(m.id)); done([]);
    let r; try { r = await call(L); } catch (e) { r = { ok: false, code: "net" }; }
    const got = [];
    if (r && r.ok) {
      if (Array.isArray(r.list)) { const by = new Map(r.list.map(x => [String(x.msgId), x])); L.forEach(m => { const x = by.get(String(m.id)); if (x && x.en) { M.set(m.id, { b: m.body, en: String(x.en) }); got.push(m.id); } else if (!x || x.code !== "wait") BAD.set(m.id, m.body); }); }
      else { T.old = L.length > 1 || T.old; const m = L[0]; if (r.text) { M.set(m.id, { b: m.body, en: String(r.text) }); got.push(m.id); } else BAD.set(m.id, m.body); }
    } else { const c = String(r && r.code || "net"); if (c === "skip") BAD.set(L[0].id, L[0].body), T.old = true; else T.until = Date.now() + (REST[c] || 2 * 60e3); }
    T.busy = false; L.forEach(m => T.wait.delete(m.id)); done(got);
  }
  OPS.ChatEn = { on, of, quick, auto, need, note, ask, state: () => ({ busy: T.busy, until: T.until, old: T.old, wait: T.wait.size }), _reset: () => { M.clear(); BAD.clear(); Object.assign(T, { busy: false, until: 0, old: false }); T.wait.clear(); } };
  if (typeof module !== "undefined" && module.exports) module.exports = OPS.ChatEn;
})(typeof window !== "undefined" ? window : globalThis);
