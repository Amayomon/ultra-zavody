{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const okUrl=u=>typeof u==='string'&&/^https:\/\//i.test(u);
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:null};
const fmt=(n,d=0)=>n==null?'':n.toLocaleString('cs-CZ',{maximumFractionDigits:d});
const MON=['led','úno','bře','dub','kvě','čvn','čvc','srp','zář','říj','lis','pro'];
const WD=['neděle','pondělí','úterý','středa','čtvrtek','pátek','sobota'];
const ST={zvazuju:'Zvažuje',prihlasen:'Přihlášen/a',odbehnuto:'Odběhnuto'};
const STR={zvazuju:'Chce jít',prihlasen:'Jde',odbehnuto:'Proběhnuto'};
const OPT={race:{zvazuju:'Zvažuju',prihlasen:'Přihlášen/a',odbehnuto:'Odběhnuto'},route:{zvazuju:'Chci jít',prihlasen:'Jdu',odbehnuto:'Proběhnuto'}};
const isRoute=r=>r.kind==='route';
const REG={soon:'Registrace ještě neotevřena',open:'Registrace otevřená',lottery:'Losování',full:'Vyprodáno'};
const today=()=>{const d=new Date();d.setHours(0,0,0,0);return d};
const parseD=s=>{if(!s)return null;const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const days=s=>{const d=parseD(s);return d?Math.round((d-today())/864e5):null};
const inDays=n=>n===0?'dnes':n===1?'zítra':n>0?`za ${n} ${n<5?'dny':'dní'}`:`před ${-n} ${-n===1?'dnem':'dny'}`;
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};

let races=[],ucast=[],people=[],me=store.get('uz_name')||'',filter='up',kindF='',editing=null,pendingTrack=null,pendingFile=null,loaded=false;

/* ---------- API ---------- */
async function api(path,opt={}){
  const r=await fetch(path,{method:opt.method||'GET',headers:opt.body?{'Content-Type':'application/json'}:{},body:opt.body?JSON.stringify(opt.body):undefined,credentials:'same-origin'});
  if(r.status===401){showLogin();throw new Error('unauthorized')}
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(j.error||'error');e.code=j.error;e.status=r.status;throw e}
  return j;
}
async function load(){
  try{const d=await api('/api/data');races=d.races||[];ucast=d.ucast||[];people=d.people||[];loaded=true;render()}
  catch(e){if(e.message==='unauthorized')return;if(e.code==='not_configured'){$('#status').textContent='Stránka ještě není nastavená: chybí heslo nebo databáze ve Vercelu.'}else if(!loaded)$('#status').textContent='Závody se nepodařilo načíst. Zkus obnovit stránku.'}
}

/* ---------- Přihlášení a jméno ---------- */
function showLogin(){$('#gateLogin').classList.add('open');$('#gateName').classList.remove('open');setTimeout(()=>$('#loginForm').elements.password.focus(),50)}
function showName(){
  const sel=$('#nameForm').elements.pick;
  sel.innerHTML='<option value="">Vyber ze seznamu…</option>'+people.map(p=>`<option ${p===me?'selected':''}>${esc(p)}</option>`).join('');
  sel.style.display=people.length?'':'none';$('#nameErr').textContent='';$('#gateName').classList.add('open');
}
function setMe(n){me=n;store.set('uz_name',n);$('#meName').textContent=n;$('#meBar').hidden=false}
$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;$('#loginErr').textContent='';
  try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:f.elements.password.value})});
    if(r.ok){f.reset();$('#gateLogin').classList.remove('open');await start()}
    else $('#loginErr').textContent=r.status===429?'Moc pokusů. Zkus to za 15 minut.':r.status===500?'Stránka ještě není nastavená ve Vercelu.':'Špatné heslo.';
  }catch(err){$('#loginErr').textContent='Nepodařilo se spojit se serverem.'}finally{b.disabled=false}
});
$('#nameForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,n=(f.elements.newName.value.trim()||f.elements.pick.value).replace(/\s+/g,' ').slice(0,40);
  if(!n){$('#nameErr').textContent='Vyber nebo napiš jméno.';return}
  if(n.includes('|')){$('#nameErr').textContent='Jméno nesmí obsahovat znak |.';return}
  try{await api('/api/people',{method:'POST',body:{name:n}});if(!people.includes(n))people.push(n)}catch(err){}
  setMe(n);f.reset();$('#gateName').classList.remove('open');render();
});
$('#changeMe').addEventListener('click',showName);
$('#logout').addEventListener('click',async()=>{try{await fetch('/api/logout',{method:'POST'})}catch(e){}races=[];ucast=[];render();showLogin()});

