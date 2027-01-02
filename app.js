'use strict';
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const p2=n=>String(n).padStart(2,'0'),dayId=(d=new Date())=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const dayName=(id,o={weekday:'short',day:'numeric',month:'short'})=>{const[y,m,d]=id.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString(undefined,o)};
const clock=s=>Math.floor(s/60)+':'+p2(Math.floor(s%60)),plural=(n,w)=>n+' '+w+(n===1?'':'s');

const LIBID=Object.fromEntries(KNOWN.map(x=>[x.id,x]));
const needOf=x=>x.kit||NEED[x.id]||(x.g===0?'machine':'');
// Bench positions only narrow things down once some are picked. Until then a bench counts as doing them all.
const angles=kit=>kit?.has.includes('bench')?Object.keys(ANGLES).filter(a=>kit.has.includes(a)):[];
const hasIt=(kit,k)=>ANGLES[k]?kit.has.includes('bench')&&(!angles(kit).length||kit.has.includes(k)):!!kit.w[k]?.length||kit.has.includes(k);
const canDo=(x,kit)=>needOf(x).split('+').every(p=>!p||p.split('|').some(k=>hasIt(kit,k)));
// Medium slope was added later, when steep still meant 45 to 60 degrees. So a list from before (no mid mark) that has steep gets medium too, once.
const withMid=kit=>!kit||kit.mid?kit:{...kit,has:kit.has?.includes('bench-steep')&&!kit.has.includes('bench-mid')?[...kit.has,'bench-mid']:kit.has||[],mid:1};
const anyAngle=kit=>({...kit,has:kit.has.filter(h=>!ANGLES[h])});
// False when the bench here can't be set to a position the exercise needs. Those boxes are hidden, not removed.
const fits=(x,kit)=>!angles(kit).length||canDo(x,kit)||!canDo(x,anyAngle(kit));

/* ---------- storage ----------
   Everything lives in this phone's localStorage. The web address is shared with another app,
   so every key starts with PRE and nothing here may ever call localStorage.clear(). */
const PRE='workoutlog.',LISTS=['exercises','collections','prefs','workouts','favourites','me','weights','plans','notes','starts','stretches'];
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
let db,LAST,GROUPS,saveFailed=false;
const read=k=>{try{const o=JSON.parse(localStorage.getItem(PRE+k));return isObj(o)?o:{}}catch{return{}}};
function load(){
  db={days:{}};LAST=GROUPS=null;for(const l of LISTS)db[l]=read(l);
  for(const c of Object.values(db.collections))if(c?.kit)c.kit=withMid(c.kit);
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(PRE+'day.')){const d=k.slice(PRE.length+4),o=read('day.'+d);if(Object.keys(o).length)db.days[d]=o}}}catch{}
}
function write(k,o){try{if(o)localStorage.setItem(PRE+k,JSON.stringify(o));else localStorage.removeItem(PRE+k);saveFailed=false}catch{saveFailed=true}}
const all=l=>db[l],setsOf=d=>db.days[d]||{};
function put(l,id,body){if(body)db[l][id]=body;else delete db[l][id];write(l,db[l])}
function putSet(d,id,set){const o={...setsOf(d)};if(set)o[id]=set;else delete o[id];if(Object.keys(o).length)db.days[d]=o;else delete db.days[d];LAST=GROUPS=null;write('day.'+d,db.days[d])}
load();

/* ---------- state ---------- */
// part is what the main screen shows: a body part, 'fav', null for all, or undefined until a workout opens and picks one.
let S={pick:null,sheet:null,part:undefined};let undo=null,toastT,dirty=false,down=false,reg=null,version='';
const unit=()=>all('prefs').main?.unit||'kg';
const conv=(w,u)=>u===unit()||!u?w:Math.round((unit()==='lb'?w*2.20462:w/2.20462)*2)/2;
// Looks up a name that may come from a file or link, so "constructor" finds nothing.
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined,libOf=id=>own(LIBID,id);
// A built-in exercise with any changes made to it, or one of the user's own.
const ex=id=>{const l=libOf(id),x=own(all('exercises'),id);return(l||x)&&{...l,...x,id}};
const places=()=>Object.entries(all('collections')).map(([id,c])=>({id,...c})).sort((a,b)=>a.at-b.at);
// The workout's place while one is going, otherwise the one last picked.
const here=()=>{const l=places(),id=cur()?.p||all('prefs').main?.place;return l.find(c=>c.id===id)||l[0]};
const setPref=o=>put('prefs','main',{...all('prefs').main,...o});

/* ---------- workouts ----------
   A workout is {p: place, n: its name then, at: start, end: finish}. It has no end while it is going, and its sets
   carry its id in `s`. Sets from before workouts existed have none, so they are grouped by day and place. */
const LIMIT=4*36e5;
const cur=()=>{const e=Object.entries(all('workouts')).find(([,w])=>!w.end);return e&&{id:e[0],...e[1]}};
const putWorkout=(id,w)=>{put('workouts',id,w);GROUPS=null};
// Every group of sets, newest first.
function groups(){
  if(GROUPS)return GROUPS;const m=new Map();
  for(const d of days().reverse())for(const s of listDay(d)){const w=own(all('workouts'),s.s||''),k=w?s.s:d+'~'+s.p;let g=m.get(k);if(!g)m.set(k,g={id:k,p:w?w.p:s.p,n:w?.n,at:w?w.at:s.t,end:w?.end,live:!!w&&!w.end,cal:w?.cal,mins:w?.end?Math.max(0,Math.floor((w.end-w.at)/6e4)):null,d:w?dayId(new Date(w.at)):d,sets:[]});g.sets.push({...s,d})}
  return GROUPS=[...m.values()].sort((a,b)=>b.at-a.at)}
const group=id=>groups().find(g=>g.id===id);
const placeName=g=>own(all('collections'),g.p)?.name||g.n||'';
const doneNow=()=>{const w=cur();return w?group(w.id)?.sets||[]:[]};
// When a workout finished now would end: at its last set if that was over half an hour ago.
const endOf=w=>{const t=doneNow().at(-1)?.t||0,now=Date.now();return Math.max(w.at+1,t&&now-t>18e5?t:now)};
const minsOf=n=>n<1?'Under a minute':n+' min';
// The finished form of a workout, with its calories if there are details to work them out from.
function closed({cal,...w},end,effort=w.effort||'normal'){const n=kcal(Math.floor((end-w.at)/6e4),effort,new Date(w.at).getFullYear());return{...w,end,effort,...(n?{cal:n}:{})}}
// Finishes a workout left for four hours without a set, counting its time up to the last set. True if it did.
function autoEnd(){
  const w=cur();if(!w)return false;const l=doneNow(),wu=warmNow(),t=Math.max(l.at(-1)?.t||w.at,l.length?0:wu.at(-1)?.t||0);if(Date.now()-t<LIMIT&&own(all('collections'),w.p))return false;if(halfDone()){wrapUp();return autoEnd()}
  const{id,...o}=w;if(l.length){putWorkout(id,closed(o,Math.max(t,o.at+1),'normal'));S.saved=id}else{dropWarm(wu);putWorkout(id,null)}S.pick=null;return true}

/* ---------- planned workouts ----------
   A workout started from a plan has plan: {areas, limit, list, start, swaps, log}.
   list: what to do, in order, as {ex, sets, first: sets at the start, w, u, aim: reps, why, was: weight last time}. It changes as the
   workout goes on, and start is how it began. w is null when there is nothing to suggest a weight from.
   swaps: {from, to, i: place in the list, sets: planned, done: logged by then, at}, and to is '' for one left out.
   eased and goal: see like.js. full: 1 when easing was turned off for this workout.
   log: one for each planned set, {s: set id, w, u, aim: what was suggested for it, to, next: what for the next one, sets: planned after it, why}. */
const doneOf=(l,id)=>l.filter(s=>s.ex===id).length,sum=l=>l.reduce((a,b)=>a+b,0);
const haveAt=(c,mat)=>{const set=angles(c.kit);return(mat?matBoxes():roomOf(c)).map(x=>{const l=needOf(x).split(/[+|]/).filter(k=>set.includes(k));return{id:x.id,part:x.part,...(l.length?{bench:l}:{})}})},favIds=()=>Object.keys(all('favourites'));
// The bench positions to offer for a plan: ones an exercise here uses, when the bench has two or more. keep is the one picked last.
const benches=c=>{const l=angles(c.kit);return l.length>1?l.filter(k=>haveAt(c).some(e=>e.bench?.includes(k))):[]},benchOf=c=>benches(c).includes(c.keep)?c.keep:'';
const benchName=k=>ANGLES[k][0].toLowerCase();
// The position an exercise needs when the plan keeps the bench in another one, or ''.
const moveTo=(id,bench,c)=>{const e=bench&&haveAt(c).find(e=>e.id===id);return e&&!benchOk(e,bench)?e.bench[0]:''};
// The plan of the workout going on, with what is done and left, or null. Leaves out exercises the place no longer has.
function going(){
  const p=cur()?.plan,c=here();if(!p||!c)return null;const mine=doneNow(),can=roomOf(c).map(x=>x.id);
  const short=shortOnes(p),begun=new Set(p.log.map(o=>mine.find(s=>s.id===o.s)?.ex));
  const list=p.list.map(q=>{const l=q.w==null?null:ladder(q.ex),e=short.length&&!begun.has(q.ex)&&p.fail!==q.ex?easeBy(q.ex,q.aim,short):0;return{...q,...(l?{w:near(l,conv(q.w,q.u)),u:unit()}:{}),...(e?{aim:q.aim-e,eased:e,goal:q.aim}:{}),done:doneOf(mine,q.ex)}}).filter(q=>ex(q.ex)&&(q.done||can.includes(q.ex))),left=list.filter(q=>q.done<q.sets);
  // Sets done on an exercise before it was swapped still count.
  const kept=Object.values(Object.fromEntries(p.swaps.map(w=>[w.from,w]))).filter(w=>!list.some(q=>q.ex===w.from)),old=sum(kept.map(w=>Math.min(w.done,doneOf(mine,w.from))));
  return{...p,list,left,got:old+sum(list.map(q=>Math.min(q.done,q.sets))),total:old+sum(list.map(q=>q.sets))}}
// The plan being looked at: the workout's, or the one not started yet.
const planOpen=()=>cur()?cur().plan||null:S.plan?.list&&S.plan.p===here()?.id?S.plan:null;
// The next easier and harder weights here for an exercise. Nothing is suggested on top of body weight until some has been used.
function stepsAt(id){
  const l=ladder(id),n=incOf(id),body=ex(id)?.body,flip=helps(id);
  return w=>{const down=l?l.findLast(q=>q<w)??null:w-n>0?Math.round((w-n)*100)/100:body&&w?0:null,up=body&&!w?null:l?l.find(q=>q>w)??null:Math.round((w+n)*100)/100;return flip?{down:up,up:down}:{down,up}}}
const setsAs=(id,l)=>{const have=ladder(id);return l.filter(s=>s.ex===id).map(s=>{const w=conv(s.w,s.u);return{w:have?near(have,w):w,r:s.r,...(s.f?{f:1}:{})}})};
// One exercise for a plan, with the weight, reps and sets to start on. Goes by workouts at this place, or anywhere if there are none.
// One that is new, or not done for weeks, goes by similar exercises (like.js): like has which, days how long ago, and f how much of last time.
function planItem(id,sets,keep){
  const st=startNow(id);if(st){const l=ladder(id),w=conv(st.w,st.u);return{ex:id,sets,first:sets,w:ex(id)?.body?null:l?near(l,w):w,u:unit(),aim:st.r,why:'found'}}
  const l=groups().filter(g=>!g.live&&g.sets.some(s=>s.ex===id)),same=l.filter(g=>g.p===here().id);
  const past=(same.length?same:l).map(g=>{const s=setsAs(id,g.sets),o=own(all('workouts'),g.id)?.plan?.list.find(q=>q.ex===id),was=o?.first;return{sets:uneased(id,withoutMax(id,s),o),planned:was&&Math.max(1,was-maxOf(s))}}),q0=startFor(id,past,stepsAt(id),sets,keep),q1=l.length?rusty(id,same[0]||l[0],l[0].at,q0):borrow(id),q=q1?{sets,...q1}:q0;
  return{ex:id,sets:q.sets,first:q.sets,w:q.w,u:unit(),aim:q.aim,why:q.why,...(q.like?.length?{like:q.like}:{}),...(q.why==='rusty'?{days:q.days,f:q.f}:{}),...(q.was==null?{}:{was:q.was})}}
// Suggestions for a new plan. An extra set only stays if the plan still fits the time.
function suggest(list,limit){const l=list.map(q=>planItem(q.ex,q.sets));if(limit)for(let i=l.length;i--;)if(l[i].sets>list[i].sets&&planTime(l)>limit*60)l[i]=planItem(list[i].ex,list[i].sets,true);return l}
// Works a planned exercise out again from the sets there are now, after one was changed, deleted or put back.
function replay(id){
  const w=cur(),p=w?.plan,q=p?.list.find(q=>q.ex===id),from=q?.from||p?.start.find(q=>q.ex===id);if(!from)return;
  const l=doneNow().filter(s=>s.ex===id),mine=setsAs(id,l),n={...q,sets:q.first,w:from.w,u:from.u,aim:from.aim-(q.eased||0)},log=[];if(!l.length){delete n.eased;delete n.goal;n.aim=from.aim}
  l.forEach((s,i)=>{const a=afterEased(id,mine.slice(0,i+1),n),was=p.log.find(o=>o.s===s.id);if(a.drop)n.sets--;
    log.push({s:s.id,...(was?{w:was.w==null?null:conv(was.w,was.u),aim:was.aim}:{w:n.w==null?null:conv(n.w,n.u),aim:n.aim}),u:unit(),to:a.w,next:a.aim,sets:n.sets,why:a.why});Object.assign(n,{w:a.w,u:unit(),aim:a.aim})});
  const keep=new Set(Object.values(db.days).flatMap(d=>Object.entries(d)).filter(([,s])=>s.s===w.id&&s.ex!==id).map(([k])=>k));
  setPlan(w.id,{...p,list:p.list.map(o=>o.ex===id?n:o),log:[...p.log.filter(o=>keep.has(o.s)),...log]})}
// Saves, changes or removes a set, and keeps the plan going on in step.
function changeSet(d,id,set){const s=set||setsOf(d)[id];putSet(d,id,set);if(s?.s&&s.s===cur()?.id)replay(s.ex)}
// Sets may have been changed in History while the workout was finished, so work the plan out again when it is reopened.
function catchUp(){const p=cur()?.plan,l=doneNow(),gone=p?.log.some(o=>!l.some(s=>s.id===o.s));for(const{ex}of p?.list||[])if(gone||l.some(s=>s.ex===ex))replay(ex)}
const setPlan=(id,plan)=>{const w=cur();if(w?.id!==id)return;const{id:_,...o}=w;putWorkout(id,{...o,plan})};
const weightText=(w,u)=>w?conv(w,u)+' '+unit():'no weight';
// Updates the plan after a set: what to do next, one set fewer after two short ones, and this exercise to the front of what is left.
function adjust(setId,id){
  const w=cur(),g=going(),q=g?.list.find(q=>q.ex===id);if(!q)return null;
  const mine=setsAs(id,doneNow()),a=afterEased(id,mine,q),sets=q.sets-(a.drop?1:0),more=mine.length<sets,n={...w.plan.list.find(q=>q.ex===id),w:a.w,u:unit(),aim:a.aim,sets,...(q.eased?{eased:q.eased,goal:q.goal}:{})};
  const full=o=>g.list.find(q=>q.ex===o.ex)?.done>=o.sets,rest=w.plan.list.filter(o=>o.ex!==id),left=g.left.filter(o=>o.ex!==id);
  setPlan(w.id,{...w.plan,list:[...rest.filter(full),n,...rest.filter(o=>!full(o))],log:[...w.plan.log,{s:setId,w:q.w==null?null:conv(q.w,q.u),u:unit(),aim:q.aim,to:a.w,next:a.aim,sets,why:a.why}]});
  const m=mate(w.plan.pairs,id),mq=left.find(o=>o.ex===m);if(mq){const p=cur().plan,i=p.list.find(o=>o.ex===m);setPlan(w.id,{...p,list:[...p.list.filter(o=>o.ex!==m&&full(o)),i,...p.list.filter(o=>o.ex!==m&&!full(o))]})}
  return{done:mine.length===sets&&left.length>1&&!mq,told:a.drop?`That was ${mine.at(-1).w?'heavy':'hard'}, so there’s one set fewer${more?` and ${weightText(a.w)} next`:''}`:more&&/^(up|down)$/.test(a.why)?`Next set ${weightText(a.w)}, as that one was ${a.why==='up'?'easy':'heavy'}`:''}}
// The plan with one exercise swapped, or left out when there is no "to". Only the sets still to do move over.
function swapped(p,from,to){
  const i=p.list.findIndex(q=>q.ex===from);if(i<0||p.list.some(q=>q.ex===to))return null;const mine=doneNow(),q=p.list[i],done=doneOf(mine,from);
  let n=null;if(to){const had=doneOf(mine,to),sets=Math.max(1,q.sets-done)+had;n=planItem(to,sets);n={...n,sets,first:sets,why:/^(set|fewer)$/.test(n.why)?'more':n.why,from:{w:n.w,u:n.u,aim:n.aim}};if(had){const e=easeBy(to,n.aim,shortOnes(p));if(e)n={...n,aim:n.aim-e,eased:e,goal:n.aim};const a=afterEased(to,setsAs(to,mine),n);n={...n,w:a.w,aim:a.aim,why:a.why}}}
  const list=p.list.toSpliced(i,1,...(n?[n]:[]));
  return{...p,list,...(p.fail===from&&cur()?{fail:failNext(p,list,to)}:{}),...(p.pairs?{pairs:p.pairs.map(l=>l.map(e=>e===from&&to?to:e))}:{}),...(p.loose?{loose:p.loose.flatMap(o=>o.ex===(p.freed?.[from]||from)?n?[n]:[]:[o]),freed:p.freed&&Object.fromEntries(Object.entries(p.freed).filter(([k])=>k!==from))}:{}),swaps:[...p.swaps,{from,to:to||'',i,sets:q.sets,done,at:Date.now()}]}}

/* ---------- calories ----------
   Resting burn a day (Mifflin-St Jeor) x effort (2024 Compendium of Physical Activities) x time, to the nearest 10.
   The details never leave this phone, except in a backup file. A workout keeps the figure it was saved with. */
const EFFORT={normal:['Normal',3.5],hard:['Hard',5],max:['Very hard',6]},SEX={f:['Female',-161],m:['Male',5],x:['Rather not say',-78]};
const inKg=m=>m.u==='lb'?m.w/2.20462:m.w;
function kcal(mins,effort='normal',year=new Date().getFullYear()){const m=all('me').main;return m&&mins>0?Math.max(10,Math.round((10*inKg(m)+6.25*m.h-5*(year-m.y)+SEX[m.sex][1])/1440*EFFORT[effort][1]*mins/10)*10):null}
const calOf=g=>g.live?null:g.cal||kcal(g.mins,'normal',new Date(g.at).getFullYear());
const calText=n=>n?`About ${n} calories`:'';
// Gives workouts finished before there were details their figure, so later changes to the details don't move it.
function keepCalories(){for(const w of Object.values(all('workouts')))if(w.end&&!w.cal){const n=kcal(Math.floor((w.end-w.at)/6e4),'normal',new Date(w.at).getFullYear());if(n)w.cal=n}write('workouts',all('workouts'));GROUPS=null}
// The number in "180 cm" or "80,5", or nothing.
const firstNumber=t=>{const m=t.replace(',','.').match(/\d+(\.\d+)?/);return m?Number(m[0]):''};
// What is wrong with the details typed in, by field.
function badMe({h,w,y,sex}){const k=inKg({w,u:unit()}),bad={},now=new Date().getFullYear();if(!(h>=100&&h<=250))bad.h='Type your height in cm, from 100 to 250.';if(!(k>=30&&k<=300))bad.w=unit()==='kg'?'Type your weight in kg, from 30 to 300.':'Type your weight in lb, from 67 to 661.';if(!(Number.isInteger(y)&&y>=1920&&y<=now-13))bad.y=`Type a year from 1920 to ${now-13}.`;if(!Object.hasOwn(SEX,sex||''))bad.sex='Pick one.';return bad}

const boxes=c=>c.items.map(ex).filter(x=>x&&fits(x,c.kit));
// What can be logged in the workout going on: the place's exercises, or the mat's.
const roomOf=c=>cur()?.plan?.mat?matBoxes():boxes(c);
const inDay=(d,wu)=>Object.entries(setsOf(d)).filter(([,s])=>!s.wu===!wu).map(([id,s])=>({id,...s})).sort((a,b)=>a.t-b.t);
// Warm-up sets are kept with the rest but marked wu. Everything that counts sets goes through listDay, which leaves them out.
const listDay=d=>inDay(d),warmDay=d=>inDay(d,1);
const warmOf=(g,id)=>uniq([g.d,...g.sets.map(s=>s.d),...(g.live?[dayId()]:[])]).flatMap(d=>warmDay(d).filter(s=>(own(all('workouts'),s.s||'')?s.s:d+'~'+s.p)===g.id&&(!id||s.ex===id)).map(s=>({...s,d}))).sort((a,b)=>a.t-b.t);
const warmNow=()=>{const w=cur();return w?warmOf({id:w.id,d:dayId(new Date(w.at)),live:true,sets:doneNow()}):[]};
// Warm-ups go with a workout that has no other sets left. Gives back what was removed.
function dropWarm(l){for(const s of l)putSet(s.d,s.id,null);return()=>{for(const{d,id,...s}of l)putSet(d,id,s)}}
// About half the weight for 10, then three quarters for 5, using weights there are here. Only for lifts that use several joints.
function warmUps(id,w){
  const l=ladder(id),out=[];if(!w||ex(id)?.body||helps(id)||!moveOf(id)?.[1])return out;
  for(const[k,r]of[[.5,10],[.75,5]]){const v=l?near(l,w*k):Math.round(w*k/incOf(id))*incOf(id);if(v>0&&v<w*.9&&!out.some(o=>o.w===v))out.push({w:v,r})}return out}
function warmCard(pl){
  const q=pl?.left[0];if(!q?.w||doneNow().length||cur().nowu)return'';const w=conv(q.w,q.u),l=warmUps(q.ex,w),did=warmNow().filter(s=>s.ex===q.ex);if(!l.length)return'';
  const is=o=>did.find(s=>conv(s.w,s.u)===o.w&&s.r===o.r),all=l.every(is);
  return `<section class="offer warm" id="warm"><p>${all?'Warmed up':'Warm up first'}</p><small>${esc(nameOf(q.ex))}, before your sets at ${weightText(w,unit())}. Tap each one when it’s done.</small><div>${l.map((o,i)=>{const d=is(o);return `<button class="more" data-a="${d?'unwarm':'warm'}" data-ex="${esc(q.ex)}" data-w="${o.w}" data-r="${o.r}" data-id="${d?esc(d.id):''}" data-d="${d?d.d:''}" id="wu-${i}" aria-pressed="${!!d}">${d?'✓ ':''}${fmt({...o,u:unit()})}</button>`}).join('')}${all?'':'<button class="skip" data-a="nowarm" id="nowarm">Skip</button>'}</div></section>`}
const warmTick=on=>`<button class="fill wide wtick" data-a="setwu" id="setwu" aria-pressed="${!!on}"><i>${on?'✓':''}</i><span class="tx"><b>Warm-up set</b><small>Left out of your bests and totals</small></span></button>`;
const days=()=>Object.keys(db.days).sort().reverse();
// The latest set of an exercise, preferring one logged at the current place. Rebuilt after each change.
function last(id){
  if(!LAST){LAST=Object.create(null);for(const d of days().reverse())for(const s of listDay(d)){const e=LAST[s.ex]??={at:Object.create(null)};e.any=s;e.at[s.p]=s}}
  return LAST[id]?.at[here()?.id]||LAST[id]?.any}
// Seconds in words: 45 sec, 1 min, 1 min 15 sec.
const secs=n=>[n>=60&&Math.floor(n/60)+' min',(n%60||n<60)&&n%60+' sec'].filter(Boolean).join(' ');
const amount=(id,n)=>holds(id)?secs(n):plural(n,'rep');
const fmt=s=>s.w?`${conv(s.w,s.u)} ${unit()} × ${holds(s.ex||s.id)?secs(s.r):s.r}`:amount(s.ex||s.id,s.r);
// Three rep choices and three weight choices, centred on what the plan suggests, or else on the last set logged.
function base(id){const x=ex(id),p=beforeMax(last(id)),q=going()?.list.find(q=>q.ex===id);if(q?.w!=null)return{r:q.aim,w:conv(q.w,q.u)};if(q&&!p)return{r:q.aim,w:x?.body?0:unit()==='kg'?20:45,...(startNow(id)||q.why==='like'?{}:{none:1})};const st=startNow(id);if(st)return{r:st.r,w:conv(st.w,st.u)};return p?{r:p.r,w:conv(p.w,p.u)}:{r:holds(id)?newAim(id):10,w:x?.body?0:unit()==='kg'?20:45,none:1}}
// One step lower, the same, one step higher. The lower one stops at min; if v is already there, go up instead.
const three=(v,step,min)=>{const lo=Math.max(min,v-step);return(lo<v?[lo,v,v+step]:[v,v+step,v+2*step]).map(x=>Math.round(x*100)/100)};
// A kit's weights as [value, unit]. Plain numbers are in the kit's own unit; ones added in another unit keep theirs.
const kitList=(kit,k)=>(kit.w[k]||[]).map(x=>Array.isArray(x)?x:[x,kit.u]);
// The weights owned at this place for an exercise, or null when no list applies.
function owned(id,at=here()){
  const k=at?.kit,x=ex(id);if(!k||!x)return null;const n=needOf(x),kinds=n.split(/[+|]/).filter(q=>WK[q]),free=x.body&&!kinds.length;
  const w=(free?['dumbbell']:kinds).flatMap(q=>kitList(k,q)).map(([v,u])=>conv(v,u));if(free)w.push(0);
  return w.length?[...new Set(w)].sort((a,b)=>a-b):null}
const near=(l,v)=>l.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a);
/* A machine's own weights at one place, kept with the place as gaps: {exercise: {min, gap, bands: [{from, gap}], u}}.
   Without one, the choices step by the exercise's saved gap (inc) from the last weight used. */
const tidy=n=>Math.round(n*1000)/1000,topOf=u=>u==='lb'?1100:500;
// Every weight on it. The weight where the gap changes is always one of them.
function stackOf({min,gap,bands=[],u}){
  const l=bands.filter(b=>b.from>min).sort((a,b)=>a.from-b.from),out=[];
  for(let w=min,i=0;w<=topOf(u)&&out.length<1000;){while(i<l.length&&w>=l[i].from)gap=l[i++].gap;out.push(w);const next=tidy(w+gap);w=i<l.length&&next>l[i].from?l[i].from:next}
  return out}
const stackAt=(id,at)=>{const m=own(at?.gaps||{},id);return m&&!ex(id)?.body?uniq(stackOf(m).map(w=>conv(w,m.u))):null};
// The weights to choose from at a place, lightest first, or null when any will do.
const ladder=(id,at=here())=>owned(id,at)||stackAt(id,at);
const canGap=(id,at)=>!!at&&!!ex(id)&&!ex(id).body&&!owned(id,at);
// A lightest weight that puts the last weight used on the list.
const startOf=(gap,last)=>{const over=tidy(last%gap);return over>0&&over<gap?over:gap};
// A gap setting read from numbers that may be anything, or null if they don't make sense together.
function readGap(m){
  if(!isObj(m))return null;const u=m.u==='lb'?'lb':'kg',ok=(v,lo)=>typeof v==='number'&&v>=lo&&v<=topOf(u),l=m.bands??[];
  return ok(m.gap,.1)&&ok(m.min,.1)&&Array.isArray(l)&&l.length<=3&&l.every(b=>isObj(b)&&ok(b.gap,.1)&&ok(b.from,.1)&&b.from>m.min)?{min:tidy(m.min),gap:tidy(m.gap),bands:l.map(b=>({from:tidy(b.from),gap:tidy(b.gap)})),u}:null}
function weights(id,{w:v,none}){const have=owned(id),l=have||ladder(id);if(!l)return{o:three(v,incOf(id),0),cur:v};const cur=have&&none&&v?l[Math.min(1,l.length-1)]:near(l,v),i=Math.max(0,Math.min(l.indexOf(cur)-1,l.length-3));return{o:l.slice(i,i+3),cur}}
const incOf=id=>ex(id)?.inc||2.5;

/* ---------- pictures ---------- */
const slug=id=>id?.slice(2)||'';
// A picture's name: the one chosen for the exercise, or its own. A stand-in from before it had its own is ignored.
const picKey=x=>{const own=slug(x?.id);return Object.hasOwn(P,x?.pic||'')&&!(HOW[own]&&libOf(x.id)&&HOW[own].borrowed===x.pic)?x.pic:Object.hasOwn(P,own)?own:'chest-press-machine'};
// Small pictures take a moment to work out the first time, so the ones on screen are drawn first and the rest between other work.
const PICS={},pic=k=>`<svg class="pic" viewBox="0 0 100 100" aria-hidden="true" data-pic="${k}">${PICS[k]||''}</svg>`;
let picT;
function fillPics(ms=50){
  clearTimeout(picT);const end=performance.now()+ms;
  do{
    const l=[...document.querySelectorAll('[data-pic]:empty')];if(!l.length)return;
    const e=l.find(e=>{const b=e.getBoundingClientRect();return b.width&&b.bottom>0&&b.top<innerHeight})||l[0],k=e.dataset.pic;e.innerHTML=PICS[k]??=drawMove(k,P[k]);
  }while(performance.now()<end);
  picT=setTimeout(fillPics,16,8)}

/* ---------- the moving picture ----------
   FIG is the one on the open how-to page: view is Both or one view's name, turned the angle it was dragged to, soft what drawMove keeps for each view. */
let FIG=null,figT;
const figOf=id=>{if(FIG?.id!==id){const l=Object.keys(moveViews(id));FIG={id,view:l.length>1?'Both':l[0],turned:null,t:0,clock:0,play:!matchMedia('(prefers-reduced-motion: reduce)').matches,soft:{}}}return FIG};
function player(id){
  const f=figOf(id),all=Object.keys(moveViews(id)),l=f.view==='Both'?all:[f.view],note=moveNote(id);
  return `<div class="views${l.length<2?' one':''}" id="fig">${l.map(n=>`<button class="v" data-view="${n}" ${l.length>1?`data-a="view" data-k="${n}" aria-label="${n} view, tap to enlarge"`:`aria-label="${n} view, drag to turn"`}><span>${f.turned?'Turned':n}</span><svg viewBox="0 0 100 100" aria-hidden="true"></svg></button>`).join('')}</div>
   <div class="vbar">${(all.length>1?['Both',...all]:[]).map(n=>`<button data-a="view" data-k="${n}" id="vw-${n.replace(' ','-')}" aria-pressed="${n===f.view&&!f.turned}">${n}</button>`).join('')}<button data-a="play" id="play">${f.play?'Pause':'Play'}</button></div>
   ${note?`<p class="mnote" id="mnote">${esc(note)}</p>`:''}${l.length<2?'<p class="soft small mnote">Drag the picture to turn it.</p>':''}`}
