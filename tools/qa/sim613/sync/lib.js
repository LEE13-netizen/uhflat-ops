// 결정 613-② 연동 시뮬레이터 공용(가짜 자료만). 씨앗 하나 = 같은 결과.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '../../../..');
global.window = global;
// PATCH(시험 안에서만, 앱 파일은 그대로): 월 경계 이음 고침 후보를 끼운다. srv = 서버 · 화면 쪽만, all = 구글 스크립트까지. PATCH_V = a(번호+성함 다름) · b(a + 아는 표시가 하나라도 같으면 잇기) · c(번호만 다름)
const LINK0 = 'return b.s.slice(8) === "01" && (!b.ch || !a.ch || b.ch === a.ch) && !monthSplitApart(a, b);';
const COND = { a: 'namesDiffer(a, b) && !sameBooking(a, b)', b: 'namesDiffer(a, b) && !sameIds(a, b).length', c: '!sameBooking(a, b)' }[process.env.PATCH_V || 'b'];
const patchCT = t => { if (t.indexOf(LINK0) < 0) throw Error('PATCH 자리 없음'); return t.replace(LINK0, 'if (b.s.slice(8) === "01" && !(a.txt || b.txt) && !(a.cco && a.cco > b.s || b.cci && b.cci < b.s) && a.ids && b.ids && a.ids.some(x => x[0] === "b") && b.ids.some(x => x[0] === "b") && ' + COND + ') return false;\n' + LINK0); };
for (const f of ['js/seocho-ct.js', 'js/rooms.js', 'supabase/functions/_shared/resv-sync-core.js', 'js/tetris.js', 'js/clean-make-core.js', 'supabase/functions/_shared/clean-adapter.js', 'supabase/functions/_shared/clean-sync-core.js']) { try { if (process.env.PATCH && f === 'js/seocho-ct.js') vm.runInThisContext(patchCT(fs.readFileSync(path.join(ROOT, f), 'utf8'))); else require(path.join(ROOT, f)); } catch (e) { console.error('load', f, e.message); } }
// Code.gs 를 그대로 올린다(구글 호출은 막힘)
const store = {}; const gs = vm.createContext({ console: { log() {}, error() {} }, JSON, Math, Date, Object, Array, String, Number, RegExp, Set, Map, Error, parseInt, parseFloat, isFinite, isNaN, encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => store[k] ?? null, setProperty: (k, v) => { store[k] = v; } }) }, Utilities: { getUuid: () => 'x', sleep() {} } });
{ const t = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8'); vm.runInContext(process.env.PATCH === 'all' ? patchCT(t) : t, gs); }
function rng(seed) { let a = (seed * 2654435761) >>> 0; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.i = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)); r.p = x => r() < x; r.pick = L => L[Math.floor(r() * L.length)]; r.shuf = L => { L = L.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; }; return r; }
const add = OPS.Rooms.addDays, ser = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5), diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const SUR = '김이박최정강조윤장임한오서신권황안송류홍'.split(''), GN = '민서지후도윤하은수아예준시우주원하준서연지민채원다은현우건우'.split('');
const EF = 'Alice Brian Carla Derek Elena Felix Grace Henry Irene Jason Karen Liam Megan Noah Olivia Peter Quinn Rosa Simon Tanya'.split(' '), EL = 'Anders Becker Chandra Dawson Eriksen Fischer Garcia Hughes Ivanov Jensen Keller Larsen Moreau Novak Ortega Petrov Quist Romano Schmidt Tanaka'.split(' ');
const CHS = ['아고다', '부킹', '익스', '트립', '야놀자', '여기어때', '스테이션', '에어비앤비', '네이버'];
let gid = 0;
function guest(r) { const ko = r.p(0.4); const name = ko ? r.pick(SUR) + r.pick(GN) + r.pick(GN) : r.pick(EF) + ' ' + r.pick(EL); return { id: ++gid, name, phone: ko ? '010' + r.i(20000000, 99999999) : '+1' + r.i(2000000000, 2147483000) }; }
function resno(r, ch) { const d = n => { let s = String(r.i(1, 9)); while (s.length < n) s += r.i(0, 9); return s; }; return ch === '에어비앤비' ? 'HM' + Array.from({ length: 8 }, () => r.pick('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.split(''))).join('') : ch === '트립' ? '1' + d(15) : ch === '야놀자' ? d(12) : ch === '스테이션' ? d(8) : ch === '부킹' ? d(10) : ch === '익스' ? d(10) : d(10); }
const kd = iso => `${iso.slice(0, 4)}년 ${+iso.slice(5, 7)}월 ${+iso.slice(8)}일`;
const phf = p => p[0] === '0' ? p.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3') : p;
function memo(b) {   // 메모 꼴: a = 머리줄형(날짜 없음), b = 상세형(체크인/체크아웃), c = 없음
  if (b.style === 'c') return '';
  if (b.style === 'b') return `${b.ch} - 직원\n예약번호\n${b.resNo}\n예약자명\n${b.g.name}\n연락처\n${phf(b.g.phone)}\n체크인\n${kd(b.s)}\n체크아웃\n${kd(add(b.e, 1))}`;
  return `${b.ch} - 직원\n${b.resNo}\n${b.g.name}\n연락처 ${phf(b.g.phone)}`;
}
const ME = (d) => { const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)); return x.toISOString().slice(0, 10); };
module.exports = { ROOT, gs, rng, add, ser, diff, guest, resno, memo, CHS, ME, CT: OPS.SeochoCT, RM: OPS.Rooms, C: OPS.ResvSyncCore, Tet: OPS.Tetris, resetG: () => { gid = 0; } };
