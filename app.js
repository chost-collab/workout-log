'use strict';
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const p2=n=>String(n).padStart(2,'0'),dayId=(d=new Date())=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const dayName=(id,o={weekday:'short',day:'numeric',month:'short'})=>{const[y,m,d]=id.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString(undefined,o)};
const clock=s=>Math.floor(s/60)+':'+p2(Math.floor(s%60)),plural=(n,w)=>n+' '+w+(n===1?'':'s');

const needOf=x=>x.kit||NEED[x.id]||(x.g===0?'machine':'');
const canDo=(x,kit)=>needOf(x).split('+').every(p=>!p||p.split('|').some(k=>kit.w[k]?.length||kit.has.includes(k)));

/* ---------- storage ----------
   Everything lives in this phone's localStorage. The web address is shared with another app,
   so every key starts with PRE and nothing here may ever call localStorage.clear(). */
const PRE='workoutlog.',LISTS=['exercises','collections','prefs'];
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
let db,LAST,saveFailed=false;
const read=k=>{try{const o=JSON.parse(localStorage.getItem(PRE+k));return isObj(o)?o:{}}catch{return{}}};
function load(){
  db={days:{}};LAST=null;for(const l of LISTS)db[l]=read(l);
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(PRE+'day.')){const d=k.slice(PRE.length+4),o=read('day.'+d);if(Object.keys(o).length)db.days[d]=o}}}catch{}
}
function write(k,o){try{if(o)localStorage.setItem(PRE+k,JSON.stringify(o));else localStorage.removeItem(PRE+k);saveFailed=false}catch{saveFailed=true}}
const all=l=>db[l],setsOf=d=>db.days[d]||{};
function put(l,id,body){if(body)db[l][id]=body;else delete db[l][id];write(l,db[l])}
function putSet(d,id,set){const o={...setsOf(d)};if(set)o[id]=set;else delete o[id];if(Object.keys(o).length)db.days[d]=o;else delete db.days[d];LAST=null;write('day.'+d,db.days[d])}
load();

/* ---------- state ---------- */
let S={pick:null,sheet:null};let undo=null,toastT,dirty=false,down=false,fresh=null,reg=null,version='';
const unit=()=>all('prefs').main?.unit||'kg';
const conv=(w,u)=>u===unit()||!u?w:Math.round((unit()==='lb'?w*2.20462:w/2.20462)*2)/2;
const ex=id=>{const x=all('exercises')[id]||LIB.find(x=>x.id===id);return x&&{...x,id}};
const places=()=>Object.entries(all('collections')).map(([id,c])=>({id,...c})).sort((a,b)=>a.at-b.at);
const here=()=>{const l=places(),id=all('prefs').main?.place;return l.find(c=>c.id===id)||l[0]};
const setPref=o=>put('prefs','main',{...all('prefs').main,...o});
const listDay=d=>Object.entries(setsOf(d)).map(([id,s])=>({id,...s})).sort((a,b)=>a.t-b.t);
const days=()=>Object.keys(db.days).sort().reverse();
// The latest set of an exercise, preferring one logged at the current place. Rebuilt after each change.
function last(id){
  if(!LAST){LAST={};for(const d of days().reverse())for(const s of listDay(d)){const e=LAST[s.ex]??={at:{}};e.any=s;e.at[s.p]=s}}
  return LAST[id]?.at[here()?.id]||LAST[id]?.any}
const fmt=s=>s.w?`${conv(s.w,s.u)} ${unit()} × ${s.r}`:plural(s.r,'rep');
// Three rep choices and three weight choices, centred on the last set logged.
function base(id){const x=ex(id),p=last(id);return p?{r:p.r,w:conv(p.w,p.u)}:{r:10,w:x?.body?0:unit()==='kg'?20:45,none:1}}
// One step lower, the same, one step higher. The lower one stops at min; if v is already there, go up instead.
const three=(v,step,min)=>{const lo=Math.max(min,v-step);return(lo<v?[lo,v,v+step]:[v,v+step,v+2*step]).map(x=>Math.round(x*100)/100)};
// A kit's weights as [value, unit]. Plain numbers are in the kit's own unit; ones added in another unit keep theirs.
const kitList=(kit,k)=>(kit.w[k]||[]).map(x=>Array.isArray(x)?x:[x,kit.u]);
// The weights owned at this place for an exercise, or null when no list applies.
function owned(id,at=here()){
  const k=at?.kit,x=ex(id);if(!k||!x)return null;const l=LIB.find(y=>y.id===id),n=needOf({...l,...x,g:l?.g}),kinds=n.split(/[+|]/).filter(q=>WK[q]),free=x.body&&!kinds.length;
  const w=(free?['dumbbell']:kinds).flatMap(q=>kitList(k,q)).map(([v,u])=>conv(v,u));if(free)w.push(0);
  return w.length?[...new Set(w)].sort((a,b)=>a-b):null}
