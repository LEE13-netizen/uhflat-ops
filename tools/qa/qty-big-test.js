// 큰 불출 수(대표 결정 465 = 가, 100~999)가 저장 뒤 보이는 곳에서 줄거나 빠지지 않는지 — 감사 로그 문장 · 재고 불출 합계(브라우저 없이)
//   사용: node tools/qa/qty-big-test.js [저장소 자리]. 화면 흐름 · CSV · 키핑 한 줄은 ui-chatmulti ⑦
const path = require('path'), fs = require('fs'), vm = require('vm');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const g = { console, setTimeout, clearTimeout, Date, Intl, Math, JSON, document: { addEventListener() {}, querySelector: () => null, getElementById: () => null }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, navigator: {}, location: { search: '', hash: '' } }; g.window = g; g.globalThis = g; vm.createContext(g);
const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), g, { filename: f });
['js/model.js', 'js/chatparse.js', 'js/desk.js', 'web/stock.js'].forEach(run);
let bad = 0; const rec = (ok, t, n) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${t}${ok ? '' : ' — ' + n}`); };
const O = g.OPS, now = Date.now();   // 날짜는 도는 기기 시각 그대로(화면 dayOf와 같게) — 한국 시각으로 고정하면 UTC 기기에서 한국 0~9시에 어긋남
rec(O.Desk.qcap() === O.ChatParse.QCAP && O.ChatParse.QCAP === 999 && O.ChatParse.QMAX === 99, '상한은 chatparse 한 곳(자동 99 · 확인 999)', O.Desk.qcap());
const St = O.Stock; St.S.b = 'main'; St.S.cat = 'all'; St.S.from = St.S.to = [new Date(now)].map(d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))[0]; St.S.items = [{ id: 'large', name: '바스 타월', unit: '장', cat: 'linen', on: true }, { id: 'water', name: '생수', unit: '병', cat: 'supply', on: true }]; St.S.moves = []; St.S.recent = []; St.S.base = [];
const rows = St.calc({ deliv: [{ b: 'main', items: { big: 100, water: 100 }, done: { at: now } }, { b: 'main', items: { big: 2 }, done: { at: now } }], snaps: [], lgOk: [] }).rows, r = rows.find(x => x.id === 'large');
rec(r && r.delP === 102, '재고 「불출」 합계 100 + 2 = 102', JSON.stringify(r));
rec(rows.length === 1, '비품(생수)은 재고 표에 없음(12/25 대표 지시)', JSON.stringify(rows.map(x => x.id)));
// 감사 로그의 값 함수(val)는 밖으로 내보내지 않아 파일에 시험용 이름만 붙여 그대로 돌린다(화면 코드는 안 바꿈)
const src = fs.readFileSync(path.join(ROOT, 'web/auditlog.js'), 'utf8'), k = '  function val(v, k, col) {'; vm.runInContext(src.replace(k, '  globalThis.__val = val;\n' + k), g);
const t = g.__val ? g.__val({ water: 100 }, 'items', 'deliveries') : '(val 없음)'; rec(t === '생수 100', '감사 로그 품목 값 = "' + t + '"', t);
process.exit(bad ? 1 : 0);
