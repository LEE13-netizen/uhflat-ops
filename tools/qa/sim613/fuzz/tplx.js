// 노션 가져오기 · JSON 가져오기: 한 줄이 이상해도 나머지가 들어오는지
const L = require('./lib.js'); L.app(); const T = OPS.Tpl;
const t = (n, f) => { try { const r = f(); console.log(n, '→', JSON.stringify(r).slice(0, 200)); } catch (e) { console.log(n, '→ 멈춤', e.name, e.message); } };
t('링크 글 안의 %ab', () => T.fromNotion([{ path: 'a.md', text: '# 안내\n[할인 50%ab 안내](b.md) 본문' }]).items.length);
t('링크 글 안의 %E0', () => T.fromNotion([{ path: 'a.md', text: '# 안내\n본문 [30%E0](c.md)' }, { path: 'b.md', text: '# 둘\n멀쩡함' }]).items.length);
t('한글 % 뒤 두 글자', () => T.fromNotion([{ path: 'a.md', text: '# 안내\n[수수료 10%fee](c.md) 본문' }]).items.length);
t('같은 제목 둘(다른 폴더)', () => T.fromNotion([{ path: 'x/체크인.md', text: '# 체크인\n본관 글' }, { path: 'y/체크인.md', text: '# 체크인\n신관 글' }]).items.map(x => [x.id, x.title]));
t('3000자 넘는 글', () => { const r = T.fromNotion([{ path: 'a.md', text: '# 긴 글\n' + '가'.repeat(5000) }]).items[0]; return [r.long, Object.values(T.cleanTpl(r).body.all).map(x => x.length)]; });
t('null 본문', () => T.cleanTpl({ title: 'x', body: null })); t('cleanTpl(null)', () => T.cleanTpl(null)); t('cleanVar(null)', () => T.cleanVar(null));
