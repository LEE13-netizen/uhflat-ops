// qa:skip v3(디자인 기준 v2 — 테크 + 아이폰) 적용 빠짐 찾기 규칙. 시험 판정이 아니라 표만 만든다.
// 2026-12-17 대표 원문(Ops 9기 전달) "모든 카드 업무 메뉴 모든 한개도 빠짐없이 변해야함 db , 정산 월정산, 템플릿 룸메이드 든 뭐든"
// 기준: docs/UHC-디자인기준-v2.md · web/tokens.css · web/ui-v2.css. 이 파일은 화면 안에서 계산만 한다(저장 · 서버 호출 없음).
// 화면에 보이는 요소마다 아래 규칙을 보고, 걸린 것을 "이유"로 남긴다. 적용률 = 걸리지 않은 요소 ÷ 본 요소.
//   emoji   : 글에 그림 문자(이모지) 아이콘 — v2는 한 가족 선 아이콘(📄 ⚠ 🔔 🗑 🙋 등). ▶ ✔ ↔ 같은 글자 기호는 제외
//   font    : 글자 글꼴이 기기 기본(--font-ui, -apple-system …)이 아님(고정폭 · 아이콘 글꼴 제외).
//             예외: 머리줄 글자 로고(.mark 안 "UHC" · "OPERATION SYSTEM") — 브랜드 글꼴(2026-12-17 Ops 9기 판단 "로고 글자는 브랜드라 예외")
//   radius  : 모서리가 토큰(카드 14 · 창 22 · 단추/입력 10 · 꼬리표 6 · 알약 = 높이 절반 이상) 밖(바탕 없이 한 면 선뿐인 구분선 줄은 제외)
//   shadow  : 그림자가 --shadow-1 · --shadow-float 밖(포커스 테두리 제외)
//   stripe  : 왼쪽 굵은 띠(왼쪽 선 3px 이상, 다른 쪽보다 굵음) — v2 4장 "왼쪽 굵은 띠 → 연한 면 + 앞 점"
//   fill    : 꽉 찬 진한 바탕 칸(단추 아님, 120×40 이상, 채도 35% 이상 · 밝기 55% 이하) — 결정 154 "진하기 낮춤"
//   inline  : style 속성에 색 · 그림자 값을 직접 적음(#… · rgb( · hsl( — 토큰 var(--…)이 아님)
// 한계: "예전 클래스" 목록을 따로 두지 않고 계산된 모양으로 본다(이름이 예전이어도 모양이 v2면 통과). 그림(svg 안) · 숨은 요소는 보지 않는다.
function auditInPage(scopeSel) {
  const root = scopeSel ? document.querySelector(scopeSel) : document.body;
  if (!root) return { cand: 0, bad: 0, items: [] };
  // 토큰 그림자 값(계산된 모양)
  const probe = document.createElement('div'); document.body.appendChild(probe);
  const tok = new Set(['none']);
  ['--shadow-1', '--shadow-float'].forEach(v => { probe.style.boxShadow = 'var(' + v + ')'; tok.add(getComputedStyle(probe).boxShadow); });
  // 2026-12-19 결정 367 = 가: (2026-12-23부터 다크 = 검정, docs/야간모드-검정.md) 다크 = 남색 — 면 토큰(바탕 · 카드 · 연한 면)은 남색이라 채도가 높아도 '꽉 찬 진한 바탕'이 아니다(토큰 그 자체)
  const surf = new Set(); ['--bg', '--card', '--soft', '--brand-soft', '--accent-bg', '--seg-on', '--ok-bg', '--warn-bg', '--hot-bg'].forEach(v => { probe.style.backgroundColor = 'var(' + v + ')'; surf.add(getComputedStyle(probe).backgroundColor); });
  probe.remove();
  const EMO = /\p{Extended_Pictographic}/u, OKSYM = /[▶◀▸◂►◄↔↕✔✓™©®‼⁉⏱⏳⌛←→↑↓·]/gu;
  const parse = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const hsl = ({ r, g, b }) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)); return { s: s * 100, l: l * 100 }; };
  const isCtl = e => /^(BUTTON|INPUT|SELECT|TEXTAREA|A|SUMMARY|LABEL)$/.test(e.tagName) || e.getAttribute('role') === 'button' || /\bbtn\b|\btgl\b|\bchip\b/.test(e.className || '');
  const sig = e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  const items = []; let cand = 0, bad = 0;
  const act = document.activeElement;
  for (const e of root.querySelectorAll('*')) {
    if (/^(SCRIPT|STYLE|SVG|PATH|G|USE|CIRCLE|RECT|LINE|POLYLINE|POLYGON|DEFS|SYMBOL|BR|OPTION|HTML|HEAD|META|LINK|TITLE|TEMPLATE|NOSCRIPT)$/i.test(e.tagName)) continue;
    if (e.closest('svg')) continue;
    if (!scopeSel && e.closest('dialog:not([open])')) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    const bg = parse(cs.backgroundColor), hasBg = bg && bg.a > 0.05;
    const bw = ['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(cs['border' + s + 'Width']) || 0);
    const hasBd = bw.some(x => x > 0) && cs.borderStyle !== 'none';
    const hasSh = cs.boxShadow && cs.boxShadow !== 'none';
    if (!own && !hasBg && !hasBd && !hasSh) continue;
    cand++;
    const why = [];
    if (own && EMO.test(own.replace(OKSYM, ''))) why.push(['emoji', '이모지 아이콘 "' + (own.match(/\p{Extended_Pictographic}/u) || [''])[0] + '"']);
    if (own && !e.closest('.mark') && !/apple-system|BlinkMacSystemFont|SF Pro/i.test(cs.fontFamily) && !/mono|courier|icon/i.test(cs.fontFamily)) why.push(['font', '기기 기본 글꼴 아님(' + cs.fontFamily.split(',')[0].replace(/"/g, '') + ')']);
    // 바탕 없이 한 면에만 선이 있는 요소(목록 줄 구분선 · 밑줄)는 상자가 아니라 모서리를 보지 않는다 — 2026-12-17 설정 label.setrow(위쪽 구분선) 오탐
    const oneLine = !hasBg && bw.filter(x => x > 0).length === 1;
    if ((hasBg || hasBd) && !oneLine) {
      const rad = parseFloat(cs.borderTopLeftRadius) || 0, pill = rad >= r.height / 2 - 1 || rad >= 99;
      const card = /\bcard\b|\bsheet\b/.test(e.className || '') || e.tagName === 'DIALOG' || e.tagName === 'SECTION';
      const ctl = isCtl(e);
      const ok = pill || (card ? [14, 22].includes(rad) || (rad === 0 && r.width >= innerWidth - 2) : ctl ? [10, 6, 14].includes(rad) || rad === 0 && !hasBg && !hasBd : [0, 6, 10, 14, 22].includes(rad));
      if (!ok) why.push(['radius', '모서리 ' + rad + 'px(토큰 ' + (card ? '14 · 22' : ctl ? '10 · 6' : '0 · 6 · 10 · 14 · 22') + ' 밖)']);
    }
    if (hasSh && e !== act && !e.matches(':focus,:focus-within') && !tok.has(cs.boxShadow) && !/inset/.test(cs.boxShadow) && !/0px 0px 0px/.test(cs.boxShadow)) why.push(['shadow', '그림자가 토큰 밖']);
    if (bw[3] >= 3 && bw[3] > bw[1] + 1) why.push(['stripe', '왼쪽 굵은 띠 ' + bw[3] + 'px']);
    if (hasBg && bg.a > 0.9 && !isCtl(e) && r.width >= 120 && r.height >= 40 && !surf.has(cs.backgroundColor)) { const h = hsl(bg); if (h.s >= 35 && h.l <= 55 && h.l >= 12) why.push(['fill', '꽉 찬 진한 바탕(채도 ' + Math.round(h.s) + '% · 밝기 ' + Math.round(h.l) + '%)']); }
    const st = e.getAttribute('style') || '';
    if (/(color|background|shadow|border)[^;]*(#[0-9a-f]{3,8}\b|rgba?\(|hsla?\()/i.test(st)) why.push(['inline', 'style에 색 값을 직접 적음']);
    if (why.length) { bad++; why.forEach(([k, d]) => items.push({ k, d, el: sig(e), txt: (own || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 24) })); }
  }
  return { cand, bad, items };
}
// 화면 하나(또는 창 하나)를 본다. scope = null(화면 전체) | 'dialog[open]'
async function audit(page, scope) { return page.evaluate(auditInPage, scope || null).catch(e => ({ cand: 0, bad: 0, items: [], err: String(e).slice(0, 120) })); }
const KO = { emoji: '이모지 아이콘', font: '글꼴', radius: '모서리', shadow: '그림자', stripe: '왼쪽 굵은 띠', fill: '꽉 찬 진한 바탕', inline: '색 직접 적음' };
// 같은 화면 · 이유 · 요소 모양끼리 묶기
function group(items) { const m = {}; items.forEach(i => { const k = i.k + '|' + i.el + '|' + i.d; m[k] = m[k] ? (m[k].n++, m[k]) : Object.assign({ n: 1 }, i); }); return Object.values(m).sort((a, b) => b.n - a.n); }
module.exports = { audit, auditInPage, KO, group };