const near=(l,v)=>l.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a);
function weights(id,{w:v,none}){const l=owned(id);if(!l)return{o:three(v,incOf(id),0),cur:v};const cur=none&&v?l[Math.min(1,l.length-1)]:near(l,v),i=Math.max(0,Math.min(l.indexOf(cur)-1,l.length-3));return{o:l.slice(i,i+3),cur}}
const incOf=id=>ex(id)?.inc||2.5;

const picKey=x=>Object.hasOwn(P,x?.pic||'')?x.pic:(P[x?.id?.slice(2)]?x.id.slice(2):'chest-press-machine');
function pic(k){const[h,b,far,q]=P[k],[x,y]=pts(h),ln=(t,c)=>t?t.split(';').map(l=>`<polyline class="b ${c}" points="${l}"/>`).join(''):'';
 return `<svg class="pic" viewBox="0 0 100 100" aria-hidden="true">${q?q.split(',').map(e=>EQ[e[0]](/[LT]/.test(e[0])?e.slice(1):pts(e.slice(1)))).join(''):''}${ln(far,'far')}${ln(b,'')}<circle cx="${x}" cy="${y}" r="7.5" fill="currentColor"/></svg>`}

/* ---------- views ---------- */
const notice=()=>saveFailed?'<p class="note">Your last change could not be saved. Your phone may be out of storage. Make a backup in Settings.</p>':'';
const chips=(l,d)=>`<div class="chips">${l.map((s,i)=>`<button data-a="editset" data-d="${esc(d)}" data-id="${esc(s.id)}" aria-label="Edit set ${i+1}, ${esc(fmt(s))}">${esc(fmt(s))}</button>`).join('')}</div>`;
const steppers=(v,scope)=>[['w','weight',unit()],['r','reps','reps']].map(([k,n,l])=>`<div class="step"><button data-a="step" data-k="${k}" data-n="-1" data-s="${esc(scope)}" id="m${k}-${esc(scope)}" aria-label="Less ${n}">−</button><label>
  <input id="v${k}-${esc(scope)}" data-k="${k}" data-s="${esc(scope)}" inputmode="${k==='w'?'decimal':'numeric'}" autocomplete="off" value="${esc(v[k])}">${l}</label><button data-a="step" data-k="${k}" data-n="1" data-s="${esc(scope)}" id="p${k}-${esc(scope)}" aria-label="More ${n}">+</button></div>`).join('');

function home(){
  const c=here();
  if(!c)return `<div class="top"><h1>Where do you train?</h1></div>${notice()}`+`<p class="pad">Pick a place, then tick what you can do there. You can add more places later.</p><div class="first"><button data-a="newplace" data-n="Gym" id="fg">Gym${pic('lat-pulldown')}</button><button data-a="newplace" data-n="Home" id="fh">Home${pic('push-up')}</button><button class="pl" data-a="newplace" data-n="" id="fo">Somewhere else</button></div>`;
  const D=dayId(),t=listDay(D),mine=t.filter(s=>s.p===c.id),load=s=>(s.w||1)*(s.r||1),max={};mine.forEach(s=>max[s.ex]=Math.max(max[s.ex]||0,load(s)));
  const order=[...new Set(mine.map(s=>s.ex))];
  return `<header class="head"><nav><div class="places">${places().map(x=>`<button data-a="place" data-id="${esc(x.id)}" id="pl-${esc(x.id)}" ${x.id===c.id?'aria-current="true"':''}>${esc(x.name)}</button>`).join('')}</div><button data-a="editplace" id="editplace">Edit</button></nav>
  <div class="info"><span>${mine.length?plural(mine.length,'set')+' here today':'No sets here yet today'}</span><span id="rest"></span></div>
  <div class="bar" ${mine.length?'':'hidden'} aria-hidden="true">${mine.map(s=>`<i class="${order.indexOf(s.ex)%2?'alt':''} ${s.id===fresh?'new':''}" style="height:${Math.round(38+44*load(s)/max[s.ex])}px"></i>`).join('')}</div></header>${notice()}
  <div class="grid">${c.items.map(e=>{const x=ex(e);if(!x)return'';const n=esc(x.name),v=base(e),done=mine.filter(s=>s.ex===e);
    if(S.pick?.id===e){const w=S.pick.r!=null,{o,cur}=w?weights(e,v):{o:three(v.r,2,1),cur:v.r};
      return `<div class="box ask" role="group" aria-label="${n}, choose ${w?'weight':'reps'}"><header><button data-a="${w?'pick':'unpick'}" data-id="${esc(e)}" id="bk">Back</button><b>${w?'Weight':'Reps'}</b><button data-a="other" data-id="${esc(e)}" id="ot">Other</button></header>${o.map((k,i)=>`<button class="o ${k===cur&&!v.none?'same':''}" data-a="${w?'log':'reps'}" data-id="${esc(e)}" data-n="${k}" id="op${i}">${w?(k?k+' '+unit():'No weight'):plural(k,'rep')}</button>`).join('')}</div>`}
    return `<button class="box" data-a="pick" data-id="${esc(e)}" id="b-${esc(e)}">${pic(picKey(x))}<span class="cap"><span class="nm">${n}</span><small>${done.length?plural(done.length,'set')+', '+esc(fmt(done.at(-1))):v.none?'Not logged yet':'Last '+esc(fmt({...v,u:unit()}))}</small></span></button>`}).join('')}</div>
  ${order.length?`<section class="pad" style="padding-top:8px"><h2 style="font-size:26px">Today</h2><p class="small soft">Tap a set to change or delete it.</p>${order.map(e=>`<h3 style="font-size:19px;margin-top:12px">${esc(ex(e)?.name)}</h3>${chips(mine.filter(s=>s.ex===e),D)}`).join('')}</section>`:''}
  <div class="pad" style="padding-top:14px;display:flex;gap:8px"><button class="fill" style="flex:1" data-a="editplace" id="addex">Exercises and equipment</button><button class="fill" style="flex:1" data-a="newplace" data-n="" id="newplace">Add a place</button></div>`}

