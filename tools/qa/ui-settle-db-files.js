// 「DB 명단」에 윙스 파일을 여러 개 올릴 때 (2026-12-22 재검수 C6 — 앞 파일이 조용히 사라지고 「정상 완료」로 나오던 것)
//   ① 두 파일 = 합쳐서 대조(앞 파일의 틀린 줄도 나옴) · 파일마다 건수 ② 겹친 예약은 한 번만 ③ 같은 예약 내용이 다르면 멈춤(복사 단추 없음)
//   ④ 못 읽은 파일이 있으면 「정상 완료」 아님(화면 · 저장 모두) ⑤ [예약표 파일 더 올리기]로 윙스를 더해도 다시 대조. 가짜 자료만 쓴다
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const fs = require('fs');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
const g = (room, ci, out, no) => ({ room, ci, out, platform: '아고다', state: 'future', sheetPos: null, resLast4: no.slice(-4), resKey: no, name: 'GuestSecret', src: 'sheet' });
const w = (no, room, ci, co, amt, st) => [st || 'RS', 'WS' + no, room, 'GuestSecret', ci, co, 1, 'A', amt || 90000, '2026-11-20', '(서초) 아고다', 'KOR', no];
const A1 = w('AGD70000001', '801', '2026-12-10', '2026-12-11'), A2 = w('AGD70000002', '518', '2026-12-11', '2026-12-12');   // 518 = 예약표에 없음(틀린 줄)
const B1 = w('AGD70000003', '802', '2026-12-15', '2026-12-16'), B2 = w('AGD70000004', '3101', '2026-12-16', '2026-12-17');
const LIST = { full: true, lastSync: '2026-12-09T05:20:00Z', rows: [g('main-801', '2026-12-10', '2026-12-11', 'AGD70000001'), g('main-802', '2026-12-15', '2026-12-16', 'AGD70000003'), g('annex-101', '2026-12-16', '2026-12-17', 'AGD70000004')] };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => { const f = W + (/xlsx/.test(r.request().url()) ? '/node_modules/xlsx/dist/xlsx.full.min.js' : '/node_modules/node-forge/dist/forge.min.js'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const d = document.getElementById('cmpOld'); if (d) d.open = true; }));   // 결정 519: 예전 대조는 접혀 있음 — 이 시험은 펼친 상태
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message)); pg.on('dialog', d => { log.push('dialog'); d.dismiss(); });
  const fresh = async () => { await pg.goto(BASE + 'settle/db.html?grade=detail'); await pg.waitForFunction(() => window.__settleDbTake && window.SettleStore); await pg.evaluate(L => { localStorage.clear(); localStorage.setItem('opsSettleLocal:guestList', JSON.stringify(L)); }, LIST); };
  // files = [[이름, 줄들 | null(엑셀이지만 윙스 아님), 머리글에서 뺄 칸]]
  const put = async (files, keep) => { await pg.evaluate(async ([files, keep]) => {
    const X = XLSX, H = ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적', 'OTA번호'];
    const mk = rows => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows ? [['전체 고객 목록'], ['UH FLAT 서초'], [], H].concat(rows) : [['아무', '머리'], [1, 2]]), 'Sheet1'); return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })); };
    await window.__settleDbTake(files.map(([n, rows]) => new File([mk(rows)], n)), keep);
  }, [files, keep]); await pg.waitForTimeout(150); };
  const see = () => pg.evaluate(() => { const T = id => (document.getElementById(id).innerText || document.getElementById(id).textContent).replace(/\s+/g, ' ').trim(), hid = id => document.getElementById(id).hidden;
    const run = ((JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}')).runs || []).filter(r => r.kind === 'sdb').pop();
    return { verdict: hid('rcCard') ? '' : T('rcVerdict'), files: [...document.querySelectorAll('#files li')].map(x => x.innerText.replace(/\s+/g, ' ')), errs: T('errs'), res: !hid('resCard'), copy: !hid('qcCard'), date: !hid('dateCard') && !!document.querySelector('[data-dcopy]'),
      n16: window.__settleDbOut() ? window.__settleDbOut().r.res.main.length + window.__settleDbOut().r.res.annex.length : 0, src: T('srcW'), base: T('rcBase'), status: run && run.status, steps: T('steps') }; });

  await fresh(); await put([['a.xlsx', [A1, A2]], ['b.xlsx', [B1, B2]]]); let v = await see();
  rec('① 두 파일: 앞 파일의 틀린 줄(518)이 나옴 — 「정상 완료」 아님', /틀린 줄 1건/.test(v.verdict) && !/정상 완료/.test(v.verdict), v.verdict);
  rec('① 16칸 = 두 파일 줄 모두(4줄) · 파일마다 건수 · 기준 줄에 두 파일', v.n16 === 4 && v.files.length === 2 && v.files.every(f => /윙스 2건/.test(f)) && /4줄/.test(v.src) && /a\.xlsx/.test(v.base) && /b\.xlsx/.test(v.base), JSON.stringify({ n: v.n16, f: v.files, s: v.src }));

  await fresh(); await put([['a.xlsx', [A1, B1]], ['b.xlsx', [B1, B2]]]); v = await see();
  rec('② 겹친 예약은 한 번만(3줄) · 모두 맞으면 정상 완료 · 겹친 건수를 파일 줄에', v.n16 === 3 && /정상 완료/.test(v.verdict) && /겹친 예약 1건/.test(v.files[1]), JSON.stringify({ n: v.n16, v: v.verdict, f: v.files }));
  await fresh(); await put([['a.xlsx', [A1, B1]], ['a (1).xlsx', [A1, B1]]]); v = await see();
  rec('② 같은 파일 두 번 = 한 번만', v.n16 === 2 && /겹친 예약 2건/.test(v.files[1]) , JSON.stringify({ n: v.n16, f: v.files }));

  await fresh(); await put([['a.xlsx', [A1, B1]], ['b.xlsx', [w('AGD70000003', '802', '2026-12-15', '2026-12-16', 120000), B2]]]); v = await see();
  rec('③ 같은 예약의 금액이 두 파일에서 다르면 멈춤: 이유 · 방 · 날짜, 판정 · 복사 단추 없음 · 저장 없음', /802호/.test(v.errs) && /12\/15/.test(v.errs) && /금액/.test(v.errs) && !v.verdict && !v.res && !v.copy && !v.date && !v.status, JSON.stringify(v));
  rec('③ 안내에 손님 이름 · 금액 값 없음', !/GuestSecret|120000|120,000/.test(v.errs), '없음');

  await fresh(); await put([['a.xlsx', [A1]], ['x.xlsx', null], ['b.xlsx', [B1, B2]]]); v = await see();
  rec('④ 못 읽은 파일이 섞이면 「정상 완료」 아님(화면 · 저장)', !/정상 완료/.test(v.verdict) && /읽지 못한 파일/.test(v.verdict) && v.n16 === 3 && v.status === '확인 대기', JSON.stringify({ v: v.verdict, s: v.status }));

  await fresh(); await put([['b.xlsx', [B1, B2]]]); v = await see(); const v0 = v.verdict; await put([['a.xlsx', [A1, A2]]], true); v = await see();
  rec('⑤ [예약표 파일 더 올리기]에 윙스를 더하면 합쳐서 다시 대조', /정상 완료/.test(v0) && v.n16 === 4 && /틀린 줄 1건/.test(v.verdict), JSON.stringify({ v0, n: v.n16, v: v.verdict }));
  // 예약표가 틀린 파일을 섞어 올린 뒤 더 올려도 파일 줄 짝이 어긋나지 않음
  await fresh(); await put([['x.xlsx', null], ['b.xlsx', [B1, B2]]]); await put([['c.xlsx', [B1]]], true); v = await see();
  rec('⑤ 틀린 파일 뒤에 더 올려도 겹친 건수가 맞는 파일 줄에 · 못 읽은 표시는 남음', v.files.length === 3 && /c\.xlsx.*겹친 예약 1건/.test(v.files[2]) && /읽지 못한 파일 1개/.test(v.verdict), JSON.stringify(v.files));
  await put([['x.xlsx', [A1]]], true); v = await see();
  rec('⑤ 같은 이름을 바로 고쳐 올리면 풀려서 정상 완료', v.files.length === 3 && /정상 완료/.test(v.verdict), JSON.stringify(v.files));
  await fresh(); await put([['b.xlsx', [B1, B2]]]); v = await see();
  rec('파일 하나는 예전 그대로(정상 완료 · 겹침 글 없음)', /정상 완료/.test(v.verdict) && v.n16 === 2 && !/겹친/.test(v.files[0]), JSON.stringify({ v: v.verdict, f: v.files, s: v.status }));
  rec('화면 오류 없음', !log.length, log.join(' | ') || '0');
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
