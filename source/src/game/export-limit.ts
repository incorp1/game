import {limit} from './history';
import type {Row} from './history';

// STORE: локальный заголовок 30 байт, центральный 46, имя дважды, конец ZIP 22.
// Каждая строка заканчивается LF, даже последняя. Считаем UTF-8, а не символы.
export async function fitDetails(files:Record<string,string[]>, rows:Row[], serialize:(row:Row)=>string){
  const encoder=new TextEncoder();
  let left=limit-22, lastYield=performance.now();
  async function measure(lines:string[]){
    for(let i=0;i<lines.length;i+=32){
      left-=encoder.encode(lines.slice(i,i+32).join('\n')+'\n').length;
      if(performance.now()-lastYield>16){await new Promise(r=>setTimeout(r,0));lastYield=performance.now();}
    }
  }
  for(const [file,lines] of Object.entries(files)){
    left-=76+2*encoder.encode(file).length;
    await measure(lines);
  }
  const detail=files['events.jsonl'];
  const notice='Лимит ZIP 70 МБ: часть старых подробностей не вошла. Сводки сохранены.';
  const reserve=encoder.encode(notice+'\n').length;
  if(left<0)throw new Error('Сводки превышают 70 МБ. Выбери меньший период.');
  const chosen=new Set<Row>();
  const count=rows.reduce((n,r)=>n+Number(!!r.tier),0);
  // Оставляем недавние события, затем траектории, восстанавливая исходный порядок.
  outer: for(const tier of [2,1]){
    for(let i=rows.length-1;i>=0;i--){
      const row=rows[i];if(row.tier!==tier)continue;
      const bytes=encoder.encode(serialize(row)).length+1;
      if(bytes>left-(chosen.size+1===count?0:reserve))break outer;
      left-=bytes;chosen.add(row);
      if(performance.now()-lastYield>16){await new Promise(r=>setTimeout(r,0));lastYield=performance.now();}
    }
  }
  for(const row of rows)if(chosen.has(row))detail.push(serialize(row));
  if(chosen.size<count){
    if(left<reserve)throw new Error('Сводки превышают 70 МБ. Выбери меньший период.');
    files['summary.txt'].push(notice);
  }
  return count-chosen.size;
}
