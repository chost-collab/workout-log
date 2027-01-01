'use strict';
// Find your start: a short test for an exercise that hasn't been done before. It works out the weight and reps to begin on.
// A weight goes up in small sets of 8 until one feels like work, so nobody is asked for their limit. Body weight moves are one set
// and holds one hold. What it finds is kept in the list "starts" as {exercise: {w, r, u, t}} and used until there is a real workout to go by.
const TRY_REPS = 8, MOST_TRIES = 4, LONGEST = 300; // a hold test ends by itself after 5 minutes
// What to say about how a set felt, and how many more reps that means at the least.
const SPARE = [[5, 'Easy', '5 or more left'], [3, 'Some work', '3 or 4 left'], [1, 'Hard', '1 or 2 left'], [0, 'My limit', 'None left']];
// An easier exercise when the body weight one is out of reach for now.
const EASIER = { 'pull-up': ['assisted-pull-up', 'lat-pulldown', 'inverted-row', 'dead-hang'], 'chin-up': ['assisted-pull-up', 'lat-pulldown', 'inverted-row', 'dead-hang'], 'inverted-row': ['dumbbell-row'], dip: ['bench-dip', 'push-up'], 'push-up': ['dumbbell-floor-press', 'chest-press-machine'], 'diamond-push-up': ['push-up'], 'pike-push-up': ['overhead-press', 'half-kneeling-press'], 'leg-raise': ['reverse-crunch'], 'single-leg-glute-bridge': ['glute-bridge'], 'step-up': ['bodyweight-squat'] };

// tries: [{ w, r, spare }] in order. ladder: the weights there are, or null for any in steps of inc.
// Gives { w, r }: a weight that should allow the low end of the range with about 2 reps to spare, never above one that was tried.
function startFrom(id, tries, ladder, inc) {
  const [lo, hi] = rangeFor(id), ok = tries.filter(t => t.r + t.spare >= lo), top = ok.at(-1) || tries.at(-1);
  if (helps(id)) {
    const can = top.r + top.spare, more = conv((lo + 2 - can) * 2.5, 'kg'); // a rep is worth about 2.5 kg of help
    const w = ok.length ? top.w : ladder ? ladder.find(w => w >= top.w + more) ?? ladder.at(-1) : Math.ceil((top.w + more) / inc) * inc;
    return { w, r: w > top.w ? lo : Math.max(1, Math.min(hi, can - 2)) };
  }
  const max = Math.max(...tries.map(t => t.w * (1 + (t.r + t.spare) / 30))), want = max / (1 + (lo + 4) / 30), l = (ladder || Array.from({ length: 400 }, (_, i) => tidy((i + 1) * inc))).filter(w => w > 0 && w <= top.w);
  let w = l.findLast(w => w <= want * 1.03) ?? l[0] ?? top.w;
  // Where the weights are far apart, the last one tried is a better start than one much too light.
  if (w < top.w * .75 && top.r + top.spare > lo) w = top.w;
  return { w, r: Math.max(w === top.w ? Math.min(lo, Math.max(top.r, 5)) : lo, Math.min(hi, Math.floor((max / w - 1) * 30) - 2)) }}
// The next weight after an easy set: about a quarter more, or the next one there is.
function nextTry(id, w, ladder, inc) {
  if (helps(id)) return ladder ? ladder.findLast(q => q < w * .85) ?? null : w > inc ? Math.max(inc, Math.round(w * .75 / inc) * inc) : null;
  const want = w * 1.2; return ladder ? ladder.find(q => q >= want) ?? null : Math.max(tidy(w + inc), Math.round(w * 1.25 / inc) * inc)}
// Something safe to begin the test on: half of what a similar exercise uses, or a light weight for the kind of move.
const LIGHT = { squat: 30, hinge: 30, press: 15, incline: 15, row: 20, pulldown: 20, overhead: 10, quad: 15, ham: 15 };
// The nearest weight, unless that is well over: then the one below. On the assisted pull-up, never less help than wanted.
const lightest = (l, want, help) => { const w = near(l, want); return help ? l.find(q => q >= want) ?? w : w > want * 1.15 ? l.findLast(q => q <= want) ?? w : w };
function firstTry(id) {
  const m = moveOf(id), need = x => (needOf(x).match(/machine|barbell|kettlebell|dumbbell/) || [''])[0], kind = need(ex(id) || libOf(id)), l = ladder(id), inc = incOf(id);
  const like = [...new Set(listDayAll())].filter(e => e !== id && m && moveOf(e)?.[0] === m[0] && need(ex(e) || {}) === kind && last(e)?.w)[0];
  const kg = helps(id) ? 40 : like ? null : kind === 'barbell' ? 20 : kind === 'machine' ? LIGHT[m?.[0]] || 10 : holds(id) ? 10 : m?.[1] ? 7.5 : 4;
  const want = like ? conv(last(like).w, last(like).u) * .6 : conv(kg, 'kg'), w = l ? lightest(l.filter(Boolean), want, helps(id)) : Math.max(inc, Math.round(want / inc) * inc);
  return { w, like }}