function history(){
  const ds=days(),wk=new Date();wk.setDate(wk.getDate()-(wk.getDay()+6)%7);const w=ds.filter(d=>d>=dayId(wk)&&d<=dayId()),n=w.reduce((a,d)=>a+listDay(d).length,0);
  return `<div class="top"><h1>History</h1></div>${notice()}`+(ds.length?`<p class="pad">This week: ${plural(w.length,'day')}, ${plural(n,'set')}</p>`+ds.slice(0,S.more||30).map(d=>{const l=listDay(d),g=[...new Set(l.map(s=>s.ex))];
    return `<section class="day"><h2>${d===dayId()?'Today':esc(dayName(d,{weekday:'long',day:'numeric',month:'long'}))}</h2><p class="soft small">${plural(l.length,'set')}, ${plural(g.length,'exercise')}</p>${g.map(e=>{const s=l.filter(x=>x.ex===e);return `<h3>${esc(ex(e)?.name||s[0].n)}</h3>${chips(s,d)}`}).join('')}</section>`}).join('')+(ds.length>(S.more||30)?'<div class="pad" style="padding-top:14px"><button class="fill" data-a="more" id="more">Show older days</button></div>':''):`<p class="pad soft">Sets you log will show up here by day. Tap any set to correct it.</p>`)}

function settings(){
  const b=all('prefs').main?.backup,n=days().reduce((a,d)=>a+Object.keys(setsOf(d)).length,0);
  return `<div class="top"><h1>Settings</h1></div>${notice()}<section class="set"><h2>Weight unit</h2><div class="opt">${['kg','lb'].map(u=>`<button data-a="unit" data-u="${u}" id="u-${u}" aria-pressed="${unit()===u}">${u}</button>`).join('')}</div></section>
  <section class="set"><h2>Backup</h2><p>Your workouts are saved only on this phone. Clearing Chrome’s site data or losing the phone would erase them, so save a backup file now and then.</p><p class="soft">${plural(n,'set')} on this phone. ${b?'Last backup '+esc(dayName(dayId(new Date(b)))):'No backup yet'}.</p>
  <button class="go wide" data-a="backup" id="backup">Save a backup file</button><button class="fill wide" data-a="choose" id="choose">Restore from a backup</button></section>
  <section class="set"><h2>About</h2><p class="soft" id="ver">Version ${esc(version||'not installed yet')}</p></section>`}

