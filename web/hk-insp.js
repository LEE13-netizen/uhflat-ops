/* [web] 2026-12-09 인스펙(룸메이드 청소 인스펙션) — 설계: docs/객실점검-인스펙션-설계메모.md
   근거(CLAUDE.md 2026-12-09): 136 = 나(매 청소 전 항목을 하나씩) · 137 = 나(정기 점검 없음) · 140 = 가(화면만 먼저, DB 변경 없음)
     · 141 = 가(재실 때 못 보는 항목 = 기준표 「퇴실만」) · 142 = 가(인스펙 안 된 방 7일) · 145 = 가(이름 「인스펙」 — 143을 바꿈) · 144(문제 취소 시간 제한 없음)
   2026-12-28 대표 결정 577(136을 이만큼 바꿈): 항목은 모두 펼쳐 보이고 문제만 X → 목록 맨 아래 [전체 이상 없음] / [나머지 이상 없음] 1번이 안 누른 항목을 O로 채워 저장. 처음부터 O로 채워 두지 않는다
   이 파일 = 새 기능만(app.js 안쪽 값은 인자로 받는다). DOM · 저장을 만지지 않는 계산 + 그리기(HTML 글자)뿐이다.
   저장 자리(모두 이미 있는 모음 — 0039 감사 기록 등록됨)
     · 항목 기준표 = linenCfg 모음의 문서 "insp"(저장 = OWNER + 키핑 부서장, 서버 규칙 0031이 모음 전체를 막는다)
     · 점검 결과   = 청소 기록(roomSvc) 문서의 insp 칸. 항목은 id로만 남긴다(글은 기준표에)
   항목 글은 서버(기준표 문서)에만 있다 — 저장소 · 시험 자료에는 가짜 항목만 쓴다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const DOC = "insp", DAYS = 7, MAX_ITEMS = 80, MAX_ZONES = 20, T_MAX = 60, SUB_MAX = 80, NOTE_MAX = 80;
  const FAST_MS = 500, FAST_MIN = 5;   // 너무 빠른 인스펙: 항목당 0.5초 미만(항목 5개 이상일 때만 본다)
  const TO = ["fm", "hk", "lost", "note"];   // 문제일 때 가는 곳: 시설(수리 업무) · 키핑(기록만) · 분실물(등록) · 글 적기(기타 특이 사항)
  const TO_NAME = { fm: "시설", hk: "키핑", lost: "분실물", note: "글 적기" };
  const WHEN = ["all", "out", "pre"];        // 모든 청소 · 퇴실만 · 퇴실 청소 시작 때
  const WHEN_NAME = { all: "모든 청소", out: "퇴실만", pre: "퇴실 · 청소 시작 때" };
  const CATS = ["전기/조명", "수도/배관", "냉방/난방", "전자기기/IT", "기타"];   // OPS.DEFAULT_CATEGORIES · [문제 알리기] 그림과 같은 값
  const ZONES = ["현관", "화장실", "세탁 · 서랍", "조명", "베란다 · 침실", "부엌", "가구 · 거실", "TV · 난방", "벽 · 바닥", "기타"];   // 붙여 넣은 뒤 고르는 구역 이름(고칠 수 있음)
  const KINDS = ["out", "stay", "only"];     // 퇴실 청소 · 재실 청소 · 청소 없이 점검만
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
  const isYmd = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
  const dayNo = ymd => { const p = String(ymd).split("-").map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); };
  const idOk = v => /^[a-z][a-z0-9]{0,11}$/.test(String(v || ""));

  // ---------- 기준표 ----------
  // 문서 → 안전한 모양. 모르는 값은 버리지 않고 기본으로 돌린다(to가 비면 "미정" — 저장 전에 부서장이 골라야 한다)
  function norm(doc) {
    const d = doc && typeof doc === "object" ? doc : {}, zs = [], zid = new Set(), items = [], iid = new Set();
    (Array.isArray(d.zones) ? d.zones : []).slice(0, MAX_ZONES).forEach(z => { if (z && idOk(z.id) && !zid.has(z.id) && str(z.name, 20)) { zid.add(z.id); zs.push({ id: z.id, name: str(z.name, 20) }); } });
    (Array.isArray(d.items) ? d.items : []).slice(0, MAX_ITEMS * 2).forEach(x => {
      if (!x || !idOk(x.id) || iid.has(x.id) || !str(x.t, T_MAX)) return;
      iid.add(x.id);
      const to = TO.includes(x.to) ? x.to : "";
      items.push({ id: x.id, z: zid.has(x.z) ? x.z : "", t: str(x.t, T_MAX), sub: str(x.sub, SUB_MAX), en: str(x.en, T_MAX), to, cat: to === "fm" && CATS.includes(x.cat) ? x.cat : to === "fm" ? "기타" : "",
        when: WHEN.includes(x.when) ? x.when : "all", off: !!x.off });
      if (x.must === true) items[items.length - 1].must = true;   // 결정 580 · 581: 필수 항목(직접 O · X). 칸이 없으면 일반 — 일반 항목에는 칸을 만들지 않는다
    });
    const days = Math.max(1, Math.min(60, parseInt(d.days, 10) || DAYS));
    return { on: !!d.on, since: isYmd(d.since) ? d.since : "", days, v: Math.max(0, parseInt(d.v, 10) || 0), seq: Math.max(0, parseInt(d.seq, 10) || 0), guide: str(d.guide, 120), zones: zs, items };
  }
  const live = cfg => cfg.items.filter(x => !x.off);
  // 저장해도 되는가: 쓰는 항목이 1개 이상이고, 모든 항목에 구역 · 가는 곳이 정해져 있어야 한다(실수는 구조로 막는다)
  function check(cfg) {
    const L = live(cfg), noTo = L.filter(x => !x.to).length, noZ = L.filter(x => !x.z).length;
    return { n: L.length, noTo, noZ, ok: L.length > 0 && !noTo && !noZ, why: !L.length ? "항목이 없습니다" : noZ ? `구역을 정하지 않은 항목 ${noZ}개` : noTo ? `문제일 때 가는 곳을 정하지 않은 항목 ${noTo}개` : "" };
  }
  // 룸메이드 화면에 점검이 뜨는가
  const ready = cfg => !!(cfg && cfg.on && check(cfg).ok);

  // 낱말로 "가는 곳 · 분류"를 미리 채운다(부서장이 확인). 모르면 미정("")
  const GUESS = [
    [/분실|두고\s*간|손님\s*물건|투숙객\s*물건|유실/, "lost", ""],
    [/기타.*특이|특이\s*사항/, "note", ""],
    [/전등|조명|전구|스위치|콘센트|누전|차단기|센서등/, "fm", "전기/조명"],
    [/수전|수도|배수|하수|변기|샤워|세면|누수|수압|온수|막힘|역류|물\s*빠짐/, "fm", "수도/배관"],
    [/에어컨|냉방|난방|보일러|온도\s*조절|환풍|환기/, "fm", "냉방/난방"],
    [/TV|티비|리모컨|와이파이|wifi|인터넷|인덕션|냉장고|세탁기|건조기|전자레인지|드라이기|전기\s*포트|도어락|인터폰/i, "fm", "전자기기/IT"],
    [/파손|고장|깨짐|찢|흔들|삐걱|벽지|바닥|장판|타일|실리콘|곰팡이|문짝|손잡이|경첩|창문|방충망|블라인드|커튼|가구|침대\s*프레임|서랍|옷장/, "fm", "기타"],
    [/청소|먼지|얼룩|머리카락|냄새|쓰레기|물기|비품|어메니티|수건|침구|린넨|시트|베개|휴지|세제|정리|정돈|채움|비치/, "hk", ""]
  ];
  function guess(t) { const g = GUESS.find(v => v[0].test(String(t || ""))); return g ? { to: g[1], cat: g[2] } : { to: "", cat: "" }; }

  // 붙여넣기 → 항목 후보. 한 줄 = 한 항목. 엑셀 표를 통째로 붙여도 되게: 번호 · 빈 칸 · O/X 표시 · 머리 줄 · 오른쪽에 한 번 더 있는 같은 표를 걸러 낸다
  //   글 끝 괄호는 작은 글(sub)로 나누고, 괄호 안에 "청소 전"이 있으면 「퇴실 · 청소 시작 때」로 미리 고른다
  const HEAD = /^(번호|no\.?|점검\s*내역|점검\s*\(?o\)?|점검|특이\s*사항|확인\s*날짜|호수|점검자|청소\s*전\s*[·/,]?\s*후?)$/i;
  // 엑셀 · 구글 시트에서 복사한 글(TSV): 줄바꿈이 든 칸은 "…"로 감싸 여러 줄에 걸친다 → 그 칸은 한 칸으로 읽는다(2026-12-13: 실제 인스펙션 리스트 33항목이 46개로 쪼개지던 것)
  function tsvRows(text) {
    const s = String(text || "").replace(/\r\n?/g, "\n"), rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"' && cell === "") { q = true; continue; }
      if (ch === "\t") { row.push(cell); cell = ""; continue; }
      if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; continue; }
      cell += ch;
    }
    row.push(cell); rows.push(row);
    return rows;
  }
  function parsePaste(text) {
    const out = [], seen = new Set(), rows = tsvRows(text);
    // 번호 붙은 표(인쇄용 점검표)를 통째로 붙인 경우: 번호 칸이 있는 줄만 항목으로 본다(맨 위 안내 문장 · "확인날짜 / 몇호 / 점검자" 양식 줄은 빼기)
    const numbered = r => { const i = r.findIndex(c => String(c).trim()); return i >= 0 && /^\d{1,2}[.)]?$/.test(String(r[i]).trim()) && r.slice(i + 1).some(c => String(c).trim() && !/^[\d.)\s]+$/.test(String(c).trim())); };
    const onlyNum = rows.filter(numbered).length >= 3;
    rows.filter(r => !onlyNum || numbered(r)).forEach(cells => {
      const cell = cells.map(c => c.replace(/\s+/g, " ").trim()).find(c => c && !/^[\d.)\s]+$/.test(c) && !/^[oOxX○×✓✔]$/.test(c) && !HEAD.test(c));
      if (!cell || out.length >= MAX_ITEMS) return;
      let t = cell.replace(/^\s*(?:\d{1,2}\s*[.)]|[①-⑳])\s*/, ""), sub = "";
      const m = t.match(/^(.*?)\s*[(（]([^()（）]*)[)）]\s*$/);
      if (m && m[1].trim()) { t = m[1]; sub = m[2]; }
      t = str(t, T_MAX); sub = str(sub, SUB_MAX);
      const key = t.replace(/\s/g, "");
      if (!t || seen.has(key)) return;
      seen.add(key);
      const g = guess(t);   // 괄호 안 설명은 보지 않는다("청소 전일 때만" 같은 조건 글이 키핑 낱말로 잘못 읽힌다)
      out.push({ t, sub, to: g.to, cat: g.cat, when: /청소\s*전/.test(sub) ? "pre" : "all" });
    });
    return out;
  }
  // 후보를 기준표에 더한다(이미 있는 글은 건너뜀). 새 항목은 구역 없이 들어간다 — 부서장이 "여기부터 ○○ 구역"으로 정한다
  function addItems(cfg, cands) {
    const c = norm(cfg), have = new Set(c.items.map(x => x.t.replace(/\s/g, "")));
    let seq = c.seq, added = 0;
    (cands || []).forEach(k => {
      const t = str(k && k.t, T_MAX), key = t.replace(/\s/g, "");
      if (!t || have.has(key) || c.items.length >= MAX_ITEMS * 2 || live(c).length >= MAX_ITEMS) return;
      have.add(key); seq++; added++;
      c.items.push({ id: "i" + seq.toString(36), z: "", t, sub: str(k.sub, SUB_MAX), en: "", to: TO.includes(k.to) ? k.to : "", cat: k.to === "fm" ? (CATS.includes(k.cat) ? k.cat : "기타") : "", when: WHEN.includes(k.when) ? k.when : "all", off: false });
    });
    c.seq = seq;
    return { cfg: c, added };
  }
  // "여기부터 ○○ 구역": 그 항목부터, 다음 구역이 시작되는 항목 앞까지 같은 구역으로 바꾼다. 구역이 없으면 만든다
  function zoneFrom(cfg, itemId, name) {
    const c = norm(cfg), nm = str(name, 20), at = c.items.findIndex(x => x.id === itemId);
    if (!nm || at < 0) return c;
    let z = c.zones.find(v => v.name === nm);
    if (!z) { if (c.zones.length >= MAX_ZONES) return c; c.seq++; z = { id: "z" + c.seq.toString(36), name: nm }; c.zones.push(z); }
    const old = c.items[at].z;
    for (let i = at; i < c.items.length; i++) { if (i > at && c.items[i].z !== old) break; c.items[i].z = z.id; }
    const used = new Set(c.items.map(x => x.z));
    c.zones = c.zones.filter(v => used.has(v.id));
    // 구역 순서 = 항목에 처음 나오는 순서
    const order = []; c.items.forEach(x => { if (x.z && !order.includes(x.z)) order.push(x.z); });
    c.zones.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return c;
  }

  // ---------- 점검 ----------
  // 이 청소에 해당하는 항목. kind = out(퇴실) · stay(재실) · only(청소 없이 점검만)
  //   phase = "pre"(청소 시작 때 묻는 것만 — 퇴실 청소) · "main"(나머지) · 없음(전부)
  function itemsFor(cfg, kind, phase) {
    const L = live(cfg).filter(x => (kind === "stay" ? x.when === "all" : true));
    if (kind !== "out") return phase === "pre" ? [] : L;   // 재실 · 점검만: 시작 때 따로 묻지 않는다
    return phase === "pre" ? L.filter(x => x.when === "pre") : phase === "main" ? L.filter(x => x.when !== "pre") : L;
  }
  // ans = { 항목 id: { a: "ok" | "bad", ref, note, x } }  (x = 취소한 문제 { at, uid, by })
  // 골랐는가: 필수 항목은 사람이 직접 누른 것만(한 번에 채운 q는 안 누른 것으로 본다 — 일반이던 항목이 나중에 필수가 돼도 저절로 O가 되는 길이 없다)
  const got = (x, a) => !!(a && a.a && !(x.must && a.q));
  const mustLeft = (items, ans) => items.filter(x => x.must && !got(x, (ans || {})[x.id]));
  function progress(cfg, items, ans) {
    const A = ans || {}, zs = [];
    cfg.zones.forEach(z => { const L = items.filter(x => x.z === z.id); if (L.length) zs.push({ id: z.id, name: z.name, total: L.length, n: L.filter(x => got(x, A[x.id])).length }); });
    const n = items.filter(x => got(x, A[x.id])).length, next = zs.find(z => z.n < z.total);
    return { n, total: items.length, left: items.length - n, done: items.length > 0 && n === items.length, zones: zs, next: next ? next.id : "" };
  }
  // 결정 577: 안 누른 일반 항목만 O로 채운 사본(필수는 채우지 않는다). X · 사람이 누른 O는 그대로. 받은 답(ans)은 건드리지 않는다 — 저장이 안 되면 안 누른 항목은 빈칸으로 남아야 한다. q = 한 번에 채운 표시
  function fill(items, ans) { const A = Object.assign({}, ans || {}); items.forEach(x => { if (!x.must && !got(x, A[x.id])) A[x.id] = { a: "ok", q: 1 }; }); return A; }
  // 도장에 남길 값. 다 누르지 않았으면 null. 항목은 id로만(글은 기준표에)
  function build(cfg, kind, items, ans, t0) {
    const A = ans || {};
    if (!KINDS.includes(kind) || !items.length || !items.every(x => got(x, A[x.id]) && (A[x.id].a === "ok" || A[x.id].a === "bad"))) return null;
    const ok = [], bad = [];
    items.forEach(x => {
      const a = A[x.id];
      if (a.a === "ok") { ok.push(x.id); return; }
      const b = { i: x.id, to: x.to };
      if (a.ref) b.ref = String(a.ref).slice(0, 60);
      if (a.ref && a.dup) b.d = 1;   // 다른 사람이 먼저 알린 업무에 묶음 — 문제를 취소해도 그 업무는 건드리지 않는다
      if (a.note) b.note = str(a.note, NOTE_MAX);
      if (a.x && a.x.at) b.x = { at: +a.x.at, uid: String(a.x.uid || ""), by: str(a.x.by, 40) };
      bad.push(b);
    });
    const all = items.filter(x => A[x.id].a === "ok" && A[x.id].q).length;   // 결정 577: 한 번에 O로 채운 개수(0이면 칸을 만들지 않는다)
    return Object.assign({ v: cfg.v, kind, t0: +t0 > 0 ? +t0 : 0, n: items.length, ok, bad }, all ? { all } : {});
  }
  // 도장 읽기(모르는 모양이면 null)
  function ofStamp(s) {
    const i = s && s.insp;
    if (!i || !KINDS.includes(i.kind) || !Array.isArray(i.ok) || !Array.isArray(i.bad) || !(i.at > 0)) return null;
    return i;
  }
  // 2026-12-12 결정 217: 룸메이드 체크(inspM) — 모양은 insp와 같음. 인스펙 대기 = 이번 청소 뒤 체크가 있고 최종 인스펙(insp)은 아직
  function ofMaid(s) { return ofStamp(s ? { insp: s.inspM } : null); }
  function waitFor(s) { const m = ofMaid(s); if (!m || doneFor(s)) return null; const base = Math.max((s.start && s.start.at) || 0, (s.cleaned && s.cleaned.at) || 0); return m.at >= base ? m : null; }
  const liveBad = i => (i.bad || []).filter(b => b && !b.x);
  // 문제 세기(취소한 것 제외)
  function count(i) { const o = { bad: 0, fm: 0, hk: 0, lost: 0, note: 0 }; liveBad(i).forEach(b => { o.bad++; if (o[b.to] != null && b.to !== "bad") o[b.to]++; }); return o; }
  function sumTxt(i) {
    const c = count(i);
    if (!c.bad) return "문제 없음";
    return `문제 ${c.bad}건(${[["fm", "시설"], ["hk", "키핑"], ["lost", "분실물"], ["note", "글"]].filter(v => c[v[0]]).map(v => `${v[1]} ${c[v[0]]}`).join(" · ")})`;
  }
  // 걸린 시간(ms). 시작 시각을 모르면 null
  const took = i => (i && i.t0 > 0 && i.at > i.t0 ? i.at - i.t0 : null);
  // 너무 빠른 인스펙(막지 않고 부서장에게 보이기만 한다)
  //   한 번에 채운 기록(all)은 여기서 보지 않는다 — 「한 번에 확인 n개」 표시가 대신한다(결정 577)
  const allN = i => Math.max(0, parseInt(i && i.all, 10) || 0);
  const fast = i => { const t = took(i); return !allN(i) && t != null && i.n >= FAST_MIN && t / i.n < FAST_MS; };
  // 문제 하나 취소(144 — 시간 제한 없음). 지우지 않고 취소 표시를 붙인 새 insp를 돌려준다. 없거나 이미 취소면 null
  function cancelBad(i, itemId, who) {
    if (!i || !Array.isArray(i.bad)) return null;
    const at = i.bad.findIndex(b => b && b.i === itemId && !b.x);
    if (at < 0) return null;
    const bad = i.bad.map((b, n) => (n === at ? Object.assign({}, b, { x: { at: Date.now(), uid: String((who && who.uid) || ""), by: str(who && who.name, 40) } }) : b));
    return Object.assign({}, i, { bad });
  }

  // ---------- 인스펙 안 된 방(142: 7일) ----------
  // rooms = [{ id, ... }] 판매하는 방 · docs = 최근 days일(오늘 포함)의 roomSvc 문서 · today = "YYYY-MM-DD"
  //   켠 날(since)부터 days일이 지나기 전에는 알리지 않는다(null) — 첫날 전 객실이 뜨는 것을 막는다
  function overdue(cfg, rooms, docs, today) {
    if (!ready(cfg) || !cfg.since || !isYmd(today)) return null;
    const T = dayNo(today);
    if (T - dayNo(cfg.since) < cfg.days) return null;
    const last = new Map();
    // 2026-12-19 대표 지시(인스펙은 퇴실 정비만): 재실 · 전체재실은 인스펙이 없으므로 그 날 청소 완료(done)도 "돌봄 기록"으로 센다 — 원래 결정 문구 "청소 없이 N일이 지난 방"(12/9)과 같은 뜻
    (docs || []).forEach(d => { if (!d || !d.roomId || !isYmd(d.date) || !(ofStamp(d) || (d.done && d.done.at) || (d.was && d.was.done))) return; const p = last.get(d.roomId); if (!p || d.date > p) last.set(d.roomId, d.date); });
    return (rooms || []).filter(r => { const p = last.get(r.id); return !p || T - dayNo(p) >= cfg.days; }).map(r => Object.assign({}, r, { last: last.get(r.id) || "" }));
  }
  // 읽어야 할 날짜들(오늘 포함 days일)
  function daysBack(today, days) { const T = dayNo(today), out = []; for (let k = 0; k < days; k++) { const d = new Date((T - k) * 864e5); out.push(d.toISOString().slice(0, 10)); } return out; }

  // ---------- 그리기(HTML 글자만 만든다 — 누름 처리 · 저장은 js/app.js) ----------
  // 이 청소의 점검이 끝났는가: 점검 도장이 있고, 그 시각이 이번 청소(시작 · 청소 끝)보다 뒤여야 한다(어제 값 · 다시 청소한 방은 다시 점검)
  function doneFor(s) { const i = ofStamp(s); if (!i) return null; const base = Math.max((s.start && s.start.at) || 0, (s.cleaned && s.cleaned.at) || 0); return i.at >= base ? i : null; }
  // 답 단추 글: 분실물 항목 = [없음][발견] · 글 적기 항목 = [없음][적기] · 그 밖 = [O][X]
  const btnTxt = x => (x.to === "lost" ? ["없음", "발견"] : x.to === "note" ? ["없음", "적기"] : ["O", "X"]);
  // 아직 끝낼 수 없는 이유(없으면 ""): 안 누른 항목 → 시설에 못 알린 문제 → 등록 안 한 분실물 → 비어 있는 글
  function blockWhy(cfg, items, ans) {
    const A = ans || {}, P = progress(cfg, items, A);
    const m = mustLeft(items, A).length; if (m) return `필수 ${m}개를 먼저 골라 주세요`;
    if (!P.done) return `남은 항목 ${P.left}개`;
    const bad = items.filter(x => A[x.id].a === "bad");
    if (bad.some(x => x.to === "fm" && !A[x.id].ref)) return "시설에 알리지 못한 문제가 있습니다 — [다시 알리기]를 눌러 주세요";
    const lost = bad.filter(x => x.to === "lost" && !A[x.id].ref).length; if (lost) return "분실물 [등록]을 눌러 주세요";
    const note = bad.filter(x => x.to === "note" && !str(A[x.id].note, NOTE_MAX)).length; if (note) return "특이 사항 글을 적어 주세요";
    return "";
  }
  // 저장을 막는 첫 줄: 안 고른 필수 → 문제 항목(시설에 못 알림 · 분실물 등록 전 · 글 없음) 가운데 첫 번째 — 그 줄로 데려갈 때 쓴다
  const needRow = (items, ans) => mustLeft(items, ans)[0] || items.find(x => { const a = (ans || {})[x.id]; return a && a.a === "bad" && !a.ref && x.to !== "hk" && !(x.to === "note" && str(a.note, NOTE_MAX)); }) || null;
  // 결정 577: 목록 맨 아래 단추. 안 누른 항목이 있을 때만(다 눌렀으면 예전 끝 단추). to = 누르면 어디까지 되는지
  function allBtn(items, P, A, to, busy) {
    if (!P.left) return "";
    const must = items.some(x => x.must), ml = mustLeft(items, A).length, some = must || items.some(x => A[x.id] && A[x.id].a === "bad");   // 필수가 있으면 늘 [나머지 이상 없음]
    // 필수가 남으면 꺼진 모양(aria-disabled) — 누르면 저장하지 않고 첫 필수 줄로 데려간다(js/app.js inspStop)
    return `<div class="ipall"><button type="button" class="btn main ipallb" data-inspall="1"${busy ? " disabled" : ml ? ` aria-disabled="true"` : ""}>${busy ? "저장 중…" : some ? "나머지 이상 없음" : "전체 이상 없음"}</button><p class="sub hint">${ml ? `<b>필수 ${ml}개를 먼저 골라 주세요</b>` : `<span>안 누른 항목 ${P.left}개를 O로 저장합니다</span> → <span>${esc(to)}</span>`}</p></div>`;
  }
  // 인스펙 창. D = { title(방 이름), kind, phase("pre" = 청소 시작 때 묻는 것만), ans, allTo(목록 아래 단추를 누르면 되는 곳 — 작업 화면에서만, ""이면 단추 없음), fmOpen(끝나지 않은 시설 업무 수), busy }
  //   결정 577: 구역은 접지 않고 모두 펼친다(이름은 머리글) — 항목을 지나야 맨 아래 단추가 나온다
  //   en = 영어 화면이면 항목의 영어 글(있을 때만)
  // embed = 청소 작업 화면 안(2026-12-12): 제목 · 닫기 · 맨 아래 단추 없이 구역 칸만(끝내기는 작업 화면의 [청소 완료] 하나)
  function dlg(cfg, D, en, embed) {
    const pre = D.phase === "pre", items = itemsFor(cfg, D.kind, pre ? "pre" : undefined), A = D.ans || {}, P = progress(cfg, items, A);
    const row = x => {
      const a = got(x, A[x.id]) ? A[x.id] : {}, L = btnTxt(x), t = en && x.en ? x.en : x.t;
      let tail = "";
      if (a.a === "bad") {
        if (x.to === "fm") tail = a.busy ? `<span class="ipt">시설에 알리는 중…</span>`
          : a.ref ? `<span class="ipt ok">✓ ${a.dup ? "이미 알렸습니다" : "시설에 알렸습니다"}</span>${a.dup ? "" : ` <button type="button" class="lnk" data-inspundo="${esc(x.id)}">취소</button>`}`
          : `<span class="ipt hot">알리지 못했습니다</span> <button type="button" class="btn sm" data-inspretry="${esc(x.id)}">다시 알리기</button>`;
        else if (x.to === "hk") tail = `<input class="ipn" data-inspnote="${esc(x.id)}" maxlength="${NOTE_MAX}" autocomplete="off" value="${esc(a.note || "")}" placeholder="메모(선택)" aria-label="메모(선택)">`;
        else if (x.to === "lost") { const U = D.lostUi || {}, pl = U.places || [], cur = pl.indexOf(a.place) >= 0 ? a.place : U.def || pl[0] || "";   // [등록] 칸: 물건(선택) · 보관 위치(기본값) · 사진 1장(선택 — 아직 등록하지 않은 첫 줄에만)
          tail = a.ref ? `<span class="ipt ok">✓ 분실물 기록 · 프론트에 알렸습니다 · ${!a.place || a.place === "기타" ? "보관 위치: 기타" : esc(a.place) + "에 두세요"}${a.ph === 1 ? " · 사진 1장 붙임" : a.ph === 0 ? " · 사진은 올리지 못했습니다" : ""}</span>`
          : `<input class="ipn" data-inspnote="${esc(x.id)}" maxlength="${NOTE_MAX}" autocomplete="off" value="${esc(a.note || "")}" placeholder="물건(선택)" aria-label="물건(선택)">${pl.length ? `<label class="iplp">보관 위치 <select data-inspplace="${esc(x.id)}" aria-label="보관 위치"${a.busy ? " disabled" : ""}>${pl.map(p => `<option${p === cur ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label>` : ""}${U.id === x.id && !a.busy ? U.photo || "" : ""}<button type="button" class="btn sm main" data-insplost="${esc(x.id)}"${a.busy ? " disabled" : ""}>등록</button>`; }
        else tail = `<input class="ipn" data-inspnote="${esc(x.id)}" maxlength="${NOTE_MAX}" autocomplete="off" value="${esc(a.note || "")}" placeholder="특이 사항" aria-label="특이 사항">`;
      }
      const lock = a.a === "bad" && (a.busy || (a.ref && (x.to === "lost" || a.dup)));   // 이미 등록한 분실물 · 다른 사람이 알린 업무에 묶인 문제는 여기서 O로 바꾸지 않는다
      return `<div class="ipr${a.a ? " " + a.a : ""}" data-iprow="${esc(x.id)}"><div class="ipx">${x.must ? `<span class="ipmust">필수</span>` : ""}<span class="ipq" data-noi18n>${esc(t)}</span>${x.sub ? `<small data-noi18n>${esc(x.sub)}</small>` : ""}</div>
        <div class="ipb"><button type="button" class="ipo" data-inspa="ok.${esc(x.id)}" aria-pressed="${a.a === "ok"}"${lock ? " disabled" : ""}>${L[0]}</button><button type="button" class="ipxb" data-inspa="bad.${esc(x.id)}" aria-pressed="${a.a === "bad"}"${a.busy ? " disabled" : ""}>${L[1]}</button></div>${tail ? `<div class="ipl">${tail}</div>` : ""}</div>`;
    };
    const zones = P.zones.map(z => { const L = items.filter(x => x.z === z.id), fin = z.n === z.total;
      return `<section class="ipz${fin ? " fin" : ""}"><h5 class="ipzh"><b data-noi18n>${esc(z.name)}</b><span data-noi18n>${fin ? "✔ " : ""}${z.n}/${z.total}</span></h5><div class="ipzb">${L.map(row).join("")}</div></section>`; }).join("");
    const why = blockWhy(cfg, items, A), whyZ = !P.done && !mustLeft(items, A).length && P.zones.find(v => v.n < v.total);
    const end = pre ? "확인 · 청소 계속" : D.kind === "only" ? "✔ 인스펙 끝" : D.kind === "stay" ? "✔ 청소 완료" : D.fmOpen ? "✔ 인스펙 끝" : "✔ 입실 가능";
    const note = pre ? "" : D.kind === "out" && D.fmOpen ? `<p class="sub hint">끝나지 않은 시설 업무 <b data-noi18n>${D.fmOpen}</b>건 — 인스펙만 저장됩니다. 입실 가능은 부서장이 확인합니다.</p>` : "";
    if (embed) return `${cfg.guide ? `<p class="sub" data-noi18n>${esc(cfg.guide)}</p>` : ""}<div class="ipzs">${zones}</div>${D.allTo ? allBtn(items, P, A, D.allTo, D.busy) : ""}`;
    const allB = allBtn(items, P, A, pre ? "청소 계속" : end.replace("✔ ", ""), D.busy);
    return `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>${pre ? "청소 시작 전 확인" : "인스펙"} <span class="ipc" data-noi18n>${P.n} / ${P.total}</span></h3>
      <p class="fsttl"><b data-noi18n>${esc(D.title)}</b></p>${cfg.guide && !pre ? `<p class="sub" data-noi18n>${esc(cfg.guide)}</p>` : ""}
      ${items.some(x => x.must) ? `<p class="sub">${mustHint(items)}</p>` : ""}<div class="ipzs">${zones}</div>${note}
      ${allB || `<div class="acts dacts"><button type="button" class="btn main ipend" data-inspend="1"${why || D.busy ? " disabled" : ""}>${D.busy ? "저장 중…" : end}</button></div>`}
      <p class="sub hint ipwhy" role="status">${why ? esc(why) + (whyZ ? ` — <span data-noi18n>${esc(whyZ.name)}</span>` : "") : pre ? "나머지 항목은 청소를 마친 뒤 [인스펙 ▶]에서 확인합니다." : "모두 확인했습니다."}</p>`;
  }
  const mustHint = items => `「필수」 ${items.filter(x => x.must).length}개는 직접 고르고, 나머지는 문제만 X를 누르세요.`;
  const allTxt = i => (allN(i) ? `한 번에 확인 ${allN(i)}개` : "");   // 부서장에게 보이는 표시(결정 577)
  // 줄에 붙이는 진행 글("인스펙 12/33 · 이어 하기") — 누른 답이 있을 때만
  function rowTxt(cfg, kind, ans) { const items = itemsFor(cfg, kind), P = progress(cfg, items, ans); return P.n ? `인스펙 ${P.n}/${P.total} · 이어 하기` : ""; }
  // 점검 결과 보기(객실 기록 줄 [보기]): 문제 항목 글 + 가는 곳 + 취소 표시. canUndo = 문제 취소를 누를 수 있는 사람(144: 본인 · 키핑 부서장 · OWNER)
  function resultHtml(cfg, i, canUndo, who) {
    const T = new Map(cfg.items.map(x => [x.id, x])), t = took(i);
    const rows = (i.bad || []).map(b => { const x = T.get(b.i);
      return `<li class="${b.x ? "ipcan" : ""}"><b>${esc(TO_NAME[b.to] || "")}</b> <span data-noi18n>${esc(x ? x.t : "(지운 항목)")}</span>${b.note ? ` — <span data-noi18n>${esc(b.note)}</span>` : ""}${b.x ? ` <span class="w" style="display:inline">취소 · <span data-noi18n>${esc(b.x.by || "")}</span></span>` : canUndo && b.to !== "lost" ? ` <button type="button" class="lnk" data-inspcancel="${esc(b.i)}">문제 취소</button>` : ""}</li>`; }).join("");
    // 2026-12-12 ②(c): 이상 없음(✓) 항목도 하나씩 — 접어 둠(문제 항목이 먼저 보이게)
    const okL = (i.ok || []).map(id => T.get(id)).filter(Boolean), okH = okL.length ? `<details class="ipok"><summary>✓ 이상 없음 <span data-noi18n>${okL.length}</span>개 보기</summary><ul>${okL.map(x => `<li>✓ <span data-noi18n>${esc(x.t)}</span></li>`).join("")}</ul></details>` : "";
    return `<p class="sub"><span data-noi18n>${esc(who || "")}</span> · 항목 <span data-noi18n>${i.n}</span>개 · ${esc(sumTxt(i))}${t != null ? ` · ${t < 9e4 ? `<span data-noi18n>${Math.max(1, Math.round(t / 1000))}</span>초` : `<span data-noi18n>${Math.round(t / 6e4)}</span>분`}` : ""}${fast(i) ? ` · <span class="warnt">너무 빠른 인스펙</span>` : ""}${allN(i) ? ` · <b class="ipalln">${allTxt(i)}</b>` : ""}</p>${rows ? `<ol class="iprs">${rows}</ol>` : ""}${okH}`;
  }

  // ---------- 기준표 카드(재고 화면 — 린넨 기준표 아래) ----------
  //   E = 고치는 중인 사본(없으면 저장된 값). can = SYSTEM OWNER만(결정 216 = 가 — 키핑 부서장은 보기만)
  function cfgCard(saved, E, can) {
    const S0 = norm(saved), c = E ? norm(E) : S0, ck = check(c), dirty = !!E;
    const nOut = itemsFor(c, "out").length, nStay = itemsFor(c, "stay").length;
    const state = !S0.items.length ? `<p class="lnwarn" role="status">인스펙 항목 없음 — 룸메이드 화면은 지금과 같습니다.${can ? " 아래에 체크리스트를 붙여 넣어 주십시오." : " SYSTEM OWNER가 넣습니다."}</p>`
      : S0.on && check(S0).ok ? `<p class="okline">인스펙 켜짐 — 퇴실 청소 <b data-noi18n>${itemsFor(S0, "out").length}</b>항목 · 재실 청소 <b data-noi18n>${itemsFor(S0, "stay").length}</b>항목${S0.since ? ` · <span data-noi18n>${esc(S0.since.slice(5).replace("-", "/"))}</span>부터` : ""}</p>`
      : `<p class="lnwarn" role="status">인스펙 꺼짐 — 룸메이드 화면은 지금과 같습니다.${can ? " 항목을 확인한 뒤 [인스펙 켜기]를 누릅니다." : ""}</p>`;
    // 2026-12-12 결정 216 = 가: 고치는 사람이 아니면(키핑 부서장 등) 항목 목록을 보기만 — 구역 · 항목 · 문제일 때 가는 곳 · 언제
    if (!can) { let lz = null;
      const ro = c.items.filter(x => !x.off).map(x => { const z = c.zones.find(v => v.id === x.z), hd = x.z !== lz; lz = x.z;
        return `${hd ? `<tr class="ipzr"><th colspan="3" data-noi18n>${z ? esc(z.name) : "구역 없음"}</th></tr>` : ""}<tr><td><span data-noi18n>${esc(x.t)}</span>${x.sub ? `<small data-noi18n>${esc(x.sub)}</small>` : ""}</td><td>${esc(TO_NAME[x.to] || "")}</td><td>${esc(WHEN_NAME[x.when] || "")}${x.must ? ` · <b>필수</b>` : ""}</td></tr>`; }).join("");
      return `<section class="card ipcard" id="inspCard"><h2>인스펙 항목</h2>${state}
        <p class="sub hint">항목은 고정입니다. 바꿀 것이 있으면 SYSTEM OWNER에게 요청해 주세요.</p>
        ${ro ? `<div class="lntw"><table class="lnt ipt"><thead><tr><th scope="col">항목</th><th scope="col">문제일 때 가는 곳</th><th scope="col">언제</th></tr></thead><tbody>${ro}</tbody></table></div>` : ""}</section>`; }
    const zOpt = cur => `<option value="">${cur ? "여기부터 다른 구역…" : "구역 고르기"}</option>` + ZONES.concat(c.zones.map(z => z.name).filter(n => !ZONES.includes(n))).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    let lastZ = null;
    const rows = c.items.map(x => { const z = c.zones.find(v => v.id === x.z), head = x.z !== lastZ; lastZ = x.z;
      return `${head ? `<tr class="ipzr"><th colspan="4" data-noi18n>${z ? esc(z.name) : "구역 없음"}</th></tr>` : ""}<tr class="${x.off ? "ipoff" : ""}${!x.off && (!x.to || !x.z) ? " ipno" : ""}">
        <td><span data-noi18n>${esc(x.t)}</span>${x.sub ? `<small data-noi18n>${esc(x.sub)}</small>` : ""}<select data-inspzf="${esc(x.id)}" aria-label="여기부터 구역">${zOpt(x.z)}</select></td>
        <td><select data-inspf="to.${esc(x.id)}" aria-label="문제일 때 가는 곳"><option value="">정하지 않음</option>${TO.map(k => `<option value="${k}"${x.to === k ? " selected" : ""}>${TO_NAME[k]}</option>`).join("")}</select>${x.to === "fm" ? `<select data-inspf="cat.${esc(x.id)}" aria-label="시설 분류">${CATS.map(k => `<option value="${esc(k)}"${x.cat === k ? " selected" : ""}>${esc(k)}</option>`).join("")}</select>` : ""}</td>
        <td><select data-inspf="when.${esc(x.id)}" aria-label="언제">${WHEN.map(k => `<option value="${k}"${x.when === k ? " selected" : ""}>${WHEN_NAME[k]}</option>`).join("")}</select></td>
        <td><label class="ipck"><input type="checkbox" data-inspf="must.${esc(x.id)}"${x.must ? " checked" : ""}> 필수</label> <label class="ipck"><input type="checkbox" data-inspf="off.${esc(x.id)}"${x.off ? " checked" : ""}> 안 씀</label></td></tr>`; }).join("");
    const table = c.items.length ? `<div class="lntw"><table class="lnt ipt"><thead><tr><th scope="col">항목 · 여기부터 구역</th><th scope="col">문제일 때 가는 곳</th><th scope="col">언제</th><th scope="col"></th></tr></thead><tbody>${rows}</tbody></table></div>` : "";
    return `<section class="card ipcard" id="inspCard"><h2>인스펙 항목</h2>
      <p class="sub hint">룸메이드가 청소를 마칠 때 이 항목을 보고 문제만 X로 고릅니다. X를 누른 시설 항목은 바로 시설 업무가 됩니다. 고치는 사람: SYSTEM OWNER</p>
      ${state}${dirty ? `<p class="lnwarn" role="status">검토 전 — [항목 저장]을 눌러야 적용됩니다.${ck.ok ? "" : " " + esc(ck.why) + "."}</p>` : ""}
      ${c.items.length ? `<p class="sub hint">「필수」를 켠 항목은 룸메이드가 O · X를 직접 골라야 끝낼 수 있습니다(3~5개 권장). 지금 필수 <b data-noi18n>${live(c).filter(x => x.must).length}</b>개</p>` : ""}${table}
      <label class="f"><span>체크리스트 붙여 넣기(한 줄 = 한 항목)</span><textarea id="inspPaste" rows="3" autocomplete="off" placeholder="엑셀의 점검 내역 칸을 복사해 붙여 넣습니다"></textarea></label>
      <div class="acts"><button type="button" class="btn" data-inspadd="1">붙여 넣은 항목 추가</button></div>
      <label class="f"><span>인스펙 창 맨 위 안내 한 줄(선택)</span><input id="inspGuide" maxlength="120" autocomplete="off" value="${esc(c.guide)}"></label>
      <label class="f"><span>인스펙 안 된 방 기준(일)</span><input id="inspDays" type="number" inputmode="numeric" min="1" max="60" value="${c.days}"></label>
      <div class="acts"><button type="button" class="btn main" data-inspsave="1"${c.items.length ? "" : " disabled"}>항목 저장</button>${dirty ? `<button type="button" class="btn" data-insprevert="1">고친 것 버리기</button>` : ""}
        ${S0.on ? `<button type="button" class="btn" data-inspon="0">인스펙 끄기</button>` : `<button type="button" class="btn" data-inspon="1"${!dirty && check(S0).ok ? "" : " disabled"}>인스펙 켜기</button>`}</div>
      <p class="sub hint">구역은 그 구역의 첫 항목에서 "여기부터"를 고릅니다. 지금 퇴실 청소 <span data-noi18n>${nOut}</span>항목 · 재실 청소 <span data-noi18n>${nStay}</span>항목. 손님 이름 · 연락처 · 비번은 항목에 적지 마세요.</p></section>`;
  }
  // 카드에서 고른 값 하나를 사본에 반영(f = to · cat · when · off · must)
  function setField(E, f, itemId, v) {
    const c = norm(E), x = c.items.find(y => y.id === itemId); if (!x) return c;
    if (f === "to") { x.to = TO.includes(v) ? v : ""; x.cat = x.to === "fm" ? (CATS.includes(x.cat) ? x.cat : (guess(x.t).cat || "기타")) : ""; }
    else if (f === "cat") { if (x.to === "fm" && CATS.includes(v)) x.cat = v; }
    else if (f === "when") { if (WHEN.includes(v)) x.when = v; }
    else if (f === "off") x.off = !!v;
    else if (f === "must") { if (v) x.must = true; else delete x.must; }
    return c;
  }
  // 저장할 문서: 판 번호 +1. 켜는 순간의 날짜를 since로(이미 켜져 있으면 그대로)
  function forSave(E, saved, extra, today) {
    const c = norm(E), s = norm(saved), o = Object.assign({}, extra || {});
    c.v = s.v + 1; c.on = o.on != null ? !!o.on : s.on; c.since = c.on ? (s.on && s.since ? s.since : today) : "";
    if (o.guide != null) c.guide = str(o.guide, 120);
    if (o.days != null) c.days = Math.max(1, Math.min(60, parseInt(o.days, 10) || DAYS));
    if (c.on && !check(c).ok) c.on = false, c.since = "";
    return c;
  }

  OPS.HkInsp = { DOC, DAYS, TO, TO_NAME, WHEN, WHEN_NAME, CATS, ZONES, KINDS, MAX_ITEMS, NOTE_MAX,
    norm, check, ready, guess, parsePaste, addItems, zoneFrom, itemsFor, progress, build, ofStamp, count, sumTxt, took, fast, cancelBad, overdue, daysBack, esc,
    fill, needRow, mustLeft, mustHint, allN, allTxt, doneFor, ofMaid, waitFor, btnTxt, blockWhy, dlg, rowTxt, resultHtml, cfgCard, setField, forSave };
})(typeof window !== "undefined" ? window : globalThis);