const listDayAll = () => days().flatMap(d => listDay(d).map(s => s.ex));
const startOfEx = id => own(all('starts'), id);
// The start to go by: until a set is logged after the test, at any place.
const startNow = id => { const s = startOfEx(id); return s && !(last(id) && last(id).t > s.t) ? s : null };
const isNew = id => !!ex(id) && !last(id), canFind = id => isNew(id) && !startOfEx(id);
const findMins = id => holds(id) || ex(id)?.body ? 2 : 6;

/* ---------- pages ----------
   S.find: { id, step: ready | go | felt | rest | done, w, r, tries, at, got } */
let findT;
const holdTest = () => S.find?.step === 'go' && holds(S.find.id);
const loaded = id => holds(id) && !ex(id).body && !!needOf(ex(id)); // a hold done with a weight
const atWeight = (id, w) => weightText(w, unit()) + (helps(id) ? ' of help' : ''); // on the assisted pull-up the weight is help
const findFor = id => { const x = ex(id), h = holds(id), b = !h && x.body; return h ? 'hold' : b ? 'body' : 'weight' };
function findPage(id) {
  if (S.find?.id !== id) S.find = { id, step: 'ready', tries: [], r: TRY_REPS, ...(findFor(id) === 'weight' || loaded(id) ? firstTry(id) : { w: 0 }) };
  const f = S.find, kind = findFor(id), n = f.tries.length, art = `<div class="hart fart">${pic(picKey(ex(id)))}</div>`, one = oneSide(id) ? ' Use your weaker side.' : '';
  const top = (h, p) => `${backBar()}${notice()}<div class="pad ex find"><p class="kick">${esc(nameOf(id))}</p><h1>${h}</h1>${p ? `<p class="soft">${p}</p>` : ''}`;
  if (f.step === 'ready') return top('Find your start', { weight: `A few short sets, ${helps(id) ? 'with a bit less help' : 'a bit heavier'} each time, until one feels like work. You never go to your limit.`, body: 'One set, to see how many you can do well.', hold: 'One hold, to see how long you can stay steady.' }[kind] + ` About ${findMins(id)} minutes, and it counts towards your workout.`) + `${art}
    ${kind === 'weight' ? `<h2>${helps(id) ? 'Start with plenty of help' : 'Start with an easy weight'}</h2><p class="soft">${f.like ? `Lighter than your ${esc(nameOf(f.like).toLowerCase())}, which is a similar move.` : 'Change it if it doesn’t look easy.'}</p>${weightPick(id, f.w)}` : `<h2>${kind === 'hold' ? 'Stop when you start to shake or sag' : 'Stop with about 2 left in you'}</h2><p>${kind === 'hold' ? 'Tap Start and you get 5 seconds to get into position. Then hold until your shape goes.' : 'Go at a steady pace. Stop when you couldn’t do more than 2 more good ones.'}${one}</p>${loaded(id) ? weightPick(id, f.w) : ''}`}
    <p class="small soft" style="margin-top:14px">Stop if anything hurts.${/barbell/.test(needOf(ex(id))) && /press|squat/.test(id) ? ' Use safety bars or have someone with you.' : ''} <button class="lnk2" data-a="go" data-v="ex/${esc(id)}" id="fhow">See how to do it</button></p></div>
    <div class="foot"><button class="go once" data-a="findgo" id="findgo">${cur() ? 'Start' : 'Start a workout and test'}</button></div>`;
  if (f.step === 'go') return kind === 'hold' ? top(Date.now() < f.at ? 'Get ready' : 'Hold it', 'Tap Stop when your shape goes.' + one) + `${art}<p class="bign" id="fclock">0:00</p></div><div class="foot"><button class="go once" data-a="findstop" id="findstop">Stop</button></div>`
    : top(kind === 'body' ? 'Do as many as you can do well' : `${TRY_REPS} reps at ${atWeight(id, f.w)}`, (kind === 'body' ? 'Stop with about 2 left in you.' : `Set ${n + 1}.`) + one) + `${art}${steppers2(f.r)}</div><div class="foot"><button class="go once" data-a="${kind === 'body' ? 'findfelt' : 'findfeel'}" data-n="2" id="finddid">I’ve done ${kind === 'body' ? 'them' : 'it'}</button></div>`;
  if (f.step === 'felt') return top('How did that feel?', `You did ${plural(f.r, 'rep')} at ${atWeight(id, f.w)}. How many more could you have done?`) + `<div class="feel">${SPARE.map(([k, a, b]) => `<button class="once" data-a="findfelt" data-n="${k}" id="ff-${k}"><b>${a}</b><small>${b}</small></button>`).join('')}</div></div>`;
  if (f.step === 'rest') { const big = !helps(id) && f.w >= f.tries.at(-1).w * 1.5; return top(helps(id) ? 'That was easy, so use less help' : 'That was easy, so go up', `Rest for a minute or two first. Next is ${TRY_REPS} reps at ${atWeight(id, f.w)}.`) + `${triesList(f)}${big ? `<p class="freeb"><b>That’s a big jump</b>${weightText(f.w, unit())} is the next weight you have. Only try it if the last set felt very easy.</p>` : ''}<p class="bign" id="fclock">0:00</p><p class="soft" style="text-align:center">resting</p></div>
    <div class="foot two2"><button class="fill" data-a="findend" id="findend">Stop here</button><button class="go once" data-a="findgo" id="findgo">I’m ready</button></div>` }
  return foundPage(id, f, kind, top) }
