cd $(dirname $0)/..; python3 en/gen.py
sed -i "s/{ fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }/{ fo: 'Front', hk: 'Housekeeping', fm: 'Engineering', mg: 'Management' }/" en/*.js
sed -i "s/const full=(p,n)=>p.screenshot({path:BK+'_'+n+sx+'.png'})/const full=async(p,n)=>{console.log('KO',n,JSON.stringify(await p.evaluate(()=>window.__ko(document.querySelector('dialog[open]')?'dialog[open]':''))));await p.screenshot({path:BK+'_'+n+'.png'})}/" en/h1.js
sed -i "s/console.log('SHOT',name,/console.log('KO',name,JSON.stringify(await p.evaluate(e=>window.__ko(e.startsWith('t=')?'':e),els[0])));console.log('SHOT',name,/" en/h1.js en/pcl.js
sed -i "s#'/../bk/'#'/../bken/'#" en/*.js
sed -i "s#/인스펙 완료/#/인스펙 완료|Inspection done|ready/#g; s#다시 청소\$@@#(다시 청소|Clean again|Redo.*)\$@@#g; s#체크 보기/#체크 보기|View checks/#g" en/h1.js
python3 - <<'P'
s=open('en/pcl.js',encoding='utf-8').read()
s=s.replace("job('hmback'","""job('hmchat',async()=>{const p=await hk({title:'하우스맨'},true);await go(p,'center');await p.waitForTimeout(700);await shut(p);
 await p.evaluate(()=>{const e=document.querySelector('[data-duty="start"]');e&&e.click()});await p.waitForTimeout(800);await shut(p);await LOOK(p);await p.fill('#chatIn','Main 1006 shower is leaking');await p.waitForTimeout(600);await p.screenshot({path:BK+'_hmtype.png'});
 await p.click('#chatSend');await p.waitForTimeout(4000);await LOOK(p);await p.evaluate(()=>{const t=document.getElementById('opsToast');if(t)t.style.visibility='hidden'});console.log('MSG',await T(p,LAST,400));await p.screenshot({path:BK+'_hmsent.png'});await snap(p,'hmmsg',[LAST],{pad:4});});
job('hmback'""",1)
open('en/pcl.js','w',encoding='utf-8').write(s)
P
sed -i "s#/^초/.test(n.nodeValue))n.nodeValue='분'+n.nodeValue.slice(1)#/^(초| ?s)\\\\b|^초/.test(n.nodeValue))n.nodeValue=' min'#" en/h1.js
sed -i "s#scratchpad/wt/js/i18n.js#scratchpad/wt-i18n/js/i18n.js#" en/m2.js
