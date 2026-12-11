// Reelbox application JavaScript
// Extracted from the original single-file version; kept as a classic script
// so existing global functions and browser event handlers retain their behavior.

setTimeout(function(){var e=document.getElementById('splash');e.classList.add('out');setTimeout(function(){e.remove()},600)},3600)

// SETTINGS
const BACKEND=(location.hostname==='localhost'||location.hostname==='127.0.0.1')?'http://localhost:3000':''; // local: Express backend; deployed: Netlify Function via /api/tmdb
const REGION='US'; // two-letter country code
const NETFLIX=8;
const IMG='https://image.tmdb.org/t/p/';
let items=[],trending=[],fresh=[],byId={},hi=0,ht;
const art=(m,big)=>{const u=big?m.hi||m.img:m.img;
 return `background:${big?'linear-gradient(0deg,#0a0c0fb0 0,#0a0c0f00 55%),linear-gradient(90deg,#000a,#0000 65%)':'linear-gradient(transparent 45%,#000b)'}${u?`,url(${u}) center 20%/cover`:''},#252a32`};
const esc=t=>String(t||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const PLUS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.6v.01"/></svg>',CLOSE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const CHEV='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

async function api(path,params={}){
 const res=await fetch(`${BACKEND}/api/tmdb/${path}?`+new URLSearchParams(params));
 if(!res.ok)throw new Error(res.status===500?'Backend has no TMDB key. Set TMDB_API_KEY in backend/.env.':`TMDB error ${res.status}`);
 return res.json();
}
const genres={},genreIds={movie:{},tv:{}};
function toItem(r,kind){
 const id=r.id*2+(kind==='tv'?1:0); // film and series ids can clash
 const bp=r.backdrop_path,date=r.release_date||r.first_air_date||'';
 return byId[id]=Object.assign(byId[id]||{},{id,type:kind==='tv'?'series':'film',title:esc(r.title||r.name),desc:esc(r.overview),
  date,year:date.slice(0,4),genre:genres[(r.genre_ids||[])[0]]||'Other',rate:(r.vote_average||0).toFixed(1),
  match:Math.round(r.vote_average*10),img:bp?IMG+'w780'+bp:'',hi:bp?IMG+'w1280'+bp:'',poster:r.poster_path?IMG+'w500'+r.poster_path:'',
  genreAll:(r.genre_ids||[]).map(g=>genres[g]).filter(Boolean)});
}
// Trending list covers all of TMDB, so keep only titles streaming on Netflix
async function trendingOnNetflix(kind){
 const pages=await Promise.all([1,2].map(page=>api(`trending/${kind}/week`,{page})));
 const all=pages.flatMap(p=>p.results);
 const keep=await Promise.all(all.map(async r=>{
  const p=await api(`${kind}/${r.id}/watch/providers`);
  return p.results[REGION]?.flatrate?.some(x=>x.provider_id===NETFLIX);
 }));
 return all.filter((r,i)=>keep[i]).map(r=>toItem(r,kind));
}
async function newest(kind){
 const date=kind==='tv'?'first_air_date':'primary_release_date';
 const pages=await Promise.all([1,2].map(page=>api(`discover/${kind}`,{with_watch_providers:NETFLIX,watch_region:REGION,
  sort_by:date+'.desc',[date+'.lte']:new Date().toISOString().slice(0,10),page})));
 return pages.flatMap(d=>d.results).map(r=>toItem(r,kind));
}
// Most popular Netflix titles, used to fill each row up to 20
async function popular(kind){
 const pages=await Promise.all([1,2,3,4].map(page=>api(`discover/${kind}`,{with_watch_providers:NETFLIX,watch_region:REGION,sort_by:'popularity.desc',page})));
 return pages.flatMap(d=>d.results).map(r=>toItem(r,kind));
}
const mix=(a,b)=>{const o=[];for(let i=0;i<Math.max(a.length,b.length);i++){if(a[i])o.push(a[i]);if(b[i])o.push(b[i])}return o};
// TMDB SEARCH: also searches all of TMDB (through the backend), not only the loaded Netflix list
let remote={q:'',list:[]},remoteT=null,remoteBusy='';
function found(q){
 const local=items.filter(m=>(m.title+m.genre).toLowerCase().includes(q));
 queueRemote(q);
 return remote.q===q?[...new Set([...local,...remote.list])]:local;
}
function queueRemote(q){
 if(q.length<2||remote.q===q||remoteBusy===q)return;
 clearTimeout(remoteT);
 remoteT=setTimeout(async()=>{
  remoteBusy=q;
  try{
   const rs=await Promise.all(['movie','tv'].map(k=>api(`search/${k}`,{query:q}).then(d=>d.results.map(r=>toItem(r,k)))));
   remote={q,list:mix(rs[0],rs[1]).filter(m=>m.poster)};
  }catch(e){remote={q,list:[]}}
  remoteBusy='';
  const box=view()==='search'&&$('#psearch')?$('#psearch'):$('#search');
  if(box.value.trim().toLowerCase()===q)render();
 },400);
}
// INFINITE SCROLL on category pages: keeps pulling more titles of the same category from TMDB
const moreCache={},moreState={};let moreIO=null;
async function fetchMore(base,name,st){
 const kinds=base==='films'?['movie']:base==='series'?['tv']:['movie','tv'];
 const start=name==='Trending this week'?4:name==='New releases'?2:0,today=new Date().toISOString().slice(0,10);
 const shown=new Set([...document.querySelectorAll('#mgrid .card')].map(c=>+c.dataset.open)),out=[];
 for(let tries=0;tries<5&&out.length<12;tries++){
  const lists=await Promise.all(kinds.map(async k=>{
   if(st.page[k]===undefined)st.page[k]=start;
   if(st.page[k]>=(st.total[k]||500))return[];
   const params={with_watch_providers:NETFLIX,watch_region:REGION,page:st.page[k]+1};
   if(name==='New releases'){const dt=k==='tv'?'first_air_date':'primary_release_date';params.sort_by=dt+'.desc';params[dt+'.lte']=today}
   else{params.sort_by='popularity.desc';if(name!=='Trending this week'){const gid=genreIds[k][name];if(!gid){st.total[k]=0;return[]}params.with_genres=gid}}
   const d=await api(`discover/${k}`,params);
   st.page[k]++;st.total[k]=Math.min(d.total_pages||1,500);
   return d.results.map(r=>toItem(r,k));
  }));
  for(const m of mix(lists[0]||[],lists[1]||[]))if(m.poster&&!shown.has(m.id)){shown.add(m.id);out.push(m)}
  if(kinds.every(k=>st.page[k]>=(st.total[k]||500)))break;
 }
 return out;
}
function watchMore(base,name,key){
 if(moreIO)moreIO.disconnect();
 const st=moreState[key]||(moreState[key]={page:{},total:{},done:false,busy:false}),sent=$('#msent');
 if(!sent||st.done)return;
 moreIO=new IntersectionObserver(async es=>{
  if(!es[0].isIntersecting||st.busy||st.done)return;
  st.busy=true;sent.textContent='Loading more…';
  let added;try{added=await fetchMore(base,name,st)}catch(e){added=null}
  st.busy=false;
  if($('#msent')!==sent)return; // page changed while loading
  if(added&&added.length){
   moreCache[key]=[...(moreCache[key]||[]),...added];
   $('#mgrid').insertAdjacentHTML('beforeend',added.map(m=>card(m)).join(''));
   sent.textContent='';moreIO.unobserve(sent);moreIO.observe(sent);
  }else if(added){st.done=true;sent.textContent='You’ve reached the end.'}
  else{sent.textContent='Couldn’t load more. Retrying…';setTimeout(()=>{if($('#msent')===sent){moreIO.unobserve(sent);moreIO.observe(sent)}},3000)}
 },{rootMargin:'800px'});
 moreIO.observe(sent);
}
async function load(){
 if(view().startsWith('title/'))render();
 else app.innerHTML='<p class="empty top">Loading titles…</p>';
 try{
  for(const k of ['movie','tv'])(await api(`genre/${k}/list`)).genres.forEach(g=>{genres[g.id]=g.name;genreIds[k][g.name]=g.id});
  const [tm,tt,nm,nt,pm,pt]=await Promise.all([trendingOnNetflix('movie'),trendingOnNetflix('tv'),newest('movie'),newest('tv'),popular('movie'),popular('tv')]);
  // interleave films and series, real trending first, then topped up with popular titles
  const ok=m=>m.poster;
  trending=[...new Set([...mix(tm,tt),...mix(pm,pt)])].filter(ok);
  fresh=[...nm,...nt].filter(ok).sort((a,b)=>b.date.localeCompare(a.date));
  items=[...new Set([...trending,...fresh])];
  render();
 }catch(e){app.innerHTML=`<p class="empty top">Couldn’t load titles. ${e.message}</p>`}
}

// STATE (saved in this browser)
let clearMode=false;
let state={list:[],liked:[],progress:{},saved:{},history:[]};
let pq='';
try{Object.assign(state,JSON.parse(localStorage.getItem('reelbox-live')))}catch(e){}
const save=()=>{[...state.list,...Object.keys(state.progress)].forEach(id=>{if(byId[id])state.saved[id]=byId[id]});try{localStorage.setItem('reelbox-live',JSON.stringify(state))}catch(e){}};
Object.assign(byId,state.saved);
const $=s=>document.querySelector(s);
const app=$('#app');
// ROUTING (clean URLs: / , /movies , /shows , /list , /title/<id> ; needs a server that falls back to index.html)
const SLUG={films:'movies',series:'shows'},UNSLUG={movies:'films',shows:'series'};
const toPath=v=>{if(!v||v==='home')return'/';const p=v.split('/');if(p[0]==='more')p[1]=SLUG[p[1]]||p[1];else if(p[0]!=='title')p[0]=SLUG[p[0]]||p[0];return'/'+p.join('/')};
const view=()=>{const p=location.pathname.replace(/^\/+|\/+$/g,'').split('/');if(p[0]==='more')p[1]=UNSLUG[p[1]]||p[1];else p[0]=UNSLUG[p[0]]||p[0];return p.join('/')||'home'};
function route(){clearMode=false;$('#search').value='';hi=0;render();refreshHist();scrollTo(0,0)}
function navigate(path){if(path===location.pathname){scrollTo(0,0);return}history.pushState(null,'',path);route()}
const go=v=>navigate(toPath(v));
// old #hash links -> clean URL
if(location.hash.length>1)history.replaceState(null,'',toPath(location.hash.slice(1)));
document.addEventListener('click',e=>{
 const a=e.target.closest&&e.target.closest('a[href^="/"]');
 if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||a.target)return;
 e.preventDefault();navigate(a.getAttribute('href'));
});