function toast(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.display='none',3200)}

/* ---------- Vrstevnice v hlavičce ---------- */
{const s=$('#topo');let p='';for(let k=0;k<14;k++){let d='';for(let x=0;x<=1200;x+=40){const y=40+k*20+Math.sin(x/140+k*.7)*18+Math.sin(x/53+k)*7;d+=(x?'L':'M')+x+' '+y.toFixed(1)}p+=`<path d="${d}" fill="none" stroke="${k%5===4?'#4a525a':'#363c42'}" stroke-width="${k%5===4?1.6:1}"/>`}
p+='<circle cx="1010" cy="120" r="5" fill="#ff5a1f"/><circle cx="1010" cy="120" r="14" fill="none" stroke="#ff5a1f" stroke-opacity=".5"/>';s.innerHTML=p}

/* ---------- GPX ---------- */
function hav(a,b){const R=6371,r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r;const h=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
function parseGpx(txt){
  const x=new DOMParser().parseFromString(txt,'application/xml');
  let n=[...x.getElementsByTagName('trkpt')];if(!n.length)n=[...x.getElementsByTagName('rtept')];
  const p=n.map(e=>{const el=e.getElementsByTagName('ele')[0];return[+e.getAttribute('lat'),+e.getAttribute('lon'),el?+el.textContent:null]}).filter(q=>isFinite(q[0])&&isFinite(q[1]));
  if(p.length<2)throw new Error('V souboru nejsou body trasy.');
  let km=0;const cum=[0];for(let i=1;i<p.length;i++){km+=hav(p[i-1],p[i]);cum.push(km)}
  let up=0;const e=p.map(q=>q[2]);if(e.every(v=>v!=null)){const sm=e.map((_,i)=>{let s=0,c=0;for(let j=Math.max(0,i-3);j<=Math.min(e.length-1,i+3);j++){s+=e[j];c++}return s/c});for(let i=1;i<sm.length;i++){const d=sm[i]-sm[i-1];if(d>0)up+=d}}
  const step=Math.max(1,Math.ceil(p.length/600)),pts=[],add=i=>pts.push([+p[i][0].toFixed(5),+p[i][1].toFixed(5),p[i][2]==null?null:Math.round(p[i][2]),+cum[i].toFixed(2)]);
  for(let i=0;i<p.length;i+=step)add(i);const L=p.length-1;if(L%step!==0)add(L);
  return{pts,km:+km.toFixed(1),dplus:Math.round(up)};
}
async function gzipB64(file){
  if(typeof CompressionStream==='undefined')return null;
  const buf=new Uint8Array(await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s='';for(let i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));
  return btoa(s);
}
function routeSvg(t){
  const P=t.pts.filter(q=>Array.isArray(q)&&isFinite(q[0])&&isFinite(q[1]));if(P.length<2)return'';
  const la0=P.reduce((s,q)=>s+q[0],0)/P.length,c=Math.cos(la0*Math.PI/180);
  const X=P.map(q=>q[1]*c),Y=P.map(q=>-q[0]);
  const x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y),W=240,H=150,sc=Math.min((W-16)/((x1-x0)||1e-6),(H-16)/((y1-y0)||1e-6));
  const ox=(W-(x1-x0)*sc)/2,oy=(H-(y1-y0)*sc)/2,px=i=>[(ox+(X[i]-x0)*sc).toFixed(1),(oy+(Y[i]-y0)*sc).toFixed(1)];
  const d=P.map((q,i)=>(i?'L':'M')+px(i).join(' ')).join(''),s=px(0),e=px(P.length-1);
  let prof='';const E=P.filter(q=>q[2]!=null);
  if(E.length>1){const mx=E[E.length-1][3]||1,lo=Math.min(...E.map(q=>q[2])),hi=Math.max(...E.map(q=>q[2])),r=(hi-lo)||1;
    const pl=E.map(q=>((q[3]/mx)*300).toFixed(1)+' '+(64-((q[2]-lo)/r)*54).toFixed(1)).join(' L');
    prof=`<svg viewBox="0 0 300 70" preserveAspectRatio="none" role="img" aria-label="Výškový profil ${esc(lo)}–${esc(hi)} m"><path d="M0 70 L${pl} L300 70Z" fill="var(--or)" fill-opacity=".18"/><path d="M${pl}" fill="none" stroke="var(--or)" stroke-width="1.6" vector-effect="non-scaling-stroke"/><text x="4" y="12" font-size="11" fill="var(--mute)">${esc(hi)} m</text></svg>`}
  return`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trasa závodu"><path d="${d}" fill="none" stroke="var(--line)" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/><circle cx="${s[0]}" cy="${s[1]}" r="5" fill="var(--or)"/><circle cx="${e[0]}" cy="${e[1]}" r="4" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/></svg>`+(prof||'<div></div>');
}