function drawFig(){const f=FIG,V=moveViews(f.id);for(const b of document.querySelectorAll('#fig .v')){const n=b.dataset.view,soft=f.soft[n]??={};soft.now=performance.now();b.querySelector('svg').innerHTML=drawMove(f.id,f.t,f.turned||V[n],{arrows:f.t<.02&&!f.turned&&(!movePace(f.id)||f.clock<=WAIT),soft})}}
// Hold the start, move, hold the finish, return more slowly.
// stay: longer at the finish, for stretches.
function phase(ms,stay=0){const s=ms/1000%(4.6+stay),ease=t=>t*t*(3-2*t);return s<.6?0:s<2.1?ease((s-.6)/1.5):s<2.8+stay?1:1-ease((s-2.8-stay)/1.8)}
// Some moves never stop: a swing keeps swinging and a sled keeps going forwards. They wait at the start once, with the arrow.
const WAIT=600,stepOf=f=>{const p=movePace(f.id);if(!p)return phase(f.clock,f.id.startsWith('st-')?1.8:0);const s=Math.max(0,f.clock-WAIT)/1000/p[1];return p[0]==='flow'?.5-.5*Math.cos(s*2*Math.PI):s%1};
function animate(){
  clearInterval(figT);if(!$('fig')||!FIG)return;let last=performance.now();drawFig();
  figT=setInterval(()=>{
    const f=FIG,e=$('fig'),now=performance.now(),d=Math.min(80,now-last);last=now;if(!f||!e)return clearInterval(figT);
    if(!f.play||document.hidden||e.getBoundingClientRect().bottom<0)return;
    f.clock+=d;const t=stepOf(f);if(t!==f.t||Object.values(f.soft).some(q=>q.old&&now-q.since<200)){f.t=t;drawFig()}},33)}
function turn(by,from){FIG.turned=[from[0]-by,from[1]];document.querySelector('#fig .v span').textContent='Turned';for(const b of document.querySelectorAll('.vbar [aria-pressed=true]'))b.setAttribute('aria-pressed',false);drawFig()}

/* ---------- pages ----------
   The address after # names the page, so Android's back button closes it. Each step into the app is one deeper. */
let leaving=false;const scrolls=[];
const route=()=>location.hash.slice(1),depth=()=>history.state?.d||0;
function show(y=0){render();scrollTo(0,y);if(S.focus&&$('op1')){S.focus=0;$('op1').scrollIntoView({block:'center'});$('op1').focus({preventScroll:true})}}
function go(v){scrolls[depth()]=scrollY;FIG=null;if(!v.startsWith('ex/'))S.pt=null;S.kept=S.erased=S.goal=0;S.pairing=null;history.pushState({d:depth()+1},'','#'+v);show()}
function swap(v){FIG=null;history.replaceState(history.state,'','#'+v);show();after()}
// Opens the page that was waiting for the way back to finish.
function after(){const v=S.then;S.then='';if(v)go(v)}
// Steps back n pages, or to the main screen when n is left out. Falls back to a plain change if this page was opened directly.
function leave(n=depth()){
  if(leaving)return;const to=route().startsWith('place/')&&n===1&&!cur()?'place':'';
  if(!depth())return swap(to);
  leaving=true;history.go(-n);setTimeout(()=>{if(leaving){leaving=false;swap('')}},1000)}
function arrived(){leaving=false;S.opt='';leftFind();leftFail();FIG=S.pairing=null;S.goal=0;if(S.erased&&route())history.replaceState(history.state,'','#');// the page underneath could be Settings or an old #add= link
  if(!route())S.plan=null;if(readLink())return;
  if(!route().startsWith('new')&&!route().startsWith('place/')&&D){
    const d=D;D=null;
    if(d.id){if(changed(d))toast('Changes not saved',()=>{addTyped(d);store(d)},'Save them')}
    else if(d.items.length||hasKit(d.kit)||hasTyped(d))toast(d.name+' isn’t saved yet',()=>{D=d;go(d.items.length||!d.kit?'new/items':'new/kit')},'Keep going')}
  show(scrolls[depth()]||0);after()}

/* ---------- views ---------- */
const notice=()=>saveFailed?'<p class="note">Your last change could not be saved. Your phone may be out of storage. Make a backup in Settings.</p>':'';
const chips=(l,d,wu)=>`<div class="chips${wu?' wu':''}">${wu?'<span>Warm-up</span>':''}${l.map((s,i)=>`<button data-a="editset" data-d="${esc(d||s.d)}" data-id="${esc(s.id)}" aria-label="Edit set ${i+1}, ${esc(fmt(s))}${s.f?', until failure':''}">${esc(fmt(s))}${s.f?'<i class="fmax">max</i>':''}</button>`).join('')}</div>`;
const steppers=(v,hold)=>[['w','weight',unit()],hold?['r','time','seconds']:['r','reps','reps']].map(([k,n,l])=>`<div class="step"><button data-a="step" data-k="${k}" data-n="-1" id="m${k}" aria-label="Less ${n}">−</button><label>
  <input id="v${k}" data-k="${k}" inputmode="${k==='w'?'decimal':'numeric'}" autocomplete="off" value="${esc(v[k])}">${l}</label><button data-a="step" data-k="${k}" data-n="1" id="p${k}" aria-label="More ${n}">+</button></div>`).join('');
const backBar=(right='')=>`<header class="back"><button data-a="back" id="back"><span aria-hidden="true">‹ </span>Back</button>${right}</header>`;
const nameOf=id=>ex(id)?.name||last(id)?.n||'Exercise';
const partsOf=l=>PARTS.filter(p=>l.some(x=>x.part===p));
const uniq=l=>[...new Set(l)];
const plates=mine=>{const load=s=>(conv(s.w,s.u)||1)*(s.r||1),max={},order=uniq(mine.map(s=>s.ex));mine.forEach(s=>max[s.ex]=Math.max(max[s.ex]||0,load(s)));
  return `<div class="bar" aria-hidden="true">${mine.map(s=>`<i class="${order.indexOf(s.ex)%2?'alt':''}" style="height:${Math.round(38+44*load(s)/max[s.ex])}px"></i>`).join('')}</div>`};

// Built-in exercises worth offering at a place: new in an update, or possible since its equipment changed.
// A place with no equipment list is only offered ones that need none, as nobody has said what is there.
const offers=c=>c?LIB.filter(x=>(x.since>(c.seen||1)||c.kit&&c.offer?.includes(x.id))&&!c.items.includes(x.id)&&(c.kit?canDo(x,c.kit):!needOf(x))).map(x=>x.id):[];
// Mixes body parts, so the boxes don't start with ten arm exercises in a row.
function mix(ids){const by=PARTS.map(p=>ids.filter(i=>ex(i)?.part===p)),out=[];while(out.length<ids.length){const n=out.length;for(const l of by)if(l.length)out.push(l.shift());if(n===out.length)break}return[...out,...ids.filter(i=>!out.includes(i))]}

const isFav=id=>Object.hasOwn(all('favourites'),id);
const star=on=>`<svg class="star${on?' on':''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 6 6.5.8-4.8 4.5 1.3 6.5-5.8-3.2-5.8 3.2 1.3-6.5L2.7 9.6l6.5-.8z"/></svg>`;

function home(){
  const c=here();
  if(!c)return `${S.erased?'<p class="erased" id="erased" role="status">Everything has been erased.</p>':''}<div class="top"><h1>Where do you train?</h1><p class="soft">Start with one. You can add the others later.</p></div>${notice()}<div class="first"><button data-a="newplace" data-n="Gym" id="fg">Gym${pic('lat-pulldown')}</button><button data-a="newplace" data-n="Home" id="fh">Home${pic('push-up')}</button><button class="pl" data-a="go" data-v="new" id="fo">Somewhere else</button><button data-a="choose" id="choose" class="rs">Restore from a backup</button></div>`;
  if(!cur())return start();
  const mine=doneNow(),xs=roomOf(c),onMat=!!cur().plan?.mat,parts=partsOf(xs),favs=xs.filter(x=>isFav(x.id)),pl=going();if(S.part===undefined)S.part=pl?'plan':favs.length?'fav':null;const on=setNow();if(on?.end&&!S.pick)S.pick={id:on.id,...(on.r==null?{}:{r:on.r})};const doing=on&&!on.end?on.id:'';if(S.part!=='fav'&&!(pl&&S.part==='plan')&&!parts.includes(S.part))S.part=null;
  const pv=S.part==='plan',n=pv||onMat?0:offers(c).length;let shown=pv?[...pl.left,...pl.list.filter(q=>q.done>=q.sets)].map(q=>ex(q.ex)):S.part==='fav'?favs:xs.filter(x=>!S.part||x.part===S.part);if(on?.end&&!shown.some(x=>x.id===on.id))shown=[ex(on.id),...shown];// a set still waiting for its reps is asked for under every filter
  return `<header class="head"><nav><div class="tx"><h1>${onMat?'On the mat':esc(c.name)}</h1><span class="soft small" id="mins"></span></div>${restChip()}<button class="fill" data-a="${mine.length?'go':'cancel'}" data-v="workout" id="finish">${mine.length?'Finish':'Cancel'}</button></nav>${restRow()}
  <div class="parts" role="group" aria-label="Show">${[...(pl?['plan']:[]),'fav',null,...(parts.length>1?parts:[])].map(p=>`<button data-a="part" data-p="${p||''}" id="pt-${p?p.replace(' ','-'):'all'}" aria-pressed="${S.part===p}">${p==='plan'?'Plan':p==='fav'?'Favourites':p||'All'}</button>`).join('')}</div></header>${notice()}
  ${n?`<section class="offer" id="offer"><p>${plural(n,'more exercise')} ${c.kit?'you can do with your equipment':'that need'+(n===1?'s':'')+' no equipment'}</p><div><button class="go" data-a="addoffer" id="addoffer">Add ${n===1?'it':'all '+n}</button><button class="fill" data-a="nooffer" id="nooffer">Not now</button></div></section>`:''}
  ${pv?endCard(pl):''}${pv&&pl.list.length&&pl.left.length<2?`<section class="offer" id="more"><p>${pl.left.length?'This is your last exercise':'You’ve finished your plan'}</p><div><button class="${pl.left.length||pl.ends?.length&&!endRecord(cur().id)?'more':'go'}" data-a="go" data-v="add" id="addmore">Add another exercise</button></div></section>`:''}
  ${pv?easeCard(pl)||(onMat?'':findCard(pl)||warmCard(pl)):''}
  ${pv&&!shown.length?`<p class="pad" style="padding-top:20px">The exercises in this plan aren’t at ${esc(c.name)} any more. Tap All to see what is.</p>`:''}
  ${xs.length||pv?'':'<p class="pad" style="padding-top:20px">No exercises here yet. Tap Change exercises to choose some.</p>'}
  ${xs.length&&!pv&&!shown.length?`<section class="nofav" id="nofav">${star(false)}<h2>${Object.keys(all('favourites')).length?'No favourites at '+esc(c.name):'No favourites yet'}</h2><p class="soft">Tap the star on any exercise to keep it here.</p><button class="fill" data-a="part" data-p="" id="showall">Show all exercises</button></section>`:''}
  <div class="grid${pv?' inplan':''}">${shown.map(x=>{const e=x.id,n=esc(x.name),v=base(e),p=last(e),done=mine.filter(s=>s.ex===e),q=pv&&pl.list.find(q=>q.ex===e),full=q&&q.done>=q.sets,next=doing?e===doing:q&&pl.left[0]?.ex===e,tip=q&&!full&&!v.none?esc(fmt({ex:e,w:weights(e,v).cur,r:v.r,u:unit()})):'';// what to do on the next set, once there is something to go by
    if(S.pick?.id===e){const w=S.pick.r!=null,{o,cur}=w?weights(e,v):holds(e)?{o:three(by5(v.r),v.r>=60?15:5,5),cur:by5(v.r)}:{o:three(v.r,2,1),cur:v.r};
      return `<div class="box ask" role="group" aria-label="${n}, choose ${w?'weight':holds(e)?'time':'reps'}"><b class="nm">${n}</b>${noteOf(e)?`<small class="nt">${esc(noteOf(e))}</small>`:''}${o.map((k,i)=>`<button class="o ${k===cur&&!v.none?'same':''}" data-a="${w?'log':'reps'}" data-id="${esc(e)}" data-n="${k}" id="op${i}">${w?(k?k+' '+unit():'No weight'):amount(e,k)}</button>`).join('')}${!w&&canFind(e)?`<button class="tst" data-a="find" data-id="${esc(e)}" id="tst">Not sure? Test it</button>`:!w?`<button class="tst" data-a="failgo" data-id="${esc(e)}" id="tofail">Go until failure</button>`:''}<footer><button data-a="${w?'pick':'unpick'}" data-id="${esc(e)}" id="bk"><span aria-hidden="true">‹ </span>${w?amount(e,S.pick.r):'Back'}</button>${w&&canGap(e,c)?`<button data-a="gaps" data-id="${esc(e)}" data-p="${esc(c.id)}" id="gp" aria-label="Gaps between weights">Gaps</button>`:''}<button data-a="other" data-id="${esc(e)}" id="ot">Other</button></footer></div>`}
    return `<div class="box${next?' next':''}"><button class="hit" data-a="tile" data-id="${esc(e)}" id="b-${esc(e)}"><span class="art">${pic(picKey(x))}<span class="pips">${'<i></i>'.repeat(Math.min(done.length,8))}${q?'<i class="no"></i>'.repeat(Math.max(0,Math.min(q.sets,8)-done.length)):''}</span>${next?`<span class="tag">${doing?'Now':pl.left.some(q=>q.ex===mate(pl.pairs,e))?'Superset':'Next'}</span>`:full?'<span class="tag did">✓ Done</span>':''}</span><span class="cap"><span class="nm">${n}</span><small>${tip?done.length?`Set ${q.done+1} of ${q.sets}`:plural(q.sets,'set')+(q.eased?`, ${plural(q.eased,'rep')} fewer`:''):q&&!done.length?plansets(q):done.length?(q?`${q.done} of ${plural(q.sets,'set')}`:plural(done.length,'set'))+', '+esc(fmt(done.at(-1))):startNow(e)?'Start at '+esc(fmt({ex:e,...startNow(e)})):p?'Last '+esc(fmt(p)):'Not logged yet'}</small>${failNow(q)?`<b class="aim flt">Until failure</b>`:tip?`<b class="aim">Try ${tip}</b>`:''}</span></button>${q?full?'':`<button class="swp once" data-a="swapex" data-id="${esc(e)}" id="sx-${esc(e)}" aria-label="Swap ${n}"><span>Swap</span></button>`:`<button class="fav" data-a="star" data-id="${esc(e)}" id="st-${esc(e)}" aria-pressed="${isFav(e)}" aria-label="Favourite: ${n}">${star(isFav(e))}</button>`}<button class="how" data-a="go" data-v="ex/${esc(e)}" id="h-${esc(e)}" aria-label="How to do ${n}"><span>?</span></button></div>`}).join('')}</div>
 ${pv&&pl.left.length>1?'<div class="pad"><button class="fill wide" data-a="go" data-v="next" id="different">Do a different one next</button></div>':onMat?'':'<div class="pad"><button class="fill wide" data-a="editpart" data-v="place/items" id="change">Change exercises</button></div>'}
  <button class="today" data-a="go" data-v="workout" id="today"><span>${pl?.total?`<b>${pl.left.length?'Your plan':'Plan done'}</b> ${pl.got} of ${plural(pl.total,'set')}`:`<b>This workout</b> ${mine.length?plural(mine.length,'set'):'No sets yet'}`}</span><span><span aria-hidden="true"> ›</span></span></button>${restBar()}`}

// How long to rest is picked before starting, and kept for next time. 0 is no limit: the bar just counts up, and never turns orange.
const RESTS=[60,90,120,0],restPref=()=>cur()?.rest??(matOn()?matRest():all('prefs').main?.rest??90),restName=n=>n?n<60?n+' sec':(n===90?'1½':n/60)+' min':'Count up';
const restPick=()=>`<section class="restpick"><h2 id="resth">Rest between sets</h2><div role="group" aria-labelledby="resth">${(matOn()?MATREST:RESTS).map(n=>`<button data-a="restlen" data-n="${n}" id="rl-${n}" aria-pressed="${restPref()===n}">${restName(n)}</button>`).join('')}</div></section>`;
// Changes the rest partway through. It is kept on the workout, so the usual length comes back with the next one.
const restChip=()=>{const r=restPref(),on=S.opt==='wkrest';return `<button class="rchip" data-a="optchip" data-k="wkrest" id="oc-wkrest" aria-expanded="${on}"><small>Rest</small><span>${restName(r)} <i aria-hidden="true">${on?'▴':'▾'}</i></span></button>`};
const restRow=()=>S.opt==='wkrest'?`<div class="rrow" role="group" aria-label="Rest for this workout">${(matOn()?MATREST:RESTS).map(n=>`<button data-a="wkrest" data-n="${n}" id="wr-${n}" aria-pressed="${restPref()===n}">${restName(n)}</button>`).join('')}</div>`:'';
// The countdown runs from the last set's own time, so it is still right after the app has been closed. S.rest holds changes to this one rest:
// add: seconds more or less, skip, pause: when it was paused, off: milliseconds paused before that. The next set starts a new rest, so nothing stays paused.
// A set being done: S.set is {id, wk: its workout, at: when it was started, end: when it was stopped}. Once stopped the rest runs from there,
// while the reps and weight are picked, and the set is saved with that time, so the rest carries on.
const setNow=()=>{const s=S.set;return s&&s.wk===cur()?.id&&ex(s.id)?s:null};
// Once a set of id is saved, nothing is being timed any more. One of another exercise, stopped but with no reps yet, is still asked for.
const setSaved=id=>{if(S.set&&(S.set.id===id||!S.set.end))S.set=null};
function resting(){const on=setNow(),s=on?on.end&&{t:on.end}:doneNow().at(-1);if(!s)return;const mine=S.rest?.t===s.t?S.rest:{t:s.t,add:0},all=restPref()+mine.add,left=all-((mine.pause||Date.now())-s.t-(mine.off||0))/1000;return mine.skip||left<(restPref()?-600:-3600)?null:{s,all,left,mine,paused:!!mine.pause}}
// Between the two halves of a superset there is no rest: the bar names the other one instead.
function straight(){const on=setNow(),l=on?{ex:on.id}:doneNow().at(-1),g=l&&going(),m=g&&mate(g.pairs,l.ex),q=m&&g.left.find(q=>q.ex===m);return q&&q.done<doneOf(doneNow(),l.ex)+(on?1:0)?m:''}
const restBar=()=>'<section id="resting" class="resting" aria-label="Set and rest timer" hidden><div><b id="restleft"></b><span id="restsay" role="status"></span></div><div id="restnext" hidden><b></b><span></span></div><button data-a="restadd" data-n="-15" id="restless" aria-label="15 seconds less">−15</button><button data-a="restadd" data-n="15" id="restmore" aria-label="15 seconds more">+15</button><button data-a="restpause" id="restpause">Pause</button><button data-a="restskip" id="restskip">Skip</button><button data-a="setcancel" id="setcancel" aria-label="Cancel this set"><span>Cancel</span><i>✕</i></button><button data-a="setgo" id="setgo">Start</button><i id="restline"></i></section>';
// What comes next, as {id, name, say: set and target}: the plan's next exercise, or with no plan the last one again. Or the same for one exercise.
function upNext(id){
  const g=going(),mine=doneNow();if(!id&&g&&!g.left.length)return{name:'Plan done',say:g.ends?.length&&!endRecord(cur().id)?'Stretches next':'Finish, or add another'};
  id||=g?.left[0].ex||mine.at(-1)?.ex;if(!id)return{name:'Tap an exercise',say:'when you start your set'};
  const q=g?.list.find(q=>q.ex===id),v=base(id),set=q&&q.done<q.sets?`Set ${q.done+1} of ${q.sets}`:`Set ${doneOf(mine,id)+1}`;
  return{id,name:nameOf(id),say:set+(failNow(q)?', until failure':v.none?'':', '+fmt({ex:id,w:weights(id,v).cur,r:v.r,u:unit()}))}}
// The bar at the bottom, there for the whole workout: ready for a set, timing one, or resting. Other pages only show it when it has something to time.
function drawRest(){
  const el=$('resting');if(!el)return;const at=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t},see=(...l)=>{for(const k of['restless','restmore','restpause','restskip','setcancel','setgo','restline','restnext'])$(k).hidden=!l.includes(k)};
  const s=setNow(),busy=s&&!s.end,r=busy?null:resting(),free=!restPref(),over=r&&!free&&r.left<=0,mate=r&&straight(),home=!route(),ready=!busy&&!r,named=busy||ready||over&&!mate,n=!named?null:s?.end?{name:nameOf(s.id),say:s.r==null?'Pick your reps':'Pick the weight'}:upNext(busy?s.id:''),go=home&&!s;
  el.hidden=ready&&!home;document.body.classList.toggle('hasrest',!el.hidden);if(el.hidden)return;
  for(const[k,v]of Object.entries({straight:mate,over:over&&!mate,paused:r?.paused&&!mate,named,doing:busy}))el.classList.toggle(k,!!v);
  if(n){const[a,b]=$('restnext').children;if(a.textContent!==n.name)a.textContent=n.name;if(b.textContent!==n.say)b.textContent=n.say}
  at('setgo',busy?'Done':'Start');
  if(busy){see('restnext','setcancel','setgo');at('restleft',clock(Math.max(0,Math.floor((Date.now()-s.at)/1000))));return at('restsay','Timing your set')}
  if(ready){see('restnext',n.id&&'setgo');at('restleft',n.id||!doneNow().length?'0:00':'');return at('restsay','Ready')}
  if(mate){see(go?'setgo':'restskip');at('restleft','No rest yet');at('restskip','Hide');return at('restsay','Straight on to '+nameOf(mate))}
  const start=go&&(free||over&&n.id);
  see(over&&'restnext',!over&&!free&&!r.paused&&'restless',!over&&!free&&!r.paused&&'restmore',!over&&'restpause',start?'setgo':!s||!over&&!free?'restskip':'',!free&&'restline');
  at('restleft',(over?'+':'')+clock(r.left>0?Math.ceil(r.left):Math.floor(-r.left)));at('restsay',r.paused?'paused':free?'resting':over?'Rest over':'rest left');
  at('restpause',r.paused?'Resume':'Pause');at('restskip',over||free?'Hide':'Skip');$('restline').style.width=free?0:over?'100%':Math.min(100,r.left/r.all*100)+'%'}

// Saved workouts: {n: name, p: place, list: [{ex, sets}], areas, bench, pairs}. Weights are worked out afresh each time.
const canSaved=o=>{const c=places().find(c=>c.id===o.p),l=c?(o.mat?matBoxes():boxes(c)).map(x=>x.id):[];return o.list.filter(q=>l.includes(q.ex))};
const savedList=()=>Object.entries(all('plans')).map(([id,o])=>({id,...o})).filter(o=>canSaved(o).length).sort((a,b)=>b.used-a.used);
const openSaved=id=>{const o=all('plans')[id];S.saved=null;setPref({place:o.p});S.plan={p:o.p,areas:o.areas||[],limit:0,bench:o.bench||'',missed:[],none:[],swaps:[],sid:id,title:o.n,pairs:o.pairs||[],...matBits(o),list:suggest(canSaved(o),0)};S.plan.was=shapeOf(S.plan)};
const shapeOf=p=>JSON.stringify([p.list.map(q=>[q.ex,q.sets]),pairsIn(p),p.ends||[]]);
function savedCards(c){const l=savedList().filter(o=>o.p===c.id);return l.length?`<h2 class="pad gh2">Your saved workouts</h2>${l.map(o=>{const q=canSaved(o);return `<div class="prow"><button class="row" data-a="opensaved" data-id="${esc(o.id)}" id="sv-${esc(o.id)}"><span class="th">${pic(picKey(ex(q[0].ex)))}</span><span class="tx"><b>${esc(o.n)}</b><small>${plural(q.length,'exercise')}, about ${tuned(o.mat,()=>minsFor({list:q,pairs:o.pairs}))+(o.ends?.length?stMins(o.ends):0)} min</small></span></button><button class="fill once" data-a="startsaved" data-id="${esc(o.id)}" id="ss-${esc(o.id)}" aria-label="Start ${esc(o.n)}">Start</button></div>`}).join('')}`:''}
const nameFor=(p,t=Date.now())=>`${new Date(t).toLocaleDateString(undefined,{weekday:'long'})} ${p.areas?.length&&p.areas.length<3?listOf(p.areas.map(a=>a.toLowerCase())):p.areas?.length?'full body':'workout'}`;
function savedTools(p){const o=p.sid&&all('plans')[p.sid];if(!o)return `<div class="pad"><button class="fill wide" data-a="keepplan" id="keepplan">Save this workout to use again</button></div>`;
  return `<div class="pad"><div class="btns">${shapeOf(p)===p.was?'':'<button class="fill" data-a="updsaved" id="updsaved">Save changes</button>'}<button class="fill" data-a="renamesaved" id="renamesaved">Rename</button><button class="fill" data-a="dropsaved" id="dropsaved">Delete</button></div></div>`}

/* ---------- weekly goal ---------- */
// The sets of the workouts begun on a day, so one that runs past midnight is one day, as in History.
const begunOn=d=>groups().filter(g=>g.d===d).flatMap(g=>g.sets);
const goalN=()=>all('prefs').main?.goal||0,trainedIn=w=>w.filter(d=>begunOn(d).length).length;
// Weeks in a row that met the goal. This week only counts once it has.
function streak(){const n=goalN();let k=0;for(let i=trainedIn(weekDays(0))>=n?0:1;trainedIn(weekDays(i))>=n;i++)k++;return k}
function goalBlock(back){const n=goalN(),d=trainedIn(weekDays(back)),k=n?streak():0;
  if(S.goal)return `<div class="goal"><h3>How many days a week?</h3><div class="gpick" role="group" aria-label="Days a week">${[1,2,3,4,5,6,7].map(i=>`<button data-a="setgoal" data-n="${i}" id="gl-${i}" aria-pressed="${n===i}">${i}</button>`).join('')}</div>${n?'<button class="lnk2" data-a="setgoal" data-n="0" id="nogoal">Remove goal</button>':''}</div>`;
  if(!n)return back?'':'<button class="fill wide more2" data-a="goal" id="goal">Set a weekly goal</button>';
  return `<div class="goal"><div class="gh3"><h3>${d>=n?'Goal met':`${n-d} more to reach your goal`}</h3>${back?'':'<button data-a="goal" id="goal">Change</button>'}</div><div class="gbar" role="img" aria-label="${d} of ${n} days">${Array.from({length:Math.max(n,d)},(_,i)=>`<i${i<d?' class="on"':''}></i>`).join('')}</div><p class="small soft">${d} of ${plural(n,'day')}${!back&&k>1?`. ${k} weeks in a row`:''}</p></div>`}

/* ---------- supersets ---------- */
const mate=(pairs,id)=>{const p=(pairs||[]).find(p=>p.includes(id));return p&&p.find(e=>e!==id)};
const pairsIn=p=>(p.pairs||[]).filter(l=>l.every(e=>p.list.some(q=>q.ex===e)));
// A pair shares its rests, so it saves one exercise's worth.
const minsFor=p=>{const n=e=>p.list.find(q=>q.ex===e).sets,t=planTime(p.list)-sum(pairsIn(p).map(([a,b])=>(Math.min(n(a),n(b))-1)*restFor(a)));return Math.max(1,Math.ceil(t/60))};
// Good pairs work different muscles, so one rests while the other works.
const clash=(a,b)=>Object.keys(trainsOf(a)).some(k=>trainsOf(b)[k]);
function goodPair(p){const l=p.list.map(q=>q.ex).filter(e=>!mate(pairsIn(p),e)&&Object.keys(trainsOf(e)).length&&!(p.free&&isMachine(e)));for(const[i,a]of l.entries())for(const b of l.slice(i+1))if(!clash(a,b))return[a,b];return null}
// Puts two exercises next to each other, with the same number of sets.
function pairUp(p,a,b){const at=e=>p.list.findIndex(q=>q.ex===e),[i,k]=[at(a),at(b)].sort((x,y)=>x-y),n=Math.min(p.list[i].sets,p.list[k].sets),one={...p.list[i],sets:n,first:n},two={...p.list[k],sets:n,first:n};return{...p,list:[...p.list.slice(0,i),one,two,...p.list.slice(i+1).filter(q=>q.ex!==two.ex)],pairs:[...pairsIn(p),[one.ex,two.ex]]}}
// Free weights only: machines are swapped for the closest dumbbell, barbell or kettlebell exercise here. One with no match stays, but isn't paired.
const isMachine=id=>needOf(ex(id)||{})==='machine',isFree=id=>/dumbbell|barbell|kettlebell/.test(needOf(ex(id)||{}));
function freeUp(p){const freed={};let list=p.list;for(const q of p.list)if(isMachine(q.ex)){const e=swapsFor(q.ex,haveAt(here()).filter(e=>e.id===q.ex||isFree(e.id)),list.map(q=>q.ex),favIds(),p.bench).rec[0];if(e){freed[e.id]=q.ex;list=list.map(o=>o===q?planItem(e.id,q.sets):o)}}return{...p,list,freed}}
// The switch on the plan page. On pairs every exercise that has a good partner; how the plan was before is kept for turning it off.
const ssOn=p=>!!p.ss||pairsIn(p).length>0;
const pairAll=p=>{let q={...p,ss:1,loose:p.list};if(p.free)q=freeUp(q);for(let g;g=goodPair(q);)q=pairUp(q,...g);
  // A free weight swapped in can take longer. If that puts a plan over its time, the exercises with most sets lose one.
  while(p.limit&&planMins(p.list)<=p.limit&&minsFor(q)>p.limit){const n=Math.max(...q.list.map(o=>o.sets));if(n<3)break;q={...q,list:q.list.map(o=>o.sets===n?{...o,sets:n-1,first:n-1}:o)}}return q};
function unpairAll(p){const o=p.loose||[],was=q=>o.find(x=>x.ex===(p.freed?.[q.ex]||q.ex)),n=q=>{const i=o.indexOf(was(q));return i<0?99:i};
  return{...p,ss:0,pairs:[],loose:null,freed:null,list:[...p.list].sort((a,b)=>n(a)-n(b)).map(q=>p.freed?.[q.ex]?was(q)||q:was(q)?{...q,sets:was(q).sets,first:was(q).first}:q)}}
const withPairs=p=>all('prefs').main?.ss?pairAll({...p,free:!!all('prefs').main.ssf}):p;
// A plan made from the areas, time and bench picked. Made again if the place's exercises change while it is open and nothing was swapped.
function planned(p){const have=haveAt(here()),bench=benchOf(here()),{list,missed,none}=makePlan(p.areas,p.limit,have,favIds(),have.map(e=>e.id).filter(last),bench);return withPairs({...p,pairs:[],loose:null,freed:null,ss:0,bench,list:suggest(list,p.limit),missed,none,swaps:[]})}
const swRow=(id,on,name,text)=>`<button class="ssw" role="switch" aria-checked="${!!on}" data-a="${id}" id="${id}"><span class="tx"><b>${name}</b><small>${text}</small></span><i></i></button>`;
function ssSwitch(p){if(p.mat||p.list.length<2)return'';const on=ssOn(p),ids=boxes(here()).map(x=>x.id),stuck=p.list.filter(q=>isMachine(q.ex)).map(q=>nameOf(q.ex)),n=Object.keys(p.freed||{}).filter(k=>p.list.some(q=>q.ex===k)).length;
  return swRow('supersets',on,'Supersets',on?pairsIn(p).length?'A set of each in a pair, then rest':'Nothing here makes a good pair':goodPair(p)?`Pair exercises up and save about ${Math.max(1,minsFor(p)-minsFor(pairAll({...p,free:0})))} min`:'Nothing here makes a good pair')
  +(on&&ids.some(isMachine)&&ids.some(isFree)?swRow('freeonly',p.free,'Free weights only',p.free?stuck.length?`No free weight match here for ${esc(listOf(stuck))}, so ${stuck.length>1?"they stay":"it stays"}`:n?`${plural(n,'machine')} swapped for free weights`:'No machines in this plan':'So you don’t need two machines at once'):'')}