const meta=m=>`<div class="meta"><span>★ ${m.rate||(m.match/10).toFixed(1)}</span><span>${m.date?new Date(m.date+'T00:00:00').toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):m.year||'TBA'}</span><span>${m.genre}</span></div>`;
const actions=(m,inModal)=>{const on=state.list.includes(m.id);
 return `<div class="btns"><button class="btn main" data-play="${m.id}">${PLAY}${state.progress[m.id]?'Resume':'Play'}</button><div class="pair"><button class="${on?'on':''}" data-list="${m.id}" title="${on?'Remove from My List':'Add to My List'}" aria-label="${on?'Remove from My List':'Add to My List'}">${on?CHECK:PLUS}</button>${inModal?'':`<button data-open="${m.id}" title="More info" aria-label="More info">${INFO}</button>`}</div></div>`};
const slide=(m,chip,inModal)=>`<div class="slide"><i class="bg" style="${art(m,true)}"></i><div class="info">${chip||''}<h1>${m.title}</h1>${meta(m)}<p>${m.desc}</p>${actions(m,inModal)}</div></div>`;
const heroBig=l=>`<section class="hero big" aria-roledescription="carousel" aria-label="Top 5 this week">${l.map((m,i)=>slide(m,`<span class="chip">Top 5 this week&nbsp; <b>#${i+1}</b></span>`)).join('')}${l.length>1?`<div class="dots">${l.map((m,i)=>`<button data-slide="${i}" aria-label="Top ${i+1}: ${m.title}"></button>`).join('')}</div>`:''}</section>`;
const left=m=>{const t=m.runtime||(m.type==='series'?45:120),n=Math.max(1,Math.round(t*(100-(state.progress[m.id]||0))/100));return n>=60?`${Math.floor(n/60)}h ${n%60}min left`:`${n}min left`};
const cwCard=m=>{const pr=state.progress[m.id]||0,on=state.list.includes(m.id),lbl=on?'Remove from My List':'Add to My List';
 return `<div class="card cw${clearMode?' editing':''}" role="button" tabindex="0" aria-label="${m.title}" style="${art(m)}" data-cid="${m.id}" ${clearMode?'':`data-open="${m.id}"`}>${clearMode?`<button class="cx" data-remove="${m.id}" title="Remove from Continue watching" aria-label="Remove ${m.title} from Continue watching">${CLOSE}</button>`:''}<div class="ov"><div class="prog"><i><span style="width:${pr}%"></span></i><em data-left="${m.id}">${left(m)}</em></div><div class="cbtns"><button class="res" data-play="${m.id}">Resume</button><button class="inf" data-open="${m.id}">More Info</button><button class="add${on?' on':''}" data-list="${m.id}" title="${lbl}" aria-label="${lbl}">${on?CHECK:PLUS}</button></div></div><span class="bar"><i style="width:${pr}%"></i></span></div>`};