/* ---------- backup ---------- */
const FORMAT='workout-log-backup';
const backupText=()=>JSON.stringify({format:FORMAT,v:1,saved:new Date().toISOString(),exercises:db.exercises,collections:db.collections,prefs:db.prefs,days:db.days});
// Reads a backup file into clean data, or throws. Nothing from the file is trusted as is.
function readBackup(text){
  const o=JSON.parse(text);if(!isObj(o)||o.format!==FORMAT||o.v!==1)throw Error('format');
  const str=(v,n)=>String(v??'').slice(0,n),num=(v,m)=>Math.min(m,Math.max(0,Number(v)||0)),u=v=>v==='lb'?'lb':'kg',okId=k=>/^[\w-]{1,80}$/.test(k)&&k!=='__proto__',ents=x=>Object.entries(isObj(x)?x:{}).filter(([k,v])=>okId(k)&&isObj(v));
  const out={exercises:{},collections:{},prefs:{},days:{}};
  for(const[k,x]of ents(o.exercises))if(str(x.name,60))out.exercises[k]={name:str(x.name,60),body:x.body?1:0,kit:Object.hasOwn(WK,x.kit||'')?x.kit:'',inc:num(x.inc,100)||2.5,...(Object.hasOwn(P,x.pic||'')?{pic:x.pic}:{})};
  for(const[k,c]of ents(o.collections))if(str(c.name,24))out.collections[k]={name:str(c.name,24),at:num(c.at,1e15),items:(Array.isArray(c.items)?c.items:[]).filter(i=>typeof i==='string'&&okId(i)),kit:isObj(c.kit)?{u:u(c.kit.u),has:(Array.isArray(c.kit.has)?c.kit.has:[]).filter(g=>Object.hasOwn(GEAR,g)),w:Object.fromEntries(Object.keys(WK).map(w=>[w,(Array.isArray(c.kit.w?.[w])?c.kit.w[w]:[]).map(v=>Array.isArray(v)?[num(v[0],999),u(v[1])]:num(v,999)).filter(v=>Array.isArray(v)?v[0]>0:v>0)]))}:null};
  if(isObj(o.prefs?.main))out.prefs.main={unit:u(o.prefs.main.unit),place:str(o.prefs.main.place,80)};
  for(const[d,l]of Object.entries(isObj(o.days)?o.days:{})){if(!/^\d{4}-\d\d-\d\d$/.test(d))continue;const sets={};for(const[k,s]of ents(l))if(okId(String(s.ex)))sets[k]={p:str(s.p,80),ex:String(s.ex),n:str(s.n,60),w:num(s.w,9999),r:Math.round(num(s.r,9999)),u:u(s.u),t:num(s.t,1e15)};if(Object.keys(sets).length)out.days[d]=sets}
  out.saved=Math.min(Date.now(),Date.parse(o.saved)||0);return out}
const count=b=>Object.values(b.days).reduce((a,d)=>a+Object.keys(d).length,0);
// Adds the backup to what is on the phone. Where both have the same item, the backup wins.
// A place set up again on this phone has a new id, so places are also matched by name.
function samePlaces(b){
  for(const[id,c]of Object.entries(b.collections)){
    const mine=!db.collections[id]&&places().find(p=>p.name.toLowerCase()===c.name.toLowerCase()&&!b.collections[p.id]);if(!mine)continue;
    delete b.collections[id];b.collections[mine.id]={...c,items:[...new Set([...c.items,...mine.items])]};
    for(const d in b.days)for(const s of Object.values(b.days[d]))if(s.p===id)s.p=mine.id;
    if(b.prefs.main?.place===id)b.prefs.main.place=mine.id;
  }}
function restore(b){samePlaces(b);for(const id in b.collections)b.collections[id].kit||=db.collections[id]?.kit||null;if(b.saved)(b.prefs.main??={}).backup=Math.max(b.saved,db.prefs.main?.backup||0);for(const l of LISTS)for(const id in b[l])db[l][id]=l==='prefs'?{...db[l][id],...b[l][id]}:b[l][id];for(const d in b.days)db.days[d]={...db.days[d],...b.days[d]};LAST=null;writeAll()}
function writeAll(){let bad=false;for(const l of LISTS){write(l,db[l]);bad||=saveFailed}for(const d in db.days){write('day.'+d,db.days[d]);bad||=saveFailed}saveFailed=bad}

