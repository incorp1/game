// ZIP STORE: формируем Blob из частей, без второго буфера на размер всего архива.
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});
export async function archive(files:Record<string,string[]>){
  const body:BlobPart[]=[],index:BlobPart[]=[],encoder=new TextEncoder();
  let offset=0,indexSize=0,yieldAt=performance.now();
  for(const [name,lines] of Object.entries(files)){
    const parts:BlobPart[]=[];let crc=-1,size=0;
    for(let i=0;i<lines.length;i+=32){
      const bytes=encoder.encode(lines.slice(i,i+32).join('\n')+'\n');
      for(let j=0;j<bytes.length;j++)crc=crcTable[(crc^bytes[j])&255]^(crc>>>8);
      size+=bytes.length;parts.push(bytes);
      if(performance.now()-yieldAt>16){await new Promise(r=>setTimeout(r,0));yieldAt=performance.now();}
    }
    const filename=encoder.encode(name);
    const header=new DataView(new ArrayBuffer(30));
    header.setUint32(0,0x04034b50,true);header.setUint16(4,20,true);header.setUint16(12,33,true);
    header.setUint32(14,~crc,true);header.setUint32(18,size,true);header.setUint32(22,size,true);header.setUint16(26,filename.length,true);
    const entry=new DataView(new ArrayBuffer(46));entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true);
    new Uint8Array(entry.buffer,6,26).set(new Uint8Array(header.buffer,4));entry.setUint32(42,offset,true);
    body.push(header.buffer,filename,...parts);index.push(entry.buffer,filename);
    offset+=30+filename.length+size;indexSize+=46+filename.length;
  }
  const end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,index.length/2,true);end.setUint16(10,index.length/2,true);end.setUint32(12,indexSize,true);end.setUint32(16,offset,true);
  return new Blob([...body,...index,end.buffer],{type:'application/zip'});
}