const tried=new Set();
async function fillRuntimes(){
 for(const m of Object.keys(state.progress).map(id=>byId[id]).filter(m=>m&&!m.runtime&&!tried.has(m.id))){
  tried.add(m.id);
  try{const kind=m.type==='series'?'tv':'movie',d=await api(`${kind}/${(m.id-(kind==='tv'?1:0))/2}`);
   m.runtime=kind==='movie'?d.runtime:(d.episode_run_time&&d.episode_run_time[0])||(d.last_episode_to_air&&d.last_episode_to_air.runtime);
   if(m.runtime){save();document.querySelectorAll(`[data-left="${m.id}"]`).forEach(e=>e.textContent=left(m))}}catch(e){}
 }
}
const cardArt=m=>{const u=m.poster||m.img;return `background:${u?`url(${u}) center/cover,`:''}#252a32`};
const card=(m,cw)=>cw?cwCard(m):`<div class="card" role="button" tabindex="0" aria-label="${m.title}" style="${cardArt(m)}" data-open="${m.id}"><div class="ov"><button class="cplay" data-play="${m.id}" aria-label="Play ${m.title}">${PLAY}</button><b>${m.title}</b><small>${m.year||'TBA'} <span class="star">★</span>${m.rate||(m.match/10).toFixed(1)}</small></div>${state.progress[m.id]?`<span class="bar"><i style="width:${state.progress[m.id]}%"></i></span>`:''}</div>`;
const cwTools=()=>clearMode?`<span class="tools"><button class="lnk" data-clear="all">Clear all</button><span class="sep">|</span><button class="lnk tick" data-clear="done" title="Done" aria-label="Done">${CHECK}</button></span>`:`<span class="tools"><button class="lnk" data-clear="edit">Clear</button></span>`;
const row=(name,list,href,cw)=>list.length?`<h2${cw?' class="hd"':''}>${href?`<a class="more" href="${href}">${name}${CHEV}</a>`:`<span class="more">${name}</span>`}${cw?cwTools():''}</h2><div class="rw"><button class="arr l" data-dir="-1" aria-label="Scroll left">${CHEV}</button><div class="row">${list.map(m=>card(m,cw)).join('')}</div><button class="arr r" data-dir="1" aria-label="Scroll right">${CHEV}</button></div>`:'';
const updArrows=rw=>{const r=rw.querySelector('.row');rw.classList.toggle('at-start',r.scrollLeft<4);rw.classList.toggle('at-end',r.scrollLeft+r.clientWidth>=r.scrollWidth-4)};
const initArrows=()=>document.querySelectorAll('.rw').forEach(updArrows);

// HERO SLIDER
function slideTo(n){
 const s=document.querySelectorAll('.big .slide'),d=document.querySelectorAll('.dots button');
 if(!s.length)return;
 hi=(n+s.length)%s.length;
 s.forEach((x,i)=>x.classList.toggle('on',i===hi));
 d.forEach((x,i)=>{x.classList.toggle('on',i===hi);x.setAttribute('aria-current',i===hi)});
}
function autoplay(){
 clearInterval(ht);
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 ht=setInterval(()=>{if($('#player').hidden)slideTo(hi+1)},6000);
}

