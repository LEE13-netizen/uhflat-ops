// AI 결과로 기록 만들기(단톡 재생 F3, 2026-12-20) — 브라우저 없이 web/chat-data.js makeAi · fillRid만 시험한다(기록 저장 함수는 가짜)
//   ① 내 글 · AI 불출 · rid 있음 → make 1번(규칙 해석과 같은 길) ② 남의 글 · 공용 계정 · 이미 연결 · 규칙 해석(rule) → 아무것도 안 함
//   ③ need(확인 필요 · 호수 없음) → 안 만듦 ④ rid 빔 + 글에 "본관" → main-…로 채우고 해석 고쳐 저장(edit) 뒤 make
//   ⑤ 두 동 같은 호수 · 글에 동 없음 · 근무 동 없음 → 안 만듦(확인 필요로 남음) ⑥ 여러 건(multi) → 건마다(need 건 빼고) idx 붙여 make
//   ⑦ 하자 · 분실물도 같은 길 · 청소(clean)는 프론트(canClean)만 applyClean ⑧ make가 실패하면 err(한국어) · 나머지 건은 계속
const path = require('path'), ROOT = path.resolve(__dirname, '..', '..');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
global.window = global; global.OPS = {};
require(path.join(ROOT, 'js/chatparse.js')); require(path.join(ROOT, 'web/chat-data.js'));
const D = OPS.ChatData; D.rooms = ['main-1208', 'annex-1208', 'annex-1207', 'main-1203'];
let calls; const reset = (auth, canClean) => { calls = []; OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', dept: 'FO', homeB: '' }, auth || {}); OPS.chatWorkB = () => '';
  D.make = async (id, body, q, idx) => { calls.push(['make', id, q.kind, q.rid, idx]); if (q.rid === 'main-1203' && q.kind === 'lost') throw new Error('분실물 기록을 만들지 못했습니다'); return { col: 'x', id: 'r' + calls.length }; };
  D.edit = async (id, pz) => { calls.push(['edit', id, JSON.stringify(pz)]); }; D.applyClean = async (id, q) => { calls.push(['clean', id, q.rid]); return {}; }; D.canClean = () => canClean !== false; };
const msg = (o) => Object.assign({ id: 7, uid: 'u-me', parse_src: 'ai', at: new Date().toISOString(), body: 'new 1207 - 2 bath, 1 facial please', parse: { kind: 'deliv', room: '1207', rid: 'annex-1207', items: [{ id: 'big', qty: 2 }, { id: 'small', qty: 1 }] } }, o);
(async () => {
  reset(); let r = await D.makeAi(msg());
  rec('① 내 글 · AI 불출 → make 1번', calls.length === 1 && calls[0][0] === 'make' && calls[0][3] === 'annex-1207' && calls[0][4] === undefined && r.made.length === 1, JSON.stringify(calls));
  const skip = [msg({ uid: 'u-other' }), msg({ ref_id: 'd1' }), msg({ parse_src: 'rule' }), msg({ deleted_at: 'x' })];
  let n = 0; for (const m of skip) { reset(); if (await D.makeAi(m)) n++; n += calls.length; }
  reset({ kind: 'shared' }); if (await D.makeAi(msg())) n++; n += calls.length;
  rec('② 남의 글 · 이미 연결 · 규칙 해석 · 지운 글 · 공용 계정 → 안 함', n === 0, '할 일 ' + n);
  reset(); r = await D.makeAi(msg({ parse: { kind: 'deliv', room: '1207', rid: 'annex-1207', items: [], need: 'check' } })); const r2 = await D.makeAi(msg({ parse: { kind: 'defect', room: '', rid: '', need: 'room' } }));
  rec('③ 확인 필요 · 호수 없음 → 안 만듦', !r && !r2 && calls.length === 0, JSON.stringify(calls));
  reset(); r = await D.makeAi(msg({ body: '본관 1208호 린넨 오염입니다', parse: { kind: 'defect', room: '1208', rid: '' } }));
  rec('④ rid 빔 + 글에 본관 → main-1208 채우고 edit 뒤 make', calls.length === 2 && calls[0][0] === 'edit' && /main-1208/.test(calls[0][2]) && calls[1][0] === 'make' && calls[1][3] === 'main-1208', JSON.stringify(calls));
  reset(); r = await D.makeAi(msg({ body: '1208 린넨 오염', parse: { kind: 'defect', room: '1208', rid: '' } })); const c5 = calls.length;
  reset({ homeB: 'annex' }); const r5b = await D.makeAi(msg({ body: '1208 린넨 오염', parse: { kind: 'defect', room: '1208', rid: '', need: 'bld' } }));
  rec('⑤ 두 동 · 동 없음 → 안 만듦 / 소속 동 있으면 그 동(need bld 지움)', !r && c5 === 0 && r5b && calls[1] && calls[1][3] === 'annex-1208' && !/"need"/.test(calls[0][2]), JSON.stringify(calls));
  reset(); r = await D.makeAi(msg({ body: '1207 수건 2, 1203 지갑 두고 감, 1208 ?', parse: { kind: 'multi', list: [{ kind: 'deliv', room: '1207', rid: 'annex-1207', items: [{ id: 'big', qty: 2 }] }, { kind: 'lost', room: '1203', rid: 'main-1203' }, { kind: 'none', room: '1208', need: 'check' }] } }));
  rec('⑥ · ⑧ 여러 건 → 건마다 idx · 확인 필요 건 빼고 · 한 건 실패해도 계속 · err 한국어', calls.filter(c => c[0] === 'make').map(c => c[4]).join(',') === '0,1' && r.made.length === 1 && /분실물 기록을 만들지 못했습니다/.test(r.err || ''), JSON.stringify(calls) + ' ' + (r && r.err));
  reset(); const rc = await D.makeAi(msg({ parse: { kind: 'clean', room: '1207', rid: 'annex-1207', kinds: ['정비'] } })); const c7 = calls.slice();
  reset({}, false); const rc2 = await D.makeAi(msg({ parse: { kind: 'clean', room: '1207', rid: 'annex-1207', kinds: ['정비'] } }));
  reset(); const rl = await D.makeAi(msg({ parse: { kind: 'hand', room: '1207', rid: 'annex-1207' } }));
  rec('⑦ 청소 = 프론트만 applyClean · 키핑이면 안 함 · 인수인계는 기록 없음', rc && c7[0][0] === 'clean' && !rc2 && !rl, JSON.stringify(c7));
  const f = R.filter(x => !x).length;
  console.log(f ? `chat-aimake-test: ${f}개 실패` : `chat-aimake-test: ${R.length}/${R.length} 통과`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