const pairTools=p=>S.pairing?'<section class="offer" id="pairbox"><p>Tap two exercises to pair</p><small>You do a set of one, then a set of the other, then rest.</small><div><button class="skip" data-a="pairing" id="pairoff">Cancel</button></div></section>':pairsIn(p).length&&p.list.filter(q=>!mate(pairsIn(p),q.ex)).length>1?'<div class="pad"><button class="fill wide" data-a="pairing" id="pairing">Pair two more</button></div>':'';

/* ---------- a workout picked for you ---------- */
const minsPref=()=>all('prefs').main?.mins??45;
// Works something out as if a place was the one picked, without saving that.
function at(c,f){const m=db.prefs.main;db.prefs.main={...m,place:c.id};try{return f()}finally{db.prefs.main=m}}
// Days trained a week: the goal, or else the average since the first workout, up to four weeks back.
function weekly(){if(goalN())return goalN();const g=groups().at(-1);if(!g)return 0;const span=Math.min(28,Math.floor((Date.now()-g.at)/DAY)+1);return span<7?0:uniq(groups().filter(g=>g.at>Date.now()-span*DAY).map(g=>g.d)).length/span*7}
function pickFor(c,skip=[]){return at(c,()=>{
  const have=haveAt(c),bench=benchOf(c),q=recommend({have,limit:minsPref(),past:groups().flatMap(g=>g.sets.map(s=>({t:s.t,id:s.ex,part:ex(s.ex)?.part||libOf(s.ex)?.part}))),now:Date.now(),week:weekly(),skip,favs:favIds(),known:have.map(e=>e.id).filter(last),bench});if(!q)return null;
  return withPairs({p:c.id,areas:q.areas,limit:minsPref(),bench,missed:[],none:[],swaps:[],pairs:[],list:suggest(q.plan.list,minsPref()),rec:{why:recWhy(q),shown:[...skip,q.areas]}})})}
const areaWords=l=>{const t=l.map((a,i)=>i?a.toLowerCase():a);return l.length>4?'Full body':listOf(t)};
function recWhy(q){
  const a=q.main.toLowerCase(),are=/s$/.test(a),rest=q.resting.map(r=>r.toLowerCase());
  const why=!groups().length?'A bit of everything to start with.':q.tired?'Everything worked hard in the last two days, so take it easy or rest.':q.days===null?`You haven’t trained ${a} yet.`:q.days<2?'':`${q.main} last trained ${q.days} days ago.`;
  return[why,rest.length&&!q.tired&&groups().length?`${areaWords(rest.map((r,i)=>i?r:r[0].toUpperCase()+r.slice(1)))==='Full body'?'The rest':listOf(rest.map((r,i)=>i?r:r[0].toUpperCase()+r.slice(1)))} ${rest.length>1||/s$/.test(rest[0])?'are':'is'} still resting.`:''].filter(Boolean).join(' ')||'The best mix for today.'}
const timePick=(on,sm)=>`<section class="restpick"${sm?' style="padding-top:16px"':''}><h2 id="timeh">How long have you got?</h2><div class="five" role="group" aria-labelledby="timeh">${[...TIMES.slice(1),TIMES[0]].map(([k,n])=>`<button data-a="mins" data-n="${k}" id="mi-${k}" aria-pressed="${on===k}">${n}</button>`).join('')}</div></section>`;
const recSum=p=>`About ${minsFor(p)} min, ${plural(p.list.length,'exercise')}`,recMore=p=>[pairsIn(p).length&&'Supersets',p.free&&!p.list.some(q=>isMachine(q.ex))&&'free weights only',p.bench&&'bench at '+benchName(p.bench)].filter(Boolean).join(', ');
// Time and rest, folded away until tapped. S.opt: the one that is open.
function optChips(rec){const chip=(k,t)=>`<button data-a="optchip" data-k="${k}" id="oc-${k}" aria-expanded="${S.opt===k}">${t}<span aria-hidden="true">${S.opt===k?'▴':'▾'}</span></button>`,pick=(a,p,l,on,name)=>`<div class="optl n${l.length}" role="group" aria-label="${name}">${l.map(([k,n])=>`<button data-a="${a}" data-n="${k}" id="${p}-${k}" aria-pressed="${on===k}">${n}</button>`).join('')}</div>`,r=restPref();
  return `<div class="opts${rec?'':' one'}">${rec?chip('mins',minsPref()?minsPref()+' min':'Any length'):''}${chip('rest',r?restName(r)+' rest':'Rest counts up')}</div>${S.opt==='mins'&&rec?pick('mins','mi',[...TIMES.slice(1),TIMES[0]],minsPref(),'How long have you got?'):S.opt==='rest'?pick('restlen','rl',RESTS.map(n=>[n,restName(n)]),r,'Rest between sets'):''}`}
// The workout picked for a place: its exercises, and which one goes until failure.
function recBox(c){const p=pickFor(c);if(!p)return `<section class="recm none">${optChips()}</section>`;const m=recMore(p),id=esc(c.id),max=at(c,()=>failPick(p)),n=p.list.length>6?5:6;
  return `<section class="recm" id="rec-${id}"><div class="rt"><div><span class="tag">Picked for today</span><h2>${areaWords(p.areas)}</h2><p>${recSum(p)}</p></div><span class="mus2">${p.areas.slice(0,4).map(muscles).join('')}</span></div>${m?`<p class="soft">${m[0].toUpperCase()+m.slice(1)}</p>`:''}<p class="soft">${p.rec.why}</p>
  <button class="strip" data-a="openrec" data-id="${id}" id="ro-${id}" aria-label="See the exercises: ${esc(listOf(p.list.map(q=>nameOf(q.ex))))}">${p.list.slice(0,n).map(q=>`<span>${pic(picKey(ex(q.ex)))}</span>`).join('')}${p.list.length>n?`<span>+${p.list.length-n}</span>`:''}</button>${max?`<p class="maxp" id="maxp">${medalPic(3)}${esc(nameOf(max))} goes until failure</p>`:''}
  ${optChips(1)}<button class="go wide once" data-a="startrec" data-id="${id}" id="rs-${id}">Start</button><button class="quiet wide" data-a="openrec" data-id="${id}" id="rv-${id}">See or change it</button></section>`}
// This week: the days trained against the goal, and the unfinished challenge closest to done.
function weekCard(){if(!groups().length)return'';const n=goalN(),l=weekDays(0),d=trainedIn(l),c=awardsNow().week.list.filter(c=>!c.t).sort((a,b)=>b.at/b.n-a.at/a.n)[0];
  return `<section class="panel week1" id="week1"><button class="wkd" data-a="nav" data-v="history" id="wkd"><h2>${n?d>=n?'Goal met this week':`${d} of ${plural(n,'day')} this week`:`${plural(d,'day')} this week`}</h2><span class="dots" aria-hidden="true">${l.map((k,i)=>{const on=begunOn(k).length;return `<span class="${on?'on':''}${k===dayId()?' now':''}"><i>${on?'✓':''}</i>${'MTWTFSS'[i]}</span>`}).join('')}</span></button>
  <button class="wkc" data-a="tochal" id="wkc">${c?`${chIcon(c)}<span class="tx"><small>Closest challenge</small><b>${chText(c)}</b>${bar(c.at/c.n)}</span><span class="pts">+${PTS.week}</span>`:'<span class="tx"><b>All three challenges done</b></span><span aria-hidden="true">›</span>'}</button></section>`}

// The start screen. One place at a time: it opens on the last one used, and everything under the buttons at the top is for that place.
const OWN={plan:'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',log:'M12 5v14M5 12h14'};
function start(){
  const sv=S.saved&&group(S.saved),fresh=sv&&Date.now()-sv.sets.at(-1).t<LIMIT,c=here(),id=c&&esc(c.id),own=(a,p,i,b,s,label)=>`<button class="once" data-a="${a}" data-id="${id}" id="${p}-${id}" aria-label="${label} at ${esc(c.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${OWN[i]}"/></svg><span><b>${b}</b><small>${s}</small></span></button>`;
  return `<div id="first"><div class="top"><h1>${c?'Where are you today?':'Where do you work out?'}</h1></div>${notice()}<div class="places" role="group" aria-label="Places">${places().map(q=>`<button data-a="atplace" data-id="${esc(q.id)}" id="at-${esc(q.id)}" aria-pressed="${q.id===c.id}">${esc(q.name)}</button>`).join('')}<button class="add" data-a="go" data-v="new" id="newplace"${c?' aria-label="Add a place">+':'>Add a place'}</button></div>${recapCard()}
  ${c?`${recBox(c)}<div class="own">${own('plan','pl','plan','Plan my own','Pick what to work','Plan your own workout')}${own('start','go','log','Just log sets','No plan','Just log sets')}</div>${matCard()}${savedCards(c)}`:''}${weekCard()}${c?`<button class="row setup" data-a="editplace" data-id="${id}" id="ed-${id}" aria-label="Edit ${esc(c.name)}"><span class="tx"><b>${esc(c.name)} set-up</b><small>${plural(boxes(c).length,'exercise')} and ${c.kit?'your ':''}equipment${buyNext(c)}</small></span><span aria-hidden="true">›</span></button>`:''}
  ${sv?`<div class="today saved" id="saved" role="status"><span>${esc((placeName(sv)+' workout').trim())} saved, ${calOf(sv)?'about '+calOf(sv)+' calories':plural(sv.sets.length,'set')}</span>${fresh?'<button data-a="reopen" id="reopen">Reopen</button>':''}</div>`:''}</div>`}

const plansets=q=>`${plural(q.sets,'set')} of ${q.why==='max'?topReps(q.ex):q.why==='climb'||q.why==='rusty'&&q.aim>rangeFor(q.ex)[1]+3?rangeFor(q.ex)[1]+' to '+topReps(q.ex):repsFor(q.ex)}${oneSide(q.ex)?' each side':''}`;
// Why the plan starts where it does.
function whyText(q){const hit=holds(q.ex)?'held the full time':'hit every rep',aim=amount(q.ex,q.aim),was=q.was?weightText(q.was,q.u):'no weight',from=(q.w>q.was?'Up':'Down')+' from '+was;
  const as=q.like?.length?nameList(q.like.slice(0,1)):'';
  const top=q.why==='max'&&harder(q.ex);
  return{climb:`${q.w?'Your heaviest weight, so build up reps':'Build up reps'}: aim for ${q.aim}`,max:'You’ve maxed this out'+(top?`. ${nameOf(top)} is the next step`:/dumbbell/.test(needOf(ex(q.ex)||{}))?'. Heavier dumbbells are the next step':`, so stay at ${topReps(q.ex)}`),like:as?'From your '+as:'From similar exercises',rusty:(q.days?`Last done ${plural(Math.round(q.days/7),'week')} ago`:'Not done for a while')+(q.f>1&&as?`. Your ${as} has gone up since`:', so a bit easier'),found:'From your test',new:ex(q.ex)?.body?'New to you':'New to you, so start light',up:from+`: you ${hit} last time`,down:from+': last time was heavy',set:`One more set: you ${hit} last time`,fewer:'One set fewer, like your last two workouts'}[q.why]||(q.w?`Same weight as last time, aim for ${aim}`:`Aim for ${aim}`)}
const listOf=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);
const muscles=a=>{const m=MUSCLES[a];return `<svg class="mus" viewBox="0 0 100 100" aria-hidden="true"><path class="sk" d="${m.head}${m.skin}"/><path class="re" d="${m.rest}"/><path class="hot" d="${m.hot}"/></svg>`};
const worksOf=id=>{const h=libOf(id)&&HOW[slug(id)];return h?`Works ${/^(the|your) /.test(h.works)?'':'your '}${esc(h.works)}`:esc(ex(id)?.part||'')};
// Planning, step 1: which muscles and how long.
function planAsk(c){
  const p=S.plan,can=areasFor(haveAt(c));p.areas=p.areas.filter(a=>can.includes(a));const full=can.length>1&&p.areas.length===can.length,bs=benches(c),keep=benchOf(c);
  if(!can.length)return `${backBar()}${notice()}<div class="pad ex"><h1>Nothing to plan with yet</h1><p class="soft">${esc(c.name)} has no built-in exercises to make a plan from. Add some first.</p><button class="fill wide" data-a="editpart" data-v="place/items" id="change">Change exercises</button></div>`;
  return `${backBar()}${notice()}<div class="pad ex ask1"><h1>What do you want to work?</h1><div class="have areas">${can.map(a=>`<button data-a="area" data-k="${a}" id="ar-${a}" aria-pressed="${p.areas.includes(a)}">${muscles(a)}<b>${a}</b></button>`).join('')}</div>
  ${can.length>1?`<button class="fill wide on" data-a="fullbody" id="fullbody" aria-pressed="${full}">Full body</button>`:''}
  <h2>How long have you got?</h2><div class="opt times">${TIMES.map(([k,n])=>`<button data-a="limit" data-n="${k}" id="li-${k}" aria-pressed="${p.limit===k}">${n}</button>`).join('')}</div>
  ${bs.length?`<h2>Keep the bench in one position?</h2><div class="have bens" style="grid-template-columns:repeat(${bs.length===3||bs.length>5?4:3},minmax(0,1fr))">${['',...bs].map(k=>`<button data-a="keepbench" data-k="${k}" id="kb-${k||'any'}" aria-pressed="${keep===k}">${k?`<svg class="pic" viewBox="10 12 80 74" aria-hidden="true">${ANGLES[k][2].split(',').map(l=>EQ[l[0]](l.slice(1))).join('')}</svg>`:''}${k?ANGLES[k][0]:'Any position'}</button>`).join('')}</div><p class="small soft">${keep?'Also includes exercises that don’t need a bench.':'You may need to move the bench between exercises.'}</p>`:''}</div>
  <div class="foot">${p.areas.length?'<button class="go once" data-a="makeplan" id="makeplan">Make my plan</button>':'<p class="soft">Pick at least one area</p>'}</div>`}
// Step 2: the plan, before it starts.
function planList(c){
  const p=S.plan,can=areasFor(haveAt(c)),low=l=>(l||[]).map(a=>a.toLowerCase()),none=low(p.none),missed=low(p.missed).filter(a=>!none.includes(a)),moves=p.list.some(q=>moveTo(q.ex,p.bench,c));
  return `<div class="head2">${backBar(p.rec?'<button data-a="otherrec" id="otherrec">Try another</button>':p.title&&!p.from?'':'<button data-a="back" id="changeplan">Change</button>')}<div class="top"><h1>${p.title?esc(p.title):p.areas.length>3&&p.areas.length===can.length?'Full body':listOf(p.areas.map((a,i)=>i?a.toLowerCase():a))}</h1><p class="soft" id="plansum">${p.list.length?`About ${minsFor(p)+(p.ends?.length?stMins(p.ends):0)} min, ${plural(p.list.length,'exercise')}${p.ends?.length?' and '+stN(p.ends.length):`, ${plural(sum(p.list.map(q=>q.sets)),'set')}`}`:'No exercises to plan'}</p>${p.rec?`<p class="small" id="recwhy">${p.rec.why}</p>`:''}${p.bench?`<p id="benchline"><b>Bench ${moves?'at '+benchName(p.bench)+', except where it says':'stays at '+benchName(p.bench)}</b></p>`:''}</div></div>${notice()}
  ${p.rec?timePick(p.limit,1):''}${p.limit&&p.list.length&&!p.title&&!p.swaps.length&&planMins(p.list)<p.limit*.75?`<div class="pad" id="short" style="padding-top:14px"><p class="small">Your exercises at ${esc(c.name)} don’t have enough for ${listOf(low(p.areas))} to fill ${p.limit} minutes.</p><button class="fill wide" style="margin-top:10px" data-a="editpart" data-v="place/items" id="addmoreex">Add exercises</button>${c.kit?'<button class="fill wide" style="margin-top:8px" data-a="shop" id="shopshort">See what equipment would help</button>':''}</div>`:''}
  ${none.length?`<p class="pad small" style="padding-top:14px" id="nobench">You have nothing for ${listOf(none)} with the bench at ${benchName(p.bench)}.</p>`:''}${missed.length?`<p class="pad small" style="padding-top:14px" id="missed">${p.limit?p.limit+' minutes isn’t long enough to fit in':'There wasn’t room for'} ${listOf(missed)} too.</p>`:''}
  ${planShort(p)}${S.pairing?'':failCard(p)}${S.pairing?pairTools(p):ssSwitch(p)}${p.list.map((q,i)=>{const n=esc(nameOf(q.ex)),m=mate(pairsIn(p),q.ex),a=m&&p.list[i+1]?.ex===m,z=m&&!a;if(S.pairing)return m?'':`<button class="row pk" data-a="pickpair" data-id="${esc(q.ex)}" id="pp-${esc(q.ex)}" aria-pressed="${S.pairing.includes(q.ex)}"><span class="th">${pic(picKey(ex(q.ex)))}</span><span class="tx"><b>${n}</b><small>${worksOf(q.ex)}</small></span><i>${S.pairing.includes(q.ex)?'✓':''}</i></button>`;return `${a?`<div class="ssh"><b>Superset</b><button data-a="unpair" data-id="${esc(q.ex)}" id="up-${esc(q.ex)}">Unpair</button></div>`:''}<div class="prow${a?' ssa':z?' ssz':''}"><button class="row" data-a="go" data-v="ex/${esc(q.ex)}" id="p-${esc(q.ex)}" aria-label="How to do ${n}"><span class="th">${pic(picKey(ex(q.ex)))}</span><span class="tx"><b>${n}</b><span>${plansets(q)}${q.w?', '+weightText(q.w,q.u):''}</span>${failPick(p)===q.ex?'<span class="flt">Last set until failure</span>':''}<small${/^(up|set)$/.test(q.why)?' class="better"':''}>${moveTo(q.ex,p.bench,c)?`Move the bench to ${benchName(moveTo(q.ex,p.bench,c))}. `:''}${p.mat?pilTag(q.ex):''}${whyText(q)}</small></span></button><button class="${q.why==='max'&&harder(q.ex)?'go hard':'fill'} once" data-a="swapex" data-id="${esc(q.ex)}" id="sx-${esc(q.ex)}" aria-label="${q.why==='max'&&harder(q.ex)?'Go harder than':'Swap'} ${n}">${q.why==='max'&&harder(q.ex)?'Go harder':'Swap'}</button></div>`}).join('')}
  ${planEnds(p)}${S.pairing?'':`<div class="ptools">${pairTools(p)}${p.list.length?savedTools(p):''}</div>`}${p.list.length&&!S.pairing?restPick()+'<div class="foot"><button class="go once" data-a="startplan" id="startplan">Start workout</button></div>':''}`}
// A place with an equipment list is your own, so nothing there is ever taken by someone else.
const canBeBusy=c=>!hasKit(c?.kit)&&!matOn();
// After an exercise is done, or any time: which one to do next. It only changes the order.
function nextPage(g){
  const c=nextChoices(g.left.map(q=>q.ex)),l=doneNow().at(-1),was=l&&g.list.find(q=>q.ex===l.ex&&q.done>=q.sets);
  const row=(id,tag,first)=>{const q=g.left.find(q=>q.ex===id);return `<button class="row once ${first?'rec':'alt'}" data-a="choosenext" data-id="${esc(id)}" id="nx-${esc(id)}"><span class="th">${pic(picKey(ex(id)))}</span><span class="tx">${tag?`<span class="tag${first?'':' did'}">${tag}</span>`:''}<b>${esc(nameOf(id))}</b><small>${q.w?`${plural(q.sets-q.done,'set')}${q.done?' left':''} at ${weightText(q.w,q.u)}`:q.done?plural(q.sets-q.done,'set')+' left':plansets(q)}</small></span></button>`};
  return `${backBar()}${notice()}<div class="pad ex"><h1>${l?'What’s next?':'Where do you want to start?'}</h1><p class="soft">${was?esc(nameOf(was.ex))+' done.':(canBeBusy(here())?'If it’s busy, pick another. ':'')+'Nothing drops out of your plan.'}</p><div class="recs">${row(c.first,'Next in your plan',1)}</div>
  ${c.more.length?`<h2>Or do one of these first</h2><div class="recs">${c.more.map(q=>row(q.id,q.best?'Best alternative':'')).join('')}</div>`:''}</div>${restBar()}`}
// Which of the areas that can be added here had the fewest sets in the last 7 days, today's included. left: what is still to do in this workout, whose areas are about to be trained.
function leastTrained(e,left=[]){
  const n={},from=Date.now()-7*DAY;for(const x of[...e.rec,...e.same,...e.other,...e.move])if(AREAS[x.part])n[x.part]=0;
  for(const q of left)delete n[ex(q.ex)?.part];
  for(const g of groups())for(const q of g.sets)if(q.t>from&&ex(q.ex)?.part in n)n[ex(q.ex).part]++;
  const l=Object.keys(AREAS).filter(a=>a in n),none=l.filter(a=>!n[a]),low=Math.min(...l.map(a=>n[a]));
  return !l.length?'':none.length?`Not trained in the last 7 days: ${listOf(none.map(a=>a.toLowerCase()))}.`:`Least trained in the last 7 days: ${l.find(a=>n[a]===low).toLowerCase()}, ${plural(low,'set')}.`}
// Adding to the end of the plan going on. Offered on its last exercise and after it, however many have been added.
function addPage(g,c){
  const e=extrasOf(g,c),row=(x,rec)=>{const n=planItem(x.id,3),mv=moveTo(x.id,g.bench,c);return `<button class="row once add${rec?' rec':''}" data-a="addto" data-id="${esc(x.id)}" id="ad-${esc(x.id)}"><span class="th">${pic(picKey(ex(x.id)))}</span><span class="tx">${rec?'<span class="tag">Recommended</span>':''}<b>${esc(nameOf(x.id))}</b><span>${plansets(n)}${n.w?', '+weightText(n.w,n.u):''}</span><small>${mv?`Bench to ${benchName(mv)}. `:''}About ${extraMins(g.list,x.id,n.sets)} min more</small></span></button>`};
  const near=listOf(g.areas.map(a=>a.toLowerCase())),all=g.areas.length>3;
  return `${backBar()}${notice()}<div class="pad ex"><h1>Add another exercise</h1><p class="soft">${leastTrained(e,g.left)}${g.bench&&!g.list.some(q=>moveTo(q.ex,g.bench,c))?` The bench stays at ${benchName(g.bench)}.`:''}</p>${e.rec.length?`<div class="recs">${e.rec.map(x=>row(x,1)).join('')}</div>`:`<p style="margin-top:14px" id="norec">${e.same.length+e.other.length+e.move.length?`Nothing else here to recommend for ${near}${g.bench?' without moving the bench':''}.`:`Every exercise at ${esc(c.name)} is already in this workout.`}</p>`}</div>
  ${[[all?'More for this workout':`More for ${near}`,e.same],['Other exercises',e.other],['Means moving the bench',e.move]].filter(([,l])=>l.length).map(([n,l])=>`<h2 class="pad gh">${n}</h2>${l.map(x=>row(x)).join('')}`).join('')}`}
const extrasOf=(g,c)=>{const have=haveAt(c),mine=doneNow(),part=id=>have.find(e=>e.id===id)?.part,sets={};for(const q of g.list)sets[part(q.ex)]=(sets[part(q.ex)]||0)+q.sets;
  return extrasFor(g.areas,have,uniq([...g.list.map(q=>q.ex),...mine.map(s=>s.ex)]),sets,favIds(),have.map(e=>e.id).filter(last),g.bench)};
// Picking something else for one exercise in the plan.
function swapPage(id,p,c){
  const w=swapsFor(id,haveAt(c,p.mat),p.list.map(q=>q.ex),favIds(),p.bench),d=doneOf(doneNow(),id),top=p.list.find(q=>q.ex===id)?.why==='max'&&harder(id,p);
  // Maxed out: the harder one first, wherever it was.
  if(top){const e=haveAt(c,p.mat).find(e=>e.id===top);w.rec=[e,...w.rec.filter(o=>o.id!==top)].slice(0,3);for(const k of['same','other','move'])w[k]=w[k].filter(o=>o.id!==top)}
  const row=(e,rec)=>`<button class="row once${rec?' rec':''}" data-a="swapto" data-from="${esc(id)}" data-id="${esc(e.id)}" id="to-${esc(e.id)}"><span class="th">${pic(picKey(ex(e.id)))}</span><span class="tx">${rec?`<span class="tag">${e.id===top?'Harder':'Recommended'}</span>`:''}<b>${esc(nameOf(e.id))}</b><small>${e.id===top?startsAt(planItem(top,3)):''}${moveTo(e.id,p.bench,c)?`Bench to ${benchName(moveTo(e.id,p.bench,c))}. `:''}${worksOf(e.id)}</small></span></button>`;
  return `${backBar(p.list.length>1?`<button class="once" data-a="swapto" data-from="${esc(id)}" data-id="" id="leaveout">Leave it out</button>`:'')}${notice()}<div class="pad ex"><h1>Swap ${esc(nameOf(id))}</h1><p class="soft">${worksOf(id)}</p>${d?`<p class="soft" id="kept" style="margin-top:8px">The ${plural(d,'set')} you’ve done will still be saved.</p>`:''}
  ${w.rec.length?`<div class="recs">${w.rec.map(e=>row(e,1)).join('')}</div>`:`<p style="margin-top:14px" id="norec">${p.bench?'Nothing else works the same muscles without moving the bench.':p.mat?'Nothing else on the mat works the same muscles.':`Nothing else at ${esc(c.name)} works the same muscles.`}</p>`}</div>
  ${[[w.part&&w.part!=='Full body'?`Other ${w.part.toLowerCase()} exercises`:'Other full body exercises',w.same],['Other exercises',w.other],['Means moving the bench',w.move]].filter(([,l])=>l.length).map(([n,l])=>`<h2 class="pad gh">${n}</h2>${l.map(e=>row(e)).join('')}`).join('')}`}

const burn=()=>all('me').main?`<section class="burn"><h2 id="cal"></h2><p class="small">How hard was it?</p><div class="three">${Object.entries(EFFORT).map(([k,[n]])=>`<button class="fill" data-a="effort" data-k="${k}" id="ef-${k}" aria-pressed="${(cur().effort||'normal')===k}">${n}</button>`).join('')}</div></section>`
 :`<div class="pad" style="padding-top:14px"><button class="row fill see" data-a="go" data-v="me" id="seecal"><span class="tx"><b>See calories for your workouts</b><small>Add your height, weight and age</small></span><span aria-hidden="true">›</span></button></div>`;
const BIN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
// One workout's sets: the one going on, or one from History.
function workout(g){
  const l=g.sets,live=g.live,wu=warmOf(g),every=[...wu,...l].sort((a,b)=>a.t-b.t),sum=[live?'<span id="mins"></span>':g.mins==null?'':minsOf(g.mins),plural(l.length,'set'),plural(uniq(l.map(s=>s.ex)).length,'exercise')].filter(Boolean).join(', '),n=esc(placeName(g));
  return `<div class="head2">${backBar(l.length?`<button data-a="askdel" data-id="${esc(g.id)}" id="delwork">Delete</button>`:'')}<div class="top"><h1>${live?(n+' workout').trim():dayTitle(g.d)}</h1><p class="soft">${!live&&n?n+', ':''}${sum}</p>${calOf(g)?`<p class="soft cal">${calText(calOf(g))}</p>`:''}</div>${l.length?plates(l):''}</div>${notice()}${live&&l.length?bestBanner()+burn():''}
  <div class="pad">${every.length?`<p class="small soft" style="padding:14px 0 2px">${live&&going()?.left.length?`${plural(going().total-going().got,'planned set')} left. You can finish now anyway. `:''}Tap a set to change or delete it.</p>`+uniq(every.map(s=>s.ex)).map(e=>`<h3 class="exn">${esc(ex(e)?.name||every.find(s=>s.ex===e).n)}</h3>${wu.some(s=>s.ex===e)?chips(wu.filter(s=>s.ex===e),0,1):''}${l.some(s=>s.ex===e)?chips(l.filter(s=>s.ex===e)):''}`).join('')+endList(g.id):`<p style="padding-top:18px">${live?'Sets you log will show up here.':'No sets left in this workout.'}</p>`}</div>
  ${!live&&l.length&&places().some(c=>c.id===g.p)?`<div class="pad"><button class="fill wide" data-a="keepdone" data-id="${esc(g.id)}" id="keepdone">Save this workout to use again</button></div>`:''}${live&&setNow()?.end?`<p class="pad soft" id="waiting">${esc(nameOf(S.set.id))}: pick ${S.set.r==null?'your reps':'the weight'} first, or your last set won’t be saved.</p>`:''}${live?`<div class="foot two2"><button class="fill" data-a="back" id="keep">Keep going</button>${l.length?'<button class="go" data-a="finish" id="done">Finish workout</button>':'<button class="fill" data-a="cancel" id="cancel">Cancel workout</button>'}</div>`:''}`}
const dayTitle=d=>d===dayId()?'Today':esc(dayName(d));