const triesList = f => `<div class="tries">${f.tries.map((t, i) => `<div><span>Set ${i + 1}</span><b>${t.w ? weightText(t.w, unit()) + ' × ' : ''}${t.w ? t.r : amount(f.id, t.r)}</b><small>${t.spare == null ? '' : SPARE.find(q => q[0] === t.spare)?.[1] || ''}</small></div>`).join('')}</div>`;
const steppers2 = r => `<p class="soft" style="text-align:center;margin-top:12px">Reps you did</p><div class="cnt"><button class="fill" data-a="findrep" data-n="-1" id="frm" aria-label="One rep fewer">−</button><b id="frn">${r}</b><button class="fill" data-a="findrep" data-n="1" id="frp" aria-label="One rep more">+</button></div>`;
function weightPick(id, w) { const l = ladder(id)?.filter(Boolean), o = l ? l.slice(Math.max(0, Math.min(l.indexOf(w) - 1, l.length - 3))).slice(0, 3) : three(w, incOf(id), incOf(id)); return `<div class="three" style="margin-top:10px">${o.map((k, i) => `<button class="fill" data-a="findw" data-n="${k}" id="fw${i}" aria-pressed="${k === w}">${k} ${unit()}</button>`).join('')}</div>` }
// What the plans do from here. It has to match startFor and holdStart in plan.js: reps or seconds go up to the top of the range, then the
// weight does if there is a heavier one, or else a set is added.
function whatNext(id, g, kind) {
  const [, hi] = rangeFor(id), up = stepsAt(id)(g.w).up, most = kind !== 'hold' && up !== null && bigStep(g.w, up) ? hi + 3 : hi, set = 'another set is added if there’s time, up to 4';
  const then = up === null ? set : helps(id) ? 'the help goes down' : weightText(up, unit()) + ' is next', all = kind === 'hold' ? `hold ${secs(hi)}` : `do ${most}`;
  if (kind === 'weight') return up === null ? `Your workouts start you here. ${helps(id) ? `That’s the least help there is, so once` : `${weightText(g.w, unit())} is the heaviest you have for this, so once`} you can ${all} in every set, ${set}.` : `Your workouts start you here. Once you can ${all} in every set, ${then}.`;
  const start = `Your workouts start you on ${kind === 'hold' ? secs(g.r) : plural(g.r, 'rep')}`, top = g.r >= hi;
  return `${start}${top ? ', the most they ask for' : ` and add ${kind === 'hold' ? '5 seconds' : 'one'} at a time`}. Once you can ${top ? 'do that' : all} in every set, ${then}.${up === null ? ' After that, try a harder exercise.' : ''}`;
}
function foundPage(id, f, kind, top) {
  const g = f.got, [lo] = rangeFor(id), t = f.tries.at(-1), easy = kind === 'body' && g.r < lo && (EASIER[bare(id)] || []).map(i => 'x-' + i).filter(i => boxes(here()).some(x => x.id === i) || canDo(libOf(i), here().kit || { has: [], w: {} }) || !here().kit).slice(0, 1)[0];
  const pq = going()?.list.find(q => q.ex === id), left = pq ? Math.max(0, pq.sets - pq.done) : 2, warm = kind === 'weight' && g.w !== t.w;
  const why = kind === 'hold' ? `You held it for ${secs(t.r)}. Sets a bit shorter than that keep your shape right, and the time grows from there.`
    : kind === 'body' ? g.r < lo ? `You did ${t.r}. Three sets of that is a good way to build up${easy ? `, and ${esc(nameOf(easy) === 'Exercise' ? libOf(easy).name : nameOf(easy)).toLowerCase()} trains the same muscles while you get there` : ''}.` : `You did ${t.r} with a little left. That’s enough to do three good sets.`
      : `You did ${t.r} at ${atWeight(id, t.w)}${t.spare === 0 ? ', which was your limit' : ' with ' + SPARE.find(q => q[0] === t.spare)[2].replace('left', 'to spare')}. ${warm ? `${atWeight(id, g.w)} lets you do every set well.` : 'That’s the right place to begin.'}`;
  return `${top('Your start', '')}<div class="fgot"><span class="th">${pic(picKey(ex(id)))}</span><p><b>${kind === 'weight' ? weightText(g.w, unit()) : amount(id, g.r)}</b>${kind === 'hold' && g.w ? `<span>${weightText(g.w, unit())}</span><br>` : ''}<span>3 sets of ${kind === 'weight' ? plural(g.r, 'rep') : 'that'}${oneSide(id) ? ', each side' : ''}</span></p></div>
   <p style="margin-top:14px">${why}</p><h2>What happens next</h2><p>${whatNext(id, g, kind)}</p>
   <h2>Your test</h2>${triesList(f)}</div><div class="foot"><button class="go once" data-a="findon" id="findon">Carry on${left ? `, ${plural(left, 'set')} to go` : ''}</button></div>` }
