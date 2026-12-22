import {history,size,type Row} from './history';
import {archive} from './archive';
import {fitDetails} from './export-limit';
import {limit} from './history';
const csv=(rows:object[])=>{
 const keys=Object.keys(rows[0]??{run:''});
 return ['\ufeff'+keys.join(';'),...rows.map(row=>keys.map(k=>'"'+String(Reflect.get(row,k)??'').replace(/"/g,'""')+'"').join(';'))];
};
function line(row:Row){return `{"key":${row.key},"at":${row.at},"run":${JSON.stringify(row.run)},"kind":"${row.kind}","data":${row.data}}`;}
const parse=(r:Row)=>JSON.parse(r.data);
const round=(v:number)=>Math.round(v*100)/100;
export async function report(period:string){
 const {rows,mark}=await history();
 const starts=rows.filter(r=>r.kind==='start'||r.kind==='resume');
 const recent=new Set(Array.from(new Set(starts.slice().reverse().map(r=>r.run))).slice(0,10));
 const from=period==='last'?starts.find(r=>recent.has(r.run))?.key??0:period==='new'?mark+1:0;
 const selected=rows.filter(r=>r.key!>=from);
 if(!selected.length)throw Error('За этот период пока нет записей.');
 const ids=period==='last'?recent:new Set(selected.map(r=>r.run).filter(Boolean));
 const context=rows.filter(r=>ids.has(r.run)||(!r.run&&r.key!>=from));
 const builds=new Set(context.filter(r=>['start','resume','ledger'].includes(r.kind)).map(r=>parse(r).build));
 const runs=new Map<string,{run:string;at:number;floor:number;mode:string;training:boolean;attempt:number;build:string;outcome:string;seconds:number;moving:number;decision:number;coins:number;light:number;gearXp:number;marks:number;stones:number;items:number}>();
 const rooms=new Map<string,{run:string;segment:string;room:number;seconds:number;moving:number;hpIn:number}>();
 const cards=new Map<string,{shown:number;chosen:number}>();
 const balance=new Map<string,{income:number;spent:number}>();
 const summary=['Колодец погасших маяков · Журнал походов',new Date().toISOString()];
 for(const r of context){
   if(r.tier||r.kind==='build')continue;
   const d=parse(r),key=[r.run,d.segment,d.room].join('/');
   if(r.kind==='start'||r.kind==='resume'){
     if(!runs.has(r.run))runs.set(r.run,{run:r.run,at:r.at,floor:d.horizon,mode:d.route,training:d.training,attempt:d.attempt,build:d.build,outcome:'open',seconds:0,moving:0,decision:0,coins:0,light:0,gearXp:0,marks:0,stones:0,items:0});
     runs.get(r.run)!.outcome='open';
   }
   const run=runs.get(r.run);
   if(r.kind==='ledger'){
     if(r.key!>=from && d.source!=='replaceProfile')for(const [name,n] of Object.entries<number>(d.delta)){
       const a=balance.get(name)??{income:0,spent:0};if(n>0)a.income+=n;else a.spent-=n;balance.set(name,a);
     }
     if(run&&d.source==='salvage')run.coins+=d.delta.coins;
     if(run&&d.source==='floor'){
       run.coins+=d.delta.coins;run.marks+=d.delta.forgeMarks;run.stones+=d.delta.specialStones;
       for(const [name,pair] of Object.entries<[{xp:number}|null,{xp:number}|null]>(d.changes)){
         if(name.startsWith('gearProgress.'))run.gearXp+=(pair[1]?.xp??0)-(pair[0]?.xp??0);
         if(name.startsWith('items.')&&!pair[0])run.items++;
       }
     }
   }
   if(!run)continue;
   if(r.kind==='win'&&d.reward)run.gearXp=d.reward.equipmentXp??run.gearXp;
   if(['win','death','suspended','exit','interrupted'].includes(r.kind))run.outcome=r.kind;
   if(r.kind==='visible'&&run.outcome==='interrupted')run.outcome='open';
   if(r.kind==='lightIncome')run.light+=d.gain+d.bonus;
   if(r.kind==='decisionTime')run.decision+=d.seconds;
   if(r.kind==='enter')rooms.set(key,{run:r.run,segment:d.segment,room:d.room,seconds:0,moving:0,hpIn:d.hp});
   if(r.kind==='room')rooms.set(key,{...rooms.get(key),...d,run:r.run});
   if(!run.training&&['offer','pick'].includes(r.kind))for(const id of r.kind==='offer'?(d.restored?[]:d.cards):[d.id]){
     const c=cards.get(id)??{shown:0,chosen:0};if(r.kind==='offer')c.shown++;else c.chosen++;cards.set(id,c);
   }
 }
 for(const room of rooms.values()){const a=runs.get(room.run)!;a.seconds+=room.seconds;a.moving+=room.moving;}
 const attempts=[...runs.values()];
 summary.push(`Попыток: ${attempts.length}, тренировок: ${attempts.filter(a=>a.training).length}.`,`Старых пакетов удалено по лимиту: ${(await size()).removed}.`,'','Этаж / режим · завершённые походы, включая поражения и выходы');
 const groups=new Map<string,typeof attempts>();
 for(const a of attempts){if(a.training||!['win','death','exit'].includes(a.outcome))continue;const k=a.floor+' / '+a.mode;const g=groups.get(k)??[];g.push(a);groups.set(k,g);}
 for(const [key,g] of groups){
   const sum=(field:'seconds'|'moving'|'coins'|'light'|'marks'|'gearXp'|'stones'|'items')=>g.reduce((s,a)=>s+a[field],0);
   const mins=sum('seconds')/60;
   summary.push(`${key}: побед ${g.filter(a=>a.outcome==='win').length}/${g.length}, ${round(mins)} мин.`);
   if(mins)summary.push(`Движение ${round(sum('moving')/mins*100/60)}%. За минуту: монеты ${round(sum('coins')/mins)}, свет ${round(sum('light')/mins)}, опыт вещей ${round(sum('gearXp')/mins)}, знаки ${round(sum('marks')/mins)}, камни ${round(sum('stones')/mins)}, вещи ${round(sum('items')/mins)}.`);
 }
 summary.push('','Изменения остатков за период (нетто по операциям; импорт исключён)');
 for(const [name,b] of balance)summary.push(`${name}: +${b.income} / −${b.spent}`);
 summary.push('','Карты: выбрано / предложено, без тренировок');for(const [name,c] of cards)summary.push(`${name}: ${c.chosen}/${c.shown}`);
 const files:Record<string,string[]>={'summary.txt':summary,'attempts.csv':csv(attempts),'rooms.csv':csv([...rooms.values()].filter(r=>'frames' in r)),
 'history.jsonl':context.filter(r=>!r.tier&&r.kind!=='build'&&r.kind!=='ledger').map(line),'events.jsonl':[],'builds.jsonl':rows.filter(r=>r.kind==='build'&&builds.has(parse(r).build)).map(line),'economy.jsonl':context.filter(r=>r.kind==='ledger').map(line),
 'format.txt':['Версия 1. Время at — миллисекунды UTC, t — секунды симуляции комнаты. segment меняется при загрузке. Ключ попытки run. Для пересекающих границу периода попыток приложена предыстория; удаляйте повторы по key. Начало периода: '+from,
 'open — исход неизвестен; suspended, interrupted — не поражения. room — накопительный срез, использовать последний по run/segment/room. hpIn и hp — вход и последнее измерение. covered — число измерений без прямой видимости ближайшего врага. frameMs — сумма времени кадров.',
 'ledger: balance — остатки, delta — чистые изменения, changes — пары до/после по ключам, null — нет значения. baseline не является доходом. pending — не начислено; floor — победа, salvage — сохранённые при гибели монеты. lightIncome и unlock дают валовые приход и расход света.',
 'paths 5 Гц: [t,x,y,hp,щит,ближайший,дистанция,укрытие,враги[id,x,y,состояние],снаряды[id,x,y],зоны[id,x,y]]. Координаты в клетках.',
 'events: [t,тип,...]. move: сектор из 16 (-1 стоп),x,y. warning: враг,приём,длительность,x,y. attack: враг,приём,x,y. threat: объект,враг,приём,источник,x,y,vx,vy,форма,таймер,радиус,метка. Идентификаторы в пределах сегмента.',
  'enemies: последний срез по комнате содержит время первой атаки и смерти, число атак и попаданий. longestBurst — максимум залпов без движения. arrow: id,x,y,vx,vy.','fire: цель. hit: цель,источник,до брони,после,снято HP,крит,стрела. hurt: источник,враг,объект,приём,до защиты,после,снято HP,щит,защита. stall: мс,враги,снаряды,эффекты. Старые пути и события могут быть удалены по лимиту 70 МБ. Для Корневика начиная с версии j2 атака учитывается при создании зоны, включая промахи.']};
 const omitted=await fitDetails(files,context,line);
 const blob=await archive(files);
 if(blob.size>limit)throw new Error('Сводки превышают 70 МБ. Выбери меньший период.');
 return {blob,omitted,key:rows[rows.length-1].key!};
}
