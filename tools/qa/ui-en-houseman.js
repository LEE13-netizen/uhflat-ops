// 하우스맨 영어 화면(2026-12-28 대표 지시 영어 가이드북) — 커맨드 센터 · 청소표 · 인스펙 · 객실 창 · 보내기에 한국어 · 섞인 말이 남지 않는지
//   ① 하우스맨 영어 화면(360폭 휴대폰)을 차례로 열며 남은 한글 0 · 가로 넘침 0
//   ② 사전: 두 글자 낱말은 긴 말 · 이름 속을 바꾸지 않음(끝난 → To난, 정재실 → 정In-house 막기) · 숫자가 낀 말은 통째로
//   ③ 사람이 쓴 글(data-noi18n: 채팅 본문 · 이름)은 그대로, 그 안의 결과 줄(.chres)만 영어
//   ④ 같은 한국어 「오늘 가능」: 빌려주는 물건 = Available today, 시설 = Can fix today
//   ⑥ 그때만 나오는 글(인수인계 받음 · 린넨 적기 창 · 걸린 시간) 한글 0
//   ⑤ 한국어 화면에서는 사전이 아무것도 바꾸지 않음
// 이름 · 업무는 모두 지어낸 시험 값이다
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const NAMES = ['박하우스', '정재실', '한국어', '이프론', '장기형 숙소(판매불가)', '창고'];   // 사람 이름 · 객실 타입 이름(시험 자료)은 옮기지 않는다
const left = p => p.evaluate(N => { document.querySelectorAll('div, section').forEach(e => { if (/^서버에 연결|^Not connected/.test(e.textContent.trim())) e.remove(); });   // 시험판(서버 없음)에만 나오는 안내
  const out = [], K = /[가-힣]/, d = document.querySelector('dialog[open]'), w = document.createTreeWalker(d || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const e = n.parentElement; if (!e || /^(SCRIPT|STYLE)$/.test(e.nodeName) || !e.getClientRects().length || e.closest('details:not([open]) > :not(summary)') || e.closest('.svhelp, .offbox, #offBox, .off')) continue; let t = n.nodeValue; N.forEach(x => { t = t.split(x).join(''); }); if (K.test(t)) out.push(t.trim().slice(0, 50)); }
  (d || document).querySelectorAll('[placeholder]').forEach(e => { if (e.getClientRects().length && K.test(e.placeholder)) out.push('(칸) ' + e.placeholder); });
  return [...new Set(out)]; }, NAMES);
(async () => {
  const b = await chromium.launch();
  const { page: p, ctx } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T10:30:00+09:00', bmode: 'plan' });
  { const L = await p.evaluate(() => { const t = document.body.innerText; OPS.I18n.set('ko'); return t === document.body.innerText; }); rec('⑤ 한국어 화면', L, '사전을 불러도 글자 그대로'); }
  const T = await p.evaluate(() => ['끝난 업무 표', '정재실', '퇴실 뒤 +2 · 1007', '본관 근무', '시작 09:50 · 끝 10:10(20분)', '요청 Kim · 프론트 · 10:30 (0분 전)', '오늘 가능', '오늘 조치 가능'].map(OPS.I18n.tr));
  rec('② 낱말 경계', !/To난/.test(T[0]) && T[1] === '정재실', T.slice(0, 2).join(' | '));
  rec('② 통째로', T[2] === '+2 after check-out · 1007' && T[3] === 'Main' && T[4] === 'Start 09:50 · end 10:10 (20 min)' && T[5] === 'Asked by Kim · Front · 10:30 (0 min ago)', T.slice(2, 6).join(' | '));
  await p.evaluate(() => {
    window.OPS.Auth = { kind: 'personal', role: 'staff', dept: 'HK', uid: 'u-hm', name: '박하우스', title: '하우스맨', owner: false, head: false, lead: false, admin: false, hbKnown: true, homeB: 'main', allowed: ['HK'], deptName: '키핑', lock() {} };
    localStorage.setItem('opsFrameUi:lang', 'en');
    const h = document.createElement('div'); h.id = 'zzc'; h.innerHTML = '<div data-noi18n>본관 1006 청소 완료<div class="chres">→ 시설 · 본관 1006 · <b>접수</b> <button>완료</button></div></div>'; document.body.appendChild(h);
    OPS.I18n.set('en');
  });
  await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; });
  await p.waitForTimeout(600);
  const C = await p.evaluate(() => { const e = document.querySelector('#zzc'), t = [e.firstChild.firstChild.nodeValue, e.querySelector('.chres').textContent]; e.remove(); return t; });
  rec('③ 채팅', C[0] === '본관 1006 청소 완료' && C[1] === '→ Engineering · Main 1006 · Received Done', C.join(' / '));
  rec('④ 오늘 가능', T[6] === 'Available today' && T[7] === 'Can fix today', T.slice(6).join(' | '));
  await p.setViewportSize({ width: 360, height: 780 });
  const shut = () => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const look = async id => { await p.waitForTimeout(500); const L = await left(p), o = await p.evaluate(() => { const d = document.querySelector('dialog[open]') || document.documentElement; return d.scrollWidth - d.clientWidth; }); rec('① ' + id, !L.length && o <= 1, L.length ? '남은 한글: ' + L.slice(0, 20).join(' | ') : `한글 0 · 가로 넘침 ${o}`); };
  await p.evaluate(() => { const s = document.querySelector('[data-duty="start"]'); s && s.click(); }); await p.waitForTimeout(500); await shut();
  const tab = async k => { await p.evaluate(k => { const e = [...document.querySelectorAll(`button[data-tab="${k}"]`)][0]; e && e.click(); }, k); await p.waitForTimeout(600); await shut(); };
  await tab('svc'); await p.evaluate(() => { const e = [...document.querySelectorAll('#view button')].find(x => /^All\b/.test(x.textContent.trim())); e && e.click(); });
  await p.waitForTimeout(500); await p.evaluate(() => { for (const e of document.querySelectorAll('#view details')) e.open = true; });
await look('청소표');
  await p.evaluate(() => { const e = [...document.querySelectorAll('#view button')].find(x => /^\d{3,4}\b/.test(x.textContent.trim())); e && e.click(); }); await look('객실 창');
  await p.evaluate(() => { const e = document.querySelector('#roomNew'); e && e.click(); }); await look('보내기');
  await shut();
  // 2026-12-28 다음 판: 처리 대기 · 운영판 · 재고 · 인수인계 기록 — 접힌 설명까지 펴서 본다
  for (const [k, n] of [['work', '처리 대기'], ['board', '운영판'], ['desk', '재고'], ['shift', '인수인계 기록']]) { await tab(k); await p.evaluate(() => { for (const e of document.querySelectorAll('#view details')) e.open = true; }); await look(n); }
  { const V = await p.evaluate(() => ['받는 사람: 키핑 · 본관 · 다음 근무(07:00부터)', '아직 아무도 받지 않음', '사유를 고르세요', '오염 3장 · 분실 1장', '분', '지금 2개뿐입니다.'].map(OPS.I18n.tr)); rec('⑥ 상황에 따라 나오는 글', !V.some(t => /[가-힣]/.test(t)), V.join(' | ')); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `ui-en-houseman: ${f}개 실패` : `ui-en-houseman: ALL PASS (${R.length})`); process.exit(f ? 1 : 0);
})();
