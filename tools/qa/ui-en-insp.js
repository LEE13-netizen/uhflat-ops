// 2026-12-22 시험 운영 2차 리허설 B5: 영어 화면에서 메이드 인스펙 마지막 단추 · 결과 줄이 낱말 단위로 섞이던 것("✔ 체크 To · To inspect")
//   js/i18n.js 사전(OPS.I18n.tr)만 시험 — 브라우저 없이. 화면에 실제로 나오는 문장(js/app.js 인스펙 창 · 알림)을 그대로 넣는다
const fs = require('fs'), path = require('path');
const ROOT = process.env.S && fs.existsSync(path.join(process.env.S, 'site/js')) ? path.resolve(fs.realpathSync(path.join(process.env.S, 'site/js')), '..') : path.resolve(__dirname, '..', '..');
globalThis.window = globalThis; globalThis.document = { documentElement: {}, addEventListener() {}, body: null }; globalThis.localStorage = { getItem() { return null; }, setItem() {} }; globalThis.MutationObserver = class { observe() {} };
require(path.join(ROOT, 'js/i18n.js'));
const tr = globalThis.OPS.I18n.tr, HAS_KO = /[가-힣]/;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const C = [
  ['✔ 체크 끝 · 인스펙 대기', '✔ Check done · wait for inspection'],
  ['✓ 본관 1101 체크 저장 · 문제 없음 → 인스펙 대기(부서장 · 하우스맨이 확인)', '✓ Main 1101 Checklist saved · no problems → waiting for inspection (team lead or houseman checks)'],
  ['인스펙 대기 — 부서장 · 하우스맨 확인', 'To inspect — team lead or houseman checks'],
  ['담당 없음 · 지금 할 방', 'Unassigned · ready now'],
  ['담당 없음 29실 · 지금 할 방 7', 'Unassigned 29 rooms · ready now 7']
];
C.forEach(([ko, en]) => { const t = tr(ko); rec('영어: ' + ko, t === en && !HAS_KO.test(t) && !/체크 To|To inspect\(/.test(t), t); });
// 바뀌지 말아야 할 기존 문장(같은 낱말을 쓰는 것)
const K = [['인스펙 대기', 'To inspect'], ['청소 끝 · 인스펙 대기', 'Cleaned · to inspect'], ['끝', 'To'], ['저장', 'Save']];
K.forEach(([ko, en]) => { const t = tr(ko); rec('그대로: ' + ko, t === en, t); });
const f = R.filter(x => !x).length; console.log(f ? `ui-en-insp: ${f}개 실패` : `ui-en-insp: ALL PASS (${R.length})`); process.exit(f ? 1 : 0);
