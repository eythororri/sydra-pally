/* Syðra-Pally – tippleikur fyrir HM í pílu 2026/27 (GitHub Pages + Supabase) */
{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const isNum=v=>typeof v==='number'&&isFinite(v);
const CFG=window.SYDRA_CONFIG||{};
const FT={1:3,2:3,3:4,4:4,5:5,6:6,7:7};
const RN={1:'1. umferð',2:'2. umferð',3:'3. umferð',4:'4. umferð',5:'8 manna úrslit',6:'Undanúrslit',7:'Úrslitaleikur'};
/* Meðaltal ársins 2026, tíu efstu (dartsnews.com, staða 6. ágúst 2026) */
const AVG={'Luke Littler':101.86,'Luke Humphries':101.07,'Gerwyn Price':99.37,'Gary Anderson':98.67,'Chris Dobey':97.66,'Wessel Nijman':97.64,'Michael van Gerwen':96.84,'Kevin Doets':96.57,'Dirk van Duijvenbode':96.05,'Jonny Clayton':96.02};
const FACTS=['Á síðasta HM voru 678 hámörk (180) í fyrstu 95 leikjunum – rúmlega 7 í leik.',
'Hæsta leikmeðaltalið á síðasta HM átti Gian van Veen: 108,28 í 2. umferð.',
'Luke Littler er ríkjandi heimsmeistari og hefur unnið tvö ár í röð (2025 og 2026).',
'Hæsta meðaltal á Pro Tour 2026: Andrew Gilding með 118,66 í 6–0 sigri á Joe Cullen.',
'Í 1. og 2. umferð þarf 3 sett til að vinna, í 3. og 4. umferð 4 sett og 7 sett í úrslitaleiknum.',
'Í oddasetti þarf að vinna með tveimur leggjum; staðan 5–5 fer í bráðabana.',
'Kevin Doets og Wessel Nijman hafa hvor um sig hent þremur 110+ meðaltölum á Pro Tour 2026.',
'Metið í 180 á einu HM er 1.127, sett í fyrra.'];
const WD=['sunnudagur','mánudagur','þriðjudagur','miðvikudagur','fimmtudagur','föstudagur','laugardagur'];
const SWD=['Sun','Mán','Þri','Mið','Fim','Fös','Lau'];
const MO=['jan.','feb.','mars','apríl','maí','júní','júlí','ág.','sept.','okt.','nóv.','des.'];
const dparts=d=>d.split('-').map(Number);
const dow=d=>{const [y,m,da]=dparts(d);return new Date(Date.UTC(y,m-1,da)).getUTCDay()};
const dayLabel=d=>{const w=WD[dow(d)],[,m,da]=dparts(d);return w[0].toUpperCase()+w.slice(1)+' '+da+'. '+MO[m-1]};
const shortDay=d=>{const [,m,da]=dparts(d);return SWD[dow(d)]+' '+da+'. '+MO[m-1]};
const left=ms=>{const m=Math.max(0,Math.floor(ms/60000)),d=Math.floor(m/1440),h=Math.floor(m%1440/60),mm=m%60;return d?`${d} d ${h} klst`:h?`${h} klst ${mm} mín`:`${mm} mín`};
const fmt=n=>n.toFixed(2).replace('.',',');
const ymd=dt=>`${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}`;
const sname=p=>{const s=p.split(' ');return s.length>1?s.slice(1).join(' '):p};
const dash=s=>String(s||'').replace('-','–');

/* ---------- state ---------- */
let sb=null,me=null,isAdmin=false,loaded=false,loadErr='';
let SES=[],MBY={},TR={},PROF={},LB=[],TM=[],T180=[],TL=[];
let mine={m:{},c:{},long:{}},mineFor=null;
let curDay=null,tipDay=null,aSel=null,pending=false,authMode='in',brQ=null;
const LEAD=3600000; /* tipp lokast og birtast 1 klst fyrir lotu */
const lockAt=s=>s.at-LEAD;
const locked=s=>Date.now()>=lockAt(s);
const opensAt=s=>s.opens_at?new Date(s.opens_at).getTime():0;
const notOpen=s=>!locked(s)&&Date.now()<opensAt(s);
const fmtAt=ms=>{const dt=new Date(ms);const d=`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth()+1)}-${pad(dt.getUTCDate())}`;return`${dayLabel(d).toLowerCase()} kl. ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}`};
const longLock=()=>SES.length?Date.now()>=lockAt(SES[0]):false;
const ready=m=>!!(m.player_a&&m.player_b);
const nick=id=>PROF[id]||'Þátttakandi';
let SEED={},PLAYERS=[];

/* ---------- data ---------- */
async function all(table,cols='*'){let out=[],from=0;for(;;){const {data,error}=await sb.from(table).select(cols).range(from,from+999);if(error)throw error;out=out.concat(data);if(data.length<1000)return out;from+=1000}}
async function load(){
 try{
  const [s,m,tr,p,lb]=await Promise.all([all('sessions'),all('matches'),sb.from('tournament_result').select('*').maybeSingle(),all('profiles','id,nick'),all('leaderboard')]);
  if(tr.error)throw tr.error;
  MBY={};m.forEach(x=>MBY[x.id]=x);
  SES=s.map(x=>{const dt=new Date(x.starts_at);const d=`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth()+1)}-${pad(dt.getUTCDate())}`;
   return{...x,d,t:`${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}`,at:dt.getTime(),ms:m.filter(y=>y.session_id===x.id).sort((a,b)=>a.slot-b.slot)}}).sort((a,b)=>a.at-b.at);
  SEED={};m.forEach(x=>{if(x.seed_a)SEED[x.player_a]=x.seed_a;if(x.seed_b)SEED[x.player_b]=x.seed_b});
  PLAYERS=[...new Set(m.filter(x=>x.round===1).flatMap(x=>[x.player_a,x.player_b]).filter(Boolean))].sort((x,y)=>(SEED[x]||999)-(SEED[y]||999)||x.localeCompare(y));
  $('#pl').innerHTML=PLAYERS.map(x=>`<option value="${esc(x)}">`).join('');
  TR=tr.data||{};PROF={};p.forEach(x=>PROF[x.id]=x.nick);LB=lb;
  if(me){const [a,b,c]=await Promise.all([all('tips_match'),all('tips_180'),all('tips_long')]);TM=a;T180=b;TL=c;
   if(mineFor!==me){mineFor=me;mine={m:{},c:{},long:{}};
    TM.filter(x=>x.user_id===me).forEach(x=>mine.m[x.match_id]={pick:x.pick,score:x.score||''});
    T180.filter(x=>x.user_id===me).forEach(x=>mine.c[x.session_id]=x.guess);
    const l=TL.find(x=>x.user_id===me);if(l)mine.long={champion:l.champion||'',runner_up:l.runner_up||'',total_180:l.total_180,nine_darter:l.nine_darter}}}
  else{TM=[];T180=[];TL=[]}
  loaded=true;loadErr=''}catch(e){loadErr=e.message||String(e)}
 soft()}

/* ---------- views ---------- */
const VIEWS=[['stigatafla','Stigatafla'],['leikir','Leikir dagsins'],['tippid','Tippið'],['taflan','Taflan'],['stjorn','Stjórn']];
const view=()=>{const h=location.hash.slice(1);return VIEWS.some(v=>v[0]===h)&&(h!=='stjorn'||isAdmin)?h:'stigatafla'};
function tabs(){const v=view();$('#tabs').innerHTML=VIEWS.filter(x=>x[0]!=='stjorn'||isAdmin).map(([k,l])=>`<a href="#${k}" class="${k===v?'on':''}">${l}</a>`).join('')}
function topbar(){$('#who').innerHTML=me?`Skráð(ur) inn sem <b>${esc(nick(me))}</b> · <button class="lnk" data-act="out">Skrá út</button>`:`<a href="#tippid">Skrá inn / búa til aðgang</a>`}
function countdown(){const n=SES.find(s=>!locked(s));$('#cd').innerHTML=!SES.length?'Hleð dagskrá…':n?`<span>Næsta lota: ${esc(dayLabel(n.d))} kl. ${n.t}</span><span>Tippið lokar eftir <b>${left(lockAt(n)-Date.now())}</b></span>`:'<span>Mótinu er lokið – takk fyrir leikinn!</span>'}
const banner=()=>loadErr?`<div class="msg err">Næ ekki í gögnin: ${esc(loadErr)}</div>`:'';

function rBoard(){
 const rows=[...LB].sort((a,b)=>b.total-a.total||b.exact-a.exact||b.hits-a.hits||String(a.nick).localeCompare(String(b.nick)));
 const anyRes=SES.some(s=>s.ms.some(m=>m.winner));
 let h=banner()+`<div class="card"><h2>Stigatafla</h2><p class="mut sm" style="margin:0 0 8px">${anyRes?'Uppfærist um leið og úrslit eru skráð.':'Engin úrslit komin enn – fyrsti leikur 11. des. kl. 19:00.'}</p>`;
 if(!loaded)h+='<p class="mut">Hleð…</p>';
 else if(!rows.length)h+=`<p>Enginn hefur skráð sig enn. Farðu í <a href="#tippid">Tippið</a> og vertu fyrst(ur)!</p>`;
 else{let rk=0,prev=null;h+=`<table class="lb"><thead><tr><th>#</th><th>Nafn</th><th class="n">Leikir</th><th class="n">180</th><th class="n hide">Langtíma</th><th class="n">Stig</th></tr></thead><tbody>`+
  rows.map((r,i)=>{if(r.total!==prev){rk=i+1;prev=r.total}return`<tr class="${rk===1&&r.total>0?'first':''} ${r.user_id===me?'me':''}"><td class="rk">${rk}</td><td class="who">${esc(r.nick)}<small>${r.hits} réttir sigurvegarar · ${r.exact} nákvæm</small></td><td class="n">${r.match_pts}</td><td class="n">${r.pts_180}</td><td class="n hide">${r.long_pts}</td><td class="n tot">${r.total}</td></tr>`}).join('')+`</tbody></table>`}
 return h+`</div><div class="card"><details><summary>Hvernig stig eru gefin</summary><ul class="rules">
<li><b>Réttur sigurvegari:</b> 1 stig · <b>rétt úrslit í settum</b> líka: +2 aukastig (3 alls)</li>
<li><b>180 í lotu:</b> sá sem er næst réttri tölu fær 3 stig, næsti á eftir 1 stig (jafnir deila sæti)</li>
<li><b>Langtímaspár</b> (loka 11. des. kl. 18:00): heimsmeistari 10 · hinn úrslitaleikmaðurinn 5 · næst heildarfjölda 180 á mótinu 5 · níu pílu leikur já/nei 3</li>
<li>Hver dagur <b>opnar fyrir tipp 24 klst fyrir fyrsta leik dagsins</b> (föstudagurinn 11. des. er opinn strax).</li>
<li>Tipp fyrir hverja lotu lokast <b>klukkustund áður en hún hefst</b> – þá birtast tipp allra.</li>
<li>Jafnir að stigum raðast eftir fjölda nákvæmra úrslita.</li></ul></details></div>`}

const playerLine=p=>{const s=SEED[p],a=AVG[p],b=[];if(s)b.push(`(${s})`);if(a)b.push('meðaltal '+fmt(a));return`${esc(p)}${b.length?`<small>${b.join(' · ')}</small>`:''}`};
const scoreTxt=(m,side)=>{const [x,y]=String(m.score||'').split('-');if(!x)return'';return(m.winner===side)?`${x}–${y}`:`${y}–${x}`};
function moli(s){const known=s.ms.filter(ready).flatMap(m=>[m.player_a,m.player_b]).filter(p=>AVG[p]).sort((x,y)=>AVG[y]-AVG[x]);
 let t=known.length?`Meðaltal ársins 2026: ${known.map(p=>`${esc(sname(p))} ${fmt(AVG[p])}`).join(' · ')}. `:'';t+=FACTS[SES.indexOf(s)%FACTS.length];
 const note=String(s.note||'').trim();return`<div class="moli"><b>Tölfræðimoli</b><br>${t}${note?`<br>${esc(note)}`:''}</div>`}
function rDay(){
 if(!SES.length)return banner()+'<p class="mut">Hleð…</p>';
 const days=[...new Set(SES.map(s=>s.d))],today=ymd(new Date());
 if(!curDay||!days.includes(curDay))curDay=days.includes(today)?today:(days.find(d=>d>today)||days[days.length-1]);
 const di=days.indexOf(curDay);let h=banner()+`<div class="daynav"><button class="btn" data-act="day" data-d="${days[di-1]||''}" ${di?'':'disabled'} aria-label="Fyrri dagur">‹</button><h2>${esc(dayLabel(curDay))}${curDay===today?' · í dag':''}</h2><button class="btn" data-act="day" data-d="${days[di+1]||''}" ${di<days.length-1?'':'disabled'} aria-label="Næsti dagur">›</button></div>`;
 for(const s of SES.filter(x=>x.d===curDay)){const lk=locked(s);
  h+=`<section class="card ses"><header><span class="t">kl. ${s.t}</span><span class="tag">${[...new Set(s.ms.map(m=>m.round))].map(r=>RN[r]).join(' + ')}</span><span class="tag ${lk?'lk':''}">${lk?'Tippið lokað':'Opið – lokar eftir '+left(lockAt(s)-Date.now())}</span></header>`;
  for(const m of s.ms){if(!ready(m)){h+=`<div class="mr"><div class="p mut">Kemur í ljós</div><div class="sc pend">${RN[m.round]}</div><div class="p b mut">Kemur í ljós</div></div>`;continue}
   const w=m.winner;
   h+=`<div class="mr"><div class="p ${w?w==='a'?'win':'lose':''}">${playerLine(m.player_a)}</div><div class="sc ${w?'':'pend'}">${w?scoreTxt(m,'a'):'v'}</div><div class="p b ${w?w==='b'?'win':'lose':''}">${playerLine(m.player_b)}</div>`;
   if(lk){const pa=[],pb=[];TM.filter(t=>t.match_id===m.id).forEach(t=>{const c=`<span class="chip">${esc(nick(t.user_id))}${t.score?' '+esc(dash(t.score)):''}</span>`;(t.pick==='a'?pa:pb).push(c)});
    if(pa.length||pb.length)h+=`<div class="chips"><div>${pa.join('')}</div><div>${pb.join('')}</div></div>`}
   h+=`</div>`}
  const gs=T180.filter(x=>x.session_id===s.id).sort((a,b)=>a.guess-b.guess);
  h+=`<div class="c180"><span>180 í lotunni:</span> ${isNum(s.total_180)?`<span class="big">${s.total_180}</span>`:'<span class="mut">ekki komið</span>'}${lk&&gs.length?`<span class="sm mut">Tipp: ${gs.map(x=>esc(nick(x.user_id))+' '+x.guess).join(' · ')}</span>`:''}</div>`+moli(s)+`</section>`}
 if(!me)h+=`<p class="mut sm">Skráðu þig inn til að sjá hvað hinir tippuðu.</p>`;
 return h}

function rAuth(){
 const up=authMode==='up';
 return`<div class="card auth"><h2>${up?'Búa til aðgang':'Skrá inn'}</h2><p class="mut sm" style="margin:0 0 6px">${up?'Veldu nafnið sem birtist á stigatöflunni.':'Ekki með aðgang? Búðu hann til á 10 sekúndum.'}</p>
<form id="authf">${up?`<label class="f" for="an">Nafn á stigatöflunni</label><input type="text" id="an" maxlength="30" required placeholder="t.d. Siggi pílu" autocomplete="nickname">`:''}
<label class="f" for="ae">Netfang</label><input type="email" id="ae" required autocomplete="email">
<label class="f" for="ap">Lykilorð</label><input type="password" id="ap" required minlength="6" autocomplete="${up?'new-password':'current-password'}">
<p class="err-t" id="aerr" role="alert"></p>
<button class="btn pri" type="submit" style="width:100%">${up?'Búa til aðgang og byrja að tippa':'Skrá inn'}</button></form>
<p style="margin:14px 0 0;text-align:center"><button class="lnk" data-act="amode">${up?'Ertu með aðgang? Skrá inn':'Nýr hér? Búa til aðgang'}</button></p></div>`}

function scoreSel(m,val,dis,act,extra=''){const ft=FT[m.round];let o=`<option value="">Sett…</option>`;for(let k=0;k<ft;k++){const v=`${ft}-${k}`;o+=`<option value="${v}" ${val===v?'selected':''}>${ft}–${k}</option>`}return`<select data-act="${act}" ${extra} ${dis?'disabled':''} aria-label="Úrslit í settum">${o}</select>`}
const longDone=()=>{const L=mine.long;return!!(L.champion&&L.runner_up&&isNum(L.total_180)&&typeof L.nine_darter==='boolean')};
function dayDone(d){const ss=SES.filter(s=>s.d===d),ms=ss.flatMap(s=>s.ms.filter(ready));if(!ms.length)return false;return ms.every(m=>{const p=mine.m[m.id];return p&&p.pick&&p.score})&&ss.every(s=>isNum(mine.c[s.id]))}
function chips(days){const today=ymd(new Date());
 return`<button class="dc ${tipDay==='long'?'on':''} ${longDone()?'ok':''}" data-act="tday" data-d="long">Langtímaspá${longDone()?' ✓':''}</button>`+
 days.map(d=>{const ds=SES.filter(s=>s.d===d),past=ds.every(locked),soon=ds.every(notOpen),ok=dayDone(d);return`<button class="dc ${tipDay===d?'on':''} ${ok?'ok':''} ${past||soon?'past':''}" data-act="tday" data-d="${d}">${soon?'🔒 ':''}${shortDay(d)}${d===today?' · í dag':''}${ok?' ✓':''}</button>`}).join('')}
function rTip(){
 let h=banner();if(!me)return h+rAuth();
 if(!loaded)return h+'<p class="mut">Hleð tippinu þínu…</p>';
 const days=[...new Set(SES.map(s=>s.d))],ll=longLock();
 if(!tipDay||(tipDay!=='long'&&!days.includes(tipDay))){const od=SES.find(s=>!locked(s)&&!notOpen(s)&&s.ms.some(ready));tipDay=!ll&&!longDone()?'long':od?od.d:days.find(d=>d>=ymd(new Date()))||days[days.length-1]}
 h+=`<div class="card"><h2>Tippið þitt 🍆</h2><label class="f" for="nick">Nafnið þitt á stigatöflunni</label><input type="text" id="nick" data-act="nick" maxlength="30" value="${esc(nick(me))}"><p class="sm mut" style="margin:6px 0 0">Byrjaðu á langtímaspánni og tippaðu svo einn dag í einu. Hver dagur opnar 24 klst fyrir fyrsta leik og tippin lokast og verða sýnileg öllum klukkustund fyrir hverja lotu. Allt vistast sjálfkrafa.</p></div>`;
 h+=`<nav class="dchips" id="tchips" aria-label="Veldu dag">${chips(days)}</nav>`;
 if(tipDay!=='long'){const ss=SES.filter(s=>s.d===tipDay),nx=days[days.indexOf(tipDay)+1];
  h+=`<h2 style="margin:4px 0 12px">${esc(dayLabel(tipDay))}</h2>`;const fo=ss.find(notOpen);if(fo&&ss.every(notOpen))h+=`<div class="msg">🔒 Opnar fyrir tipp <b>${esc(fmtAt(opensAt(fo)))}</b> – 24 klst fyrir fyrsta leik dagsins.</div>`;h+=ss.map(tipSession).join('');
  if(nx)h+=`<button class="btn pri" data-act="tday" data-d="${nx}" style="width:100%">Næsti dagur: ${esc(dayLabel(nx))} ›</button>`;return h}
 const L=mine.long,dis=ll?'disabled':'';
 const opts=v=>`<option value="">Veldu leikmann…</option>`+PLAYERS.map(p=>`<option ${v===p?'selected':''}>${esc(p)}</option>`).join('');
 h+=`<div class="card"><h3>Skref 1 · Langtímaspár</h3><p class="sm mut" style="margin:2px 0 4px">${ll?'Lokað – tipp allra eru nú sýnileg hér að neðan.':'Lokast 11. des. kl. 18:00 (eftir '+left(lockAt(SES[0])-Date.now())+').'}</p><div class="grid2">
<div><label class="f">Heimsmeistari · 10 stig</label><select data-act="long" data-k="champion" ${dis}>${opts(L.champion)}</select></div>
<div><label class="f">Hinn úrslitaleikmaðurinn · 5 stig</label><select data-act="long" data-k="runner_up" ${dis}>${opts(L.runner_up)}</select></div>
<div><label class="f">Heildarfjöldi 180 á mótinu · 5 stig</label><input type="number" inputmode="numeric" min="0" max="5000" data-act="long" data-k="total_180" value="${isNum(L.total_180)?L.total_180:''}" ${dis} placeholder="t.d. 1100"></div>
<div><label class="f">Kemur níu pílu leikur? · 3 stig</label><select data-act="long" data-k="nine_darter" ${dis}><option value="">Veldu…</option><option value="ja" ${L.nine_darter===true?'selected':''}>Já</option><option value="nei" ${L.nine_darter===false?'selected':''}>Nei</option></select></div></div></div>`+longMoli();
 if(ll){const others=TL.filter(x=>x.user_id!==me);if(others.length)h+=`<div class="card"><h3>Langtímaspár hinna</h3>${others.map(x=>`<p class="sm" style="margin:6px 0"><b>${esc(nick(x.user_id))}:</b> ${esc(x.champion||'–')} vinnur, ${esc(x.runner_up||'–')} í úrslitum · ${isNum(x.total_180)?x.total_180:'–'} 180 · níu pílu: ${x.nine_darter===true?'já':x.nine_darter===false?'nei':'–'}</p>`).join('')}</div>`}
 return h+`<button class="btn pri" data-act="tday" data-d="${days[0]}" style="width:100%">Skref 2 · ${esc(dayLabel(days[0]))} ›</button>`}
function longMoli(){const note=String(TR.long_note||'').trim();
 return`<div class="card"><h3>Tölfræðimolar fyrir langtímaspána</h3>
<div class="moli"><b>Líklegastir skv. veðbönkum</b><br>Paddy Power (2. des.): Luke Littler 5/4 (2,25) · Luke Humphries 6/1 (7,00) · Gerwyn Price 8/1 (9,00). Næstir: Gian van Veen (13,00 hjá TOTO), Nathan Aspinall og Wessel Nijman.</div>
<div class="moli"><b>180 á síðustu mótum</b><br>2026: <b>1.127</b> (met, fyrsta árið með 128 keppendum eins og núna) · 2025: 907 · 2024: 914 · 2023: 901</div>
<div class="moli"><b>Níu pílu leikir</b><br>2022: 3 (met) · 2024: 0 · 2025: 2 · 2026: 0. Í fyrra gaf Sky Bet 4/1 á að Littler næði níu pílu leik og Paddy Power 100/30 á þrjá eða fleiri á mótinu.</div>
${note?`<div class="moli"><b>Frá umsjónarmanni</b><br>${esc(note)}</div>`:''}</div>`}
function tipSession(s){
 const lk=locked(s),no=notOpen(s);let h=`<section class="card ses" data-sid="${s.id}"><header><span class="t">kl. ${s.t}</span><span class="tag">${[...new Set(s.ms.map(m=>m.round))].map(r=>RN[r]).join(' + ')}</span><span class="tag ${lk||no?'lk':''}">${lk?'Lokað':no?'Opnar '+esc(fmtAt(opensAt(s))):'lokar eftir '+left(lockAt(s)-Date.now())}</span></header>`;
 for(const m of s.ms){if(!ready(m)){h+=`<div class="tm mut sm" style="grid-template-columns:1fr">${RN[m.round]} – leikur kemur í ljós</div>`;continue}
  const p=mine.m[m.id]||{};let pts='';
  if(lk&&m.winner){const n=p.pick===m.winner?(m.score&&p.score===m.score?3:1):0;pts=`<span class="pts">+${n}</span>`}
  const cls=side=>(p.pick===side?'on':'')+(lk&&m.winner===side?' good':'');
  const btn=(side,name)=>`<button class="pk ${cls(side)}" data-act="pick" data-w="${side}" ${lk||no?'disabled':''}>${esc(name)}${SEED[name]?`<small>(${SEED[name]})</small>`:''}</button>`;
  h+=`<div class="tm" data-mid="${m.id}">${btn('a',m.player_a)}<span class="vs">v</span>${btn('b',m.player_b)}${lk?`<span class="sm">${p.score?'Þú: '+esc(dash(p.score)):'–'} ${m.winner?'· Rétt: '+esc(dash(m.score)):''} ${pts}</span>`:scoreSel(m,p.score,!p.pick||no,'score')}</div>`}
 const g=mine.c[s.id];
 let c180pts='';if(lk&&isNum(s.total_180)&&isNum(g)){const ds=[...new Set(T180.filter(x=>x.session_id===s.id).map(x=>Math.abs(x.guess-s.total_180)))].sort((a,b)=>a-b);const k=ds.indexOf(Math.abs(g-s.total_180));c180pts=`<span class="pts">+${k===0?3:k===1?1:0}</span>`}
 h+=`<div class="row180"><label for="c${s.id}"><b>Hversu mörg 180 í lotunni?</b></label>`+(lk?`<span>Þú: ${isNum(g)?g:'–'}${isNum(s.total_180)?` · Rétt: <b>${s.total_180}</b> ${c180pts}`:''}</span>`:`<input id="c${s.id}" type="number" inputmode="numeric" min="0" max="500" data-act="c180" value="${isNum(g)?g:''}" placeholder="t.d. 28" ${no?'disabled':''}><span class="sm mut">${s.ms.filter(ready).length} leikir · u.þ.b. 7–9 í leik á síðustu mótum</span>`)+`</div>`;
 return h+`</section>`}

/* ---------- taflan (bracket) ---------- */
const BRN={1:'1. umferð',2:'2. umferð',3:'3. umferð',4:'4. umferð',5:'8 manna',6:'Undanúrslit',7:'Úrslit'};
function buildBracket(){
 const all=SES.flatMap(s=>s.ms),r1=all.filter(m=>m.round===1&&m.bracket_pos).sort((a,b)=>a.bracket_pos-b.bracket_pos);
 if(r1.length!==64)return null;
 const key=(r,a,b)=>r+'|'+[a,b].sort().join('|'),later={};all.filter(m=>m.round>1&&ready(m)).forEach(m=>later[key(m.round,m.player_a,m.player_b)]=m);
 const win=n=>n&&n.m&&n.m.winner?(n.m.winner==='a'?n.m.player_a:n.m.player_b):null;
 const R={1:r1.map(m=>({a:m.player_a,b:m.player_b,m}))};
 for(let r=2;r<=7;r++){R[r]=[];const prev=R[r-1];for(let i=0;i<prev.length/2;i++){const a=win(prev[2*i]),b=win(prev[2*i+1]);const m=a&&b?later[key(r,a,b)]||null:null;
   let A=a,B=b;if(m){A=m.player_a;B=m.player_b}R[r].push({a:A,b:B,m})}}
 return R}
function brBox(n){const m=n.m,w=m&&m.winner?(m.winner==='a'?n.a:n.b):null,[x,y]=String(m&&m.score||'').split('-');
 const my=m&&mine.m[m.id]&&mine.m[m.id].pick?(mine.m[m.id].pick==='a'?m.player_a:m.player_b):null;
 const row=p=>{if(!p)return`<div class="bp tbd"><span>–</span></div>`;const isW=w===p,sc=w?(isW?x:y):'';
  return`<div class="bp ${w?isW?'w':'l':''}"><span>${esc(p)}${SEED[p]?` <small>(${SEED[p]})</small>`:''}${my===p?' <i title="Þitt tipp">🍆</i>':''}</span>${sc!==''&&sc!==undefined?`<b>${esc(sc)}</b>`:''}</div>`};
 return`<div class="bx">${row(n.a)}${row(n.b)}</div>`}
function rBracket(){
 let h=banner();if(!loaded)return h+'<p class="mut">Hleð…</p>';
 const R=buildBracket();if(!R)return h+'<div class="msg err">Taflan er ekki tilbúin í gagnagrunninum.</div>';
 const top=q=>{const ps=R[1].slice(q*16,q*16+16).flatMap(n=>[n.a,n.b]);return ps.reduce((b,p)=>(SEED[p]||999)<(SEED[b]||999)?p:b,ps[0])};
 if(brQ===null)brQ=0;
 h+=`<div class="card"><h2>Taflan</h2><p class="mut sm" style="margin:0 0 10px">Öll leiðin að Sid Waddell bikarnum. Sigurvegarar færast áfram um leið og úrslit eru skráð. 🍆 merkir þitt tipp.</p>
<nav class="dchips" aria-label="Veldu hluta töflunnar">${[0,1,2,3].map(q=>`<button class="dc ${brQ===q?'on':''}" data-act="brq" data-q="${q}">${q+1}. fjórðungur · ${esc(sname(top(q)))}</button>`).join('')}<button class="dc ${brQ===4?'on':''}" data-act="brq" data-q="4">🏆 Lokaúrslit</button></nav></div>`;
 const cols=brQ<4?[1,2,3,4,5].map(r=>{const n=64>>(r-1)>>2;return[r,R[r].slice(brQ*n,brQ*n+n)]}):[[5,R[5]],[6,R[6]],[7,R[7]]];
 if(brQ===4){const f=R[7][0],w=f.m&&f.m.winner?(f.m.winner==='a'?f.a:f.b):null;if(w)h+=`<div class="msg champ">🏆 Heimsmeistari: <b>${esc(w)}</b></div>`}
 return h+`<div class="br">${cols.map(([r,ns])=>`<div class="bc"><h4>${BRN[r]}</h4><div class="bcol">${ns.map(brBox).join('')}</div></div>`).join('')}</div>`}

function rAdmin(){
 if(!isAdmin)return'<p>Aðeins fyrir umsjónarmann.</p>';
 if(!SES.length)return'<p class="mut">Hleð…</p>';
 if(!aSel){const last=[...SES].reverse().find(locked);aSel=(last||SES[0]).id}
 const s=SES.find(x=>x.id===aSel),r1=s.ms.every(m=>m.round===1);
 let h=`<div class="card" id="adm"><h2>Stjórn – úrslit</h2><p class="sm mut" style="margin:0 0 8px">Aðeins umsjónarmenn sjá þennan flipa. Skráðu úrslit eftir hverja lotu og leikmenn næstu umferða þegar ljóst er hverjir mætast.</p>
<label class="f">Lota</label><select data-act="asel">${SES.map(x=>`<option value="${x.id}" ${x.id===aSel?'selected':''}>${esc(dayLabel(x.d))} kl. ${x.t} – ${[...new Set(x.ms.map(m=>m.round))].map(r=>RN[r]).join('+')}</option>`).join('')}</select>`;
 for(const m of s.ms){
  h+=`<div class="am" data-mid="${m.id}"><div class="nm">${RN[m.round]}</div>`+(r1?`<div>${esc(m.player_a)}</div><div>${esc(m.player_b)}</div>`:`<input type="text" list="pl" data-k="player_a" value="${esc(m.player_a||'')}" placeholder="Leikmaður A"><input type="text" list="pl" data-k="player_b" value="${esc(m.player_b||'')}" placeholder="Leikmaður B">`)+
  `<select data-k="winner"><option value="">Sigurvegari…</option><option value="a" ${m.winner==='a'?'selected':''}>${esc(m.player_a||'A')}</option><option value="b" ${m.winner==='b'?'selected':''}>${esc(m.player_b||'B')}</option></select>${scoreSel(m,m.score,false,'ascore','data-k="score"')}</div>`}
 h+=`<label class="f">Fjöldi 180 í lotunni</label><input type="number" min="0" max="500" id="a180" value="${isNum(s.total_180)?s.total_180:''}">
<label class="f">Eigin tölfræðimoli fyrir lotuna (valfrjálst)</label><textarea id="anote" placeholder="t.d. Littler var með 104 að meðaltali í síðasta leik">${esc(s.note||'')}</textarea></div>`;
 const opts=v=>`<option value="">–</option>`+PLAYERS.map(p=>`<option ${v===p?'selected':''}>${esc(p)}</option>`).join('');
 h+=`<div class="card" id="atr"><h3>Lokaúrslit (fyrir langtímaspár)</h3><div class="grid2"><div><label class="f">Heimsmeistari</label><select data-k="champion">${opts(TR.champion)}</select></div><div><label class="f">Tapaði úrslitaleiknum</label><select data-k="runner_up">${opts(TR.runner_up)}</select></div>
<div><label class="f">Heildarfjöldi 180</label><input type="number" min="0" data-k="total_180" value="${isNum(TR.total_180)?TR.total_180:''}"></div><div><label class="f">Níu pílu leikur?</label><select data-k="nine_darter"><option value="">–</option><option value="ja" ${TR.nine_darter===true?'selected':''}>Já</option><option value="nei" ${TR.nine_darter===false?'selected':''}>Nei</option></select></div></div>
<label class="f">Tölfræðimoli við langtímaspána (t.d. nýir stuðlar)</label><textarea data-k="long_note">${esc(TR.long_note||'')}</textarea>
<p class="sm mut">Settu „Níu pílu leikur: Já“ um leið og einn kemur; „Nei“ og 180-töluna eftir úrslitaleikinn.</p></div>
<button class="btn pri" data-act="asave" style="width:100%">Vista úrslit</button>`;return h}

function render(){pending=false;tabs();topbar();countdown();const v=view();
 $('#main').innerHTML=v==='leikir'?rDay():v==='tippid'?rTip():v==='taflan'?rBracket():v==='stjorn'?rAdmin():rBoard();
 const on=$('#tchips .dc.on');if(on){const c=on.parentElement;c.scrollLeft=on.offsetLeft-c.clientWidth/2+on.clientWidth/2}}
function soft(){const a=document.activeElement;if($('#main').contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName)){pending=true;return}render()}

