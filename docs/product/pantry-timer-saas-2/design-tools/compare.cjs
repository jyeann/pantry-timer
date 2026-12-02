const { chromium } = require('playwright'); const path=require('path');
(async()=>{ const b=await chromium.launch(); const S=path.join(__dirname,'..','screens','round2');
 const p=await b.newPage({viewport:{width:1280,height:1024}});
 for (const f of ['look-a-sign-up','look-b-sign-up','look-c-sign-up','look-a-household-list']) { await p.goto('file://'+S+'/'+f+'.html'); await p.screenshot({path:path.join(S,'checks',f+'-1280.png')}); }
 await b.close(); })();