function setsByDay(id){return days().map(d=>[d,listDay(d).filter(s=>s.ex===id)]).filter(([,l])=>l.length)}
const kilos=s=>s.u==='lb'?s.w/2.20462:s.w;
const best=l=>l.reduce((a,b)=>kilos(b)>kilos(a)||kilos(b)===kilos(a)&&b.r>a.r?b:a);
const gapOf=(id,at)=>{const m=own(at.gaps||{},id),k=v=>conv(v,m.u);return m?{min:k(m.min),gap:k(m.gap),bands:m.bands.map(b=>({from:k(b.from),gap:k(b.gap)}))}:{gap:incOf(id),bands:[]}};
const gapText=(id,at)=>{const m=gapOf(id,at),k=v=>v+' '+unit();return`Every ${k(m.gap)}${m.min?', from '+k(m.min):''}${m.bands.map(b=>`, then every ${k(b.gap)} from ${k(b.from)}`).join('')}`};
const noteOf=(id,p=here()?.id)=>own(all('notes'),id)?.[p]||'';
const noteBox=(id,at)=>{const n=at&&noteOf(id,at.id);return at?n?`<button class="row note2" data-a="note" data-id="${esc(id)}" data-p="${esc(at.id)}" id="note"><span class="tx"><small>Your note at ${esc(at.name)}</small><b>${esc(n)}</b></span><span class="soft small">Edit</span></button>`:`<button class="fill wide fb" data-a="note" data-id="${esc(id)}" data-p="${esc(at.id)}" id="note">Add a note</button>`:''};
const favButton=id=>`<button class="fill wide fb" data-a="star" data-id="${esc(id)}" id="fb" aria-pressed="${isFav(id)}">${star(isFav(id))}Favourite</button>`;
// The moving picture comes first, as it is looked at the most, many times a workout. Everything that isn't how to do it goes below the steps.
function exercise(id){
  const x=ex(id)||{id},h=libOf(id)&&HOW[slug(id)],n=nameOf(id),log=setsByDay(id);
  const has=c=>roomOf(c).some(x=>x.id===id),at=here()&&has(here())?here():places().find(has),kit=(at||here())?.kit,can=needOf(x).split(/[+|]/).filter(k=>ANGLES[k]),set=can.filter(k=>angles(kit).includes(k)),blocked=!at&&here()&&!fits(x,here().kit);
  return `${backBar(ex(id)?`<button data-a="editex" data-id="${esc(id)}" id="edx">Edit</button>`:'')}${notice()}<div class="pad ex"><h1>${esc(n)}</h1>${h?`<p class="soft">${worksOf(id)}</p>${player(h.id)}${noteOf(id,at?.id)?noteBox(id,at):''}
   <ol>${h.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>${can.length?`<p class="angle"><b>Bench position:</b> ${(set.length?set:can).map(k=>ANGLES[k][0].toLowerCase()).join(' or ')}${blocked?`<span class="soft">. Your bench at ${esc(here().name)} doesn’t have this ticked.</span>`:''}</p>`:''}<p class="avoid"><b>Avoid:</b> ${esc(h.avoid)}</p>${findRow(id,at)}${failRow(id,at)}<div class="duo">${favButton(id)}${noteOf(id,at?.id)?'':noteBox(id,at)}</div>`:`${x.part?`<p class="soft">${esc(x.part)}</p>`:''}<div class="mv">${pic(picKey(x))}</div>${ex(id)?favButton(id):''}`}
   ${canGap(id,at)?`<button class="row fill see" data-a="gaps" data-id="${esc(id)}" data-p="${esc(at.id)}" id="gapex"><span class="tx"><b>Weights at ${esc(at.name)}</b><small>${gapText(id,at)}</small></span><span aria-hidden="true">›</span></button>`:''}
   <a class="fill yt" id="yt" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query=${encodeURIComponent('how to '+n)}"><b>Find a video on YouTube</b><span class="soft small">Needs internet</span></a>
   <h2>Your sets</h2>${log.length?`<p class="soft">Best ${esc(fmt(best(log.flatMap(([,l])=>l))))}. Tap a set to change it.</p>${log.slice(0,S.more||30).map(([d,l])=>`<h3 class="exn">${dayTitle(d)}</h3>${warmDay(d).some(s=>s.ex===id)?chips(warmDay(d).filter(s=>s.ex===id),d,1):''}${chips(l,d)}`).join('')}${log.length>(S.more||30)?'<button class="fill wide" data-a="more" id="more">Show older days</button>':''}`:'<p class="soft">None logged yet.</p>'}</div>
   ${ex(id)?`<div class="foot">${cur()&&has(here())?`<button class="go" data-a="logthis" data-id="${esc(id)}" id="logthis">Log a set</button>`:`<p class="soft" id="nolog">${cur()?'Not one of your exercises at '+esc(here().name):'Start a workout to log this'}</p>`}</div>`:''}`}

// The week, Monday to Sunday. S.week is how many weeks back, S.wday the day picked.
const weekDays=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7-7*n);return Array.from({length:7},(_,i)=>{const e=new Date(d);e.setDate(d.getDate()+i);return dayId(e)})};
// What a day's sets trained: 2 for the muscles an exercise is for, 1 for the ones that help.
function workedOn(ds){const m={};for(const d of ds)for(const s of begunOn(d))for(const[k,v]of Object.entries(trainsOf(s.ex)))m[k]=Math.max(m[k]||0,v>=1?2:1);return m}
const workedMap=(m,side)=>{const b=SIDES[side],at=n=>{const l=Object.keys(b).filter(k=>(m[k]||0)===n).map(k=>b[k]);return l.length?both(...l):''};return `<svg viewBox="0 0 100 182" aria-hidden="true"><path fill="#4b525f" d="${BODY_SKIN}"/>${[[0,LEVELS[0][1]],[1,LEVELS[1][1]],[2,'var(--hot)']].map(([n,c])=>`<path fill="${c}" d="${at(n)}"/>`).join('')}</svg>`};
function calendar(){
  const back=S.week||0,w=weekDays(back),today=dayId(),on=w.filter(d=>begunOn(d).length),pick=w.includes(S.wday)?S.wday:on.at(-1),name=k=>MUSCLE_LIST.find(q=>q[0]===k)[1].toLowerCase(),said=l=>{const t=listOf(l.map(name));return t[0].toUpperCase()+t.slice(1)};
  const title=back?back===1?'Last week':dayName(w[0],{day:'numeric',month:'short'})+' to '+dayName(w[6],{day:'numeric',month:'short'}):'This week',oldest=groups().reduce((a,g)=>g.d<a?g.d:a,today),m=pick?workedOn([pick]):{},gs=pick?groups().filter(g=>g.d===pick):[],main=Object.keys(m).filter(k=>m[k]===2),help=Object.keys(m).filter(k=>m[k]===1);
  return `<section class="panel week" id="week"><div class="wh"><button data-a="week" data-n="1" id="wk-back" aria-label="Week before"${oldest<w[0]?'':' disabled'}>‹</button><h2>${title}</h2><button data-a="week" data-n="-1" id="wk-on" aria-label="Week after"${back?'':' disabled'}>›</button></div>
  <div class="wd">${w.map(d=>{const t=on.includes(d),q=workedOn([d]),bk=['back','lowback','glutes','hamstrings'].filter(k=>q[k]===2).length>['chest','core','quads'].filter(k=>q[k]===2).length;return `<button data-a="wday" data-d="${d}" id="wd-${d}" class="${t?'yes':''}${d===today?' now':''}" aria-pressed="${t&&d===pick}"${t?'':' disabled'} aria-label="${esc(dayName(d,{weekday:'long',day:'numeric',month:'long'}))}, ${t?'trained':'no workout'}"><small>${dayName(d,{weekday:'narrow'})}</small><b>${+d.slice(8)}</b>${t?workedMap(q,bk?'back':'front'):'<i></i>'}</button>`}).join('')}</div>
  <p class="wt">${on.length?`${plural(on.length,'day')} trained, ${plural(on.reduce((a,d)=>a+begunOn(d).length,0),'set')}`:'No workouts this week'}</p>${goalBlock(back)}
  ${pick?`<div class="wday" role="status"><div class="wm">${workedMap(m,'front')}${workedMap(m,'back')}</div><div><h3>${pick===today?'Today':dayName(pick,{weekday:'long'})}</h3>${main.length?`<p><b>${said(main)}</b></p>`:''}${help.length?`<p class="small soft">Also helped: ${listOf(help.map(name))}</p>`:''}${gs.map(g=>`<button class="fill" data-a="go" data-v="${g.live?'workout':'w/'+esc(g.id)}" id="wo-${esc(g.id)}">${esc(placeName(g))||'Workout'}, ${plural(g.sets.length,'set')} ›</button>`).join('')}</div></div>`:''}</section>`}

function history_(){
  const ds=days(),by=S.by==='ex';let h='';
  const rows=[...groups().map(g=>({at:g.at,g})),...sessions().map(r=>({at:r.at,r}))].sort((a,b)=>b.at-a.at);
  if(!ds.length&&(by||!rows.length))h='<p class="pad soft" style="padding-top:18px">Sets you log will show up here.</p>';
  else if(by)h=uniq(ds.flatMap(d=>listDay(d).reverse().map(s=>s.ex))).map(id=>{const l=setsByDay(id).flatMap(([,l])=>l);return `<button class="row" data-a="go" data-v="ex/${esc(id)}" id="r-${esc(id)}"><span class="th">${pic(picKey(ex(id)||{id}))}</span><span class="tx"><b>${esc(nameOf(id))}</b><small>Last ${esc(fmt(setsByDay(id)[0][1].at(-1)))}, best ${esc(fmt(best(l)))}</small></span><span aria-hidden="true">›</span></button>`}).join('');
  else h=rows.slice(0,S.more||30).map(({g,r})=>{if(r)return sessionRow(r);const l=g.sets,t=g.live?'This workout':dayTitle(g.d),n=[own(all('workouts'),g.id)?.plan?.title,placeName(g)].filter(Boolean).join(', ');
    return `<div class="dayr"><button class="day" data-a="go" data-v="${g.live?'workout':'w/'+esc(g.id)}" id="w-${esc(g.id)}" aria-label="${t}, ${n?esc(n)+', ':''}${plural(l.length,'set')}. Open to change sets"><span class="dh"><b>${t}</b><small>${n?esc(n)+', ':''}${plural(l.length,'set')}${g.mins>0?`, ${g.mins} min`:''} ›</small></span>${calOf(g)?`<span class="cal soft small">${calText(calOf(g))}</span>`:''}${uniq(l.map(s=>s.ex)).map(e=>{const s=l.filter(x=>x.ex===e);return `<span class="dr"><span>${esc(ex(e)?.name||s[0].n)}</span><span>${warmOf(g,e).length?`<small>Warm-up ${esc(warmOf(g,e).map(fmt).join(', '))}</small>`:''}${esc(s.map(fmt).join(', '))}</span></span>`}).join('')}${endRow(g.id)}</button><button class="bin" data-a="askdel" data-id="${esc(g.id)}" id="dw-${esc(g.id)}" aria-label="Delete the workout from ${t}${n?', '+esc(n):''}">${BIN}</button></div>`}).join('')+(rows.length>(S.more||30)?'<div class="pad" style="padding-top:14px"><button class="fill wide" data-a="more" id="more">Show older workouts</button></div>':'');
  return `<div class="head2"><div class="top"><h1>History</h1></div>${ds.length?calendar():''}<div class="seg">${[['day','By workout'],['ex','By exercise']].map(([k,n])=>`<button data-a="by" data-k="${k}" id="by-${k}" aria-pressed="${by===(k==='ex')}">${n}</button>`).join('')}</div></div>${notice()}${h}`}

/* ---------- progress ---------- */
// Every set there is, by workout, for the sums in progress.js.
const progressLog=()=>groups().map(g=>{const p=own(all('workouts'),g.id)?.plan,ids=Object.fromEntries(g.sets.map(s=>[s.id,s.ex])),k=(w,u)=>w==null?null:conv(w,u);
  return{t:g.at,live:g.live,sets:g.sets.filter(s=>s.r>0).map(s=>({id:s.ex,w:conv(s.w,s.u),r:s.r})),...(p?{plan:{start:[...p.start,...p.list.filter(q=>q.from&&!p.start.some(o=>o.ex===q.ex)).map(q=>({...q,...q.from}))].map(q=>({ex:q.ex,w:k(q.w,q.u),why:q.why})),log:p.log.map(l=>({ex:ids[l.s],to:k(l.to,l.u),why:l.why}))}}:{})}});
const LEVELS=[['None','#69717f'],['Under 4','var(--level1)'],['4 to 9','var(--level2)'],['10 or more','var(--level3)']];
const dayOf=t=>{const d=new Date(t);return dayName(dayId(d),{day:'numeric',month:'short',...(d.getFullYear()===new Date().getFullYear()?{}:{year:'numeric'})})};
const setText=s=>fmt({...s,u:unit()}),half=n=>Math.round(n*2)/2+' '+unit();
// Why a weight changed. On a machine where the weight helps, harder means less of it.
const REASON={hit:['You hit every rep, so it went up','You hit every rep, so the help went down'],up:['You picked a heavier weight','You picked less help'],heavy:['It was heavy, so it came down','It was hard, so the help went up'],down:['You picked a lighter weight','You picked more help'],easy:['A set was easy, so it went up','A set was easy, so the help went down'],tough:['A set was heavy, so it came down','A set was hard, so the help went up']};
// still: only the picture, with nothing to tap.
function bodyMap(n,still){
  const at=(m,f)=>{const l=Object.keys(m).filter(f).map(k=>m[k]);return l.length?both(...l):''};
  return Object.entries(SIDES).map(([k,m])=>`<figure><div class="man"><svg viewBox="0 0 100 182"><path fill="#4b525f" d="${BODY_SKIN}"/>${LEVELS.map(([,c],i)=>`<path fill="${c}" d="${at(m,q=>levelOf(n[q])===i)}"/>`).join('')}${m[S.mus]?`<path fill="none" stroke="#fff" stroke-width="1.3" d="${both(m[S.mus])}"/>`:''}</svg>${still?'':TAPS[k].map(([q,x,y,w,h])=>`<button tabindex="-1" data-a="muscle" data-k="${q}" style="left:${x}%;top:${y/1.82}%;width:${w}%;height:${h/1.82}%"></button>`).join('')}</div><figcaption>${k==='front'?'Front':'Back'}</figcaption></figure>`).join('')}
function musclePart(k,n,log,span){
  const[,name,area]=MUSCLE_LIST.find(q=>q[0]===k),by={};for(const d of log)if(d.t>Date.now()-span*DAY)for(const s of d.sets)if(trainsOf(s.id)[k])by[s.id]=(by[s.id]||0)+1;
  const at=cur()?[]:places().filter(c=>areasFor(haveAt(c)).includes(area));
  return `<div class="mpart" id="mpart" role="status"><h3>${name}</h3><p class="small">${plural(n[k],'set')} ${span===7?'in the last 7 days':'a week on average'}. ${['Nothing yet.','Under 4 a week does a little.','4 to 9 a week is a solid amount.','10 or more a week is a good amount for building muscle.'][levelOf(n[k])]}</p>
  ${Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,c])=>`<p class="dr"><span>${esc(nameOf(id))}</span><span>${plural(c,'set')}${span===28?' in 4 weeks':''}${trainsOf(id)[k]<1?', half counts':''}</span></p>`).join('')}
  ${at.length?`<div class="mplans">${at.map(c=>`<button data-a="planarea" data-p="${esc(c.id)}" data-k="${area}" id="mp-${esc(c.id)}">Plan ${area.toLowerCase()} at ${esc(c.name)}</button>`).join('')}</div>`:''}</div>`}
// Body weight: one entry a day, { w, u }. The newest is also the weight in Your details, which the calories use.
const weighIns=()=>Object.entries(all('weights')).sort(([a],[b])=>a<b?-1:1).map(([d,o])=>({d,w:o.u===unit()?o.w:Math.round((unit()==='lb'?o.w*2.20462:o.w/2.20462)*10)/10}));
const okWeight=(w,u)=>u==='lb'?w>=45&&w<=880:w>=20&&w<=400;
const noon=d=>{const[y,m,n]=d.split('-').map(Number);return+new Date(y,m-1,n,12)};
function weightPanel(){
  const l=weighIns(),z=l.at(-1),span=(S.wspan||12)*7*DAY,from=Date.now()-span,v=l.filter(o=>noon(o.d)>from),a=v[0],ch=z&&a&&z!==a?Math.round((z.w-a.w)*10)/10:0;
  return `<section class="panel bw" id="bw"><h2>Body weight</h2>${z?`<p class="bwn"><b>${z.w}</b> ${unit()} <span class="soft">${z.d===dayId()?'today':'on '+dayName(z.d,{day:'numeric',month:'short'})}</span></p><p class="small">${ch?`${ch>0?'Up':'Down'} ${Math.abs(ch)} ${unit()} since ${dayName(a.d,{day:'numeric',month:'short'})}`:v.length>1?'No change since '+dayName(a.d,{day:'numeric',month:'short'}):'Add another to see how it changes'}</p>`:'<p class="soft">Keep track of your weight next to your lifting. It stays on this phone and in your backups.</p>'}
  ${S.wadd?`<div class="wadd"><label for="bwin">Weight ${all('weights')[dayId()]?'today (replaces the last one)':'today'}</label><div class="num"><input class="txt" id="bwin" inputmode="decimal" autocomplete="off" value="${esc(S.wadd.v)}"><span class="soft">${unit()}</span><button class="go" data-a="savew" id="savew">Save</button></div>${S.wadd.bad?`<p class="err" role="alert">Enter a weight between ${unit()==='lb'?'45 and 880':'20 and 400'}</p>`:''}</div>`:`<button class="${z?.d===dayId()?'more':'go'} wide" data-a="addw" id="addw">${z?.d===dayId()?'Change today’s weight':'Add today’s weight'}</button>`}
  ${v.length>1?twoCharts(v,from):''}${l.length?`<button class="wide quiet" data-a="wlist" id="wlist" aria-expanded="${!!S.wlist}">${S.wlist?'Hide entries':'Show all entries'}</button>${S.wlist?l.slice().reverse().map(o=>`<p class="dr wr"><span>${dayName(o.d)}</span><span>${o.w} ${unit()}</span><button data-a="dropw" data-d="${o.d}" id="dw-${o.d}" aria-label="Delete ${dayName(o.d)}">Delete</button></p>`).join(''):''}`:''}</section>`}
// Weight as a line, and under it what was lifted each week, over the same dates.
function twoCharts(v,from){
  const now=Date.now(),X0=40,X1=346,x=t=>X0+(t-from)/(now-from)*(X1-X0),ws=v.map(o=>o.w),lo=Math.floor(Math.min(...ws)-.5),hi=Math.ceil(Math.max(...ws)+.5),y=w=>104-(w-lo)/(hi-lo)*88,weeks=S.wspan||12;
  const all=liftLog(),wk=Array.from({length:weeks},(_,i)=>{const a=from+i*7*DAY;return all.filter(g=>g.t>a&&g.t<=a+7*DAY).flatMap(g=>g.sets).reduce((t,s)=>t+setKg(s,s.barbell),0)*(unit()==='lb'?2.20462:1)}),top=Math.max(...wk,1),bw=(X1-X0)/weeks,nice=n=>n>=1000?Math.round(n/100)/10+'k':Math.round(n);
  const dates=[from+DAY,(from+now)/2,now].map((t,i)=>`<text x="${[X0,(X0+X1)/2,X1][i]}" y="222" text-anchor="${['start','middle','end'][i]}">${dayName(dayId(new Date(t)),{day:'numeric',month:'short'})}</text>`).join('');
  return `<div class="seg" style="margin-top:14px">${[[12,'12 weeks'],[52,'1 year']].map(([n,t])=>`<button data-a="wspan" data-n="${n}" id="ws-${n}" aria-pressed="${weeks===n}">${t}</button>`).join('')}</div><h3 class="ch">Your weight, ${unit()}</h3><svg class="chart" viewBox="0 0 356 116" role="img" aria-label="Body weight from ${v[0].w} to ${v.at(-1).w} ${unit()}">${uniq([lo,Math.round((lo+hi)/2),hi]).map(w=>`<path class="gr" d="M${X0} ${y(w).toFixed(1)}H${X1}"/><text x="32" y="${(y(w)+4).toFixed(1)}" text-anchor="end">${w}</text>`).join('')}<polyline points="${v.map(o=>x(noon(o.d)).toFixed(1)+' '+y(o.w).toFixed(1)).join(' ')}"/>${v.map(o=>`<circle cx="${x(noon(o.d)).toFixed(1)}" cy="${y(o.w).toFixed(1)}" r="${o===v.at(-1)?5:2.5}"/>`).join('')}</svg>
  <h3 class="ch">Lifted each week, ${unit()}</h3><svg class="chart" viewBox="0 118 356 110" role="img" aria-label="Weight lifted each week, most ${Math.round(top)} ${unit()}"><path class="gr" d="M${X0} 126H${X1}M${X0} 204H${X1}"/><text x="32" y="130" text-anchor="end">${nice(top)}</text><text x="32" y="208" text-anchor="end">0</text>${wk.map((t,i)=>t?`<path class="wb" d="M${(X0+i*bw+Math.min(3,bw*.15)).toFixed(1)} 204V${(204-t/top*78).toFixed(1)}H${(X0+(i+1)*bw-Math.min(3,bw*.15)).toFixed(1)}V204Z"/>`:'').join('')}${dates}</svg>`}
