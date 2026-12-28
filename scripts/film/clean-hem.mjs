// strip the skirting board and floor left between the saree's hem folds
import sharp from 'sharp';
const f=process.argv[2];const {data,info}=await sharp(f).raw().toBuffer({resolveWithObject:true});let n=0;
for(let y=Math.round(info.height*.70);y<info.height;y++)for(let x=0;x<info.width;x++){const i=(y*info.width+x)*4;if(data[i+3]&&data[i+2]<data[i]+14){data[i+3]=0;n++}}
await sharp(data,{raw:info}).png().toFile(f.replace('.cut','.clean'));console.log(n);