/* ---------- saving ---------- */
let stT=null;const timers={};
function status(t,err){const s=$('#status');s.textContent=t;s.className='status show'+(err?' err':'');clearTimeout(stT);stT=setTimeout(()=>s.className='status',err?4000:1800)}
function save(key,fn){status('Vista…');clearTimeout(timers[key]);timers[key]=setTimeout(async()=>{const {error}=await fn();
 if(error){const lockErr=error.code==='42501'||/row-level security/i.test(error.message||'');status(lockErr?'Ekki opið fyrir tipp á þetta núna – tippið vistaðist ekki':'Vistun mistókst – reyndu aftur',true);if(lockErr)load()}
 else{status('Vistað ✓');const tc=$('#tchips');if(tc)tc.innerHTML=chips([...new Set(SES.map(s=>s.d))])}},500)}
const sesOf=el=>SES.find(s=>s.id===el.closest('[data-sid]')?.dataset.sid);
function saveMatch(mid){const p=mine.m[mid];save('m'+mid,()=>sb.from('tips_match').upsert({user_id:me,match_id:mid,pick:p.pick,score:p.score||null}))}

const M=$('#main');
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
 if(a==='out'){await sb.auth.signOut();return}
 if(a==='amode'){authMode=authMode==='in'?'up':'in';render();return}
 if(a==='day'&&b.dataset.d){curDay=b.dataset.d;render();return}
 if(a==='brq'){brQ=+b.dataset.q;render();return}
 if(a==='tday'){tipDay=b.dataset.d;render();$('#tchips')?.scrollIntoView({block:'start',behavior:'smooth'});return}
 if(a==='pick'){const s=sesOf(b);if(!s||locked(s)||notOpen(s))return render();const mid=b.closest('[data-mid]').dataset.mid;mine.m[mid]={...(mine.m[mid]||{}),pick:b.dataset.w};
  const row=b.closest('.tm');row.querySelectorAll('.pk').forEach(x=>x.classList.toggle('on',x===b));const sel=row.querySelector('select');if(sel)sel.disabled=false;saveMatch(mid);return}
 if(a==='asave')return adminSave(b)});
