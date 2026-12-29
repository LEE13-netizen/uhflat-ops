// 판정이 버그를 놓치지 않는지: 실제 앱 글에 버그를 하나씩 심어(메모리에서만) 같은 씨앗을 돌리고, 심기 전에는 없던 「틀림」이 나오는지. node mut.js <몇 번째|base>  (page.js 가 MUT 환경 변수를 읽음)
module.exports = [
  ['퇴실 완료해도 할 일에 안 올라감', 'js/svc.js', 'row.type === "out" ? !!s.co :', 'row.type === "out" ? !!(s.co && s.start) :'],
  ['VIP 인스펙 없이 입실 가능', 'js/svc.js', '!!(s && s.done && !vipWait(s))', '!!(s && s.done)'],
  ['VIP 대기 글자 안 나옴', 'js/svc.js', 'if (s.done && vipWait(s)) return "VIP 인스펙 대기";', ''],
  ['인스펙 전인데 입실 가능', 'js/svc.js', 'if (s.cleaned) return "인스펙 대기";', 'if (s.cleaned) return "입실 가능";'],
  ['이력 줄이 저장될 때 사라짐', 'js/svc.js', 'log: [entry] }), expect)', 'log: [] }), expect)'],
  ['퇴실 완료 취소가 안 막힘 + 다른 기록 지움', 'js/svc.js', '{ co: null }, actor, "퇴실 완료 취소"', '{ co: null, vip: null, late: null, reply: null }, actor, "퇴실 완료 취소"'],
  ['연장한 방이 투숙 중이 안 됨', 'js/app.js', 'stay: "연박", sameDayIn: false, exs: s.stay', 'stay: "공실", sameDayIn: false, exs: s.stay'],
  ['노쇼 방이 재실 청소에 남음', 'js/svc.js', 'if (st.nsc) return;', ''],
  ['요청 있는 재실 방이 할 일에서 빠짐', 'js/svc.js', 'stayWork(s) || forceDue(row)', 'forceDue(row)'],
  ['동시에 눌러도 안 막힘', 'js/svc.js', 'const firstOnly = (k, extra) => Object.assign({ [k]: null }, extra || {});', 'const firstOnly = () => undefined;'],
];
if (require.main === module) (async () => { const { run } = require('./sim'), i = process.env.MUT, K = new Map(); let acts = 0; for (const s of (process.env.SEEDS || '9301,9302').split(',')) { const w = await run(+s, { acts: 1100, days: 3, fast: +(process.env.FASTM || 1) }); acts += 1100; w.found.forEach(f => K.set(f.k + ' :: ' + f.sig, (K.get(f.k + ' :: ' + f.sig) || 0) + 1)); } console.log(JSON.stringify({ i, acts, k: [...K] })); process.exit(0); })().catch(e => { console.log(JSON.stringify({ i: process.env.MUT, err: String(e.stack).slice(0, 300) })); process.exit(0); });