/* ---------- sheets ---------- */
function sheet(){
  const d=$('dlg'),s=S.sheet;if(!s){if(d.open)d.close();return}
  const f=document.activeElement?.id,y=d.scrollTop;let h='';
  if(s.t==='place')h=`<h2>${s.id?'Edit '+esc(places().find(c=>c.id===s.id)?.name):'New place'}</h2><label class="small" for="cname">Name</label><input class="txt" id="cname" maxlength="24" autocomplete="off" placeholder="Gym, home, hotel" value="${esc(s.name)}">
   ${s.kit?`<h3>Your equipment</h3><p class="soft">Add the weights you own. You can type several at once.</p>${Object.entries(WK).map(([k,n])=>`<div class="kit"><b>${n}</b>${s.kit.w[k]?.length?`<div class="opt">${s.kit.w[k].map(x=>conv(...x)).map(w=>`<button class="fill" data-a="unown" data-k="${k}" data-n="${w}" id="kw-${k}-${w}" aria-label="Remove ${w} ${unit()} ${n}">${w} ${unit()}</button>`).join('')}</div>`:''}<form data-k="${k}"><input class="txt" id="kit-${k}" inputmode="text" autocomplete="off" aria-label="${n} weights in ${unit()}" placeholder="${k==='barbell'?'Total weights, e.g. 20 30 40':'e.g. 5 10 15'}" value="${esc(s.typed?.[k])}"><button class="go" id="kb-${k}">Add</button></form>${s.kitHint===k?'<p class="small" style="margin-top:6px" role="alert">Type the weights as numbers, such as 5 10 15.</p>':''}</div>`).join('')}
   <h3 style="margin-bottom:8px">Other things you have</h3><div class="opt">${Object.entries(GEAR).map(([k,n])=>`<button data-a="gear" data-k="${k}" id="g-${k}" aria-pressed="${s.kit.has.includes(k)}">${n}</button>`).join('')}</div>`:`<button class="fill" style="width:100%;margin-top:18px" data-a="usekit" id="usekit">List the weights and equipment here</button>`}
   <h3>What can you do here?</h3><p class="soft" style="margin-bottom:10px">${s.kit?'These work with your equipment. Tap the ones you want to see.':'Tap everything this place has.'}</p><input class="txt" id="find" placeholder="Search or type a new one" autocomplete="off" aria-label="Search or type a new exercise" value="${esc(s.q)}"><div id="res">${results()}</div>
   <div class="end">${s.id?'<button class="fill" data-a="delplace" id="delplace">Delete</button>':''}<button class="fill" data-a="close" id="x">Cancel</button><button class="go" data-a="saveplace" id="saveplace">${saveLabel()}</button></div>`;
  if(s.t==='ex')h=`<h2>Edit exercise</h2><label class="small" for="ename">Name</label><input class="txt" id="ename" maxlength="60" autocomplete="off" value="${esc(s.name)}">${s.own?`<h3>Weights it uses</h3><div class="opt">${Object.entries(WK).map(([k,n])=>`<button data-a="uses" data-k="${k}" id="us-${k}" aria-pressed="${s.kit===k}">${n}</button>`).join('')}</div>`:''}<h3>Gap between weight choices</h3><div class="opt">${[.5,1,2,2.5,5,10].map(n=>`<button data-a="inc" data-n="${n}" id="i${n}" aria-pressed="${s.inc===n}">${n} ${unit()}</button>`).join('')}</div><h3>Picture</h3><div class="pics">${Object.keys(P).map(k=>`<button data-a="setpic" data-k="${k}" id="pc-${k}" aria-label="${k.replaceAll('-',' ')}" aria-pressed="${s.pic===k}">${pic(k)}</button>`).join('')}</div><div class="end"><button class="fill" data-a="close" id="x">Cancel</button><button class="go" data-a="saveex" id="saveex">Save</button></div>`;
  if(s.t==='restore')h=`<h2>Restore this backup?</h2><p>It has ${plural(count(s.b),'set')} over ${plural(Object.keys(s.b.days).length,'day')} and ${plural(Object.keys(s.b.collections).length,'place')}. They will be added to what is already on this phone. Where both have the same set or place, the backup’s version is used.</p><div class="end"><button class="fill" data-a="close" id="x">Cancel</button><button class="go" data-a="restore" id="restore">Restore</button></div>`;
  if(s.t==='set')h=`<h2>${esc(ex(s.set.ex)?.name||s.set.n)}</h2><p class="soft">${esc(dayName(s.d))}, ${esc(new Date(s.set.t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}</p>${steppers(s.v,'sheet')}<div class="end"><button class="fill" data-a="delset" id="delset">Delete</button><button class="fill" data-a="close" id="x">Cancel</button><button class="go" data-a="saveset" id="saveset">Save</button></div>`;
  if(s.t==='other')h=`<h2>${esc(ex(s.id).name)}</h2>${owned(s.id)?`<p class="small soft" style="margin-bottom:6px">Weights you have here</p><div class="opt">${owned(s.id).map(w=>`<button data-a="setw" data-n="${w}" id="sw${w}" aria-pressed="${s.v.w===w}">${w?w+' '+unit():'No weight'}</button>`).join('')}</div>`:''}${steppers(s.v,'sheet')}<div style="margin-top:10px"><button class="fill" style="width:100%" data-a="editex" data-id="${esc(s.id)}" id="edx">Change name, picture or weight gap</button></div><div class="end"><button class="fill" data-a="close" id="x">Cancel</button><button class="go" data-a="logother" id="logother">Log set</button></div>`;
  d.innerHTML='<div class="sh">'+h+'</div>';if(!d.open)d.showModal();d.scrollTop=y;if(f&&$(f)&&d.contains($(f)))$(f).focus({preventScroll:true})}
