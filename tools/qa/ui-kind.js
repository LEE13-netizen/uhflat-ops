// 청소 유형 단어 · 색(청소표와 같게) + 고정 메모 색 표기 · 길이 시험 (2026-12-05 대표 결정, 테스트 데이터 · 12/2)
//   1. 현황판 칸: 청소가 남은 방에 청소 유형 꼬리표 — 객실청소 #CFE2F3 · 전체재실 #00FFFF · 재실청소 #F7CAAC, 글자 검정 굵게, 단어가 항상 같이
//      어두운 화면에서도 같은 색 · 옛 단어("퇴실 청소 · 전체 청소 · 일반 청소" 유형 표기)는 칸 · 범례 · 줄에 없음
//   2. 프론트 · 키핑 청소 목록: 줄마다 같은 꼬리표. 청소 종류 바꾸기 단추도 청소표 단어
//   3. 청소가 끝났거나 없는 방(완료 · 청소 X): 목록은 색을 채우지 않은 테두리 꼬리표, 현황판 칸에는 붙지 않음 → 재실 청소 완료 파랑(ERR-067)과 한 칸에서 겹치지 않음
//   4. 객실 상세: 단계 바 제목에 꼬리표 · 고정 규칙 상자에 그날 청소 단계 색 + 청소 유형 색
//   5. 고정 메모: 여러 줄 · 200자 입력, 저장 형식은 문자열 그대로, 프론트 · 키핑 줄과 상자에서 잘리지 않고 전부 보임
//   6. 휴대폰 폭(390): 칸 글자가 칸 밖으로 나가지 않음
// 시험 자료의 이름 · 메모는 모두 지어낸 값이다.
const { open, chromium, go, setTime, openStayReq, ctRowsBy } = require('./ui-common.js');
const DAY = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const BG = { out: 'rgb(207, 226, 243)', full: 'rgb(0, 255, 255)', lite: 'rgb(247, 202, 172)' };
const WORD = { out: '퇴실 청소', full: '전체재실', lite: '재실청소' };   // 2026-12-07 화면 글자: 청소표의 "객실청소" = 화면의 "퇴실 청소"(저장 값은 객실청소 그대로)
const OLD = /전체 청소|일반 청소|객실청소/;   // 2026-12-07부터 화면에 "객실청소"는 안내 글(청소표의 객실청소) 말고는 나오지 않는다
const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
const chipsOf = (p, scope) => p.evaluate(sc => [...document.querySelectorAll(sc + ' .kd.out,' + sc + ' .kd.full,' + sc + ' .kd.lite')].filter(e => !e.classList.contains('past')).map(e => { const c = getComputedStyle(e); return { k: ['out', 'full', 'lite'].find(x => e.classList.contains(x)), t: e.textContent.trim(), bg: c.backgroundColor, fg: c.color, w: +c.fontWeight }; }), scope);
const okChips = a => a.length > 0 && a.every(x => x.bg === BG[x.k] && x.fg === 'rgb(0, 0, 0)' && x.w >= 700 && x.t === WORD[x.k]);
const sum = a => ['out', 'full', 'lite'].map(k => WORD[k] + ' ' + a.filter(x => x.k === k).length).join(' · ') + (a[0] ? ` · 예: ${a[0].bg}/${a[0].fg}/${a[0].w}` : '');
const tileOf = (p, id) => p.evaluate(i => { const e = document.querySelector('.rt[data-room="' + i + '"]'); if (!e) return null; const k = e.querySelector('.ts .kd'); return { t: e.querySelector('.ts').textContent.replace(/\s+/g, ' ').trim(), kd: k ? k.textContent : '', cls: e.className, band: ((e.querySelector('.cband') || {}).textContent || '').trim(), a: e.getAttribute('aria-label') }; }, id);
const rowOf = (p, id) => p.evaluate(i => { const b = document.querySelector('.srow [data-id="' + i + '"]'); const r = b && b.closest('.srow'); if (!r) return null; const k = r.querySelector('.sh .kd.out,.sh .kd.full,.sh .kd.lite'); const c = k ? getComputedStyle(k) : null; const s = r.querySelector('.chip.cs');
  return { t: r.innerText.replace(/\s+/g, ' ').trim(), kd: k ? k.textContent : '', past: !!(k && k.classList.contains('past')), bg: c ? c.backgroundColor : '', stage: s ? s.className + '|' + getComputedStyle(s).backgroundColor : '' }; }, id);