/* ---------- Vykreslení ---------- */
const nm=n=>n===me?'Ty':n;
function view(){
  const q=$('#q').value.trim().toLowerCase(),[dl,dh]=($('#dist').value||'0-99999').split('-').map(Number);
  const mine=new Set(ucast.filter(u=>u.name===me).map(u=>u.race));
  return races.filter(r=>{const n=days(r.date);
    if(kindF&&(isRoute(r)?'route':'race')!==kindF)return false;
    if(filter==='up'&&n!=null&&n<0)return false;if(filter==='past'&&!(n!=null&&n<0))return false;if(filter==='mine'&&!mine.has(r.id))return false;
    if($('#dist').value){const k=num(r.km);if(k==null||k<dl||k>=dh)return false}
    if(q&&!(`${r.name} ${r.place}`.toLowerCase().includes(q)))return false;return true})
   .sort((a,b)=>{const x=a.date||'9999',y=b.date||'9999';return filter==='past'?y.localeCompare(x):x.localeCompare(y)});
}
function card(r){
  const d=parseD(r.date),n=days(r.date),dd=r.regDeadline?days(r.regDeadline):null;
  const rt=isRoute(r),SL=rt?STR:ST;const ppl=ucast.filter(u=>u.race===r.id&&SL[u.status]);const my=ppl.find(u=>u.name===me);
  const stats=[[r.km,'km',1],[r.dplus,'m D+',0],[r.limitH,'h limit',1]].filter(s=>num(s[0])!=null).map(s=>`<div class="stat"><b>${esc(fmt(num(s[0]),s[2]))}</b><span>${s[1]}</span></div>`).join('')+(r.price?`<div class="stat"><b>${esc(r.price)}</b><span>startovné</span></div>`:'');
  const tags=[];
  if(REG[r.reg])tags.push(`<span class="tag">${esc(REG[r.reg])}</span>`);
  if(r.regDeadline){const dt=parseD(r.regDeadline);const t=`Uzávěrka ${dt.getDate()}. ${dt.getMonth()+1}. ${dt.getFullYear()}`;
    tags.push(dd<0?`<span class="tag closed">${esc(t)}</span>`:`<span class="tag ${dd<=14?'warn':''}">${esc(t)} · ${esc(inDays(dd))}</span>`)}
  if(r.itra)tags.push(`<span class="tag">${esc(r.itra)}</span>`);if(r.qual)tags.push(`<span class="tag">${esc(r.qual)}</span>`);
  const links=[okUrl(r.web)?`<a class="btn ghost sm" href="${esc(r.web)}" target="_blank" rel="noopener">Web</a>`:'',
    okUrl(r.mapUrl)?`<a class="btn ghost sm" href="${esc(r.mapUrl)}" target="_blank" rel="noopener">Mapa</a>`:'',
    r.hasGpx?`<a class="btn ghost sm" href="/api/gpx?id=${encodeURIComponent(r.id)}">GPX</a>`:''].join('');
  const sel=me?`<select data-st="${esc(r.id)}" aria-label="Moje účast"><option value="">Moje účast…</option>${Object.entries(OPT[rt?'route':'race']).map(([k,v])=>`<option value="${k}" ${my&&my.status===k?'selected':''}>${v}</option>`).join('')}${my?'<option value="x">Nejdu</option>':''}</select>`:'';
  const route=r.track&&Array.isArray(r.track.pts)?routeSvg(r.track):'';
  return`<article class="race ${rt?'trasa':''} ${n!=null&&n<0?'past':''}">
  <div class="date">${d?`<div class="w">${WD[d.getDay()]}</div><div class="d">${d.getDate()}</div><div class="m">${MON[d.getMonth()]} ${d.getFullYear()}</div><div class="in">${esc(inDays(n))}</div>`:rt?'<div class="w">trasa</div><div class="m">zatím bez termínu</div>':'<div class="m">bez data</div>'}</div>
  <div class="body">
    <div>${rt?'<span class="kindtag">Naše trasa</span>':''}<h2>${esc(r.name)}</h2>${r.place?`<div class="place">${esc(r.place)}</div>`:''}</div>
    ${stats?`<div class="stats">${stats}</div>`:''}
    ${tags.length?`<div class="meta">${tags.join('')}</div>`:''}
    ${r.notes?`<p class="notes">${esc(r.notes)}</p>`:''}
    ${ppl.length?`<div class="people">${ppl.map(u=>`<span class="who ${esc(u.status)}">${esc(nm(u.name))} · ${esc(SL[u.status])}</span>`).join('')}</div>`:''}
    <div class="acts">${sel}${links}<button class="btn ghost sm" data-ed="${esc(r.id)}" type="button">Upravit</button></div>
  </div>
  <div class="route">${route||`<div class="none">${okUrl(r.mapUrl)?'Trasa je v odkazu na mapu.':'Bez trasy.'}<br>GPX nahraješ přes Upravit.</div>`}</div>
</article>`;
}
function render(){
  const v=view();
  $('#list').innerHTML=v.map(card).join('');
  const st=$('#status');
  if(!loaded){st.style.display='block'}
  else if(!races.length){st.className='empty';st.style.display='block';st.textContent='Zatím tu nic není. Přidej první závod nebo trasu tlačítkem nahoře.'}
  else if(!v.length){st.className='empty';st.style.display='block';st.textContent='Filtru nic neodpovídá.'}
  else st.style.display='none';
  const up=races.filter(r=>{const n=days(r.date);return n!=null&&n>=0}).sort((a,b)=>a.date.localeCompare(b.date));
  const mineUp=up.find(r=>ucast.some(u=>u.race===r.id&&u.name===me&&u.status==='prihlasen'));const nx=mineUp||up[0];
  $('#next').innerHTML=nx?`<small>${mineUp?'Tvůj další start':'Nejbližší v seznamu'}</small><b>${esc(nx.name)}</b><div class="cd">${esc(inDays(days(nx.date)))}${num(nx.km)!=null?' · '+esc(fmt(num(nx.km),1))+' km':''}</div>`:'<small>Další start</small><b>Zatím nic v plánu</b><div class="cd">&nbsp;</div>';
}

