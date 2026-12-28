// 휴대폰 알림을 누르면 그 일이 열림(대표 결정 572, DB 규칙 0112): ?task= 업무 창 · ?deliv= 불출 줄 · 앱이 이미 열려 있을 때(서비스 워커가 보내는 opsPush) · 채팅 글
//   불출 폼만 via "form"을 적음(채팅에서 생긴 불출은 적지 않음 — 두 번 울리지 않게). 가짜 서버는 ui-doneflow와 같은 것. 실제 휴대폰 알림은 여기서 확인하지 못함
const { client, tab, shut, deliv, task, doc, wait, rec, R, FO, HK, FM, db, chat, chromium } = require('./ui-doneflow.js');
const tap = (p, u) => p.evaluate(u => { navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { opsPush: 1, l: 0, u } })); }, u);
const see = (p, id) => p.evaluate(id => { const d = document.getElementById('dlg'), r = document.querySelector(`#view [data-dv="${id}"]`), b = r && r.getBoundingClientRect(), t = document.getElementById('opsToast');
  return { dlg: d.open ? d.innerText.replace(/\s+/g, ' ').slice(0, 160) : '', row: !!(b && b.height > 0 && b.top >= 0 && b.bottom <= innerHeight), hit: !!(r && r.classList.contains('findhit')), btn: !!(r && r.querySelector('[data-desk="done"]')), toast: t && t.classList.contains('on') ? t.innerText : '', url: location.search }; }, id);
