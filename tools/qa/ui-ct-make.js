// 「내일 청소표 만들기」 OPS 화면(결정 437 = 가 · 438~441 = 가, docs/내일청소표-OPS화면-437-메모.md) — 가짜 자료만
//   ① 볼 사람: 프론트 · OWNER = 「청소 · 재실」 표 위 [내일 청소표 만들기 ▶] / 키핑 · 시설 · 관리(OWNER 아님) · 공용 PIN = 없음(440 = 가)
//   ② 열면: 출처 한 줄 · 판정 한 줄(본관 n실 · 신관 m실) · 숫자 칸 5 · "예약표 코멘트 확인은 이 화면에 없음" 한 줄(439) · 13행부터 + 연락처 칸 지우기 안내(441)
//   ③ ※확인: 예약표 연동 상태 모름 · 고정 메모 방이 내일 연박 아님
//   ④ [본관 B~I 복사] = 화면 계산(OPS.CtMake)과 같은 글 · 8칸 · 비번 · 연락처 없음 · "✓ 복사함" · [신관 B~D] 3칸
//   ⑧ (2026-12-23 Ops 긴급) 고정 메모 0실 · 신관 비번 없음(지금 운영 그대로) = 복사 단추가 안 눌림 + 「야간 검수」 안내, 비번 하나라도 빠지면 신관만 막힘
//   ⑤ ‹ › 날짜 바꾸기 · 자료 없는 날 = "객실 자료가 아직 없습니다" ⑥ 휴대폰 390 · PC 1440 넘침 0 · 화면 오류 0
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02', T = '2026-12-03';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const seed = page => page.evaluate(([D, T]) => {
  const P = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), m = P.main || Object.values(P).find(x => x && x.rooms) || {};
  const ids = Object.keys(m.rooms || {}), B = (m.buildings || []).map(b => b.id), of = b => ids.filter(id => m.rooms[id].b === b);
  const a = of(B[0]).slice(0, 4), n = of(B[1] || B[0]).slice(0, 3), K = ['객실청소', '재실청소', '전체재실', '재실청소'];
  const days = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'), rooms = {}, sheet = {};
  a.forEach((id, i) => { rooms[id] = { stay: i ? '연박' : '퇴실', clean: K[i], day: i + 1 }; sheet[id] = '재실청소'; });
  n.forEach((id, i) => { rooms[id] = { stay: '연박', clean: i ? '재실청소' : '전체재실', day: 2 }; sheet[id] = '재실청소'; });
  days[T] = { id: T, rooms }; days[D] = Object.assign({}, days[D] || {}, { cleanSheet: sheet }); { const a = Object.keys(rooms).filter(id => +rooms[id].day === 2 && id.startsWith('main'))[0]; days[D].rooms = Object.assign({}, days[D].rooms || {}); Object.keys(rooms).forEach(id => { if (id !== a && days[D].rooms[id]) days[D].rooms[id] = Object.assign({}, days[D].rooms[id], { day: 40 }); }); if (a) days[D].rooms[a] = { stay: '연박', day: 1 }; }
  delete days['2026-12-04'];   // ⑤ 자료 없는 날
  localStorage.setItem('opsFrame:v1:roomDays', JSON.stringify(days));
  return { a: a.map(id => m.rooms[id].no), n: n.map(id => m.rooms[id].no), ids: a, nIds: n };
}, [D, T]);
const AU = { fo: { dept: 'FO', allowed: ['FO'] }, owner: { dept: 'MG', owner: true, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] }, mg: { dept: 'MG', allowed: ['MG'] },
  hk: { dept: 'HK', head: true, allowed: ['HK'] }, fm: { dept: 'FM', head: true, allowed: ['FM'] }, legacy: { dept: 'FO', kind: 'legacy', allowed: ['FO'] } };
