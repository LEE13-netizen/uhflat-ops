// 정산 재설계 ⑧ 새 "DB 변환" 화면(settle/db.html) — docs/정산엔진-재설계.md 4-10
//   ① 같은 가짜 윙스 목록 + 가짜 예약표(본관 · 신관, 코멘트에 가짜 전화 · 카드번호)로 na/ 원본 "서초 DB 변환"과 새 화면의
//      건수 타일 · 확인 필요 수 · 행 복사 글(본관 · 신관 16열)이 같은지
//   ② 개인정보: 가짜 성함 · 전화는 내려받기 파일 · 행 복사에만 있고 화면 글자 · 이 기기 저장 · 서버 기록 · console에는 없음,
//      카드번호는 어디에도 없음(내려받기 파일 포함)
//   ③ 저장 · 멱등, 휴대폰 폭, 권한 없음. 가짜 자료만 쓴다. (비밀번호 걸린 파일 풀기는 시험 파일을 만들 도구가 없어 이 시험에 없음)
const path = require('path'), fs = require('fs');
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => {
  const f = /xlsx/.test(r.request().url()) ? W + '/node_modules/xlsx/dist/xlsx.full.min.js' : W + '/node_modules/node-forge/dist/forge.min.js';
  return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue();
});
const NAME = ['HongSecretGuest', 'KimSecretGuest'], PHONE = ['010-2345-6789', '01023456789'], CARD = ['4111 1111 1111 1111', '4111111111111111'];
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log: naLog } = await open(b, { role: 'mg' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8765' }).catch(() => {});   // WebKit(사파리 엔진)은 이 권한 이름을 모름 — 없어도 시험은 계속
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '시험', exp: Date.now() + 6 * 3600e3 })));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  // 가짜 파일 만들기(na/ 화면의 XLSX)
  const made = await page.evaluate(([N, P, C]) => {
    const X = XLSX, ser = iso => (Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5;
    const days = Array.from({ length: 21 }, (_, i) => '2026-12-' + String(i + 1).padStart(2, '0'));
    const mat = rows => {
      const aoa = [['호수', '객실명'], ['', ''].concat(days.map(ser))].concat(rows.map(r => [r[0], r[1]].concat(days.map(() => ''))));
      const ws = X.utils.aoa_to_sheet(aoa);
      days.forEach((d, i) => { const a = X.utils.encode_cell({ r: 1, c: 2 + i }); ws[a].t = 'n'; });
      rows.forEach((r, ri) => { if (!r[2]) return; const a = X.utils.encode_cell({ r: 2 + ri, c: 2 + days.indexOf(r[2]) }); ws[a] = { t: 's', v: r[3], c: [{ a: '프론트', t: r[4] }] }; });
      return ws;
    };
    const wbS = X.utils.book_new();
    X.utils.book_append_sheet(wbS, mat([['1201', 'A(4인실)', '2026-12-01', '아고다', P[0] + '\n' + C[0] + '\n일본\n아고다 - ' + N[0]], ['1202', 'B(2인실)', '', '', '']]), '2026(본관)');
    X.utils.book_append_sheet(wbS, mat([['101', 'Family Suite(4인실)', '2026-12-02', '야놀자', '카톡: secretkakao\n' + C[1] + '\n야놀자 - 손님']]), '2026(신관)');
    const wings = [['전체 고객 목록'], ['UH FLAT 서초'], [],
      ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적'],
      ['IN', 'R12345678', '1201', N[0], '2026-12-01', '2026-12-03', 2, 'A', 200000, '2026-11-20', '아고다', 'JPN'],
      ['CO', 'R23456789', '3101', N[1], '2026-12-02', '2026-12-05', 3, 'FS', 450000, '2026-11-01', '야놀자', 'KOR'],
      ['IN', 'R34567890', '1299', N[1], '2026-12-04', '2026-12-05', 1, 'A', 90000, '2026-12-01', '네이버', 'KOR']];
    const wbW = X.utils.book_new(); X.utils.book_append_sheet(wbW, X.utils.aoa_to_sheet(wings), 'Sheet1');
    const arr = wb => Array.from(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })));
    return { sheet: arr(wbS), wings: arr(wbW) };
  }, [NAME, PHONE, CARD]);
  const shP = path.join(W, 'shots', 'resv-db.xlsx'), wgP = path.join(W, 'shots', 'wings-db.xlsx');
  fs.writeFileSync(shP, Buffer.from(made.sheet)); fs.writeFileSync(wgP, Buffer.from(made.wings));
  // ---- 원본(na/ 서초 DB 변환) ----
  await page.evaluate(() => { const t = document.querySelector('[data-tab="sdb"]'); if (t) t.click(); });
  await page.setInputFiles('#fileSdbWings', wgP); await page.waitForTimeout(800);
  await page.setInputFiles('#fileSdbSheet', shP); await page.waitForTimeout(1500);
  await page.evaluate(() => document.getElementById('sdbRun').click()); await page.waitForTimeout(800);
  const naV = await page.evaluate(() => ({ grid: [...document.querySelectorAll('#sdbGrid .n')].map(x => x.textContent.trim()), iss: document.getElementById('sdbIssueSum').textContent.trim(), st: document.getElementById('sdbStatus').textContent }));
  const naCopy = {};
  for (const bb of ['main', 'annex']) { await page.evaluate(x => document.querySelector(`[data-sdb-copy="${x}"]`).click(), bb); await page.waitForTimeout(300); naCopy[bb] = await page.evaluate(() => navigator.clipboard.readText()); }
  rec('원본(na/) DB 변환 실행', naV.grid.length >= 6 && /변환 완료/.test(naV.st), `${naV.grid.join(' | ')} · ${naV.iss}`);
  await ctx.close();

  // ---- 새 화면 ----
  const c2 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true });
  await libs(c2); await c2.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
  await c2.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8765' });
  const pg = await c2.newPage(); const log = [];
  pg.on('console', m => log.push(m.text())); pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); });
  await pg.goto(BASE + 'settle/db.html?grade=detail'); await pg.waitForTimeout(1000);
  const files = [wgP, shP].map(p => [path.basename(p), Array.from(fs.readFileSync(p))]);
  const put = () => pg.evaluate(async fs2 => { await window.__settleDbTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files);
  await put(); await pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
  const mine = await pg.evaluate(() => ({ grid: [...document.querySelectorAll('#grid > div > b')].map(x => x.textContent.trim()), iss: document.getElementById('issN').textContent.trim(), save: document.getElementById('save').textContent.trim() }));
  rec('새 화면: 건수 타일(행 · 연락처 출처 · 국적)이 원본과 같음', JSON.stringify(mine.grid) === JSON.stringify(naV.grid), `원본 ${naV.grid.join(' | ')} / 새 ${mine.grid.join(' | ')}`);
  { const s1 = await pg.evaluate(() => { const e = document.getElementById('steps'); return { t: e.textContent.replace(/\s+/g, ' ').trim(), now: (e.querySelector('.now') || {}).textContent || '' }; });
    const n = Number(mine.iss.replace(/\D/g, '')) || 0;
    // 2026-12-22 대표 지시: 복사가 먼저(② 지금 = 「날짜별 DB 복사」), 확인 필요 · 틀린 줄은 ③ "확인"
    rec('다음 할 일 줄(DB 명단): 결과 뒤 ② 맨 위 「날짜별 DB 복사」(지금) → ③ 확인 필요 N건 보기', /날짜별 DB 복사/.test(s1.now) && (n ? new RegExp('③ .*확인 필요 ' + n + '건 보기').test(s1.t) : /③/.test(s1.t)), `${s1.t.slice(0, 140)} | now: ${s1.now}`); }
  { const f = await pg.evaluate(() => ({ btn: !document.getElementById('issMore').hidden, txt: document.getElementById('issMore').textContent, fold: document.getElementById('issFold').hidden, copy: !!document.querySelector('[data-copy="main"]:not([hidden])') }));
    const n = Number(mine.iss.replace(/\D/g, '')) || 0;
    rec('(12/16 대표 지적) 확인 필요 목록은 기본 접힘 · 복사 단추는 그대로 보임', n ? f.btn && f.fold && new RegExp('펼치기 \\(' + n + '건').test(f.txt) && f.copy : !f.btn && f.copy, JSON.stringify(Object.assign({ n }, f))); }
  rec('새 화면: 확인 필요 수가 원본과 같음', naV.iss.replace(/\D/g, '') === mine.iss.replace(/\D/g, ''), `${naV.iss} / ${mine.iss}`);
  const myCopy = {};
  for (const bb of ['main', 'annex']) { await pg.click(`[data-copy="${bb}"]`); await pg.waitForTimeout(300); myCopy[bb] = await pg.evaluate(() => navigator.clipboard.readText()); }
  // [2026-12-17 결정 271 = 가] 못 구한 국적(KOR 기본값)은 빈칸 · [2026-12-22 대표 지시] 못 구한 연락처 = 객실 호수(원본 na/의 객실번호 칸, 신관은 윙스 앞 3을 뗀 실제 호수) — 나머지 칸은 원본과 글자까지 같음
  { const cmp = (mine, na) => { const A = mine.split('\n'), B = na.split('\n'); if (A.length !== B.length) return { ok: false, why: 'rows' };
      let blank = 0, room = 0; for (let i = 0; i < A.length; i++) { const a = A[i].split('\t'), b = B[i].split('\t'); if (a.length !== 16 || b.length !== 16) return { ok: false, why: 'cols' };
        for (let c = 0; c < 16; c++) { if (c === 14 && /^\d{3,5}$/.test(b[c]) && a[c] === b[c].replace(/^3(\d{3,4})$/, (x, d) => String(+d))) { room++; continue; } if (a[c] === b[c]) continue; if (c === 11 && a[c] === '') { blank++; continue; } return { ok: false, why: `줄 ${i} 칸 ${c}` }; } }
      return { ok: true, blank, room }; };
    const m = cmp(myCopy.main, naCopy.main), a = cmp(myCopy.annex, naCopy.annex);
    rec('행 복사(본관 · 신관 16열): 못 구한 연락처 = 객실 호수 · 국적만 빈칸, 나머지 칸은 원본과 글자까지 같음', m.ok && a.ok && m.room + a.room > 0, JSON.stringify({ m, a })); }
  // 2026-12-15 대표 지적 "DB 명단 정리 프로그램이 사라졌네?" — 윙스만 올리면 「16열 DB 명단 만들기」 카드가 보이고, 그 카드로 예약표만 더 올리면(윙스 다시 안 고름) 한 번에 올린 것과 같은 16열이 나온다
  { const p2 = await c2.newPage(); await p2.goto(BASE + 'settle/db.html?grade=detail'); await p2.waitForTimeout(1000);
    const take = (one, keep) => p2.evaluate(async ([f, k]) => { await window.__settleDbTake([new File([new Uint8Array(f[1])], f[0])], k); }, [one, keep]);
    await take(files[0], false); await p2.waitForTimeout(800);
    const a1 = await p2.evaluate(() => ({ need: !document.getElementById('needCard').hidden, res: !document.getElementById('resCard').hidden, btn: (document.querySelector('#needCard label.btn') || {}).textContent || '' }));
    // [2026-12-17 대표 지시 "윙스 자료 넣으면 바로 출력"] 윙스만으로 만든 16열: 행 수 = 한 번에 올린 것, 윙스에서 오는 칸(체크인 · 체크아웃 · 성함 · 예약날짜 · 리드타임 · 숙박일 · 숙박비 · ADR)은 같음, 연락처 = 객실번호 · 빈 칸 안내 한 줄
    { await p2.click('[data-copy="main"]'); await p2.waitForTimeout(300); const w1 = await p2.evaluate(() => navigator.clipboard.readText());
      const note = await p2.evaluate(() => { const n = document.getElementById('fillNote'); return n && !n.hidden ? n.textContent : ''; });
      const pick = (t, cols) => t.split('\n').filter(Boolean).map(l => { const c = l.split('\t'); return cols.map(i => c[i]).join('|'); }).sort().join('\n');
      const C = [0, 1, 4, 6, 7, 8, 9, 10];
      const sameRows = w1.split('\n').filter(Boolean).length === myCopy.main.split('\n').filter(Boolean).length, sameCols = pick(w1, C) === pick(myCopy.main, C);
      rec('윙스만 16열: 행 수 · 윙스 칸(체크인 · 체크아웃 · 성함 · 예약날짜 · 리드타임 · 숙박일 · 숙박비 · ADR)이 예약표를 함께 올린 결과와 같음 + 빈 칸 안내(연락처 · 국적)', sameRows && sameCols && /연락처: 못 찾음 — 객실 호수로 복사/.test(note), JSON.stringify({ sameRows, sameCols, note: note.slice(0, 60) })); }
    await take(files[1], true); await p2.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
    const a2 = await p2.evaluate(() => ({ need: !document.getElementById('needCard').hidden, res: !document.getElementById('resCard').hidden, files: [...document.querySelectorAll('#files li')].length }));
    let c3 = ''; if (a2.res) { await p2.click('[data-copy="main"]'); await p2.waitForTimeout(300); c3 = await p2.evaluate(() => navigator.clipboard.readText()); }
    rec('윙스만 → 16열 변환 카드가 바로 + 「빈 칸 채우기(선택)」 [예약표 파일 더 올리기] → 예약표만 더 올리면 한 번에 올린 것과 같음(윙스 다시 안 고름)', a1.need && a1.res && /예약표 파일 더 올리기/.test(a1.btn) && a2.res && !a2.need && a2.files >= 2 && c3 === myCopy.main, JSON.stringify({ a1, a2, same: c3 === myCopy.main }));
    // [2026-12-15 결정 248] 이 날짜(체크인)만 행 복사 = 전체 본관 복사에서 그 체크인 날짜 줄만 고른 것과 같음
    const dsel = await p2.evaluate(() => window.__settleDbDays && window.__settleDbDays().sel);
    let dc = ''; if (dsel && await p2.locator('[data-dcopy="main"]').count()) { await p2.click('[data-dcopy="main"]'); await p2.waitForTimeout(300); dc = await p2.evaluate(() => navigator.clipboard.readText()); }
    const want = myCopy.main.split('\n').filter(l => l.startsWith(dsel + '\t')).join('\n');
    rec('날짜별 명단: [서초(본관) 복사] = 전체 복사 중 그 체크인 날짜 줄만(16열 그대로)', !!dsel && dc === want, JSON.stringify({ dsel, got: dc.split('\n').filter(Boolean).length, want: want.split('\n').filter(Boolean).length }));
    // [2026-12-17 결정 269 = 나] 단추 이름 · 줄 수 · 복사 뒤 한 줄(붙일 탭 이름) · 같은 날짜 두 번째 = "이미 복사함" · 감사 기록 한 줄(이름 · 번호 없이)
    { const nWant = want.split('\n').filter(Boolean).length;
      const r1 = await p2.evaluate(() => ({ btn: (document.querySelector('[data-dcopy="main"]') || {}).textContent || '', btn2: (document.querySelector('[data-dcopy="annex"]') || {}).textContent || '', msg: document.getElementById('dMsg').textContent }));
      const md = dsel ? `${+dsel.slice(5, 7)}/${+dsel.slice(8, 10)}` : '';
      rec('(269) 단추 = [서초(본관) 복사 · n줄] · [서초(신관) 복사 · n줄], 복사 뒤 "✓ 서초(본관) M/D n줄 복사 — DB 시트 「YYYY년 서초(본관) DB」 탭 맨 아래에 붙여 넣으세요"',
        /^서초\(본관\) 복사 · \d+줄/.test(r1.btn) && /^서초\(신관\) 복사 · \d+줄/.test(r1.btn2) && r1.msg.startsWith(`✓ 서초(본관) ${md} ${nWant}줄 복사 — DB 시트 「${(dsel || '').slice(0, 4)}년 서초(본관) DB」 탭 맨 아래에 붙여 넣으세요.`) && /이미 복사함/.test(r1.btn), JSON.stringify(r1));
      await p2.click('[data-dcopy="main"]'); await p2.waitForTimeout(300);
      const r2 = await p2.evaluate(() => ({ msg: document.getElementById('dMsg').textContent, rec: localStorage.getItem('ops.sdbCopied') || '' }));
      rec('(269) 같은 날짜를 또 복사하면 "이미 복사했습니다 — 시트에 두 번 붙이지 않았는지 확인" · 기기 기록은 날짜 · 동 · 시각뿐', /이미 복사했습니다/.test(r2.msg) && /^\{"\d{4}-\d{2}-\d{2}\|main":\d+\}$/.test(r2.rec), r2.msg.slice(-50) + ' | ' + r2.rec);
      const notes = await p2.evaluate(() => { const k = Object.keys(localStorage).find(x => /settle/i.test(x) && !/:cfg$/.test(x) && (localStorage.getItem(x) || '').includes('"notes"')); try { return k ? JSON.parse(localStorage.getItem(k)).notes || [] : []; } catch (e) { return []; } });
      const nn = notes.filter(n => n.act === 'export' && n.p && n.p.kind === 'sdb-day');
      rec('(269) 감사 기록 = export · sdb-day · 동 · 날짜 · 줄 수 · copy(이름 · 연락처 없음)', nn.length === 2 && nn.every(n => Object.keys(n.p).sort().join() === 'fmt,from,kind,rows,target' && n.p.target === 'main' && n.p.from === dsel && n.p.rows === nWant), JSON.stringify(nn.map(n => n.p))); }
    await p2.close(); }
  // [2026-12-17 결정 258 · DB 규칙 0071] 윙스만 올려도 연락처 칸 = OPS 손님 목록 연락처(같은 동 · 호수 · 입실일 · 예약번호). 따로 창(c3)에서 — 가짜 연락처를 이 기기 저장에 넣으므로 아래 개인정보 시험과 섞지 않음
  { const c3 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await libs(c3); await c3.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
    await c3.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8765' });
    const p3 = await c3.newPage(); const l3 = []; p3.on('console', m => l3.push(m.text()));
    await p3.goto(BASE + 'settle/db.html?grade=detail'); await p3.waitForTimeout(800);
    await p3.evaluate(P => localStorage.setItem('opsSettleLocal:guestContacts', JSON.stringify({ rows: [
      { room: 'main-1201', ci: '2026-12-01', resKey: 'R12345678', phone1: P }, { room: 'annex-101', ci: '2026-12-02', resKey: 'X99999999', phone1: '01099998888' },
      { room: 'main-1299', ci: '2026-12-04', resKey: 'R34567890', phone1: null, msgId: 'secretwhats', msgKind: '왓츠앱' }] })), PHONE[1]);   // 2026-12-18 결정 329 · 0083: 번호 없는 손님 = 메신저
    await p3.evaluate(async f => { await window.__settleDbTake([new File([new Uint8Array(f[1])], f[0])]); }, files[0]); await p3.waitForTimeout(1200);
    const cp = {}; for (const bb of ['main', 'annex']) { await p3.click(`[data-copy="${bb}"]`); await p3.waitForTimeout(300); cp[bb] = await p3.evaluate(() => navigator.clipboard.readText()); }
    const v3 = await p3.evaluate(() => ({ note: document.getElementById('fillNote').textContent, body: document.body.innerText, tile: [...document.querySelectorAll('#grid > div > b')].map(x => x.textContent.trim()) }));
    const row1201 = cp.main.split('\n').find(l => l.includes(NAME[0])) || '', rowAn = cp.annex.split('\n')[0] || '';
    rec('(결정 258) 윙스만: 연락처 칸 = OPS 손님 목록 번호(본관 1201 → 010-2345-6789), 예약번호가 다른 줄은 채우지 않고 객실 호수(신관 윙스 3101 → 101, 2026-12-22), 안내 "OPS 손님 목록 2건"(메신저 줄 포함)',
      row1201.split('\t')[14] === PHONE[0] && rowAn.split('\t')[14] === '101' && /OPS 손님 목록 2건/.test(v3.note),
      JSON.stringify({ c: row1201.split('\t')[14], an: rowAn.split('\t')[14] === '010-9999-8888', note: v3.note.slice(0, 40), tile: v3.tile[1] }));
    { const row1299 = cp.main.split('\n').find(l => l.split('\t')[14] && l.split('\t')[14].includes('secretwhats')) || '';
      rec('(결정 329 · 0083) 윙스만: 번호 없는 손님(본관 1299) = 메신저 "왓츠앱 아이디" · 안내 "OPS 손님 목록 2건" · 타일에 메신저 1',
        row1299.split('\t')[14] === '왓츠앱 secretwhats' && /OPS 손님 목록 2건/.test(v3.note) && v3.tile[1] === '1 / 1 / 0' && !v3.body.includes('secretwhats') && !l3.join('\n').includes('secretwhats'),
        JSON.stringify({ c: row1299.split('\t')[14], note: v3.note.slice(0, 40), tile: v3.tile[1], onScreen: v3.body.includes('secretwhats') })); }
    rec('(결정 258) 연락처 번호는 화면 글자 · console에 없음(행 복사 · 내려받기에만)', !PHONE.some(x => v3.body.includes(x)) && !l3.join('\n').includes(PHONE[1]) && !v3.body.includes('01099998888'), '없음');
    await c3.close(); }
  // [2026-12-22 대표 지시 "17일, 18일 … 딱 정해 가지고 DB 명단 복사"] 6일 · 600줄 넘는 윙스: 맨 위 「날짜별 DB 복사」 — 모든 날짜 단추가 첫 화면~한 번 내린 안 · 날짜 복사 = 그 체크인만 · 여러 날짜 · 연락처 = 호수
  for (const vw of [{ width: 1440, height: 900, nm: 'PC' }, { width: 390, height: 844, nm: '휴대폰' }]) {
    const c4 = await b.newContext({ viewport: { width: vw.width, height: vw.height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await libs(c4); await c4.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
    await c4.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8765' });
    const p4 = await c4.newPage(); const l4 = []; p4.on('pageerror', e => l4.push(e.message));
    await p4.goto(BASE + 'settle/db.html?grade=detail'); await p4.waitForTimeout(800);
    const big = await p4.evaluate(() => { const X = XLSX, days = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'], rows = [['전체 고객 목록'], ['UH FLAT 서초'], [], ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적']];
      let k = 0; days.forEach((d, di) => { for (let i = 0; i < 107; i++) { const an = i % 3 === 0, fl = 2 + (i % 15), rm = an ? '3' + fl + String(1 + (i % 20)).padStart(2, '0') : String(fl) + String(1 + (i % 14)).padStart(2, '0'); k++;
        const co = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10); rows.push(['RS', 'WS' + String(100000 + k), rm, '손님' + k, d, co, 1, 'A', 100000, '2026-12-01', '아고다', 'KOR']); } });
      const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), 'Sheet1'); return { bytes: Array.from(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))), n: rows.length - 4 }; });
    await p4.evaluate(async f => { await window.__settleDbTake([new File([new Uint8Array(f)], 'wings-big.xlsx')]); }, big.bytes);
    await p4.waitForSelector('#qcCard:not([hidden])', { timeout: 15000 }).catch(() => {}); await p4.waitForTimeout(800);
    const pos = await p4.evaluate(() => { const bs = [...document.querySelectorAll('#qcList [data-qcopy]')]; return { n: document.querySelectorAll('#qcList .qc-r').length, maxY: Math.max(...bs.map(x => x.getBoundingClientRect().bottom + scrollY)), vh: innerHeight, rc: (document.getElementById('cmpOld').getBoundingClientRect().top + scrollY), shut: !document.getElementById('cmpOld').open, qc: document.getElementById('qcCard').getBoundingClientRect().top + scrollY }; });
    rec(`(12/22) ${vw.nm}: 윙스 ${big.n}줄 · 6일 → 맨 위 「날짜별 DB 복사」 6줄, 모든 날짜 복사 단추가 첫 화면~한 번 내린 안(아래 끝 ≤ 화면 2장) · 예전 대조는 맨 아래 접힘`, big.n > 600 && pos.n === 6 && pos.maxY <= pos.vh * 2 && pos.qc < pos.rc && pos.shut, JSON.stringify(pos));
    if (vw.nm === 'PC') {
      await p4.click('#qcList [data-qcopy="main"][data-ci="2026-12-19"]'); await p4.waitForTimeout(300);
      const t1 = await p4.evaluate(() => navigator.clipboard.readText()), L1 = t1.split('\n').filter(Boolean);
      const b1 = await p4.evaluate(() => ({ btn: document.querySelector('#qcList [data-qcopy="main"][data-ci="2026-12-19"]').textContent, ok: document.getElementById('qcOk-2026-12-19').textContent }));
      rec('(12/22) 날짜 줄 [본관 n줄 복사] 1번 = 그 체크인(12/19)만 · 단추 "✓ 복사함 hh:mm" · 그 줄 옆 결과 한 줄', L1.length > 0 && L1.every(l => l.startsWith('2026-12-19\t')) && /^✓ 복사함 \d\d:\d\d · 본관 \d+줄 복사/.test(b1.btn) && /12\/19 \d+줄/.test(b1.ok), JSON.stringify({ n: L1.length, b1 }));
      rec('(12/22) 연락처 칸 = 객실 호수(본관)', L1.every(l => /^\d{3,4}$/.test(l.split('\t')[14]) && !/^3\d{4}$/.test(l.split('\t')[14])), L1.slice(0, 2).map(l => l.split('\t')[14]).join(','));
      await p4.click('#qcList [data-qcopy="annex"][data-ci="2026-12-17"]'); await p4.waitForTimeout(300);
      const tA = (await p4.evaluate(() => navigator.clipboard.readText())).split('\n').filter(Boolean);
      rec('(12/22) 연락처 칸 = 객실 호수(신관 — 윙스 3xxx가 아니라 실제 호수)', tA.length > 0 && tA.every(l => l.startsWith('2026-12-17\t') && /^\d{3,4}$/.test(l.split('\t')[14]) && !l.split('\t')[14].startsWith('3')), tA.slice(0, 3).map(l => l.split('\t')[14]).join(','));
      await p4.check('[data-qpick="2026-12-21"]'); await p4.check('[data-qpick="2026-12-18"]'); await p4.click('[data-qmulti="annex"]'); await p4.waitForTimeout(300);
      const tm = (await p4.evaluate(() => navigator.clipboard.readText())).split('\n').filter(Boolean), msg = await p4.evaluate(() => document.getElementById('qcMsg').textContent);
      const ds = tm.map(l => l.split('\t')[0]), sorted = ds.every((d, i) => !i || ds[i - 1] <= d);
      rec('(12/22) 여러 날짜(12/21 · 12/18 체크) [고른 날짜 신관 복사] = 그 두 날짜만 · 체크인 순 · 결과에 날짜 · 줄 수', tm.length > 0 && ds.every(d => d === '2026-12-18' || d === '2026-12-21') && sorted && ds[0] === '2026-12-18' && /12\/18 \d+줄 · 12\/21 \d+줄 = \d+줄 복사/.test(msg), msg.slice(0, 120));
      const st4 = await p4.evaluate(() => document.getElementById('steps').textContent.replace(/\s+/g, ' '));
      rec('(12/22) 다음 할 일 = 복사가 먼저, 틀린 줄은 "확인"', /날짜별 DB 복사/.test(st4) && !/고치고 \[확인함\]/.test(st4), st4.slice(0, 120));
    }
    if (vw.nm === 'PC') {   // 2026-12-22 Ops 후속: ① 새 파일이 틀리면 옛 날짜 단추가 남지 않음 ② 카드번호 모양으로 비운 연락처도 호수
      const badF = await p4.evaluate(() => { const X = XLSX, wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['아무', '머리'], ['1', '2']]), 'Sheet1'); return Array.from(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))); });
      await p4.evaluate(async f => { await window.__settleDbTake([new File([new Uint8Array(f)], 'not-wings.xlsx')]); }, badF); await p4.waitForTimeout(800);
      const q2 = await p4.evaluate(() => ({ hidden: document.getElementById('qcCard').hidden, n: document.querySelectorAll('#qcList [data-qcopy]').length }));
      rec('(12/22 후속) 틀린 새 파일을 올리면 옛 「날짜별 DB 복사」 단추가 남지 않음', q2.hidden && q2.n === 0, JSON.stringify(q2));
      const cf = await p4.evaluate(() => { const row = Array.from({ length: 16 }, () => 'x'); row[14] = ''; return SettleDb.sheetRow({ row, src: { contact: '객실번호(카드번호 모양 비움)' }, w: { room: '101', wingsRoom: '3101' } })[14]; });
      const code = await p4.evaluate(() => fetch('db-calc.js').then(r => r.text()));
      rec('(12/22 후속) 카드번호 모양으로 비운 연락처 = 못 구한 연락처 → 객실 호수(신관 3101 → 101)', cf === '101' && /cardFix\+\+/.test(code) && /contact: "객실번호\(카드번호 모양 비움\)"/.test(code), cf);
    }
    rec(`(12/22) ${vw.nm}: 화면 오류 없음`, !l4.length, l4.slice(0, 2).join(' | ') || '0');
    await c4.close();
  }
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#dl')]);
  const dlPath = path.join(W, 'shots', 'db-out.xlsx'); await dl.saveAs(dlPath);
  const dlText = await pg.evaluate(bytes => { const wb = XLSX.read(new Uint8Array(bytes), { type: 'array' }); return wb.SheetNames.map(n => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n'); }, Array.from(fs.readFileSync(dlPath)));
  fs.unlinkSync(dlPath);
  rec('내려받기 파일: 본관 · 신관 DB · 확인 필요 시트에 성함 · 연락처가 들어감(대표 결정 4)', dlText.includes(NAME[0]) && dlText.includes(PHONE[0]), dlText.includes(NAME[0]) ? '성함 · 연락처 있음' : '없음');
  rec('카드번호: 내려받기 파일 · 행 복사에도 없음', !CARD.some(x => dlText.includes(x) || myCopy.main.includes(x) || myCopy.annex.includes(x)), '없음');
  rec('저장: 파일 지문 · 건수만', /기록 저장됨/.test(mine.save), mine.save);
  // 2026-12-22 결정 453: 비교 · 날짜별 명단 화면의 예약번호는 전체로 보임(윙스 = 올린 파일 번호) — 예약번호는 이 기기 저장에만 없으면 됨
  const leak = await pg.evaluate(([S, N]) => { const st = Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\n'), all = st + '\n' + document.body.innerText + '\n' + document.body.innerHTML; return S.filter(x => all.includes(x)).concat(N.filter(x => st.includes(x))); }, [NAME.concat(PHONE, CARD, ['secretkakao']), ['R12345678', 'R23456789']]);
  rec('개인정보: 성함 · 전화 · 메신저 · 카드번호는 화면 글자 · 이 기기 저장 · 서버 기록에 없음, 예약번호 전체(453 화면 표시)는 이 기기 저장에 없음', leak.length === 0, leak.join(',') || '없음');
  const conLeak = NAME.concat(PHONE, CARD, ['secretkakao']).filter(x => log.join('\n').includes(x));
  rec('개인정보: console에도 없음', conLeak.length === 0, conLeak.join(',') || '없음');
  const runs0 = await pg.evaluate(() => (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).filter(r => r.kind === 'sdb').length);
  await put(); await pg.waitForTimeout(600);
  const again = await pg.evaluate(() => ({ save: document.getElementById('save').textContent, runs: (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).filter(r => r.kind === 'sdb').length }));
  rec('같은 파일 다시 올리기: 새 기록을 만들지 않음(멱등)', /이미 기록된/.test(again.save) && again.runs === runs0, JSON.stringify({ ...again, before: runs0 }));
  // 휴대폰 폭
  await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('.btn, select')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }));
  rec('휴대폰 폭(375): 가로로 밀리지 않음 · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  await pg.screenshot({ path: path.join(W, 'shots', 'settle-db-375.png'), fullPage: true }).catch(() => {});
  const p3 = await c2.newPage(); await p3.goto(BASE + 'settle/db.html?grade=staff'); await p3.waitForTimeout(800);
  const blk = await p3.evaluate(() => (document.getElementById('stBlock') || {}).textContent || '');
  rec('프론트 일반 직원: DB 명단 열림(2026-12-08 결정 82 = 가 · DB 규칙 0043 — 프론트 전원)', !blk, blk.slice(0, 50) || '막힘 없음');
  const pN = await c2.newPage(); await pN.goto(BASE + 'settle/db.html?grade=none'); await pN.waitForTimeout(800);
  const blk4 = await pN.evaluate(() => (document.getElementById('stBlock') || {}).textContent || '');
  rec('권한 없는 계정(키핑 · 시설): DB 명단 권한 없음', /권한 없음/.test(blk4), blk4.slice(0, 40));
  const bad = log.filter(l => /pageerror|dialog/.test(l));
  rec('화면 오류 · 브라우저 확인창 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  [shP, wgP].forEach(p => { try { fs.unlinkSync(p); } catch (e) {} });
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
