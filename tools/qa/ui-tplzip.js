// 2026-12-09 템플릿 [가져오기]: 노션 내보내기 zip 직접 읽기(대표 결정 114 = 가, docs/템플릿-노션zip-가져오기.md)
//  Z1 가짜 노션 zip(한글 파일 이름 · 32자리 노션 id · 하위 폴더 · 노션 표 CSV + 줄 페이지 · 언어 구분 페이지 · 전화번호 모양 · zip 안 zip) → 미리 보기
//  Z2 확인 필요 표시(전화·계좌·이메일·이름) · 확인 전 [넣기] 꺼짐 · [바꾸기] 한 번으로 자리표시
//  Z3 고르기 끄기 · 분류 바꾸기 → 넣기 → 제목(노션 id 뗌)·분류·언어 · "검토 전" · 전화번호가 표시 없이 저장되지 않음
//  Z8 .md 하나에 굵은 글씨 제목 여러 개 → 제목마다 후보(2026-12-12)
//  Z9 노션 템플릿 페이지 .md 한 파일(언어 제목 + 토글 목록) → 같은 제목 언어별 판을 한 템플릿으로, 같은 언어 같은 제목 둘 = 본관 · 신관(2026-12-19)
//  Z4 같은 zip 다시 넣기 → 새로 0개(중복 없음) · Z5 JSON 가져오기 그대로 · Z6 [가져오기]는 SYSTEM OWNER만 · Z7 360px 가로 넘침 없음
// 모든 글·이름·번호는 가짜(공개 저장소). 이 기기 저장소(로컬 시험)만 쓴다
const { open, chromium, go: go0, S } = require('./ui-common.js');
const fs = require('fs');
const JSZip = require(S + '/node_modules/jszip');
const go = async (page, tab) => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); return go0(page, tab); };
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const tpls = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:tpl') || '{}'); Object.keys(o).forEach(k => { o[k].id = k; }); return o; });
const setAuth = (page, a) => page.evaluate(a => { window.OPS.Auth = a; }, a);
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await page.waitForTimeout(200); };
const hex = c => c.repeat(32);   // 가짜 노션 id
const FAKE_PHONE = '010-0000-1234', FAKE_ACCT = '999-00-123456', FAKE_NAME = '가짜손님';

async function fakeZip() {
  const inner = new JSZip(), root = 'QA 템플릿 ' + hex('a');
  inner.file(root + '.md', `# QA 템플릿\n\n[입실 안내](QA%20%ED%85%9C%ED%94%8C%EB%A6%BF%20${hex('a')}/%EC%9E%85%EC%8B%A4%20%EC%95%88%EB%82%B4%20${hex('b')}.md)\n`);
  inner.file(`${root}/입실 안내 ${hex('b')}.md`, `# 입실 안내\n\n## 한국어\n\n<aside>💡 **입실**은 15시부터입니다. 급한 일은 ${FAKE_PHONE}로 연락 주십시오.</aside>\n\n## English\n\nCheck-in starts at 3 PM.\n`);
  inner.file(`${root}/하위 폴더/택배 받기 ${hex('c')}.md`, `# 택배 받기\n\n- 택배는 프런트에서 보관합니다.\n- 환불 계좌 ${FAKE_ACCT}\n\n| 항목 | 내용 |\n|---|---|\n| 보관 | 3일 |\n`);
  inner.file(`${root}/응대 표 ${hex('d')}.csv`, '﻿이름,분류,내용\n와이파이 문의,문의 답변,"와이파이는 ""객실 안내문""을\n봐 주십시오."\n투어 예약,투어,투어는 프런트에서 신청\n');
  inner.file(`${root}/응대 표 ${hex('d')}_all.csv`, '﻿이름,분류,내용\n와이파이 문의,문의 답변,"와이파이는 ""객실 안내문""을\n봐 주십시오."\n투어 예약,투어,투어는 프런트에서 신청\n');
  inner.file(`${root}/응대 표/투어 예약 ${hex('e')}.md`, `# 투어 예약\n\n분류: 투어\n\n${FAKE_NAME}님, 투어는 하루 전까지 신청해 주십시오.\n`);
  inner.file(`${root}/응대 표/사진 ${hex('f')}.png`, 'not-a-real-image');
  const innerBytes = await inner.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const outer = new JSZip(); outer.file('Export-Part-1.zip', innerBytes);   // 노션은 zip 안에 zip을 줄 때가 있음
  const f = S + '/tplzip-fake.zip'; fs.writeFileSync(f, await outer.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })); return f;
}

