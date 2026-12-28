(()=>{try{localStorage.setItem('opsFrameUi:lang','en')}catch(e){}
const d=Object.getOwnPropertyDescriptor(Node.prototype,'nodeValue'),W=new WeakMap(),K=/[가-힣]/;
Object.defineProperty(Node.prototype,'nodeValue',{configurable:true,get:d.get,set(v){if(this.nodeType===3){const o=d.get.call(this);if(document.documentElement.lang==='en'&&K.test(o)&&v!==o){W.set(this,W.get(this)||o)}else W.delete(this)}d.set.call(this,v)}});
Object.defineProperty(Node.prototype,'KT',{configurable:true,get(){if(this.nodeType===3)return W.get(this)||d.get.call(this);let s='';const w=document.createTreeWalker(this,4);let n;while(n=w.nextNode())s+=W.get(n)||d.get.call(n);return s}});
// 남은 한국어 글자 목록(보이는 것만)
window.__ko=r=>{const S=new Set();const w=document.createTreeWalker(document.querySelector(r||'body')||document.body,4);let n;while(n=w.nextNode()){const p=n.parentElement;if(p&&K.test(n.data)&&!/^(SCRIPT|STYLE)$/.test(p.nodeName)&&p.getClientRects().length)S.add((p.closest('[data-noi18n]')?'[no] ':'')+(W.get(n)||n.data).trim()+(W.get(n)?'  => '+n.data.trim():''))}for(const e of document.querySelectorAll('[placeholder]'))if(K.test(e.placeholder)&&e.getClientRects().length)S.add('(ph) '+e.placeholder);return [...S]};
})();
