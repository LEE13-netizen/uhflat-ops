// 「DB 명단」 WINGS 대조 화면(settle/db.html + settle/db-recon.js) — 2026-12-09 대표 결정 138 = 가(시안 tools/mock/대조결과-시안.png대로)
//   ① 윙스 파일만 올리면(예약표 파일 없이, 132 = 가) OPS 전체 고객 목록과 대조: 불일치 n건 · 묶음 순서 · 시트 값 ← WINGS 값 · 고칠 곳
//   ② 개인정보: 이름 · 전체 예약번호는 줄을 펼쳤을 때만(장부 볼 사람만), 접으면 화면에서 지움 · 이 기기 저장 · 감사 기록에 없음
//   ③ [확인함] = 감사 기록(값 없이) 뒤 목록에서 빠지고, 같은 파일을 다시 올려도 빠진 채 · ④ 목록이 비면 대조하지 않음 · 모두 맞으면 정상 완료
//   ⑤ 휴대폰 폭 · 예약표만 올리면 안내. 가짜 자료만 쓴다(시험판 = 로그인 없는 로컬 주소, 목록은 opsSettleLocal:guestList)
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => {
  const f = /xlsx/.test(r.request().url()) ? W + '/node_modules/xlsx/dist/xlsx.full.min.js' : W + '/node_modules/node-forge/dist/forge.min.js';
  return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue();
});
const NAME = ['GuestSecretAlpha', 'GuestSecretBeta'], RES = ['AGD70001234', 'AGD70005678', 'AGD70009012', 'AGD70003456', 'AGD70007777'];
const LIST = { full: true, lastSync: '2026-12-09T05:20:00Z', rows: [
  { room: 'main-1203', ci: '2026-12-01', out: '2026-12-04', platform: '아고다', state: 'future', sheetPos: '본관 412', resLast4: '5678', resKey: RES[1], name: NAME[1], src: 'sheet' },
  { room: 'annex-306', ci: '2026-12-05', out: '2026-12-06', platform: '아고다', state: 'future', sheetPos: '신관 88', resLast4: '9012', resKey: RES[2], name: NAME[1], src: 'sheet' },
  { room: 'main-710', ci: '2026-12-11', out: '2026-12-12', platform: '아고다', state: 'stay', sheetPos: null, resLast4: '3456', resKey: RES[3], name: NAME[1], src: 'sheet' },
  { room: 'main-801', ci: '2026-12-15', out: '2026-12-16', platform: '아고다', state: 'future', sheetPos: null, resLast4: '7777', resKey: RES[4], name: NAME[0], src: 'sheet' },
  { room: 'main-605', ci: '2026-11-10', out: '2026-11-12', platform: '아고다', state: 'out', sheetPos: null, resLast4: '6060', src: 'sheet' }] };   // 윙스 파일 범위 밖(날짜 고르기 시험)
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await libs(ctx); await ctx.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const d = document.getElementById('cmpOld'); if (d) d.open = true; }));   // 결정 519: 예전 대조는 접혀 있음 — 이 시험은 펼친 상태
  const pg = await ctx.newPage(); const log = [];
  pg.on('console', m => log.push(m.text())); pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); });
  await pg.goto(BASE + 'settle/db.html?grade=staff'); await pg.waitForTimeout(800);
  await pg.evaluate(L => { localStorage.clear(); localStorage.setItem('opsSettleLocal:guestList', JSON.stringify(L)); }, LIST);
  await pg.reload(); await pg.waitForTimeout(1000);
  // 가짜 윙스 파일(시안 네 줄 + 맞는 줄 1 + 윙스 취소 1)
  const mk = rows => pg.evaluate(rows => {
    const X = XLSX, aoa = [['전체 고객 목록'], ['UH FLAT 서초'], [], ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적', 'OTA번호']].concat(rows.map((r, i) => { const x = r.slice(); x.push(x[1]); x[1] = 'WS00089' + String(13 + i).padStart(2, '0'); return x; }));   // 2026-12-22: 실제 윙스처럼 「예약번호」 = 윙스 자체 번호, 플랫폼 번호는 「OTA번호」
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Sheet1');
    return Array.from(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })));
  }, rows);
  const WROWS = [
    ['RS', 'AGD70001234', '518', 'GuestSecretAlpha', '2026-12-20', '2026-12-21', 1, 'A', 90000, '2026-12-01', '(서초) 아고다', 'KOR'],   // 예약표에 없음
    ['RS', RES[1], '1203', NAME[1], '2026-12-01', '2026-12-03', 2, 'A', 180000, '2026-11-20', '(서초) 아고다', 'KOR'],                  // 박수
    ['RS', RES[2], '30305', NAME[1], '2026-12-05', '2026-12-06', 1, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR'],                // 객실(신관 305)
    ['취소', RES[3], '710', NAME[1], '2026-12-11', '2026-12-12', 1, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR'],                  // 상태
    ['RS', RES[4], '801', NAME[0], '2026-12-15', '2026-12-16', 1, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR'],                    // 맞음
    ['취소', 'AGD70000001', '902', NAME[0], '2026-12-16', '2026-12-17', 1, 'A', 0, '2026-11-20', '(서초) 아고다', 'KOR']];               // 윙스 취소 · 목록 없음 = 알리지 않음
  const wings = await mk(WROWS);
  // 2026-12-16 전체 불일치 목록은 기본 접힘 — 사람처럼 [펼치기]를 누른 뒤 본다(fold = false면 접힌 채로 둠)
  const openRc = () => pg.evaluate(() => { const b = document.getElementById('rcMore'); if (b && !b.hidden && b.getAttribute('aria-expanded') !== 'true') b.click(); });
  const put = async (bytes, name, fold) => { await pg.evaluate(async ([b2, n]) => { await window.__settleDbTake([new File([new Uint8Array(b2)], n)]); }, [bytes, name || 'wings-dec.xlsx']); if (!fold) { await pg.waitForTimeout(300); await openRc(); } };
  await put(wings, null, true); await pg.waitForSelector('#rcCard:not([hidden]) .verdict', { timeout: 15000 }).catch(() => {});
  { const f = await pg.evaluate(() => ({ btn: !document.getElementById('rcMore').hidden, txt: document.getElementById('rcMore').textContent, fold: document.getElementById('rcFold').hidden, verdict: !!document.querySelector('#rcVerdict .verdict'), h: document.documentElement.scrollHeight }));
    rec('(12/16 대표 지적) 틀린 줄 전체 목록은 기본 접힘 — 판정 한 줄은 보이고 [틀린 줄 전체 펼치기 (4건 · 날짜별은 위에서)]', f.btn && f.fold && f.verdict && /틀린 줄 전체 펼치기 \(4건 · 날짜별은 위에서\)/.test(f.txt), JSON.stringify(f));
    await openRc(); await pg.waitForTimeout(200);
    const f2 = await pg.evaluate(() => ({ fold: document.getElementById('rcFold').hidden, txt: document.getElementById('rcMore').textContent, h: document.documentElement.scrollHeight }));
    rec('[펼치기] → 지금처럼 전체 목록 · 단추는 [접기]', !f2.fold && /접기/.test(f2.txt) && f2.h > f.h, JSON.stringify({ before: f.h, after: f2.h, txt: f2.txt })); }
  const v1 = await pg.evaluate(() => ({ verdict: document.getElementById('rcVerdict').innerText.replace(/\s+/g, ' ').trim(), title: document.getElementById('rcTitle').textContent,
    base: document.getElementById('rcBase').textContent, groups: [...document.querySelectorAll('.rcg')].map(x => x.textContent), lines: [...document.querySelectorAll('.rcl > li')].map(x => x.innerText.replace(/\s+/g, ' ').trim()),
    res: !document.getElementById('resCard').hidden, steps: document.getElementById('steps').textContent.replace(/\s+/g, ' ') }));
  rec('윙스만 올려도 대조 + 16열 변환 카드가 바로 나옴(예약표 파일 없이, 2026-12-17 대표 지시)', v1.res && v1.lines.length > 0, `변환 카드 ${v1.res ? '보임' : '숨김'} · 줄 ${v1.lines.length}`);
  rec('판정 한 줄 = 틀린 줄 4건 + 종류별 수', /틀린 줄 4건/.test(v1.verdict) && /누락 1 · 날짜 · 박수 1 · 객실 1 · 상태 1/.test(v1.verdict), v1.verdict);
  rec('제목 · 기준 줄(목록 반영 시각 · 입실 범위 · 윙스 파일)', /^틀린 줄\(윙스 ↔ 예약표\) · 12월/.test(v1.title) && /기준: 예약표\(OPS 반영 /.test(v1.base) && !/OPS 전체 고객 목록/.test(v1.base) && /wings-dec\.xlsx/.test(v1.base), v1.title + ' | ' + v1.base);
  { const bl = await pg.evaluate(() => (document.getElementById('rcBasis') || {}).textContent || '');
    rec('(12/22) 짝 맞춘 근거 한 줄 = OTA번호 칸 · OTA번호 같음 n · 윙스 자체 번호 · 방 · 입실일만', /OTA번호 있는 줄 6\/6/.test(bl) && /OTA번호 같음 4/.test(bl) && /윙스 자체 번호 같음 0/.test(bl), bl); }
  rec('묶음 순서 = 누락 → 날짜 · 박수 → 객실 → 상태', v1.groups.join(',') === '누락,날짜 · 박수,객실,상태', v1.groups.join(','));
  rec('줄 모양: 518호 · 12/20 윙스 AGD70001234(OTA번호 전체, 결정 453) / OPS 손님 목록에 없음 ← WINGS 있음 · 고칠 곳 = 메모 확인', /518호 · 12\/20 윙스 AGD70001234/.test(v1.lines[0]) && !/WS00089/.test(v1.lines[0]) && /OPS 손님 목록에 없음 ← WINGS 있음/.test(v1.lines[0]) && /메모/.test(v1.lines[0]), v1.lines[0]);
  rec('박수 줄: 예약표 3박 ← WINGS 2박 · 고칠 곳 예약표 본관 412행', /박수: 예약표 3박 ← WINGS 2박/.test(v1.lines[1]) && /고칠 곳: 예약표 본관 412행/.test(v1.lines[1]), v1.lines[1]);
  rec('객실 · 상태 줄', /호수: 예약표 신관 306호 ← WINGS 신관 305호/.test(v1.lines[2]) && /상태: 예약표 투숙 ← WINGS 취소/.test(v1.lines[3]), v1.lines[2] + ' | ' + v1.lines[3]);
  rec('다음 할 일: 복사가 먼저 → 틀린 줄 4건 확인(2026-12-22 대표 지시, 예약표 파일 다시 올리기 안내 없음)', /날짜별 DB 복사/.test(v1.steps) && /틀린 줄 4건 확인/.test(v1.steps) && !/예약표 파일도 함께 올리기/.test(v1.steps), v1.steps.slice(0, 120));
  // [2026-12-17 진단 6 · 7] 맨 위 검정 한 줄 · 이름("예약표" · "틀린 줄") · 카드 순서 = 단계 순서(① 올리기 → ② 틀린 줄 → ③ 날짜별 · 복사)
  { const L = await pg.evaluate(() => { const vis = e => e && !e.hidden && e.offsetParent !== null; const lead = document.querySelector('main .lead');
      const cards = [...document.querySelectorAll('main > section.card, #cmpOld > section.card')].filter(vis).map(e => (e.querySelector('h2') || {}).textContent || '');
      const txt = document.querySelector('main').innerText;
      return { first: document.querySelector('main').firstElementChild === lead, lead: lead ? lead.innerText.replace(/\s+/g, ' ') : '', steps: !!(lead && lead.querySelector('#steps')), bg: lead ? getComputedStyle(lead).backgroundColor : '', fg: lead ? getComputedStyle(lead).color : '', cards, old: /불일치|어긋남|OPS 전체 고객 목록|WINGS 대조|16열/.test(txt) }; });
    rec('(진단 6 · 12/18 설명 없애기) 맨 위 검정 칸 = 단계 ①②③만(설명 문장 없음) · 화면 글에 옛 이름(불일치 · 어긋남 · OPS 전체 고객 목록 · WINGS 대조 · 16열) 없음',
      L.first && !/맞대어|DB 시트용/.test(L.lead) && L.steps && /① 윙스 파일/.test(L.lead) && L.bg !== L.fg && !L.old, JSON.stringify(L).slice(0, 400));
    const ix = k => L.cards.findIndex(t => t.startsWith(k));
    const od = ['① 윙스', '날짜별 DB 복사', '날짜별 명단', '16칸 명단 전체', '틀린 줄'].map(ix); rec('(결정 519) 카드 순서 = ① 윙스 파일 올리기 → 날짜별 DB 복사 → 날짜별 명단 → 16칸 명단 전체 → (접힘) 예전 대조', od.every((v, i) => v >= 0 && (!i || v > od[i - 1])), L.cards.join(' | ')); }
  // [2026-12-25 결정 519] 처음에는 예전 대조가 접혀 있고, 날짜별 명단에도 틀린 줄(빨강)이 섞이지 않음 · 예약 검수는 일일 정산으로 안내
  { const go = o => pg.evaluate(async o => { document.getElementById('cmpOld').open = o; await new Promise(r => setTimeout(r, 150)); const T = q => document.querySelector(q).textContent.replace(/\s+/g, ' '), a = document.querySelector('#toDay a'); return { t: T('#steps') + T('#dts') + T('#dVerdict') + T('#dBody') + T('#dateSub'), red: document.querySelectorAll('#dBody .dbad').length, sees: document.getElementById('rcVerdict').checkVisibility({ contentVisibilityAuto: true }), sum: document.querySelector('#cmpOld summary').checkVisibility(), to: a.href, say: T('#toDay') }; }, o);
    const c = await go(false); await pg.screenshot({ path: `${process.env.S || '.'}/shots/settle-dblist.png`, fullPage: true }).catch(() => {}); const o = await go(true); rec('(결정 519) 접으면 틀린 줄 말 · 빨간 줄이 없고 일일 정산 안내, 펼치면 예전 그대로', !/틀린 줄/.test(c.t) && !c.red && c.sum && /\/settle\/$/.test(c.to) && /일일 정산/.test(c.say) && /틀린 줄 4건/.test(o.t) && o.red > 0, JSON.stringify([c.t.slice(0, 160), o.red])); }
  // [2026-12-15 결정 248~250] 날짜별 명단: 체크인 날짜마다 본관 · 신관 · 어긋남, 처음 고른 날 = 어긋남 있는 첫 날(12/1), 이름 없음(예약번호 뒤 4자리만)
  { const d = await pg.evaluate(() => window.__settleDbDays && window.__settleDbDays());
    const ui = await pg.evaluate(() => ({ shown: !document.getElementById('dateCard').hidden, chips: [...document.querySelectorAll('#dts .dt')].map(b => b.innerText.replace(/\s+/g, ' ').trim()), sel: (document.querySelector('#dts .dt[aria-pressed="true"]') || {}).dataset?.dt,
      verdict: document.getElementById('dVerdict').innerText.replace(/\s+/g, ' ').trim(), sub: [...document.querySelectorAll('#dBody tr.dsub')].map(t => t.innerText.replace(/\s+/g, ' ').trim()) }));
    const day = ci => (d && d.days.find(x => x.ci === ci)) || {};
    rec('날짜별 명단: 체크인 날짜 6개(12/1 · 12/5 · 12/11 · 12/15 · 12/16 · 12/20) · 처음 고른 날 = 어긋남 있는 첫 날 12/1(250)', ui.shown && d && d.days.length === 6 && d.first === '2026-12-01' && ui.sel === '2026-12-01', JSON.stringify({ first: d && d.first, sel: ui.sel, n: d && d.days.length }));
    rec('날짜별 동 구분 · 어긋남 수: 12/1 본관 1 ⚠1 · 12/5 신관 1 ⚠1 · 12/15 본관 1 맞음 · 12/16 윙스 취소 = 알림 없음', day('2026-12-01').main === 1 && day('2026-12-01').bad === 1 && day('2026-12-05').annex === 1 && day('2026-12-05').bad === 1 && day('2026-12-15').bad === 0 && day('2026-12-15').main === 1 && day('2026-12-16').bad === 0, JSON.stringify(d && d.days));
    rec('그날 판정 한 줄 + 줄 아래 어긋남 · 고칠 곳(박수 · 예약표 본관 412행)', /12\/1 \(.\) 체크인 — 틀린 줄 · 확인 필요 1건/.test(ui.verdict) && ui.sub.some(t => /박수: 예약표 3박 ↔ WINGS 2박/.test(t) && /고칠 곳: 예약표 본관 412행/.test(t)), ui.verdict + ' | ' + ui.sub.join(' / '));
    await pg.click('#dts [data-dt="2026-12-05"]'); await pg.click('#dseg [data-dfil="main"]');
    const u2 = await pg.evaluate(() => ({ sel: (document.querySelector('#dts .dt[aria-pressed="true"]') || {}).dataset?.dt, body: document.getElementById('dBody').innerText.replace(/\s+/g, ' ').trim() }));
    await pg.click('#dseg [data-dfil="annex"]');
    const u3 = await pg.evaluate(() => document.getElementById('dBody').innerText.replace(/\s+/g, ' ').trim());
    rec('날짜 · 동 고르기: 12/5 본관 = 줄 없음, 신관 = 신관 305호 · 객실 어긋남', u2.sel === '2026-12-05' && /줄이 없습니다/.test(u2.body) && /신관 305호/.test(u3) && /호수/.test(u3), u2.body.slice(0, 60) + ' | ' + u3.slice(0, 120));
    await pg.click('#dseg [data-dfil="all"]'); await pg.click('#dts [data-dt="2026-12-01"]'); }
  // 2026-12-22 결정 453: 비교 화면의 예약번호는 전체로 보임(윙스 = 올린 파일 OTA번호) — 이름은 펼치기 전 화면에 없고, 번호 · 이름 모두 이 기기 저장에는 없음
  const secret = () => pg.evaluate(([N, S]) => { const st = Object.keys(localStorage).filter(k => k !== 'opsSettleLocal:guestList').map(k => localStorage.getItem(k)).join('\n'), all = st + '\n' + document.body.innerHTML;
    return N.filter(x => all.includes(x)).concat(S.filter(x => st.includes(x))); }, [NAME, RES.concat(['AGD70000001'])]);
  const leak0 = await secret();
  rec('펼치기 전: 이름은 화면 · 이 기기 저장에 없음, 예약번호(453 전체 표시)는 이 기기 저장에 없음', leak0.length === 0, leak0.join(',') || '없음');
  await pg.click('.rcl > li:nth-child(1) .rch'); await pg.waitForTimeout(200);
  const open1 = await pg.evaluate(() => document.querySelector('.rcl > li .rcd').innerText);
  rec('줄을 누르면 양쪽 원래 값(장부 볼 사람 = 이름 포함)', /WINGS/.test(open1) && /GuestSecretAlpha/.test(open1) && /예약표 없음/.test(open1), open1.replace(/\s+/g, ' ').slice(0, 120));
  await pg.click('.rcl > li:nth-child(1) .rch'); await pg.waitForTimeout(200);
  const leak1 = await secret();
  rec('다시 누르면 접히고 이름이 화면에서 지워짐', leak1.length === 0, leak1.join(',') || '없음');
  // [확인함]
  await pg.click('.rcl > li:nth-child(1) [data-ack]'); await pg.waitForTimeout(400);
  const v2 = await pg.evaluate(() => ({ verdict: document.getElementById('rcVerdict').innerText.replace(/\s+/g, ' '), notes: (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').notes || []) }));
  rec('[확인함] → 목록에서 빠짐(틀린 줄 3건) · 감사 기록 1줄(recon_ack, 값 없이)', /틀린 줄 3건/.test(v2.verdict) && v2.notes.length === 1 && v2.notes[0].act === 'recon_ack' && v2.notes[0].p.kind === 'sdb' && v2.notes[0].p.target === '누락',
    v2.verdict.slice(0, 40) + ' · ' + JSON.stringify(v2.notes.map(n => n.p)));
  const leak2 = await secret();
  rec('[확인함] 뒤에도 이름 · 전체 예약번호가 이 기기 저장 · 기록에 없음', leak2.length === 0, leak2.join(',') || '없음');
  await put(wings); await pg.waitForTimeout(800);
  const v3 = await pg.evaluate(() => document.getElementById('rcVerdict').innerText.replace(/\s+/g, ' '));
  rec('같은 파일 다시 올려도 [확인함] 줄은 빠진 채', /틀린 줄 3건/.test(v3), v3.slice(0, 40));
  // 정산만 볼 수 있는 사람(목록에 이름 없음)
  await pg.evaluate(L => localStorage.setItem('opsSettleLocal:guestList', JSON.stringify(Object.assign({}, L, { full: false, rows: L.rows.map(r => { const x = Object.assign({}, r); delete x.name; delete x.resKey; return x; }) }))), LIST);
  await put(wings); await pg.waitForTimeout(800);
  await pg.click('.rcl > li:nth-child(1) .rch'); await pg.waitForTimeout(200);
  const v4 = await pg.evaluate(() => ({ d: document.querySelector('.rcl > li .rcd').innerText, help: document.getElementById('rcHelp').textContent }));
  const v4l = (v4.d.split('WINGS')[0] || '');
  rec('정산만 볼 수 있는 사람: 펼쳐도 이름 없음 · 예약표 쪽은 끝 4자리만(윙스 쪽은 올린 파일 번호 전체, 453) + 안내', !/GuestSecret/.test(v4.d) && !/AGD7000/.test(v4l) && /OTA번호 AGD7000/.test(v4.d) && /끝 4자리만/.test(v4.help) && /프론트 · 관리 · OWNER\(서약 판 3 동의\)만/.test(v4.help), v4.d.replace(/\s+/g, ' ').slice(0, 140));
  // 목록이 비면 대조하지 않음
  await pg.evaluate(() => localStorage.setItem('opsSettleLocal:guestList', JSON.stringify({ full: true, rows: [] })));
  await put(wings); await pg.waitForTimeout(800);
  const v5 = await pg.evaluate(() => ({ t: document.getElementById('rcVerdict').innerText.replace(/\s+/g, ' '), n: document.querySelectorAll('.rcl > li').length }));
  rec('OPS에 예약표가 없으면 "이 기간 예약표가 OPS에 없습니다" · 줄을 만들지 않음(연동 전 거짓 누락 방지)', /이 기간 예약표가 OPS에 없습니다/.test(v5.t) && v5.n === 0, v5.t.slice(0, 60));
  // 모두 맞음
  await pg.evaluate(L => localStorage.setItem('opsSettleLocal:guestList', JSON.stringify(L)), LIST);
  await put(await mk([WROWS[4]]), 'wings-ok.xlsx'); await pg.waitForTimeout(800);
  const v6 = await pg.evaluate(() => document.getElementById('rcVerdict').innerText.replace(/\s+/g, ' '));
  rec('모두 맞으면 ✓ 정상 완료 한 줄', /정상 완료/.test(v6) && /윙스 1건 · 예약표 1건 모두 맞음/.test(v6), v6);
  // 2026-12-25 달을 걸친 예약: 예약표 두 칸(12월 6박 + 1월 2박, 같은 번호) = 윙스 8박. 화면이 다음 달 자료까지 읽어야 이어진다
  { const cell = (no, ci, n, tok) => Array.from({ length: n }, (_, i) => [new Date(Date.parse(ci + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), no, 'sold', 1, '아고다', 0, ci, n, tok]);
    const bun = nights => [{ bld: 'main', synced_at: '2026-12-25T00:00:00Z', payload: { nights } }], dec = bun(cell(801, '2026-12-26', 6, 'n1'));
    const L2 = Object.assign({}, LIST, { rows: [Object.assign({}, LIST.rows[3], { ci: '2026-12-26', out: '2027-01-03' })] });
    const one = await mk([['RS', RES[4], '801', NAME[0], '2026-12-26', '2027-01-03', 8, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR']]);
    const go = async months => { await pg.evaluate(([L, m]) => { localStorage.setItem('opsSettleLocal:guestList', JSON.stringify(L)); localStorage.setItem('opsSettleLocal:sheetSync', JSON.stringify({ months: m })); }, [L2, months]);
      await put(one, 'wings-span.xlsx'); await pg.waitForTimeout(800);
      return pg.evaluate(() => ({ v: document.getElementById('rcVerdict').innerText.replace(/\s+/g, ' '), n: document.querySelectorAll('.rcl > li').length, d: document.getElementById('dBody').innerText.replace(/\s+/g, ' '), u: (document.getElementById('rcUnk') || {}).textContent || '', s: document.getElementById('steps').textContent.replace(/\s+/g, ' ') })); };
    const a = await go({ '2026-12': dec, '2027-01': bun(cell(801, '2027-01-01', 2, 'n1')) });
    rec('달을 걸친 예약(같은 번호) = 다음 달까지 읽어 이음 → 정상 완료 · 날짜별 줄에도 박수 표시 없음', /정상 완료/.test(a.v) && !a.n && /801호/.test(a.d) && !/박수/.test(a.d) && !a.u, JSON.stringify(a).slice(0, 260));
    const c = await go({ '2026-12': dec, '2027-01': bun(cell(801, '2027-01-01', 1, 'n1')) });
    rec('달을 걸쳤는데 정말 1박 다르면 그대로 뜸', /틀린 줄 1건/.test(c.v) && /정상 완료/.test(c.v) === false, c.v.slice(0, 120));
    const u = await go({ '2026-12': dec });
    rec('다음 달 자료가 없으면 「확인 못 함」 — 틀린 줄도 정상 완료도 아님 · 날짜별 줄 · 다음 할 일에도 보임', !/정상 완료|틀린 줄/.test(u.v) && /확인 못 함/.test(u.v) && !u.n && /박수 확인 못 함/.test(u.d) && /801호/.test(u.u) && /할 일/.test(u.u) && /확인 못 함/.test(u.s), JSON.stringify(u).slice(0, 420));
    const nk = await go({ '2026-12': dec, '2027-01': bun(cell(801, '2027-01-01', 2, 'n2')) });
    rec('1일 칸 번호만 다르면 노란 확인 줄(번호 확인) — 박수 틀림도 정상 완료도 아님', !/정상 완료|틀린 줄|박수 확인 못 함/.test(nk.v) && /1일 칸 예약번호 확인 1건/.test(nk.v) && /1\/1 칸 메모의 예약번호가 윙스와 다름/.test(nk.d) && /1\/1 칸 메모/.test(nk.u) && /1일 칸 예약번호 확인/.test(nk.s), JSON.stringify(nk).slice(0, 500));
    await pg.evaluate(L => { localStorage.removeItem('opsSettleLocal:sheetSync'); localStorage.setItem('opsSettleLocal:guestList', JSON.stringify(L)); }, LIST); }
  // 휴대폰 폭
  await put(wings); await pg.waitForTimeout(800);
  await pg.setViewportSize({ width: 360, height: 800 }); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('#rcCard .btn, #rcCard .rch')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }));
  rec('휴대폰 폭(360): 가로로 밀리지 않음 · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  await pg.screenshot({ path: path.join(W, 'shots', 'settle-db-recon-360.png'), fullPage: true }).catch(() => {});
  // 예약표만 올리면
  // 2026-12-21 대표 질문 "디비 오늘것만 나오는데 날짜별로 지정 출력도 가능한가": [날짜 고르기]로 윙스 파일 밖 지난 날짜 → 예약표만
  { await pg.fill('#dPickD', '2026-11-10'); await pg.dispatchEvent('#dPickD', 'change'); await pg.waitForTimeout(500);
    const x = await pg.evaluate(() => ({ v: document.getElementById('dVerdict').textContent, b: document.getElementById('dBody').textContent, min: document.getElementById('dPickD').min, act: document.getElementById('dAct').textContent }));
    rec('날짜 고르기: 윙스 파일 밖 지난 날짜(11/10) → "WINGS 파일 범위 밖 · 예약표만" + 그날 예약표 줄 · 16칸 복사 단추 없음(윙스 값 필요 안내)', /WINGS 파일 범위 밖/.test(x.v) && /605호/.test(x.b) && /윙스 파일을 올리면/.test(x.v) && !x.act && !!x.min, JSON.stringify(x).slice(0, 200));
    await pg.click('.dt', { timeout: 5000 }).catch(() => {}); await pg.waitForTimeout(300);
    const y = await pg.evaluate(() => ({ v: document.getElementById('dVerdict').textContent, act: document.getElementById('dAct').textContent }));
    rec('날짜 띠를 누르면 다시 윙스 날짜(16칸 복사 단추 그대로)', !/WINGS 파일 범위 밖/.test(y.v) && /복사/.test(y.act), JSON.stringify(y).slice(0, 160)); }
  const sheetOnly = await pg.evaluate(() => { const X = XLSX, wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['호수']]), '2026(본관)'); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['호수']]), '2026(신관)'); return Array.from(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))); });
  await put(sheetOnly, 'resv.xlsx'); await pg.waitForTimeout(800);
  const e7 = await pg.evaluate(() => document.getElementById('errs').innerText);
  rec('예약표만 올리면: 윙스 파일이 필요하다고 안내', /윙스 전체 고객 목록 파일이 필요합니다/.test(e7), e7.slice(0, 60));
  const bad = log.filter(l => /pageerror|dialog/.test(l));
  rec('화면 오류 · 브라우저 확인창 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  const conLeak = NAME.concat(RES).filter(x => log.join('\n').includes(x));
  rec('console에 이름 · 예약번호 없음', conLeak.length === 0, conLeak.join(',') || '없음');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