async function adminSave(b){b.disabled=true;b.textContent='Vista…';const s=SES.find(x=>x.id===aSel);const ops=[];
 document.querySelectorAll('#adm .am').forEach(row=>{const upd={};row.querySelectorAll('[data-k]').forEach(el=>{let v=el.value.trim();upd[el.dataset.k]=v||null});ops.push(sb.from('matches').update(upd).eq('id',row.dataset.mid))});
 const n=parseInt($('#a180').value,10);ops.push(sb.from('sessions').update({total_180:isNum(n)?n:null,note:$('#anote').value.trim()||null}).eq('id',s.id));
 const tr={};document.querySelectorAll('#atr [data-k]').forEach(el=>{const k=el.dataset.k,v=el.value.trim();tr[k]=k==='total_180'?(v===''?null:parseInt(v,10)):k==='nine_darter'?(v==='ja'?true:v==='nei'?false:null):(v||null)});ops.push(sb.from('tournament_result').update(tr).eq('id',1));
 const res=await Promise.all(ops),err=res.find(r=>r.error);
 if(err){status('Vistun mistókst: '+err.error.message,true);b.disabled=false;b.textContent='Vista úrslit'}else{status('Úrslit vistuð ✓');await load();render()}}
function onField(e){const el=e.target,a=el.dataset.act;if(!a||!me)return;
 if(a==='nick'){const v=el.value.trim().slice(0,30);if(!v)return;PROF[me]=v;save('nick',()=>sb.from('profiles').update({nick:v}).eq('id',me));topbar()}
 else if(a==='score'){const s=sesOf(el);if(!s||locked(s)||notOpen(s))return;const mid=el.closest('[data-mid]').dataset.mid;if(!mine.m[mid]?.pick)return;mine.m[mid].score=el.value;saveMatch(mid)}
 else if(a==='c180'){const s=sesOf(el);if(!s||locked(s)||notOpen(s))return;const n=parseInt(el.value,10);
  if(isNum(n)&&n>=0&&n<=500){mine.c[s.id]=n;save('c'+s.id,()=>sb.from('tips_180').upsert({user_id:me,session_id:s.id,guess:n}))}
  else{delete mine.c[s.id];save('c'+s.id,()=>sb.from('tips_180').delete().eq('user_id',me).eq('session_id',s.id))}}
 else if(a==='long'){if(longLock())return;const k=el.dataset.k;let v=el.value;
  if(k==='total_180'){const n=parseInt(v,10);v=isNum(n)&&n>=0?n:null}else if(k==='nine_darter')v=v==='ja'?true:v==='nei'?false:null;else v=v||null;
  mine.long={...mine.long,[k]:v};const L=mine.long;
  save('long',()=>sb.from('tips_long').upsert({user_id:me,champion:L.champion||null,runner_up:L.runner_up||null,total_180:isNum(L.total_180)?L.total_180:null,nine_darter:typeof L.nine_darter==='boolean'?L.nine_darter:null}))}
 else if(a==='asel'){aSel=el.value;render()}}