const saveLabel=()=>'Save with '+plural(S.sheet.items.length,'exercise');
function results(){
  const s=S.sheet,q=s.q.trim().toLowerCase(),m={};
  Object.entries({...all('exercises'),...s.made}).forEach(([id,x])=>{if(!id.startsWith('x-'))m[id]={id,...x,g:-1}});LIB.forEach(x=>m[x.id]={...x,...all('exercises')[x.id],id:x.id,g:x.g});
  const l=Object.values(m),exact=l.find(x=>x.name.toLowerCase()===q),show=l.filter(x=>x.name.toLowerCase().includes(q)),ok=x=>!s.kit||q||s.items.includes(x.id)||canDo(x,s.kit),main=show.filter(ok),rest=show.filter(x=>!ok(x));
  s.found={exact:exact?.id,any:show.length};
  return (s.warn?`<p class="note" style="margin-top:10px">Tap Create to add “${esc(s.q.trim())}”, or Save again to leave it out.</p>`:'')+(q&&!exact?`<div class="li"><span>${esc(s.q.trim())}<small>New exercise</small></span><button class="go" data-a="make" id="mk">Create</button></div>`:'')+
  tiles()+(rest.length&&!q?`<button class="fill" style="width:100%;margin-top:18px" data-a="rest" id="restb">${s.rest?'Hide':'Show'} ${plural(rest.length,'exercise')} that ${rest.length===1?'needs':'need'} other equipment</button>`:'')+(s.rest&&!q?tiles(1):'');
  function tiles(r){const from=r?rest:main,todo=from.filter(x=>x.g>=0&&!s.items.includes(x.id));
  return (!r&&s.kit&&!q&&todo.length?`<button class="fill" style="width:100%;margin-top:10px" data-a="tickall" data-ids="${esc(todo.map(x=>x.id).join())}" id="tickall">Add all ${from.length}</button>`:'')+(/home/i.test(s.name)?[-1,2,1,0]:[-1,0,1,2]).map(g=>{const a=from.filter(x=>x.g===g);return a.length?`<h3 style="margin-bottom:8px">${g<0?'Your own':GROUPS[g]}</h3><div class="pics have">${a.map(x=>`<button data-a="tick" data-id="${esc(x.id)}" id="a-${esc(x.id)}" aria-pressed="${s.items.includes(x.id)}">${pic(picKey(x))}${esc(x.name)}</button>`).join('')}</div>`:''}).join('')}}

/* ---------- render ---------- */
let shownDay,shownPlace;
function render(){
  dirty=false;shownDay=dayId();const strip=document.querySelector('.places')?.scrollLeft;const h=location.hash.slice(1),f=document.activeElement?.id;
  $('app').innerHTML=h==='history'?history():h==='settings'?settings():home();fresh=null;
  for(const t of['home','history','settings'])$('t-'+t).toggleAttribute('aria-current',t===(h||'home'));
  const bar=document.querySelector('.places'),cur=bar?.querySelector('[aria-current]');
  if(cur){bar.scrollLeft=cur.id===shownPlace&&strip!=null?strip:cur.offsetLeft-bar.offsetLeft-(bar.clientWidth-cur.offsetWidth)/2;shownPlace=cur.id}
  if(f&&$(f)&&$('app').contains($(f)))$(f).focus({preventScroll:true});tick()}
const idle=()=>!down&&document.activeElement?.tagName!=='INPUT';
function soft(){dirty=true;if(idle())render()}
function tick(){
  if(shownDay!==dayId())dirty=true;
  if(dirty&&idle())return render();
  const r=$('rest');if(r){const s=listDay(dayId()).at(-1),n=s?(Date.now()-s.t)/1000:1e9;r.textContent=n<3600?'Rest '+clock(Math.max(0,n)):''}}
function toast(m,u){undo=u;$('toast').innerHTML=`<span>${esc(m)}</span>${u?'<button data-a="undo">Undo</button>':'<span style="min-height:44px"></span>'}`;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,6000)}
const vals=()=>S.sheet.v;
const parse=(k,t)=>{const n=parseFloat(t.replace(',','.'));return isFinite(n)&&n>=0?Math.min(9999,k==='w'?Math.round(n*100)/100:Math.round(n)):null};
const saveX=id=>{if(!all('exercises')[id]){const x=S.sheet?.made?.[id]||LIB.find(y=>y.id===id);if(x)put('exercises',id,{name:x.name,body:x.body||0,kit:x.kit||'',inc:2.5})}};

