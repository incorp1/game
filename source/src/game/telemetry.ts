import {enabled,flush,write} from './history';

type Position={x:number;y:number};
type Unit=Position & {id:number;type:string;max:number;mod?:unknown;role?:unknown;aura?:boolean;st:string};
type Threat=Position & {owner?:Unit;src:string;vx?:number;vy?:number;t?:number;r?:number;kind?:string;label?:string};
const round=(n:number)=>Math.round(n*1000)/1000;
let run='', segment='', room=0, time=0, sample=0, lastSave=0, direction=-2, sequence=0;
let moves=new WeakMap<object,number>(),ids=new WeakMap<object,number>();
const identify=(o?:object)=>{if(!o)return; if(!ids.has(o))ids.set(o,++sequence);return ids.get(o);};
function totals(){return {seconds:0,moving:0,shots:0,hits:0,dealt:0,lost:0,healed:0,absorbed:0,dodges:0,blocks:0,turns:0,covered:0,samples:0,frames:0,frameMs:0,worstMs:0,slow:0,hp:0};}
let stats=totals();
const enemiesById=new Map<number,{id:number;hits:number;attacks:number;firstAttack?:number;death?:number}>();
let burst=0, longestBurst=0;
function markAttack(e:Unit){const enemy=enemiesById.get(e.id);if(enemy){enemy.firstAttack??=round(time);enemy.attacks++;}}
export function arrows<T extends Position & {vx:number;vy:number}>(list:T[],...items:T[]){
 if(run)for(const a of items)event('arrow',identify(a),a.x,a.y,a.vx,a.vy);
 return list.push(...items);
}
export function finalHp(hp:number){if(run)stats.hp=hp;}
let events:unknown[][]=[], paths:unknown[][]=[];
let choosing='',since=0;
function clock(){if(choosing&&since){log('decisionTime',{screen:choosing,seconds:round((performance.now()-since)/1000)});since=0;}}
function pack(){
  if(!run)return;
  if(paths.length)write(run,'track',{segment,room,paths},1);
  if(events.length)write(run,'events',{segment,room,events},2);
  paths=[];events=[];
}
function checkpoint(){if(!run)return;pack();if(room){log('room',{...stats,longestBurst});log('enemies',{units:Array.from(enemiesById.values())});}lastSave=time;void flush();}
export function log(kind:string,data:object={}){if(run)write(run,kind,{segment,room,t:round(time),...data});}
export function event(kind:string,...args:unknown[]){if(!run)return;events.push([round(time),kind,...args]);if(events.length>=128)pack();}
export function begin(id:string,info:object,resume:boolean){
  if(!enabled || typeof indexedDB==='undefined')return;
  run=id;segment=Date.now().toString(36);room=time=sequence=0;choosing='';since=0;
  ids=new WeakMap();moves=new WeakMap();log(resume?'resume':'start',{version:'55a6705-j2',...info});void flush();
}
export function end(result:string,info:object={}){if(!run)return;clock();log(result,info);checkpoint();run='';choosing='';}
export function screen(name:string){clock();choosing=['trial','bargain','perk','junction','rest'].includes(name)?name:'';since=choosing&&!document.hidden?performance.now():0;}
export function enter(spec:{node:number},hp:number){if(!run)return;clock();choosing='';checkpoint();room=spec.node;sample=time=lastSave=0;direction=-2;stats=totals();stats.hp=hp;enemiesById.clear();burst=longestBurst=0;log('enter',{spec,hp});}
export function spawn(e:Unit,wave:number){if(run)enemiesById.set(e.id,{id:e.id,hits:0,attacks:0});if(run)log('spawn',{id:e.id,wave,type:e.type,hp:e.max,mod:e.mod,role:e.role,aura:e.aura,x:e.x,y:e.y});}
export function warn(e:Unit,duration:number){if(run){moves.set(e,++sequence);event('warning',e.id,sequence,duration,e.x,e.y);}}
export function attack(e:Unit){if(run){markAttack(e);event('attack',e.id,moves.get(e),e.x,e.y);}}
export function trace<T extends Threat>(list:T[],o:T){
  if(run){const id=identify(o);const move=o.owner&&moves.get(o.owner);if(move)moves.set(o,move);event('threat',id,o.owner?.id,move,o.src,o.x,o.y,o.vx,o.vy,o.kind,o.t,o.r,o.label);}
  return list.push(o);
}
export function fire(e:Unit){if(run){stats.shots++;longestBurst=Math.max(longestBurst,++burst);event('fire',e.id);}}
export function hit(e:Unit,raw:number,dmg:number,before:number,crit:boolean,source:string,arrow?:object){
  if(!run||before<=0)return;const unit=enemiesById.get(e.id);if(unit){unit.hits++;if(before<=dmg)unit.death=round(time);}stats.hits++;stats.dealt+=Math.min(before,dmg);event('hit',e.id,source,raw,dmg,Math.min(before,dmg),crit,identify(arrow));if(before<=dmg)log('kill',{id:e.id});
}
export function hurt(src:string,enemy:Unit|undefined,object:object|undefined,raw:number,after:number,lost:number,absorbed:number,defense:string){
  if(!run)return;if(enemy&&src.toLowerCase().includes('contact'))markAttack(enemy);stats.lost+=lost;stats.absorbed+=absorbed;if(defense==='dodge')stats.dodges++;if(defense==='block')stats.blocks++;
  event('hurt',src,enemy?.id,identify(object),object?moves.get(object):enemy&&moves.get(enemy),raw,after,lost,absorbed,defense);
}
export function heal(gain:number){if(run){stats.healed+=gain; event('heal',gain);}}
export function frame(dt:number,enemies:number,bullets:number,fx:number){if(!run||!room)return;const ms=round(dt*1000);stats.frames++;stats.frameMs+=ms;stats.worstMs=Math.max(stats.worstMs,ms);if(ms>50){stats.slow++;event('stall',ms,enemies,bullets,fx);}}
export function step(dt:number,h:Position & {hp:number;vx:number;vy:number;shield:number},walking:boolean,enemies:Unit[],shots:Threat[],zones:Threat[],los:(x:number,y:number,a:number,b:number)=>boolean){
  if(!run)return;time+=dt;stats.seconds=round(time);stats.hp=h.hp;if(walking){stats.moving+=dt;burst=0;}
  const dir=walking?(Math.round(Math.atan2(h.vy,h.vx)*8/Math.PI)+16)%16:-1;
  if(dir!==direction){if(direction>=0&&dir>=0)stats.turns++;direction=dir;event('move',dir,round(h.x),round(h.y));}
  if(time>=sample){sample+=.2;stats.samples++;
    let near:Unit|undefined,d=Infinity;
    for(const e of enemies){const n=(h.x-e.x)**2+(h.y-e.y)**2;if(n<d){near=e;d=n;}}
    const cover=!!near&&!los(h.x,h.y,near.x,near.y);if(cover)stats.covered++;
    const point=(o:Threat)=>[identify(o),round(o.x),round(o.y)];
    paths.push([round(time),round(h.x),round(h.y),round(h.hp),h.shield,near?.id,near?round(Math.sqrt(d)):null,cover,enemies.map(e=>[e.id,round(e.x),round(e.y),e.st]),shots.map(point),zones.map(point)]);
  }
  if(time-lastSave>=3)checkpoint();
}
export function active(){return run;}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('visibilitychange',()=>{if(!run)return;if(document.hidden){clock();log('hidden');checkpoint();}else{if(choosing)since=performance.now();log('visible');}});
  window.addEventListener('pagehide',()=>{clock();log('interrupted');checkpoint();void flush();});
}
