import bwipjs from 'bwip-js'; import fs from 'node:fs';
const codes={ean13:['5449000000996','ean13'],upca:['737628064502','upca'],ean8:['96385074','ean8']};
for (const [k,[t,b]] of Object.entries(codes)) fs.writeFileSync(`site/${k}.png`, await bwipjs.toBuffer({bcid:b,text:t,scale:3,height:12,includetext:true,backgroundcolor:'ffffff',paddingwidth:10,paddingheight:10}));
fs.writeFileSync('site/qr.png', await bwipjs.toBuffer({bcid:'qrcode',text:'https://example.com',scale:4,backgroundcolor:'ffffff'}));
