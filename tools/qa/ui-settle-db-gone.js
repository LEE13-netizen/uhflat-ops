// 「DB 명단」 취소 · 노쇼 줄 알림 (2026-12-22 재검수 C7 — 취소 줄이 「체크인」 + 금액으로 16칸 복사에 들어가는데 「확인 필요 없음」이던 것)
//   지금은 알리기만 한다(시트에 적는 방식 = 대표 질문 470 답 뒤). 복사 줄 자체는 바뀌지 않아야 한다. 가짜 자료만 쓴다
const fs = require('fs');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
const w = (st, no, room, ci, co) => [st, no, room, 'GuestSecret', ci, co, 1, 'A', 90000, '2026-11-20', '(서초) 아고다', 'KOR', no];
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => { const f = W + (/xlsx/.test(r.request().url()) ? '/node_modules/xlsx/dist/xlsx.full.min.js' : '/node_modules/node-forge/dist/forge.min.js'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message));
  const go = async rows => {
    await pg.goto(BASE + 'settle/db.html?grade=detail'); await pg.waitForFunction(() => window.__settleDbTake && window.SettleStore);
    await pg.evaluate(async rows => {
      localStorage.clear();
      const rooms = {}; rows.forEach(r => { const an = r[2].length === 4 && r[2][0] === '3', no = an ? r[2].slice(1) : r[2]; rooms[(an ? 'annex-' : 'main-') + no] = { b: an ? 'annex' : 'main', no, sheetType: 'A(2인실)' }; });
      localStorage.setItem('opsFrame:v1:property', JSON.stringify({ main: { rooms } }));
      const X = XLSX, wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['전체 고객 목록'], ['UH FLAT 서초'], [], ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적', 'OTA번호']].concat(rows)), 'Sheet1');
      await window.__settleDbTake([new File([new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))], 'w.xlsx')]);
    }, rows); await pg.waitForTimeout(200);
    return pg.evaluate(() => { const T = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim(), run = (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).pop();
      return { box: document.getElementById('goneBox').hidden ? '' : T('goneBox'), row: T('qcList'), verdict: T('verdict'), steps: T('steps'), status: run && run.status, h: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
  };
  const A = w('RS', 'AGD70000001', '801', '2026-12-10', '2026-12-11'), C = w('취소', 'AGD70000002', '802', '2026-12-10', '2026-12-11'), N = w('No Show', 'AGD70000003', '3101', '2026-12-11', '2026-12-12');
  let v = await go([A]);
  rec('① 취소가 없으면 알림 없음 · 「확인 필요 없음」 · 저장 정상 완료', !v.box && /변환 완료 — 확인 필요 없음/.test(v.verdict) && !/취소/.test(v.row + v.steps) && v.status === '정상 완료', JSON.stringify(v));
  v = await go([A, C, N]);
  rec('② 취소 1 · 노쇼 1: 복사 단추 위에 크게 + 방 목록 + 그 날짜 줄', /취소 · 노쇼 2건이 복사에 「체크인」/.test(v.box) && /802호 · 입실 12\/10 · 취소/.test(v.box) && /신관 101호 · 입실 12\/11 · 노쇼/.test(v.box) && /취소 · 노쇼 1줄 포함/.test(v.row) && !/GuestSecret/.test(v.box), v.box);
  rec('② 「확인 필요 없음」이 아님 · 다음 할 일에도 · 저장 확인 대기 · 상태 글자 건수', !/확인 필요 없음/.test(v.verdict + v.steps) && /취소 · 노쇼 2건/.test(v.verdict) && /취소 · 노쇼 2건 시트에서 확인/.test(v.steps) && v.status === '확인 대기' && /취소 1\(취소\)/.test(v.verdict), JSON.stringify({ v: v.verdict, s: v.steps, st: v.status }));
  await pg.click('#qcList [data-qcopy="main"][data-ci="2026-12-10"]'); await pg.waitForTimeout(200);
  const c = await pg.evaluate(async () => ({ t: await navigator.clipboard.readText(), m: document.getElementById('qcMsg').textContent }));
  rec('③ 복사 줄은 예전 그대로(2줄 · 「체크인」, 질문 470 답 전) · 복사 결과 줄에도 알림', c.t.split('\n').length === 2 && c.t.split('\n').every(l => l.split('\t')[13] === '체크인') && /취소 · 노쇼 1줄이 「체크인」/.test(c.m), c.m);
  rec('휴대폰 폭: 가로로 밀리지 않음', v.h[0] <= v.h[1], v.h.join('/'));
  rec('화면 오류 없음', !log.length, log.join(' | ') || '0');
  await pg.screenshot({ path: (process.env.SHOT || W + '/shots') + '/db-gone.png' }).catch(() => {});
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