(async () => {
  const b = await chromium.launch(), errs = [];
  const zf = await fakeZip();
  const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-09T10:00:00+09:00' });
  await page.waitForTimeout(600);
  await go(page, 'tpl');
  const before = Object.keys(await tpls(page)).length;
  await page.click('[data-tpa="import"]'); await page.waitForTimeout(200);
  await page.setInputFiles('#tpImpFile', zf);
  await page.waitForSelector('.nzl', { timeout: 15000 }).catch(() => {});
  const pv = await page.evaluate(() => ({ text: (document.getElementById('tpImpOut') || {}).innerText || '', rows: [...document.querySelectorAll('.nzr')].map(r => ({ t: r.querySelector('.nzh b').textContent, cat: r.querySelector('select').value, info: r.querySelector('.nzm small').textContent, flags: [...r.querySelectorAll('.nzb i')].map(i => i.textContent) })), put: !!(document.querySelector('[data-tpa="nzput"]') || {}).disabled }));
  const titles = pv.rows.map(r => r.t).sort();
  rec('Z1 zip 안 zip · 한글 파일 이름 · 노션 id 뗀 제목 · 하위 폴더 · 표 CSV 줄 = 템플릿 · 묶음 페이지 뺌', JSON.stringify(titles) === JSON.stringify(['와이파이 문의', '입실 안내', '택배 받기', '투어 예약'].sort()) && !/[0-9a-f]{32}/.test(pv.text) && /하위 페이지 목록뿐인 페이지 1개/.test(pv.text) && /다른 파일 1개/.test(pv.text), titles.join(' · ') + ' · ' + pv.text.split('\n')[0].slice(0, 90));
  const rw = t => pv.rows.find(r => r.t === t) || { flags: [], info: '' };
  rec('Z1b 분류 추측(표 칸 → 낱말) · 언어 구분(한·영)', rw('투어 예약').cat === '투어' && rw('와이파이 문의').cat === '문의 답변' && rw('입실 안내').cat === '입실' && /한·영\(언어 구분 있음\)/.test(rw('입실 안내').info), pv.rows.map(r => `${r.t}=${r.cat}`).join(' · ') + ' · ' + rw('입실 안내').info.slice(0, 30));
  rec('Z2 확인 필요: 전화·계좌·이름 표시 · 확인 전 [넣기] 꺼짐', rw('입실 안내').flags.some(f => /전화번호/.test(f)) && rw('택배 받기').flags.some(f => /계좌/.test(f)) && rw('투어 예약').flags.some(f => /이름/.test(f)) && pv.put, pv.rows.map(r => `${r.t}: ${r.flags.join('/') || '-'}`).join(' · '));
  // 입실 안내의 전화번호 → {{대표 전화번호}} 한 번 누름 · 택배 받기는 빼기 · 와이파이 분류 바꾸기
  const iIn = pv.rows.findIndex(r => r.t === '입실 안내'), iPk = pv.rows.findIndex(r => r.t === '택배 받기'), iWf = pv.rows.findIndex(r => r.t === '와이파이 문의');
  await page.click(`[data-tpa="nzrep"][data-i="${iIn}"]`); await page.waitForTimeout(150);
  const inFlags = await page.evaluate(i => [...document.querySelectorAll('.nzr')][i].querySelectorAll('.nzb').length, iIn);
  await page.uncheck(`[data-nzon="${iPk}"]`); await page.waitForTimeout(150);
  await page.selectOption(`[data-nzcat="${iWf}"]`, '부가 서비스'); await page.waitForTimeout(100);
  const stillOff = await page.locator('[data-tpa="nzput"]').isDisabled();
  await page.check('#nzAck'); await page.waitForTimeout(150);
  const onNow = !(await page.locator('[data-tpa="nzput"]').isDisabled()), btnTxt = await page.locator('[data-tpa="nzput"]').innerText();
  rec('Z2b [바꾸기] 한 번 → 그 표시 사라짐 · 남은 확인 필요(이름)는 "보았습니다" 체크 뒤에만 [넣기]', inFlags === 0 && stillOff && onNow && /3개/.test(btnTxt), `입실 안내 남은 표시 ${inFlags} · 체크 전 꺼짐 ${stillOff} · 체크 뒤 "${btnTxt}"`);
  await page.click('[data-tpa="nzput"]'); await page.waitForTimeout(600);
  const o1 = await page.locator('#tpImpOut').innerText();
  const T = await tpls(page), N = Object.values(T).filter(x => x.src === 'notion-zip'), by = t => N.find(x => x.title === t) || {};
  const allTxt = JSON.stringify(N);
  rec('Z3 넣기: 고른 3개 · 제목·분류·언어 · 모두 "검토 전" · 문서 id = 노션 id', N.length === 3 && Object.keys(T).length === before + 3 && by('입실 안내').cat === '입실' && by('입실 안내').body.all.ko && by('입실 안내').body.all.en === 'Check-in starts at 3 PM.' && by('와이파이 문의').cat === '부가 서비스' && /"객실 안내문"을\n봐/.test(by('와이파이 문의').body.all.ko) && by('투어 예약').cat === '투어' && N.every(x => x.reviewed === false) && !!T['nz_' + hex('b')] && !by('택배 받기').title, `${N.map(x => x.title + '/' + x.cat + '/' + Object.keys(x.body.all).join('')).join(' · ')} · "${o1.slice(0, 50)}"`);
  rec('Z3b 전화번호는 표시 없이 저장되지 않음: 바꾼 자리표시로 저장 · 뺀 페이지의 계좌는 저장 안 됨 · 노션 모양(aside·**) 없음', !allTxt.includes(FAKE_PHONE) && /\{\{대표 전화번호\}\}/.test(by('입실 안내').body.all.ko) && !allTxt.includes(FAKE_ACCT) && !/<aside|\*\*/.test(allTxt), by('입실 안내').body.all.ko.slice(0, 60));
  await closeDlg(page);
  const badge = await page.locator('.tpi', { hasText: '입실 안내' }).first().innerText().catch(() => '');
  rec('Z3c 목록에 "검토 전" 표시', /검토 전/.test(badge), badge.replace(/\s+/g, ' ').slice(0, 50));
  // 다시 넣기: 중복 없음
  await page.click('[data-tpa="import"]'); await page.waitForTimeout(200);
  await page.setInputFiles('#tpImpFile', zf); await page.waitForSelector('.nzl', { timeout: 15000 }).catch(() => {});
  const pv2 = await page.locator('#tpImpOut').innerText();
  if (await page.locator('#nzAck').count()) await page.check('#nzAck');
  const sel2 = await page.locator('[data-tpa="nzput"]').innerText();
  if (!(await page.locator('[data-tpa="nzput"]').isDisabled())) { await page.click('[data-tpa="nzput"]'); await page.waitForTimeout(500); }
  const T2 = await tpls(page);
  rec('Z4 같은 zip 다시 → 이미 있음 3개 건너뜀 · 새로 만든 것은 뺐던 1개뿐(중복 0)', /이미 있음 3개/.test(pv2) && /1개/.test(sel2) && Object.keys(T2).length === before + 4 && Object.values(T2).filter(x => x.title === '입실 안내').length === 1, `"${pv2.split('\n')[0].slice(0, 70)}" · 버튼 "${sel2}" · 전체 ${Object.keys(T2).length - before}개`);
  await closeDlg(page);
  // JSON 가져오기 그대로
  const jf = S + '/tplzip-json.json'; fs.writeFileSync(jf, JSON.stringify({ tpl: [{ id: 'zj1', title: 'JSON 시험 안내', cat: '예약 안내', body: { all: { ko: '예약은 프런트에서 확인합니다.' } } }], tplVar: [] }));
  await page.click('[data-tpa="import"]'); await page.waitForTimeout(200); await page.setInputFiles('#tpImpFile', jf); await page.waitForTimeout(400);
  const jp = await page.locator('#tpImpOut').innerText(); await page.click('[data-tpa="iput"]'); await page.waitForTimeout(500);
  const jo = await page.locator('#tpImpOut').innerText(); const T3 = await tpls(page);
  rec('Z5 JSON 가져오기 그대로(미리 보기 → 넣기 · 검토 전)', /템플릿 1개/.test(jp) && /템플릿 1개/.test(jo) && T3['n_zj1'] && T3['n_zj1'].reviewed === false, `"${jo.slice(0, 40)}"`);
  await closeDlg(page);
  const leak = await page.evaluate(() => ({ st: document.getElementById('dlgBody').innerHTML.length, ls: Object.keys(localStorage).filter(k => /노션|zip/i.test(k)).length }));
  rec('Z5b 창을 닫으면 미리 보기(원문) 지움 · 원문을 이 기기 저장소에 남기지 않음', leak.st === 0 && leak.ls === 0 && !/QA 템플릿|<aside|\.md\b/.test(JSON.stringify(await page.evaluate(() => Object.assign({}, localStorage)))), JSON.stringify(leak));   // 묶음 페이지 제목·노션 모양·파일 경로가 어디에도 남지 않음
  // ---------- Z8 .md 하나에 굵은 글씨 제목 여러 개(노션 블록 내보내기, 2026-12-12 대표 "템플릿도 완성시켜줘") → 제목마다 템플릿 하나 ----------
  {
    const one = await page.evaluate(() => {
      const md = ['# 가짜 안내 모음', '', '가짜 머리말 한 줄', '', '**가짜 체크인 안내**', '**[KO]**', '- 가짜 체크인은 15시부터', '- 가짜 문의 010-0000-1234', '', '**[EN]**', '- Fake check-in from 3 pm', '', '---', '', '**가짜 주차 안내:**', '- 가짜 주차 1대', '', '- **가짜 와이파이**', '- 가짜 이름 FAKE-WIFI'].join('\n');
      const r = window.OPS.Tpl.fromNotion([{ path: '가짜 안내 모음 ' + 'c'.repeat(32) + '.md', text: md }], []);
      const two = window.OPS.Tpl.fromNotion([{ path: 'a/가짜1.md', text: '# 가짜1\n\n**가짜 굵은 1**\n- 하나\n\n**가짜 굵은 2**\n- 둘' }, { path: 'a/가짜2.md', text: '# 가짜2\n\n본문' }], []);
      return { t: r.items.map(x => x.title), langs: r.items.map(x => x.langs.join('+')), body: r.items.map(x => Object.values(x.body.all).join(' / ')), flags: r.items.map(x => x.flags.length), ids: new Set(r.items.map(x => x.id)).size, n2: two.items.length };
    });
    rec('Z8-1 .md 1개 · 굵은 제목 3개 → 후보 = 머리말 1 + 제목 3(언어 제목 **[KO]** · **[EN]**은 제목이 아님)', JSON.stringify(one.t) === JSON.stringify(['가짜 안내 모음', '가짜 체크인 안내', '가짜 주차 안내', '가짜 와이파이']) && one.ids === 4, JSON.stringify(one.t));
    rec('Z8-2 본문 = 제목 다음 줄부터 다음 제목 전까지 · 한/영 나눔 그대로 · --- 줄 없음', one.langs[1] === 'ko+en' && /15시/.test(one.body[1]) && /Fake check-in/.test(one.body[1]) && !/---|주차/.test(one.body[1]) && /주차 1대/.test(one.body[2]), JSON.stringify(one.body).slice(0, 200));
    rec('Z8-3 전화번호 꼴은 그 템플릿에서 "확인 필요"', one.flags[1] >= 1 && one.flags[2] === 0, JSON.stringify(one.flags));
    rec('Z8-4 .md가 여러 개인 zip은 지금처럼 파일 하나 = 후보 하나(굵은 줄로 나누지 않음)', one.n2 === 2, `후보 ${one.n2}개`);
  }
  // ---------- Z9 노션 템플릿 페이지 .md 한 파일(2026-12-19 Ops 10기 전달): "## 🇰🇷 국문" 등 언어 제목 + 토글 목록("- 제목" + 4칸 들여 쓴 본문) ----------
  {
    const md = ['# Templates', '', '태그: 가짜태그', '최종 편집자: 가짜편집자', '', '## 🇰🇷 국문', '', '- 가짜 1차 (체크인전)', '    가짜 첫 안내', '- 가짜 공항 리무진', '    가짜 리무진 표', '- 가짜 체크인 안내', '    가짜 본관 체크인은 15시입니다.', '    ', `    문의 ${FAKE_PHONE}`, '- 가짜 체크인 안내', '    가짜 신관 체크인은 16시입니다.', '- 가짜 주차 안내', '    가짜 주차는 지하입니다.', '    [가짜 지도](https://example.com/map)',
      '', '## 🇺🇸 영문', '', '- 가짜 체크인 안내', '    Fake main building check-in is 3 pm.', '- 가짜 체크인 안내', '    Fake annex check-in is 4 pm.', '- 가짜 주차 안내', '    Fake parking is underground.', '- 가짜 1차', '    Fake first notice', '- 가짜 공항리무진', '    Fake limousine table',
      '', '## 🇯🇵 일문', '', '- 가짜 주차 안내', '    偽の駐車場は地下です。', '', '## 🇨🇳 중문', '', '- 가짜 주차 안내', '    假停车场在地下。', '- 가짜 중문만', '    假的只有中文。', '', '---', '', '가짜 꼬리 글'].join('\n');
    const mf = S + '/Templates-fake.md'; fs.writeFileSync(mf, md);
    await go(page, 'tpl'); await page.click('[data-tpa="import"]'); await page.waitForTimeout(200);
    const acc = await page.getAttribute('#tpImpFile', 'accept');
    await page.setInputFiles('#tpImpFile', mf); await page.waitForTimeout(600);
    const pv = await page.locator('#tpImpOut').innerText();
    rec('Z9-1 .md 한 파일을 고르면 미리 보기(파일 칸이 .md를 받음) · 후보 5개(같은 제목 언어별 판 = 한 템플릿 · 괄호 · 공백 빼고 비교) · 본관 · 신관 자동 판정 확인 필요', /\.md/.test(acc || '') && /노션 페이지 5개/.test(pv) && /본관 · 신관 자동 판정/.test(pv), `accept ${acc} · "${pv.slice(0, 60).replace(/\s+/g, ' ')}"`);
    rec('Z9-2 전화번호 꼴 = 확인 필요 · 확인 전 [넣기] 꺼짐', /확인 필요 1건/.test(pv) && await page.locator('[data-tpa="nzput"]').isDisabled(), '');
    await page.check('#nzAck'); await page.waitForTimeout(150); await page.click('[data-tpa="nzput"]'); await page.waitForTimeout(700);
    const T9 = Object.values(await tpls(page)).filter(x => x.src === 'notion-zip' && /가짜 (체크인|주차|중문|1차|공항)/.test(x.title));
    const c1 = T9.find(x => /가짜 1차/.test(x.title)), lm = T9.find(x => /가짜 공항/.test(x.title));
    const ck = T9.find(x => x.title === '가짜 체크인 안내'), pk = T9.find(x => x.title === '가짜 주차 안내'), zh = T9.find(x => x.title === '가짜 중문만');
    rec('Z9-3 같은 언어 같은 제목 둘 = 나온 순서로 본관 · 신관 한 템플릿, 한 · 영', !!ck && ck.body.main && ck.body.annex && /15시/.test(ck.body.main.ko) && /16시/.test(ck.body.annex.ko) && /3 pm/.test(ck.body.main.en) && /4 pm/.test(ck.body.annex.en) && !ck.body.all, JSON.stringify(ck && Object.keys(ck.body)));
    rec('Z9-4 주차 = 한 · 영 · 일 · 중 한 템플릿(링크는 글 + 주소), 중문만 = 중 1개 · 모두 "검토 전"', !!pk && Object.keys(pk.body.all || {}).sort().join() === 'en,ja,ko,zh' && /example\.com\/map/.test(pk.body.all.ko) && !!zh && Object.keys(zh.body.all).join() === 'zh' && T9.every(x => x.reviewed === false), `${T9.length}개`);
    rec('Z9-5 "1차 (체크인전)" = "1차" · "공항 리무진" = "공항리무진"(한 · 영 묶음) · 맨 위 태그 · 편집자 줄과 맨 끝 --- 뒤는 본문에 없음', !!c1 && c1.title === '가짜 1차 (체크인전)' && Object.keys(c1.body.all).sort().join() === 'en,ko' && !!lm && Object.keys(lm.body.all).sort().join() === 'en,ko' && !JSON.stringify(T9).match(/가짜 꼬리|가짜태그|가짜편집자/), JSON.stringify([c1 && c1.title, c1 && Object.keys(c1.body.all), lm && Object.keys(lm.body.all)]));
    await closeDlg(page);
  }

  errs.push(...log.filter(x => /pageerror/.test(x)));
  await ctx.close();

  // ---------- Z6 [가져오기]는 SYSTEM OWNER만 ----------
  const roles = [];
  for (const [r, auth, want] of [['fo', null, false], ['fo', { head: true, owner: false, dept: 'FO', allowed: ['FO'], name: '프론트부서장', uid: 'u-foh' }, false], ['mg', { head: true, owner: false, dept: 'MG', allowed: ['MG'], name: '관리부서장', uid: 'u-mgh' }, false], ['mg', { owner: true, dept: 'MG', allowed: ['FO', 'HK', 'FM', 'MG'], name: 'OWNER', uid: 'u-own' }, true]]) {
    const P = await open(b, { role: r, time: '2026-12-09T10:00:00+09:00' });
    await P.page.waitForTimeout(500);
    if (auth) await setAuth(P.page, Object.assign({ kind: 'personal' }, auth));
    await go(P.page, 'tpl'); await P.page.waitForTimeout(200);
    const has = await P.page.locator('[data-tpa="import"]').count() > 0;
    roles.push([r + (auth ? (auth.owner ? '·OWNER' : '·부서장') : '·직원'), has, want]);
    errs.push(...P.log.filter(x => /pageerror/.test(x)));
    await P.ctx.close();
  }
  rec('Z6 [가져오기]는 SYSTEM OWNER만(프론트 직원·프론트 부서장·관리 부서장 없음)', roles.every(([, h, w]) => h === w), roles.map(([n, h]) => `${n} ${h ? '있음' : '없음'}`).join(' · '));

  // ---------- Z7 360px ----------
  {
    const mctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await mctx.addInitScript(x => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in x) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(x[c])); } catch (e) {} }, JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8')));
    await mctx.route(/cdn\.jsdelivr\.net\/npm\/jszip@/, r => r.fulfill({ path: S + '/node_modules/jszip/dist/jszip.min.js', contentType: 'application/javascript' }));
    const P = await open(b, { role: 'mg', time: '2026-12-09T10:00:00+09:00', keep: mctx });
    await P.page.waitForTimeout(500);
    await go(P.page, 'tpl');
    await P.page.click('[data-tpa="import"]'); await P.page.waitForTimeout(200);
    await P.page.setInputFiles('#tpImpFile', zf); await P.page.waitForSelector('.nzl', { timeout: 15000 }).catch(() => {});
    const m = await P.page.evaluate(() => { const d = document.getElementById('dlg'), W = document.documentElement.clientWidth, over = [...d.querySelectorAll('.nzr, .nzr *, [data-tpa="nzput"]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1); }).length; return { rows: d.querySelectorAll('.nzr').length, over, page: document.documentElement.scrollWidth - W, dlg: d.scrollWidth - d.clientWidth }; });
    rec('Z7 360px: 미리 보기 가로 넘침 없음', m.rows === 4 && m.over === 0 && m.page <= 0 && m.dlg <= 0, JSON.stringify(m));
    errs.push(...P.log.filter(x => /pageerror/.test(x)));
    await mctx.close();
  }
  rec('오류 없음', !errs.length, errs.slice(0, 3).join(' | ') || '없음');
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
