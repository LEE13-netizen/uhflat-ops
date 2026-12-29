// known 시험 공용. 화면 시험은 점검 폴더의 ui-common.js(포트가 맞춰진 사본)를 쓴다
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.resolve(process.env.KNOWN_ROOT || path.join(__dirname, '../../../..'));
class Pre extends Error {}
exports.ROOT = ROOT; exports.Pre = Pre; exports.pre = (what, ok) => { if (!ok) throw new Pre(what); };
exports.load = (files, extra) => { const c = Object.assign({ console, Date, Math, JSON, setTimeout, clearTimeout }, extra || {}); c.window = c; c.globalThis = c; vm.createContext(c); for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }); return c.OPS; };
const D = exports.D = '2026-12-02', N = exports.N = '2026-12-03';
// 화면 하나 열기: 서버 흉내 저장소에 자료를 넣는 함수(seed)는 관리자 이름으로 돈다
exports.screen = async (t, o, seed, arg) => { const { page, ctx } = await t.ui.open(t.browser, o); const id = seed ? await page.evaluate(async ([src, a]) => { const g = window.__guardRole; window.__guardRole = 'MG'; try { return await (0, eval)('(' + src + ')')(a); } finally { window.__guardRole = g; } }, [seed.toString(), arg]) : null; await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const rec = (d, i) => page.evaluate(([d, i]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[d + '__' + i] || {}, [d, i || id]);
  const cell = async i => { await t.ui.go(page, 'board'); return page.evaluate(i => { const e = document.querySelector(`[data-room="${i}"]`); return e ? (e.innerText + ' ' + (e.getAttribute('aria-label') || '')).replace(/\s+/g, ' ') : ''; }, i || id); };
  const row = async i => { await t.ui.go(page, 'svc'); return page.evaluate(i => { const r = document.querySelector(`#ctCard tr[data-ctrow="${i}"]`); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }, i || id); };
  const dlgBtn = async name => { const r = await page.evaluate(n => { const b = [...document.querySelectorAll('#dlg button')].find(x => x.innerText.trim() === n); if (b) b.click(); return !!b; }, name); await page.waitForTimeout(600); return r; };
  const warn = async go => { const r = await page.evaluate(g => { const d = document.getElementById('warnDlg'); if (!d || !d.open) return ''; const x = d.innerText.replace(/\s+/g, ' '); if (g) { const b = d.querySelector('[data-warn="1"]'); if (b) b.click(); } return x; }, go); await page.waitForTimeout(400); return r; };
  const openRoom = async i => { await t.ui.go(page, 'board'); await page.evaluate(i => document.querySelector(`[data-room="${i}"]`).click(), i || id); await page.waitForTimeout(500); };
  return { page, ctx, id, rec, cell, row, dlgBtn, warn, openRoom }; };
