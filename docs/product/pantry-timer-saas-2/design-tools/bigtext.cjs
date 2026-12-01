const { chromium } = require('playwright'); const fs=require('fs'); const path=require('path');
const S=path.join(__dirname,'..','screens','round2'); let bad=0;
const SIZES={body:16,ui:14,caption:11,lead:22.368,'heading-1':52,'heading-2':44,'heading-3':30};
(async()=>{const b=await chromium.launch();
for(const f of fs.readdirSync(S).filter(x=>x.endsWith('.html'))) for(const w of [320,375,600,768]){
 const p=await b.newPage({viewport:{width:w,height:900}}); await p.goto('file://'+S+'/'+f);
 await p.addStyleTag({content:':root{'+Object.entries(SIZES).map(([k,v])=>`--text-${k}-size:${v*2}px`).join(';')+'}'});
 const o=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,small:[...document.querySelectorAll('input:not([type=checkbox])')].filter(e=>e.getBoundingClientRect().width<100).length}));
 if(o.sw>o.iw||o.small){bad++;console.log('FAIL',f,w,JSON.stringify(o));}
 await p.close();}
console.log('text-only 200% runs with sideways scroll or squeezed fields:',bad,'of 24'); await b.close();})();
