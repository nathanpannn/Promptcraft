/* Optional Windows build step. Uses sharp to rasterize our vector logo. */
const sharp = require('sharp');
const fs = require('node:fs');
(async()=>{
  const sizes=[16,24,32,48,64,128,256];
  const images=await Promise.all(sizes.map(size=>sharp('public/mark.svg',{density:600}).resize(size,size).png().toBuffer()));
  const header=Buffer.alloc(6+16*images.length);
  header.writeUInt16LE(1,2);
  header.writeUInt16LE(images.length,4);
  let offset=header.length;
  images.forEach((img,i)=>{
    const k=6+16*i;
    header[k]=header[k+1]=sizes[i] % 256;
    header.writeUInt16LE(1,k+4);
    header.writeUInt16LE(32,k+6);
    header.writeUInt32LE(img.length,k+8);
    header.writeUInt32LE(offset,k+12);
    offset+=img.length;
  });
  fs.writeFileSync('Promptcraft.ico',Buffer.concat([header,...images]));
})();
