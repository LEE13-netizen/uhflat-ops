// 채팅 글에 쓰레기 수거와 물건 요청이 함께 있으면 쓰레기 쪽이 기록도 안내도 없이 사라지는 꼴이 있다(원칙 8: 기록되지 않은 요청은 결과 줄에 보여야 함)
module.exports = { id: 'k12', title: '채팅 "1203 쓰레기랑 생수 2병" → 생수만 올라가고 쓰레기 수거는 안내도 없이 빠짐', from: '613-⑦', fixed: false,
  async run(t) { const P = t.load(['js/chatparse.js']).ChatParse, ctx = { rooms: ['main-1203', 'main-1204'], now: '14:00', today: '2026-12-29' }, all = s => { const r = P.parseMany(s, ctx); return r.list || [r]; };
    const kept = s => all(s).some(x => (x.items || []).some(i => i.id === 'trash') || (x.kinds || []).includes('쓰레기 수거') || /쓰레기|trash/i.test(x.left || '')); t.pre('"쓰레기 수거랑 생수 2병"은 둘 다 읽힘', kept('1203 쓰레기 수거랑 생수 2병'));
    const bad = ['1203 쓰레기랑 생수 2병', '1203 쓰레기 수건 교체', '1203 trash and 2 waters', '1203 trash pickup and new towels', '1203 생수 2병, 쓰레기 수거'].filter(s => !kept(s)); return { ok: !bad.length, got: '쓰레기가 말없이 빠진 글 ' + bad.length + '/5: ' + bad.join(' · ') }; } };