const MEMO = '수건만 교체하고 침구는 주 1회(월요일)만 교체합니다.\n쓰레기는 문 앞에 내놓은 것만 수거합니다.\n냉장고 생수 2병을 매일 채워 주십시오. 방 안 물건은 옮기지 않습니다.\n장기 사용 객실이라 가구 배치를 그대로 둡니다. 끝.';

(async () => {
  const b = await chromium.launch();
  const { ctx, page: fo, log } = await open(b, { role: 'fo', time: DAY + 'T10:30:00+09:00' });
  // ---------- 1. 현황판 칸 ----------
  await go(fo, 'board'); await fo.waitForTimeout(500);
  const c1 = await chipsOf(fo, '.bsec .rt');
  rec('1-1 현황판 칸: 청소 유형 꼬리표 = 청소표 단어 + 색(퇴실 청소 #CFE2F3 · 전체재실 #00FFFF · 재실청소 #F7CAAC), 검정 굵은 글자', okChips(c1) && ['out', 'full', 'lite'].every(k => c1.some(x => x.k === k)), sum(c1));
  const ids = await fo.evaluate(() => { const pick = sel => { const e = [...document.querySelectorAll('.bsec .rt')].find(t => t.querySelector(sel)); return e ? e.dataset.room : ''; };
    const inOnly = [...document.querySelectorAll('.bsec .rt.st-in')].find(t => !t.classList.contains('st-oi')); return { out: pick('.kd.out'), full: pick('.kd.full'), lite: pick('.kd.lite'), inOnly: inOnly ? inOnly.dataset.room : '' }; });
  const tO = await tileOf(fo, ids.out), tF = await tileOf(fo, ids.full), tL = await tileOf(fo, ids.lite), tI = ids.inOnly ? await tileOf(fo, ids.inOnly) : null;
  rec('1-2 칸 글자: 상태 단어 + 청소 유형 단어(색만으로 구분하지 않음) · 입실만 있는 방에는 꼬리표 없음', /퇴실 청소$/.test(tO.t) && /^재실 전체재실/.test(tF.t) && /^재실 재실청소/.test(tL.t) && (!tI || !tI.kd), [tO.t, tF.t, tL.t, tI ? tI.t : '(입실만 있는 방 없음)'].join(' / '));
  rec('1-3 읽어 주는 글(aria-label)에도 같은 단어', /퇴실 청소/.test(tO.a) && !/객실청소/.test(tO.a) && /전체재실/.test(tF.a) && /재실청소/.test(tL.a), tF.a);
  const bt = await fo.evaluate(() => { const d = document.querySelector('details.lgd'); if (d) d.open = true; return { tiles: [...document.querySelectorAll('.bsec .rt')].map(e => e.textContent + ' ' + e.getAttribute('aria-label')).join(' '), lg: d ? d.textContent : '', lgk: [...document.querySelectorAll('.lgkd .kd')].map(e => e.textContent).join(',') }; });
  rec('1-4 옛 단어(전체 청소 · 일반 청소)와 "객실청소"가 칸에 없음 · 범례에 청소 유형 3가지(퇴실 청소 · 전체재실 · 재실청소) · 범례에 "청소표의 객실청소" 안내', !OLD.test(bt.tiles) && !/전체 청소|일반 청소/.test(bt.lg) && /청소표의 객실청소/.test(bt.lg) && bt.lgk === '퇴실 청소,전체재실,재실청소', '범례: ' + bt.lgk);
  await fo.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await fo.waitForTimeout(200);
  const c1d = await chipsOf(fo, '.bsec .rt');
  rec('1-5 어두운 화면에서도 같은 색 · 검정 글자', okChips(c1d) && c1d.length === c1.length, sum(c1d));
  await fo.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  // ---------- 2. 프론트 청소 목록 ----------
  await go(fo, 'svc'); await fo.waitForTimeout(500);
  // 2026-12-09 프론트 재실 줄 = 요약 [재실]로 거른 청소표(「재실 청소 요청」 목록 없앰). 표의 꼬리표 글자는 긴 이름(.ctkl)
  const sAll = await ctRowsBy(fo, 'stay');
  const c2s = await fo.evaluate(() => [...document.querySelectorAll('#ctCard tr[data-ctrow] .kd.ctk')].filter(e => !e.classList.contains('past')).map(e => { const c = getComputedStyle(e); return { k: ['out', 'full', 'lite'].find(x => e.classList.contains(x)), t: (e.querySelector('.ctkl') || e).textContent.trim(), bg: c.backgroundColor, fg: c.color, w: +c.fontWeight }; }));
  await fo.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await fo.waitForTimeout(200);
  const c2o = await chipsOf(fo, '#sv-out .srow .sh');
  const n2 = await fo.evaluate(() => ({ o: document.querySelectorAll('#sv-out .srow').length, old: /전체 청소|일반 청소/.test(document.querySelector('.scr, main, body').innerText) }));
  rec('2-1 프론트 재실 줄(청소표)마다 전체재실 · 재실청소 꼬리표(같은 색)', okChips(c2s) && c2s.length === sAll.length && c2s.every(x => x.k !== 'out'), `${c2s.length}/${sAll.length}줄 · ${sum(c2s)}`);
  rec('2-2 프론트 퇴실 줄마다 퇴실 청소 꼬리표(같은 색)', okChips(c2o) && c2o.length === n2.o && c2o.every(x => x.k === 'out'), `${c2o.length}/${n2.o}줄 · ${sum(c2o)}`);
  rec('2-3 프론트 청소 화면 글에 "전체 청소" · "일반 청소"가 없음', !n2.old, n2.old ? '옛 단어가 남아 있음' : '없음');
  // 재실 요청 입력(A = 재실청소 방: 완료까지 / B = 다른 재실 방: 청소 X)
  const [A, B] = sAll.filter(x => /\blite\b/.test(x.kd) && !/ · /.test(x.lab) && !/청소 완료/.test(x.t)).slice(0, 2).map(x => x.id);
  await openStayReq(fo, A);
  const sw = await fo.evaluate(id => { const e = document.querySelector(`.sedit [data-svc="kindfull"][data-id="${id}"]`), w = e && e.closest('.kindsw'); return w ? { btn: e.textContent.trim(), kd: (w.querySelector('.kd') || {}).textContent || '' } : null; }, A);
  rec('2-4 요청 입력 칸의 "청소 종류": 꼬리표 재실청소 · 단추 "전체재실로 변경"', !!sw && sw.kd === '재실청소' && sw.btn === '전체재실로 변경', JSON.stringify(sw));
  await setTime(fo, 'rf-' + A, '11:00'); await setTime(fo, 'rt-' + A, '15:00');
  await fo.locator(`.sedit [data-svc="req"][data-id="${A}"]`).click(); await fo.waitForTimeout(500);
  await openStayReq(fo, B);
  await fo.locator(`.sedit [data-svc="refuse"][data-id="${B}"]`).click(); await fo.waitForTimeout(500);
  await fo.evaluate(() => document.getElementById('dlg').close());
  await ctRowsBy(fo, 'sX');
  const rB = await fo.evaluate(i => { const r = document.querySelector(`#ctCard tr[data-ctrow="${i}"]`), k = r && r.querySelector('.kd.ctk'); return k ? { kd: (k.querySelector('.ctkl') || k).textContent.trim(), past: k.classList.contains('past'), bg: getComputedStyle(k).backgroundColor } : null; }, B);
  rec('2-5 청소 X로 한 방: 꼬리표가 색을 채우지 않은 테두리(오늘 청소 없음) · 단어는 그대로', !!rB && rB.past && rB.kd === '재실청소' && rB.bg !== BG.lite, rB ? `${rB.kd} past=${rB.past} bg=${rB.bg}` : '줄 없음');

  // ---------- 3. 키핑 목록 · 완료 ----------
  const { page: hk } = await open(b, { role: 'hk', time: DAY + 'T10:40:00+09:00', keep: ctx });
  await go(hk, 'svc'); await hk.waitForTimeout(500);
  const c3 = await chipsOf(hk, '.srow .sh');
  const h2 = await hk.evaluate(() => [...document.querySelectorAll('#sv-out h2, #sv-stay h2')].map(e => e.childNodes[0].textContent.trim()).join(' / '));
  rec('3-1 키핑 청소 줄에도 같은 꼬리표(퇴실 청소 · 재실청소)', okChips(c3) && c3.some(x => x.k === 'out') && c3.some(x => x.k !== 'out'), sum(c3));
  const rA = await rowOf(hk, A);
  rec('3-2 키핑 줄(요청 받은 재실): 꼬리표 재실청소(채움) + 요청 시간', !!rA && rA.kd === '재실청소' && !rA.past && rA.bg === BG.lite && /11:00~15:00/.test(rA.t), rA ? rA.t.slice(0, 70) : '줄 없음');
  await hk.locator(`.srow [data-svc="done"][data-id="${A}"]`).first().click(); await hk.waitForTimeout(600);
  const rA2 = await rowOf(hk, A);
  rec('3-3 재실 청소 완료 뒤: 단계 = 청소 완료(파랑) · 유형 꼬리표는 테두리만(파랑과 겹치지 않음)', !!rA2 && /cs-sok/.test(rA2.stage) && /rgb\(77, 163, 255\)/.test(rA2.stage) && rA2.past && rA2.bg !== BG.lite && rA2.kd === '재실청소', rA2 ? `${rA2.kd} past=${rA2.past} bg=${rA2.bg} · ${rA2.stage}` : '줄 없음');
  await go(hk, 'board'); await hk.waitForTimeout(500);
  const tA = await tileOf(hk, A), tB = await tileOf(hk, B);
  rec('3-4 현황판 칸: 청소 완료한 재실(파랑) · 청소 X 방에는 유형 꼬리표가 없음', !!tA && !tA.kd && /sg-sok/.test(tA.cls) && /청소 완료/.test(tA.band) && !!tB && !tB.kd, `완료 방 "${tA && tA.t}" 띠 "${tA && tA.band}" · 청소 X 방 "${tB && tB.t}"`);
  rec('3-5 단락 제목(퇴실 청소 · 재실 청소)은 그대로(유형 이름이 아니라 묶음 이름)', /퇴실 청소/.test(h2) && /재실 청소/.test(h2), h2);

  // ---------- 4. 객실 상세 · 고정 규칙 상자 ----------
  await go(fo, 'board'); await fo.waitForTimeout(400);
  await fo.evaluate(id => document.querySelector('.rt[data-room="' + id + '"]').click(), ids.full); await fo.waitForTimeout(400);
  const d1 = await fo.evaluate(() => { const h = document.querySelector('#dlg .steph'), k = h && h.querySelector('.kd'); return { head: h ? h.innerText.replace(/\s+/g, ' ') : '', kd: k ? k.textContent : '', bg: k ? getComputedStyle(k).backgroundColor : '', steps: [...document.querySelectorAll('#dlg ol.steps li span')].map(e => e.textContent).join('>'), side: [...document.querySelectorAll('#dlg .steps2 button')].map(e => e.textContent).join(',') }; });
  rec('4-1 객실 상세 단계 바: 제목에 전체재실 꼬리표(하늘) · 단계 이름과 바꾸기 단추도 청소표 단어', d1.kd === '전체재실' && d1.bg === BG.full && /전체재실/.test(d1.steps) && /재실청소로 바꾸기/.test(d1.side) && !OLD.test(d1.head + d1.steps + d1.side), `${d1.head} · ${d1.steps} · ${d1.side}`);
  await fo.click('#dlg [data-crule="edit"]'); await fo.waitForTimeout(300);
  const ta = await fo.evaluate(() => { const e = document.getElementById('crMemo'); return { tag: e.tagName, max: e.maxLength, rows: e.rows }; });
  rec('5-1 고정 메모 입력 칸: 여러 줄(textarea) · 200자', ta.tag === 'TEXTAREA' && ta.max === 200 && ta.rows >= 3, JSON.stringify(ta));
  await fo.check('#cruleForm input[name="crMode"][value="memo"]'); await fo.fill('#crMemo', MEMO + '가'.repeat(80)); await fo.waitForTimeout(150);
  const cnt = (await fo.locator('#crCnt').innerText()).trim();
  await fo.click('#cruleForm button[type=submit]'); await fo.waitForTimeout(700);
  const saved = await fo.evaluate(id => ((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').cleanRules || {})[id] || {}).memo, ids.full);
  rec('5-2 저장: 문자열 그대로 · 줄바꿈 유지 · 200자를 넘는 글은 200자까지만', typeof saved === 'string' && saved.length === 200 && saved.startsWith(MEMO.slice(0, 60)) && saved.split('\n').length === 4, `길이 ${saved && saved.length} · 줄 ${saved && saved.split('\n').length} · 글자 수 표시 "${cnt}"`);
  const box = await fo.evaluate(() => { const x = document.querySelector('#dlg .crule'), st = x.querySelector('.crst'), m = x.querySelector('.vipn'), c = getComputedStyle(m), cs = st && st.querySelector('.chip.cs'), kd = st && st.querySelector('.kd');
    return { st: st ? st.innerText.replace(/\s+/g, ' ') : '', cs: cs ? cs.className : '', kd: kd ? kd.textContent : '', kbg: kd ? getComputedStyle(kd).backgroundColor : '', memo: m.textContent, ws: c.whiteSpace, to: c.textOverflow, fit: m.scrollWidth <= m.clientWidth + 1, lines: Math.round(m.getBoundingClientRect().height / parseFloat(c.lineHeight || 20)) }; });
  rec('4-2 고정 규칙 상자: 그날 청소 단계 색 + 청소 유형 색 · 단어(현황판과 같은 색)', /12\/02 청소/.test(box.st) && /cs-(pre|wait|ing|chk|ok|sok|x)/.test(box.cs) && box.kd === '전체재실' && box.kbg === BG.full, `${box.st} · ${box.cs} · ${box.kbg}`);
  rec('5-3 상자의 고정 메모: 200자 전부 · 줄바꿈 그대로 · 말줄임 없음', box.memo === saved && box.ws === 'pre-wrap' && box.to !== 'ellipsis' && box.fit && box.lines >= 4, `길이 ${box.memo.length} · white-space ${box.ws} · 줄 ${box.lines}`);
  const flat = saved.replace(/\s+/g, ' ');
  await tab(fo, 'svc');
  const rF0 = (await ctRowsBy(fo, 'stay')).find(x => x.id === ids.full), rF = rF0 && Object.assign({}, rF0, { kd: /\bfull\b/.test(rF0.kd) ? '전체재실' : rF0.kd });   // 청소표 줄(데스크톱 = 요청 시간 칸 아래)
  rec('5-4 프론트 재실 줄(청소표): 고정 메모가 잘리지 않고 전부 보임', !!rF && rF.t.includes(flat) && rF.kd === '전체재실', rF ? `줄 글 ${rF.t.length}자 · 메모 끝 "${flat.slice(-12)}" 포함 ${rF.t.includes(flat.slice(-12))}` : '줄 없음');
  // 키핑 화면: 요청을 넣어 할 청소로 올린 뒤 줄에서 메모 확인
  await openStayReq(fo, ids.full);
  await setTime(fo, 'rf-' + ids.full, '12:00'); await setTime(fo, 'rt-' + ids.full, '16:00');
  await fo.locator(`.sedit [data-svc="req"][data-id="${ids.full}"]`).click(); await fo.waitForTimeout(500);
  await hk.reload(); await hk.waitForTimeout(700); await tab(hk, 'svc');
  const hm = await hk.evaluate(id => { const b = document.querySelector('.srow [data-id="' + id + '"]'); const r = b && b.closest('.srow'); if (!r) return null; return { t: r.innerText.replace(/\s+/g, ' ').trim(), over: r.scrollWidth > r.clientWidth + 1, kd: (r.querySelector('.sh .kd') || {}).textContent || '', ell: [...r.querySelectorAll('*')].some(e => getComputedStyle(e).textOverflow === 'ellipsis' && /고정 메모/.test(e.textContent)) }; }, ids.full);
  rec('5-5 키핑 청소 줄: 고정 메모 200자 전부 · 말줄임 없음 · 줄이 화면 밖으로 넘치지 않음 · 꼬리표 전체재실', !!hm && hm.t.includes(flat) && !hm.ell && !hm.over && hm.kd === '전체재실', hm ? `줄 글 ${hm.t.length}자 · 넘침 ${hm.over} · 말줄임 ${hm.ell}` : '줄 없음');

  // ---------- 6. 휴대폰 폭 ----------
  const { ctx: mctx, page: m } = await open(b, { role: 'hk', time: DAY + 'T10:30:00+09:00', mobile: true });
  await go(m, 'board'); await m.waitForTimeout(500);
  const fit = await m.evaluate(() => { const bad = []; let n = 0; document.querySelectorAll('.bsec .rt').forEach(e => { const k = e.querySelector('.ts .kd'); if (!k) return; n++; const a = k.getBoundingClientRect(), t = e.getBoundingClientRect(); if (a.right > t.right - 2 || a.width < 20) bad.push(e.dataset.room); }); return { n, bad, doc: document.documentElement.scrollWidth <= innerWidth + 1 }; });
  rec('6-1 휴대폰 폭: 칸의 청소 유형 꼬리표가 칸 밖으로 나가지 않음 · 화면 가로 넘침 없음', fit.n > 0 && !fit.bad.length && fit.doc, `꼬리표 ${fit.n}개 · 넘친 칸 ${fit.bad.length} · 가로 넘침 없음 ${fit.doc}`);
  await go(m, 'svc'); await m.waitForTimeout(500);
  const c6 = await chipsOf(m, '.srow .sh');
  rec('6-2 휴대폰 키핑 청소 줄: 같은 꼬리표 · 같은 색', okChips(c6), sum(c6));
  await mctx.close();

  const bad = log.filter(x => /pageerror/.test(x));
  rec('화면 오류 없음(프론트 · 키핑)', !bad.length, bad.join(' | ') || '없음');
  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n== 청소 유형 단어 · 색 + 고정 메모: ${pass}/${R.length} 통과 ==`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
