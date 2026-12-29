// 화면 확인 2: 어제(또는 그제) 퇴실했는데 정비를 못 끝낸 방에 오늘 새 손님이 들어올 때 — 판 · 경고 · 목록에 무엇이 보이나 (GAP=1 어제, 2 그제)
const { open, chromium, go } = require('../../../ui-common.js'); const D = '2026-12-02', GAP = +(process.env.GAP || 1), add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), Y = add(D, -GAP);
(async () => { const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00' });
  const id = await page.evaluate(async ([D, Y, GAP, CK]) => { window.__guardRole = 'MG'; const St = OPS.Store, K = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), T = K[D], id = Object.keys(T.rooms).find(k => k.startsWith('main') && T.rooms[k].stay === '입실');
    const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), mk = d => (K[d] ? JSON.parse(JSON.stringify(K[d])) : { date: d, rooms: {}, propertyId: T.propertyId });
    const y = mk(Y); y.rooms[id] = { stay: '퇴실', clean: '객실청소', flags: [] }; await St.set('roomDays', Y, y); for (let i = 1; i < GAP; i++) { const z = mk(add(Y, i)); z.rooms[id] = { stay: '공실', clean: '', flags: [] }; await St.set('roomDays', add(Y, i), z); }
    T.cleanSheet = T.cleanSheet || {}; if (CK) T.cleanSheet[id] = CK; else delete T.cleanSheet[id]; await St.set('roomDays', D, T);
    const at = Date.parse(Y + 'T15:00:00+09:00'), by = { uid: 'u-f', name: '이프론', role: 'FO', at };
    await St.set('roomSvc', Y + '__' + id, { date: Y, roomId: id, propertyId: T.propertyId, co: by, start: Object.assign({}, by, { role: 'HK', at: at + 36e5 }), updatedAt: at + 36e5, log: [{ at, by: '이프론', role: 'FO', act: '퇴실 완료' }] });
    window.__guardRole = null; return id; }, [D, Y, GAP, process.env.CK || '']);
  await page.reload(); await page.waitForTimeout(1200); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  console.log(id, '나간 날', Y, '| 위 띠:', await page.evaluate(() => (document.getElementById('openbar') || {}).innerText.replace(/\s+/g, ' ').slice(0, 300)));
  await go(page, 'svc'); console.log('청소표에 줄:', await page.evaluate(id => !!document.querySelector(`#ctCard tr[data-ctrow="${id}"]`), id), '| 어제 카드:', await page.evaluate(() => (document.querySelector('.prevc,.prevn') || { innerText: '(없음)' }).innerText.replace(/\s+/g, ' ').slice(0, 160)));
  await go(page, 'board'); const no = id.split('-')[1]; console.log('판 칸:', await page.evaluate(id => { const e = document.querySelector(`[data-room="${id}"]`); return e ? (e.innerText + ' | ' + (e.getAttribute('aria-label') || '') + ' | ' + (e.title || '') + ' | ' + [...e.querySelectorAll('[title]')].map(x => x.title)).replace(/\s+/g, ' ') : '-'; }, id));
  await page.evaluate(id => document.querySelector(`[data-room="${id}"]`).click(), id); await page.waitForTimeout(500);
  console.log('객실 창:', await page.evaluate(() => document.getElementById('dlgBody').innerText.replace(/\s+/g, ' ').slice(0, 420)));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + `/s2-${GAP}.png` });
  console.log('입실 단추:', await page.evaluate(() => { const b = [...document.querySelectorAll('#dlg button')].find(x => /입실/.test(x.innerText) && !/취소/.test(x.innerText)); if (b) b.click(); return b ? b.innerText : '-'; })); await page.waitForTimeout(700);
  console.log('경고 창:', await page.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : '(경고 없이 저장)'; }), '| 저장:', await page.evaluate(([D, id]) => JSON.stringify(Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')) || {})[D + '__' + id] || {})), [D, id]));
  console.log(log.slice(0, 4)); await b.close(); })();
