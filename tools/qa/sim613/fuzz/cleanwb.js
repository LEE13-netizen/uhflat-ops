// 청소표 파일 전체 모양이 틀린 경우(파일 올리기 길): 날짜 다름 · 줄 빠짐 · 칸 밀림 · 머리글
const L = require('./lib.js'), { base, wbOf, rdFile, D } = require('./clean.js'); const show = (n, f) => { let r; try { const x = f(); r = '날짜 ' + (x.date || '없음') + ' · 방 ' + Object.keys(x.kinds).length + ' · 담당 ' + Object.keys(x.assign).length + ' · 요청 ' + Object.keys(x.requests).length + ' · 예 ' + JSON.stringify(Object.entries(x.kinds).slice(0, 2)) + ' 담당 ' + JSON.stringify(Object.entries(x.assign).slice(0, 2)); } catch (e) { r = '오류 ' + e.message; } console.log(n + ' → ' + r); };
const S = L.ser; show('정상', () => rdFile(wbOf(base())));
show('신관 날짜만 어제', () => { const b = base(); b.a[1][1] = S('2026-12-29'); return rdFile(wbOf(b)); }); show('본관 날짜만 어제', () => { const b = base(); b.m[0][2] = S('2026-12-29'); return rdFile(wbOf(b)); });
show('날짜 글자', () => { const b = base(); b.m[0][2] = '2026-12-30'; b.a[1][1] = '12/30'; return rdFile(wbOf(b)); }); show('날짜 1년 전', () => { const b = base(); b.m[0][2] = b.a[1][1] = S('2025-12-30'); return rdFile(wbOf(b)); });
show('본관 표 비었음(머리글만)', () => { const b = base(); b.m = b.m.slice(0, 12); return rdFile(wbOf(b)); }); show('본관 표 절반', () => { const b = base(); b.m = b.m.slice(0, 15); return rdFile(wbOf(b)); });
show('담당 앞에 칸 하나 낌', () => { const b = base(); b.m.slice(11).forEach((r, i) => r.splice(8, 0, i ? '비번1234' : '특이')); return rdFile(wbOf(b)); });
show('메모와 완료 칸 바뀜', () => { const b = base(); b.m.slice(11).forEach(r => { [r[8], r[9]] = [r[9], r[8]]; }); return rdFile(wbOf(b)); });
show('머리글 「 호수」 공백', () => { const b = base(); b.m[11][5] = ' 호수 '; return rdFile(wbOf(b)); }); show('머리글 「호실」', () => { const b = base(); b.m[11][5] = '호실'; return rdFile(wbOf(b)); }); show('머리글 NFD', () => { const b = base(); b.m[11] = b.m[11].map(L.NFD); return rdFile(wbOf(b)); });
show('같은 호수 두 줄(종류 다름)', () => { const b = base(); const r = b.m[12].slice(); r[7] = '전체재실'; b.m.push(r); const x = rdFile(wbOf(b)); x.kinds = { 'main-1201': x.kinds['main-1201'] }; return x; });
show('본 · 신 탭 이름 뒤바뀜', () => { const b = base(); return rdFile(wbOf({ m: b.a, a: b.m })); });