/* ---------- Formulář ---------- */
const F=$('#form');
function setKind(k){F.classList.toggle('route',k==='route');$('#dateLbl').textContent=k==='route'?'Plánovaný termín (nepovinné)':'Termín *';$('#webLbl').textContent=k==='route'?'Odkaz (Strava, článek…)':'Web závodu';
  $('#ftitle').textContent=(editing?'Upravit ':'Nov')+(k==='route'?(editing?'trasu':'á trasa'):(editing?'závod':'ý závod'));$('#delBtn').textContent=k==='route'?'Smazat trasu':'Smazat závod';
  F.elements.name.placeholder=k==='route'?'Např. Hřebenovka Jizerky':'';F.elements.place.placeholder=k==='route'?'Např. start Harrachov, cíl Liberec':'Např. Krkonoše, CZ'}
function openForm(r,kind){
  editing=r||null;pendingTrack=null;pendingFile=null;F.reset();$('#gpxInfo').textContent='';
  const k=r?(isRoute(r)?'route':'race'):(kind||'race');F.elements.kind.value=k;$('#delBtn').hidden=!r;$('#delBtn').dataset.arm='';setKind(k);
  $('#rmWrap').style.display=r&&r.track?'flex':'none';
  if(r){for(const k of['name','place','date','km','dplus','limitH','price','regDeadline','reg','itra','qual','web','mapUrl','notes'])if(F.elements[k])F.elements[k].value=r[k]??'';
    if(r.track)$('#gpxInfo').textContent=`Uložená trasa${r.gpxName?' '+r.gpxName:''}: ${fmt(r.track.km,1)} km, ${fmt(r.track.dplus)} m D+. Nový soubor ji nahradí.`}
  $('#ov').classList.add('open');F.elements.name.focus();
}
function closeForm(){$('#ov').classList.remove('open');editing=null}
for(const el of F.querySelectorAll('input[name=kind]'))el.addEventListener('change',()=>setKind(F.elements.kind.value));
F.elements.gpx.addEventListener('change',async e=>{
  const f=e.target.files[0];pendingTrack=null;pendingFile=null;if(!f)return;
  try{pendingTrack=parseGpx(await f.text());pendingFile=f;
    $('#gpxInfo').textContent=`Načteno: ${fmt(pendingTrack.km,1)} km, ${fmt(pendingTrack.dplus)} m D+ (${pendingTrack.pts.length} bodů).`;
    if(!F.elements.km.value)F.elements.km.value=pendingTrack.km;if(!F.elements.dplus.value)F.elements.dplus.value=pendingTrack.dplus;
  }catch(err){$('#gpxInfo').textContent='GPX se nepodařilo přečíst: '+err.message}
});
F.addEventListener('submit',async e=>{
  e.preventDefault();
  const v=k=>F.elements[k].value.trim();
  const kind=F.elements.kind.value==='route'?'route':'race';
  if(!v('name'))return toast('Vyplň název.');if(kind==='race'&&!v('date'))return toast('Vyplň termín závodu.');
  for(const k of['web','mapUrl'])if(v(k)&&!okUrl(v(k)))return toast('Odkazy musí začínat https://');
  const race={id:editing?editing.id:undefined,kind};
  for(const k of['name','place','date','price','regDeadline','reg','itra','qual','web','mapUrl','notes'])race[k]=v(k);
  for(const k of['km','dplus','limitH'])race[k]=num(v(k));
  if(kind==='route'){for(const k of['price','regDeadline','reg','itra','qual'])race[k]='';race.limitH=null}
  const body={race,by:me};
  const b=$('#save');b.disabled=true;b.textContent='Ukládám…';
  try{
    if(pendingTrack){body.track=pendingTrack;body.gpxName=pendingFile.name.slice(0,80);
      try{const g=await gzipB64(pendingFile);if(g&&g.length<=3500000)body.gpx=g;else if(g)toast('GPX je moc velké na uložení, trasa se jen vykreslí.')}catch(err){}}
    else if(F.elements.removeGpx.checked)body.removeGpx=true;
    await api('/api/race',{method:'POST',body});
    closeForm();toast('Uloženo.');await load();
  }catch(err){if(err.message!=='unauthorized')toast(err.status===413?'Soubor je moc velký.':'Uložení se nepovedlo, zkus to znovu.')}
  finally{b.disabled=false;b.textContent='Uložit'}
});
$('#delBtn').addEventListener('click',async e=>{
  const b=e.currentTarget;if(!editing)return;
  if(!b.dataset.arm){b.dataset.arm='1';b.textContent='Opravdu smazat?';return}
  try{await api('/api/race?id='+encodeURIComponent(editing.id),{method:'DELETE'});closeForm();toast('Smazáno.');await load()}catch(err){if(err.message!=='unauthorized')toast('Smazání se nepovedlo.')}
});
$('#cancel').addEventListener('click',closeForm);
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')closeForm()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#ov').classList.contains('open'))closeForm()});
$('#addBtn').addEventListener('click',()=>openForm(null,'race'));
$('#addRoute').addEventListener('click',()=>openForm(null,'route'));
$('#list').addEventListener('click',e=>{const b=e.target.closest('[data-ed]');if(b){const r=races.find(x=>x.id===b.dataset.ed);if(r)openForm(r)}});
$('#list').addEventListener('change',async e=>{
  const s=e.target.closest('[data-st]');if(!s||!me)return;
  s.disabled=true;try{await api('/api/ucast',{method:'POST',body:{raceId:s.dataset.st,name:me,status:s.value==='x'?null:s.value||null}});await load()}catch(err){if(err.message!=='unauthorized')toast('Nepodařilo se uložit účast.')}finally{s.disabled=false}
});
$('#chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;filter=b.dataset.f;for(const c of $('#chips').querySelectorAll('.chip'))c.setAttribute('aria-pressed',c===b);render()});
$('#kinds').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;kindF=b.dataset.k;for(const c of $('#kinds').querySelectorAll('.chip'))c.setAttribute('aria-pressed',c===b);render()});
$('#dist').addEventListener('change',render);$('#q').addEventListener('input',render);

/* ---------- Start ---------- */
async function start(){
  await load();
  if(!loaded)return;
  if(me)setMe(me);else showName();
}
setInterval(()=>{if(document.visibilityState==='visible'&&loaded&&!$('#ov').classList.contains('open'))load()},30000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&loaded)load()});
(async()=>{
  try{const r=await fetch('/api/login');const j=await r.json().catch(()=>({}));
    if(r.status===500){$('#status').textContent='Stránka ještě není nastavená: chybí heslo nebo databáze ve Vercelu.';return}
    if(j.authed)start();else showLogin();
  }catch(e){$('#status').textContent='Nepodařilo se spojit se serverem.'}
})();
}
