// 대표 결정 632 · 633(DB 규칙 0122): 청소표 담당 이름의 한 글자 다른 표기 찾기(_shared/name-near.js). 지어낸 이름만
const ROOT = process.argv[2] || require('path').resolve(__dirname, '../..'); const { near, plan, fill } = require(ROOT + '/supabase/functions/_shared/name-near.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) bad++; };
// 정답을 손으로 적은 표
[['아르빈', '아르번', 1, '모음'], ['아르빈', '아르비', 1, '받침 빠짐'], ['아르빈', '아르빙', 1, '받침 다름'], ['아르빈', '아르민', 0, '첫소리'], ['아르빈', '아루번', 0, '두 곳'], ['아르빈', '아르벙', 0, '한 글자 안 두 곳'], ['아르빈', '아르빈', 0, '같음'],
  ['아르빈', '아르빈트', 0, '글자 수'], ['하나', '한나', 1, '두 글자'], ['arvin', 'arven', 0, '영어'], ['아르빈', 'arvin', 0, '섞임'], ['', '하나', 0, '빈 이름'], ['가', '거', 0, '한 글자'], ['직원1', '직원2', 0, '숫자']]
  .forEach(([a, b, w, m]) => ok(near(a, b) === !!w && near(b, a) === !!w, `비슷함 ${m}: ${a} ↔ ${b} = ${w ? '예' : '아니오'}`));
const ac = (name, b = 'main', clean = '') => ({ name, clean, b }), P = (names, accts, alts = []) => { const r = plan({ names: names.map(n => Array.isArray(n) ? { n: n[0], b: n[1] } : { n, b: 'main' }), accts, alts }); return r.add.map(x => `${x.b}:${x.n}>${x.k}:${x.s}`).join(' ') + (r.drop.length ? ' -' + r.drop.map(x => x.n + '>' + x.k).join(' ') : ''); };
const eq = (g, w, m) => ok(g === w, `${m} — "${g}"`);
eq(P(['아르번'], [ac('아르빈'), ac('소피타')]), 'main:아르번>아르빈:auto', '세 글자 · 후보 하나 → 자동');
eq(P(['한나'], [ac('하나')]), 'main:한나>하나:ask', '두 글자 → 부서장에게 물음');
eq(P(['아르번'], [ac('아르빈'), ac('아르반')]), '', '후보가 둘 → 아무것도 안 함');
eq(P(['아르번'], [ac('아르빈'), ac('arvint', 'main', '아르빈')]), 'main:아르번>아르빈:auto', '같은 이름을 쓰는 계정 둘(이름 · 청소표 이름) → 후보 하나');
eq(P(['아르번'], [ac('아르빈'), ac('아르번')]), '', '그 이름의 직원이 따로 있음 → 안 함');
eq(P(['아르번'], [ac('아르빈', 'main', '아르번')]), '', '임시로 청소표 이름 칸에 적어 둔 표기 → 정확한 이름이라 안 함');
eq(P(['아르번'], [ac('아르빈', 'annex')]), '', '다른 동 계정 → 안 함');
eq(P([['아르번', 'annex'], '아르번'], [ac('아르빈', 'annex')]), 'annex:아르번>아르빈:auto', '동마다 따로');
eq(P(['아르번'], [ac('아르빈', '')]), 'main:아르번>아르빈:ask', '담당 동이 빈 계정 → 물음');
eq(P(['아르번'], [ac('아르빈'), ac('아르반', '')]), '', '담당 동이 빈 계정도 후보로 셈 → 둘이면 안 함');
eq(P(['아르번'], [ac('arvint', 'main', '아르빈')]), 'main:아르번>아르빈:auto', '영어 이름 계정은 한글 청소표 이름과 비교');
eq(P(['아르번'], [ac('아르빈')], [{ b: 'main', n: '아르번', k: '아르빈', s: 'no' }]), '', '[아님]을 누른 짝은 다시 안 함');
eq(P(['아르번'], [ac('아르빈')], [{ b: 'main', n: '아르번', k: '다른이', s: 'ok' }]), '', '이미 정해진 표기는 그대로');
eq(P(['한나'], [ac('하나'), ac('한너')], [{ b: 'main', n: '한나', k: '하나', s: 'ask' }]), ' -한나>하나', '묻던 것에 후보가 하나 더 생김 → 물음을 거둠');
eq(P(['한나'], [ac('하나')], [{ b: 'main', n: '한나', k: '하나', s: 'ask' }]), '', '이미 묻고 있으면 그대로');
ok(plan(null).add.length === 0 && plan({}).add.length === 0, '자료가 비어도 멈추지 않음');
(async () => {
  const inp = { names: [{ b: 'main', n: '아르번' }], accts: [ac('아르빈')], alts: [] }, mk = (i, f) => { const c = []; return { c, rpc: async (n, a) => { c.push([n, a]); return n === 'clean_alt_input' ? i() : f(); } }; };
  let m = mk(() => ({ data: inp }), () => ({ data: { auto: 1, ask: 0 } })), r = await fill(m, '2030-01-16'); ok(r.auto === 1 && m.c[0][1].p_date === '2030-01-16' && m.c[1][1].p.add[0].k === '아르빈', '채우기: 읽기 → 저장 한 번씩');
  m = mk(() => ({ error: { code: 'PGRST202' } }), () => ({})); r = await fill(m, 'x'); ok(r === 'none' && m.c.length === 1, '0122 없는 DB → 조용히 넘어감');
  m = mk(() => { throw new Error('끊김'); }, () => ({})); ok(await fill(m, 'x') === 'fail', '읽다 끊겨도 오류를 던지지 않음');
  m = mk(() => ({ data: inp }), () => ({ error: {} })); ok(await fill(m, 'x') === 'fail', '저장이 안 돼도 오류를 던지지 않음');
  const t0 = Date.now(); m = mk(() => new Promise(() => {}), () => ({})); ok(await fill(m, 'x', 80) === 'late' && Date.now() - t0 < 1000, '답이 없으면 정한 시간에 그만둠');
  m = mk(() => ({ data: { ...inp, names: [] } }), () => ({})); ok(await fill(m, 'x') === 'same' && m.c.length === 1, '할 것이 없으면 저장을 부르지 않음');
  console.log(bad ? 'SOME FAIL' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
