// 2026-12-18 50명 동시 사용 H3 후속(연동 4 확인): 객실 기준(property main) 화면 저장이 예약표 연동이 바꾼 값을 되돌리지 않는지
//   예약표 연동 서버는 property main을 통째로 바꾼다(최대 10분마다). 화면 사본(st.master)이 그보다 오래된 채로
//   [객실 추가] · [배치도 동 구분] · 예약표 올리기를 저장해도, 연동이 바꾼 객실 타입 · 새 방은 남아야 한다(js/app.js saveMaster).
//   가짜 자료만, 서버 없음(이 기기 저장소). "연동"은 저장소 Store.get이 화면 사본보다 새 값을 돌려주는 것으로 흉내 낸다.
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };

(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'mg' });

  // ① 순수 함수: 내가 안 바꾼 칸 · 방은 서버 값, 내가 바꾼 방만 내 값
  const u = await page.evaluate(() => {
    const f = window.OPS.rebaseOn;
    const prev = { rooms: { a: { t: 1 }, b: { t: 1 } }, layouts: { m: { w: 1 } }, x: 1 };
    const fresh = { rooms: { a: { t: 9 }, b: { t: 1 }, c: { t: 5 } }, layouts: { m: { w: 1 } }, x: 1, y: 7 };
    const next = { rooms: { a: { t: 1 }, b: { t: 2 }, d: { t: 3 } }, layouts: { m: { w: 4 } }, x: 1 };
    return f ? f(fresh, prev, next) : null;
  });
  rec('rebaseOn: 연동이 바꾼 방 a · 새 방 c · 새 칸 y는 남고, 내가 바꾼 방 b · 추가한 방 d · layouts만 내 값',
    u && u.rooms.a.t === 9 && u.rooms.b.t === 2 && u.rooms.c.t === 5 && u.rooms.d.t === 3 && u.layouts.m.w === 4 && u.y === 7, JSON.stringify(u));

  // ② 화면 그대로: 설정 → [객실 추가] — 화면 사본이 연동보다 오래된 채로 저장
  await go(page, 'settings'); await page.waitForTimeout(500);
  const prep = await page.evaluate(async () => {
    const St = window.OPS.Store, cur = await St.get('property', 'main');
    if (!cur || !cur.rooms) return { err: '시험 자료에 객실 기준 없음' };
    const ids = Object.keys(cur.rooms), id0 = ids[0], b = cur.rooms[id0].b;
    // 연동이 방금 바꾼 서버 값: 첫 방 타입 바꿈 + 새 방 하나(화면 사본에는 아직 없음)
    const fresh = JSON.parse(JSON.stringify(cur));
    fresh.rooms[id0] = Object.assign({}, fresh.rooms[id0], { type: '연동타입X' });
    fresh.rooms[b + '-9901'] = { b, building: cur.rooms[id0].building || '', no: '9901', dong: '', type: '연동새방' };
    fresh.updatedAt = (cur.updatedAt || 0) + 1;
    const get0 = St.backend.get.bind(St.backend);
    St.backend.get = async (c, id) => (c === 'property' && id === 'main' ? Object.assign({ id: 'main' }, JSON.parse(JSON.stringify(fresh))) : get0(c, id));
    return { id0, b };
  });
  if (prep.err) { rec('준비', false, prep.err); }
  else {
    const has = await page.locator('#roomForm').count();
    rec('준비: 설정 화면에 객실 추가 칸', has > 0, `동 ${prep.b} · 첫 방 ${prep.id0}`);
    await page.selectOption('#rbSel', prep.b).catch(() => {});
    await page.fill('#rbRooms', '9902');
    await page.locator('#roomForm button[type=submit], #roomForm .btn.main').first().click();
    await page.waitForTimeout(700);
    const got = await page.evaluate(async ([id0, b]) => { const St = window.OPS.Store; const all = await St.backend.all('property'); const m = all.find(x => x.id === 'main') || {}; return { t0: (m.rooms[id0] || {}).type, n1: !!m.rooms[b + '-9901'], n2: !!m.rooms[b + '-9902'] }; }, [prep.id0, prep.b]);
    rec('[객실 추가] 저장 뒤: 연동이 바꾼 타입 · 연동이 넣은 새 방이 남고, 내가 추가한 방도 들어감', got.t0 === '연동타입X' && got.n1 && got.n2, JSON.stringify(got));
  }
  const errs = log.filter(x => /pageerror/.test(x));
  rec('화면 오류 없음', !errs.length, errs.join(' | '));
  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`\n${R.length - bad}/${R.length} 통과`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
