// 「최근 내 기록 [되돌리기]」(web/mine.js, DB 규칙 0039 · 0047) — 가짜 서버(rpc 흉내)로 화면만 시험한다
//   ① 서버에 audit_mine이 없으면(운영 적용 전) 자리가 비어 아무것도 안 보임 · 공용 계정도 안 보임
//   ② 개인 계정: 최근 내 기록 줄(시각 · 객실 · 동작 이름) · 되돌릴 수 있는 줄만 [되돌리기] · 되돌린 줄은 "되돌림"
//   ③ [되돌리기] → 미리 보기 → 확인 창(방법 · OPS 안만) → 되돌림 → "되돌렸습니다" · 목록 다시
//   ④ 서버가 거절하면(충돌) 한국어 이유 그대로
//   ⑤ 앱 화면(처리 대기)이 다시 그려지면 자리가 저절로 채워짐 · 같은 거르기는 바로 다시 묻지 않음 · 휴대폰 폭 · 누르는 곳 44
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [
  { id: 33, at: '2026-12-02T01:10:00Z', col: 'roomSvc', doc_id: '2026-12-02__main-1201', room: 'main-1201', label: '청소 완료', op: 'update', undone: false, can: true },
  { id: 32, at: '2026-12-02T01:05:00Z', col: 'deliveries', doc_id: 'd1', room: 'main-1202', label: '불출 완료', op: 'update', undone: false, can: true },
  { id: 31, at: '2026-12-02T00:50:00Z', col: 'roomSvc', doc_id: '2026-12-02__main-1201', room: 'main-1201', label: '청소 시작', op: 'update', undone: true, can: false }
];
async function boot(b, auth, mode) {
  const { ctx, page, log } = await open(b, { role: 'hk', mobile: !!(auth && auth.mobile) });
  await page.evaluate(([auth, rows, mode]) => {
    window.__calls = [];
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', dept: 'HK', role: 'staff', allowed: ['HK'] }, auth);
    OPS.SB = { rpc: async (fn, args) => {
      window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
      if (mode === 'nofn') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.audit_mine' } };
      if (fn === 'audit_mine') { const p = args.p || {}; return { data: { rows: rows.filter(r => (!p.room || r.room === p.room) && (!p.col || r.col === p.col)).slice(0, p.limit || 10) }, error: null }; }
      if (fn === 'audit_undo') {
        if (args.p_id === 32 && args.p_confirm) return { data: null, error: { code: '40001', message: '그 뒤에 시험프론트님이 (12-02 10:06) 바꿔서 되돌릴 수 없습니다' } };
        if (args.p_confirm) { rows[0].undone = true; rows[0].can = false; return { data: { ok: true, method: 'R' }, error: null }; }
        return { data: { ok: false, preview: true, method: 'R', siblings: 0, note: 'OPS 안의 기록만 되돌립니다. 이미 나간 알림 · 문자 · 사람이 한 일은 되돌아가지 않습니다' }, error: null };
      }
      return { data: null, error: { code: 'x', message: 'no' } };
    } };
    window.__dlg = []; window.confirm = m => { window.__dlg.push(m); return true; };   // 공용 열기(ui-common)가 확인 창을 이미 받으므로 글만 잡는다
  }, [auth || {}, JSON.parse(JSON.stringify(ROWS)), mode || '']);
  if (!(await page.evaluate(() => !!window.OPS_MINE))) await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/mine.js' });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  await page.evaluate(() => { OPS_MINE._reset(); OPS_MINE.roomName = id => ({ 'main-1201': '1201호', 'main-1202': '1202호' })[id] || ''; });
  return { ctx, page, log };
}
const put = (page, f, title) => page.evaluate(([f, t]) => { const d = document.createElement('div'); d.id = 'mineT'; d.innerHTML = OPS_MINE.slot(f, t); document.body.prepend(d); }, [f, title]).then(() => page.waitForTimeout(400));
(async () => {
  const b = await chromium.launch();
  // ①
  for (const [auth, mode, label] of [[{}, 'nofn', '서버에 audit_mine 없음(0039 · 0047 운영 전)'], [{ kind: 'legacy' }, '', '공용 계정']]) {
    const { ctx, page } = await boot(b, auth, mode);
    await put(page, {}, '최근 내 기록');
    const v = await page.evaluate(() => { const e = document.querySelector('#mineT .mine'); return { txt: e ? e.textContent.trim() : '', vis: e ? e.getBoundingClientRect().height : 0 }; });
    rec(`① ${label}: 아무것도 안 보임`, !v.txt && !v.vis, JSON.stringify(v));
    await ctx.close();
  }
  // ②~④
  const { ctx, page, log } = await boot(b, {});
  await put(page, {}, '최근 내 기록');
  let v = await page.evaluate(() => ({ txt: document.querySelector('#mineT .mine').textContent.replace(/\s+/g, ' '), undo: [...document.querySelectorAll('#mineT [data-mineundo]')].map(x => +x.dataset.mineundo), call: window.__calls[0] }));
  rec('② 최근 내 기록: 시각 · 객실 · 동작 이름 · "나만 보임"', /최근 내 기록/.test(v.txt) && /나만 보임/.test(v.txt) && /10:10 1201호 · 청소 완료/.test(v.txt) && /1202호 · 불출 완료/.test(v.txt), v.txt.slice(0, 120));
  rec('② [되돌리기]는 되돌릴 수 있는 줄만(33 · 32), 되돌린 줄(31)은 "되돌림"', JSON.stringify(v.undo) === '[33,32]' && /청소 시작 되돌림/.test(v.txt), JSON.stringify(v.undo));
  rec('② 서버에 묻는 것 = audit_mine(최근 3줄) — 값 · 남의 줄은 서버가 안 줌', v.call && v.call[0] === 'audit_mine' && v.call[1].p.limit === 3, JSON.stringify(v.call));
  await page.evaluate(() => document.querySelector('#mineT [data-mineundo="33"]').click()); await page.waitForTimeout(500);
  v = await page.evaluate(() => ({ u: window.__calls.filter(c => c[0] === 'audit_undo').map(c => c[1]), d: window.__dlg, msg: (document.querySelector('#mineT .mine-msg') || {}).textContent || '', undo: [...document.querySelectorAll('#mineT [data-mineundo]')].map(x => +x.dataset.mineundo) }));
  rec('③ 미리 보기 → 확인 창(방법 · OPS 안만) → 되돌림 → "되돌렸습니다" · 그 줄 [되돌리기] 사라짐', v.u.length === 2 && v.u[0].p_confirm === false && v.u[1].p_confirm === true && /방법: 바뀐 칸을 전 값으로/.test(v.d[0] || '') && /OPS 안의 기록만/.test(v.d[0] || '') && /되돌렸습니다\(청소 완료\)/.test(v.msg) && JSON.stringify(v.undo) === '[32]', v.msg + ' ' + JSON.stringify(v.undo));
  await page.evaluate(() => document.querySelector('#mineT [data-mineundo="32"]').click()); await page.waitForTimeout(500);
  v = await page.evaluate(() => (document.querySelector('#mineT .mine-msg.err') || {}).textContent || '');
  rec('④ 충돌이면 서버 이유 그대로("그 뒤에 ○○님이 … 바꿔서")', /그 뒤에 시험프론트님이/.test(v), v);
  // ⑤ 같은 거르기는 바로 다시 묻지 않음(다시 그려져도) · 객실 거르기는 그 객실 줄만 · 객실 이름 생략
  const n0 = await page.evaluate(() => window.__calls.filter(c => c[0] === 'audit_mine').length);
  await page.evaluate(() => document.getElementById('mineT').remove()); await put(page, {}, '최근 내 기록');
  const n1 = await page.evaluate(() => window.__calls.filter(c => c[0] === 'audit_mine').length);
  rec('⑤ 화면이 다시 그려져도 8초 안에는 서버에 다시 묻지 않음', n1 === n0, `${n0} → ${n1}`);
  await page.evaluate(() => document.getElementById('mineT').remove()); await put(page, { room: 'main-1201' }, '이 객실 — 최근 내 기록');
  v = await page.evaluate(() => document.querySelector('#mineT .mine').textContent.replace(/\s+/g, ' '));
  rec('⑤ 객실 창 자리: 그 객실 줄만 · 객실 이름은 다시 안 씀', /이 객실 — 최근 내 기록/.test(v) && /청소 완료/.test(v) && !/불출/.test(v) && !/1201호/.test(v), v.slice(0, 100));
  // ⑤ 앱 화면에 자리가 실제로 들어감(처리 대기 · 단순 화면 · 객실 창 · 업무 창 코드) — 처리 대기를 다시 그려 확인
  await page.evaluate(() => { const b = document.createElement('button'); b.dataset.tab = 'work'; document.body.appendChild(b); b.click(); b.remove(); }); await page.waitForTimeout(800);
  v = await page.evaluate(() => { const e = document.querySelector('#view .mine[data-mine], main .mine[data-mine], .hub .mine[data-mine]'); return e ? { k: e.dataset.mine, txt: e.textContent.replace(/\s+/g, ' ').slice(0, 80) } : null; });
  rec('⑤ 처리 대기(불출 · 업무)에 "최근 내 기록" 자리가 저절로 채워짐', !!v && /최근 내 기록/.test(v.txt), JSON.stringify(v));
  const bad = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 2).join(' | ') || '0');
  await ctx.close();
  // 휴대폰
  { const { ctx, page } = await boot(b, { mobile: true });
    await put(page, {}, '최근 내 기록');
    const m = await page.evaluate(() => { const p = document.querySelector('#mineT .mine'); return { sw: p.scrollWidth, cw: p.clientWidth, tap: Math.min(...[...p.querySelectorAll('button')].map(e => e.getBoundingClientRect().height)) }; });
    rec('휴대폰 폭: 가로로 밀리지 않음 · [되돌리기] 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
    await ctx.close(); }
  // 영어 화면(룸메이드): 제목 · 줄 · 확인 창 · 결과에 한국어가 남지 않음(거절 이유의 직원 이름만 그대로)
  { const { ctx, page } = await boot(b, { mobile: true });
    await page.evaluate(() => OPS.I18n.set('en')); await put(page, {}, '최근 내 기록');
    const t0 = await page.evaluate(() => document.querySelector('#mineT .mine').textContent.replace(/\s+/g, ' ').replace(/120\d호/g, ''));
    await page.evaluate(() => document.querySelector('#mineT [data-mineundo="33"]').click()); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ d: window.__dlg.join(' | '), m: document.querySelector('#mineT .mine-msg').textContent }));
    await page.evaluate(() => document.querySelector('#mineT [data-mineundo="32"]').click()); await page.waitForTimeout(500);
    const e = await page.evaluate(() => document.querySelector('#mineT .mine-msg.err').textContent);
    rec('영어 화면: 목록 · 확인 창 · 결과 · 거절 이유가 영어', !/[가-힣]/.test(t0 + r.d + r.m + e.replace(/시험\S+/, '')) && /Undo this record\?/.test(r.d), JSON.stringify([t0, r.d, r.m, e]));
    await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
