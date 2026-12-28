// 채팅 글 끝 상태 한 낱말 · 사람이 할 일만(2026-12-28 대표 지시, 질문 588 "여기 채팅창 하단에 뜨는게 너무 많아서 저거 없애야 …")
//   ① 알아들은 글 = 글 + 낱말 하나(결과 상자 · 꼬리표 · 큰 호수 0) ② 글에 없는 것을 시스템이 정했을 때만 그 낱말 ③ 단추는 사람이 할 일에만
//   ④ 글을 누르면 자세히: 예전 결과 줄 · 누가 언제 · [취소] · [완료] … 단추 빠짐 0 ⑤ 여러 건 · 영어 · 휴대폰 넘침 0
//   ⑥ 청소가 늦다고 알리는 말은 청소 요청이 아님(표). 이름 · 글은 모두 지어낸 시험 값
const { boot, left, u } = require('./ui-en-chat.js'), { chromium } = require('./ui-common.js');
const fs = require('fs'), path = require('path'), ROOT = process.env.S && fs.existsSync(path.join(process.env.S, 'site/js')) ? path.resolve(fs.realpathSync(path.join(process.env.S, 'site/js')), '..') : path.resolve(__dirname, '..', '..');   // run-all은 시험을 임시 폴더로 복사
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = (id, at, body, no, items, x) => u(id, at, '김시험', 'FO', body, Object.assign({ uid: 'u-me', rooms: ['main-' + no], parse: { kind: 'deliv', room: no, rid: 'main-' + no, items }, ref_col: 'deliveries', ref_id: 'd' + id }, x || {}));
const clean = (no, x) => Object.assign({ kind: 'clean', room: no, rid: 'main-' + no, from: '', to: '', kinds: ['정비'], only: '' }, x || {});
const ROWS = [
  D(1, '0:01', '본관 1111호 생수 4병', '1111', [{ id: 'water', qty: 4 }]), D(2, '0:02', '1203 생수 4병', '1203', [{ id: 'water', qty: 4 }]), D(3, '0:03', '본관 1203 생수 주세요', '1203', [{ id: 'water', qty: 1 }]),
  D(4, '0:04', '본관 1111 수건 2장', '1111', [{ id: 'big', qty: 2 }]), D(5, '0:05', '본관 1111 생수 5병', '1111', [{ id: 'water', qty: 5 }]), D(6, '0:06', '본관 1111 생수 6병', '1111', [{ id: 'water', qty: 6 }]),
  u(7, '0:07', '박시험', 'HK', '1005호 변기가 막혔습니다', { rooms: ['main-1005'], parse: { kind: 'defect', room: '1005', rid: 'main-1005', items: [] }, ref_col: 'tasks', ref_id: 't7' }),
  D(8, '0:08', '1203 생수 7병', '1203', [{ id: 'water', qty: 7 }], { rooms: [], ref_col: null, ref_id: null, parse: { kind: 'deliv', room: '1203', rid: '', items: [{ id: 'water', qty: 7 }], need: 'bld' } }),
  u(9, '0:09', '김시험', 'FO', '1006호 11~15 정비 부탁드립니다', { uid: 'u-me', rooms: ['main-1006'], parse: clean('1006', { from: '11:00', to: '15:00' }) }),
  u(10, '0:10', '김시험', 'FO', '1007호 정비 부탁드립니다', { rooms: ['main-1007'], parse: clean('1007') }),
  u(11, '0:11', '김시험', 'FO', '1008호 정비 부탁드립니다', { rooms: ['main-1008'], parse: clean('1008') }),
  u(12, '0:12', '김시험', 'FO', '1111호 청소 오래걸려요', { rooms: ['main-1111'], parse: { kind: 'chat' } }),
  u(13, '0:13', '김시험', 'FO', '본관 1111 생수 2병, 본관 1005 생수 3병, 본관 1006 생수 1병', { uid: 'u-me', rooms: ['main-1111', 'main-1005', 'main-1006'], parse: { kind: 'multi', list: ['1111', '1005', '1006'].map((no, i) => ({ kind: 'deliv', room: no, rid: 'main-' + no, items: [{ id: 'water', qty: [2, 3, 1][i] }] })) } }),
  u(14, '0:14', '이시험', 'MG', '1010호 그거 좀 봐 주시겠어요', { rooms: ['main-1010'] }), u(15, '0:15', '이시험', 'MG', '네 확인했습니다', { parse: { kind: 'chat' } }),
  D(16, '0:16', '본관 1111 생수 300병', '1111', [], { ref_col: null, ref_id: null, parse: { kind: 'deliv', room: '1111', rid: 'main-1111', items: [], need: 'check' } })
];
const st = (id, state, col, idx) => Object.assign({ id, col: col || 'deliveries', ref: (col === 'tasks' ? 't' : 'd') + id + (idx == null ? '' : '-' + idx), state }, idx == null ? {} : { idx });
const REFS = [st(1, 'open'), st(2, 'open'), st(3, 'doing'), st(4, 'open'), st(5, 'done'), st(6, 'cancel'), st(7, 'open', 'tasks'), st(13, 'done', null, 0), st(13, 'done', null, 1), st(13, 'open', null, 2)];
const PRE = `OPS.ChatData.rooms = ['main-1111','main-1203','annex-1203','main-1005','main-1006','main-1007','main-1008','main-1010']; OPS.ChatData.loadRooms = async () => OPS.ChatData.rooms;
  OPS.dlvDoc = id => id === 'd5' ? { id, done: { by: '박시험', at: Date.parse('2026-12-02T01:12:00Z') } } : null;
  OPS.ChatData.cleanStates = async J => new Map(J.map(j => [j.key, j.msgId === 9 ? { mine: true, reply: { type: 'time', window: '11:00~15:00' } } : j.msgId === 10 ? { mine: true, reply: { type: 'time', window: '13:00~17:00' } } : {}]));`;
