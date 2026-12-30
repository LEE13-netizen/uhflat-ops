// 「DB 명단」 못 읽은 윙스 줄 · 여러 방 줄 · 같은 줄 · 저장 상태 (2026-12-23 재검수 C10 · C22 — 객실 · 날짜가 빈 줄이 조용히 빠지고 「정상 완료」, "3307, 3507"이 33073507호로 복사되던 것)
//   Ops 판단: 입실일이 오늘까지인데 객실이 빔 = 확인 필요, 내일부터 = "배정 전" 안내만, 날짜 못 읽음 = 늘 확인, 취소 줄은 세지 않음. 저장 상태에 대조 결과도. 가짜 자료만 쓴다
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const fs = require('fs');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10), T0 = day(0), T1 = day(1), T2 = day(2);
const w = (no, room, ci, co, st) => [st || 'RR', no, room, 'GuestSecret', ci, co, 1, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR', no];
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => { const f = W + (/xlsx/.test(r.request().url()) ? '/node_modules/xlsx/dist/xlsx.full.min.js' : '/node_modules/node-forge/dist/forge.min.js'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const d = document.getElementById('cmpOld'); if (d) d.open = true; }));   // 결정 519: 예전 대조는 접혀 있음 — 이 시험은 펼친 상태
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message));
  // 목록(예약표) = 제대로 읽히는 줄만. drop = 목록에서 뺄 호수(틀린 줄 만들기)
  const go = async (files, o) => {
    o = o || {}; if (!o.stay) { await pg.goto(BASE + 'settle/db.html?grade=detail'); await pg.waitForFunction(() => window.__settleDbTake && window.SettleStore); }
    await pg.evaluate(async ([files, o]) => {
      if (!o.stay) localStorage.clear();
      const rooms = {}, list = [], seen = {}; files.flat().forEach(r => { if (!/^\d{3,4}$/.test(r[2]) || !/^\d{4}-/.test(r[4]) || !r[1] || r[0] === '취소') return; const id = 'main-' + r[2]; rooms[id] = { b: 'main', no: r[2], sheetType: 'A(2인실)' };
        if (o.drop !== r[2] && !seen[r[1]]) { seen[r[1]] = 1; list.push({ room: id, ci: r[4], out: r[5], platform: '아고다', state: 'stay', resLast4: r[1].slice(-4), resKey: r[1], src: 'sheet' }); } });
      localStorage.setItem('opsFrame:v1:property', JSON.stringify({ main: { rooms } })); localStorage.setItem('opsSettleLocal:guestList', JSON.stringify({ full: true, rows: list }));
      const X = XLSX, H = ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적', 'OTA번호'];
      await window.__settleDbTake(files.map((rows, i) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['전체 고객 목록'], ['UH FLAT 서초'], [], H].concat(rows, [['합계', null, null, null, null, null, 9, null, 900000]])), 'Sheet1'); return new File([new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))], 'w' + i + '.xlsx'); }));
    }, [files, o]); await pg.waitForTimeout(150);
    return see();
  };
  const see = () => pg.evaluate(() => { const T = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim(), runs = (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).filter(r => r.kind === 'sdb');
    return { files: T('files'), lost: document.getElementById('lostBox').hidden ? '' : T('lostBox'), rc: T('rcVerdict'), v: T('verdict'), row: T('qcList'), chips: T('dts'), status: (runs[runs.length - 1] || {}).status, nRun: runs.length, copy: ['main', 'annex'].map(k => SettleDb.tsv(window.__settleDbOut(), k)).join('\n'), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  const A = w('AGD70000001', '801', T0, T1), B = w('AGD70000002', '802', T1, T2);
  let v = await go([[A, B]]);
  rec('① 모두 읽힘: "받은 줄 2 · 못 읽은 줄 0"(합계 줄은 세지 않음) · 정상 완료 · 저장도', /윙스 2건 읽음 · 받은 줄 2 · 못 읽은 줄 0/.test(v.files) && !v.lost && /정상 완료/.test(v.rc) && v.status === '정상 완료', JSON.stringify(v));
  v = await go([[A, B, w('AGD70000003', '', T1, T2)]]);
  rec('② 내일 입실 · 객실 빔 = "배정 전 1건" 안내만, 정상 완료 그대로', /못 읽은 줄 1/.test(v.files) && /배정 전/.test(v.lost) && !/^!/.test(v.lost) && /정상 완료/.test(v.rc) && /배정 전 1건/.test(v.rc) && v.status === '정상 완료', JSON.stringify(v));
  v = await go([[A, B, w('AGD70000004', '', T0, T1)]]);
  rec('③ 오늘 입실 · 객실 빔 = 확인 필요: 정상 완료 막음(대조 · 16칸 · 저장 · 그날 띠)', /입실일이 됐는데 객실이 빔 1건/.test(v.lost) && /AGD70000004/.test(v.lost) && !/정상 완료/.test(v.rc) && !/확인 필요 없음/.test(v.v) && v.status === '확인 대기' && /확인 1건/.test(v.chips), JSON.stringify(v));
  v = await go([[A, B, w('AGD70000005', '803', '12월 말', T1), w('', '804', T0, T1)]]);
  rec('④ 날짜를 못 읽음 · 예약번호 빔 = 늘 확인, 원래 글자를 보임', /날짜를 못 읽음 1건/.test(v.lost) && /12월 말/.test(v.lost) && /예약번호가 빔 1건/.test(v.lost) && !/정상 완료/.test(v.rc) && v.status === '확인 대기', JSON.stringify({ l: v.lost, r: v.rc, s: v.status }));
  v = await go([[A, B, w('AGD70000006', '', T0, T1, '취소')]]);
  rec('⑤ 취소 줄은 못 읽었어도 확인에 세지 않음', !v.lost && /정상 완료/.test(v.rc), JSON.stringify({ l: v.lost, r: v.rc }));
  v = await go([[A, B, w('AGD70000007', '3307, 3507', T0, T1)]]);
  rec('⑥ 여러 방 줄: 복사에서 빠지고(33073507 없음) 원래 글자로 따로 보임 · 정상 완료 아님', !/33073507/.test(v.copy) && v.copy.split('\n').filter(Boolean).length === 2 && /여러 개/.test(v.lost) && /3307, 3507/.test(v.lost) && !/정상 완료/.test(v.rc) && v.status !== '정상 완료', JSON.stringify(v));
  v = await go([[A, B, B]]);
  rec('⑦ (C22) 완전히 같은 줄: "같은 줄 2개" 확인 · 정상 완료 아님', /같은 줄 2개/.test(v.lost) && !/정상 완료/.test(v.rc) && v.status !== '정상 완료', JSON.stringify({ l: v.lost, r: v.rc, s: v.status }));
  v = await go([[A, w('AGD70000008', '', T0, T1)], [B, w('AGD70000008', '805', T0, T1)]]);
  rec('⑧ 다른 파일에서 제대로 읽힌 예약은 못 읽은 줄에서 뺌', !v.lost && /정상 완료/.test(v.rc), JSON.stringify({ l: v.lost, r: v.rc }));
  v = await go([[A, B]], { drop: '802' }); const s1 = v.status, n1 = v.nRun;
  v = await go([[A, B]], { stay: true, drop: '802' }); const n2 = v.nRun; v = await go([[A, B]], { stay: true });
  rec('⑨ 저장 상태: 틀린 줄이 있으면 「불일치 있음」 · 같은 결과는 한 번만 · 예약표를 고치고 같은 파일을 다시 올리면 「정상 완료」로 새로 남음', s1 === '불일치 있음' && n1 === 1 && n2 === 1 && v.nRun === 2 && v.status === '정상 완료', JSON.stringify({ s1, n1, n2, n3: v.nRun, s3: v.status }));
  await go([[A, B]], { drop: '802' }); await pg.evaluate(() => { document.getElementById('rcMore').click(); document.querySelector('#rcList [data-ack]').click(); }); await pg.waitForTimeout(400); v = await see();
  rec('⑨ 마지막 틀린 줄을 [확인함] 하면 상태도 다시 남음', v.status === '정상 완료' && v.nRun === 2, JSON.stringify({ s: v.status, n: v.nRun }));
  // 날짜 읽기 규칙이 엔진(readWings)과 같은지
  const same = await pg.evaluate(() => { const X = XLSX, vals = ['2026-12-01', '2026.1.5', '2026/12/09 14:00', '01-Dec-2026', '3 Jan 2027', 46000, '20261201', '12/01/2026', 'x', '', new Date(2026, 11, 3)];
    return vals.map((d, i) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['a'], ['b'], [], ['상태', '예약번호', '객실번호', '입실일자', '퇴실일자'], ['RR', 'K1', '801', d, '2027-02-01'], ['RR', 'K0', '802', '2026-01-01', '2026-01-02']], { cellDates: true }), 's'); const wb2 = X.read(X.write(wb, { type: 'array', bookType: 'xlsx' }), { type: 'array' }), r = OPS.Settle.sdb.readWings(wb2), o = SettleDbRecon.addOta(r.rows, wb2, X); return (r.rows.length === 2) === (o.lost.length === 0) && o.total === 2 && r.rows.length + o.lost.length === 2; }); });
  rec('⑩ 못 읽은 줄 + 읽은 줄 = 받은 줄(엔진과 같은 날짜 규칙, 표기 11가지)', same.every(x => x), JSON.stringify(same));
  rec('안내에 손님 이름 없음 · 휴대폰 폭 넘침 없음 · 화면 오류 없음', !/GuestSecret/.test(v.lost) && v.wide <= 0 && !log.length, log.join('|') || String(v.wide));
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
