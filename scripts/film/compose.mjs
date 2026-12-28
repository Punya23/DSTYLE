// comp.mjs env.png cut.png rect.json out.(png|jpg) [gain r,g,b] [gamma] [wrap]
import sharp from 'sharp';import fs from 'fs';
const [env,cut,rj,out,gain='1,1,1',bright='1']=process.argv.slice(2);const m=await sharp(env).metadata();const r=JSON.parse(fs.readFileSync(rj));
const x=Math.round(r[0]*m.width),y=Math.round(r[1]*m.height),w=Math.round((r[2]-r[0])*m.width),h=Math.round((r[3]-r[1])*m.height);
const g=gain.split(',').map(v=>v*bright);
let c=await sharp(cut).resize(w,h,{fit:'fill',kernel:'lanczos3'}).ensureAlpha().linear([...g,1],[0,0,0,0]).png().toBuffer();
// clip to the frame
const l=Math.max(0,-x),t=Math.max(0,-y),cw=Math.min(w-l,m.width-Math.max(0,x)),ch=Math.min(h-t,m.height-Math.max(0,y));
c=await sharp(c).extract({left:l,top:t,width:cw,height:ch}).toBuffer();
const pipe=sharp(env).composite([{input:c,left:Math.max(0,x),top:Math.max(0,y)}]);
await (out.endsWith('.jpg')?pipe.jpeg({quality:92,chromaSubsampling:'4:4:4'}):pipe.png()).toFile(out);
