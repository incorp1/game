// Строки истории неизменяемы. Вытесняются только пакеты подробной телеметрии.
export interface Row { key?:number; at:number; run:string; kind:string; data:string; bytes:number; tier:number }
export const limit=70_000_000;
const encoder=new TextEncoder();
let db:Promise<IDBDatabase> | undefined;
function open(){
  return db ??= new Promise((resolve,reject)=>{
    const req=indexedDB.open('mayaki-analysis',1);
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('history',{keyPath:'key',autoIncrement:true});
      store.createIndex('tier','tier');
      req.result.createObjectStore('meta');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=req.onblocked=()=>reject(new Error('Хранилище недоступно'));
  });
}
export let enabled=true;
export let fault=false;
try { enabled=localStorage.getItem('mayaki-record')!=='off'; } catch { enabled=false; }
export function toggle(value:boolean){
  localStorage.setItem('mayaki-record',value?'on':'off'); enabled=value;
}
let queue:Row[]=[];
let pending=Promise.resolve();
const done=(tx:IDBTransaction)=>new Promise<void>((resolve,reject)=>{
  tx.oncomplete=()=>resolve(); tx.onabort=()=>reject(tx.error);
});
export function write(run:string,kind:string,payload:unknown,tier=0){
  if(!enabled || typeof indexedDB==='undefined') return;
  try {
    const data=JSON.stringify(payload);
    queue.push({at:Date.now(),run,kind,data,tier,bytes:encoder.encode(data).length+100});
    if(queue.length>=64) void flush();
  }catch {fault=true;}
}
export function flush(){
  if(!queue.length) return pending;
  const batch=queue; queue=[];
  pending=pending.then(async()=>{
    const tx=(await open()).transaction(['history','meta'],'readwrite');
    const rows=tx.objectStore('history'),meta=tx.objectStore('meta');
    const get=meta.get('size');
    get.onsuccess=()=>{
      const size=get.result??{all:0,detail:0,removed:0};
      for(const r of batch){ rows.add(r);size.all+=r.bytes;if(r.tier)size.detail+=r.bytes; }
      if(size.detail<=limit){meta.put(size,'size');return;}
      // Индекс сначала возвращает траектории, затем события, внутри категории — старые первыми.
      const cursor=rows.index('tier').openCursor(IDBKeyRange.lowerBound(1));
      cursor.onsuccess=()=>{
        const c=cursor.result;
        if(!c || size.detail<=limit-262144){meta.put(size,'size');return;}
        size.detail-=c.value.bytes; size.all-=c.value.bytes;size.removed++;c.delete();c.continue();
      };
    };
    await done(tx);
  }).catch(()=>{fault=true;db=undefined;});
  return pending;
}
export async function size(){
  await flush();const tx=(await open()).transaction('meta');const s=tx.objectStore('meta').get('size');await done(tx);return s.result??{all:0,removed:0};
}
export async function clear(){
  await flush();const tx=(await open()).transaction(['history','meta'],'readwrite');tx.objectStore('history').clear();tx.objectStore('meta').clear();await done(tx);fault=false;
}
export async function history(){
  await flush();const tx=(await open()).transaction(['history','meta']);
  const all=tx.objectStore('history').getAll(), mark=tx.objectStore('meta').get('mark');await done(tx);
  return {rows:all.result as Row[],mark:Number(mark.result)||0};
}
export async function markExport(key:number){const tx=(await open()).transaction('meta','readwrite');tx.objectStore('meta').put(key,'mark');await done(tx);}