M.addEventListener('input',e=>{if(e.target.tagName!=='SELECT')onField(e)});
M.addEventListener('change',e=>{if(e.target.tagName==='SELECT')onField(e)});
M.addEventListener('focusout',()=>setTimeout(()=>{if(pending)soft()},50));
M.addEventListener('submit',async e=>{if(e.target.id!=='authf')return;e.preventDefault();const btn=e.target.querySelector('button[type=submit]'),err=$('#aerr');err.textContent='';btn.disabled=true;
 const email=$('#ae').value.trim(),password=$('#ap').value;let r;
 if(authMode==='up'){const n=$('#an').value.trim();r=await sb.auth.signUp({email,password,options:{data:{nick:n}}});if(!r.error&&!r.data.session){err.textContent='Aðgangur búinn til – staðfestu netfangið í tölvupóstinum og skráðu þig svo inn.';btn.disabled=false;return}}
 else r=await sb.auth.signInWithPassword({email,password});
 if(r.error){const m=r.error.message||'';err.textContent=/Invalid login/i.test(m)?'Rangt netfang eða lykilorð.':/already registered/i.test(m)?'Þetta netfang er þegar með aðgang – skráðu þig inn.':/Password/i.test(m)?'Lykilorðið þarf að vera a.m.k. 6 stafir.':'Villa: '+m;btn.disabled=false}});