(async () => {
  const b = await chromium.launch(); let all = [];
  for (const mob of [false, true]) {
    [...db.keys()].filter(k => /^(deliveries|tasks)\|/.test(k)).forEach(k => db.delete(k)); await Promise.all(all.map(p => p.context().close()));
    const W = mob ? '휴대폰' : 'PC', [fo, hk, fm] = [await client(b, { dept: 'FO', uid: 'u-fo' + mob, name: '시험프론트' }, mob), await client(b, { dept: 'HK', uid: 'u-hk' + mob, name: '시험키핑장', head: true, homeB: 'main' }, mob), await client(b, { dept: 'FM', uid: 'u-fm' + mob, name: '시험시설' }, mob)];
    all.push(fo, hk, fm); const M = db.get('property|main').rooms, cnt = {}; Object.values(M).forEach(r => { cnt[r.no] = (cnt[r.no] || 0) + 1; });
    const rs = Object.entries(M).filter(([, r]) => r.b === 'main' && cnt[r.no] === 1).map(([id, r]) => Object.assign({ id }, r));
    // ① 폼 불출에만 via
    await tab(fo, 'work'); await fo.evaluate(() => { const x = document.querySelector('[data-send="deliv"]'); if (x) x.click(); }); await wait(400); const n0 = new Set([...db.keys()]);
    await fo.evaluate(no => { const s = document.getElementById('dqB'); if (s && s.tagName === 'SELECT') s.value = 'main'; document.getElementById('dqNo').value = no; document.getElementById('di-water').value = 2; document.getElementById('dForm').requestSubmit(); }, rs[0].no); await wait(900);
    const nk = [...db.keys()].filter(k => !n0.has(k) && k.startsWith('deliveries|')), dF = nk.length === 1 ? db.get(nk[0]) : {}, idF = (nk[0] || '|').split('|')[1];
    rec(`① ${W}: 「다른 부서에 맡기기」 불출 = via form`, dF.via === 'form' && dF.no === rs[0].no, dF);
    const idC = await deliv(fo, rs[1], { water: 1 }, FO); rec(`① ${W}: 채팅이 쓰는 길로 만든 불출에는 via 없음`, !('via' in doc('deliveries', idC)), Object.keys(doc('deliveries', idC)));
    // ② 앱이 열려 있을 때 불출 알림: 키핑 = 줄 + [완료]
    for (let i = 2; i < 11; i++) await deliv(fo, rs[i], { water: 1 }, FO); const idL = await deliv(fo, rs[11], { water: 3 }, FO); await wait(600);
    await tap(hk, '?deliv=' + idL); await wait(900); let v = await see(hk, idL); rec(`② ${W}: 키핑 — 불출 12건 중 마지막 줄까지 펴서 화면 안에 · [완료]`, v.row && v.hit && v.btn && !v.dlg, v);
    await hk.evaluate(async ([id, w]) => OPS.Desk.fail(Object.assign({ id }, await OPS.Store.get('deliveries', id)), w, '재고 없음'), [idL, HK]); await wait(600);
    await tab(fo, 'center'); await tap(fo, '?deliv=' + idL); await wait(900); v = await see(fo, idL); rec(`② ${W}: 프론트 — 못 한 불출 줄`, v.row && v.hit, v);
    await hk.evaluate(async ([id, w]) => OPS.Desk.done(Object.assign({ id }, await OPS.Store.get('deliveries', id)), w, '1개만'), [idC, HK]); await wait(600);
    await tab(fo, 'center'); await tap(fo, '?deliv=' + idC); await wait(900); v = await see(fo, idC); rec(`② ${W}: 끝난 불출(일부만) = 그 방 창`, v.dlg.includes(rs[1].no), v); await shut(fo);
    // ③ 업무 알림
    const t1 = await task(fo, rs[12], '전등 나감', FO); await wait(500); await tap(fm, '?task=' + t1); await wait(700); v = await see(fm, '-'); rec(`③ ${W}: 시설(단순 화면) — 업무 창`, /전등 나감/.test(v.dlg), v); await shut(fm);
    await tap(fo, '?task=' + t1); await wait(700); v = await see(fo, '-'); rec(`③ ${W}: 프론트 — 업무 창`, /전등 나감/.test(v.dlg), v); await shut(fo);
    // ④ 알림으로 새로 열 때(주소) — 열리고 주소에서 지워짐
    const u0 = fm.url().split('#'); await fm.goto(u0[0].split('?')[0] + '?task=' + t1 + '#fm'); await fm.waitForFunction(() => { const d = document.getElementById('dlg'); return d && d.open && /전등 나감/.test(d.innerText); }, null, { timeout: 8000 }).catch(() => {}); v = await see(fm, '-');
    rec(`④ ${W}: 주소로 새로 열어도 업무 창 · 주소에서 지움`, /전등 나감/.test(v.dlg) && !/task=/.test(v.url), v); await shut(fm);
    // ⑤ 방금 생겨 아직 안 온 일은 기다렸다 열림 · 없는 일은 안내 · 이상한 주소는 무시
    const idN = 't-late' + (mob ? 'm' : 'p'); await tap(fo, '?task=' + idN); await wait(1200);
    await fo.evaluate(async ([id, r, w]) => { await OPS.Store.addOnce('tasks', id, { kind: 'repair', title: '늦게 온 일', fromDept: 'FO', toDept: 'FM', status: '접수', priority: '일반', room: r.no, building: r.b, roomId: r.id, createdAt: Date.now(), updatedAt: Date.now(), ack: {} }); }, [idN, rs[13], FO]); await wait(1200); v = await see(fo, '-');
    rec(`⑤ ${W}: 늦게 온 일도 열림`, /늦게 온 일/.test(v.dlg), v); await shut(fo); await tap(fo, '?task=none-x'); await wait(9200); v = await see(fo, '-'); rec(`⑤ ${W}: 없는 일 = 한 줄 안내`, /찾지 못했습니다/.test(v.toast) && !v.dlg, v);
    await tap(fo, '?task=<img src=x>'); await wait(500); v = await see(fo, '-'); rec(`⑤ ${W}: 이상한 번호는 무시`, !v.dlg, v);
    // ⑥ 채팅 알림: 앱이 열려 있을 때 그 글로(다른 화면 · 현황판 크게 · 거르기 중)
    await tab(fo, 'center'); await fo.fill('#chatIn', '알림으로 찾을 글 ' + W); await fo.click('#chatSend'); await wait(700); const cid = chat[chat.length - 1].id;
    for (let i = 0; i < 12; i++) { chat.push(Object.assign({}, chat[chat.length - 1], { id: chat.length + 101, body: '그 뒤 글 ' + i, rooms: [], ref_col: null, ref_id: null, parse: null, client_id: 'z' + W + i })); }
    for (const how of ['다른 화면', '현황판 크게']) {
      if (how === '다른 화면') await tab(fo, 'work'); else { await tab(fo, 'center'); await fo.evaluate(() => { const x = document.querySelector('[data-ccmode="map"]'); if (x) x.click(); }); await wait(500); }
      await tap(fo, '?chat=' + cid); await wait(1000);
      const c = await fo.evaluate(id => { const e = document.querySelector(`#chatFeed [data-cid="${id}"]`), f = document.getElementById('chatFeed'), r = e && e.getBoundingClientRect(), g = f && f.getBoundingClientRect(); return { on: !!(r && r.height && g.height && r.bottom > g.top && r.top < g.bottom), hit: !!(e && e.classList.contains('hit')), one: document.querySelectorAll('#chatPane').length, chatOn: document.body.classList.contains('chat-on') }; }, cid);
      rec(`⑥ ${W}: 채팅 알림(${how}) → 그 글`, c.on && c.one === 1 && !c.chatOn, c);
    }
  }
  rec('⑦ 화면 오류 0', all.every(p => !p.log.length), all.flatMap(p => p.log));
  console.log(`결과: ${R.every(Boolean) ? '통과' : '실패'} ${R.filter(Boolean).length}/${R.length}`); await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