// Browser tab title
function setTitle(id){
 const m=id&&byId[id];
 // titles are stored HTML-escaped, so decode them for the tab
 document.title=m?`${new DOMParser().parseFromString(m.title,'text/html').documentElement.textContent}${m.year?` (${m.year})`:''} | ReelBox`:'ReelBox';
}
function render(){
 hov=null;stopTrailer();
 const v=view(),q=$('#search').value.trim().toLowerCase();
 const titleId=v.startsWith('title/')?+v.slice(6):0;
 // Title pages light up Movies or Shows (series ids are odd)
 const navKey=titleId?(titleId%2?'series':'films'):v.startsWith('more/')?v.slice(5).split('/')[0]:v;
 setTitle(titleId);
 {const hb=$('#hback'),title=v.startsWith('title/');hb.hidden=!title&&!v.startsWith('more/');if(!hb.hidden)hb.href=title?'/':toPath(v.split('/')[1]);
  hb.onclick=title?e=>{e.preventDefault();history.length>1?history.back():go('home')}:null}
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.pathname===toPath(navKey)));
 clearInterval(ht);
 $('#searchbtn').classList.toggle('on',v==='search');
 if(v==='search'){if(!matchMedia('(max-width:768px)').matches){go('home');return}searchPage();return}
 const grid=(name,l,msg)=>`<div class="top"><h2>${name}</h2>`+(l.length?`<div class="grid${name==='Continue watching'?' wide':''}">${l.map(m=>card(m,name==='Continue watching')).join('')}</div>`:`<p class="empty">${msg}</p>`)+'</div>';
 if(q){app.innerHTML=grid('Search results',found(q),'No matches. Try a genre such as Comedy.');return}
 if(v.startsWith('title/')){detail(+v.slice(6));return}
 if(v==='list'){app.innerHTML=grid('My List',state.list.map(id=>byId[id]).filter(Boolean),'Your list is empty. Open a title and tap +.');return}
 const [base,sub]=v.startsWith('more/')?v.slice(5).split('/'):[v];
 const type={series:'series',films:'film'}[base];
 const pool=items.filter(m=>!type||m.type===type);
 const sections=[['Continue watching',Object.keys(state.progress).map(id=>byId[id]).filter(m=>m&&(!type||m.type===type))],
  ['Trending this week',trending.filter(m=>pool.includes(m))],
  ['New releases',fresh.filter(m=>pool.includes(m))],
  ...Object.entries(pool.reduce((o,m)=>{(m.genreAll||[m.genre]).forEach(g=>(o[g]=o[g]||[]).push(m));return o},{}))
   .filter(([g,l])=>g!=='Other'&&l.length>=15).sort((a,b)=>b[1].length-a[1].length)];
 if(sub!==undefined){
  const name=decodeURIComponent(sub),sec=sections.find(x=>x[0]===name);
  const key=base+'/'+name,list=[...new Set([...(sec?sec[1]:[]),...(moreCache[key]||[])])];
  if(name==='Continue watching'||!list.length){app.innerHTML=grid(name,list,'Nothing here yet.');return}
  app.innerHTML=`<div class="top mp"><h2>${esc(name)}</h2><div class="grid six" id="mgrid">${list.map(m=>card(m)).join('')}</div><div id="msent" class="msent"></div></div>`;
  watchMore(base,name,key);
  return}
 if(!pool.length){app.innerHTML='<p class="empty top">No titles found. Try another REGION.</p>';return}
 const top=trending.filter(m=>pool.includes(m)).slice(0,5);
 if(!sections[0][1].length)clearMode=false;
 app.innerHTML=heroBig(top.length?top:pool.slice(0,5))
  +sections.map(([n,l])=>row(n,n==='Continue watching'?l:l.slice(0,20),toPath(`more/${base}/${encodeURIComponent(n)}`),n==='Continue watching')).join('');
 slideTo(hi);autoplay();initArrows();fillRuntimes();
}

function open(id){go('title/'+id)}
// MORE INFO PAGE
const infoCache={},infoReq={},bgStart={};
const fmtDate=d=>d?new Date(d+'T00:00:00').toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'}):'';
// One request per title; also started early when a card is hovered
function loadInfo(id){return infoReq[id]||(infoReq[id]=fetchInfo(id).catch(e=>{delete infoReq[id];throw e}))}
async function fetchInfo(id){
 const tv=id%2===1,kind=tv?'tv':'movie',tid=(id-(tv?1:0))/2;
 const d=await api(`${kind}/${tid}`,{append_to_response:tv?'videos,recommendations,aggregate_credits,content_ratings':'videos,recommendations,credits,release_dates'});
 toItem({...d,genre_ids:d.genres.map(g=>{genres[g.id]=g.name;return g.id})},kind);
  const cast=((tv?d.aggregate_credits:d.credits).cast||[]).slice(0,15)
  .map(c=>({name:c.name,role:tv?c.roles?.[0]?.character:c.character,photo:c.profile_path}));
 const us=(tv?d.content_ratings:d.release_dates).results.find(r=>r.iso_3166_1===REGION);
 const age=tv?us?.rating:us?.release_dates.find(r=>r.certification)?.certification;
 const by=tv?(d.created_by||[]):(d.credits.crew||[]).filter(c=>c.job==='Director');
 const language=d.original_language?new Intl.DisplayNames(['en'],{type:'language'}).of(d.original_language):'';
 const money=n=>n?'$'+n.toLocaleString('en-US'):'';
 const facts=[['Language',language],...(tv
  ?[['First aired',fmtDate(d.first_air_date)],['Last aired',fmtDate(d.last_air_date)],['Seasons',d.number_of_seasons],['Episodes',d.number_of_episodes]]
  :[['Release date',fmtDate(d.release_date)],['Runtime',d.runtime?`${d.runtime} min`:''],['Budget',money(d.budget)],['Revenue',money(d.revenue)]])].filter(f=>f[1]);
 const logos=[...(d.networks||[]),...(d.production_companies||[])].filter(c=>c.logo_path).slice(0,4);
 const x=infoCache[id]={logos,videos:trailerList([d.videos]),similar:null,cast,age,facts,by:by.map(p=>p.name).join(', '),byLabel:tv?'Creator':'Director'};
 loadExtras(id,d,x); // slower parts fill in afterwards
}
const trailerList=sets=>[...new Map(sets.flatMap(v=>v.results)
 .filter(v=>v.site==='YouTube'&&v.type==='Trailer'&&v.official).map(v=>[v.key,v])).values()]
 .sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||''));