addEventListener('hashchange',()=>{render();scrollTo(0,0)});
let lastKey='';setInterval(()=>{countdown();const k=SES.filter(locked).length+'/'+SES.filter(notOpen).length;if(k!==lastKey){const changed=lastKey!=='';lastKey=k;if(changed)load()}},30000);
setInterval(()=>{if(!document.hidden)load()},120000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});

/* ---------- dartboard ---------- */
{const B=$('#board'),c=160,P=(r,a)=>[c+r*Math.cos(a),c+r*Math.sin(a)];const seg=(r1,r2,a1,a2,f)=>{const[x1,y1]=P(r2,a1),[x2,y2]=P(r2,a2),[x3,y3]=P(r1,a2),[x4,y4]=P(r1,a1);return`<path fill="${f}" d="M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z"/>`};
 let h=`<circle cx="160" cy="160" r="156" fill="#141414"/>`;const st=Math.PI/10;const nums=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
 for(let i=0;i<20;i++){const a1=-Math.PI/2-st/2+i*st,a2=a1+st,ev=i%2===0;
  h+=seg(118,128,a1,a2,ev?'#d8262e':'#1f9a57')+seg(78,118,a1,a2,ev?'#151515':'#efe4c8')+seg(70,78,a1,a2,ev?'#d8262e':'#1f9a57')+seg(18,70,a1,a2,ev?'#151515':'#efe4c8');
  const[x,y]=P(142,a1+st/2);h+=`<text x="${x}" y="${y}" fill="#eee" font-family="Barlow Condensed" font-weight="700" font-size="15" text-anchor="middle" dominant-baseline="central">${nums[i]}</text>`}
 B.innerHTML=h+`<circle cx="160" cy="160" r="18" fill="#1f9a57"/><circle cx="160" cy="160" r="8" fill="#d8262e"/>`}

/* ---------- start ---------- */
render();
if(!CFG.url||!CFG.anonKey||/SETTU/.test(CFG.url+CFG.anonKey)){$('#main').innerHTML='<div class="msg err">Það vantar að setja Supabase-slóðina og anon-lykilinn inn í <b>config.js</b>.</div>'}
else if(!window.supabase){$('#main').innerHTML='<div class="msg err">Náði ekki að hlaða Supabase-safninu. Athugaðu nettenginguna og endurhlaðaðu síðuna.</div>'}
else{sb=window.supabase.createClient(CFG.url,CFG.anonKey);
 sb.auth.onAuthStateChange((ev,session)=>{const id=session?.user?.id||null;if(id===me&&ev!=='SIGNED_IN')return;me=id;isAdmin=false;mineFor=null;
  if(ev==='SIGNED_IN')tipDay=null;
  setTimeout(()=>{if(me)sb.rpc('is_admin').then(({data})=>{isAdmin=data===true;soft()});load()},0)});
 load()}
}