const ROLE = { fo: 'fo', owner: 'mg', mg: 'mg', hk: 'hk', fm: 'fm', legacy: 'fo' };
(async () => {
  const b = await chromium.launch();
  const run = async (who, w) => {
    const { ctx, page, log } = await open(b, { role: ROLE[who], time: D + 'T23:30:00+09:00', bmode: '' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8765' }).catch(() => {});
    await page.setViewportSize({ width: w, height: w < 600 ? 844 : 900 });
    const S = await seed(page); await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-x', name: '가짜', role: 'staff', owner: false, head: false, lead: false, admin: false }, o); }, AU[who]);
    await go(page, 'svc'); await page.waitForTimeout(900);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200);
    return { ctx, page, log, S };
  };
  const bar = p => p.evaluate(() => { const x = document.querySelector('[data-ctm="open"]'); return !!(x && x.getClientRects().length); });
  // ① 볼 사람
  for (const who of ['hk', 'fm', 'mg', 'legacy', 'owner']) {
    const { ctx, page, log } = await run(who, 1440); const v = await bar(page);
    rec(`① ${who}: [내일 청소표 만들기] ${who === 'owner' ? '보임' : '없음'}`, who === 'owner' ? v : !v, String(v));
    await ctx.close();
  }
  // ② ~ ⑤ 프론트 PC
  { const { ctx, page, log, S } = await run('fo', 1440);
    rec('① 프론트: [내일 청소표 만들기 ▶]가 「청소 · 재실」 표 위', await page.evaluate(() => { const x = document.querySelector('[data-ctm="open"]'), c = document.getElementById('ctCard'); return !!(x && c && x.getBoundingClientRect().top < c.getBoundingClientRect().top); }), '');
    await page.click('[data-ctm="open"]'); await page.waitForTimeout(1200);
    const v = await page.evaluate(() => { const c = document.getElementById('ctmCard'); if (!c) return null; const t = c.textContent;
      return { t, vd: (c.querySelector('.ctm-vd:not(.ctm-stop) b') || {}).textContent || '', tiles: c.querySelectorAll('.ctm-tile').length, src: (c.querySelector('.ctm-src') || {}).textContent || '', chk: [...c.querySelectorAll('.ctm-chk li')].map(x => x.textContent) }; });
    rec('② 열림: 판정 한 줄 = 12/3 본관 n실 · 신관 m실', v && /12\/3\(목\) 본관 4실 · 신관 3실/.test(v.vd), v && v.vd);
    rec('② 출처 한 줄(예약표 · 오늘 청소표 · 완료 기록) · 숫자 칸 5(접힌 「숫자 · 줄 보기」 안)', v && /예약표 .*기준 · 오늘\(12\/2\(수\)\) 청소표 7실 · 완료 기록 14일/.test(v.src) && v.tiles === 5, v && `${v.src} · ${v.tiles}`);
    // 2026-12-24 대표 "진짜 최악인데": 시트를 붙이기 전에는 못 읽은 호수(비번 · 연락처)를 늘어놓지 않음 · 빨간 상자 없음
    rec('⑩ 붙이기 전: "비번을 모르는" · "연락처가 없어" 줄 없음 · 빨간 상자 0', v && !/비번을 모르는|연락처가 없어/.test(v.t) && !(await page.$('#ctmCard .ctm-vd.bad')), '');
    rec('⑩ 열면 카드 머리가 붙는 띠에 가리지 않음', await page.evaluate(() => { const y = document.getElementById('ctmCard').getBoundingClientRect().top, ob = document.getElementById('openbar'), h = document.querySelector('header'); const sticky = e => e && !e.hidden && e.getClientRects().length && getComputedStyle(e).position === 'sticky' ? e.getBoundingClientRect() : null; return [sticky(h), sticky(ob)].every(x => !x || y >= x.bottom || y + 40 < x.top); }), '');
    rec('② "예약표 코멘트 확인은 이 화면에 없음" 한 줄(439) · 13행부터 B~O / B~N 한 번에 지우기(완료 · 담당 · 확인 · 연락처 M~O / L~N 포함) · 파일 이름 · C2 날짜 안내(Ops 긴급 2)', v && /예약표 코멘트 확인/.test(v.t) && /13행부터 오늘 끝 줄까지 B~O 값을 한 번에/.test(v.t) && /13행부터 오늘 끝 줄까지 B~N 값을 한 번에/.test(v.t) && /완료 J · 담당 K · 확인 L · 연락처 M~O/.test(v.t) && /완료 I · 담당 J · 확인 K · 연락처 L~N/.test(v.t) && /안 지워지는 칸이 있으면 멈추고 알려 주세요/.test(v.t) && /1203 청소표/.test(v.t) && /날짜\(본관 C2 · 신관 B2\) = 2026-12-03/.test(v.t) && /B12\(머리글\)~O/.test(v.t) && /B12\(머리글\)~N/.test(v.t) && !/P~R|O~Q|P13|O13|합계 줄/.test(v.t) && /E 비번도/.test(v.t) && /오늘 파일은 지우지 마세요/.test(v.t) && /오늘\(.+\) 시트를 그대로 복사해 붙여 넣기/.test(v.t), '');
    for (const [k, want] of [['fname', '1203 청소표'], ['fdate', '2026-12-03']]) { await page.click(`[data-ctm-txt="${k}"]`); await page.waitForTimeout(300);
      const got = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } });
      rec(`② [${k === 'fname' ? '이름' : '날짜'} 복사] = "${want}"(계산한 값 그대로)`, got === want, got); }
    // 2026-12-23 재검수 A22: 밤 23:30에 12/3 것을 만들면 복사할 파일은 오늘(12/2) 것 — "어제"라고 하지 않음
    rec('② A22 밤에 만들면 안내가 "오늘(12/2(수)) 파일" · 화면에 "어제" 없음', v && /먼저 오늘\(12\/2\(수\)\) 파일을 복사해/.test(v.t) && !/어제/.test(v.t), v && (v.t.match(/.{12}어제.{12}/) || [''])[0]);
    rec('③ ※확인: 예약표 연동 상태 모름(시험판 = 서버 없음)', v && v.chk.some(x => /예약표 연동/.test(x)), v && v.chk.join(' | '));
    // ⑧ 지금 운영 상태(고정 메모 0 · 비번 못 읽음) = 모든 복사 단추가 막힘
    const st0 = await page.evaluate(async () => { try { await navigator.clipboard.writeText('BEFORE'); } catch (e) {}
      const bs = [...document.querySelectorAll('#ctmCard [data-ctm-copy]')]; bs.forEach(x => x.click()); await new Promise(r => setTimeout(r, 400));
      let clip = ''; try { clip = await navigator.clipboard.readText(); } catch (e) {}
      return { n: bs.length, dis: bs.filter(x => x.disabled).length, clip, stop: (document.querySelector('#ctmCard .ctm-first') || {}).textContent || '' }; });
    rec('⑧ 고정 메모 0실 · 비번 없음: 복사 단추 모두 막힘 · 눌러도 복사 안 됨', st0.n >= 6 && st0.dis === st0.n && st0.clip === 'BEFORE', `${st0.dis}/${st0.n} · ${st0.clip}`);
    rec('⑧ 먼저 할 일 한 칸: 오늘 표를 아래 2번에 → 「야간 검수」 → 청소 정산 탭 · 오늘 파일 지우지 마세요', /먼저 오늘 표 본관 · 신관을 아래 2번에 붙여 넣으세요/.test(st0.stop) && /야간 검수/.test(st0.stop) && /청소 정산 탭/.test(st0.stop) && /오늘 파일은 지우지 마세요/.test(st0.stop), st0.stop);
    // ⑨ (② 고침) 어제 청소표 붙여 넣기 — 호수 기준 ★고정 메모 · 신관 비번, 칸에 글이 남지 않음, 막힘이 풀림
    const FAKE_PW = ['1111', '0222', '3333'];
    const paste = (b, txt) => page.evaluate(([b, txt]) => { const el = document.querySelector(`[data-ctm-paste="${b}"]`); const dt = new DataTransfer(); dt.setData('text/plain', txt); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [b, txt]);
    const view = () => page.evaluate(() => { const c = document.getElementById('ctmCard'), bs = [...c.querySelectorAll('[data-ctm-copy]')]; return { m: bs.filter(x => /^main/.test(x.dataset.ctmCopy)).every(x => x.disabled), a: bs.filter(x => /^annex/.test(x.dataset.ctmCopy)).every(x => x.disabled), dis: bs.filter(x => x.disabled).length, stop: (c.querySelector('.ctm-stop') || {}).textContent || '', st: [...c.querySelectorAll('.ctm-ps-st')].map(x => x.textContent).join(' | '), vals: [...c.querySelectorAll('[data-ctm-paste]')].map(x => x.value).join(''), txt: c.innerText }; });
    const mRow = (no, i, kind, memo) => ['', '', '', '', no, '', kind, memo].join('\t');
    const mTxt = (rooms, kind, fx) => rooms.map((no, i) => mRow(no, i, kind, fx && i === 1 ? '"★고정 메모★ 가짜 고정\n12/2 15~18"' : '그날 요청')).join('\n');
    const aTxt = S.n.slice().reverse().map((no, i) => ['', '', no, FAKE_PW[S.n.length - 1 - i], '', '재실청소', ''].join('\t')).join('\n');   // 어제 줄 순서 = 거꾸로
    // 1. 신관 표를 본관 칸에 붙임(0줄) = 안 붙인 것과 같음
    await paste('main', aTxt); await page.waitForTimeout(400);
    let v9 = await view();
    rec('⑨-1 신관 표를 본관 칸에 붙임 = 0줄 → 본관 계속 막힘 · "호수를 하나도 찾지 못했습니다"', v9.m && /본관 호수를 하나도 찾지 못했습니다/.test(v9.stop), v9.stop);
    // 2. 일부만(2줄) = 막고 빠진 호수 → [확인했습니다] 1번으로 풀림
    await paste('main', mTxt(S.a.slice(0, 2), '재실청소', true)); await page.waitForTimeout(400);
    v9 = await view();
    rec('⑨-2 본관 2줄만 붙임 = 막힘 · 빠진 호수 2실 보임 · [확인했습니다] 단추', v9.m && v9.stop.includes('붙인 오늘 표에 없는 호수 2실(') && S.a.slice(2).every(no => v9.stop.includes(no)) && !S.a.slice(0, 2).some(no => v9.stop.includes(no + ' ·') || v9.stop.includes(no + ')')) && !!(await page.$('[data-ctm-ack="main"]')), v9.stop);
    await page.click('[data-ctm-ack="main"]'); await page.waitForTimeout(400);
    v9 = await view();
    rec('⑨-2 [확인했습니다] 뒤 본관 열림(신관은 아직 막힘)', !v9.m && v9.a, v9.stop);
    // 4. 다른 날 표(청소 칸이 어제 청소표와 0% 같음) = 막힘
    await paste('main', mTxt(S.a, '객실청소', true)); await page.waitForTimeout(400);
    v9 = await view();
    rec('⑨-4 청소 칸이 OPS 어제 청소표와 80% 미만 = "어제 청소표가 아닌 것 같습니다"로 막힘(다시 붙이면 확인도 다시)', v9.m && /오늘 청소표가 아닌 것 같습니다/.test(v9.stop) && /0%만 같습니다\(0\/4\)/.test(v9.stop), v9.stop);
    // 맞는 표
    await paste('main', mTxt(S.a, '재실청소', true)); await page.waitForTimeout(400); await paste('annex', aTxt); await page.waitForTimeout(500);
    const ps = await view();
    rec('⑨ 붙여 넣기 뒤: 막힘 풀림 · "본관 4줄 · 고정메모 1실" · "신관 3줄 · 비번 3/3실"', ps.dis === 0 && !ps.stop && /4줄 읽음 · 고정메모 1실/.test(ps.st) && /3줄 읽음 · 고정메모 0실 · 비번 3\/3실/.test(ps.st), ps.st + ' / ' + ps.stop);
    rec('⑨ 머리글 없이 13행부터 붙임 = "머리글 없음 — 칸 위치 확인 못 함" 경고(막지는 않음) · 실제 칸 M~O · L~N', /머리글 없음 — 칸 위치 확인 못 함: 본관\(연락처 M~O · 완료 J · 담당 K\) · 신관\(연락처 L~N · 완료 I · 담당 J\)/.test(ps.txt), '');
    rec('⑨ 붙인 글 · 비번이 화면에 남지 않음(칸 비움 · 비번 글자 없음)', ps.vals === '' && !FAKE_PW.some(x => ps.txt.includes(x)), '');
    rec('⑨-5 0으로 시작하는 비번 = 호수만 · "앞자리 0이 남았는지 확인"', ps.txt.includes(`0으로 시작하는 비번 방 ${S.n[1]}`) && /앞자리 0이 남았는지 확인/.test(ps.txt), '');
    { const H = ['', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'];
      const body = mTxt(S.a, '재실청소', true).split('\n').map(l => l + '\t완료\t가짜직원\tv\t010-9999-0000\t카톡\t발송완료').join('\n');
      await paste('main', H.join('\t') + '\n' + body); await page.waitForTimeout(400);
      const h1 = await view();
      rec('⑨ 12행 머리글부터 B~O 붙임 = 본관 칸 확인됨(머리글 없음 경고에서 본관 빠짐) · 막힘 없음 · 연락처 · 담당 글자 화면에 없음', h1.dis === 0 && /오늘 끝 줄\(16행\)까지 B~O/.test(h1.txt) && /머리글 없음 — 칸 위치 확인 못 함: 신관/.test(h1.txt) && !/본관\(연락처/.test(h1.txt) && !/가짜직원|010-9999/.test(h1.txt), h1.stop);
      await page.click('[data-ctm-copy="main|CT"]'); await page.waitForTimeout(500);
      const kc = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } }), kl = kc.split('\n').map(l => l.split('\t').slice(0, 2).join('|'));
      rec('⑨ 붙인 표에서 계속 묵는 방(같은 입실일)만 연락처를 옮겨 복사 · 나머지는 빈칸 · 화면에 "붙인 표 그대로" 안내', kl.length === 4 && kl.filter(x => x === '010-9999-0000|카톡').length === 1 && kl.filter(x => x === '|').length === 3 && /계속 묵는 방은 붙인 표 그대로/.test(h1.txt), kl.length + '줄 · 채운 줄 ' + kl.filter(x => x !== '|').length);
      await paste('main', ['', ...H].join('\t') + '\n' + body.split('\n').map(l => '\t' + l).join('\n')); await page.waitForTimeout(400);
      const h2 = await view();
      rec('⑨ A열부터 복사(머리글 칸이 한 칸 밀림) = 본관 막힘 · "B열부터 복사했는지"', h2.m && /B열부터 복사했는지/.test(h2.stop), h2.stop);
      await paste('main', H.slice(0, 8).join('\t') + '\n' + mTxt(S.a, '재실청소', true)); await page.waitForTimeout(400);
      const h3 = await view();
      rec('⑨ 머리글은 있는데 연락처 칸 없이(B~I만) = 본관 막힘 · "연락처 · 연락수단 · 발송확인"', h3.m && /연락처 · 연락수단 · 발송확인 세 칸/.test(h3.stop), h3.stop);
      await paste('main', mTxt(S.a, '재실청소', true)); await page.waitForTimeout(400); }
    rec('⑨ 한 번짜리로 보이는 고정 메모 줄 = ※확인(호수만)', ps.txt.includes('한 번짜리로 보이는 줄') && ps.txt.includes(S.a[1]), '');
    await page.click('[data-ctm-copy="annex|1E"]'); await page.waitForTimeout(400);
    const pe = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } });
    const want = {}; S.n.forEach((no, i) => { want[no] = FAKE_PW[i]; });
    rec('⑨ [신관 B~E] = 어제 줄 순서와 달라도 비번이 같은 호수 줄에', pe.split('\n').length === S.n.length && pe.split('\n').every(l => { const c = l.split('\t'); return want[c[2]] === c[3]; }), '');
    await page.click('[data-ctm-copy="main|0"]'); await page.waitForTimeout(400);
    const pm = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } });
    rec('⑨ [본관 B~I] 메모 칸에 ★고정 메모(같은 호수) · 그날 요청은 안 들어감', pm.includes('★고정 메모★ 가짜 고정') && !pm.includes('그날 요청'), '');
    // 3. OPS 고정 메모(한 동에 1개)가 있어도 붙이지 않으면 두 동 모두 막힘 + OPS 비번 1실 빠짐
    await page.click('[data-ctm="close"]'); await page.waitForTimeout(300);
    await page.evaluate(([mid, nIds, pws]) => { window.__ctmFakeRefs = [{ room_id: mid, fixed_memo: '★고정메모★ 가짜' }];
      const map = {}; nIds.slice(1).forEach((id, i) => { map[id] = { pw: pws[i + 1] }; });
      window.OPS.DoorPw = { can: () => true, map: () => map, bulk: async () => {}, set: async () => {} }; }, [S.ids[1], S.nIds, FAKE_PW]);
    await page.click('[data-ctm="open"]'); await page.waitForTimeout(1200);
    const st1 = await view();
    rec('⑨-3 OPS 고정 메모 1실 있어도 붙이지 않으면 본관 · 신관 모두 막힘', st1.m && st1.a && /먼저 오늘 표 본관 · 신관을 아래 2번에/.test(st1.txt), st1.stop);
    // 본관만 붙이고(고정 메모 없는 표 — OPS 값만 남음) · 신관은 OPS 비번 1실 빠진 채 붙임(비번 칸 비움) = 신관만 막힘
    await paste('main', mTxt(S.a, '재실청소', false)); await page.waitForTimeout(400);
    await paste('annex', S.n.map(no => ['', '', no, '', '', '재실청소', ''].join('\t')).join('\n')); await page.waitForTimeout(400);
    const st1b = await view();
    rec('⑧ 신관 비번 1실 모름: 본관 열림 · 신관 막힘 · 빠진 호수 안내', !st1b.m && st1b.a && /신관은 지금 붙여 넣을 수 없습니다/.test(st1b.stop) && /비번을 모르는 신관 방 1실/.test(st1b.stop), st1b.stop);
    await page.evaluate(([nIds, pws]) => { const map = {}; nIds.forEach((id, i) => { map[id] = { pw: pws[i] }; }); window.OPS.DoorPw.map = () => map; }, [S.nIds, FAKE_PW]);
    await page.click('[data-ctm-paste-clr="annex"]'); await page.waitForTimeout(300);
    await paste('annex', S.n.map(no => ['', '', no, '', '', '재실청소', ''].join('\t')).join('\n')); await page.waitForTimeout(400);
    const st2 = await view();
    rec('⑧ 붙여 넣기 + OPS 비번 모두 있음 = 막힘 없음', st2.dis === 0 && !st2.stop, st2.stop);
    await page.click('[data-ctm-copy="main|0"]'); await page.waitForTimeout(500);
    const cp = await page.evaluate(async T => { let clip = ''; try { clip = await navigator.clipboard.readText(); } catch (e) {}
      const st = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), P = JSON.parse(localStorage.getItem('opsFrame:v1:property')), m = P.main || Object.values(P).find(x => x && x.rooms);
      const CM = window.OPS.CtMake, R = CM.build(CM.inputFrom(T, st, [], m), window.__ctmFakeRefs || []);
      return { clip, want: CM.copyText(R.rows, 'main'), done: !!document.querySelector('#ctmCard .ctm-done') }; }, T);
    rec('④ [본관 B~I 복사] = 화면 계산과 같은 글 · 4줄 · 8칸 · "✓ 복사함"', cp.clip && cp.clip === cp.want && cp.clip.split('\n').length === 4 && cp.clip.split('\n').every(l => l.split('\t').length === 8) && cp.done, JSON.stringify(cp.clip.slice(0, 80)));
    rec('④ 복사 글에 비번 · 연락처 없음', !/비번|010-?\d/.test(cp.clip), '');
    await page.click('[data-ctm-copy="annex|1E"]'); await page.waitForTimeout(400);
    const a1 = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } });
    const a1l = a1.split('\n');
    rec('④ [신관 B~E 복사] = 3줄 · 4칸(당일 · UH · 호수 · 비번) · 비번 3칸 모두 채움', a1l.length === 3 && a1l.every(l => l.split('\t').length === 4 && /^\d{4}$/.test(l.split('\t')[3])), `${a1l.length}줄`);
    // ⑦ 연락처 · 색(결정 445~447) — 가짜 연락처 1건(본관 둘째 방 = 연박 2일째 → 입실일 = 내일 − 2)
    await page.click('[data-ctm="close"]'); await page.waitForTimeout(300);
    await page.evaluate(([id, ci]) => { window.__ctmFakeGc = [{ room: id, ci, phone1: '01012345678' }]; }, [S.ids[1], '2026-12-01']);
    await page.click('[data-ctm="open"]'); await page.waitForTimeout(1200);
    await paste('main', mTxt(S.a, '재실청소', false)); await page.waitForTimeout(300); await paste('annex', S.n.map(no => ['', '', no, '', '', '재실청소', ''].join('\t')).join('\n')); await page.waitForTimeout(400);
    const steps = await page.evaluate(() => [...document.querySelectorAll('#ctmCard [data-ctm-copy]')].map(x => x.dataset.ctmCopy).join(','));
    rec('⑦ 복사 단추 7개(본관 B~I · 연락처 M~O · 신관 B~E · F~H · 연락처 L~N · 청소 칸 색 H · G)', steps === 'main|0,main|CT,annex|1E,annex|2,annex|CT,main|CL,annex|CL', steps);
    await page.click('[data-ctm-copy="main|CT"]'); await page.waitForTimeout(500);
    const ct = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } });
    const ctl = ct.split('\n');
    rec('⑦ [본관 연락처 M~O 복사] = 4줄 · 3칸 · 퇴실 줄 빈칸 · 연박 손님 번호 → "문자"', ctl.length === 4 && ctl.every(l => l.split('\t').length === 3) && ctl[0] === '\t\t' && ctl.filter(l => l.startsWith('010-1234-5678\t문자')).length === 1, JSON.stringify(ct.slice(0, 80)));
    await page.click('[data-ctm-copy="main|CL"]'); await page.waitForTimeout(500);
    const cl = await page.evaluate(async () => { try { const it = await navigator.clipboard.read(); const h = it[0] && it[0].types.includes('text/html') ? await (await it[0].getType('text/html')).text() : ''; return h; } catch (e) { return 'ERR ' + e.message; } });
    rec('⑦ [본관 H열 색 복사] = 색이 들어간 표(객실청소 #CFE2F3 · 재실 #F7CAAC · 전체 #00FFFF)', /background-color:#CFE2F3/.test(cl) && /background-color:#F7CAAC/.test(cl) && /background-color:#00FFFF/.test(cl), cl.slice(0, 120));
    const note = await page.evaluate(() => (document.querySelector('#ctmCard .ctm-cnote') || {}).textContent || '');
    rec('⑦ 안내 한 줄: 연락처 없는 연박 방 = 빈칸 · 시트에서 직접', /연락처가 없어 빈칸인 연박 방/.test(note), note);
    await page.click('[data-ctm="next"]'); await page.waitForTimeout(1000);
    const nx = await page.evaluate(() => (document.querySelector('#ctmCard .ctm-vd:not(.ctm-stop) b') || {}).textContent || '');
    rec('⑤ › 다음 날(12/4, 자료 없음) = "객실 자료가 아직 없습니다"', /12\/4\(금\)/.test(nx) && /객실 자료가 아직 없습니다/.test(nx), nx);
    await page.click('[data-ctm="prev"]'); await page.waitForTimeout(1000);
    const pv = await page.evaluate(() => (document.querySelector('#ctmCard .ctm-vd:not(.ctm-stop) b') || {}).textContent || '');
    rec('⑤ ‹ 되돌아오면 다시 12/3 판정', /12\/3\(목\) 본관 4실/.test(pv), pv);
    // ⑩ 호수가 8실을 넘으면 건수 + [호수 보기](눌러야 보임) · 맥이면 ⌘V · ⌘⇧V
    const many = await page.evaluate(async ([T, D]) => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')), m = P.main || Object.values(P).find(x => x && x.rooms), days = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), an = Object.keys(m.rooms).filter(id => m.rooms[id].b === m.buildings[1].id).slice(0, 12);
      an.forEach(id => { days[T].rooms[id] = { stay: '연박', clean: '재실청소', day: 2 }; days[D].cleanSheet[id] = '재실청소'; }); localStorage.setItem('opsFrame:v1:roomDays', JSON.stringify(days)); return an.map(id => m.rooms[id].no); }, [T, D]);
    await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(() => { window.OPS.Auth = { kind: 'personal', uid: 'u-x', name: '가짜', role: 'staff', dept: 'FO', allowed: ['FO'], owner: false, head: false, lead: false, admin: false };
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }); Object.defineProperty(navigator, 'userAgentData', { get: () => undefined }); });
    await go(page, 'svc'); await page.waitForTimeout(700); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.click('[data-ctm="open"]'); await page.waitForTimeout(1000);
    const mac = await page.evaluate(() => { const c = document.getElementById('ctmCard'); return c.textContent + [...c.querySelectorAll('textarea')].map(x => x.placeholder).join(' '); });
    rec('⑩ 맥: ⌘V · ⌘⇧V로 보임(Ctrl 글자 없음)', /값만 ⌘⇧V/.test(mac) && /일반 ⌘V/.test(mac) && /붙여 넣기\(⌘V\)/.test(mac) && !/Ctrl/.test(mac), '');
    await paste('annex', many.map(no => ['', '', no, '', '', '재실청소', ''].join('\t')).join('\n')); await page.waitForTimeout(500);
    const mv = await view(), rvAt = () => page.evaluate(() => { const d = document.querySelector('#ctmCard .ctm-stop .ctm-rv'), r = d && d.querySelector('.ctm-rooms'); return d ? { open: d.open, vis: !!r.getClientRects().length && r.checkVisibility(), n: r.textContent.split(' · ').length } : null; });
    let rv0 = await rvAt(); rec('⑩ 신관 비번 12실 모름 = "12실"만 보이고 호수는 [호수 보기] 안', /비번을 모르는 신관 방 12실 —/.test(mv.stop) && rv0 && !rv0.open && !rv0.vis && rv0.n === 12, JSON.stringify(rv0));
    await page.click('#ctmCard .ctm-stop .ctm-rv > summary'); await page.waitForTimeout(200); await paste('main', mTxt(S.a, '재실청소', false)); await page.waitForTimeout(500);
    rv0 = await rvAt(); rec('⑩ [호수 보기]를 펼치면 다시 그려도 펼친 그대로', rv0 && rv0.open && rv0.vis, JSON.stringify(rv0));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    rec('⑥ PC 1440 넘침 0 · 오류 0', over <= 0 && !log.some(l => /pageerror/.test(l)), `넘침 ${over} · ${log.filter(l => /pageerror/.test(l)).join(' ')}`);
    await page.click('[data-ctm="close"]'); await page.waitForTimeout(400);
    rec('닫기 → 다시 [내일 청소표 만들기 ▶] 한 줄', !(await page.$('#ctmCard')) && await bar(page), '');
    await ctx.close(); }
  // ⑥ 휴대폰
  { const { ctx, page, log } = await run('fo', 390);
    await page.click('[data-ctm="open"]'); await page.waitForTimeout(1200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    rec('⑥ 휴대폰 390: 열림 · 넘침 0 · 오류 0', !!(await page.$('#ctmCard .ctm-tiles')) && over <= 0 && !log.some(l => /pageerror/.test(l)), `넘침 ${over} · ${log.filter(l => /pageerror/.test(l)).join(' ')}`);
    await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