function progress(){
  const log=progressLog(),now=Date.now(),span=S.span||7;if(!log.some(d=>d.sets.length))return `<div class="top"><h1>Progress</h1></div>${notice()}<div class="nofav" id="noprog"><h2>Nothing to show yet</h2><p class="soft">Finish your first workout and you’ll see which muscles it trained. Your charts and bests build up from there.</p></div>${weightPanel()}`;
  const n=muscleSets(log,now,span),none=MUSCLE_LIST.filter(([k])=>!n[k]).map(q=>q[1].toLowerCase()),top=Math.max(10,...Object.values(n)),ids=uniq([...log].flatMap(d=>d.sets.map(s=>s.id).reverse()));
  const mine=uniq(log.filter(d=>d.t>now-span*DAY).flatMap(d=>d.sets.map(s=>s.id))).filter(id=>!moveOf(id));
  const ser=Object.fromEntries(ids.map(id=>[id,seriesOf(id,log)])),past=log.filter(d=>!d.live),done=Object.fromEntries(ids.map(id=>[id,seriesOf(id,past)]));
  const stuck=ids.map(id=>[id,stuckSince(done[id],now)]).filter(q=>q[1]),ch=ids.flatMap(id=>changesOf(id,done[id])).sort((a,b)=>b.t-a.t);
  const row=(id,icon,b,small,key,extra='')=>`<button class="row chg" data-a="go" data-v="lift/${esc(id)}" id="${key}">${icon}<span class="tx"><b>${b}</b><small>${small}</small></span>${extra||'<span aria-hidden="true">›</span>'}</button>`;
  return `<div class="top"><h1>Progress</h1></div>${notice()}${recapRow()}${totalLifted()}${weightPanel()}<section class="panel"><h2>Sets for each muscle</h2><div class="seg">${[[7,'Last 7 days'],[28,'4 week average']].map(([d,t])=>`<button data-a="span" data-n="${d}" id="sp-${d}" aria-pressed="${span===d}">${t}</button>`).join('')}</div>
  <div class="maps" id="maps" aria-hidden="true">${bodyMap(n)}</div><div class="keys" aria-hidden="true">${LEVELS.map(([t,c])=>`<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>
  ${S.mus?musclePart(S.mus,n,log,span):`<p class="small" id="mushint">${none.length?`Not trained: ${listOf(none)}. Tap a muscle for more.`:'Every muscle trained. Tap one for more.'}</p>`}
  ${mine.length?`<p class="small soft" id="offmap" style="margin-top:8px">Not on the map: ${esc(listOf(mine.map(nameOf)))}. The app doesn’t know which muscles ${mine.length===1?'it works':'they work'}.</p>`:''}
  <button class="wide quiet" data-a="aslist" id="aslist" aria-expanded="${!!S.asList}">${S.asList?'Hide the list':'Show as a list'}</button>${S.asList?`<div id="muslist">${MUSCLE_LIST.map(([k,t])=>`<button class="mrow" data-a="muscle" data-k="${k}" id="mr-${k}" aria-pressed="${S.mus===k}"><span>${t}</span><span class="mb" aria-hidden="true"><i style="width:${n[k]/top*100}%;background:${LEVELS[levelOf(n[k])][1]}"></i></span><span>${n[k]}<span class="vh"> sets</span></span></button>`).join('')}</div>`:''}</section>
  <h2 class="pad gh">What’s changed</h2>${stuck.map(([id,q])=>row(id,'<span class="arr" aria-hidden="true">=</span>',esc(nameOf(id))+' is stuck',`No new best in ${Math.floor((now-q.t)/(7*DAY))} weeks. A swap or a lighter week might help.`,'st-'+esc(id))).join('')}
  ${ch.slice(0,S.moreCh?20:3).map((c,i)=>row(c.id,`<span class="arr${c.harder?' up':''}" role="img" aria-label="${helps(c.id)?(c.harder?'Harder':'Easier'):c.harder?'Up':'Down'}">${c.harder?'↑':'↓'}</span>`,`${esc(nameOf(c.id))}`,`${c.from||0} to ${c.to} ${unit()}, ${dayOf(c.t)}<br>${REASON[c.why][helps(c.id)?1:0]}`,'ch-'+i)).join('')}
  ${ch.length>3?`<div class="pad"><button class="fill wide" data-a="morech" id="morech" style="margin-top:10px">${S.moreCh?'Show fewer':'Show more changes'}</button></div>`:!ch.length&&!stuck.length?'<p class="pad soft" id="nochange">Nothing yet. When a weight goes up or down, you’ll see it here, and why.</p>':''}
  <h2 class="pad gh">Your exercises</h2>${ids.filter(id=>ser[id].length).slice(0,S.moreEx?999:6).map(id=>row(id,`<span class="th">${pic(picKey(ex(id)||{id}))}</span>`,esc(nameOf(id)),'Best '+esc(setText(bestsOf(ser[id]).lift.top)),'l-'+esc(id),spark(ser[id]))).join('')}
  ${ids.length>6?`<div class="pad"><button class="fill wide" data-a="moreex" id="moreex" style="margin-top:10px">${S.moreEx?'Show fewer':'Show all '+ids.length}</button></div>`:''}${shopPlaces()}`}
// Every set in kg, by workout. Whether a press or deadlift used a barbell isn't saved, so it goes by the weights owned there, or else counts as two dumbbells, as in the pictures.
// A lift that can be done either way counts as a barbell where that weight is only owned as one.
const onBar=s=>{const k=own(all('collections'),s.p)?.kit,has=t=>k&&kitList(k,t).some(([w,u])=>Math.abs(kilos({w,u})-kilos(s))<.3);return has('barbell')&&!has('dumbbell')};
function liftLog(){
  return groups().map(g=>({t:g.at,sets:g.sets.map(s=>({id:s.ex,w:kilos(s),r:s.r,...(s.f&&s.m>=0?{m:s.m}:{}),barbell:OR_BARBELL.includes(bare(s.ex))&&onBar(s)}))}))}
const thing=(k,c,bg)=>{const[a,b,d]=THING_PICS[k];return `<svg viewBox="0 0 100 64" aria-hidden="true"><path fill="${c}" d="${a}"/><path fill="${bg}" d="${b}"/>${d?`<path fill="${c}" d="${d}"/>`:''}</svg>`};
const THING_NAMES={duck:'Ducks',lion:'Lions',piano:'Pianos',car:'Cars',elephant:'Elephants',bus:'Buses',bell:'Big Ben',plane:'Planes',whale:'Whales',station:'Space',tower:'Eiffel'};
// The things a weight compares to, drawn: whole ones only, except when it is less than one.
function thingPics(c){
  const pics=c.n/c.each,big=Math.max(1,Math.floor(pics+1e-9)),cols=big<=3?big:big<=4?2:big<=9?3:big<=20?5:big<=28?7:10,w=big<=1?190:big<=2?150:big<=3?104:big<=4?118:big<=9?92:Math.floor(330/cols)-5,k=c.it[0],grey=thing(k,'#4b525f','#282c33'),hot=thing(k,'var(--hot)','#282c33');
  return `<div class="things" role="img" aria-label="${c.words}" style="grid-template-columns:repeat(${Math.min(cols,big)},minmax(0,${w}px))">${Array.from({length:big},(_,i)=>{const f=Math.min(1,pics-i);return f>=1?`<span>${hot}</span>`:`<span>${grey}<span class="hot" style="clip-path:inset(0 ${(100-f*100).toFixed(1)}% 0 0)">${hot}</span></span>`}).join('')}</div>
    ${c.each>1?`<p class="small soft each">Each picture is ${c.each.toLocaleString()} ${c.it[2]}</p>`:''}`}
function totalLifted(){
  const per=S.per||'week',{kg,noWeight}=liftedIn(liftLog(),per,Date.now()),c=comparedTo(kg,S.seeAs),wt=n=>Math.round(unit()==='lb'?n*2.20462:n).toLocaleString()+' '+unit(),spell={week:'this week',month:'this month',year:'this year',all:'since you started'}[per];let h='';
  if(!c)h=`<p style="margin-top:14px" id="nolift">Nothing with a weight ${spell} yet. Your next workout starts the count.</p>`;
  else{
    h=`<p class="lw" role="status"><b id="liftwords">${c.n<.1?c.words:'About '+c.words}</b><span class="soft" id="liftkg">${wt(kg)} lifted ${spell}</span></p>${thingPics(c)}${c.opts.length>1?`<div class="seeas">${c.opts.map(q=>`<button data-a="seeas" data-k="${q[0]}" id="see-${q[0]}" aria-label="Show as ${q[2]}" aria-pressed="${q===c.it}">${thing(q[0],'#c3c8d0','#31363f')}${THING_NAMES[q[0]]}</button>`).join('')}</div>`:''}
    ${c.next?`<div class="nextup" id="nextup">${thing(c.next.it[0],'#c3c8d0','#282c33')}<div><p><b>Next: ${/^[aeiou]/i.test(c.next.it[1])?'an':'a'} ${c.next.it[1]}</b><span class="soft">${wt(c.next.left)} to go</span></p><div class="nb"><i style="width:${(c.next.share*100).toFixed(1)}%"></i></div></div></div>`:''}`}
  const one=c&&c.it[3]*(unit()==='lb'?2.20462:1);
  return `<section class="panel" id="lifted"><h2>Total lifted</h2><div class="seg pers">${[['week','Week'],['month','Month'],['year','Year'],['all','All time']].map(([k,n])=>`<button data-a="per" data-k="${k}" id="per-${k}" aria-pressed="${per===k}">${n}</button>`).join('')}</div>${h}
  <button class="wide quiet" data-a="howlift" id="howlift" aria-expanded="${!!S.howLift}">${S.howLift?'Hide how it’s counted':'How it’s counted'}</button>${S.howLift?`<div class="soft hl"><p>Weight times reps, added up over every set.</p><p>With a dumbbell in each hand, both count. When you do each side in turn, both sides count.</p><p>Moves with no added weight aren’t counted${noWeight?` (${plural(noWeight,'rep')} ${spell})`:''}. The assisted pull-up isn’t either, as its weight helps you up, and nor is the sled, as it’s pushed.</p>${c?`<p>One ${c.it[1]} is about ${one<10?Math.round(one*10)/10+' '+unit():wt(c.it[3])}.</p>`:''}</div>`:''}</section>`}
const range=(q,k)=>[Math.min(...q.map(d=>d[k])),Math.max(...q.map(d=>d[k]))];
/* ---------- a month to look back on ---------- */
const monthOf=t=>dayId(new Date(t)).slice(0,7),monthName=(m,y)=>new Date(+m.slice(0,4),+m.slice(5)-1,1).toLocaleDateString(undefined,{month:'long',...(y?{year:'numeric'}:{})});
const inMonth=m=>groups().filter(g=>g.d.slice(0,7)===m),monthsDone=()=>uniq(groups().map(g=>g.d.slice(0,7))).sort();
const stepMonth=(m,n)=>monthOf(new Date(+m.slice(0,4),+m.slice(5)-1+n,1,12));
const spent=n=>n>=60?`${Math.floor(n/60)} h${n%60?` ${n%60} min`:''}`:n+' min';
// How one month went. upTo leaves out later days, to compare part of a month with the same part of the one before.
function monthSum(m,upTo=31){
  const gs=inMonth(m).filter(g=>+g.d.slice(8)<=upTo),ids=new Set(gs.map(g=>g.at)),lift=liftLog().filter(g=>ids.has(g.t));
  return{gs,workouts:gs.length,days:uniq(gs.map(g=>g.d)).length,sets:sum(gs.map(g=>g.sets.length)),mins:sum(gs.map(g=>g.mins||0)),cal:sum(gs.map(g=>calOf(g)||0)),kg:sum(lift.flatMap(g=>g.sets).map(s=>setKg(s,s.barbell)))}}
function recap(m){
  const now=monthOf(Date.now()),live=m===now,today=new Date().getDate(),before=stepMonth(m,-1),z=monthSum(m),q=monthSum(before,live?today:31),had=q.workouts>0,all=monthsDone(),long=new Date(+m.slice(0,4),+m.slice(5),0).getDate(),lead=(new Date(+m.slice(0,4),+m.slice(5)-1,1).getDay()+6)%7,on=new Set(z.gs.map(g=>g.d));
  const wt=n=>Math.round(unit()==='lb'?n*2.20462:n).toLocaleString()+' '+unit(),than=(a,b,say=String)=>!had?'':`<span class="small${a>b?' better':' soft'}">${a===b?'Same as':say(Math.abs(a-b))+(a>b?' more than':' less than')} ${monthName(before)}</span>`;
  const log=progressLog(),mine=log.filter(d=>monthOf(d.t)===m),old=log.filter(d=>monthOf(d.t)<m),ids=uniq(mine.flatMap(d=>d.sets.map(s=>s.id))),bests=[],fresh=[];
  for(const id of ids){const a=seriesOf(id,old),b=seriesOf(id,mine);if(!b.length)continue;if(!a.length){fresh.push(id);continue}const x=bestsOf(a).lift.top,y=bestsOf(b).lift.top;if(a[0].weighted===b[0].weighted&&beats(y,x))bests.push({id,x,y,k:x.w&&!helps(id)&&!holds(id)?strength(y)/strength(x):1})}
  bests.sort((a,b)=>b.k-a.k);
  const end=live?Date.now():+new Date(+m.slice(0,4),+m.slice(5),1),span=Math.max(7,live?today:long),n=muscleSets(mine,end,span+1),count=Object.fromEntries(MUSCLE_LIST.map(([k])=>[k,sum(mine.flatMap(d=>d.sets.map(s=>trainsOf(s.id)[k]>=1?1:0)))])),rank=MUSCLE_LIST.filter(([k])=>count[k]).sort((a,b)=>count[b[0]]-count[a[0]]),none=MUSCLE_LIST.filter(([k])=>!n[k]).map(q=>q[1].toLowerCase());
  const most=ids.map(id=>[id,sum(mine.map(d=>d.sets.filter(s=>s.id===id).length))]).sort((a,b)=>b[1]-a[1])[0],c=comparedTo(z.kg),got=awardsNow().got.filter(b=>monthOf(b.t)===m&&(!b.ex||ex(b.ex)));
  return `${backBar()}${notice()}<div class="mh"><button data-a="month" data-m="${all.findLast(k=>k<m)||''}" id="mo-back" aria-label="Month before"${all[0]<m?'':' disabled'}>‹</button><h1>${monthName(m,m.slice(0,4)!==now.slice(0,4))}${live?`<small>so far${had?`, against ${today>1?'1 to ':''}${dayName(before+'-'+p2(Math.min(today,new Date(+m.slice(0,4),+m.slice(5)-1,0).getDate())),{day:'numeric',month:'long'})}`:''}</small>`:''}</h1><button data-a="month" data-m="${all.find(k=>k>m)||''}" id="mo-on" aria-label="Month after"${all.at(-1)>m?'':' disabled'}>›</button></div>
  ${!z.workouts?`<p class="pad soft" id="nomonth" style="text-align:center">No workouts ${live?'this month yet':'that month'}.</p>`:`<div class="rc">
  <section class="panel"><p class="lw"><b id="mdays">${plural(z.days,'day')} trained</b>${than(z.days,q.days)}</p><div class="mcal" aria-hidden="true">${['M','T','W','T','F','S','S'].map(d=>`<small>${d}</small>`).join('')}${'<span></span>'.repeat(lead)}${Array.from({length:long},(_,i)=>`<i class="${on.has(`${m}-${p2(i+1)}`)?'on':live&&i+1>today?'later':''}">${i+1}</i>`).join('')}</div></section>
  <div class="tiles">${[['Workouts',z.workouts,than(z.workouts,q.workouts)],['Sets',z.sets,than(z.sets,q.sets)],...(z.mins?[['Time',spent(z.mins),than(z.mins,q.mins,spent)]]:[]),...(z.cal?[['Calories','About '+z.cal.toLocaleString(),than(z.cal,q.cal,n=>n.toLocaleString())]]:[])].map(([l,v,d])=>`<div><span class="small soft">${l}</span><b>${v}</b>${d}</div>`).join('')}</div>
  ${c?`<section class="panel" id="mlift"><h2>You lifted</h2><p class="lw"><b>${c.n<.1?c.words:'About '+c.words}</b><span class="soft">${wt(z.kg)}</span>${than(z.kg,q.kg,wt)}</p>${thingPics(c)}</section>`:''}
  ${bests.length||fresh.length?`<section class="panel" id="mbests"><h2>${bests.length?plural(bests.length,'personal best'):'New to you'}</h2>${bests.slice(0,S.allBests?99:5).map(({id,x,y})=>`<button class="row chg" data-a="go" data-v="lift/${esc(id)}" id="mb-${esc(id)}"><span class="th">${pic(picKey(ex(id)||{id}))}</span><span class="tx"><b>${esc(nameOf(id))}</b><small>${esc(setText(x))} before</small></span><span class="mbv">${esc(setText(y))}</span></button>`).join('')}${bests.length>5?`<button class="wide quiet" data-a="allbests" id="allbests">${S.allBests?'Show fewer':`Show all ${bests.length}`}</button>`:''}${fresh.length?`<p class="small soft" style="margin-top:10px" id="mfresh">${bests.length?'New to you: ':''}${esc(listOf(fresh.slice(0,4).map(nameOf).concat(fresh.length>4?[`${fresh.length-4} more`]:[])))}</p>`:''}</section>`:''}
  ${rank.length?`<section class="panel" id="mmus"><h2>Most trained</h2><div class="mm"><div class="maps">${bodyMap(n,1)}</div><div>${rank.slice(0,4).map(([k,t],i)=>`<p><b>${t}</b><span class="soft small">${plural(count[k],'set')}</span></p>`).join('')}</div></div>${none.length?`<p class="small soft">Not trained: ${listOf(none)}.</p>`:''}</section>`:''}
  ${most?`<section class="panel most"><span class="th">${pic(picKey(ex(most[0])||{id:most[0]}))}</span><div><h2>Most done</h2><p><b>${esc(nameOf(most[0]))}</b> <span class="soft">${plural(most[1],'set')}</span></p></div></section>`:''}
  ${got.length?`<section class="panel" id="mgot"><h2>${plural(got.length,'badge')} earned</h2>${figs([...got].sort((x,y)=>y.m-x.m||!!x.ex-!!y.ex).slice(0,6))}</section>`:''}</div>`}`}
// The way in from Progress, and on the start screen for the first week of a new month until it has been seen.
function recapRow(){const m=monthOf(Date.now()),n=inMonth(m).length,k=n?m:monthsDone().at(-1);return k?`<div class="pad"><button class="row fill see" data-a="go" data-v="month/${k}" id="recap"><span class="tx"><b>${monthName(k)}${n?' so far':' recap'}</b><small>${plural(inMonth(k).length,'workout')}, bests and most trained muscles</small></span><span aria-hidden="true">›</span></button></div>`:''}
function recapCard(){const m=stepMonth(monthOf(Date.now()),-1);return new Date().getDate()<8&&all('prefs').main?.recap!==m&&inMonth(m).length?`<section class="offer" id="recapcard"><p>Your ${monthName(m)} recap is ready</p><small>${plural(inMonth(m).length,'workout')} to look back on</small><div><button class="go" data-a="seerecap" data-m="${m}" id="seerecap">See it</button><button class="fill" data-a="norecap" data-m="${m}" id="norecap">Not now</button></div></section>`:''}

// The small line beside an exercise. Up is always better here.
function spark(q){
  if(q.length<2)return '<span aria-hidden="true">›</span>';const[lo,hi]=range(q,'v'),a=q[0].t,b=q.at(-1).t,l=q.map(d=>[3+66*(d.t-a)/(b-a||1),hi===lo?16:28-24*(d.v-lo)/(hi-lo)].map(v=>v.toFixed(1)));
  return `<svg class="spark" viewBox="0 0 74 32" aria-hidden="true"><polyline points="${l.map(p=>p.join(' ')).join(' ')}"/><circle cx="${l.at(-1)[0]}" cy="${l.at(-1)[1]}" r="3.5"/></svg>`}
// One exercise: its chart, bests and every workout.
function lift(id){
  const q=seriesOf(id,progressLog()),n=esc(nameOf(id)),bar=backBar(ex(id)?`<button data-a="go" data-v="ex/${esc(id)}" id="howto">How to do it</button>`:'');if(!q.length)return `${bar}<div class="pad ex"><h1>${n}</h1><p class="soft">No sets logged yet.</p></div>`;
  const b=bestsOf(q),help=helps(id),hold=holds(id),wt=q[0].weighted,val=v=>wt?half(v):amount(id,v),[a,z]=range(q,'show'),st=[1,2,5,10,20,50].find(k=>(z-a)/k<=3)||100,lo=Math.max(0,Math.floor(a/st)*st),hi=Math.max(lo+st,Math.ceil(z/st)*st);
  const X0=40,X1=340,Y0=158,Y1=16,x=t=>q.length<2?190:X0+8+(X1-X0-16)*(t-q[0].t)/(q.at(-1).t-q[0].t||1),y=v=>Y0-(Y0-Y1)*(v-lo)/(hi-lo),ticks=[];for(let t=lo;t<=hi;t+=st)ticks.push(t);
  const i=Math.min(S.pt??q.length-1,q.length-1),c=q[i],pts=q.map(d=>[x(d.t).toFixed(1),y(d.show).toFixed(1)]),stuck=stuckSince(seriesOf(id,progressLog().filter(d=>!d.live)),Date.now());
  const tiles=[...(wt?[[help?'Least help':'Heaviest',b.heavy.w+' '+unit(),`${amount(id,b.heavy.r)}, ${dayOf(b.heavy.t)}`]]:[]),[hold?'Longest':'Most reps',hold?secs(b.reps.r):b.reps.r,`${b.reps.w?b.reps.w+' '+unit()+', ':''}${dayOf(b.reps.t)}`],wt&&!help&&!hold?['Best estimate',half(b.lift.v),dayOf(b.lift.t)]:['Workouts',q.length,'so far']];
  return `${bar}${notice()}<div class="pad ex"><h1>${n}</h1>${stuck?`<p class="avoid" id="stuck" style="margin-top:12px"><b>Stuck:</b> No new best since ${dayOf(stuck.t)}, over ${stuck.workouts} workouts. Swapping it for something similar, or a lighter week, might help.</p>`:''}
  <section class="panel in"><b>${help?'Least help used':hold?wt?'Heaviest hold':'Longest hold':wt?'Estimated best lift':'Most reps in one set'}</b><p class="lv" id="lv"><b>${val(c.show)}</b> <span class="small soft">${dayOf(c.t)}, from ${esc(setText(c.top))}</span></p>
  <svg class="chart" id="chart" viewBox="0 0 356 184" aria-hidden="true">${ticks.map(t=>`<path class="gr" d="M${X0} ${y(t).toFixed(1)}H${X1}"/><text x="30" y="${(y(t)+4).toFixed(1)}" text-anchor="end">${t}</text>`).join('')}<path class="cr" d="M${pts[i][0]} ${Y1}V${Y0}"/>${q.length>1?`<polyline points="${pts.map(p=>p.join(' ')).join(' ')}"/>`:''}${pts.map(([a,b],k)=>`<circle cx="${a}" cy="${b}" r="${k===i?5:2.5}"/>`).join('')}
  ${q.length>1?`<text x="${X0}" y="178">${dayOf(q[0].t)}</text><text x="${X1}" y="178" text-anchor="end">${dayOf(q.at(-1).t)}</text>`:`<text x="190" y="178" text-anchor="middle">${dayOf(q[0].t)}</text>`}${q.map((d,k)=>{const l=k?(x(q[k-1].t)+x(d.t))/2:X0,e=k<q.length-1?(x(d.t)+x(q[k+1].t))/2:X1;return `<rect x="${l.toFixed(1)}" y="0" width="${Math.max(0,e-l).toFixed(1)}" height="184" data-a="point" data-n="${k}"/>`}).join('')}</svg>
  <p class="small soft">${q.length===1?'One workout so far. A line will show up after the next one. ':''}${help?'The weight on this machine helps you up, so lower is better.':hold?wt?'The heaviest weight you held, each workout.':'The longest you held it in one set, each workout.':wt?'A rough guess at the most you could lift once, so sets with different weights and reps can be compared.':'The most reps you did in one set, each workout.'}</p></section>
  <div class="tiles">${tiles.map(([l,v,d])=>`<div><span class="small soft">${l}</span><b>${v}</b><span class="small soft">${d}</span></div>`).join('')}</div>
  <h2>Each workout</h2><table class="wk"><thead><tr><th>Day</th><th>Sets</th><th>${help?'Least help':wt&&!hold?'Estimate':'Best'}</th></tr></thead><tbody>${[...q].reverse().slice(0,S.more||30).map(d=>`<tr><th scope="row">${dayOf(d.t)}</th><td>${d.sets.map(s=>esc(setText(s))).join(', ')}</td><td>${val(d.show)}</td></tr>`).join('')}</tbody></table>${q.length>(S.more||30)?'<button class="fill wide" data-a="more" id="more">Show older workouts</button>':''}</div>`}
// New personal bests in the workout going on, for its finish page.
function bestBanner(){
  const log=progressLog(),l=newBests(log.find(d=>d.live)?.sets||[],log.filter(d=>!d.live));
  return l.length?`<section class="newbest" id="newbest"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v4M8 20h8"/></svg><div><b>New personal best${l.length>1?'s':''}</b>${l.map(b=>`<span>${esc(nameOf(b.id))}, ${esc(setText(b.set))}</span>`).join('')}</div></section>`:''}

/* ---------- moments ----------
   A new personal best drops in over the page for a few seconds. It never waits for a tap. */
const TROPHY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v4M8 20h8"/></svg>';
let momentT;
function moment({title,big,small,icon=TROPHY}){
  const bits=Array.from({length:26},(_,i)=>`<i style="left:${(i*37+9)%100}%;--d:${(i*53%70)/100}s;--r:${(i*97)%360}deg;--x:${(i*29)%60-30}px" class="c${i%3}"></i>`).join('');
  const m=$('moment');m.innerHTML=`<div class="conf" aria-hidden="true">${bits}</div><button data-a="momentok" id="momentok">${icon}<span class="tx"><small>${esc(title)}</small><b>${esc(big)}</b><span>${esc(small)}</span></span></button>`;
  m.hidden=false;clearTimeout(momentT);momentT=setTimeout(noMoment,5000)}
function noMoment(){clearTimeout(momentT);$('moment').hidden=true;$('moment').innerHTML=''}
// Shows one if this set, just logged, is a new best.
function celebrate(d,id){
  const s=setsOf(d)[id],w=cur();if(!s||!w||s.wu)return;const log=progressLog(),as=s=>({id:s.ex,w:conv(s.w,s.u),r:s.r}),b=beaten(as(s),doneNow().filter(q=>q.id!==id).map(as),log.filter(q=>!q.live));
  if(b)moment({title:'New personal best',big:nameOf(s.ex)+', '+fmt(s),small:`Before: ${setText(b.set)}, ${b.t===Infinity?'earlier today':dayOf(b.t)}`})}
/* ---------- awards ---------- */
let AWARDS=null;// { of: the groups it was made from, day: the day and anything else it depends on, a }
// A challenge for an exercise that has since been deleted is swapped, and that is saved, so what the new one gives stays once the week is over.
function awardsNow(){
  const a=awardsMade(),i=a.week.list.findIndex(c=>c.k==='best'&&!c.t&&!ex(c.id));if(i<0)return a;swapCh(a.week.key,i);return awardsNow()}
function swapCh(k,i){const o=all('prefs').main?.swaps||{},l=[...(o[k]||[0,0,0])];l[i]++;setPref({swaps:{...o,[k]:l}})}
function awardsMade(){
  const of=groups(),day=dayId()+unit()+JSON.stringify([all('prefs').main?.swaps,all('exercises'),all('collections')]);if(AWARDS?.of===of&&AWARDS.day===day)return AWARDS.a;
  const log=liftLog();return(AWARDS={of,day,a:awards(of.map((g,i)=>({t:g.at,day:g.d,p:g.p,mins:g.mins||0,sets:log[i].sets})),Date.now(),all('prefs').main?.swaps,unit()==='lb'?2.20462:1)}).a}
const short=n=>n>=1e6?n/1e6+'m':n>=1000?n/1000+'k':String(n);
const HEX='M32 3 57 17.500V46.500L32 61 7 46.500V17.500Z';
// A badge: a coin for exercises, a shield of six sides for everything else. m: 0 to 3, bronze to neon.
const badge=(t,m,{off,coin}={})=>`<svg class="bdg m${off?'x':m}" viewBox="0 0 64 64" aria-hidden="true">${coin?'<circle class="o" cx="32" cy="32" r="29"/><circle class="i" cx="32" cy="32" r="23.500"/>':`<path class="o" d="${HEX}"/><path class="i" d="${HEX}" transform="translate(32 32) scale(.8) translate(-32 -32)"/>`}<text x="32" y="${t.length>4?37.5:39.5}" text-anchor="middle"${t.length>3?` style="font-size:${t.length>4?14:17}px"`:''}>${t}</text></svg>`;
const thingBadge=(q,off)=>`<span class="tb${off?' off':''}">${thing(q[0],off?'#59606c':'var(--hot)','#282c33')}</span>`;
const UNITS={done:n=>plural(n,'workout'),reps:n=>n.toLocaleString()+' reps',secs:n=>n<60?n+' sec':plural(n/60,'minute')+' held',up:n=>n===100?'Twice as strong':n+'% stronger',less:n=>n+'% less help',workouts:n=>plural(n,'workout'),lifted:n=>`${n.toLocaleString()} ${unit()} lifted`,one:n=>`${n.toLocaleString()} ${unit()} in one workout`,sets:n=>n.toLocaleString()+' sets',hours:n=>plural(n,'hour')+' trained',held:n=>n+' minutes held still',weeks:n=>n+' weeks in a row',months:n=>plural(n,'month')+' with a workout',threes:n=>plural(n,'week')+' with 3 days',round:n=>plural(n,'week')+' covering every area',challenges:n=>plural(n,'challenge')+' finished',bests:n=>plural(n,'personal best'),improved:n=>plural(n,'exercise')+' improved',tried:n=>n+' different exercises',masters:n=>plural(n,'exercise')+' mastered'};
const trackOf=k=>TRACKS.find(q=>q[1]===k);
const badgeText=b=>b.g==='surprises'?SURPRISES[b.k][0]:b.g==='things'?`Lifted ${/^[aeiou]/i.test(THINGS.find(q=>q[0]===b.k)[1])?'an':'a'} ${THINGS.find(q=>q[0]===b.k)[1]}`:b.g==='muscles'?`${b.n.toLocaleString()} ${trackOf(b.k)[2].toLowerCase().replace(/(shoulder|forearm|glute|thigh)s$/,'$1')} sets`:b.g==='kit'?`${trackOf(b.k)[2]}: ${KIT_RANKS[b.i]}`:UNITS[b.k](b.n);
const badgeNum=b=>b.g==='surprises'?'★':b.k==='secs'?b.n/60+'m':b.k==='up'?(b.n===100?'×2':'+'+b.n+'%'):b.k==='less'?'-'+b.n+'%':short(b.n);
const badgePic=(b,off)=>b.g==='things'?thingBadge(THINGS.find(q=>q[0]===b.k),off):badge(badgeNum(b),b.m,{off,coin:!!b.ex});
const RING=['r0','r1','r2','r3'],CROWN='<svg class="crown" viewBox="0 0 32 24" aria-hidden="true"><path d="M3 21 1 5l8 6 7-10 7 10 8-6-2 16z"/></svg>',coin=(id,n)=>`<span class="coin ${RING[rankOf(n)]||''}">${pic(picKey(ex(id)||{id}))}${rankOf(n)===3?CROWN:''}</span>`;
const bar=(share,cls='')=>`<div class="nb ${cls}"><i style="width:${(Math.min(1,share)*100).toFixed(1)}%"></i></div>`;
const levelCard=(a,was)=>{const v=a.level;return `<div class="lvl"><svg class="lv" viewBox="0 0 64 64" aria-hidden="true"><path class="o" d="${HEX}"/><path class="i" d="${HEX}" transform="translate(32 32) scale(.84) translate(-32 -32)"/><text x="32" y="43" text-anchor="middle">${v.n}</text></svg><div><small>Level ${v.n}</small><b>${v.name}</b>${bar(v.share)}<span class="small soft">${v.left.toLocaleString()} points to level ${v.n+1}</span></div></div>`};
const chText=c=>({days:`Train on ${plural(c.n,'day')}`,sets:`Do ${c.n} sets`,mins:`Train for ${c.n} minutes`,area:`Do ${c.n} ${c.area?.toLowerCase().replace(/s$/,'')} sets`,areas:`Train ${c.n} different areas`,best:`Beat your best on ${esc(nameOf(c.id))}`,bests:`Set ${plural(c.n,'personal best')}`,new:c.n>1?`Try ${c.n} new exercises`:'Try an exercise you’ve never done',tried:`Try ${c.n} different exercises`,kg:c.k==='kg'&&`Lift ${c.many.toLocaleString()} ${THINGS.find(q=>q[0]===c.thing)[c.many>1?2:1]}`}[c.k]);
const chAt=c=>c.k==='kg'?`${Math.round(Math.min(c.at,c.n)*(unit()==='lb'?2.20462:1)).toLocaleString()} of ${Math.round(c.n*(unit()==='lb'?2.20462:1)).toLocaleString()} ${unit()}`:`${Math.min(c.at,c.n)} of ${c.n}`;
const chIcon=c=>c.k==='kg'?`<span class="ci">${thing(c.thing,'var(--hot)','#282c33')}</span>`:c.k==='best'?`<span class="ci">${pic(picKey(ex(c.id)||{id:c.id}))}</span>`:c.k==='area'?`<span class="ci">${muscles(c.area)}</span>`:`<span class="ci n">${c.k==='bests'?TROPHY:c.n}</span>`;
const chRow=(c,pts,i,key)=>`<div class="ch1${c.t?' ok':''}">${chIcon(c)}<div><p><b>${chText(c)}</b><span class="pts">${c.t?'✓ ':'+'}${pts}</span></p>${bar(c.at/c.n)}<p class="small soft"><span>${c.t?'Done '+dayOf(c.t):chAt(c)}</span>${i!=null&&!c.t&&c.options>1?`<button data-a="swapch" data-k="${key}" data-i="${i}" id="sw-${i}">Swap</button>`:''}</p></div></div>`;
const daysLeft=t=>{const n=Math.round((t-+new Date(new Date().setHours(0,0,0,0)))/DAY);return n<=1?'Last day':n+' days left'};
const figs=(l,dates=1)=>`<div class="got">${l.map(b=>`<figure>${badgePic(b)}<figcaption><b>${b.ex?esc(nameOf(b.ex)):badgeText(b)}</b><span class="soft small">${b.ex?badgeText(b):dates?dayOf(b.t):b.g==='surprises'?SURPRISES[b.k][1]:''}</span></figcaption></figure>`).join('')}</div>`;
const GROUPS_OF=[['totals','Totals',b=>badge('kg',2)],['muscles','Muscles'],['habits','Habits'],['bests','Bests'],['things','Big lifts'],['surprises','Surprises']];
const countIn=g=>g==='things'?THINGS.length:g==='surprises'?Object.keys(SURPRISES).length:total(TRACKS.filter(q=>q[0]===g),q=>q[3].length);
function awardsPage(){
  const a=awardsNow(),w=a.week,mo=a.month,near=nearly(a),wEnd=new Date(w.start);wEnd.setDate(wEnd.getDate()+7);const mEnd=new Date(mo.start);mEnd.setMonth(mEnd.getMonth()+1);
  const seen=Object.keys(a.X).filter(id=>ex(id)),got=a.got.filter(b=>!b.ex||ex(b.ex)),tab=S.awtab||'mastery',toGo=id=>(RANKS[rankOf(a.X[id].badges)+1]?.[0]??99)-a.X[id].badges;
  // Closest to the next rank first, then the ones trained most recently.
  const at={};for(const g of groups())for(const s of g.sets)at[s.ex]??=g.at;
  const next=[...seen].filter(id=>toGo(id)<20).sort((x,y)=>toGo(x)-toGo(y)||a.X[y].badges-a.X[x].badges||at[y]-at[x]).slice(0,3),each=RANKS.map((_,i)=>seen.filter(id=>rankOf(a.X[id].badges)===i).length),left=[...w.list,mo.c].filter(c=>!c.t).length;
  const parts={
  mastery:()=>`<section class="panel" id="mast"><div class="ph"><h2>Exercise mastery</h2><span class="soft small">${seen.length} of ${everyEx().length} started</span></div><div class="tally">${RANKS.map(([,n],i)=>`<div class="${RING[i]}"><b>${each[i]}</b><small>${n}</small></div>`).join('')}</div>
  ${next.length?`<h3>Closest to moving up</h3>${next.map(id=>{const n=a.X[id].badges,r=rankOf(n),f=RANKS[r]?.[0]||0,t=RANKS[r+1];return `<button class="mrw" data-a="go" data-v="awards/x/${esc(id)}" id="mx-${esc(id)}">${coin(id,n)}<span class="tx"><b>${esc(nameOf(id))}</b>${bar((n-f)/(t[0]-f))}<small>${plural(t[0]-n,'badge')} to ${t[1]}</small></span></button>`}).join('')}`:'<p class="soft">Every exercise has 15 badges to earn. Your first set starts the collection.</p>'}<button class="fill wide more" data-a="go" data-v="awards/exercises" id="allx">See every exercise</button></section>
  <section class="panel" id="kits"><h2>Equipment mastery</h2><div class="kits">${KITS.map(([k,n,p])=>{const i=(a.at['k-'+k]||0)-1,v=a.n['k-'+k],st=KIT_STEPS[i+1];return `<button data-a="go" data-v="awards/kit/${k}" id="kt-${k}"><span class="coin ${i<0?'':RING[metalOf(i,6)]}">${pic(p)}</span><span class="tx"><b>${n}</b><small>${i<0?'Not started':KIT_RANKS[i]}</small>${bar(st?v/st:1)}</span></button>`}).join('')}</div></section>`,
  scores:scoresTab,
  challenges:()=>`<section class="panel" id="wk"><div class="ph"><h2>This week</h2><span class="soft small">${daysLeft(+wEnd)}</span></div>${w.list.map((c,i)=>chRow(c,PTS.week,i,w.key)).join('')}<p class="small allp${w.all?' ok':''}">${w.all?`All three done, ${PTS.all} extra points`:`Finish all three for ${PTS.all} extra points`}</p></section>
  <section class="panel" id="mon"><div class="ph"><h2>${monthName(monthOf(mo.start))}’s big one</h2><span class="soft small">${daysLeft(+mEnd)}</span></div>${chRow(mo.c,PTS.month)}</section>`,
  badges:()=>`${near.length?`<section class="panel" id="near"><h2>Nearly there</h2>${near.map(b=>`<div class="nextup">${badgePic(b,1)}<div><p><b>${b.ex?esc(nameOf(b.ex)):badgeText(b)}</b><span class="soft">${b.ex?badgeText(b):''}</span></p>${bar(b.share)}<span class="small soft">${leftOf(b)}</span></div></div>`).join('')}</section>`:''}
  ${got.length?`<section class="panel" id="newest"><h2>Newest badges</h2>${figs(got.slice(0,6))}</section>`:''}
  <section class="panel" id="colls"><div class="ph"><h2>All badges</h2><span class="soft small">${got.length} of ${allBadges().toLocaleString()}</span></div>${GROUPS_OF.map(([g,n])=>{const c=got.filter(b=>b.g===g).length,of=countIn(g);return `<button class="crow" data-a="go" data-v="awards/${g}" id="cg-${g}"><b>${n}</b>${bar(c/of)}<span class="soft">${c} of ${of}</span></button>`}).join('')}</section>`};
  const how=`<div class="pad"><button class="wide quiet" data-a="howpts" id="howpts" aria-expanded="${!!S.howPts}">${S.howPts?'Hide how points work':'How points work'}</button>${S.howPts?`<div class="soft hl"><p>A day you train is ${PTS.workout} points, each set is ${PTS.set} and each personal best is ${PTS.best}. After ${MOST_SETS} sets or ${MOST_BESTS} bests in a day those stop counting, so there’s no need to overdo it.</p><p>Badges are worth ${PTS.ex[0]} to ${PTS.other[3]}, a week’s challenge ${PTS.week} and the month’s ${PTS.month}. An until failure medal is worth ${PTS.medal[0]} to ${PTS.medal[4]}, once for each exercise.</p><p>It’s all worked out from your History. Change or delete a workout and your points follow.</p></div>`:''}</div>`;
  return `<div class="top aw"><h1>Awards</h1><span class="soft">${a.points.toLocaleString()} points</span></div>${notice()}<section class="panel">${levelCard(a)}</section>
  <div class="seg awseg">${[['mastery','Mastery'],['challenges',left?`Challenges <i>${left}</i>`:'Challenges'],['scores','Scores'],['badges','Badges']].map(([k,n])=>`<button data-a="awtab" data-k="${k}" id="aw-${k}" aria-pressed="${tab===k}">${n}</button>`).join('')}</div>${parts[tab]()}${how}`}
const leftOf=b=>{const n=b.n-b.at,t=Math.ceil(n).toLocaleString();return (b.k==='done'||b.k==='workouts'?plural(n,'more workout'):b.k==='reps'?t+' more reps':b.k==='secs'?t+' more seconds':b.k==='lifted'||b.k==='one'?`${t} ${unit()} more`:b.g==='muscles'||b.g==='kit'||b.k==='sets'?plural(Math.ceil(n),'more set'):b.k==='weeks'?plural(n,'more week'):`${t} more`)+' to go'};
// One row of badges for something that keeps counting.
function track(name,b,steps,i,at,a){
  const l=steps.map((n,j)=>({...b,i:j,n,m:metalOf(j,steps.length)})),nx=l[i],when=j=>a.got.find(g=>g.k===b.k&&g.ex===b.ex&&g.i===j)?.t,seen=[...l.slice(0,i+3)];
  return `<section class="panel trk"><div class="ph"><h2>${name}</h2><span class="soft small">${i} of ${steps.length}</span></div><div class="brow">${l.map((q,j)=>`<figure>${badgePic(q,j>=i)}<figcaption>${j<i?dayOf(when(j)):''}</figcaption></figure>`).join('')}</div>${nx?`<p class="small nx"><b>Next: ${badgeText(nx)}</b><span class="soft">${b.k==='up'||b.k==='less'?`${at}% so far`:leftOf({...nx,at})}</span></p>${bar(at/nx.n)}`:'<p class="small nx"><b>All earned</b></p>'}</section>`}
function awardsIn(b){
  const a=awardsNow(),[g,id]=[b.split('/')[0],b.slice(b.indexOf('/')+1)],head=(h,p)=>`${backBar()}${notice()}<div class="top"><h1>${h}</h1><p class="soft">${p}</p></div>`;
  const grid=l=>`<div class="album">${l.map(x=>{const n=a.X[x]?.badges||0;return `<button data-a="go" data-v="awards/x/${esc(x)}" id="al-${esc(x)}" class="${n?'':'no'}">${coin(x,n)}<b>${esc(nameOf(x))}</b><small>${n?RANKS[rankOf(n)][1]+', '+n+' of 15':'Not tried yet'}</small></button>`}).join('')}</div>`,by=l=>l.map(x=>x.id).sort((x,y)=>(a.X[y]?.badges||0)-(a.X[x]?.badges||0));
  if(g==='x'&&ex(id)){const x=a.X[id]||{done:0,reps:0,secs:0,up:0,less:0,badges:0},r=rankOf(x.badges),nx=RANKS[r+1];
    return `${backBar(`<button data-a="go" data-v="ex/${esc(id)}" id="howto">How to do it</button>`)}${notice()}<div class="xhead">${coin(id,x.badges)}<h1>${esc(nameOf(id))}</h1><p class="rk ${RING[r]||''}">${r<0?'Not started':RANKS[r][1]}</p><div class="steps4">${RANKS.map(([f,n],i)=>`<span class="${i<=r?RING[i]:''}"><i></i>${n}</span>`).join('')}</div><p class="soft">${nx?`${plural(nx[0]-x.badges,'more badge')} to ${nx[1]}`:'You’ve mastered this one'}</p></div>
    <div class="trks">${exTracks(id).map(k=>track({done:'Workouts',reps:'Reps',secs:'Time held',up:'Stronger than your first time',less:'Less help than your first time'}[k],{ex:id,k},EX_TRACKS[k],a.at[id+k]||0,x[k],a)).join('')}</div>`}
  if(g==='exercises'){const p=S.bpart||'';return `${head('Exercise mastery','15 badges each. Earn them to go from Learner to Master.')}<div class="parts bp" role="group" aria-label="Show">${['',...PARTS].map(q=>`<button data-a="badgepart" data-k="${q}" id="bp-${q.replace(' ','-')||'all'}" aria-pressed="${p===q}">${q||'All'}</button>`).join('')}</div>${grid(by(everyEx().map(ex).filter(x=>!p||x.part===p)))}`}
  if(g==='kit'){const k=KITS.find(q=>q[0]===id);if(k){const l=everyEx().map(ex).filter(x=>kitsOf(x.id).includes(id)),i=a.at['k-'+id]||0,v=a.n['k-'+id];return `${head(k[1],`${i?KIT_RANKS[i-1]+', ':''}${plural(v,'set')} so far`)}<div class="trks"><section class="panel trk"><div class="brow kr">${KIT_STEPS.map((n,j)=>`<figure>${badge(short(n),metalOf(j,6),{off:j>=i})}<figcaption>${KIT_RANKS[j]}</figcaption></figure>`).join('')}</div>${i<6?`<p class="small nx"><b>Next: ${KIT_RANKS[i]}</b><span class="soft">${plural(KIT_STEPS[i]-v,'more set')} to go</span></p>${bar(v/KIT_STEPS[i])}`:''}<p class="title${i>5?' on':''}">${CROWN}<span><small>${i>5?'Your title':'Reach Master to become the'}</small><b>${TITLES[id]}</b></span></p></section></div><h2 class="pad gh">${id==='machine'?'Each machine':'Each exercise'}</h2>${grid(by(l))}`}}
  const name=GROUPS_OF.find(q=>q[0]===g)?.[1],got=k=>a.got.find(b=>b.g===g&&b.k===k);if(!name)return awardsPage();
  if(g==='things')return `${head(name,'Everything you’ve ever lifted, added up.')}<div class="album two">${THINGS.map(q=>{const t=got(q[0]);return `<div class="${t?'':'no'}">${thingBadge(q,!t)}<b>${q[1][0].toUpperCase()+q[1].slice(1)}</b><small>${t?dayOf(t.t):`${Math.ceil((q[3]-a.kg)*(unit()==='lb'?2.20462:1)).toLocaleString()} ${unit()} to go`}</small></div>`}).join('')}</div>`;
  if(g==='surprises')return `${head(name,'You find out what these are for when you earn them.')}<div class="album two">${Object.entries(SURPRISES).sort(([x],[y])=>!!got(y)-!!got(x)).map(([k,[n,w]])=>{const t=got(k);return `<div class="${t?'':'no'}">${badge(t?'★':'?',2,{off:!t})}<b>${t?n:'Secret'}</b><small>${t?w:'Keep training'}</small></div>`}).join('')}</div>`;
  return `${head(name,`${a.got.filter(b=>b.g===g).length} of ${countIn(g)} badges`)}<div class="trks">${TRACKS.filter(q=>q[0]===g).map(q=>track(q[2],{g,k:q[1]},q[3],a.at[q[1]]||0,a.n[q[1]],a)).join('')}</div>`}
// What a workout just finished earned.
function earnedPage(id){
  const g=group(id),a=awardsNow(),z=a.log.find(q=>q.t===g.at),was=levelAt(z.from),l=a.got.filter(b=>b.t===g.at),ch=a.done.filter(b=>b.t===g.at),up=a.ranks.filter(r=>r.t===g.at&&r.rank>0),lv=a.level.n>was.n,rank=b=>trackOf(b.k)?TRACKS.indexOf(trackOf(b.k)):-1,order=[...l.filter(b=>!b.ex).sort((x,y)=>y.m-x.m||rank(x)-rank(y)),...l.filter(b=>b.ex).sort((x,y)=>y.m-x.m)];
  return `<div class="earn"><p class="soft">${esc((placeName(g)+' workout').trim())} saved</p><h1>+${z.pts.toLocaleString()} points</h1><p class="soft">${g.mins==null?'':minsOf(g.mins)+', '}${plural(g.sets.length,'set')}${calOf(g)?`, about ${calOf(g)} calories`:''}</p></div>
  <section class="panel${lv?' lup':''}">${lv?'<p class="tag2">Level up</p>':''}${levelCard(a)}</section>
  ${ch.length?`<section class="panel"><h2>${ch.length>1?'Challenges finished':'Challenge finished'}</h2>${ch.map(q=>chRow({...q.c},q.pts)).join('')}</section>`:''}
  ${up.length?`<section class="panel"><h2>Mastery</h2>${up.map(r=>`<div class="rup">${coin(r.id,RANKS[r.rank][0])}<div><b>${esc(nameOf(r.id))}</b><span class="soft">${RANKS[r.rank-1][1]} to <b class="${RING[r.rank]}">${RANKS[r.rank][1]}</b></span></div></div>`).join('')}</section>`:''}
  ${medalsWon(a.medals.filter(b=>b.t===g.at))}
  ${order.length?`<section class="panel" id="enew"><h2>${plural(order.length,'new badge')}</h2>${figs(order.slice(0,6),0)}${order.length>6?`<p class="small soft" style="margin-top:12px;text-align:center">and ${order.length-6} more on Awards</p>`:''}</section>`:''}
  <div class="foot two2"><button class="fill" data-a="nav" data-v="awards" id="toaw">See Awards</button><button class="go" data-a="earneddone" id="edone">Done</button></div>`}

/* ---------- places: set up in two steps, and change later ---------- */
let D=null;// the place being set up or changed; nothing is saved until its button is tapped
// Android may reload an app left in the background, so a half-finished setup is kept until this window closes.
function keepDraft(){try{if(D||S.newName||S.plan||S.rest||S.set||S.find||S.fail||S.mat)sessionStorage.setItem(PRE+'draft',JSON.stringify({D,name:S.newName,plan:S.plan,rest:S.rest,set:S.set,find:S.find,fail:S.fail,mat:S.mat,st:S.st}));else sessionStorage.removeItem(PRE+'draft')}catch{}}
function findDraft(){try{const o=JSON.parse(sessionStorage.getItem(PRE+'draft'));if(isObj(o?.rest))S.rest=o.rest;if(isObj(o?.set)&&+o.set.at)S.set=o.set;if(o&&route())S.plan=o.plan;if(isObj(o?.mat)&&route())S.mat=o.mat;if(okStretches(o?.st?.ids).length)S.st=o.st;if(isObj(o?.find)&&(route()==='find/'+o.find.id||o.find.wk&&o.find.wk===cur()?.id))S.find=o.find;if(isObj(o?.fail)&&route()==='fail/'+o.fail.id)S.fail=o.fail;if(o&&/^(new|place\/)/.test(route())){D=o.D;S.newName=o.name}}catch{}}
const newKit=()=>({u:unit(),w:{},has:[],mid:1});
const draft=c=>({id:c.id,name:c.name,items:[...c.items],at:c.at,offer:c.offer||[],seen:c.seen,q:'',made:{},typed:{},kit:c.kit?{u:c.kit.u,w:Object.fromEntries(Object.keys(WK).map(k=>[k,kitList(c.kit,k)])),has:[...c.kit.has],mid:1}:null});
const kitText=kit=>{const l=Object.entries(WK).filter(([k])=>kit?.w[k]?.length).map(([k,n])=>n+' '+kitList(kit,k).map(x=>conv(...x)).join(', ')+' '+unit());return[...l,...Object.entries(GEAR).filter(([k])=>kit?.has.includes(k)).map(([k,n])=>n+(k==='bench'&&angles(kit).length?' ('+angles(kit).map(a=>ANGLES[a][0].toLowerCase()).join(', ')+')':''))].join(', ')};
const place=c=>`${backBar()}${notice()}<div class="pad ex"><h1>${esc(c.name)}</h1></div>
  <button class="row" data-a="editpart" data-v="place/items" id="e-items"><span class="tx"><b>Exercises</b><small>${plural(boxes(c).length,'exercise')} to pick from</small></span><span aria-hidden="true">›</span></button>
  <button class="row" data-a="editpart" data-v="place/kit" id="e-kit"><span class="tx"><b>Equipment</b><small>${esc(kitText(c.kit))||'Not listed, so you are offered any weight'}</small></span><span aria-hidden="true">›</span></button>
  ${shopRow(c)}
  <button class="row" data-a="rename" id="rename"><span class="tx"><b>Rename</b></span><span aria-hidden="true">›</span></button>
  <button class="row" data-a="delplace" id="delplace"><span class="tx"><b>Delete</b><small>Deleting a place keeps the sets you logged there.</small></span></button>`;
const step=n=>D.id?'':`<span class="soft small">Step ${n} of 2</span>`;
const naming=()=>`${backBar()}<div class="pad ex"><h1>What’s this place called?</h1><p class="soft">For example a second gym, a hotel or a park.</p><label class="small" for="cname">Name</label><input class="txt" id="cname" maxlength="24" autocomplete="off" value="${esc(S.newName)}"></div><div class="foot"><button class="go" data-a="named" id="named">Next: equipment</button></div>`;
function benchPicker(){
  const all=LIB.filter(x=>needOf(x).includes('bench-')&&canDo(x,anyAngle(D.kit))),n=all.filter(x=>canDo(x,D.kit)).length,set=angles(D.kit).length;
  return `<section class="angles"><h3>Which ways does your bench go?</h3><p class="soft">Tap every position it can be set to. ${set?'':'Nothing is hidden until you pick one.'}</p><div class="have">${Object.entries(ANGLES).map(([k,[name,deg,d]])=>`<button data-a="gear" data-k="${k}" id="g-${k}" aria-pressed="${D.kit.has.includes(k)}"><svg class="pic" viewBox="0 0 100 100" aria-hidden="true">${d.split(',').map(l=>EQ.L(l.slice(1))).join('')}</svg><b>${name}</b><span class="soft">${deg}</span></button>`).join('')}</div>${all.length&&set?`<p style="margin-top:12px" id="cando">Your bench can do ${n} of ${all.length} bench exercises.</p>`:''}</section>`}
const equipment=()=>`${backBar(step(1))}<div class="pad ex"><h1>What do you have at ${esc(D.name)}?</h1><p class="soft">You’ll only be offered weights you own.</p>${D.id||D.home?'':'<button class="fill wide" data-a="skipkit" id="skipkit">It’s a gym, skip this</button>'}
  ${Object.entries(WK).map(([k,n])=>{const l=D.kit.w[k]||[],open=D.open===k||D.typed[k];return `<div class="kit"><div class="kh"><b>${n}</b>${open?'':`<button class="fill" data-a="openkit" data-k="${k}" id="ko-${k}" aria-label="Add ${n.toLowerCase()}">Add</button>`}</div>${l.length?`<div class="opt">${l.map(x=>conv(...x)).map(w=>`<button class="fill" data-a="unown" data-k="${k}" data-n="${w}" id="kw-${k}-${w}" aria-label="Remove ${w} ${unit()} ${n}">${w} ${unit()}</button>`).join('')}</div>`:''}${open?`<form data-k="${k}"><input class="txt" id="kit-${k}" autocomplete="off" aria-label="${n} weights in ${unit()}" placeholder="${k==='barbell'?'Total weights, e.g. 20 30 40':'e.g. 5 10 15'}" value="${esc(D.typed[k])}"><button class="go" id="kb-${k}">Add</button></form>${D.hint===k?'<p class="small" style="margin-top:6px" role="alert">Type the weights as numbers, such as 5 10 15.</p>':'<p class="small soft" style="margin-top:6px">You can type several at once.</p>'}`:''}</div>`}).join('')}
  <h2>Anything else?</h2><div class="opt">${Object.entries(GEAR).map(([k,n])=>`<button data-a="gear" data-k="${k}" id="g-${k}" aria-pressed="${D.kit.has.includes(k)}">${n}</button>`).join('')}</div>${D.kit.has.includes('bench')?benchPicker():''}</div>
  <div class="foot"><button class="go" data-a="kitnext" id="kitnext">${D.id?'Save equipment':'Next: your exercises'}</button></div>`;
const chooser=()=>`${backBar(D.kit||D.id?step(2):'')}<div class="pad ex"><h1>What do you do at ${esc(D.name)}?</h1><p class="soft">Tap the ones you want as boxes. You can change this any time.</p><input class="txt" id="find" placeholder="Search or type a new one" autocomplete="off" aria-label="Search or type a new exercise" value="${esc(D.q)}"><div id="res">${results()}</div></div><div class="foot"><button class="go" data-a="saveplace" id="saveplace">${saveLabel()}</button></div>`;
const saveLabel=()=>{const n=D.items.filter(i=>D.made[i]||ex(i)&&fits(ex(i),D.kit)).length;return n?(D.id?'Show '+(n===1?'this 1':'these '+n):'Save with '+n):'Pick at least one'};
function results(){
  const s=D,q=s.q.trim().toLowerCase(),m={};
  LIB.forEach(x=>m[x.id]=ex(x.id));Object.entries({...all('exercises'),...s.made}).forEach(([id,x])=>{if(!libOf(id))m[id]={id,...x,own:1}});
  const l=Object.values(m),exact=l.find(x=>x.name.toLowerCase()===q),hits=l.filter(x=>x.name.toLowerCase().includes(q)),show=hits.filter(x=>fits(x,s.kit)),ok=x=>!s.kit||q||s.items.includes(x.id)||x.own&&!x.kit||canDo(x,s.kit),main=show.filter(ok),rest=show.filter(x=>!ok(x)),todo=main.filter(x=>!s.items.includes(x.id));
  s.found={exact:exact?.id};
  const tiles=from=>[...PARTS,''].map(p=>{const a=from.filter(x=>(x.part||'')===p);return a.length?`<h2>${p||'Your own'}</h2><div class="have">${a.map(x=>`<button data-a="tick" data-id="${esc(x.id)}" id="a-${esc(x.id)}" aria-pressed="${s.items.includes(x.id)}">${pic(picKey(x))}${esc(x.name)}</button>`).join('')}</div>`:''}).join('');
  return (q&&!exact?`<div class="make ${s.warn?'warn':''}" id="make"><p>${s.warn?`Tap a body part to add “${esc(s.q.trim())}”, or tap the button below again to leave it out.`:`Add “${esc(s.q.trim())}” as a new exercise. What does it work?`}</p><div class="opt">${PARTS.map(p=>`<button data-a="make" data-p="${p}" id="mk-${p.replace(' ','-')}">${p}</button>`).join('')}</div></div>`:'')+
  (s.kit&&!q&&todo.length?`<button class="fill wide" data-a="tickall" data-ids="${esc(todo.map(x=>x.id).join())}" id="tickall">Add all ${main.length}</button>`:'')+tiles(main)+
  (rest.length&&!q?`<button class="fill wide" style="margin-top:22px" data-a="rest" id="restb">${s.rest?'Hide':'Show'} ${plural(rest.length,'exercise')} that ${rest.length===1?'needs':'need'} other equipment</button>`:'')+(s.rest&&!q?tiles(rest):'')+(hits.length>show.length?`<p class="soft small" style="margin-top:18px">${plural(hits.length-show.length,'exercise')} left out because your bench doesn’t have the right position ticked. You can change that under Equipment.</p>`:'')}
const packed=d=>({name:d.name.trim(),items:d.items,kit:d.kit?{...d.kit,w:Object.fromEntries(Object.entries(d.kit.w).map(([k,l])=>[k,l.map(x=>x[1]===d.kit.u?x[0]:x)]))}:null,at:d.at||Date.now(),seen:d.seen,offer:d.offer});
const hasKit=k=>!!k&&(k.has.length>0||Object.values(k.w).some(l=>l.length)),hasTyped=d=>Object.values(d.typed).some(t=>readWeights(t||'').length);
// Whether a draft differs from the saved place. An equipment list that was opened and left empty doesn't count.
function changed(d){const c=all('collections')[d.id];return!!c&&(hasTyped(d)||JSON.stringify(packed({...d,kit:c.kit||hasKit(d.kit)?d.kit:null}))!==JSON.stringify(packed(draft({id:d.id,...c}))))}
function store(d){
  const id=d.id||uid(),old=all('collections')[id];
  for(const i of d.items)if(!all('exercises')[i]){const x=d.made[i]||libOf(i);if(x)put('exercises',i,{name:x.name,body:x.body||0,kit:x.kit||'',inc:2.5,...(d.made[i]?.part?{part:x.part}:{})})}
  const c=packed(d);if(old?.gaps)c.gaps=old.gaps;if(old?.keep)c.keep=old.keep;if(!old?.kit&&d.id&&!hasKit(c.kit))c.kit=null;
  // Exercises the new equipment makes possible are offered on the main screen.
  if(old&&c.kit)c.offer=uniq([...c.offer,...LIB.filter(x=>old.kit&&canDo(x,c.kit)&&!canDo(x,old.kit)).map(x=>x.id)]);
  put('collections',id,c);const p=S.plan;if(p?.list&&p.p===id&&!p.title&&!p.swaps.length)S.plan=planned(p);return id}

function details(){
  const m=S.me??=(m=>m?{...m,w:conv(m.w,m.u)}:{})(all('me').main),bad=S.meTried?badMe(m):{},had=all('me').main;
  const err=k=>bad[k]?`<p class="err" role="alert">${bad[k]}</p>`:'',num=(k,label,u,mode)=>`<label for="me-${k}">${label}</label><div class="num"><input class="txt" id="me-${k}" inputmode="${mode}" autocomplete="off" value="${esc(m[k])}"${bad[k]?' aria-invalid="true"':''}><span class="soft">${u}</span></div>${err(k)}`;
  return `${backBar()}${notice()}<div class="pad ex me"><h1>Your details</h1><p class="soft">Used to estimate your calories. They stay on this phone and in the backup files you save.</p>
  ${num('h','Height','cm','decimal')}${num('w','Weight',unit(),'decimal')}${num('y','Year you were born','','numeric')}
  <p class="lb">Sex</p><div class="opt">${Object.entries(SEX).map(([k,[n]])=>`<button data-a="sex" data-k="${k}" id="sex-${k}" aria-pressed="${m.sex===k}">${n}</button>`).join('')}</div>${err('sex')}<p class="soft small" style="margin-top:8px">The formula only has female and male versions. “Rather not say” uses the middle.</p>
  <div class="avoid" style="margin-top:20px"><h3>How it’s worked out</h3><p>Your body’s resting burn, times how hard you worked, times how long you took. It’s a rough guide and includes what you’d burn at rest anyway.</p></div>
  ${had?'<button class="fill wide" data-a="dropme" id="dropme">Remove my details</button>':''}</div><div class="foot"><button class="go" data-a="saveme" id="saveme">Save</button></div>`}
function settings(){
  const b=all('prefs').main?.backup,n=days().reduce((a,d)=>a+Object.keys(setsOf(d)).length,0);
  return `<div class="top"><h1>Settings</h1></div>${notice()}<section class="set"><h2>Weight unit</h2><div class="opt">${['kg','lb'].map(u=>`<button data-a="unit" data-u="${u}" id="u-${u}" aria-pressed="${unit()===u}">${u}</button>`).join('')}</div></section>
  <section class="set"><h2>Colours</h2><div class="themes">${Object.entries(THEMES).map(([k,t])=>`<button data-a="theme" data-k="${k}" id="th-${k}" aria-pressed="${themeOn===k}" style="${esc(Object.entries(t).filter(([n])=>n!=='name').map(([n,c])=>`--${n}:${c}`).join(';'))}">${pic('bench-press')}<i></i>${esc(t.name)}</button>`).join('')}</div></section>
  ${failSetting()}
  <button class="row" data-a="go" data-v="me" id="details"><span class="tx"><b>Your details</b><small>${all('me').main?'Used to estimate calories':'Add these to see calories for each workout'}</small></span><span aria-hidden="true">›</span></button>
  <section class="set"><h2>Backup</h2><p>Your workouts are saved only on this phone. Clearing Chrome’s site data or losing the phone would erase them, so save a backup file now and then.</p><p class="soft">${plural(n,'set')} on this phone. ${b?'Last backup '+esc(dayName(dayId(new Date(b)))):'No backup yet'}.</p>
  <button class="go wide" data-a="backup" id="backup">Save a backup file</button><button class="fill wide" data-a="choose" id="choose">Restore from a backup</button></section>
  <section class="set"><h2>Start again</h2><p class="soft">Erase everything in this app and set it up from new.</p><button class="wide danger once" data-a="go" data-v="reset" id="reset">Factory reset</button></section>
  <section class="set"><h2>About</h2><p class="soft" id="ver">Version ${esc(version||'not installed yet')}</p></section>`}

// The page before erasing everything. Back, on the page or the phone, keeps it all.
function resetPage(){
  const n=groups().filter(g=>!g.live).length,pl=places(),f=favIds().length,mine=Object.keys(all('exercises')).filter(id=>!libOf(id)).length,saved=Object.keys(all('plans')).length,notes=sum(Object.values(all('notes')).map(o=>Object.keys(o).length));
  const l=[n&&`${plural(n,'workout')}, with your progress and bests`,pl.length&&`${plural(pl.length,'place')}, with the equipment and weights you set (${esc(listOf(pl.map(c=>c.name)))})`,(f||mine)&&listOf([f&&plural(f,'favourite'),mine&&plural(mine,'exercise')+' you added'].filter(Boolean)),all('me').main&&'Your details for calories',Object.keys(all('weights')).length&&plural(Object.keys(all('weights')).length,'body weight')+' you saved',saved&&plural(saved,'saved workout'),notes&&plural(notes,'note')+' on exercises',goalN()&&'Your weekly goal'].filter(Boolean);
  return `<div class="pad wipe"><svg viewBox="0 0 48 48" width="60" height="60" aria-hidden="true"><path d="M24 4L46 43H2Z" fill="#c62828" stroke="#c62828" stroke-width="3" stroke-linejoin="round"/><path d="M22 17H26L25.3 30H22.7ZM21.5 33.5H26.5V38H21.5Z" fill="#fff"/></svg><h1>Erase everything?</h1><p>This can’t be undone. These will be gone from your phone:</p><ul>${l.map(t=>`<li>${t}</li>`).join('')}</ul>${cur()?'<p id="golive"><b>Your unfinished workout will go too.</b></p>':''}
  <section class="avoid">${S.kept?'<p role="status" id="kept"><b>Backup file sent to your Downloads.</b> Check it’s there before you erase.</p>':'<p>Might want it back? Save a backup file first. You can restore it any time.</p><button class="wide" data-a="keepcopy" id="keepcopy">Save a backup file</button>'}</section></div>
  <div class="foot"><button class="go" data-a="back" id="keepdata">Keep my data</button><button class="wide red once" data-a="erase" id="erase">Erase everything</button></div>`}
// Removes everything saved under this app's own prefix. Another app shares this address, so nothing else may be touched.
function eraseAll(){
  for(const s of[localStorage,sessionStorage])for(const k of Object.keys(s))if(k.startsWith(PRE))s.removeItem(k);
  load();D=null;undo=null;clearTimeout(toastT);$('toast').hidden=true;S={pick:null,sheet:null,part:undefined,erased:1};scrolls.length=0}

/* ---------- backup ---------- */
const FORMAT='workout-log-backup';
const backupText=()=>JSON.stringify({format:FORMAT,v:1,saved:new Date().toISOString(),exercises:db.exercises,collections:db.collections,prefs:db.prefs,workouts:db.workouts,favourites:db.favourites,me:db.me,weights:db.weights,plans:db.plans,notes:db.notes,starts:db.starts,stretches:db.stretches,days:db.days});
// Reads a backup file into clean data, or throws. Nothing from the file is trusted as is.
function readBackup(text){
  const o=JSON.parse(text);if(!isObj(o)||o.format!==FORMAT||o.v!==1)throw Error('format');
  const str=(v,n)=>String(v??'').slice(0,n),num=(v,m)=>Math.min(m,Math.max(0,Number(v)||0)),u=v=>v==='lb'?'lb':'kg',okId=k=>/^[\w-]{1,80}$/.test(k)&&!(k in {}),ents=x=>Object.entries(isObj(x)?x:{}).filter(([k,v])=>okId(k)&&isObj(v));
  const plan=o=>{if(!isObj(o))return null;const id=v=>typeof v==='string'&&okId(v),n=v=>Math.min(20,Math.max(0,Math.round(num(v,20))));
    const why=v=>WHYS.includes(v)?v:'same',kg=v=>v==null?null:num(v,9999),reps=v=>Math.round(num(v,3600))||10;
    const items=l=>{const seen=new Set();return(Array.isArray(l)?l:[]).filter(q=>isObj(q)&&id(q.ex)&&!seen.has(q.ex)&&seen.add(q.ex)).slice(0,200).map(q=>({ex:q.ex,sets:n(q.sets)||1,first:n(q.first)||n(q.sets)||1,w:kg(q.w),u:u(q.u),aim:reps(q.aim),why:why(q.why),...(Array.isArray(q.like)&&q.like.some(id)?{like:q.like.filter(id).slice(0,3)}:{}),...(num(q.days,9999)?{days:Math.round(num(q.days,9999)),f:num(q.f,2)}:{}),...([1,2,3].includes(q.eased)&&num(q.goal,3600)?{eased:q.eased,goal:reps(q.goal)}:{}),...(q.was==null?{}:{was:kg(q.was)}),...(isObj(q.from)?{from:{w:kg(q.from.w),u:u(q.from.u),aim:reps(q.from.aim)}}:{})}))},some=l=>(Array.isArray(l)?l:[]).filter(isObj).slice(0,1000),list=items(o.list);
    return list.length?{...(o.mat?{mat:1,ends:okStretches(o.ends)}:{}),...(str(o.title,60)?{title:str(o.title,60)}:{}),...pairsOf(o.pairs,list),areas:Object.keys(AREAS).filter(a=>Array.isArray(o.areas)&&o.areas.includes(a)),limit:TIMES.some(([t])=>t===o.limit)||o.mat&&MATMINS.includes(o.limit)?o.limit:0,...(Object.hasOwn(ANGLES,String(o.bench))?{bench:o.bench}:{}),...(o.fail===''||id(o.fail)?{fail:o.fail}:{}),...(o.full?{full:1}:{}),list,start:items(o.start),
      swaps:some(o.swaps).filter(w=>id(w.from)).map(w=>({from:w.from,to:id(w.to)?w.to:'',i:n(w.i),sets:n(w.sets),done:n(w.done),at:num(w.at,1e15)})),
      log:some(o.log).filter(l=>id(l.s)).map(l=>({s:l.s,w:kg(l.w),u:u(l.u),aim:reps(l.aim),to:kg(l.to),next:reps(l.next),sets:n(l.sets),why:why(l.why)}))}:null};
  // Each exercise can be in one pair, and only with another in the same list.
  const pairsOf=(l,list)=>{const used=new Set(),ok=e=>typeof e==='string'&&!used.has(e)&&list.some(q=>q.ex===e),out=(Array.isArray(l)?l:[]).filter(p=>Array.isArray(p)&&p.length===2&&p[0]!==p[1]&&p.every(ok)&&p.every(e=>used.add(e)));return out.length?{pairs:out}:{}};
  const gapsIn=o=>{const l=ents(o).map(([k,m])=>[k,readGap(m)]).filter(([,m])=>m);return l.length?{gaps:Object.fromEntries(l)}:{}};
  const out={exercises:{},collections:{},prefs:{},workouts:{},favourites:{},me:{},weights:{},plans:{},notes:{},starts:{},stretches:{},days:{}};
  for(const[k,x]of ents(o.exercises))if(str(x.name,60))out.exercises[k]={name:str(x.name,60),body:x.body?1:0,kit:Object.hasOwn(WK,x.kit||'')?x.kit:'',inc:num(x.inc,100)||2.5,...(Object.hasOwn(P,x.pic||'')?{pic:x.pic}:{}),...(PARTS.includes(x.part)?{part:x.part}:{})};
  for(const[k,c]of ents(o.collections))if(str(c.name,24))out.collections[k]={name:str(c.name,24),at:num(c.at,1e15),seen:num(c.seen,999)||1,offer:(Array.isArray(c.offer)?c.offer:[]).filter(i=>libOf(String(i))),items:(Array.isArray(c.items)?c.items:[]).filter(i=>typeof i==='string'&&okId(i)),...(typeof c.keep==='string'&&Object.hasOwn(ANGLES,c.keep)?{keep:c.keep}:{}),kit:isObj(c.kit)?withMid({...(c.kit.mid?{mid:1}:{}),u:u(c.kit.u),has:(Array.isArray(c.kit.has)?c.kit.has:[]).filter(g=>Object.hasOwn(GEAR,g)||Object.hasOwn(ANGLES,g)),w:Object.fromEntries(Object.keys(WK).map(w=>[w,(Array.isArray(c.kit.w?.[w])?c.kit.w[w]:[]).map(v=>Array.isArray(v)?[num(v[0],999),u(v[1])]:num(v,999)).filter(v=>Array.isArray(v)?v[0]>0:v>0)]))}):null,...gapsIn(c.gaps),...(Array.isArray(c.skip)&&c.skip.length?{skip:c.skip.filter(k=>typeof k==='string'&&/^[\w.-]{1,20}$/.test(k)).slice(0,60)}:{})};
  if(isObj(o.prefs?.main))out.prefs.main={unit:u(o.prefs.main.unit),place:str(o.prefs.main.place,80),...(Object.hasOwn(THEMES,String(o.prefs.main.theme))?{theme:o.prefs.main.theme}:{}),...(RESTS.includes(o.prefs.main.rest)?{rest:o.prefs.main.rest}:{}),...(MATREST.includes(o.prefs.main.matrest)?{matrest:o.prefs.main.matrest}:{}),...(TIMES.some(q=>q[0]===o.prefs.main.mins)?{mins:o.prefs.main.mins}:{}),...([1,2,3,4,5,6,7].includes(o.prefs.main.goal)?{goal:o.prefs.main.goal}:{}),...(isObj(o.prefs.main.swaps)?{swaps:Object.fromEntries(Object.entries(o.prefs.main.swaps).filter(([k,l])=>/^\d{4}-\d\d-\d\d$/.test(k)&&Array.isArray(l)&&l.length===3&&l.every(n=>Number.isInteger(n)&&n>=0&&n<1e4)))}:{}),...(/^\d{4}-\d\d$/.test(o.prefs.main.recap)?{recap:o.prefs.main.recap}:{}),...Object.fromEntries(['ss','ssf','fail'].filter(k=>[0,1].includes(o.prefs.main[k])).map(k=>[k,o.prefs.main[k]]))};
  for(const[k,x]of ents(o.starts))if(num(x.r,3600)>=1)out.starts[k]={w:num(x.w,9999),r:Math.round(num(x.r,3600)),u:u(x.u),t:num(x.t,1e15)};
  for(const[d,x]of ents(o.weights))if(/^\d{4}-\d\d-\d\d$/.test(d)&&dayId(new Date(noon(d)))===d&&okWeight(num(x.w,999),u(x.u)))out.weights[d]={w:num(x.w,999),u:u(x.u)};
  const m=o.me?.main;if(isObj(m)&&num(m.h,999)&&num(m.w,9999)&&num(m.y,9999)&&Object.hasOwn(SEX,String(m.sex)))out.me.main={h:num(m.h,250),w:num(m.w,999),u:u(m.u),y:num(m.y,9999),sex:m.sex};
  for(const[k,x]of ents(o.plans)){const q=plan(x);if(q&&str(x.n,60)&&okId(str(x.p,80)))out.plans[k]={n:str(x.n,60),p:str(x.p,80),list:q.list.map(({ex,sets})=>({ex,sets})),areas:q.areas,bench:q.bench||'',pairs:q.pairs||[],...matBits(q),at:num(x.at,1e15),used:num(x.used,1e15)}}
  for(const[k,x]of ents(o.notes)){const l=Object.entries(x).filter(([p,t])=>okId(p)&&typeof t==='string'&&t.trim()).map(([p,t])=>[p,t.trim().slice(0,120)]);if(l.length)out.notes[k]=Object.fromEntries(l)}
  for(const[k,r]of ents(o.stretches)){const l=okStretches(r.list);if(l.length&&num(r.at,1e15))out.stretches[k]={at:num(r.at,1e15),end:num(r.end,1e15),what:str(r.what,24)||'Whole body',list:l,t:Math.round(num(r.t,36e3))||stSecs(l),...(okId(str(r.s,80))?{s:str(r.s,80)}:{})}}
  for(const[k,f]of ents(o.favourites))out.favourites[k]={at:num(f.at,1e15)};
  for(const[k,w]of ents(o.workouts))if(num(w.at,1e15))out.workouts[k]={p:okId(str(w.p,80))?str(w.p,80):'',n:str(w.n,24),at:num(w.at,1e15),end:num(w.end,1e15),...(Object.hasOwn(EFFORT,String(w.effort))?{effort:w.effort}:{}),...(num(w.cal,99999)?{cal:Math.round(num(w.cal,99999))}:{}),...(plan(w.plan)?{plan:plan(w.plan)}:{}),...(w.nowu?{nowu:1}:{}),...([...RESTS,...MATREST].includes(w.rest)?{rest:w.rest}:{})};
  for(const[d,l]of Object.entries(isObj(o.days)?o.days:{})){if(!/^\d{4}-\d\d-\d\d$/.test(d))continue;const sets={};for(const[k,s]of ents(l))if(okId(String(s.ex)))sets[k]={p:okId(str(s.p,80))?str(s.p,80):'',ex:String(s.ex),n:str(s.n,60),w:num(s.w,9999),r:Math.round(num(s.r,9999)),u:u(s.u),t:num(s.t,1e15),...(okId(str(s.s,80))?{s:str(s.s,80)}:{}),...(num(s.lt,3600)?{lt:Math.round(num(s.lt,3600))}:{}),...(s.wu?{wu:1}:{}),...(s.f?{f:1}:{}),...(s.f&&[0,1,2,3,4].includes(s.m)?{m:s.m}:{})};if(Object.keys(sets).length)out.days[d]=sets}
  // A workout still going when the backup was made ends at its last set.
  for(const[k,w]of Object.entries(out.workouts))if(!w.end){const t=Object.values(out.days).flatMap(d=>Object.values(d)).filter(s=>s.s===k&&!s.wu).map(s=>s.t);if(t.length)w.end=Math.max(w.at+1,...t);else delete out.workouts[k]}
  out.saved=Math.min(Date.now(),Date.parse(o.saved)||0);return out}
const count=b=>Object.values(b.days).reduce((a,d)=>a+Object.keys(d).length,0);
// Adds the backup to what is on the phone. Where both have the same item, the backup wins.
// A place set up again on this phone has a new id, so places are also matched by name.
function samePlaces(b){
  for(const[id,c]of Object.entries(b.collections)){
    const mine=!db.collections[id]&&places().find(p=>p.name.toLowerCase()===c.name.toLowerCase()&&!b.collections[p.id]);if(!mine)continue;
    delete b.collections[id];b.collections[mine.id]={...c,items:[...new Set([...c.items,...mine.items])]};
    for(const d in b.days)for(const s of Object.values(b.days[d]))if(s.p===id)s.p=mine.id;
    for(const w of Object.values(b.workouts))if(w.p===id)w.p=mine.id;
    for(const o of Object.values(b.plans))if(o.p===id)o.p=mine.id;
    for(const o of Object.values(b.notes))if(o[id]){o[mine.id]=o[id];delete o[id]}
    if(b.prefs.main?.place===id)b.prefs.main.place=mine.id;
  }}
function restore(b){samePlaces(b);
  // Your details keep the weight on this phone if it was weighed after the backup's last one.
  const newest=o=>Object.keys(o).sort().at(-1)||'';if(b.me.main&&db.me.main&&newest(db.weights)>newest(b.weights))Object.assign(b.me.main,{w:db.me.main.w,u:db.me.main.u});
  if(cur())delete b.workouts[cur().id];for(const id in b.workouts)if(db.workouts[id]?.end>=b.workouts[id].end)b.workouts[id]={...b.workouts[id],...db.workouts[id]};for(const id in b.collections){const c=b.collections[id],was=db.collections[id];c.kit||=was?.kit||null;if(was?.gaps)c.gaps={...was.gaps,...c.gaps};if(was?.keep)c.keep||=was.keep}const sw=b.prefs.main?.swaps;if(sw)b.prefs.main.swaps={...sw,...db.prefs.main?.swaps};if(b.saved)(b.prefs.main??={}).backup=Math.max(b.saved,db.prefs.main?.backup||0);for(const l of LISTS)for(const id in b[l])db[l][id]=l==='prefs'||l==='notes'?{...db[l][id],...b[l][id]}:b[l][id];for(const d in b.days)db.days[d]={...db.days[d],...b.days[d]};LAST=GROUPS=null;writeAll()}
// Remembers everything as it is now. Calling the result puts it back.
function snapshot(){const before=structuredClone(db);return()=>{for(const d in db.days)if(!before.days[d])write('day.'+d,null);db=before;LAST=GROUPS=null;writeAll()}}
function writeAll(){let bad=false;for(const l of LISTS){write(l,db[l]);bad||=saveFailed}for(const d in db.days){write('day.'+d,db.days[d]);bad||=saveFailed}saveFailed=bad}

/* ---------- sheets ---------- */
// The weights one machine has. The boxes hold what was typed; gapRead turns it into a setting, or null if it isn't one yet.
const gapRead=s=>{const n=t=>firstNumber(String(t))||0;return readGap({min:n(s.min),gap:n(s.gap),bands:s.bands.map(b=>({from:n(b.from),gap:n(b.gap)})),u:unit()})};
function gapSheet(s,end){
  const box=(id,v,l)=>`<input class="txt" id="${id}" inputmode="decimal" autocomplete="off" aria-label="${l}" value="${esc(v)}">`;
  return `<h2>${esc(ex(s.id).name)} weights</h2><p class="soft small">For ${esc(places().find(c=>c.id===s.p)?.name)} only. Other places keep their own.</p><h3>Gap between weights</h3><div class="opt">${[1,2,2.5,5,10].map(n=>`<button data-a="gapis" data-n="${n}" id="gc-${n}" aria-pressed="${firstNumber(s.gap)===n}">${n} ${unit()}</button>`).join('')}</div>
  <div class="gf"><label>Or type the gap${box('gx-gap',s.gap,'Gap in '+unit())}</label><label>Lightest weight${box('gx-min',s.min,'Lightest weight in '+unit())}</label></div>
  ${s.bands.map((b,i)=>`<div class="gb"><span>From</span>${box('gx-from-'+i,b.from,'Change '+(i+1)+', from this weight in '+unit())}<span>${unit()}, every</span>${box('gx-every-'+i,b.gap,'Change '+(i+1)+', gap in '+unit())}<span>${unit()}</span><button data-a="dropband" data-n="${i}" id="gd-${i}" aria-label="Remove change ${i+1}">×</button></div>`).join('')}
  ${s.bands.length<3?'<button class="lnk" data-a="addband" id="addband">Gap changes higher up? Add it</button>':''}<div class="gprev" id="gprev" role="status">${gapPreview(s)}</div>${end}`}
function gapPreview(s){
  const m=gapRead(s);if(!m)return `<p>${!(firstNumber(s.gap)&&firstNumber(s.min))?'Type a gap and a lightest weight.':s.bands.length?'Fill in both boxes for each change, starting above the lightest weight.':'Those numbers are too big or too small.'}</p>`;
  const l=stackOf(m),w=near(l,s.at||l[0]),i=Math.max(0,Math.min(l.indexOf(w)-1,l.length-3)),turn=m.bands.length?l.indexOf(Math.max(...m.bands.map(b=>b.from))):-1;
  return `<p class="small soft">Your next choices</p><p class="big">${l.slice(i,i+3).map(k=>`<span>${k} ${unit()}</span>`).join(' ')}</p><p class="small soft">All of them: ${turn>6?l.slice(0,3).join(', ')+' … '+l.slice(turn-2,turn+3).join(', '):l.slice(0,9).join(', ')}${l.length>9?' and so on':''}.</p>${s.last&&!l.includes(s.last)?`<p class="small err" id="gapoff">Your last set was ${s.last} ${unit()}, which isn’t on this list. Check the lightest weight.</p>`:''}`}
const typedGap=s=>JSON.stringify([s.gap,s.min,s.bands]);
// Picking or typing a gap also moves the lightest weight, until that has been set by hand.
function setGap(s,t){s.gap=t;const n=firstNumber(t);if(n>=.1&&!s.touched)s.min=String(startOf(n,s.last))}
function sheet(){
  const d=$('dlg'),s=S.sheet;if(!s){if(d.open)d.close();return}
  const f=document.activeElement?.id,y=d.scrollTop,end=(go,id,a=id,extra='')=>`<div class="end">${extra}<button class="fill" data-a="close" id="x">Cancel</button><button class="go" data-a="${a}" id="${id}">${go}</button></div>`;let h='';
  if(s.t==='rename')h=`<h2>Rename ${esc(here().name)}</h2><label class="small" for="rname">Name</label><input class="txt" id="rname" maxlength="24" autocomplete="off" value="${esc(s.name)}">${end('Save','saverename')}`;
  if(s.t==='savew')h=`<h2>${s.sid?'Rename this workout':'Save this workout'}</h2><label class="small" for="rname">Name</label><input class="txt" id="rname" maxlength="32" autocomplete="off" value="${esc(s.name)}">${s.sid?'':'<p class="small soft" style="margin-top:10px">It keeps the exercises and sets. Weights are worked out from your last workout each time.</p>'}${end('Save','savesaved')}`;
  if(s.t==='note')h=`<h2>${esc(nameOf(s.id))}</h2><label class="small" for="notein">Your note at ${esc(placeName({p:s.p}))}</label><textarea class="txt" id="notein" maxlength="120" rows="3" placeholder="For example: seat on 4, handles forward">${esc(s.name)}</textarea>${end('Save','savenote')}`;
  if(s.t==='ex')h=`<h2>Edit exercise</h2><label class="small" for="ename">Name</label><input class="txt" id="ename" maxlength="60" autocomplete="off" value="${esc(s.name)}">${s.own?`<h3>Body part</h3><div class="opt">${PARTS.map(p=>`<button data-a="setpart" data-p="${p}" id="sp-${p.replace(' ','-')}" aria-pressed="${s.part===p}">${p}</button>`).join('')}</div><h3>Weights it uses</h3><div class="opt">${Object.entries(WK).map(([k,n])=>`<button data-a="uses" data-k="${k}" id="us-${k}" aria-pressed="${s.kit===k}">${n}</button>`).join('')}</div>`:''}<h3>Picture</h3><div class="pics">${Object.keys(P).filter(k=>!/^(pi|st)-/.test(k)).map(k=>`<button data-a="setpic" data-k="${k}" id="pc-${k}" aria-label="${k.replaceAll('-',' ')}" aria-pressed="${s.pic===k}">${pic(k)}</button>`).join('')}</div>${end('Save','saveex')}`;
  if(s.t==='restore'){const k=l=>Object.keys(s.b[l]).length,has=[plural(count(s.b),'set')+' over '+plural(k('days'),'day'),plural(k('collections'),'place'),k('weights')&&plural(k('weights'),'body weight'),k('plans')&&plural(k('plans'),'saved workout'),k('stretches')&&plural(k('stretches'),'stretching session'),k('notes')&&'your notes'].filter(Boolean);
    h=`<h2>Restore this backup?</h2><p>It has ${listOf(has)}. They will be added to what is already on this phone. Where both have the same thing, the backup’s version is used.</p>${end('Restore','restore')}`}
  if(s.t==='add'){const[c]=Object.values(s.b.collections),had=places().some(p=>p.name.toLowerCase()===c.name.toLowerCase());h=`<h2>${had?'Update':'Add'} this place?</h2><p><b>${esc(c.name)}</b>, with ${plural(c.items.length,'exercise')}.</p><p class="soft" style="margin-top:8px">${had?'You already have this place, so any exercises it is missing will be added to it.':'It will be added next to your other places.'} Your saved sets stay as they are.</p>${end(had?'Update':'Add','addplace')}`}
  if(s.t==='set')h=`<h2>${esc(ex(s.set.ex)?.name||s.set.n)}</h2><p class="soft">${esc(dayName(s.d))}, ${esc(new Date(s.set.t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}</p>${steppers(s.v,holds(s.set.ex))}${warmTick(s.wu)}${end('Save','saveset','saveset','<button class="fill" data-a="delset" id="delset">Delete</button>')}`;
  if(s.t==='other')h=`<h2>${esc(ex(s.id).name)}</h2>${noteOf(s.id)?`<p class="nt">${esc(noteOf(s.id))}</p>`:''}${owned(s.id)?`<p class="small soft" style="margin-bottom:6px">Weights you have here</p><div class="opt">${owned(s.id).map(w=>`<button data-a="setw" data-n="${w}" id="sw${w}" aria-pressed="${s.v.w===w}">${w?w+' '+unit():'No weight'}</button>`).join('')}</div>`:''}${steppers(s.v,holds(s.id))}${canGap(s.id,here())?`<button class="fill wide" style="margin-top:8px" data-a="gaps" data-id="${esc(s.id)}" data-p="${esc(here().id)}" id="gapsheet">Change the gaps between weights</button>`:''}${warmTick(s.wu)}${end('Log set','logother')}`;
  if(s.t==='delw'){const g=group(s.id);if(!g){S.sheet=null;return sheet()}h=`<h2>Delete this workout?</h2><p><b>${[g.live?'Today':dayTitle(g.d),esc(placeName(g))].filter(Boolean).join(', ')}</b><br>${plural(g.sets.length,'set')} of ${plural(uniq(g.sets.map(q=>q.ex)).length,'exercise')}${endRecord(s.id)?', and its stretches':''}</p><p class="soft" style="margin-top:8px">${g.live?'This is the workout you’re doing now, so it will end. ':''}It comes off your totals, bests and awards too.</p>${end('Delete','delworkout')}`}
  if(s.t==='gaps')h=gapSheet(s,end('Save','savegaps'));
  d.innerHTML='<div class="sh">'+h+'</div>';if(!d.open)d.showModal();d.scrollTop=y;fillPics();if(f&&$(f)&&d.contains($(f)))$(f).focus({preventScroll:true})}

/* ---------- render ---------- */
let shownDay;
const view=()=>{
  if(route()!=='me')S.me=S.meTried=null;// typed details that were not saved
  const r=route(),c=here(),[a,b]=[r.split('/')[0],r.slice(r.indexOf('/')+1)];
  if(r==='history')return history_();if(a==='awards')return r==='awards'?awardsPage():awardsIn(b);if(r==='progress')return progress();if(a==='lift'&&(ex(b)||last(b)))return lift(b);if(a==='month'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(b))return recap(b);if(r==='settings')return settings();if(r==='me')return details();if(r==='reset')return resetPage();if(r==='earned'&&group(S.earned))return earnedPage(S.earned);if(r==='new')return naming();
  if(a==='w'&&(group(b)||own(all('workouts'),b)||/^\d{4}-\d\d-\d\d~[\w-]*$/.test(b)))return workout(group(b)||{id:b,p:b.split('~')[1],d:b.includes('~')?b.split('~')[0]:dayId(new Date(all('workouts')[b].at)),mins:null,sets:[]});
  if(a==='ex'&&(ex(b)||last(b)))return exercise(b);
  if(r==='workout'&&cur())return workout(group(cur().id)||{...cur(),live:true,sets:[]});
  if(c&&r==='place')return place(c);if(c&&a==='find'&&ex(b)&&(isNew(b)&&roomOf(c).some(x=>x.id===b)||S.find?.id===b))return findPage(b);if(c&&a==='fail'&&ex(b))return failPage(b);if(r==='failed'&&S.failed)return failedPage();if(a==='shop'){const at=places().find(c=>c.id===b);if(at?.kit)return shopPage(at)}
  if(!cur()&&c&&a==='mat')return matPage(r);if(a==='stretch'&&stOf(b))return stretchPage(b);if(!cur()&&a==='stswap'){const[f,i]=b.split('/');if(swapList(f)?.includes(i))return stSwapPage(f,i)}
  if(a==='did'&&own(all('stretches'),b))return sessionPage({id:b,...all('stretches')[b]});
  if(c&&!cur()&&S.plan?.p===c.id){if(r==='plan')return planAsk(c);if(r==='plan/list'&&S.plan.list)return planList(c)}
  if(r==='next'&&going()?.left.length)return nextPage(going());
  if(c&&r==='add'&&going()?.list.length&&going().left.length<2)return addPage(going(),c);
  if(c&&a==='swap'&&planOpen()?.list.some(q=>q.ex===b))return swapPage(b,planOpen(),c);
  if(c&&a==='place'&&D?.id!==c.id)D=draft(c);
  if(D&&(r==='new/kit'||c&&r==='place/kit')){D.kit||=newKit();return equipment()}
  if(D&&(r==='new/items'||c&&r==='place/items'))return chooser();
  if(r){history.replaceState(history.state,'','#');if(depth())queueMicrotask(()=>leave())}return home()};
function render(){
  if(leaving)return;useTheme(all('prefs').main?.theme);autoEnd();chosenRest=restPref();setUp=matOn()?20:120;
  keepDraft();dirty=false;shownDay=dayId();const strip=document.querySelector('.parts')?.scrollLeft,f=document.activeElement?.id;
  $('app').innerHTML=view();const h=route(),tabs=['','history','awards','progress','settings'].includes(h)&&!!(h||here()||days().length);
  document.body.className=h||!here()?(tabs?'':/^(next|swap|add)/.test(h)?'page bare':'page'):'log';document.querySelector('.tabs').hidden=!tabs;
  for(const t of['home','history','awards','progress','settings'])$('t-'+t).toggleAttribute('aria-current',t===(h||'home'));
  const parts=document.querySelector('.parts');if(parts&&strip!=null)parts.scrollLeft=strip;
  animate();fillPics();if($('fclock'))findTick();if($('flclock'))failTick();
  if(f&&$(f)&&$('app').contains($(f)))$(f).focus({preventScroll:true});tick()}
const idle=()=>!down&&document.activeElement?.tagName!=='INPUT';
function soft(){dirty=true;if(idle())render()}
function tick(){
  if(shownDay!==dayId()||autoEnd())dirty=true;
  if(dirty&&idle()&&!leaving)return render();
  drawRest();const w=cur(),m=$('mins'),pl=m&&going();
  if(m&&w){const n=Math.floor((($('done')?endOf(w):Date.now())-w.at)/6e4);m.textContent=$('done')||$('cancel')?minsOf(n):(n<1?'Just started':n+' min')+(pl?.left.length?`, about ${minsFor({list:pl.left.map(q=>({ex:q.ex,sets:q.sets-q.done})),pairs:pl.pairs})} min to go`:'')}
  const k=$('cal');if(k&&w)k.textContent=calText(kcal(Math.floor((endOf(w)-w.at)/6e4),w.effort||'normal',new Date(w.at).getFullYear()))||'Too short to estimate yet';}
function toast(m,u,label='Undo',more=''){undo=u;$('toast').innerHTML=`<span>${esc(m)}${more?'<br>'+esc(more):''}</span>${u?`<button data-a="undo">${label}</button>`:'<span style="min-height:44px"></span>'}`;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,6000)}
const vals=()=>S.sheet.v;
const parse=(k,t)=>{const n=parseFloat(t.replace(',','.'));return isFinite(n)&&n>=0?Math.min(9999,k==='w'?Math.round(n*100)/100:Math.round(n)):null};