const FO = { dept: 'FO', homeB: '', allowed: ['FO'], deptName: '프론트', name: '김시험', title: '매니저' };
const look = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#chatFeed .chmsg[data-cid]')].map(e => { const T = s => { const x = e.querySelector(s); return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; }; return [e.dataset.cid, { q: T('.chq'), cls: (e.querySelector('.chq') || {}).className || '', ask: T('.chask'), b: [...e.querySelectorAll('.bub button')].map(b => b.textContent.trim()), box: e.querySelectorAll('.chres, .chneed, .chlab, .chrm').length, room: !!e.querySelector('.chqb b.chroom') }]; })));
if (require.main === module) (async () => {
  const b = await chromium.launch();
  try {
    { const { ctx, page } = await boot(b, FO, { lang: 'ko', rows: ROWS, refs: REFS, need: [{ id: 14, why: 'unknown' }, { id: 16, why: 'check' }], size: { width: 1440, height: 900 }, pre: PRE });
      await page.evaluate(() => { const e = document.querySelector('[data-tab="center"]'); if (e) e.click(); }); await page.waitForTimeout(900); await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const c = document.querySelector('[data-chchip="all"]'); if (c) c.click(); return OPS.Chat.refresh(); }); await page.waitForTimeout(600);
      const f = await look(page), S = i => (f[i] || {}).q, only = i => f[i] && !f[i].b.length && !f[i].box && !f[i].ask;
      rec('① 글 + 낱말 하나: 결과 상자 · 꼬리표 · 큰 호수 · 단추 0', [1, 2, 3, 4, 5, 6, 7, 9, 10, 13].every(only) && Object.values(f).every(x => !x.box) && f[1].room, JSON.stringify([1, 2, 5, 13].map(i => f[i])));
      rec('① 접수 · 가는 중 · ✓ 완료 · 취소됨', S(1) === '접수' && S(3).endsWith('가는 중') && S(5) === '✓ 완료' && S(6) === '취소됨' && S(7) === '접수' && /s-done/.test(f[5].cls), [1, 3, 5, 6, 7].map(S).join(' | '));
      rec('② 글에 없는 것을 정했을 때만: 두 동 호수 = 본관 · 안 쓴 수 = 1 · 수건 = 바스', S(2) === '본관 접수' && S(3) === '1 가는 중' && S(4) === '바스 2 접수', [2, 3, 4].map(S).join(' | '));
      rec('② 청소: 시각을 쓴 글은 낱말만 · 안 쓴 글은 넣은 시간', S(9) === '접수' && S(10) === '13:00~17:00 접수', [9, 10].map(S).join(' | '));
      rec('③ 사람이 할 일만 단추: 동 고르기 · 청소표에 넣기 · 무슨 일 · 수 확인', /어느 동\?/.test(f[8].ask) && f[8].b.join() === '본관 1203,신관 1203' && f[11].b.join() === '청소표에 넣기' && /무슨 일인가요\?/.test(f[14].ask) && f[14].b.join() === '시설로,분실물로,그냥 대화' && /맞나요\?/.test(f[16].ask) && /생수 300/.test(f[16].b[0]), JSON.stringify([8, 11, 14, 16].map(i => [f[i].ask, f[i].b])));
      rec('③ 대화 · 청소가 늦다는 말 = 아무것도 없음', only(15) && only(12) && !S(15) && !S(12), JSON.stringify([f[15], f[12]]));
      rec('⑤ 여러 건 = 낱말 하나', S(13) === '✓ 2/3', S(13));
      const det = async i => { await page.click(`#chatFeed [data-cid="${i}"] .chqb`); await page.waitForTimeout(250); return page.evaluate(i => { const e = document.querySelector(`#chatFeed [data-cid="${i}"] .bub`); return { t: e.textContent.replace(/\s+/g, ' '), b: [...e.querySelectorAll('button')].map(b => b.textContent.trim()) }; }, i); };
      const a = await det(1), c = await det(5), d = await det(13), g = await det(9), cl = await det(11); await det(11); const z = (await look(page))[11];
      rec('④ 누르면 읽은 내용 + [취소]', /불출 · 본관 1111 · 생수 4/.test(a.t) && a.b.includes('취소'), JSON.stringify(a)); rec('④ 누가 언제 끝냈는지', /박시험 10:12/.test(c.t), c.t);
      rec('④ 여러 건은 건마다 · 청소는 [되돌리기]', /이 글에서 3건/.test(d.t) && d.b.join() === '취소' && g.b.includes('되돌리기') && cl.b.includes('청소표에 넣기'), JSON.stringify([d.b, g.b, cl.b])); rec('④ 다시 누르면 접힘', !z.box && z.b.join() === '청소표에 넣기', JSON.stringify(z));
      // 쓰는 동안 미리 보기: 짐작 · 확인 필요일 때만
      const pv = {}; for (const t of ['본관 1111호 생수 4병', '1203 생수 4병', '본관 1111 생수 주세요', '본관 1111 11~15 정비', '본관 1111 정비', '1111호 청소 오래걸려요', '본관 1111 생수 300병', '본관 1111 생수 2병, 본관 1005 생수 3병']) { await page.fill('#chatIn', t); pv[t] = await page.evaluate(() => document.getElementById('chatPrev').textContent.trim()); } await page.fill('#chatIn', '');
      rec('⑦ 미리 보기: 글과 똑같이 읽었으면 없음', ['본관 1111호 생수 4병', '본관 1111 11~15 정비', '1111호 청소 오래걸려요', '본관 1111 생수 2병, 본관 1005 생수 3병'].every(t => !pv[t]), JSON.stringify(pv)); rec('⑦ 짐작 · 확인 필요면 보임', /본관 · 신관/.test(pv['1203 생수 4병']) && /1로 봄/.test(pv['본관 1111 생수 주세요']) && /시간 없음/.test(pv['본관 1111 정비']) && /300/.test(pv['본관 1111 생수 300병']), '4가지');
      // 단추 빠짐 0: 모든 글을 자세히로 열었을 때의 단추 = 예전 결과 줄의 단추. 평소에 보이는 단추는 모두 그 안에 있음
      const all = await page.evaluate(() => { const G = () => [...document.querySelectorAll('#chatFeed .bub button')].map(b => [...b.attributes].filter(a => a.name.startsWith('data-ch')).map(a => a.name + '=' + a.value).join()), q = G(); OPS.Chat.all(true); const A = G(); OPS.Chat.all(false); return { q, A, miss: q.filter(x => !A.includes(x)) }; });
      rec('④ 평소 단추는 모두 자세히에도 있음', !all.miss.length && all.A.length > all.q.length, `평소 ${all.q.length} · 자세히 ${all.A.length} · 빠짐 ${all.miss}`); await ctx.close(); }
    { const { ctx, page } = await boot(b, { title: '룸메이드', name: 'Maria Test', uid: 'u-mm' }, { mobile: true, rows: ROWS.filter(r => r.id !== 13), refs: REFS, need: [{ id: 14, why: 'unknown' }], size: { width: 390, height: 844 }, pre: PRE });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(900); await page.evaluate(() => { const c = document.querySelector('[data-chchip="all"]'); if (c) c.click(); return OPS.Chat.refresh(); }); await page.waitForTimeout(700);
      const f = await look(page), L = await left(page), o = await page.evaluate(() => ({ w: document.documentElement.scrollWidth - innerWidth, over: [...document.querySelectorAll('#chatFeed .chqr, #chatFeed .chask, #chatFeed .chq')].filter(e => e.scrollWidth > e.clientWidth + 1).length, h: Math.min(...[...document.querySelectorAll('#chatFeed .chask button')].map(b => b.getBoundingClientRect().height)) }));
      rec('⑤ 영어 · 휴대폰: 낱말도 영어 · 한글 0 · 넘침 0 · 단추 44', f[1].q === 'Received' && /Done/.test(f[5].q) && !L.length && o.w <= 0 && !o.over && o.h >= 44, JSON.stringify([f[1].q, f[2].q, f[3].q, f[5].q, f[8].q, L, o]));
      rec('③ 누를 것이 없는 직원에게는 낱말만', f[8].q === 'Needs check' && !f[8].b.length && !f[8].ask, JSON.stringify(f[8])); await ctx.close(); }
    const who = async (a, x) => { const { ctx, page } = await boot(b, a, Object.assign({ lang: 'ko', rows: ROWS, refs: REFS, need: [], size: { width: 390, height: 844 }, mobile: true, pre: PRE + "OPS.taskDoc = id => ({ id, toDept: 'FM', status: '접수' });" }, x)); await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(700); await page.evaluate(() => { const c = document.querySelector('[data-chchip="all"]'); if (c) c.click(); return OPS.Chat.refresh(); }); await page.waitForTimeout(500);
      const d = await page.evaluate(() => [...document.querySelectorAll('#chatFeed [data-chdone]')].map(e => e.dataset.chdone)), f = await look(page), o = await page.evaluate(() => [...document.querySelectorAll('#chatFeed .chqr')].filter(e => e.scrollWidth > e.clientWidth + 1).length); await ctx.close(); return { d: d.join(), q: f[1].q, o }; };
    const [hm, hm2, mdc, fm] = [await who({ title: '하우스맨', uid: 'u-h' }), await who({ title: '하우스맨', uid: 'u-h', homeB: 'annex' }), await who({ title: '룸메이드', uid: 'u-m' }), await who({ dept: 'FM', homeB: '', allowed: ['FM'], title: '매니저', uid: 'u-f' })];
    rec('⑧ [완료]는 그 일을 할 사람에게만: 하우스맨 = 그 동 열린 불출(여러 건은 건마다) · 시설 = 시설 업무', hm.d === '1,2,3,4,13|2' && hm.q === '접수' && fm.d === '7' && !hm.o, JSON.stringify([hm, fm])); rec('⑧ 다른 동 하우스맨 · 룸메이드 · 프론트에는 없음', !hm2.d && !mdc.d, JSON.stringify([hm2, mdc]));
    const P = require(path.join(ROOT, 'js/chatparse.js')), K = { rooms: ['main-1111'], now: '10:00', today: [2026, 12, 2] };
    const kind = t => { const r = P.parseMany ? P.parseMany(t, K) : P.parse(t, K); return r.kind === 'multi' ? r.list.map(x => x.kind).join('+') : r.kind; };
    const SLOW = ['청소 오래걸려요', '청소 늦어져요', '정비 밀렸어요', '청소가 좀 지연됩니다', '청소 아직 안 끝났어요', '청소 하고 있어요', '아직 청소 중이에요', '청소 시간 더 걸려요', '청소 아직 못 했어요', '청소가 생각보다 오래 걸릴 것 같습니다', '청소 늦습니다', 'cleaning is late', 'cleaning taking longer', 'still cleaning'], bad = SLOW.filter(t => kind('1111호 ' + t) !== 'chat');
    rec('⑥ 늦음 · 오래 걸림 · 밀림 · 아직 · 하는 중 = 대화', !bad.length, bad.length ? bad.map(t => t + '=' + kind('1111호 ' + t)).join(' | ') : SLOW.length + '문장');
    const ASK = [['청소 부탁드려요', 'clean'], ['청소 늦어도 3시까지', 'clean'], ['청소 밀렸는데 빨리 해주세요', 'clean'], ['정비', 'clean'], ['청소 11~15', 'clean'], ['late cleaning please', 'clean'], ['밀린 청소 해주세요', 'clean'], ['청소 늦어지니 생수 2병 먼저 주세요', 'deliv'], ['물 안 내려가요 청소 늦어요', 'defect']], b2 = ASK.filter(([t, k]) => kind('1111호 ' + t) !== k);
    rec('⑥ 진짜 요청은 그대로', !b2.length, b2.length ? b2.map(([t]) => t + '=' + kind('1111호 ' + t)).join(' | ') : ASK.length + '문장');
  } catch (e) { rec('시험이 끝까지 돎', false, String(e && e.stack).slice(0, 500)); }
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `ui-chat-quiet: ${n}개 실패` : `ui-chat-quiet: ALL PASS (${R.length})`); process.exit(n ? 1 : 0);
})();
module.exports = { ROWS, REFS, PRE, FO };
