// 직원의 손: 지금 화면에 보이는 단추 가운데 하나를 고른다(무게를 줘 업무 단추를 자주 누름). 화면에 없는 동작은 하지 않는다.
const W = [ // [무게, 속성 이름 정규식, 값 정규식]
  [9, 'svc', /^(co|start|cleaned|done|hkcostart|hkco)$/], [5, 'work', /./], [14, 'workend', /./], [8, 'insp(ok|fin|go|ready|wait).*', /./], [2, 'svc', /^(late|ext|prio|req|refuse|vipset|vipok|unco|undone|unext|unprio|stillin|noent|unnoent|clear|kindfull|kindlite|kindauto|vipclr|vipun)$/], [2, 'svc', /^(send|ack|foack|foco|unsend|edit)$/], [1, 'svc', /./],
  [4, 'warn', /1/], [1.5, 'warn', /0/], [4, 'duty', /start/], [0.12, 'duty', /end/], [0.1, 'dutyend', /./], [2, 'bk\\w*', /./], [2, 'undo\\w*', /./], [1.2, 'neask', /./],
  [8, 'lnpick', /./], [14, 'lncok', /./], [0.7, 'ln(c|st|split|cnaopen)', /./], [0.8, 'lnadd', /./], [0.5, 'lnadd-n', /./], [6, 'lnadd-ok', /./],
  [3, 'desk', /^(go|done|fail)$/], [1, 'desk', /./], [3, 'act', /./], [2, 'fodone', /./], [3, 'fmact', /./], [2, 'fmopen', /./], [2, 'fmpick\\w*', /./], [1.5, 'fmplan', /./],
  [2, 'asg(who|tile|pick|grp|next|prev|floor|none)?', /./], [0.6, 'asg(edit|open|undo|close|sort)', /./], [1.5, 'fsopen', /rep/], [0.6, 'fsopen', /./], [2, 'fs(send|kind|room|type|w|q)\\w*', /./],
  [3, 'hv(send|recv|why)\\w*', /./], [2, 'handoff', /./], [0.8, 'ooo\\w*', /./], [1.2, 'rcroom', /./], [2, 'rc', /reg|1|ok|go/], [2, 'rm\\w*', /./], [1.5, 'stayfix', /./], [1, 'lost\\w*', /./], [1, 'dirty\\w*', /./], [1.5, 'ip\\w*', /./], [2, 'insp\\w*', /./],
  [2, 'ci', /./], [1.5, 'ns', /./], [1.5, 'arr\\w*', /./], [0.5, 'vipopen', /./], [0.5, 'ctmemo\\w*', /./], [0.5, 'stepreq', /./], [0.6, 'crule\\w*|fmemo\\w*', /./], [0.6, 'bulk\\w*', /./], [0.8, 'stagemenu', /./], [2, 'cm', /./], [0.8, 'secack', /./],
  [0.5, 'room', /./], [0.3, 'open', /./], [0.25, 'tab|gotab|svgo|ctf|bf|bfset|hf|filter|fpk|hkmine|svcb|rb|obfold|obmore|notego|deskgo', /./], [0.15, 'rdate', /./], [0.2, 'gside|rh\\w*|send|pri', /./] ].map(([w, n, v]) => [w, new RegExp('^data-(' + n + ')$'), v]);