function addSet(e,r,w,wu){const now=cur();if(!now){S.pick=null;render();return toast('That workout had already finished, so this set was not logged. Start a new one first.')}const on=setNow(),timed=!wu&&on?.end&&on.id===e,timedWu=wu&&on?.end&&on.id===e,t=timed?on.end:Date.now(),x=ex(e),d=dayId(new Date(t)),id=uid();putSet(d,id,{p:now.p,s:now.id,ex:e,n:x.name,w,r,u:unit(),t,...(timed?{lt:Math.min(3600,Math.max(1,Math.round((t-on.at)/1000)))}:{}),...(wu?{wu:1}:{})});S.pick=null;if(!wu||timedWu)setSaved(e);
  if(wu){render();return toast('Warm-up, '+fmt({ex:e,w,r,u:unit()}),()=>putSet(d,id,null))}
  const n=adjust(id,e);if(n?.done&&canBeBusy(here()))go('next');else{render();if(n?.done)scrollTo(0,0);else $('b-'+e)?.focus({preventScroll:true})}
  toast(x.name+', '+fmt({ex:e,w,r,u:unit()}),()=>{if(now.plan)setPlan(now.id,now.plan);changeSet(d,id,null);if(route()==='next')leave(1)},'Undo',n?.told);if(!H)celebrate(d,id);return{d,id}}
