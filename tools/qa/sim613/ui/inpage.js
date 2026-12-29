// 화면 안에서 도는 살피기 도구(window.__sim). 앱 코드는 건드리지 않는다.
(() => {
  const S = window.__sim = { typed: [], els: [] };
  S.clk = null; addEventListener('pointerdown', e => { S.clk = { el: e.target, sig: '', n: 0 }; try { S.clk.sig = sig(e.target.closest('button,a,select,summary,label,input,textarea,td') || e.target); } catch (x) {} }, true); addEventListener('click', () => { if (S.clk) S.clk.n++; }, true);
  S.clkLost = () => { const c = S.clk; S.clk = null; return c && !c.n && !c.el.isConnected ? c.sig : null; };
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const c = getComputedStyle(e); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && !e.closest('[hidden],[inert]'); };
  const top = () => { const d = [...document.querySelectorAll('dialog[open]')].filter(x => { try { return x.matches(':modal'); } catch (e) { return true; } }); return d[d.length - 1] || document; };
  const label = e => norm(e.innerText || e.getAttribute('aria-label') || e.title || e.placeholder || e.value || '').slice(0, 60);
  const masks = s => s.replace(/\d+/g, '#');
  const sig = e => { const da = [...e.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-noi18n').map(a => a.name + (/^(data-tab|data-duty|data-svc|data-act|data-a)$/.test(a.name) ? '=' + a.value : '')).sort().join(','); return e.tagName.toLowerCase() + (e.id ? '#' + masks(e.id) : '') + (da ? '[' + da + ']' : '') + (!e.id && !da ? '.' + String(e.className && e.className.baseVal === undefined ? e.className : '').split(/\s+/).slice(0, 2).join('.') : '') + '|' + masks(label(e)).slice(0, 24); };
  S.ctx = () => { const t = top(), g = document.getElementById('gate'), h = t !== document ? norm((t.querySelector('h1,h2,h3,.dh') || t).innerText).slice(0, 40) : ''; const a = document.querySelector('#rail [aria-current], #side [aria-current], [data-tab].on, [data-tab][aria-current]'); const v = document.querySelector('#view h1, #view h2'); return (g && !g.hidden && g.innerHTML ? 'GATE ' : '') + location.pathname.replace(/^\//, '') + (a ? '·' + (a.dataset.tab || '') : '') + (v ? '·' + masks(norm(v.innerText)).slice(0, 20) : '') + (h ? ' » ' + masks(h) : '') + (document.querySelector('.sp') ? '·sp' : ''); };
  // 지금 화면 위에 떠 있는 큰 판(직원 창 · 의견 · 서랍 · 떠 있는 채팅): 그 판 안의 것을 먼저 고른다
  const fixedOf = e => { for (let p = e; p && p !== document.body && p !== document.documentElement; p = p.parentElement) if (/fixed|absolute/.test(getComputedStyle(p).position)) { const r = p.getBoundingClientRect(); if (getComputedStyle(p).position === 'fixed' && r.width * r.height > innerWidth * innerHeight * .12) return p; } return null; };
  const panel = () => { const n = {}; let best = null; for (const [a, b] of [[.5, .5], [.85, .5], [.12, .5], [.5, .8], [.85, .85]]) { const h = document.elementFromPoint(innerWidth * a, innerHeight * b), p = h && fixedOf(h); if (p && !/rail|topbar/.test(p.id)) best = p; } return best; };
  S.scan = () => {
    const root = top(), out = [], pn = root === document ? panel() : null; S.els = [];
    const L = root.querySelectorAll('button, a[href], [role=button], [role=tab], summary, input, textarea, select, [data-tab], [data-open], [data-room], tr[data-ctrow] td');
    const sosb = root !== document ? [] : [];
    for (const e of L) {
      if (e.disabled || e.getAttribute('aria-disabled') === 'true' || !vis(e)) continue;
      const t = e.tagName; let k = 'btn';
      if (t === 'TEXTAREA' || (t === 'INPUT' && !/^(checkbox|radio|file|button|submit|range|color|hidden)$/.test(e.type))) { if (e.readOnly) continue; k = 'text'; }
      else if (t === 'SELECT') k = 'select'; else if (t === 'INPUT' && e.type === 'file') k = 'file'; else if (t === 'INPUT') k = 'check';
      S.els.push(e); out.push({ i: S.els.length - 1, k, sig: sig(e), t: label(e), ty: e.type || '', p: pn ? (pn.contains(e) ? 1 : -1) : 0 });
    }
    return out;
  };
  const desc = e => e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal === undefined ? e.className : '').split(/\s+/).slice(0, 3).join('.') : '없음';
  S.prep = i => {
    const e = S.els[i]; if (!e || !e.isConnected) return null; let r = e.getBoundingClientRect(); const H = innerHeight, WW = innerWidth;
    const inV = r.top >= 0 && r.bottom <= H && r.left >= 0 && r.right <= WW; let moved = false;
    const hitAt = (x, y) => { const h = document.elementFromPoint(x, y); return h && (h === e || e.contains(h) || h.contains(e) || (h.closest('label') && h.closest('label').contains(e))) ? null : h || 'out'; };
    const cx = () => Math.min(Math.max(r.left + r.width / 2, 1), WW - 2), cy = () => Math.min(Math.max(r.top + r.height / 2, 1), H - 2);
    let h = hitAt(cx(), cy());
    if (!inV || h) { e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); r = e.getBoundingClientRect(); moved = true; h = hitAt(cx(), cy()); }
    if (h) { for (const [a, b] of [[.15, .5], [.85, .5], [.5, .15], [.5, .85], [.1, .1], [.9, .9]]) { const x = r.left + r.width * a, y = r.top + r.height * b; if (!hitAt(x, y)) return { x, y, part: desc(h === 'out' ? null : h), sig: sig(e), t: label(e) }; }
      return { cover: h === 'out' ? '화면 밖 ' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ' / ' + WW + 'x' + H : desc(h), sos: h !== 'out' && !!h.closest('#sosbar'), over: h !== 'out' && !!fixedOf(h) && !fixedOf(h).contains(e), rect: [r.left, r.top, r.right, r.bottom].map(Math.round), sig: sig(e), t: label(e) }; }
    return { x: cx(), y: cy(), sig: sig(e), t: label(e) };
  };
  const key = e => (e.id ? '#' + e.id : e.name ? 'name=' + e.name : [...e.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${a.value}"]`).join('') || (e.placeholder ? 'ph=' + e.placeholder : ''));
  const find = k => { if (!k) return null; try { return k[0] === '#' ? document.getElementById(k.slice(1)) : k.startsWith('name=') ? document.querySelector(`[name="${k.slice(5)}"]`) : k.startsWith('ph=') ? [...document.querySelectorAll('input,textarea')].find(e => e.placeholder === k.slice(3)) : document.querySelector(k); } catch (e) { return null; } };
  S.noteTyped = () => { const e = document.activeElement; if (!e || !/^(INPUT|TEXTAREA)$/.test(e.tagName)) return null; const k = key(e); const o = { k, v: e.value, ctx: S.ctx() }; S.typed = S.typed.filter(x => x.k !== k); if (e.value) S.typed.push(o); return o; };
  S.checkTyped = () => { const c = S.ctx(), out = []; S.typed = S.typed.filter(o => { if (!o.k) return false; if (o.ctx !== c) return true; const e = find(o.k); if (e && e.value === o.v) return true; out.push({ k: o.k, was: o.v.slice(0, 60), now: e ? e.value.slice(0, 60) : null }); return false; }); return out; };
  S.dropTyped = () => { S.typed = []; };
  S.toast = () => { const t = document.getElementById('opsToast'); return t && /\bon\b/.test(t.className) && t.innerText.trim() ? { c: t.className.replace('opstoast', '').trim(), t: norm(t.innerText).slice(0, 160) } : null; };
  S.post = () => { const g = document.getElementById('gate'), d = top(); return { cl: S.clkLost(), ctx: S.ctx(), toast: S.toast(), lost: S.checkTyped(), path: location.pathname, gate: !!(g && !g.hidden && g.innerHTML), dlg: d !== document, errTxt: norm([...document.querySelectorAll('.err,.msg,[role=alert],.hot,.warn')].filter(vis).map(e => e.innerText).join(' ')).slice(0, 400) }; };
  S.nums = () => { const m = {}, o = []; for (const e of top().querySelectorAll('button, [role=tab], h1, h2, h3, a')) { if (!vis(e)) continue; const t = norm(e.innerText), x = /^([^\d]{2,22}?)\s*(\d+)(?:건|실|명)?$/.exec(t); if (!x) continue; const k = x[1].trim(); if (/^(본관|신관|층|Main|New wing|시|분|F)$/.test(k)) continue; (m[k] = m[k] || []).push([+x[2], sig(e).slice(0, 60)]); } for (const k in m) if (new Set(m[k].map(y => y[0])).size > 1) o.push({ k, v: m[k] }); return o; };
  S.pii = names => { const t = document.body.innerText; const o = []; names.forEach(n => { if (t.includes(n)) o.push(n); }); const m = t.match(/0100000\d{4}|\bT9\d{5}\b/); if (m) o.push(m[0]); return o; };
  S.layout = (mobile, en) => {
    const o = { hs: null, clip: [], small: [], ko: [], out: [] }, W = innerWidth, de = document.documentElement, root = top();
    if (de.scrollWidth > W + 1 && root === document) { let w = null; for (const e of document.body.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.right > W + 1 && r.width > 0 && vis(e)) { w = e; } } o.hs = de.scrollWidth + '>' + W + ' ' + desc(w); }
    if (root !== document && root.scrollWidth > root.clientWidth + 1) o.hs = 'dialog ' + root.scrollWidth + '>' + root.clientWidth;
    const scr = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
    for (const e of root.querySelectorAll('button, a, td, th, label, b, span, p, h1, h2, h3, h4, li, div')) {
      if (!vis(e)) continue; const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); const c = getComputedStyle(e), r = e.getBoundingClientRect();
      if (own && /(hidden|clip)/.test(c.overflowX + c.overflowY) && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 3) && e.clientWidth > 0 && !c.webkitLineClamp.match(/\d/)) o.clip.push((c.textOverflow === 'ellipsis' ? '…' : '잘림') + ' ' + desc(e) + ' "' + label(e).slice(0, 40) + '" ' + e.scrollWidth + 'x' + e.scrollHeight + '/' + e.clientWidth + 'x' + e.clientHeight);
      if (own && r.right > W + 2 && r.left < W && !scr(e) && !e.closest('#side')) o.out.push(desc(e) + ' "' + label(e).slice(0, 30) + '" right ' + Math.round(r.right));
    }
    if (mobile) for (const e of root.querySelectorAll('button, [role=button], select, a.btn')) { if (!vis(e) || e.disabled) continue; const r = e.getBoundingClientRect(); if (r.height < 43 || r.width < 32) { const p = r.top + r.height / 2 > 0 && r.bottom < innerHeight; if (p) { const x = r.left + r.width / 2; let up = r.top, dn = r.bottom; while (up > r.top - 24) { const h = document.elementFromPoint(x, up - 1); if (h && (h === e || e.contains(h))) up--; else break; } while (dn < r.bottom + 24) { const h = document.elementFromPoint(x, dn + 1); if (h && (h === e || e.contains(h))) dn++; else break; } if (dn - up >= 43) continue; } o.small.push(sig(e).slice(0, 70) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } }
    if (en) { const tw = document.createTreeWalker(root === document ? document.body : root, NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { const t = n.textContent.trim(); if (/[가-힣]/.test(t) && n.parentElement && !n.parentElement.closest('script,style,[data-noi18n],textarea,option') && vis(n.parentElement)) o.ko.push(t.slice(0, 80) + '  @' + desc(n.parentElement)); } root.querySelectorAll('[placeholder],[aria-label]').forEach(e => { if (!vis(e)) return; ['placeholder', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v && /[가-힣]/.test(v) && !e.closest('[data-noi18n]')) o.ko.push('(' + a + ') ' + v.slice(0, 80) + '  @' + desc(e)); }); }); }
    ['clip', 'small', 'ko', 'out'].forEach(k => { o[k] = [...new Set(o[k])].slice(0, 40); }); return o;
  };
})();
