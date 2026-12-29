// 청소표 메모 영어 낱말표(web/memo-words.js, 결정 596) — 가짜 글만. 뜻이 뒤집히는 번역이 나오지 않는가가 핵심
const root = process.argv[2] || __dirname + '/../..'; globalThis.OPS = {}; require(root + '/web/memo-words.js'); require(root + '/web/sheet-memo.js');
const { en, W } = OPS.MemoWords; let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const is = (t, e, more) => { const r = en(t); ok(r && r.en === e && r.more === !!more, `${JSON.stringify(t)} → ${JSON.stringify(r && r.en)}${r && r.more ? ' + 더 있음' : ''}`); };
is('퇴실완료', 'checked out'); is('수건만 문고리', 'towels ONLY door handle'); is('★고정메모★\n생수 3병', 'always · water ×3'); is('12/30까지 연장, 수건만', 'until 12/30 extended · towels ONLY'); is('15시까지 청소 해주세요', 'until 15:00 cleaning please'); is('11:00~14:00 정비', '11:00-14:00 cleaning');
// 하지 말라는 말
is('청소X', 'NO cleaning'); is('청소 하지 마세요', 'do NOT clean'); is('수건 교체 안 함', 'do NOT change towels'); is('수건은 필요 없음', 'towels NOT needed'); is('미퇴실', 'NOT checked out yet'); is('요청시에만', 'ONLY when asked');
// 모르는 말이 섞인 토막은 통째로 옮기지 않는다(이름 · 모르는 부정)
['김가짜 확인', '수건 교체 말고 생수', '청소 못 함', '정수건 요청', '침구 교체 안 원함', '쓰레기 버리지 말아'].forEach(t => is(t, '', true)); is('수건만\n가나다라 청소', 'towels ONLY', true);
const NEG = ['안', '못', '말고', '않음', '아님', '빼고', '제외', '금지']; const bad = [];   // 표의 할 일 · 물건 말 어디에 부정 말이 붙어도 긍정으로 옮기지 않음
['청소', '정비', '수건', '수건 교체', '침구 교체', '생수', '쓰레기 수거', '이불', '요청', '전달', '퇴실'].forEach(w => NEG.forEach(n => [`${w} ${n}`, `${w}${n}`, `${n} ${w}`].forEach(t => { const r = en(t); if (r.en && !/NO\b|NOT|not|ONLY/.test(r.en)) bad.push(t + '→' + r.en); }))); ok(!bad.length, '부정하는 말이 붙으면 긍정으로 옮기지 않음 ' + bad.join(' / '));
ok(en('11-15') === null && en('OK') === null && en('') === null, '한글이 없으면 영어 줄 없음'); ok(W.every(([a, b]) => { try { return new RegExp(a) && !/[가-힣<>&]/.test(b); } catch (e) { return false; } }), '표: 찾을 꼴이 맞고 영어 칸에 한글 · 태그 없음 ' + W.length + '줄');
const h = OPS.SheetMemo.html('수건만 <b>x</b>', { id: 'a', full: true }); ok(/shmen/.test(h) && !/<b>x/.test(h), '화면 글: 영어 줄이 붙고 태그는 글자로');
console.log('메모 영어 낱말표: ' + (fail ? '실패' : '통과')); process.exit(fail ? 1 : 0);