// Reads weights as people type them: "1, 4.5 10 and 15kg", "2x10kg" (a pair of tens), "4,5" (four and a half).
const readWeights=t=>t.replace(/\d+\s*[x×]\s*(?=\d)/gi,'').replace(/(kg|lbs?)\s*[x×]\s*\d+/gi,'$1').split(/\s+/).map(w=>w.replace(/^(\d+),5(?=\D*$)/,'$1.5')).join(' ').split(/[^\d.]+/).map(Number).filter(v=>v>0&&v<=999);
// Adds what was typed for one kind of weight. False when none of it could be read.
function addKit(k,d=D){const l=d.kit.w[k]||[],t=(d.typed[k]||'').trim(),found=readWeights(t);d.hint=t&&!found.length?k:'';if(d.hint)return false;for(const n of found)if(!l.some(x=>conv(...x)===n))l.push([n,unit()]);if(l.length)d.kit.w[k]=l.sort((a,b)=>conv(...a)-conv(...b));d.typed[k]='';if(d.open===k&&found.length)d.open='';return true}
const addTyped=d=>{for(const k in WK)if(d.kit)addKit(k,d)};

/* ---------- a link that adds a place ----------
   #add= followed by a backup file as base64url. Phones never send what follows # to the server. */
function readLink(){
  const r=route();if(!r.startsWith('add='))return false;
  history.replaceState(history.state,'','#');D=null;S.pick=null;
  try{
    const b=readBackup(new TextDecoder().decode(Uint8Array.from(atob(r.slice(4).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)))),[id]=Object.keys(b.collections);if(!id)throw Error('empty');
    // Only the place and exercises this phone doesn't know. A link never brings sets or settings.
    const c=b.collections[id],own=Object.fromEntries(Object.entries(b.exercises).filter(([i])=>!libOf(i)&&!all('exercises')[i]&&c.items.includes(i)));
    c.items=uniq(c.items).filter(i=>libOf(i)||own[i]||all('exercises')[i]);if(c.gaps)c.gaps=Object.fromEntries(Object.entries(c.gaps).filter(([i])=>c.items.includes(i)));b.exercises=own;b.collections={[id]:c};b.days={};b.workouts={};b.favourites={};b.me={};b.weights={};b.plans={};b.notes={};b.starts={};b.prefs={};b.saved=0;S.sheet={t:'add',b}
  }catch{S.sheet=null;toast('That link doesn’t hold a place for this app')}
  show();sheet();return true}

function begin(c,plan){
  for(const[k,w]of Object.entries(all('workouts')))if(w.end&&!group(k)){dropWarm(warmOf({id:k,d:dayId(new Date(w.at)),sets:[{d:dayId(new Date(w.end))}]}));putWorkout(k,null)}// workouts whose sets were all deleted
  S.pick=S.saved=null;S.part=undefined;$('toast').hidden=true;setPref({place:c.id});putWorkout(uid(),{p:c.id,n:c.name,at:Date.now(),end:0,...(plan?{plan}:{})})}