const NO = /^(themeBtn|langBtn|sizeBtn|lockBtn|adminBtn|clockRoll|connCopy|connRetry|exportBtn|naLink|settle.*|connUrl|menuBtn|whoBtn)$/, NOA = /^data-(fslogout|fslang|fstheme|lang|csv\w*|hkcsv\w*|pgreload|unlock|role|print|ver|chacsv|delstay|ph\w*|tpl\w*|ctm|ctm-\w+|ctmake\w*|stk|inv\w*|snd\w*|size|home|gfl|gx|dutyask|bmode|ctlrb|zoom)$/;
const vis = e => { for (let n = e; n && n.nodeType === 1; n = n.parentNode) { if (n.hasAttribute('hidden')) return false; if (n.tagName === 'DIALOG' && !n.hasAttribute('open')) return false; if (n.tagName === 'DETAILS' && !n.hasAttribute('open') && !(e.closest('summary') && e.closest('summary').parentNode === n)) return false; } return true; };
function scope(P) { const D = P.document, ds = [...D.querySelectorAll('dialog[open]')]; const w = ds.find(d => d.id === 'warnDlg') || ds[ds.length - 1]; if (w) return [w]; const cm = D.querySelector('.cmenu'); if (cm) return [cm]; return ['view', 'openbar', 'dutyRow', 'dutyRail', 'undoBar', 'opsToast', 'lostbar', 'inbar'].map(i => D.getElementById(i)).filter(Boolean); }
function cands(P) {
  const out = [];
  scope(P).forEach(r => r.querySelectorAll('button, [data-room], [data-open], summary').forEach(e => {
    if (e.hasAttribute('disabled') || NO.test(e.id)) return; let w = 0, key = ''; const A = e.attributes;
    for (let i = 0; i < A.length; i++) { const n = A[i].name; if (n.slice(0, 5) !== 'data-') continue; if (NOA.test(n)) return; for (const [x, re, rv] of W) if (x > w && re.test(n) && rv.test(A[i].value)) { w = x; key = n.slice(5) + '=' + (n === 'data-svc' || n === 'data-act' || n === 'data-desk' || n === 'data-warn' || n === 'data-duty' || n === 'data-cm' ? A[i].value : ''); } }
    if (!w) { if (e.id === 'dlgX') { w = 0.5; key = '#dlgX'; } else if (e.id) { w = 0.4; key = '#' + e.id; } else if (e.getAttribute('type') === 'submit' || !e.hasAttribute('type')) { w = e.tagName === 'SUMMARY' ? 0.05 : 0.6; key = 'submit'; } else { w = 0.08; key = [...A].filter(a => /^data-/.test(a.name)).map(a => a.name.slice(5)).join('+') || (e.className || '').split(' ')[0]; } }
    if (!vis(e)) return; out.push({ e, w, key });
  }));
  return out;
}
// 빠른 방식: 화면을 다 그리지 않고, 같은 함수가 만든 글에서 단추만 골라 붙인 뒤 누른다(누른 뒤 처리는 실제 코드 그대로). 옆 칸의 입력값이 필요한 단추는 뺀다
const FN = /^(req|late|prio|vipset|edit|close|send)$/, BT = /<button\b([^>]*)>([^<]*)/g, AT = /([\w-]+)(?:="([^"]*)")?/g;
function quick(P, w) {
  const A = P.A, st = A.st, D = P.document, u = P.user, simple = u.dept === 'FM' && !u.head || (u.dept === 'HK' && !u.head && !u.title); let h = '';
  try { if (simple) h = A.fsView(); else { const z = w.rand(); if (z < .62) { st.tab = 'svc'; h = A.svcView(); } else if (z < .8) { st.tab = 'work'; h = A.hubView ? A.hubView() : ''; } else { const r = w.pick(w.hotel.rooms); if (u.homeB && r.b !== u.homeB) return []; A.openRoom(r.b + '-' + r.no); return cands(P); } } } catch (e) { P.errors.push(e); return []; }
  const out = []; let m; BT.lastIndex = 0;
  while ((m = BT.exec(h))) { if (/\bdisabled\b/.test(m[1]) || !/data-/.test(m[1])) continue; const at = []; let a, best = 0, key = '', bad = false; AT.lastIndex = 0; while ((a = AT.exec(m[1]))) { at.push([a[1], a[2] || '']); const n = a[1], v = a[2] || ''; if (n.slice(0, 5) !== 'data-') continue; if (NOA.test(n) || (n === 'data-svc' && FN.test(v))) { bad = true; break; } for (const [x, re, rv] of W) if (x > best && re.test(n) && rv.test(v)) { best = x; key = n.slice(5) + '=' + (/^data-(svc|act|desk|warn|duty|cm)$/.test(n) ? v : ''); } }
    if (!bad && best >= 1 && !/^(form|type)$/.test('')) out.push({ at, w: best, key, txt: m[2] }); }
  return out;
}
function place(P, x) { if (x.e) return x; const D = P.document, v = D.getElementById('view'), b = D.createElement('button'); x.at.forEach(([k, z]) => b.setAttribute(k, z.replace(/&quot;/g, '"').replace(/&amp;/g, '&'))); b.setAttribute('type', 'button'); b.textContent = x.txt; v.replaceChildren ? v.replaceChildren(b) : (v.innerHTML = '', v.appendChild(b)); x.e = b; return x; }
const WORDS = ['에어컨 소리', '변기 막힘', '수건 부족', '전등 깜빡임', '문 열림', '청소 확인'];
function fill(P, w, box) { // 누르기 전에 빈칸을 채운다
  if (!box) return; const R = w.rand; box.querySelectorAll('input, textarea, select').forEach(i => { if (!vis(i) || i.hasAttribute('disabled')) return; const t = i.getAttribute('type') || 'text';
    if (i.tagName === 'SELECT') { const O = [...i.querySelectorAll('option')]; if (O.length > 1 && (!i.value || R() < 0.3)) { const o = O[1 + Math.floor(R() * (O.length - 1))]; i.value = o.getAttribute('value') === null ? o.textContent : o.getAttribute('value'); } return; }
    if (t === 'checkbox' || t === 'radio') { if (R() < 0.25) { if (t === 'radio') [...box.querySelectorAll(`input[name="${i.getAttribute('name')}"]`)].forEach(x => { x.checked = false; }); i.checked = t === 'radio' ? true : !i.checked; } return; }
    if (i.value && R() < 0.8) return; if (t === 'time') i.value = String(11 + Math.floor(R() * 10)).padStart(2, '0') + ':' + w.pick(['00', '30', '15']); else if (t === 'date') i.value = w.today(); else if (t === 'number') i.value = String(1 + Math.floor(R() * 4));
    else if (/No$|Room|room/.test(i.id)) i.value = w.pick(w.hotel.rooms).no; else if (/^d[iq]\w*|qty|cnt|^s[bs]-/i.test(i.id)) i.value = R() < 0.5 ? String(Math.floor(R() * 5)) : i.value; else i.value = w.pick(WORDS); });
}
async function click(P, w, e) {
  const btn = e.tagName === 'BUTTON', f = btn && (e.getAttribute('type') || 'submit') === 'submit' ? e.closest('form') : null;
  e.dispatchEvent({ type: 'pointerdown', bubbles: true }); if (typeof e.focus === 'function') e.focus();
  e.dispatchEvent({ type: 'click', bubbles: true });
  if (e.tagName === 'SUMMARY' && e.parentNode) e.parentNode.hasAttribute('open') ? e.parentNode.removeAttribute('open') : e.parentNode.setAttribute('open', '');
  if (f && f.isConnected !== false) { const bad = [...f.querySelectorAll('[required]')].find(i => !i.value); if (!bad) f.dispatchEvent({ type: 'submit', bubbles: true }); }
}
module.exports = { quick, place, cands, click, fill, vis, scope };
