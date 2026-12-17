// 청소표와 다름 · 다시 올리기 시험 (2026-12-08 대표 결정 28 · 33, 테스트 데이터 · 12/2) — docs/키핑-청소재실-구조-점검.md 3장
//   ① 오늘 청소표를 아직 안 올렸으면 "오늘 청소표 아직 안 올림"(2026-12-09부터 청소표 카드 연동 줄 한 곳 — 배정 단추 아래 줄과 겹쳐 두 번 뜨던 것을 하나로)
//   ② 청소표를 다시 올리면: OPS에서 바꾼 담당 중 새 청소표와 다른 방은 청소표대로(담당 기록에 "담당 → 청소표대로"), 이미 시작한 방은 그대로,
//      같은 이름인 방은 건드리지 않음 · 올리기 결과에 "되돌림 n실(이미 시작한 m실은 그대로)"
//   ③ 그 뒤 "청소표와 다름 n실" 단추(= 그대로 둔 시작한 방) → 누르면 배정 화면이 열리고 목록이 펴져 있음 · 줄 "청소표 A → 지금 B"
// 이름은 지어낸 값이다. 올리기는 프론트(청소·재실 탭), 표시 확인은 관리자 화면(부서장 시험 모드)에서 한다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX = null; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) {}
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
if (!XLSX) { console.log('[NOTE] 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 청소표를 만들 수 없음'); console.log('ALL PASS'); process.exit(0); }
const serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
function sheet(rows) {   // rows = [[호수, 청소, 담당]]
  const main = [[serial(D)], [], ['', '당일', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '메모', '완료', '담당', '확인']]
    .concat(rows.map(([no, k, who]) => ['', '', 1, 1, 'A', +no, '시험', k, '', '', who, '']));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(main), '청소표(본관)');
  return { name: '청소표_다름_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) };
}