function saveBackup(){
  const url=URL.createObjectURL(new Blob([backupText()],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='workout-log-backup-'+dayId()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  setPref({backup:Date.now()})}

/* ---------- holding ----------
   The screen for a timed hold. It goes by the clock, so it stays right if the phone was locked for a moment. A hold is
   logged by itself when its time is up, so there is no need to reach for the phone.
   H: {id, r: seconds to hold, w, sides, side, at: when this part began, on: ready, go or done, first: the first side's time, set: where it was logged}. */
let H=null,holdT,awake=null;
// Chrome lets the screen lock go when the app is out of sight, so this is asked again on the way back.
const stayOn=()=>{navigator.wakeLock?.request('screen').then(l=>{if(H||G||timing()){awake?.release().catch(()=>{});awake=l}else l.release()},()=>{})};
// A hold going on is kept for this tab, so it carries on if Android reloads the app. Once logged there is nothing to keep.
function keepHold(){try{if(H&&H.on!=='done'){const{key,...o}=H;sessionStorage.setItem(PRE+'hold',JSON.stringify(o))}else sessionStorage.removeItem(PRE+'hold')}catch{}}
function findHold(){let o=null;try{o=JSON.parse(sessionStorage.getItem(PRE+'hold'))}catch{}
  if(isObj(o)&&cur()&&ex(o.id)&&holds(o.id)&&Date.now()-o.at<(READY+o.r*o.sides)*1000+3e5)openHold(o);else keepHold()}
const READY=5,held=()=>Math.floor((Date.now()-H.at)/1000);
function startHold(id,r,w){
  if(!cur())return addSet(id,r,w);// says the workout has finished
  S.pick=null;openHold({id,r,w,sides:oneSide(id)?2:1,side:1,at:Date.now(),on:'ready'})}
function openHold(o){
  const{id}=H=o;stayOn();keepHold();
  $('hold')?.remove();const el=document.createElement('dialog');el.id='hold';el.setAttribute('aria-label','Hold timer');el.addEventListener('cancel',e=>{e.preventDefault();A.holdx()});el.addEventListener('close',()=>{if(H)closeHold()});document.body.append(el);
  el.innerHTML=`<div class="hs"><header><h2>${esc(nameOf(id))}</h2><button data-a="holdx" id="holdx">Cancel</button></header><div class="hart"><svg viewBox="0 0 100 100" aria-hidden="true">${drawMove(slug(id),1)}</svg></div>
  <div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90"/><circle id="hring" cx="100" cy="100" r="90" pathLength="100"/></svg><p><b id="hnum"></b><span id="hsub"></span></p></div><p id="hsay" role="status"></p><div class="hb" id="hb"></div></div>`;
  el.showModal();clearInterval(holdT);holdT=setInterval(drawHold,100);drawHold()}
function closeHold(){clearInterval(holdT);const set=H?.set;H=null;keepHold();awake?.release().catch(()=>{});awake=null;$('hold')?.remove();render();if(set)celebrate(set.d,set.id)}
// Moves on when a part is over: ready to holding, holding to the other side or to done.
function nextPart(got){movePart(got);keepHold()}
function movePart(got){
  if(H.on==='ready')return Object.assign(H,{on:'go',at:H.at+READY*1000});
  const end=H.at+got*1000;if(H.side<H.sides)return Object.assign(H,{on:'ready',side:2,first:got,r:got,at:end});
  Object.assign(H,{on:'done',at:end,got:Math.min(got,H.first??got)});H.set=addSet(H.id,H.got,H.w);if(!H.set)closeHold()}
function drawHold(){
  if(!H)return;while(H&&(H.on==='ready'&&held()>=READY||H.on==='go'&&held()>=H.r))nextPart(H.r);if(!H)return;
  const n=held(),s=(Date.now()-H.at)/1000,{on,r}=H,extra=on==='done'&&H.sides<2&&n>=5;if(on==='done'&&n>300)return closeHold();
  const text=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t},which=H.sides<2?'':H.side<2?'First side':'Second side',el=$('hold');
  el.className='is-'+on;text('hnum',on==='ready'?String(READY-n):on==='go'?clock(r-n):H.sides<2?'+'+clock(n):'Done');text('hsub',on==='ready'?'':on==='go'?'of '+secs(r):H.sides<2?'extra':'');
  text('hsay',on==='ready'?H.side>1?'Swap sides':which?which+'. Get into position':'Get into position':on==='go'?which||'Hold':`${fmt({ex:H.id,w:H.w,r:H.got,u:unit()})} logged${H.sides>1?', each side':''}`);
  $('hring').style.strokeDasharray=`${on==='ready'?0:on==='go'?Math.max(.01,100-s/r*100):100} 200`;
  const key=on+H.side+extra;if(H.key!==key){H.key=key;$('hb').innerHTML=on==='ready'?`<button class="go" data-a="holdgo" id="holdgo">Start now</button>${H.side<2?`<button class="quiet" data-a="holdlog" id="holdlog">I’ve already done it, log ${secs(r)}</button>`:''}`:on==='go'?'<button class="fill" data-a="holdstop" id="holdstop">Stop</button>':`<button class="go" data-a="holdok" id="holdok">Done</button>${extra?'<button class="fill" data-a="holdmore" id="holdmore"></button>':''}`}
  if(extra)text('holdmore',`I kept going, log ${secs(H.got+n)}`)}

const A={...MAT_ACTS,...SHOP_ACTS,...FIND_ACTS,...FAIL_ACTS,
 month(b){if(!b.m)return;S.allBests=0;swap('month/'+b.m)},
 allbests(){S.allBests=!S.allBests;render()},
 seerecap(b){setPref({recap:b.m});go('month/'+b.m)},
 norecap(b){setPref({recap:b.m});render();toast('It’s on Progress whenever you want it')},
 momentok(){noMoment()},
 earneddone(){scrolls[0]=0;leave()},
 awtab(b){S.awtab=b.k;render()},
 howpts(){S.howPts=!S.howPts;render()},
 badgepart(b){S.bpart=b.k;render()},
 swapch(b){swapCh(b.k,+b.i);render()},
 holdgo(){H.at=Date.now()-READY*1000;drawHold()},
 holdlog(){const{id,r,w}=H;closeHold();addSet(id,r,w)},
 // Stopped early: the time held counts, unless it was too short to be a set.
 holdstop(){const n=held();if(n<5){closeHold();return toast('That was under 5 seconds, so it wasn’t logged')}nextPart(n);if(H?.on==='done')closeHold();else drawHold()},
 holdok(){closeHold()},
 holdmore(){const{d,id}=H.set,r=H.got+held(),s=setsOf(d)[id];if(s)changeSet(d,id,{...s,r,t:Date.now()});closeHold();toast(nameOf(s.ex)+', '+fmt({...s,r}))},
 holdx(){const done=H?.on==='done';closeHold();if(!done)toast('Hold cancelled')},
 backup(){saveBackup();render();toast('Backup file sent to your Downloads')},
 keepcopy(){saveBackup();S.kept=1;render()},
 erase(){if(leaving)return;eraseAll();leave()},
 choose(){$('file').value='';$('file').click()},
 restore(){const b=S.sheet.b,back=snapshot();restore(b);S.erased=0;A.close();toast('Restored '+plural(count(b),'set'),back)},
 addplace(){
  const{b}=S.sheet,back=snapshot(),[[id,c]]=Object.entries(b.collections),mine=all('collections')[id]?{id,...all('collections')[id]}:places().find(p=>p.name.toLowerCase()===c.name.toLowerCase()),to=mine?.id||id;
  Object.assign(db.exercises,b.exercises);db.collections[to]=mine?{...all('collections')[to],items:uniq([...mine.items,...c.items]),...(mine.gaps||c.gaps?{gaps:{...c.gaps,...mine.gaps}}:{})}:{...c,at:Date.now(),seen:NEWEST};db.prefs.main={...db.prefs.main,place:to};writeAll();
  S.part=null;A.close();toast((mine?'Updated ':'Added ')+c.name,back)},

 warm(b){addSet(b.ex,+b.r,+b.w,1)},
 unwarm(b){putSet(b.d,b.id,null);render()},
 nowarm(){const{id,...o}=cur();putWorkout(id,{...o,nowu:1});render()},
 setwu(){S.sheet.wu=!S.sheet.wu;sheet()},
 opensaved(b){openSaved(b.id);S.pairing=null;go('plan/list')},
 startsaved(b){if(cur())return;openSaved(b.id);const p=S.plan;put('plans',b.id,{...all('plans')[b.id],used:Date.now()});begin(here(),{title:p.title,...(pairsIn(p).length?{pairs:pairsIn(p)}:{}),areas:p.areas,limit:0,...(p.bench?{bench:p.bench}:{}),fail:failPick(p),...matBits(p),list:p.list,start:p.list,swaps:[],log:[]});S.plan=null;show()},
 keepplan(){const p=S.plan;S.sheet={t:'savew',name:nameFor(p),o:{p:p.p,areas:p.areas,bench:p.bench||'',pairs:pairsIn(p),...matBits(p),list:p.list.map(({ex,sets})=>({ex,sets}))}};sheet();$('rname').select()},
 keepdone(b){const g=group(b.id),p=own(all('workouts'),b.id)?.plan;S.sheet={t:'savew',name:nameFor(p||{},g.at),o:{p:g.p,areas:p?.areas||[],bench:p?.bench||'',pairs:p?.pairs||[],...matBits(p),list:uniq(g.sets.map(s=>s.ex)).filter(ex).map(e=>({ex:e,sets:doneOf(g.sets,e)}))}};sheet();$('rname').select()},
 savesaved(){const{name,o,sid}=S.sheet,n=name.trim();if(!n)return $('rname').focus();const id=sid||uid();put('plans',id,{...(sid?all('plans')[sid]:{...o,at:Date.now(),used:Date.now()}),n});if(S.plan&&route()==='plan/list')Object.assign(S.plan,{sid:id,title:n,...(sid?{}:{was:shapeOf(S.plan)})});A.close();toast(sid?'Renamed':n+' saved. It’s on your start screen.')},
 renamesaved(){S.sheet={t:'savew',sid:S.plan.sid,name:S.plan.title};sheet();$('rname').select()},
 updsaved(){const p=S.plan;put('plans',p.sid,{...all('plans')[p.sid],pairs:pairsIn(p),...matBits(p),list:p.list.map(({ex,sets})=>({ex,sets}))});p.was=shapeOf(p);render();toast('Changes saved')},
 dropsaved(){const{sid}=S.plan,o=all('plans')[sid];put('plans',sid,null);leave();toast(o.n+' deleted',()=>put('plans',sid,o))},
 goal(){S.goal=!S.goal;render()},
 setgoal(b){setPref({goal:+b.n});S.goal=0;render()},
 pairing(){S.pairing=S.pairing?null:[];render()},
 pickpair(b){const l=S.pairing;l.includes(b.id)?l.splice(l.indexOf(b.id),1):l.push(b.id);if(l.length===2)return A.pairthese({l:l.join()});render()},
 pairthese(b){const old=S.plan;S.plan=pairUp(old,...b.l.split(','));S.pairing=null;render();toast('Paired as a superset',()=>{S.plan=old})},
 supersets(){const p=S.plan,on=!ssOn(p),f=!!all('prefs').main?.ssf;if(on&&!goodPair(p))return;setPref({ss:on?1:0});S.plan=on?pairAll({...p,free:f}):unpairAll(p);render()},
 freeonly(){const p=S.plan,free=!p.free;setPref({ssf:free?1:0});S.plan=pairAll({...unpairAll(p),free});render()},
 unpair(b){S.plan={...S.plan,pairs:S.plan.pairs.filter(p=>!p.includes(b.id))};render()},
 note(b){S.sheet={t:'note',id:b.id,p:b.p,name:noteOf(b.id,b.p)};sheet();$('notein').focus()},
 savenote(){const{id,p,name}=S.sheet,o={...all('notes')[id]},n=name.trim();if(n)o[p]=n;else delete o[p];put('notes',id,Object.keys(o).length?o:null);A.close()},

 go(b){go(b.v)},
 back(){leave(1)},
 nav(b){S.pick=S.mus=S.seeAs=S.wadd=S.wday=null;S.week=S.wlist=0;S.more=S.moreCh=S.moreEx=0;if(route()===b.v)show();else if(!b.v)leave();else if(route())swap(b.v);else go(b.v)},
 undo(){const u=undo;undo=null;noMoment();$('toast').hidden=true;u?.();render()},
 more(){S.more=(S.more||30)+30;render()},
 week(b){S.week=Math.max(0,(S.week||0)+Number(b.n));S.wday=null;render()},
 wday(b){S.wday=b.d;render()},
 addw(){const z=weighIns().at(-1),m=all('me').main;S.wadd={v:String(z?.w??(m?conv(m.w,m.u):''))};render();$('bwin').focus();$('bwin').select()},
 savew(){const t=$('bwin').value,n=Math.round(parseFloat(t.replace(',','.'))*10)/10;if(!okWeight(n,unit())){S.wadd={v:t,bad:1};render();return $('bwin').focus()}
  const d=dayId(),m=all('me').main;keepCalories();put('weights',d,{w:n,u:unit()});if(m){put('me','main',{...m,w:n,u:unit()});keepCalories();S.me=null}S.wadd=null;render();toast('Weight saved')},
 // Deleting the newest one puts the one before it back in Your details, if that is where the weight there came from.
 dropw(b){
  const old=all('weights')[b.d],m=all('me').main,last=Object.keys(all('weights')).sort().at(-1)===b.d;keepCalories();put('weights',b.d,null);
  const now=Object.keys(all('weights')).sort().at(-1),swap=last&&now&&m&&m.w===old.w&&m.u===old.u;if(swap)put('me','main',{...m,...all('weights')[now]});
  render();toast('Entry deleted',()=>{put('weights',b.d,old);if(swap)put('me','main',m)})},
 wlist(){S.wlist=!S.wlist;render()},
 wspan(b){S.wspan=+b.n;render()},
 atplace(b){setPref({place:b.id});S.opt='';render()},
 optchip(b){S.opt=S.opt===b.k?'':b.k;render()},
 tochal(){S.awtab='challenges';A.nav({v:'awards'})},
 mins(b){setPref({mins:+b.n});S.opt='';if(S.plan?.rec&&route()==='plan/list')S.plan=pickFor(here(),S.plan.rec.shown.slice(0,-1));render()},
 openrec(b){const c=places().find(c=>c.id===b.id);S.saved=null;setPref({place:c.id});S.pairing=null;S.plan=pickFor(c);go('plan/list')},
 startrec(b){if(cur())return;const c=places().find(c=>c.id===b.id);setPref({place:c.id});const p=pickFor(c);begin(c,{...(pairsIn(p).length?{pairs:pairsIn(p)}:{}),areas:p.areas,limit:p.limit,...(p.bench?{bench:p.bench}:{}),fail:failPick(p),...matBits(p),list:p.list,start:p.list,swaps:[],log:[]});S.plan=null;show()},
 otherrec(){const c=here(),p=pickFor(c,S.plan.rec.shown)||pickFor(c);if(p.areas.join()===S.plan.areas.join())return toast('That’s the only one for now. Try another time, or plan your own.');S.plan=p;show()},
 restlen(b){setPref(matOn()?{matrest:+b.n}:{rest:+b.n});S.opt='';chosenRest=restPref();render()},
 wkrest(b){const w=cur();if(!w)return;const{id,...o}=w;putWorkout(id,{...o,rest:+b.n});if(S.rest&&!S.rest.skip)S.rest={...S.rest,add:0};const r=resting();if(r?.paused&&restPref()&&r.left<=0)A.restpause();S.opt='';render()},
 restadd(b){const r=resting();if(!r)return;S.rest={...r.mine,add:r.all-restPref()+Number(b.n)};drawRest()},
 restpause(){const r=resting();if(!r)return;const{pause,...m}=r.mine;if(!pause&&restPref()&&r.left<=0)return drawRest();/* it ran out since the last tick */S.rest=pause?{...m,off:(m.off||0)+Date.now()-pause}:{...m,pause:Date.now()};drawRest()},
 restskip(){const r=resting();if(!r)return;S.rest={t:r.s.t,add:0,skip:true};drawRest()},
 unit(b){if(unit()===b.u)return;setPref({unit:b.u});S.pick=null;render()},
 by(b){S.by=b.k;S.more=0;show()},
 view(b){FIG.view=b.k;FIG.turned=null;FIG.soft={};render()},
 play(){FIG.play=!FIG.play;$('play').textContent=FIG.play?'Pause':'Play'},

 start(b){const c=places().find(c=>c.id===b.id);if(cur()||!c)return;begin(c);show()},
 plan(b){S.saved=null;setPref({place:b.id});S.plan={p:b.id,areas:[],limit:0,list:null,swaps:[]};go('plan')},
 planarea(b){A.plan({id:b.p});A.area({k:b.k})},
 per(b){S.per=b.k;S.seeAs=null;render()},
 seeas(b){S.seeAs=b.k;render()},
 howlift(){S.howLift=!S.howLift;render()},
 muscle(b){S.mus=S.mus===b.k?null:b.k;render()},
 span(b){S.span=+b.n;render()},
 aslist(){S.asList=!S.asList;render()},
 morech(){S.moreCh=!S.moreCh;render()},
 moreex(){S.moreEx=!S.moreEx;render()},
 point(b){S.pt=+b.n;render()},
 area(b){const l=S.plan.areas;S.plan.areas=Object.keys(AREAS).filter(a=>a===b.k?!l.includes(a):l.includes(a));render()},
 fullbody(){const can=areasFor(haveAt(here()));S.plan.areas=S.plan.areas.length===can.length?[]:can;render()},
 keepbench(b){const{id,keep,...c}=here();put('collections',id,{...c,...(b.k?{keep:b.k}:{})});render()},
 limit(b){S.plan.limit=+b.n;render()},
 makeplan(){S.plan=planned(S.plan);go('plan/list')},
 startplan(){const p=planOpen();if(cur()||leaving||!p?.list.length)return;begin(here(),{...(p.title?{title:p.title}:{}),...(pairsIn(p).length?{pairs:pairsIn(p)}:{}),areas:p.areas,limit:p.limit,...(p.bench?{bench:p.bench}:{}),fail:failPick(p),...matBits(p),list:p.list,start:p.list,swaps:p.swaps,log:[]});if(p.sid&&all('plans')[p.sid])put('plans',p.sid,{...all('plans')[p.sid],used:Date.now()});S.plan=null;S.then=p.list.length>1&&!p.sid&&canBeBusy(here())?'next':'';leave()},
 fulltargets(){const w=cur();if(!w?.plan)return;setPlan(w.id,{...w.plan,full:1});render()},
 choosenext(b){const w=cur(),g=going();if(leaving||!g)return;const left=id=>g.left.some(q=>q.ex===id),l=w.plan.list;
  setPlan(w.id,{...w.plan,list:[...l.filter(q=>!left(q.ex)),...l.filter(q=>q.ex===b.id&&left(b.id)),...l.filter(q=>q.ex!==b.id&&left(q.ex))]});S.part='plan';S.pick=null;scrolls[depth()-1]=0;leave(1)},
 addto({id}){const w=cur(),g=going(),old=w?.plan;if(leaving||!g||old.list.some(q=>q.ex===id))return;const n=planItem(id,3),mv=moveTo(id,old.bench,here()),min=extraMins(g.list,id,n.sets);
  setPlan(w.id,{...old,list:[...old.list,{...n,from:{w:n.w,u:n.u,aim:n.aim}}]});S.part='plan';S.pick=null;scrolls[depth()-1]=0;leave(1);toast('Added '+nameOf(id),()=>{if(S.set?.id===id)S.set=S.pick=null;setPlan(w.id,old)},'Undo',mv?'Move the bench to '+benchName(mv):`About ${min} min more`)},
 swapex(b){S.pick=null;go('swap/'+b.id)},
 swapto({from,id:to}){if(S.set?.id===from)S.set=null;
  const w=cur(),old=planOpen();if(leaving||!old)return;const now=swapped(old,from,to);if(!now)return leave(1);
  const set=p=>{if(w)setPlan(w.id,p);else S.plan&&=p};
  set(now);leave(1);toast(to?'Swapped to '+nameOf(to):nameOf(from)+' left out',()=>{if(S.set&&S.set.id===to)S.set=S.pick=null;set(old)},'Undo',to&&moveTo(to,old.bench,here())?'Move the bench to '+benchName(moveTo(to,old.bench,here())):'')},
 cancel(){const w=cur();if(!w||doneNow().length)return;const{id,...o}=w,wu=warmNow(),back=dropWarm(wu),on=setNow();putWorkout(id,null);S.pick=S.set=null;S.part=undefined;if(route())leave();else show();if(o.plan||wu.length||on)toast('Workout cancelled',()=>{if(!cur()){putWorkout(id,o);back();S.set=on}})},
 finish(){if(!cur()||leaving)return;wrapUp();const w=cur(),{id,...o}=w;S.pick=S.part=S.set=null;S.saved=id;$('toast').hidden=true;putWorkout(id,closed(o,endOf(w)));S.earned=id;S.then='earned';leave()},
 theme(b){setPref({theme:b.k});render()},
 effort(b){const w=cur();if(!w)return;const{id,...o}=w;putWorkout(id,{...o,effort:b.k});render()},
 sex(b){S.me.sex=b.k;render()},
 saveme(){if(leaving)return;const m=S.me;if(Object.keys(badMe(m)).length){S.meTried=1;render();return $('me-'+Object.keys(badMe(m))[0])?.focus()}
  const old=all('me').main,same=old&&conv(old.w,old.u)===m.w;keepCalories();put('me','main',{h:m.h,w:same?old.w:m.w,u:same?old.u:unit(),y:m.y,sex:m.sex});keepCalories();S.me=S.meTried=null;leave(1)},
 dropme(){if(leaving)return;const old=all('me').main;put('me','main',null);S.me=S.meTried=null;leave(1);toast('Details removed',()=>put('me','main',old))},
 reopen(){const w=own(all('workouts'),S.saved||'');if(!w||cur())return;noMoment();const{cal,...o}=w;putWorkout(S.saved,{...o,end:0});S.saved=null;S.part=o.plan?'plan':null;catchUp();show()},
 editplace(b){S.saved=null;setPref({place:b.id});go('place')},
 part(b){S.pick=null;S.part=b.p||null;show()},
 // One list for every place. Taking one off while looking at Favourites removes its box, so that can be undone.
 star(b){const{id}=b,f=all('favourites')[id];put('favourites',id,isFav(id)?null:{at:Date.now()});if(!route())S.pick=null;const gone=f&&!route()&&S.part==='fav';render();if(gone)toast(nameOf(id)+' removed',()=>put('favourites',id,f))},
 addoffer(){S.part=null;const c=here(),ids=mix(offers(c)),{id,...old}=c;for(const i of ids)if(!all('exercises')[i]){const x=libOf(i);put('exercises',i,{name:x.name,body:x.body,kit:'',inc:2.5})}put('collections',id,{...old,items:[...old.items,...ids],seen:NEWEST,offer:[]});render();toast('Added '+plural(ids.length,'exercise'),()=>put('collections',id,old))},
 nooffer(){const{id,...old}=here();put('collections',id,{...old,seen:NEWEST,offer:[]});render();toast('You can add them with Change exercises',()=>put('collections',id,old))},
 pick(b){if(S.set?.id===b.id)delete S.set.r;S.pick={id:b.id};render();$('op1')?.focus({preventScroll:true})},
 // First tap: the set starts. Second tap: it stops, the rest starts, and the reps and weight are asked for. Holds and until failure have timers of their own.
 tile(b){const{id}=b,w=cur(),on=setNow(),busy=on&&!on.end;if(!w)return render();
  if(failNow(going()?.list.find(q=>q.ex===id)))return A.failgo(b);if(holds(id))return A.pick(b);
  if(busy&&on.id===id){S.set={...on,end:Date.now()};return A.pick(b)}
  S.pick=null;S.set={id,wk:w.id,at:Date.now()};render();$('b-'+id)?.focus({preventScroll:true});
  if(on)toast(busy?'Now timing '+nameOf(id):nameOf(on.id)+' wasn’t logged',()=>{S.set=on;S.pick=null},'Undo')},
 setgo(){const on=setNow(),id=on&&!on.end?on.id:straight()||upNext().id;if(!id)return;const part=going()?.list.some(q=>q.ex===id)?'plan':null;
  if(route()){S.part=part;S.set={...on,end:Date.now()};S.pick={id};S.focus=1;return leave()}
  if(!$('b-'+id)){S.part=part;render()}A.tile({id});($('op1')||$('b-'+id))?.scrollIntoView({block:'center'})},
 setcancel(){const on=setNow();S.set=null;render();if(on)toast('Set cancelled',()=>{S.set=on},'Undo')},
 unpick(b){const on=setNow();if(on?.end&&on.id===b.id){const{end,r,...o}=on;S.set=o}S.pick=null;render();$('b-'+b.id)?.focus({preventScroll:true})},
 reps(b){const v=base(b.id),o=weights(b.id,v).o;if(holds(b.id)&&ex(b.id).body)return startHold(b.id,+b.n,v.w);if(o.length===1)return holds(b.id)?startHold(b.id,+b.n,o[0]):addSet(b.id,+b.n,o[0]);S.pick={id:b.id,r:+b.n};if(setNow()?.end&&S.set.id===b.id)S.set.r=+b.n;render()},
 log(b){if(S.pick)(holds(b.id)?startHold:addSet)(b.id,S.pick.r,+b.n)},
 logthis(b){S.part=going()?.list.some(q=>q.ex===b.id)?'plan':null;const on=setNow();if(on)S.set=on.id===b.id?{...on,end:on.end||Date.now()}:on.end?on:null;S.pick={id:b.id};S.focus=1;leave()},
 other(b){const v=base(b.id);S.sheet={t:'other',id:b.id,v:{r:S.pick?.r??v.r,w:weights(b.id,v).cur}};sheet()},
 logother(){const{id,v}=S.sheet;if(!v.r)return $('vr').focus();const wu=S.sheet.wu;S.sheet=null;sheet();addSet(id,v.r,v.w,wu)},
 setw(b){S.sheet.v.w=+b.n;sheet()},
 step(b){const v=vals(),x=ex(S.sheet.set?.ex||S.sheet.id),n=b.k==='w'?x?.inc||2.5:holds(x?.id)?5:1;const l=b.k==='w'&&ladder(x?.id,S.sheet.set?places().find(c=>c.id===S.sheet.set.p)||null:here()),nx=l&&(b.n>0?l.find(q=>q>v.w):l.findLast(q=>q<v.w));v[b.k]=l?nx??v.w:Math.max(0,Math.round(((v[b.k]||0)+b.n*n)*100)/100);if(S.sheet.t==='other'&&l&&owned(x.id))return sheet();$('v'+b.k).value=v[b.k]},
 editset(b){const s=setsOf(b.d)[b.id];if(!s)return;const v={...s,w:conv(s.w,s.u)};S.sheet={t:'set',d:b.d,id:b.id,set:s,v,w0:v.w,wu:s.wu};sheet()},
 saveset(){const{d,id,set,v,w0,wu}=S.sheet;if(!v.r)return $('vr').focus();const{wu:_,f:max,m:medal,...o}=set,g=groups().find(g=>g.sets.some(s=>s.id===id&&s.d===d));if(wu&&g&&!g.live&&g.sets.length<2){A.close();return toast('This is the only set in that workout, so it can’t be a warm-up')}changeSet(d,id,{...o,...(wu?{wu:1}:max?{f:1,...medalAs(v.w===w0&&v.r===set.r?medal??-1:medalFor(set.ex,v.w,v.r))}:{}),r:v.r,...(v.w===w0?{}:{w:v.w,u:unit()})});A.close()},
 askdel(b){S.sheet={t:'delw',id:b.id};sheet()},
 // Takes a whole workout away: its sets, its warm-ups, the stretches after it and what was saved with it. Undo puts it all back.
 delworkout(){
  const g=group(S.sheet.id);if(!g||leaving)return A.close();const w=own(all('workouts'),g.id),l=[...g.sets,...warmOf(g)].map(({d,id})=>({d,id,set:setsOf(d)[id]})),live=g.live,at=route(),st=Object.entries(all('stretches')).filter(([,r])=>r.s===g.id);
  for(const q of l)putSet(q.d,q.id,null);putWorkout(g.id,null);for(const[id]of st)put('stretches',id,null);if(live){S.pick=null;S.part=undefined}A.close();
  if(at==='w/'+g.id||at==='workout')leave(live?undefined:1);else render();
  toast('Workout deleted',()=>{if(live&&cur())return toast('A new workout has started, so the old one can’t come back');for(const q of l)putSet(q.d,q.id,q.set);if(w)putWorkout(g.id,w);for(const[id,r]of st)put('stretches',id,r)})},
 delset(){const{d,id,set}=S.sheet;changeSet(d,id,null);A.close();toast('Set deleted',()=>changeSet(d,id,set))},
 delset(){const{d,id,set}=S.sheet;changeSet(d,id,null);A.close();toast('Set deleted',()=>changeSet(d,id,set))},

 newplace(b){const home=b.n==='Home';D={name:b.n,items:[],q:'',made:{},typed:{},offer:[],home,kit:home?newKit():null};go(home?'new/kit':'new/items')},
 named(){const n=S.newName?.trim();if(!n)return $('cname').focus();D={...(D&&!D.id?D:{items:[],q:'',made:{},typed:{},offer:[],kit:newKit()}),name:n};go('new/kit')},
 skipkit(){D.kit=null;D.typed={};go('new/items')},
 openkit(b){D.open=b.k;render();$('kit-'+b.k).focus()},
 unown(b){const l=D.kit.w;l[b.k]=l[b.k].filter(x=>conv(...x)!==+b.n);render()},
 gear(b){const h=D.kit.has,i=h.indexOf(b.k);i<0?h.push(b.k):h.splice(i,1);if(b.k==='bench'&&i<0&&!angles(D.kit).length)h.push('bench-flat');render()},
 kitnext(){if(!D)return;for(const k in WK)if(!addKit(k)){render();return $('kit-'+k).focus()}
  if(!D.id)return go('new/items');store(D);D=null;leave(1)},
 rest(){D.rest=!D.rest;render()},
 tickall(b){D.items.push(...mix(b.ids.split(',')));render()},
 tick(b){D.ticked=1;const l=D.items,i=l.indexOf(b.id);i<0?l.push(b.id):l.splice(i,1);$('a-'+b.id).setAttribute('aria-pressed',i<0);$('saveplace').textContent=saveLabel()},
 make(b){const id='u-'+uid();D.made[id]={name:D.q.trim(),body:0,part:b.p,kit:D.kit?.w.dumbbell?.length?'dumbbell':''};D.items.push(id);D.q='';D.warn=0;render()},
 saveplace(){if(!D||leaving)return;
  // A name left in the search box: add it if it can only mean a new or exact exercise, otherwise ask once.
  if(D.q.trim()&&!D.ticked&&!D.warn){
    if(D.found.exact){if(!D.items.includes(D.found.exact))D.items.push(D.found.exact)}
    else{D.warn=1;render();return $('make').scrollIntoView({block:'center'})}
  }
  if(!D.items.length)return $('find').focus();
  const fresh=!D.id;if(fresh)D.seen=NEWEST;const id=store(D);D=null;S.part=null;if(!fresh)return leave(1);S.newName='';keepDraft();setPref({place:id});leave()},
 editpart(b){D=draft(here());go(b.v)},
 rename(){S.sheet={t:'rename',name:here().name};sheet();$('rname').focus()},
 saverename(){const n=S.sheet.name.trim();if(!n)return $('rname').focus();const{id,...c}=here();put('collections',id,{...c,name:n});for(const[k,w]of Object.entries(all('workouts')))if(w.p===id)putWorkout(k,{...w,n});A.close()},
 delplace(){if(leaving)return;const{id,...c}=here();put('collections',id,null);S.part=null;leave();toast('Deleted '+c.name+'. Logged sets are kept.',()=>put('collections',id,c))},
 editex(b){const x=ex(b.id);S.sheet={t:'ex',id:b.id,own:!libOf(b.id),part:x.part||'',kit:x.kit||'',pic:picKey(x),name:x.name,body:x.body||0,inc:x.inc||2.5};sheet();$('dlg').scrollTop=0},
 gaps({id,p}){const at=places().find(c=>c.id===p),m=gapOf(id,at),l=setsByDay(id).flatMap(([,l])=>l).filter(s=>s.p===p).sort((a,b)=>b.t-a.t)[0],last=l?conv(l.w,l.u):0,v=p===here().id?base(id):{none:1};
  S.sheet={t:'gaps',id,p,prev:S.sheet,last,at:v.none?last:v.w,gap:String(m.gap),min:String(m.min??startOf(m.gap,last)),touched:!!m.min,bands:m.bands.map(b=>({from:String(b.from),gap:String(b.gap)}))};S.sheet.was=m.min?typedGap(S.sheet):'';$('dlg').scrollTop=0;sheet()},
 gapis(b){setGap(S.sheet,b.n);sheet()},
 addband(){S.sheet.bands.push({from:'',gap:''});sheet();$('gx-from-'+(S.sheet.bands.length-1)).focus()},
 dropband(b){S.sheet.bands.splice(+b.n,1);sheet()},
 savegaps(){
  if(S.sheet.was===typedGap(S.sheet))return A.close();// nothing changed, so rounding between kg and lb can't creep in
  const{id,p,prev,...s}=S.sheet,m=gapRead(s),c=own(all('collections'),p);if(!m)return $([...document.querySelectorAll('.gf .txt,.gb .txt')].find(i=>!firstNumber(i.value))?.id||'gx-gap').focus();
  if(c)put('collections',p,{...c,gaps:{...c.gaps,[id]:m}});
  // A plan already going moves to the nearest weight the machine has.
  const w=cur(),l=c&&stackAt(id,{...c,gaps:{[id]:m}});if(l&&w?.p===p&&w.plan)setPlan(w.id,{...w.plan,list:w.plan.list.map(q=>q.ex===id&&q.w?{...q,w:near(l,conv(q.w,q.u)),u:unit()}:q)});
  if(prev&&l&&prev.v)prev.v.w=near(l,prev.v.w);S.sheet=prev;sheet();render()},
 uses(b){S.sheet.kit=S.sheet.kit===b.k?'':b.k;sheet()},
 setpart(b){S.sheet.part=b.p;sheet()},
 setpic(b){S.sheet.pic=b.k;sheet()},
 saveex(){const s=S.sheet;if(!s.name.trim())return $('ename').focus();put('exercises',s.id,{name:s.name.trim(),body:s.body,kit:s.kit,inc:s.inc,...(s.pic===slug(s.id)?{}:{pic:s.pic}),...(s.own&&s.part?{part:s.part}:{})});A.close()},
 close(){S.sheet=S.sheet?.prev||null;sheet();render()}
};
// Quick extra taps on a button that brings up another page, or makes its box move away, must not press what appears there next.
let guard=null;const extraTap=e=>guard&&e.timeStamp-guard.t<600&&Math.hypot(e.clientX-guard.x,e.clientY-guard.y)<40;
addEventListener('click',e=>{if(e.detail&&extraTap(e)){guard.t=e.timeStamp;return}const b=e.target.closest('[data-a]');guard=null;if(b){if(b.matches('#done,#edone,.once,.hit,#setgo')||b.matches('.fav')&&S.part==='fav'||b.matches('.o')&&going()&&(b.dataset.a==='log'||weights(b.dataset.id,base(b.dataset.id)).o.length===1))guard={t:e.timeStamp,x:e.clientX,y:e.clientY};A[b.dataset.a](b.dataset);keepDraft()}});
addEventListener('submit',e=>{e.preventDefault();addKit(e.target.dataset.k);render()});
addEventListener('keydown',e=>{if(e.key!=='Enter')return;const b={'gx-gap':'savegaps','gx-min':'savegaps',cname:'named',rname:S.sheet?.t==='savew'?'savesaved':'saverename',ename:'saveex',bwin:'savew'}[e.target.id];if(b){e.preventDefault();A[b]()}else if(/^(find|flr)$/.test(e.target.id))e.target.blur()});
addEventListener('input',e=>{const t=e.target,d=t.dataset;if(t.id==='flr')return failTyped(t);if(t.id.startsWith('kit-')){D.typed[t.id.slice(4)]=t.value;return keepDraft()}
  if(d.k){const n=parse(d.k,t.value);if(n!=null)vals()[d.k]=n}
  else if(t.id.startsWith('gx-')){const s=S.sheet,[,k,i]=t.id.split('-');if(k==='gap')setGap(s,t.value);else if(k==='min'){s.min=t.value;s.touched=1}else s.bands[i][k==='from'?'from':'gap']=t.value;
    $('gprev').innerHTML=gapPreview(s);if(k==='gap'){$('gx-min').value=s.min;for(const b of document.querySelectorAll('[data-a=gapis]'))b.setAttribute('aria-pressed',+b.dataset.n===firstNumber(s.gap))}}
  else if(t.id==='find'){D.q=t.value;D.ticked=D.warn=0;$('res').innerHTML=results()}
  else if(t.id.startsWith('me-'))S.me[t.id.slice(3)]=firstNumber(t.value)
  else if(t.id==='cname')S.newName=t.value
  else if(t.id==='bwin'){S.wadd={v:t.value};document.querySelector('#bw .err')?.remove()}
  else if(t.id==='rname'||t.id==='ename'||t.id==='notein')S.sheet.name=t.value;keepDraft()});
addEventListener('focusin',e=>{if(e.target.dataset?.k||e.target.id==='flr')e.target.select?.()});
addEventListener('change',e=>{const d=e.target.dataset;if(d.k&&S.sheet)e.target.value=vals()[d.k]});
// Dragging the big picture sideways turns it. Arrow keys do too.
let drag=null;const big=e=>e.target.closest?.('#fig.one .v');
addEventListener('pointerdown',e=>{const b=big(e);if(b&&FIG){drag=[e.clientX,FIG.turned||moveViews(FIG.id)[FIG.view]];b.setPointerCapture(e.pointerId)}});
addEventListener('pointermove',e=>{if(drag&&FIG&&$('fig')&&(FIG.turned||Math.abs(e.clientX-drag[0])>3))turn(Math.round((e.clientX-drag[0])*.6),drag[1])});
for(const n of['pointerup','pointercancel'])addEventListener(n,()=>drag=null);
addEventListener('keydown',e=>{const d={ArrowLeft:-15,ArrowRight:15}[e.key];if(d&&big(e)){e.preventDefault();turn(d,FIG.turned||moveViews(FIG.id)[FIG.view])}});
addEventListener('pointerdown',()=>down=true,true);for(const n of['pointerup','pointercancel'])addEventListener(n,()=>setTimeout(()=>down=false,60),true);
history.scrollRestoration='manual';addEventListener('popstate',arrived);
// Another tab of this app changed something, or the app came back after a while (perhaps on a new day).
addEventListener('storage',e=>{if(!e.key||e.key.startsWith(PRE)){load();soft()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(H||G&&!G.stop||timing())stayOn();soft();reg?.update().catch(()=>{})}});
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
findDraft();if(!readLink()){render();findHold();findStretch();if(timing())stayOn()}install();
// Ask Chrome not to clear our data when the phone runs low on space.
navigator.storage?.persist?.().catch(()=>{});
