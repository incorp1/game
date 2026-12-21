import {useEffect,useState} from 'react';
import {clear,enabled,fault,markExport,size,toggle} from './history';
import {restart} from './ledger';
import {report} from './report';

export default function JournalPanel(){
 const [on,setOn]=useState(enabled),[period,setPeriod]=useState('new'),[busy,setBusy]=useState(false);
 const [label,setLabel]=useState(''),[message,setMessage]=useState('');
 const refresh=()=>size().then(s=>setLabel(s.all<1024*1024?`${Math.ceil(s.all/1024)} КБ`:`${(s.all/1048576).toFixed(1)} МБ`)).catch(()=>setMessage('Хранилище недоступно'));
 useEffect(()=>{void refresh()},[]);
 async function run(remove=false){
   if(remove&&!confirm('Удалить журнал с устройства? Игровой прогресс сохранится.'))return;
   setBusy(true);setMessage('');
   try{
     if(remove){await clear();restart();setMessage('История очищена');}
     else{
       const {blob,key,omitted}=await report(period);
       const a=document.createElement('a');a.download=`mayaki-analysis-${new Date().toISOString().slice(0,10)}.zip`;a.href=URL.createObjectURL(blob);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
       if(period!=='last')await markExport(key);
       setMessage(omitted?'Архив до 70 МБ готов. Часть старых подробностей не вошла. История на устройстве сохранена.':'Архив подготовлен. История сохранена.');
     }
     await refresh();
   }catch(e){setMessage(e instanceof Error&&(e.message.startsWith('За этот')||e.message.startsWith('Сводки'))?e.message:'Не удалось обработать журнал. Проверь свободное место.');}
   finally{setBusy(false);}
 }
 return <div className="grid gap-2 text-[13px]">
   <label className="flex min-h-11 items-center justify-between">Записывать на устройстве · {label}<input type="checkbox" checked={on} disabled={busy} onChange={()=>{try{toggle(!on);setOn(!on);restart();void refresh()}catch{setMessage('Не удалось изменить настройку')}}}/></label>
   <select aria-label="Период журнала" disabled={busy} className="min-h-11 w-full rounded-md border border-[#41434a] bg-[#27232b] px-2 text-base text-[#ece6da]" value={period} onChange={e=>{setMessage('');setPeriod(e.target.value)}}><option value="new">С прошлого экспорта</option><option value="last">Последние 10 попыток</option><option value="all">Вся история</option></select>
   <button className="btn-primary min-h-11" disabled={busy} onClick={()=>void run()}>{busy?'Обработка…':'Экспорт для анализа'}</button>
   <p className="text-xs text-[#c3bdb3]">Бои, сборки и ресурсы в ZIP до 70 МБ. Данные не отправляются автоматически.</p>
   {fault&&<p role="alert">Часть записей не сохранена.</p>}
   {message&&<p role="status">{message}</p>}
   <button className="min-h-11 text-[#ffa38c]" disabled={busy} onClick={()=>void run(true)}>Очистить журнал</button>
 </div>;
}
