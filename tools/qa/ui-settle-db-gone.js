// 「DB 명단」 취소 · 노쇼 (2026-12-23 대표 결정 470 = 가 · 재검수 C7 — 취소가 「체크인」 + 금액으로 시트에 들어가던 것) + 해가 섞인 복사(A26)
//   날짜 복사 · 여러 날짜 · 행 복사 · 엑셀 모두: 취소 = 빠짐, 노쇼 = 「노쇼」 + 금액, 모르는 상태 = 그 칸 비움 + 확인, 상태 칸 없음 = 한 줄. 가짜 자료만 쓴다
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const fs = require('fs');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
const w = (st, no, room, ci, co) => [st, no, room, 'GuestSecret', ci, co, 1, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR', no];
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => { const f = W + (/xlsx/.test(r.request().url()) ? '/node_modules/xlsx/dist/xlsx.full.min.js' : '/node_modules/node-forge/dist/forge.min.js'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const d = document.getElementById('cmpOld'); if (d) d.open = true; }));   // 결정 519: 예전 대조는 접혀 있음 — 이 시험은 펼친 상태
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message));
  const go = async (rows, noSts) => {
    await pg.goto(BASE + 'settle/db.html?grade=detail'); await pg.waitForFunction(() => window.__settleDbTake && window.SettleStore);
    await pg.evaluate(async ([rows, noSts]) => {
      localStorage.clear();
      const rooms = {}, list = []; rows.forEach(r => { const an = r[2].length === 4 && r[2][0] === '3', no = an ? r[2].slice(1) : r[2], id = (an ? 'annex-' : 'main-') + no; rooms[id] = { b: an ? 'annex' : 'main', no, sheetType: 'A(2인실)' };
        if (!/취소|^X$|노쇼|No Show/.test(r[0])) list.push({ room: id, ci: r[4], out: r[5], platform: '아고다', state: 'stay', resLast4: r[1].slice(-4), resKey: r[1], src: 'sheet' }); });
      localStorage.setItem('opsFrame:v1:property', JSON.stringify({ main: { rooms } })); localStorage.setItem('opsSettleLocal:guestList', JSON.stringify({ full: true, rows: list }));
      const X = XLSX, wb = X.utils.book_new(), aoa = [['전체 고객 목록'], ['UH FLAT 서초'], [], ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적', 'OTA번호']].concat(rows);
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(noSts ? aoa.map((r, i) => i < 3 ? r : r.slice(1)) : aoa), 'Sheet1');
      await window.__settleDbTake([new File([new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))], 'w.xlsx')]);
    }, [rows, noSts]); await pg.waitForTimeout(200);
    return pg.evaluate(() => { const T = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim(), run = (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).pop();
      return { box: document.getElementById('goneBox').hidden ? '' : T('goneBox'), row: T('qcList'), verdict: T('verdict'), rc: T('rcVerdict'), steps: T('steps'), status: run && run.status, days: T('dts'), h: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
  };
  const clip = async sel => { await pg.click(sel); await pg.waitForTimeout(150); return (await pg.evaluate(() => navigator.clipboard.readText())).split('\n').filter(Boolean).map(l => l.split('\t')); };
  const xl = () => pg.evaluate(() => { const wb = XLSX.read(SettleDb.xlsx(window.__settleDbOut()).bytes, { type: 'array' }), o = {}; wb.SheetNames.forEach(n => { o[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }); }); return o; });
  const A = w('RR', 'AGD70000001', '801', '2026-12-10', '2026-12-11'), C = w('취소', 'AGD70000002', '802', '2026-12-10', '2026-12-11'), X = w('X', 'AGD70000005', '803', '2026-12-10', '2026-12-11'), N = w('No Show', 'AGD70000003', '804', '2026-12-10', '2026-12-11'), U = w('QZ', 'AGD70000004', '3101', '2026-12-11', '2026-12-12');
  let v = await go([A, w('CI', 'AGD70000006', '805', '2026-12-10', '2026-12-11'), w('CO', 'AGD70000007', '806', '2026-12-10', '2026-12-11')]);
  rec('① 정상 상태(RR · CI · CO)만: 알림 없음 · 정상 완료 · 저장도', !v.box && /변환 완료 — 확인 필요 없음/.test(v.verdict) && /정상 완료/.test(v.rc) && !/취소|노쇼|모르는/.test(v.row + v.steps + v.verdict) && v.status === '정상 완료', JSON.stringify(v));
  v = await go([A, C, X, N]);
  rec('② 취소(취소 · X) 2 · 노쇼 1: "취소 2건 뺐음 · 노쇼 1건" + 방 목록, 처리됐으니 정상 완료', /취소 2건 뺐음 · 노쇼 1건은 「노쇼」로 넣음/.test(v.box) && /802호 · 입실 12\/10 · 취소/.test(v.box) && /803호/.test(v.box) && /804호 · 입실 12\/10 · 노쇼/.test(v.box) && /본관 2줄 복사/.test(v.row) && /취소 2 뺌 · 노쇼 1 포함/.test(v.row) && !/GuestSecret/.test(v.box) && /정상 완료/.test(v.rc) && v.status === '정상 완료', JSON.stringify(v));
  const chk = L => L.length === 2 && L.map(l => l[13]).sort().join() === '노쇼,체크인' && L.every(l => l[9] === '90000');
  const d = await clip('#qcList [data-qcopy="main"]'), dm = await pg.evaluate(() => document.getElementById('qcMsg').textContent), all = await clip('[data-copy="main"]'), day = await clip('[data-dcopy="main"]');
  await pg.click('#qcAll'); const multi = await clip('[data-qmulti="main"]'), e = await xl(), es = e['서초(본관) DB'].slice(1).map(r => r.map(String));
  rec('③ 날짜 복사 · 여러 날짜 · 행 복사 · 날짜별 명단 복사 · 엑셀 모두 같음: 취소 빠짐 · 노쇼 「노쇼」 + 금액', [d, all, day, multi, es].every(chk), JSON.stringify([d, all, day, multi, es].map(L => L.map(l => l[13]))));
  rec('③ 복사 결과 줄에 뺀 건수 · 엑셀 「확인 필요」에 뺀 취소', /취소 2건 뺌 · 노쇼 1건 포함/.test(dm) && e['확인 필요'].filter(r => /윙스 취소/.test(r[5])).length === 2, dm);
  v = await go([A, U]); const u = await clip('[data-copy="annex"]');
  rec('④ 모르는 상태(QZ): 「체크인」으로 넣지 않고 칸 비움 · 정상 완료 아님(판정 · 대조 · 저장)', u.length === 1 && u[0][13] === '' && /모르는 상태 1건/.test(v.box) && /상태 "QZ"/.test(v.box) && !/확인 필요 없음/.test(v.verdict + v.steps) && !/정상 완료/.test(v.rc) && v.status === '확인 대기', JSON.stringify({ v, u: u[0] && u[0][13] }));
  v = await go([A], true); const ns = await clip('[data-copy="main"]');
  rec('⑤ 상태 칸이 없는 파일: 예전처럼 「체크인」 + "취소 확인 못 함" · 정상 완료 아님', ns.length === 1 && ns[0][13] === '체크인' && /상태 칸 없음\(1줄\) — 취소 확인 못 함/.test(v.box) && !/정상 완료/.test(v.rc) && v.status === '확인 대기', JSON.stringify(v));
  // 뜻밖의 정상 글자(실제 윙스 글자는 아직 모름 — 질문 133): 30% 이상이면 체크인 + 안내 한 줄
  const many = (st, n, o) => Array.from({ length: n }, (_, i) => w(st, 'AGD7100' + (1000 + i + (o || 0)), String(801 + i + (o || 0)), '2026-12-10', '2026-12-11')), col = L => L.map(l => l[13]), cnt = (L, t) => col(L).filter(x => x === t).length;
  v = await go(many('In-House', 12)); let q = await clip('[data-copy="main"]');
  rec('⑦ 정상 글자가 뜻밖의 말(In-House 12줄): 모두 「체크인」 + 안내 1줄, 정상 완료는 막지 않음', cnt(q, '체크인') === 12 && (v.box.match(/체크인으로 봤습니다/g) || []).length === 1 && /「In-House」 12건/.test(v.box) && !/모르는/.test(v.box + v.verdict) && /정상 완료/.test(v.rc) && v.status === '정상 완료', JSON.stringify(v));
  v = await go(many('In-House', 10).concat(many('취소', 1, 10), many('QZ', 1, 11))); q = await clip('[data-copy="main"]');
  rec('⑦ 그 속의 취소 1줄은 빠지고, 드문 모르는 글자 1줄은 칸 비움 + 확인', q.length === 11 && cnt(q, '체크인') === 10 && cnt(q, '') === 1 && /취소 1건 뺐음/.test(v.box) && /모르는 상태 1건/.test(v.box) && /「In-House」 10건/.test(v.box) && !/정상 완료/.test(v.rc), JSON.stringify(v));
  v = await go(many('', 12)); q = await clip('[data-copy="main"]'); const bl = cnt(q, '체크인') === 12 && /「\(빈칸\)」 12건/.test(v.box);
  v = await go(many('환불 완료', 6).concat(many('RR', 6, 6))); q = await clip('[data-copy="main"]');
  rec('⑦ 빈칸도 같은 규칙 · 환불처럼 취소로 읽힐 말은 많아도 체크인으로 넣지 않음', bl && cnt(q, '') === 6 && cnt(q, '체크인') === 6 && /모르는 상태 6건/.test(v.box) && !/체크인으로 봤/.test(v.box), JSON.stringify(v));
  v = await go(many('In-House', 9)); q = await clip('[data-copy="main"]');
  rec('⑦ 10줄보다 적으면 비율을 믿지 않고 칸 비움 + 확인', cnt(q, '') === 9 && /모르는 상태 9건/.test(v.box), v.box);
  // A26: 12/31 · 1/1
  v = await go([w('RR', 'AGD70000011', '801', '2026-12-31', '2027-01-01'), w('RR', 'AGD70000012', '802', '2027-01-01', '2027-01-02')]);
  await pg.click('#qcAll'); await pg.waitForTimeout(100);
  const btns = await pg.evaluate(() => [...document.querySelectorAll('[data-qmulti]')].map(x => x.textContent)), y1 = await clip('[data-qmulti="main"][data-year="2026"]'), m1 = await pg.evaluate(() => document.getElementById('qcMsg').textContent), y2 = await clip('[data-qmulti="main"][data-year="2027"]'), m2 = await pg.evaluate(() => document.getElementById('qcMsg').textContent), a2 = await clip('[data-copy="main"][data-year="2027"]'), ex = Object.keys(await xl());
  rec('⑥ (A26) 두 해를 고르면 단추가 해마다 나뉘고 탭 이름도 그 해 · 행 복사 · 엑셀 시트도 해마다', btns.length === 4 && y1.length === 1 && y1[0][0] === '2026-12-31' && /「2026년 서초\(본관\) DB」/.test(m1) && y2.length === 1 && y2[0][0] === '2027-01-01' && /「2027년 서초\(본관\) DB」/.test(m2) && a2.length === 1 && a2[0][0] === '2027-01-01' && ex.includes('2026년 서초(본관) DB') && ex.includes('2027년 서초(본관) DB'), JSON.stringify({ btns, m1, m2, ex }));
  rec('휴대폰 폭: 가로로 밀리지 않음', v.h[0] <= v.h[1], v.h.join('/'));
  rec('화면 오류 없음', !log.length, log.join(' | ') || '0');
  await pg.screenshot({ path: (process.env.SHOT || W + '/shots') + '/db-gone.png' }).catch(() => {});
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