function addSet(e,r,w){const x=ex(e),D=dayId(),id=uid();putSet(D,id,{p:here().id,ex:e,n:x.name,w,r,u:unit(),t:Date.now()});S.pick=null;fresh=id;render();$('b-'+e)?.focus({preventScroll:true});toast(x.name+' '+fmt({w,r,u:unit()}),()=>putSet(D,id,null))}
const newKit=()=>({u:unit(),w:{},has:[]});
// Reads weights as people type them: "1, 4.5 10 and 15kg", "2x10kg" (a pair of tens), "4,5" (four and a half).
const readWeights=t=>t.replace(/\d+\s*[x×]\s*(?=\d)/gi,'').replace(/(kg|lbs?)\s*[x×]\s*\d+/gi,'$1').split(/\s+/).map(w=>w.replace(/^(\d+),5(?=\D*$)/,'$1.5')).join(' ').split(/[^\d.]+/).map(Number).filter(v=>v>0&&v<=999);
function addKit(k){const s=S.sheet,l=s.kit.w[k]||[],t=s.typed?.[k]||'',found=readWeights(t);s.kitHint=t.trim()&&!found.length?k:'';if(!found.length)return;for(const n of found)if(!l.some(x=>conv(...x)===n))l.push([n,unit()]);if(l.length)s.kit.w[k]=l.sort((a,b)=>conv(...a)-conv(...b));s.typed[k]=''}
const A={
 backup(){
  const url=URL.createObjectURL(new Blob([backupText()],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='workout-log-backup-'+dayId()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  setPref({backup:Date.now()});render();toast('Backup file sent to your Downloads')},
 choose(){$('file').value='';$('file').click()},
 restore(){const b=S.sheet.b,before=structuredClone(db);restore(b);A.close();toast('Restored '+plural(count(b),'set'),()=>{for(const d in db.days)if(!before.days[d])write('day.'+d,null);db=before;LAST=null;writeAll()})},

 usekit(){S.sheet.kit=newKit();sheet()},
 unown(b){const l=S.sheet.kit.w;l[b.k]=l[b.k].filter(x=>conv(...x)!==+b.n);sheet()},
 gear(b){const h=S.sheet.kit.has,i=h.indexOf(b.k);i<0?h.push(b.k):h.splice(i,1);sheet()},
 rest(){S.sheet.rest=!S.sheet.rest;sheet()},
 tickall(b){S.sheet.items.push(...b.ids.split(','));sheet()},
 nav(b){S.pick=null;if(location.hash.slice(1)!==b.v)location.hash=b.v;render();scrollTo(0,0)},
 undo(){undo?.();undo=null;$('toast').hidden=true;render()},
 more(){S.more=(S.more||30)+30;render()},
 unit(b){const old=unit();if(old===b.u)return;setPref({unit:b.u});S.pick=null;render()},
 place(b){S.pick=null;setPref({place:b.id});render();scrollTo(0,0)},
 pick(b){S.pick={id:b.id};render();$('op1')?.focus({preventScroll:true})},
 unpick(b){S.pick=null;render();$('b-'+b.id)?.focus({preventScroll:true})},
 reps(b){const o=weights(b.id,base(b.id)).o;if(o.length===1)return addSet(b.id,+b.n,o[0]);S.pick={id:b.id,r:+b.n};render()},
 other(b){const v=base(b.id);S.sheet={t:'other',id:b.id,v:{r:S.pick?.r??v.r,w:weights(b.id,v).cur}};sheet()},
 logother(){const{id,v}=S.sheet;if(!v.r)return $('vr-sheet').focus();S.sheet=null;sheet();addSet(id,v.r,v.w)},
 setw(b){S.sheet.v.w=+b.n;sheet()},
 uses(b){S.sheet.kit=S.sheet.kit===b.k?'':b.k;sheet()},
 setpic(b){S.sheet.pic=b.k;sheet()},
 step(b){const v=vals(b.s),x=ex(S.sheet.set?.ex||S.sheet.id),n=b.k==='w'?x?.inc||2.5:1;const l=b.k==='w'&&owned(x?.id,S.sheet.set?places().find(c=>c.id===S.sheet.set.p)||null:here()),nx=l&&(b.n>0?l.find(q=>q>v.w):l.findLast(q=>q<v.w));v[b.k]=l?nx??v.w:Math.max(0,Math.round(((v[b.k]||0)+b.n*n)*100)/100);if(S.sheet.t==='other'&&l)return sheet();$('v'+b.k+'-'+b.s).value=v[b.k]},
 log(b){if(S.pick)addSet(b.id,S.pick.r,+b.n)},
 editset(b){const s=setsOf(b.d)[b.id];if(!s)return;const v={...s,w:conv(s.w,s.u)};S.sheet={t:'set',d:b.d,id:b.id,set:s,v,w0:v.w};sheet()},
 saveset(){const{d,id,set,v,w0}=S.sheet;if(!v.r)return $('vr-sheet').focus();putSet(d,id,{...set,r:v.r,...(v.w===w0?{}:{w:v.w,u:unit()})});A.close()},
 delset(){const{d,id,set}=S.sheet;putSet(d,id,null);A.close();toast('Set deleted',()=>putSet(d,id,set))},
 newplace(b){S.sheet={t:'place',name:b.n,items:[],q:'',made:{},kit:/home/i.test(b.n)?newKit():null};sheet();$('dlg').scrollTop=0;if(!b.n)$('cname').focus()},
 editplace(){const c=here();S.sheet={t:'place',id:c.id,name:c.name,items:[...c.items],at:c.at,q:'',made:{},kit:c.kit?{u:c.kit.u,w:Object.fromEntries(Object.keys(WK).map(k=>[k,kitList(c.kit,k)])),has:[...c.kit.has]}:/home/i.test(c.name)?newKit():null};sheet();$('dlg').scrollTop=0},
 tick(b){S.sheet.ticked=1;const l=S.sheet.items,i=l.indexOf(b.id);i<0?l.push(b.id):l.splice(i,1);$('a-'+b.id).setAttribute('aria-pressed',i<0);$('saveplace').textContent=saveLabel()},
 make(){const id='u-'+uid();S.sheet.made[id]={name:S.sheet.q.trim(),body:0,kit:S.sheet.kit?.w.dumbbell?.length?'dumbbell':''};S.sheet.items.push(id);S.sheet.q='';S.sheet.warn=0;sheet()},
 saveplace(){const s=S.sheet;if(!s.name.trim()){$('cname').placeholder='Give it a name first';return $('cname').focus()}
  // A name left in the search box: add it if it can only mean a new or exact exercise, otherwise ask once.
  if(s.q.trim()&&!s.ticked&&!s.warn){
    if(s.found.exact){if(!s.items.includes(s.found.exact))s.items.push(s.found.exact)}
    else if(!s.found.any)A.make();
    else{s.warn=1;sheet();return $('find').scrollIntoView({block:'center'})}
  }
  if(s.kit)for(const k in WK)addKit(k);s.items.forEach(saveX);const id=s.id||uid();put('collections',id,{name:s.name.trim(),items:s.items,kit:s.kit?{...s.kit,w:Object.fromEntries(Object.entries(s.kit.w).map(([k,l])=>[k,l.map(x=>x[1]===s.kit.u?x[0]:x)]))}:null,at:s.at||Date.now()});if(!s.id)setPref({place:id});A.close();if(!s.id)scrollTo(0,0)},
 delplace(){const id=S.sheet.id,c=all('collections')[id];put('collections',id,null);A.close();scrollTo(0,0);toast('Deleted '+c.name+'. Logged sets are kept.',()=>put('collections',id,c))},
 editex(b){const x=ex(b.id);S.sheet={t:'ex',id:b.id,own:b.id.startsWith('u-'),kit:x.kit||'',pic:picKey(x),name:x.name,body:x.body||0,inc:x.inc||2.5};sheet()},
 inc(b){S.sheet.inc=+b.n;sheet()},
 saveex(){const s=S.sheet;if(!s.name.trim())return $('ename').focus();put('exercises',s.id,{name:s.name.trim(),body:s.body,pic:s.pic,kit:s.kit,inc:s.inc});A.close()},
 close(){S.sheet=null;sheet();render()}
};
addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)A[b.dataset.a](b.dataset)});
addEventListener('submit',e=>{e.preventDefault();addKit(e.target.dataset.k);sheet()});
addEventListener('input',e=>{const t=e.target,d=t.dataset;if(t.id.startsWith('kit-'))return void((S.sheet.typed??={})[t.id.slice(4)]=t.value);
  if(d.k){const n=parse(d.k,t.value);if(n!=null)vals(d.s)[d.k]=n}
  else if(t.id==='find'){S.sheet.q=t.value;S.sheet.ticked=S.sheet.warn=0;$('res').innerHTML=results()}
  else if(t.id==='cname'||t.id==='ename')S.sheet.name=t.value});