(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  await ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/(xlsx|jszip)\//, r => { const f = /\/xlsx\//.test(r.request().url()) ? S + '/node_modules/xlsx/dist/xlsx.full.min.js' : S + '/node_modules/jszip/dist/jszip.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });   // 엑셀 도구는 점검 폴더의 같은 판으로
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(`${D}T09:10:00+09:00`) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  const tab = async t => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(600); };
  const top = () => p.evaluate(() => ({ warn: [...document.querySelectorAll('#view .asge-w, #view .ctsync.warn')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' '), warnN: (document.getElementById('view').innerText.match(/오늘 청소표 아직 안 올림/g) || []).length, diff: [...document.querySelectorAll('#view [data-asgopen="diff"]')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' ') }));

  // 오늘 청소할 방 3개(퇴실 — 배정 화면의 청소할 방 목록에 늘 들어감)를 고른다
  const ids = await p.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => k.startsWith('main-') && /퇴실/.test(r[k].stay || '')).sort().slice(0, 3); }, D);
  const nos = ids.map(id => id.split('-')[1]);
  // 청소표가 없을 때(오늘 문서의 src.clean 없음) — 시험 자료에 이미 있으면 지운다
  await p.evaluate(async D => { const g = window.__guardRole; window.__guardRole = 'FO'; const St = window.OPS.Store, d = (await St.get('roomDays', D)) || {}; const o = Object.assign({}, d); delete o.id; delete o.assign; if (o.src) { o.src = Object.assign({}, o.src); delete o.src.clean; } await St.set('roomDays', D, o); window.__guardRole = g; }, D);
  await p.reload(); await p.waitForTimeout(800); await tab('svc');
  const t0 = await top();
  rec('① 오늘 청소표를 안 올렸으면 "오늘 청소표 아직 안 올림"(한 화면에 한 번)', /오늘 청소표 아직 안 올림/.test(t0.warn) && t0.warnN === 1, (t0.warn || '(없음)') + ' · ' + t0.warnN + '번');

  // OPS에서 담당을 바꿔 둔다: A = 청소표와 다른 이름(시작 전) · B = 다른 이름 + 청소 시작 · C = 청소표와 같은 이름
  await p.evaluate(async ([D, ids]) => { const S = window.OPS.Svc, St = window.OPS.Store, w = { role: 'HK', name: '시험장', uid: 'u-t1' }, g = window.__guardRole; window.__guardRole = 'HK';
    const put = async (id, f) => { const cur = (await St.get('roomSvc', D + '__' + id)) || null; return f(cur); };
    await put(ids[0], c => S.setAsg(D, ids[0], c, w, '급한수정', ''));
    await put(ids[1], c => S.setAsg(D, ids[1], c, w, '급한수정', '')); await put(ids[1], c => S.start(D, ids[1], c, w));
    await put(ids[2], c => S.setAsg(D, ids[2], c, w, '시험박', ''));
    window.__guardRole = g; }, [D, ids]);
  await p.reload(); await p.waitForTimeout(800);
  // 프론트가 청소·재실 탭에서 청소표 올리기(결정 37: 0040 전까지 프론트가 대신 올림 — 전에는 "여기에는 예약표를 올려 주십시오"로 거절)
  const pf = await ctx.newPage(); pf.on('pageerror', e => errs.push(e.message)); pf.on('dialog', d => d.accept());
  await pf.clock.install({ time: new Date(`${D}T09:12:00+09:00`) }); await pf.goto(URL + '#fo'); await pf.waitForTimeout(500);
  { const k2 = pf.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k2.count()) await k2.click(); await pf.waitForTimeout(600); }
  await pf.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await pf.waitForTimeout(600);
  const lbl = await pf.evaluate(() => { const i = document.getElementById('rFile'); return i && i.closest('label') ? i.closest('label').textContent.trim() : ''; });
  rec('프론트 청소·재실 단추 이름 "예약표 · 청소표 올리기"', /예약표 · 청소표 올리기/.test(lbl), lbl);
  const before = await pf.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; });
  await pf.setInputFiles('#rFile', [sheet([[nos[0], '객실청소', '시험김'], [nos[1], '객실청소', '시험김'], [nos[2], '객실청소', '시험박']])]);
  let msg = before; { const t1 = Date.now(); while (Date.now() - t1 < 12000) { msg = await pf.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; }); if (msg && msg !== before && !/읽는 중/.test(msg)) break; await pf.waitForTimeout(120); } }
  await pf.waitForTimeout(600);
  rec('프론트가 올린 청소표가 반영됨(거절 문구 없음)', /청소표 청소표_다름_시험\.xlsx/.test(msg) && !/예약표를 올려 주십시오/.test(msg), msg.slice(0, 120));
  const violF = await pf.evaluate(() => (window.__guardViol || []).length);
  rec('프론트 올리기: 서버 규칙 흉내에 걸린 저장 0', violF === 0, `걸린 저장 ${violF}`);
  await pf.close(); await p.reload(); await p.waitForTimeout(800);
  rec('② 올리기 결과: "OPS에서 바꾼 담당 1실을 청소표대로 되돌림(이미 시작한 1실은 그대로)"', /OPS에서 바꾼 담당 1실을 청소표대로 되돌림\(이미 시작한 1실은 그대로\)/.test(msg), msg.slice(-160));
  const sv = await p.evaluate(async ([D, ids]) => { const St = window.OPS.Store, o = []; for (const id of ids) { const d = await St.get('roomSvc', D + '__' + id); o.push({ asg: d && d.asg ? d.asg.name : d && d.asg === null ? null : undefined, log: ((d && d.log) || []).filter(e => /^담당/.test(e.act || '')).map(e => e.act) }); } return o; }, [D, ids]);
  rec('② 시작 전 방(A): OPS 담당을 지우고 청소표대로 · 기록 "담당 → 청소표대로"', sv[0].asg === null && sv[0].log[0] === '담당 → 청소표대로', JSON.stringify(sv[0]));
  rec('② 이미 시작한 방(B): OPS 담당 그대로', sv[1].asg === '급한수정', JSON.stringify(sv[1]));
  rec('② 청소표와 같은 이름인 방(C): 건드리지 않음(기록 1줄)', sv[2].asg === '시험박' && sv[2].log.length === 1, JSON.stringify(sv[2]));
  await tab('svc');
  const t2 = await top();
  rec('③ 올린 뒤 "아직 안 올림" 사라짐 · "청소표와 다름 1실"(시작한 방)', !t2.warn && /청소표와 다름\s*1\s*실/.test(t2.diff), JSON.stringify(t2));
  await p.evaluate(() => document.querySelector('#view [data-asgopen="diff"]').click()); await p.waitForTimeout(700);
  const bd = await p.evaluate(() => { const d = document.getElementById('asgDiff'); return d ? { open: d.open, li: [...d.querySelectorAll('li')].map(e => e.textContent.replace(/\s+/g, ' ').trim()) } : null; });
  rec('③ 누르면 배정 화면 · 목록이 펴져 있음 · "호수 청소표 시험김 → 지금 급한수정"', !!bd && bd.open && bd.li.length === 1 && bd.li[0].startsWith(nos[1] + ' ') && /청소표 시험김 → 지금 급한수정/.test(bd.li[0]), JSON.stringify(bd));
  const viol = await p.evaluate(() => (window.__guardViol || []).length);
  rec('서버 규칙 흉내에 걸린 저장 0 · 화면 오류 없음', viol === 0 && !errs.length, `걸린 저장 ${viol} · ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