// Offered in a plan when its next exercise is new, and in the box of a new exercise.
const findCard = pl => { const q = pl?.left[0]; return q?.why === 'like' && !q.done && isNew(q.ex) ? `<section class="offer warm" id="likecard"><p>New to you: try ${fmt({ ex: q.ex, w: q.w, r: q.aim, u: q.u })}</p><small>Worked out from your ${nameList((q.like || []).slice(0, 2))}, and kept on the light side.</small><div><button class="more" data-a="find" data-id="${esc(q.ex)}" id="findcardgo">Test it instead</button></div></section>` : q && canFind(q.ex) && !cur().nofind?.includes(q.ex) ? `<section class="offer warm" id="findcard"><p>New to you</p><small>${esc(nameOf(q.ex))}. A short test finds the right ${holds(q.ex) ? 'time' : ex(q.ex).body ? 'number of reps' : 'weight'} to start on, in about ${findMins(q.ex)} minutes.</small><div><button class="go" data-a="find" data-id="${esc(q.ex)}" id="findcardgo">Find my start</button><button class="skip" data-a="nofind" data-id="${esc(q.ex)}" id="nofind">Skip</button></div></section>` : '' };
const findRow = (id, at) => { if (!at || !isNew(id) || cur() && at.id !== here().id) return ''; const s = startOfEx(id); return `<button class="row fill see frow" data-a="find" data-id="${esc(id)}" data-p="${esc(at.id)}" id="findrow"><span class="tx"><b>${s ? 'Your start: ' + fmt({ ex: id, ...s }) : 'Find your start'}</b><small>${s ? 'Tap to test again' : `New to you. A ${findMins(id)} minute test finds ${holds(id) ? 'how long to hold it' : ex(id).body ? 'how many to aim for' : 'the right weight and reps'}.`}</small></span><span aria-hidden="true">›</span></button>` };
// A test with sets done in the workout going on, left before it was finished. It carries on from there, or is wrapped up when the workout ends.
const halfDone = () => { const f = S.find; return !!f?.tries.length && f.step !== 'done' && f.wk === cur()?.id };
function wrapUp() { if (halfDone()) { findDone(); S.find = null } }
function findDone() { const f = S.find, id = f.id, k = findFor(id), t = f.tries.at(-1);
  f.got = k === 'hold' ? { w: t.w, r: Math.min(60, by5(t.r * .8)) } : k === 'body' ? { w: 0, r: Math.max(1, Math.min(rangeFor(id)[1], t.r)) } : startFrom(id, f.tries, ladder(id)?.filter(Boolean), incOf(id)); f.step = 'done';
  // The sets before the last are logged as warm-ups, and the last one counts.
  const late = !cur(); if (late) begin(here()); // it finished by itself while resting
  const w = cur(); setSaved(id); f.tries.forEach((t, i) => putSet(dayId(), uid(), { p: w.p, s: w.id, ex: id, n: nameOf(id), w: t.w, r: t.r, u: unit(), t: late || !t.at ? Date.now() - (f.tries.length - 1 - i) * 18e4 : t.at, ...(i < f.tries.length - 1 ? { wu: 1 } : {}) }));
  put('starts', id, { ...f.got, u: unit(), t: Date.now() });
  if (w.plan?.list.some(q => q.ex === id)) setPlan(w.id, { ...w.plan, list: w.plan.list.map(q => q.ex === id ? { ...q, w: k === 'weight' || f.got.w ? f.got.w : q.w, u: unit(), aim: f.got.r, from: { w: k === 'weight' || f.got.w ? f.got.w : q.w, u: unit(), aim: f.got.r } } : q) }) }