addEventListener('focusin',e=>{if(e.target.dataset?.k)e.target.select?.()});
addEventListener('change',e=>{const d=e.target.dataset;if(d.k)e.target.value=vals(d.s)[d.k]});
addEventListener('pointerdown',()=>down=true,true);for(const n of['pointerup','pointercancel'])addEventListener(n,()=>setTimeout(()=>down=false,60),true);
addEventListener('hashchange',()=>{render();scrollTo(0,0)});// Another tab of this app changed something, or the app came back after a while (perhaps on a new day).
addEventListener('storage',e=>{if(!e.key||e.key.startsWith(PRE)){load();soft()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){soft();reg?.update().catch(()=>{})}});
addEventListener('change',async e=>{if(e.target.id!=='file'||!e.target.files[0])return;try{S.sheet={t:'restore',b:readBackup(await e.target.files[0].text())};sheet()}catch{S.sheet=null;toast('That file isn’t a Workout log backup')}});
$('dlg').addEventListener('close',()=>{if(S.sheet){S.sheet=null;render()}});
setInterval(tick,1000);

/* ---------- offline copy and updates ---------- */
let updating=false;
const showUpdate=()=>{if(reg.waiting&&navigator.serviceWorker.controller)$('update').hidden=false};
$('update').addEventListener('click',()=>{updating=true;if(reg?.waiting)reg.waiting.postMessage('update');else location.reload()});
async function install(){
  if(!('serviceWorker'in navigator))return;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)location.reload()});
  try{
    reg=await navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});showUpdate();
    reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')showUpdate()})});
    await navigator.serviceWorker.ready;const ch=new MessageChannel();ch.port1.onmessage=e=>{version=e.data;if(location.hash==='#settings')soft()};reg.active.postMessage('version',[ch.port2]);
  }catch{}
}
render();install();
// Ask Chrome not to clear our data when the phone runs low on space.
navigator.storage?.persist?.().catch(()=>{});
