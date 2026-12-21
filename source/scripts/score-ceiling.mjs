// Пересчёт шкалы после правок баланса: node scripts/score-ceiling.mjs
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
const out=mkdtempSync(join(tmpdir(),'power-'));
const require=createRequire(import.meta.url);
try {
  execFileSync(process.execPath,['node_modules/typescript/bin/tsc','src/game/gear-score.ts','--module','commonjs','--target','ES2022','--skipLibCheck','--outDir',out]);
  const load=name=>require(join(out,name+'.js'));
  const m=load('model'), h=load('heroes'), r=load('relics'), {gearScore}=load('gear-score');
  const p=m.newProfile();
  p.maxHorizon=m.MAX_OPEN_HORIZON;
  p.cosmetics=m.SKINS.map(s=>s.id);
  for(const key of m.TALENT_IDS) p.attr[key]=m.TALENTS[key].max;
  p.heroArchive={entries:Object.fromEntries(h.HERO_IDS.map(id=>[id,{...h.maxHeroBuild(id),open:true,shards:0,xp:9999}]))};
  p.relics=Object.fromEntries(r.RELICS.map(x=>[x.id,{level:30,stars:r.RELIC_RARITIES[x.tier].stars,shards:0,trialStart:0}]));
  p.stats.kills=p.stats.bossKills=1000000;
  p.gearProgress=Object.fromEntries(m.BASES.map(b=>[b.id,{level:m.GEAR_UPGRADES.length,xp:10900}]));
  const slots=m.EQUIP_SLOTS;
  const options=slots.map(slot=>m.BASES.filter(b=>b.slot===m.slotKind(slot)).flatMap(b=>m.SLOT_PROPS[b.slot].map((_,i)=>({id:slot,base:b.id,q:15,props:m.SLOT_PROPS[b.slot].filter((_,j)=>j!==i)}))));
  p.equip=Object.fromEntries(slots.map(slot=>[slot,slot]));
  let peak=0,best;
  // Несколько начальных комплектов, прямой и обратный порядок оптимизации.
  for(let seed=0;seed<12;seed++) {
    p.items=options.map((pool,i)=>pool[(seed*7+i*13)%pool.length]);
    for(let round=0;round<8;round++) {
      const before=gearScore(p);
      let high=0, chosen;
      for(const id of h.HERO_IDS) for(const spec of ['power','tempo']) {
        p.activeHero=id; p.heroArchive.entries[id].spec=spec;
        const score=gearScore(p);
        if(score>high){high=score;chosen={id,spec}}
      }
      p.activeHero=chosen.id; p.heroArchive.entries[chosen.id].spec=chosen.spec;
      for(let j=0;j<slots.length;j++) {
        const i=seed%2?j:slots.length-j-1;
        let pick=p.items[i];
        for(const option of options[i]) {
          p.items[i]=option; const score=gearScore(p);
          if(score>high){high=score;pick=option}
        }
        p.items[i]=pick;
      }
      if(high>peak){peak=high;best={...chosen,items:[...p.items]}}
      if(high===before)break;
    }
  }
  console.log(peak,JSON.stringify(best));
} finally {rmSync(out,{recursive:true,force:true})}