const fill=(id,sel,html)=>{if(view()!=='title/'+id)return;const el=$(sel);if(el){el.innerHTML=html();initArrows()}};
function loadExtras(id,d,x){
 const tv=id%2===1,kind=tv?'tv':'movie';
 // Series keep most trailers under each season
 if(tv)Promise.all((d.seasons||[]).filter(s=>s.season_number>0).map(s=>api(`tv/${d.id}/season/${s.season_number}/videos`).catch(()=>({results:[]}))))
  .then(seasons=>{x.videos=trailerList([d.videos,...seasons]);fill(id,'#dtrail',()=>trailerRow(x))});
 // Only recommend titles streaming on Netflix, like the rest of the app
 const recs=d.recommendations.results;
 Promise.all(recs.map(r=>api(`${kind}/${r.id}/watch/providers`).then(p=>p.results[REGION]?.flatrate?.some(y=>y.provider_id===NETFLIX)).catch(()=>false)))
  .then(keep=>{x.similar=recs.filter((r,i)=>keep[i]&&r.poster_path).map(r=>toItem(r,kind));fill(id,'#drec',()=>recRow(id,x))});
}
const slider=(name,html)=>html?`<h2><span class="more">${name}</span></h2><div class="rw"><button class="arr l" data-dir="-1" aria-label="Scroll left">${CHEV}</button><div class="row">${html}</div><button class="arr r" data-dir="1" aria-label="Scroll right">${CHEV}</button></div>`:'';
const trailerRow=x=>slider('Trailers',x.videos.map(v=>`<button class="tcard" data-yt="${esc(v.key)}" aria-label="Play ${esc(v.name)}" style="background-image:linear-gradient(transparent 45%,#000d),url(https://i.ytimg.com/vi/${esc(v.key)}/hqdefault.jpg)"><span class="t">${esc(v.name)}</span></button>`).join(''));
function recRow(id,x){
 if(!x.similar)return'';
 const m=byId[id];
 return row('You might also like',x.similar.length?x.similar:items.filter(i=>i.genre===m.genre&&i.id!==id).slice(0,20));
}
function detail(id){
 const m=byId[id];
 let x=infoCache[id];
 if(!x){
  loadInfo(id).then(()=>{if(view()==='title/'+id)render()})
   .catch(()=>{if(view()==='title/'+id)app.innerHTML=`<div class="top"><p class="empty">Couldn’t load this title. Check your connection and try again.</p></div>`});
  // show what we already know about the title straight away
  if(!m){app.innerHTML='<p class="empty top">Loading details…</p>';return}
  x={facts:[],logos:[],cast:[],videos:[],similar:null};
 }
 // a negative delay lets the fade carry on across re-renders instead of restarting
 if(app.querySelector('.dhero')?.dataset.id!=id)bgStart[id]=Date.now();
 app.innerHTML=`<section class="dhero" data-id="${id}"><i class="bg fade" style="${art(m,true)};animation-delay:-${Date.now()-bgStart[id]}ms"></i>
  <div class="dcols"><div class="dmain"><h1>${m.title}</h1>
   <div class="meta">${(m.genreAll||[]).map(g=>`<span>${esc(g)}</span>`).join('')}</div>
   ${actions(m,true)}
   <div class="meta"><span>${m.year||'TBA'}</span>${x.age?`<span>${esc(x.age)}</span>`:''}<span><b class="star">★</b> ${m.rate}</span></div>
   ${x.by?`<div><span class="dim">${x.byLabel}:</span> ${esc(x.by)}</div>`:''}
   <p>${m.desc}</p></div>
  <div class="dside">${x.facts.length?`<dl class="facts">${x.facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`:''}${x.logos.length?`<div class="studios">${x.logos.map(c=>`<img src="${IMG}w185${c.logo_path}" alt="${esc(c.name)}" title="${esc(c.name)}">`).join('')}</div>`:''}</div></div></section>
 ${slider('Cast',x.cast.map(c=>`<figure class="person"><i${c.photo?` style="background-image:url(${IMG}w185${c.photo})"`:''}></i><figcaption><b>${esc(c.name)}</b><span>${esc(c.role)}</span></figcaption></figure>`).join(''))}
 <div id="dtrail">${trailerRow(x)}</div>
 <div id="drec">${recRow(id,x)}</div>`;
 initArrows();
}
// Start loading a title as soon as the pointer rests on it
let preT;
document.addEventListener('pointerover',e=>{
 clearTimeout(preT);
 const el=e.target.closest&&e.target.closest('[data-open]');
 if(el)preT=setTimeout(()=>loadInfo(+el.dataset.open).catch(()=>{}),150);
});
// Trailer popup
const yt=$('#yt');
function openTrailer(key){
 $('#ytframe').innerHTML=`<iframe src="https://www.youtube.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&playsinline=1" title="Trailer" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
 yt.showModal();
}
yt.addEventListener('close',()=>{$('#ytframe').innerHTML=''});
yt.addEventListener('click',e=>{if(e.target===yt)yt.close()});
$('#ytclose').onclick=()=>yt.close();
addEventListener('popstate',()=>{if(yt.open)yt.close()});

// VIDEO PLAYER
// Add your own sources here. Key = title id shown in the URL (#title/<id>), value = list of {label,src}.
// Series: the list index is the episode (episode 1 uses the first entry). .mp4 and .m3u8 (HLS) both work.
// Titles without an entry use the free demo films below (Blender Foundation, Creative Commons).

// ---- Servers ----
// Each "server" is a different host serving the same demo film (Blender Foundation, Creative Commons).
// They're placeholders for now: swap `src` for your own licensed hosts later. .mp4 and .m3u8 (HLS) both work.
const SOURCES = {
    // Per-title override: '123': [{ label: 'Server 1', src: 'https://example.com/video.mp4' }]
};

const FILMS = [
 { name:'Big Buck Bunny', servers:[
   {label:'Server 1 · Google CDN', src:'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'},
   {label:'Server 2 · Blender',    src:'https://download.blender.org/peach/bigbuckbunny_movies/big_buck_bunny_720p_h264.mov'},
   {label:'Server 3 · Archive',    src:'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4'},
   {label:'Server 4 · HLS',        src:'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'}
 ]},
 { name:'Sintel', servers:[
   {label:'Server 1 · Google CDN', src:'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'},
   {label:'Server 2 · Blender',    src:'https://download.blender.org/durian/movies/Sintel.2010.720p.mkv'},
   {label:'Server 3 · Archive',    src:'https://archive.org/download/Sintel/sintel-2048-stereo_512kb.mp4'}
 ]},
 { name:'Tears of Steel', servers:[
   {label:'Server 1 · Google CDN', src:'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4'},
   {label:'Server 2 · Blender',    src:'https://download.blender.org/demo/movies/ToS/tears_of_steel_720p.mov'}
 ]},
 { name:'Elephants Dream', servers:[
   {label:'Server 1 · Google CDN', src:'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4'},
   {label:'Server 2 · Archive',    src:'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4'}
 ]}
];

window.sourcesFor = function(id) {
    if (!byId[id]) return [];
    if (SOURCES[id]) return SOURCES[id];
    return FILMS[id % FILMS.length].servers;
};

// Remember the last server the user picked
const getServer = () => { try { return +localStorage.getItem('rb_server') || 0 } catch { return 0 } };
const saveServer = i => { try { localStorage.setItem('rb_server', i) } catch {} };

const vid=$('#vid'),pl=$('#player');
let current,curSrc=0,startPct=0,hls=null,idleT,lastSave=0,seeking=false;
const fmt=s=>{s=Math.max(0,s||0);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(Math.floor(s%60)).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
const I_PLAY='<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',I_PAUSE='<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',I_REPLAY='<svg viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/></svg>';
const I_VOL='<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',I_MUTE='<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
const I_FS='<svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const SV=d=>`<svg viewBox="0 0 24 24">${d}</svg>`;
$('#fs').innerHTML=I_FS;
$('#back').innerHTML=SV('<path d="M19 12H5M12 5l-7 7 7 7"/>');
$('#b10').innerHTML=SV('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><text x="12" y="15.5" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">10</text>');
$('#f10').innerHTML=SV('<g transform="translate(24 0) scale(-1 1)"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></g><text x="12" y="15.5" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">10</text>');
$('#pip').innerHTML=SV('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="5" rx="1" fill="currentColor" stroke="none"/>');
$('#gear').innerHTML=SV('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1-.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1-.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1-.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>');
$('#pip').hidden=!document.pictureInPictureEnabled;
function paint(){
 const d=vid.duration||0,t=vid.currentTime||0;
 if(!seeking)$('#seek').value=d?t/d*1000:0;
 $('#seek').style.setProperty('--p',(d?t/d*100:0)+'%');
 $('#time').textContent=`${fmt(t)} / ${fmt(d)}`;
 $('#toggle').innerHTML=vid.ended?I_REPLAY:vid.paused?I_PLAY:I_PAUSE;
 $('#toggle').setAttribute('aria-label',vid.paused?'Play':'Pause');
 $('#mute').innerHTML=vid.muted||vid.volume===0?I_MUTE:I_VOL;
}
function record(force){
 const d=vid.duration;if(!current||!d||!isFinite(d))return;
 const now=Date.now();if(!force&&now-lastSave<1000)return;lastSave=now;
 const pct=vid.currentTime/d*100;
 if(pct>0.5&&pct<97)state.progress[current]=pct;else delete state.progress[current];
 save();
}
function poke(){
 pl.classList.remove('idle');clearTimeout(idleT);
 if(!vid.paused&&$('#pset').hidden)idleT=setTimeout(()=>pl.classList.add('idle'),3000);
}
const flash=ic=>{const b=$('#pbig');b.innerHTML=ic;b.classList.remove('flash');void b.offsetWidth;b.classList.add('flash')};
function toggle(){
 if(vid.ended||vid.paused){if(vid.ended)vid.currentTime=0;vid.play().catch(()=>{});flash(I_PLAY)}else{vid.pause();flash(I_PAUSE)}
 poke();
}
const skip=n=>{if(vid.duration)vid.currentTime=Math.min(vid.duration,Math.max(0,vid.currentTime+n));poke()};
function loadHls(){
 return window.Hls?Promise.resolve():new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.8/hls.min.js';sc.onload=ok;sc.onerror=no;document.head.appendChild(sc)});
}
async function setSource(i, keepTime) {
    const list = sourcesFor(current);
    const it = list[i];
    if (!it) return;

    curSrc = i;
    $('#perr').hidden = true;
    const t = keepTime ? vid.currentTime : 0;
    
    if (hls) { hls.destroy(); hls = null; }
    $('#pspin').hidden = false;

    // --- NEW: Check for iframe type ---
    const isIframe = it.type === 'iframe';

    if (isIframe) {
        // Hide video, prepare iframe container
        vid.style.display = 'none';
        $('#pbig').empty().append('<div id="iframe-container"></div>');
        
        const iframe = document.createElement('iframe');
        iframe.src = it.playbackUrl || it.src;
        iframe.frameBorder = "0";
        iframe.allow = "autoplay; fullscreen; encrypted-media";
        iframe.style.width = "100%";
        iframe.style.height = "100%";
        iframe.style.border = "none";
        
        $('#iframe-container').append(iframe);
        $('#pspin').hidden = true; // Iframe loads instantly in DOM
        
    } else {
        // Standard Video/HLS logic
        vid.style.display = 'block';
        $('#iframe-container').remove();
        
        const srcUrl = it.playbackUrl || it.src;
        const isHls = /\.m3u8(\?|$)/i.test(srcUrl);
        
        try {
            if (isHls && !vid.canPlayType('application/vnd.apple.mpegurl')) {
                await loadHls();
                if (!window.Hls || !Hls.isSupported()) throw 0;
                hls = new Hls();
                hls.loadSource(srcUrl);
                hls.attachMedia(vid);
                hls.on(Hls.Events.ERROR, (e, d) => { if (d.fatal) fail(); });
            } else {
                vid.src = srcUrl;
            }
            
            vid.onloadedmetadata = () => {
                const d = vid.duration;
                const at = keepTime ? t : startPct / 100 * d;
                if (at > 0 && at < d - 2) vid.currentTime = at;
                startPct = 0;
            };
            
            vid.play().catch(() => {});
        } catch (e) {
            return fail();
        }
    }
}
let triedServers=new Set();
function fail(){
 const list=sourcesFor(current)||[];
 triedServers.add(curSrc);
 const next=list.findIndex((_,i)=>!triedServers.has(i));
 if(next>-1){$('#src').value=next;return setSource(next,true)}
 $('#pspin').hidden=true;$('#perr').hidden=false;$('#perr').textContent='Couldn’t load this video. Try another server from the menu.'}

// UPDATED play function to handle iframes
// UPDATED play function to handle iframes correctly
// UPDATED play function
function play(id,ep){
    current=id;
    const list=sourcesFor(id);
    startPct=ep?0:state.progress[id]||0;
    const idx=Math.min(getServer(),list.length-1);
    $('#now').textContent=byId[id].title+(ep?`, episode ${ep}`:'');
    $('#src').innerHTML=list.map((x,i)=>`<option value="${i}">${esc(x.label)}</option>`).join('');
    $('#src').value=idx;$('#src').closest('label').hidden=list.length<2;triedServers=new Set([idx]);
    $('#rate').value='1';vid.playbackRate=1;
    
    // Check if the source is an iframe
    const isIframe = list[idx].type === 'iframe';

    pl.hidden=false;
    pl.classList.remove('idle'); // Ensure player is visible
    
    if (isIframe) {     
        // 2. Hide native video element
        vid.style.display = 'none';

        // 3. Remove old iframe if exists
        const oldIframe = document.querySelector('#player iframe');
        if (oldIframe) oldIframe.remove();

        // 4. Create new iframe
        const iframe = document.createElement('iframe');
        iframe.src = list[idx].src;
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        iframe.style.border = 'none';
        iframe.allow = 'autoplay; fullscreen; picture-in-picture';
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = "no-referrer"; // Helps bypass some geo-blocks
        
        // 5. Append to player container
        pl.appendChild(iframe);

        // 6. Handle loading state
        iframe.onload = () => {
            $('#pspin').hidden = true;
            poke(); 
        };

        // 7. Fake paint/poke since iframe doesn't trigger video events
        paint();
        poke();
    } else {
        // Original logic for direct video files
        vid.style.display = 'block';
        pl.style.height = ''; // Reset height for normal video
        setSource(idx,false);
        paint();
        poke();
    }
}


function fullscreen(){
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 else if(pl.requestFullscreen)pl.requestFullscreen().catch(()=>{});
}

// UPDATED exit function to clean up iframes
function exit(){
    record(true);vid.pause();
    if(hls){hls.destroy();hls=null}
    vid.removeAttribute('src');vid.load();

    // Clean up iframe if present
    const iframe = document.querySelector('#player iframe');
    if (iframe) iframe.remove();

    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    clearTimeout(idleT);pl.hidden=true;setMenu(false);render();
}
vid.addEventListener('timeupdate',()=>{paint();record()});
['play','pause','ended','volumechange','loadedmetadata','durationchange'].forEach(ev=>vid.addEventListener(ev,()=>{paint();poke();if(ev==='ended')record(true)}));
vid.addEventListener('waiting',()=>{$('#pspin').hidden=false});
['playing','canplay','seeked'].forEach(ev=>vid.addEventListener(ev,()=>{$('#pspin').hidden=true}));
vid.addEventListener('error',()=>{if(vid.getAttribute('src'))fail()});
vid.addEventListener('click',()=>{if(pl.classList.contains('idle')){poke()}else toggle()});
['pointermove','pointerdown','touchstart'].forEach(ev=>pl.addEventListener(ev,poke,{passive:true}));
const flip=(arr,id)=>arr.includes(id)?arr.filter(x=>x!==id):[...arr,id];

// SEARCH HISTORY
const addHist=q=>{q=q.trim();if(!q)return;state.history=[q,...state.history.filter(h=>h.toLowerCase()!==q.toLowerCase())].slice(0,10);save()};
const histItems=f=>state.history.filter(h=>!f||h.toLowerCase().includes(f)).map(h=>`<div class="hi"><button class="hq" data-hq="${encodeURIComponent(h)}">${esc(h)}</button><button class="hx" data-hx="${encodeURIComponent(h)}" aria-label="Remove ${esc(h)} from history">${CLOSE}</button></div>`).join('');
function refreshHist(){
 $('#hclear').classList.toggle('has',state.history.length>0);
 const h=histItems($('#search').value.trim().toLowerCase());
 $('#hist').innerHTML=h;$('#hist').classList.toggle('has',!!h);
 const ph=$('#phist'),pi=$('#psearch');
 if(ph&&pi){ph.innerHTML=pi.value.trim()?'':(state.history.length?`<h2 style="padding:18px 0 4px">Recent searches</h2>${histItems('')}`:'<p class="empty" style="padding:18px 0">No recent searches</p>');$('#pclear').hidden=!state.history.length}
}
function searchPage(){
 if(!$('#psearch')){
  app.innerHTML=`<div class="top sp"><div class="sbar"><input id="psearch" type="search" placeholder="Search movies and shows" aria-label="Search" autocomplete="off"><button class="lnk" id="pclear" data-hclear>Clear all</button></div><div id="phist"></div><div id="sres"></div></div>`;
  const i=$('#psearch');i.value=pq;
  i.oninput=()=>{pq=i.value;searchPage()};
  i.onkeydown=e=>{if(e.key==='Enter'){addHist(i.value);i.blur();refreshHist()}};
 }
 const q=$('#psearch').value.trim().toLowerCase(),l=q?found(q):[];
 $('#sres').innerHTML=q?`<h2 style="padding:18px 0 0">Search results</h2>`+(l.length?`<div class="grid" style="padding-left:0;padding-right:0">${l.map(m=>card(m)).join('')}</div>`:'<p class="empty" style="padding-left:0;padding-right:0">No matches. Try a genre such as Comedy.</p>'):'';
 refreshHist();
}
document.addEventListener('click',e=>{
 const t=e.target.closest('button,.card');
 if(!t)return;
 const d=t.dataset;
 if('hq' in d){const q=decodeURIComponent(d.hq),p=$('#psearch');addHist(q);if(p){p.value=q;pq=q;searchPage()}else{$('#search').value=q;render();refreshHist()}}
 else if('hx' in d){const q=decodeURIComponent(d.hx);state.history=state.history.filter(h=>h!==q);save();refreshHist()}
 else if('hclear' in d){state.history=[];save();refreshHist()}
 else if(d.open){const pi=$('#psearch');addHist(pi?pi.value:$('#search').value);open(+d.open)}
 else if(d.play)play(+d.play,d.ep);
 else if(d.yt)openTrailer(d.yt);
 else if(d.list||d.like){
  const key=d.list?'list':'liked';
  state[key]=flip(state[key],+(d.list||d.like));save();render();
 }else if('back' in d){history.length>1?history.back():go('home')}
 else if('slide' in d){slideTo(+d.slide);autoplay()}
 else if('clear' in d){
  if(d.clear==='edit')clearMode=true;
  else if(d.clear==='all'){document.querySelectorAll('.card.cw[data-cid]').forEach(c=>delete state.progress[c.dataset.cid]);clearMode=false;save()}
  else clearMode=false;
  render();
 }else if(d.remove){delete state.progress[d.remove];save();render()}
 else if(d.dir){const r=t.parentElement.querySelector('.row');r.scrollBy({left:+d.dir*r.clientWidth*.85,behavior:'smooth'})}
});
const totop=$('#totop');
const toTop=o=>scrollTo(o);
addEventListener('scroll',()=>totop.classList.toggle('show',scrollY>500),{passive:true});
totop.onclick=()=>toTop({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
let tx=0;
app.addEventListener('touchstart',e=>{tx=e.touches[0].clientX},{passive:true});
app.addEventListener('touchend',e=>{
 if(!e.target.closest('.big'))return;
 const dx=e.changedTouches[0].clientX-tx;
 if(Math.abs(dx)>50){slideTo(hi+(dx<0?1:-1));autoplay()}
});
document.addEventListener('scroll',e=>{const r=e.target;if(r.classList&&r.classList.contains('row'))updArrows(r.parentElement)},true);
addEventListener('resize',initArrows);
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('card')){e.preventDefault();e.target.click()}});
// TRAILER PREVIEW: hover a Continue watching card for 1.5s to play its trailer
const trailers={},canHover=matchMedia('(hover:hover)').matches&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
let hov=null,hovTimer;
function trailerKey(m){
 return trailers[m.id]||(trailers[m.id]=(async()=>{
  try{const kind=m.type==='series'?'tv':'movie',d=await api(`${kind}/${(m.id-(kind==='tv'?1:0))/2}/videos`);
   const yt=d.results.filter(v=>v.site==='YouTube');
   const v=yt.find(v=>v.type==='Trailer'&&v.official)||yt.find(v=>v.type==='Trailer')||yt.find(v=>v.type==='Teaser')||yt[0];
   return v?v.key:''}catch(e){return ''}
 })());
}
function stopTrailer(){clearTimeout(hovTimer);document.querySelectorAll('.card .tr').forEach(f=>f.remove())}
function hoverCard(c){
 if(c===hov)return;
 stopTrailer();hov=c;
 if(!c||!canHover||innerWidth<=768||c.classList.contains('editing'))return;
 const m=byId[c.dataset.cid];if(!m)return;
 const keyP=trailerKey(m);
 hovTimer=setTimeout(async()=>{
  const key=await keyP;
  if(hov!==c||!key)return;
  const f=document.createElement('iframe');
  f.className='tr';f.tabIndex=-1;f.allow='autoplay; encrypted-media';f.setAttribute('aria-hidden','true');
  f.src=`https://www.youtube.com/embed/${key}?autoplay=1&mute=1&controls=0&disablekb=1&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3&loop=1&playlist=${key}`;
  f.onload=()=>f.classList.add('on');
  c.insertBefore(f,c.querySelector('.ov'));
 },1500);
}
document.addEventListener('mouseover',e=>hoverCard(e.target.closest?e.target.closest('.card.cw'):null));
document.documentElement.addEventListener('mouseleave',()=>hoverCard(null));
$('#back').onclick=exit;
$('#toggle').onclick=toggle;
$('#b10').onclick=()=>skip(-10);$('#f10').onclick=()=>skip(10);
$('#mute').onclick=()=>{vid.muted=!vid.muted;poke()};
$('#vol').oninput=e=>{vid.volume=+e.target.value;vid.muted=vid.volume===0};
$('#rate').onchange=e=>{vid.playbackRate=+e.target.value;poke()};
$('#src').onchange=e=>{saveServer(+e.target.value);triedServers=new Set([+e.target.value]);setSource(+e.target.value,true)};
$('#fs').onclick=fullscreen;
$('#pip').onclick=()=>{if(document.pictureInPictureElement)document.exitPictureInPicture();else vid.requestPictureInPicture&&vid.requestPictureInPicture().catch(()=>{})};
const setMenu=o=>{$('#pset').hidden=!o;$('#gear').classList.toggle('open',o);$('#gear').setAttribute('aria-expanded',o);poke()};
$('#gear').onclick=()=>setMenu($('#pset').hidden);
pl.addEventListener('pointerdown',e=>{if(!$('#pset').hidden&&!e.target.closest('#pset,#gear'))setMenu(false)});
$('#seek').addEventListener('input',e=>{seeking=true;if(vid.duration)vid.currentTime=e.target.value/1000*vid.duration;paint()});
$('#seek').addEventListener('change',()=>{seeking=false;poke()});
document.addEventListener('keydown',e=>{
 if(pl.hidden)return;
 if(e.target.matches&&e.target.matches('select'))return;
 const k=e.key;
 if(k==='Escape'){if(!document.fullscreenElement)exit()}
 else if(k===' '||k==='k'){e.preventDefault();toggle()}
 else if(k==='ArrowRight'||k==='l'){e.preventDefault();skip(10)}
 else if(k==='ArrowLeft'||k==='j'){e.preventDefault();skip(-10)}
 else if(k==='ArrowUp'){e.preventDefault();vid.volume=Math.min(1,vid.volume+.1);$('#vol').value=vid.volume;poke()}
 else if(k==='ArrowDown'){e.preventDefault();vid.volume=Math.max(0,vid.volume-.1);$('#vol').value=vid.volume;poke()}
 else if(k==='m'){vid.muted=!vid.muted;poke()}
 else if(k==='f')fullscreen();
});
$('#search').oninput=()=>{render();refreshHist()};
$('#search').onfocus=refreshHist;
$('#search').onkeydown=e=>{if(e.key==='Enter'){addHist(e.target.value);refreshHist()}};
['#hist','#hclear'].forEach(k=>$(k).addEventListener('mousedown',e=>e.preventDefault()));
const sb=$('#searchbtn'),hd=document.querySelector('header');
// On phones keep the nav a direct child of body so Safari doesn't composite a fixed element inside a fixed header
const navEl=document.querySelector('nav'),pm=matchMedia('(max-width:768px)');
const placeNav=()=>{if(pm.matches)document.body.appendChild(navEl);else hd.insertBefore(navEl,$('#sw'))};
pm.addEventListener('change',placeNav);placeNav();
sb.onclick=()=>{pq='';if(view()!=='search')go('search');render();const i=$('#psearch');if(i)i.focus()};
addEventListener('popstate',route);
refreshHist();
load();
// Header shrinks and moves up once the page is scrolled
const shrink=()=>document.body.classList.toggle('scrolled',scrollY>20);
addEventListener('scroll',shrink,{passive:true});shrink();