// Going back in the middle of a hold gives it up, and lets the screen turn off again.
function leftFind() { if (holdTest() && route() !== 'find/' + S.find.id) { S.find = null; awake?.release().catch(() => {}) } }
function findTick() { clearInterval(findT); findT = setInterval(() => { const el = $('fclock'), f = S.find; if (!el || !f?.at) return clearInterval(findT); const s = (Date.now() - f.at) / 1000, h = holdTest() && document.querySelector('.find h1'), t = s < 0 ? 'Get ready' : 'Hold it'; if (h && h.textContent !== t) h.textContent = t; if (s < 0) { el.textContent = Math.ceil(-s); return } if (holdTest() && s >= LONGEST) return FIND_ACTS.findstop(); const n = Math.floor(s); if (el.textContent !== clock(n)) el.textContent = clock(n) }, 200) }
const FIND_ACTS = {
  find(b) { if (S.find?.id !== b.id) wrapUp(); if (!halfDone()) S.find = null; if (b.p && !cur()) setPref({ place: b.p }); go('find/' + b.id) },
  nofind(b) { const { id, ...o } = cur(); putWorkout(id, { ...o, nofind: [...(o.nofind || []), b.id] }); render() },
  findw(b) { S.find.w = +b.n; render() },
  findrep(b) { const f = S.find; f.r = Math.max(1, Math.min(60, f.r + +b.n)); render() },
  findgo() { const f = S.find; if (!cur()) begin(here()); Object.assign(f, { step: 'go', wk: cur().id, at: Date.now() + (holds(f.id) ? READY * 1000 : 0), r: TRY_REPS }); render(); scrollTo(0, 0); if (findFor(f.id) === 'hold') stayOn() },
  findstop() { const f = S.find; const n = Math.floor((Date.now() - f.at) / 1000); awake?.release().catch(() => {}); if (n < 1) { Object.assign(f, { step: 'ready', at: 0 }); return render() } f.tries = [{ w: f.w, r: Math.min(LONGEST, n) }]; f.at = 0; findDone(); render(); scrollTo(0, 0) },
  findfeel() { const f = S.find; if (f.r < 5) { f.tries.push({ w: f.w, r: f.r, spare: 0, at: Date.now() }); findDone() } else f.step = 'felt'; render(); scrollTo(0, 0) },
  findfelt(b) { const f = S.find, id = f.id; f.tries.push({ w: f.w, r: f.r, at: Date.now(), ...(findFor(id) === 'body' ? {} : { spare: +b.n }) });
    const to = findFor(id) === 'weight' && +b.n >= 5 && f.tries.length < MOST_TRIES ? nextTry(id, f.w, ladder(id)?.filter(Boolean), incOf(id)) : null;
    if (to == null) findDone(); else { Object.assign(f, { step: 'rest', w: to, at: Date.now() }) } render(); scrollTo(0, 0) },
  findend() { findDone(); render(); scrollTo(0, 0) },
  findon() { const id = S.find.id; S.find = null; S.part = going()?.list.some(q => q.ex === id) ? 'plan' : null; S.pick = { id }; S.focus = 1; leave() },
};
