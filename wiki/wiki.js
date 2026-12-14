const $=s=>document.querySelector(s);
const groups={home:['Обзор','BookOpen'],heroes:['Герои','UserRound'],talents:['Таланты','Network'],skills:['Навыки','Zap'],perks:['Усиления','Sparkles'],gear:['Экипировка','Swords'],sets:['Комплекты','Shield'],items:['Предметы','Backpack'],props:['Свойства','Gem'],forge:['Кузница','Hammer'],mobs:['Монстры','Skull'],bosses:['Боссы','Crown'],drops:['Добыча','PackageOpen'],world:['Мир','Map'],saved:['Избранное','Bookmark']};
const sections={heroes:'Персонаж',gear:'Снаряжение',mobs:'Подземелье'};
const icon=name=>icons[name];
const all=Object.keys(groups).slice(1,-1), byId=id=>cards.find(c=>c.id===id);
const list=g=>cards.filter(c=>c.group===g);
let saved=[], filter='',page='',previous='',focusBefore;
try{saved=JSON.parse(localStorage.getItem('wiki-stars')||'[]')}catch{}
const dialog=$('dialog'),q=$('#q');
$('#search').insertAdjacentHTML('afterbegin',icon('Search'));
$('#saved').insertAdjacentHTML('afterbegin',icon('Bookmark'));
$('#menu').innerHTML=icon('Menu');
$('nav').innerHTML=['home',...all].map(g=>`${sections[g]?`<small>${sections[g]}</small>`:''}<a href="#${g}">${icon(groups[g][1])}${groups[g][0]}${g==='home'?'':`<i>${list(g).length}</i>`}</a>`).join('');
const normal=s=>s.toLowerCase().replace(/ё/g,'е').trim();
const index=cards.map(c=>normal([c.name,c.tag,groups[c.group][0],...c.rows.flat()].join(' ')));
const art=c=>['heroes','bosses'].includes(c.group);
function image(c){return c.icon==null?`<img alt="" src="${c.img}" loading="lazy">`:`<b class="sprite" style="background-image:url(${c.img});background-position:${c.icon%4*100/3}% ${Math.floor(c.icon/4)*100/3}%"></b>`}
function tile(c){return `<a class="card ${art(c)?'art':''}" href="#${page}/${c.id}" style="--rar:${c.color||'#e7be77'}">${image(c)}<div>${c.group==='heroes'?`<em>${c.tag}</em>`:''}<strong>${c.name}</strong><span>${c.note||c.tag}</span></div>${icon('ChevronRight')}</a>`}
function section(g,data,overview=false){return `<section><h2>${icon(groups[g][1])}${groups[g][0]} <i>${overview?list(g).length:data.length}</i>${overview?`<a href="#${g}">Все ${icon('ArrowRight')}</a>`:''}</h2><div class="grid ${g}">${data.map(tile).join('')}</div></section>`}
function render(){
 const text=normal(q.value), home=page==='home'&&!text;
 document.querySelectorAll('nav a,#saved').forEach(a=>a.classList.toggle('active',!text&&a.hash==='#'+page));
 let output='';
 if(home){output=`<div class="banner"><picture><source type="image/webp" srcset="beacon.webp"><img src="https://mgx-backend-cdn.metadl.com/generate/images/1691690/2026-12-14/4jqkchicanga/beacon.png" alt=""></picture><div><small>Игровая энциклопедия</small><h1>Колодец погасших<br>маяков</h1><p>${all.length} разделов <b>◆</b> ${cards.length} статей</p></div></div>`+['heroes','bosses','gear','talents','items','skills','mobs','drops','sets','perks','props','forge','world'].map(g=>section(g,list(g).slice(0,g==='heroes'?4:3),true)).join('');}
 else {
 const rows=text?cards.filter((c,i)=>text.split(/\s+/).every(t=>index[i].includes(t))):page==='saved'?cards.filter(c=>saved.includes(c.id)):list(page);
 const tags=[...new Set(rows.map(c=>c.tag))];
 const visible=filter&&!text?rows.filter(c=>c.tag===filter):rows;
 if(text||page==='saved')output=`<h1>${text?'Результаты поиска':'Избранное'} · ${rows.length}</h1>`;
 if(!text&&page!=='saved'&&tags.length>1)output+=`<div class="filters">${['',...tags].map(t=>`<button class="${t===filter?'active':''}" data-tag="${t}">${t||'Все'}</button>`).join('')}</div>`;
 for(const g of all){const data=visible.filter(c=>c.group===g);if(data.length)output+=section(g,data)}
 if(!visible.length)output+=`<p>${text?'Совпадений нет. Попробуйте другое название.':'Нажмите на закладку в статье, чтобы сохранить её здесь.'}</p><a href="#home" id="reset">К обзору</a>`;
 }
 $('main').innerHTML=output;
}
function openCard(c){
 const marked=saved.includes(c.id);
 dialog.innerHTML=`<div class="tools"><button id="star" aria-label="Избранное" aria-pressed="${marked}">${icon('Bookmark')}</button><button id="close" aria-label="Закрыть">${icon('X')}</button></div><div class="intro ${art(c)?'large':''}">${image(c)}<small>${groups[c.group][0]} · ${c.tag}</small><h2 id="title">${c.name}</h2></div><dl>${c.rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${c.links.length?`<div class="related"><small>См. также</small>${c.links.map(id=>`<a href="#${page}/${id}">${byId(id).name}</a>`).join('')}</div>`:''}`;
 if(!dialog.open){focusBefore=document.activeElement;if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','')}
 document.body.classList.add('reading');dialog.scrollTop=0;
 $('#close').onclick=closeCard;
 $('#star').onclick=()=>{saved=saved.includes(c.id)?saved.filter(x=>x!==c.id):[...saved,c.id];try{localStorage.setItem('wiki-stars',JSON.stringify(saved))}catch{}$('#star').setAttribute('aria-pressed',String(saved.includes(c.id)));if(page==='saved')render()};
}
function closeCard(){history.replaceState(null,'','#'+page);route()}
function route(){
 const [key,id]=location.hash.slice(1).split('/');page=Object.hasOwnProperty.call(groups,key)?key:'home';
 document.body.classList.remove('menu');
 if(previous!==page){previous=page;filter='';q.value='';render();window.scrollTo(0,0)}
 if(byId(id))openCard(byId(id));else if(dialog.hasAttribute('open')){if(dialog.close)dialog.close();else dialog.removeAttribute('open');document.body.classList.remove('reading');focusBefore?.focus()}
}
window.onhashchange=route;
dialog.oncancel=ev=>{ev.preventDefault();closeCard()};
dialog.onclick=ev=>{if(ev.target===dialog&&!dialog.getBoundingClientRect().contains){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)closeCard()}};
q.oninput=()=>{filter='';render();window.scrollTo(0,0)};
$('#menu').onclick=()=>document.body.classList.toggle('menu');$('#shade').onclick=()=>document.body.classList.remove('menu');
document.addEventListener('click',ev=>{const t=ev.target.closest('[data-tag]');if(t){filter=t.dataset.tag;render()}if(ev.target.closest('nav a,header a,#reset')){document.body.classList.remove('menu');q.value='';filter='';render()}});
document.onkeydown=ev=>{if(ev.key==='/'&&document.activeElement!==q&&!dialog.open){ev.preventDefault();q.focus()}if(ev.key==='Escape')document.body.classList.remove('menu')};
route();