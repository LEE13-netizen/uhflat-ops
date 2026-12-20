// [web] 2026-12-09 맥북 디자인(대표 지시 14:37 UTC "메인화면에 그냥 맥북 디자인 변경 다 반영해버려", 3판 기준 — 결정 154 = 가)
//   색 이모지(기기마다 그림체가 다름: 갤럭시 = 삼성 이모지) → 한 가족 단색 선 아이콘. 바꾸는 곳은 이 파일 하나(아이콘 사전).
//   화면 코드의 글자는 그대로 두고, 그려진 뒤 글자 속 이모지만 선 아이콘으로 바꾼다:
//     <span class="ei"><svg …/><span class="ei-t">📷</span></span>  — 원래 글자는 화면에서만 숨김(읽어 주는 글 · 복사 · 시험 문구는 그대로)
//   건너뛰는 곳: 입력칸 · 고르기 칸(option) · 글 상자 · 스크립트 · 스타일 · 이미 바꾼 곳 · data-noicon 안
//   화살표(→ ← ↓) · 체크(✓) · 동그라미 단계 기호(○ ● ◐ ◎) 같은 글자 기호는 원래 단색이라 그대로 둔다.
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const P = {
    center: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r=".6"/>',   // 커맨드 센터(2026-12-19 대표 지시 "아이콘도 좀 넣어줘 커맨드센터용으로") — 후보 A 관제 레이더. 대표가 B · C를 고르면 이 줄만 바꿈(tools/mock/home-center)
    camera: '<path d="M4 8h3l1.6-2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    belloff: '<path d="M6 16v-5a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="m4 4 16 16"/>',
    ban: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
    stop: '<circle cx="12" cy="12" r="8.5"/><path d="M7.5 12h9"/>',
    hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7 6 6 0 0 1-5.2-3l-2-3.6a1.5 1.5 0 0 1 2.5-1.6L8 15"/>',
    warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5"/><path d="M12 17.2v.1"/>',
    wait: '<path d="M7 3.5h10M7 20.5h10"/><path d="M8 3.5v3a4 4 0 0 0 8 0v-3M8 20.5v-3a4 4 0 0 1 8 0v3"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    wrench: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M14.5 6.5 17 4l3 3-2.5 2.5"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    access: '<circle cx="12" cy="4.5" r="1.6"/><path d="M6 8.5h12M12 8.5V14m0 0-3.5 6.5M12 14l3.5 6.5"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    power: '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
    alarm: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M4 5l3-2M20 5l-3-2"/>',
    repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>',
    basket: '<path d="M3.5 10h17l-1.8 9H5.3z"/><path d="m8 10 3-6M16 10l-3-6M9 13v3M12 13v3M15 13v3"/>',
    bed: '<path d="M3 18V7"/><path d="M3 14h18v4"/><path d="M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/>',
    building: '<path d="M5 21V4h10v17M15 9h4v12M3 21h18M8 8h4M8 12h4M8 16h4"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    trash: '<path d="M4 7h16M10 7V4.5h4V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
    shower: '<path d="M5 21V7a4 4 0 0 1 8 0"/><path d="M9.5 9h7M11 13v.1M14 13v.1M17 13v.1M12.5 16v.1M15.5 16v.1"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
    tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 3l3 3 3-3"/>',
    puzzle: '<path d="M5 8h3a2 2 0 1 1 4 0h3v3a2 2 0 1 1 0 4v3H5z"/>',
    person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M4 21h16"/><path d="M14.5 12v.1"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    pin: '<path d="M9 3h6l-1 6 3 3H7l3-3z"/><path d="M12 12v9"/>',
    chair: '<path d="M7 3v9h10V3M6 12h12M7 12v9M17 12v9M7 17h10"/>',
    bag: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    bottle: '<path d="M10 3h4v3l2 2v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8l2-2z"/><path d="M8 12h8"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2 2M15 8l2 2"/>',
    clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    ask: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8v.1"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    chat: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4.5 3.5V17H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 10h8M8 13.5h5"/>',   // 업무 대화(2026-12-19 디자인 교정 B — 보관함 칸 「💬 업무 대화」)
    fresh: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'
  };
  // 이모지 → 아이콘 이름(이모지 변형 선택자 FE0F는 앞 글자에 붙여 같이 바꿈)
  const MAP = {
    "📷": "camera", "🔔": "bell", "🔕": "belloff", "🚫": "ban", "⛔": "stop", "🙋": "hand", "⚠": "warn", "⏳": "wait",
    "📅": "cal", "🔧": "wrench", "📄": "doc", "♿": "access", "⏸": "pause", "⏻": "power", "⏰": "alarm", "🔁": "repeat",
    "🔄": "repeat", "🧺": "basket", "🛏": "bed", "🏢": "building", "💡": "bulb", "🚿": "shower", "❄": "snow", "📺": "tv",
    "🧩": "puzzle", "👤": "person", "🚪": "door", "⭐": "star", "📌": "pin", "🪑": "chair", "👜": "bag", "🧴": "bottle",
    "🔑": "key", "📋": "clip", "🔍": "search", "🔎": "search", "❔": "ask", "✔": "check", "🗑": "trash", "👀": "eye", "🆕": "fresh", "💬": "chat"   // 2026-12-14 「UI 적용 B」 요청: 🆕 새로 배정됨 · 👀 보기만 · 🔎 인스펙 대기
  };
  const KEYS = Object.keys(MAP);
  const RE = new RegExp("(" + KEYS.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\uFE0F?", "gu");
  const TEST = new RegExp(RE.source, "u");
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "OPTION", "SELECT", "TITLE", "NOSCRIPT", "svg", "SVG"]);
  const svg = name => '<svg class="eis" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + P[name] + "</svg>";
  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function skipped(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SKIP.has(e.nodeName) || e.classList.contains("ei") || e.hasAttribute("data-noicon") || e.isContentEditable) return true;
    }
    return false;
  }
  function swapText(t) {
    const par = t.parentElement; if (!par || !t.isConnected) return;   // 화면에서 이미 떨어져 나간 글자(다시 그려짐)는 건드리지 않는다
    let v = t.nodeValue; if (!v || !TEST.test(v) || skipped(par)) return;
    // 영문 화면: 사전 낱말에 이모지가 붙어 있으므로("⚠ 문제 알리기") 쪼개기 전에 문장 전체를 먼저 번역한다
    if (document.documentElement.lang === "en" && OPS.I18n && OPS.I18n.tr && !par.closest("[data-noi18n]")) v = OPS.I18n.tr(v);
    const html = esc(v).replace(RE, (m, k) => '<span class="ei">' + svg(MAP[k]) + '<span class="ei-t">' + m + "</span></span>");
    const tpl = document.createElement("template"); tpl.innerHTML = html;
    t.replaceWith(tpl.content);
  }
  function swap(root) {
    if (!root) return;
    if (root.nodeType === 3) { swapText(root); return; }
    if (root.nodeType !== 1 || skipped(root)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => TEST.test(n.nodeValue || "") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const list = []; while (w.nextNode()) list.push(w.currentNode);
    list.forEach(swapText);
  }
  let mo = null;
  function start() {
    if (mo || typeof MutationObserver === "undefined" || !document.body) return;
    swap(document.body);
    mo = new MutationObserver(recs => {
      for (const r of recs) {
        if (r.type === "characterData") swapText(r.target);
        else r.addedNodes.forEach(swap);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  OPS.Icons = { MAP, swap, start, svg: n => (P[n] ? svg(n) : "") };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
