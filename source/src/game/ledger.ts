import {enabled,write,flush} from './history';
import {active} from './telemetry';
import {heroStats,type Profile} from './model';
import {gearScore} from './gear-score';

const fields=['activeHero','heroArchive','heroMastery','level','xp','mastery','light','attr','legendaryChestMisses','heroTickets','heroDrops','gearProgress','coins','specialStones','equipmentMisses','forgeEssence','forgeMarks','maxHorizon','equip','routeClears','relicChestStreak','relics','keeperChest','cosmetics','stats','beaconSteps'] as const;
const funds=['coins','xp','mastery','light','specialStones','heroTickets','forgeMarks','forgeEssence'] as const;
type State=Record<string,unknown>;
import {action,extra,reason} from './operation';
export {reason};
let previous:State={},build='',profile:Profile|undefined;
export function resetLedger(){previous={};build='';reason('');}
export function snapshot(p:Profile,source=''){
  profile=p;
  if(!enabled||typeof indexedDB==='undefined')return '';
  try{
    const current:State={};
    for(const k of fields)current[k]=p[k]??null;
    current.items=Object.fromEntries(p.items.map(item=>[item.id,item]));
    const changes:State={};
    for(const [key,value] of Object.entries(current)){
      const old=previous[key];
      if(JSON.stringify(old)===JSON.stringify(value))continue;
      if(value&&old&&typeof value==='object'&&typeof old==='object'&&!Array.isArray(value)){
        const a=old as State,b=value as State;
        for(const sub of new Set([...Object.keys(a),...Object.keys(b)]))if(JSON.stringify(a[sub])!==JSON.stringify(b[sub]))changes[key+'.'+sub]=[a[sub],b[sub]];
      }else changes[key]=[old,value];
    }
    if(!Object.keys(changes).length)return build;
    const stats=heroStats(p),gs=gearScore(p,stats);
    const balance=Object.fromEntries(funds.map(k=>[k,p[k]??0]));
    const delta=Object.fromEntries(funds.map(k=>[k,(p[k]??0)-Number(previous[k]??0)]));
    const next=JSON.stringify([p.activeHero,p.equip,p.items.filter(i=>Object.values(p.equip).includes(i.id)),p.attr,p.relics,p.heroMastery,p.heroArchive,p.gearProgress,p.maxHorizon,p.level]);
    if(!build||next!==previous.signature){
      build=Date.now().toString(36)+'-'+performance.now().toString(36);
      write(active(),'build',{build,gs,stats,hero:p.activeHero,level:p.level,heroes:p.heroMastery,archive:p.heroArchive,talents:p.attr,relics:p.relics,equip:p.equip,items:p.items.filter(i=>Object.values(p.equip).includes(i.id)),gear:p.gearProgress,floor:p.maxHorizon});
    }
    const initial=!previous.signature;
    write(active(),'ledger',{build,gs,source:initial?'baseline':action||source||Object.keys(changes).join(','),extra,balance,delta:initial?{}:delta,changes});
    previous=JSON.parse(JSON.stringify(current));previous.signature=next;void flush();
  }catch { /* Ошибка аналитики не влияет на сохранение. */ }
  finally{reason('');}
  return build;
}
export function restart(){resetLedger();if(profile)snapshot(profile);}
