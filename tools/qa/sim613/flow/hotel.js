// 지어낸 호텔 · 예약 · 청소표. 예약표 연동은 실제 판단 코드(resv-sync-core compute)로 계산한다.
const path = require('path'), vm = require('vm'), fs = require('fs');
const { ROOT } = require('./page');
const G = vm.createContext({ console, Date, URL, TextEncoder, TextDecoder }); G.globalThis = G; G.window = undefined;
['model.js', 'store.js', 'seocho-ct.js', 'rooms.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), G, { filename: f }));
vm.runInContext(fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/resv-sync-core.js'), 'utf8'), G, { filename: 'resv-sync-core.js' });
const OPS = G.OPS, CT = OPS.SeochoCT, ROOMS = OPS.Rooms;
const CORE = OPS.ResvSyncCore;
const addDays = ROOMS.addDays;
const TYPES = ['가형', '나형', '다형', '라형'];
function makeRooms(floorsMain, floorsAnnex, nMain, nAnnex) { const out = []; for (let f = 2; f < 2 + floorsMain; f++) for (let i = 1; i <= nMain; i++) out.push({ b: 'main', no: String(f * 100 + i), type: TYPES[i % 4] }); for (let f = 2; f < 2 + floorsAnnex; f++) for (let i = 1; i <= nAnnex; i++) out.push({ b: 'annex', no: String(f * 100 + i), type: TYPES[(i + 1) % 4] }); return out; }
class Hotel {
  constructor(w, rooms, from, days) { this.w = w; this.rooms = rooms; this.bk = []; this.n = 0; const R = w.rand;
    rooms.forEach(r => { let d = addDays(from, -Math.floor(R() * 8)); const end = addDays(from, days + 12); while (d < end) { if (R() < 0.18) { d = addDays(d, 1); continue; } const n = R() < 0.08 ? 7 + Math.floor(R() * 20) : 1 + Math.floor(R() * R() * 6); this.add(r.b + '-' + r.no, d, n); d = addDays(d, n); } }); }
  add(room, s, n, extra) { const b = Object.assign({ k: ++this.n, room, s, n, resNo: 'R' + (100000 + this.n), ch: ['가플', '나플', '다플', '라플'][this.n * 7 % 4], md: this.n * 13 % 10 < 7 }, extra || {}); this.bk.push(b); return b; }
  at(room, d) { return this.bk.find(b => b.room === room && !b.x && b.s <= d && d < addDays(b.s, b.n)); }
  stays(T) { const out = { main: { rooms: {}, borders: true }, annex: { rooms: {}, borders: true } }, lo = addDays(T, -45), hi = addDays(T, 90);
    this.rooms.forEach((r, i) => { out[r.b].rooms[r.no] = { dong: r.b === 'main' ? 'A' : '', label: r.type, cells: {}, rows: { ['2026(' + (r.b === 'main' ? '본관' : '신관') + ')']: 5 + i } }; });
    this.bk.forEach(b => { if (b.x) return; const last = addDays(b.s, b.n - 1); if (last < lo || b.s > hi) return; const [bb, no] = b.room.split('-'), R = out[bb].rooms[no]; if (!R) return;
      // 월을 넘기면 실제 시트처럼 1일에 칸이 나뉘고 테두리로 이어진다
      let s = b.s; while (s <= last) { const me = ROOMS.addDays(addDays(s.slice(0, 7) + '-01', 32).slice(0, 7) + '-01', -1), e = last < me ? last : me; R.cells[s] = { s, e, ch: b.ch, ext: false, txt: '', z: false, a: null, cci: b.md ? b.s : '', cco: b.md ? addDays(b.s, b.n) : '', ids: ['n' + b.k.toString(36), 'b' + b.k.toString(36)], rc: [5, 5, 5], g: { name: '손님' + b.k, resNo: b.resNo, phones: [] } }; if (s !== b.s) R.cells[s].bf = 'r'; if (e !== last) R.cells[s].bl = 'r'; s = addDays(e, 1); } });
    return out; }
}
module.exports = { Hotel, makeRooms, CORE, ROOMS, CT, addDays, TYPES };
