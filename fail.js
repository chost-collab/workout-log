'use strict';
// Until failure: a set carried on until no more good reps are possible. It is a normal set marked f, so it counts everywhere, and it
// also goes on the exercise's high score and can earn a medal.
const MEDALS = [['Iron', 'Beginner'], ['Bronze', 'Novice'], ['Silver', 'Intermediate'], ['Gold', 'Advanced'], ['Neon', 'Elite']];
/* What each level takes, for a man and a woman, from Beginner to Elite.
   Weights are the most that could be lifted once in kg (one dumbbell), for the body weights in STD_BW, rounded from strengthlevel.com, where
   the levels are better than about 5, 20, 50, 80 and 95 in 100 people who log their lifts. Reps are from there too.
   Push-ups go by age, from the American College of Sports Medicine's norms. Planks are from 471 students (PMC4096102): better than 10, 30, 50, 70 and 90 in 100.
   Wall sit and dead hang have no agreed standard, so those are rough. */
const STD_BW = [77, 62];
const STD = {
  'dumbbell-bench-press': [[17, 26, 38, 53, 69], [7, 13, 20, 30, 40]], 'biceps-curl': [[7, 13, 21, 31, 42], [4, 7, 12, 18, 25]], 'lateral-raise': [[4, 9, 16, 24, 34], [3, 6, 9, 13, 18]],
  'goblet-squat': [[14, 25, 40, 58, 79], [10, 17, 26, 37, 50]], 'overhead-press': [[13, 20, 30, 42, 55], [6, 10, 15, 21, 28]], 'dumbbell-row': [[17, 27, 42, 59, 78], [9, 14, 22, 30, 40]],
  'lat-pulldown': [[42, 60, 82, 107, 134], [23, 34, 47, 63, 80]], 'chest-press-machine': [[34, 56, 86, 121, 161], [11, 22, 37, 57, 79]], 'leg-press': [[96, 153, 227, 316, 414], [52, 94, 151, 222, 302]],
};
const STD_REPS = {
  'pull-up': [[1, 7, 13, 21, 30], [1, 2, 6, 12, 19]], dip: [[3, 10, 20, 31, 43], [1, 2, 9, 18, 29]], 'sit-up': [[5, 25, 54, 90, 133], [2, 15, 41, 76, 117]], 'bodyweight-squat': [[5, 23, 54, 92, 138], [3, 12, 38, 72, 114]],
  plank: [[62, 89, 110, 137, 201], [35, 58, 72, 95, 142]], 'wall-sit': [[30, 60, 90, 180, 270], [30, 60, 90, 180, 270]], 'dead-hang': [[15, 30, 60, 120, 180], [10, 25, 50, 100, 150]],
};
// Push-ups by the oldest age each row is for.
const PUSH = [[29, [20, 24, 30, 39, 47], [12, 17, 23, 30, 36]], [39, [15, 20, 25, 34, 41], [10, 14, 22, 30, 37]], [49, [12, 16, 21, 28, 34], [8, 11, 17, 24, 31]], [59, [9, 13, 18, 25, 31], [7, 10, 14, 21, 25]], [150, [6, 11, 17, 24, 30], [3, 5, 12, 19, 23]]];
const ROUGH = ['wall-sit', 'dead-hang'];
// Our own estimates for the rest: the exercise it is most like, and how much of that it takes.
const SAME = { 'chin-up': ['pull-up', 1.1], 'inverted-row': ['push-up', .7], 'bench-dip': ['push-up', 1], 'diamond-push-up': ['push-up', .7], 'pike-push-up': ['push-up', .5], crunch: ['sit-up', 1.1], 'bicycle-crunch': ['sit-up', 1], 'leg-raise': ['sit-up', .45], 'reverse-crunch': ['sit-up', .6], 'dead-bug': ['sit-up', .6], 'russian-twist': ['sit-up', 1], 'mountain-climber': ['sit-up', 1.2], 'plank-shoulder-tap': ['sit-up', .8], 'side-plank-lift': ['sit-up', .5], 'bench-knee-tuck': ['sit-up', .5], 'back-extension': ['sit-up', .5],
  'glute-bridge': ['bodyweight-squat', 1], 'single-leg-glute-bridge': ['bodyweight-squat', .4], 'donkey-kick': ['bodyweight-squat', .6], 'side-lying-leg-raise': ['bodyweight-squat', .6], 'single-leg-calf-raise': ['bodyweight-squat', .4], 'reverse-lunge': ['bodyweight-squat', .4], 'side-lunge': ['bodyweight-squat', .4], 'step-up': ['bodyweight-squat', .5], 'band-pull-apart': ['bodyweight-squat', .6], burpee: ['push-up', .7],
  'side-plank': ['plank', .55], 'hollow-hold': ['plank', .45], 'glute-bridge-hold': ['plank', 1], 'superman-hold': ['plank', .7] };
// The same for weights, by movement: with dumbbells, and on a machine or cable.
const SAME_W = { press: [['dumbbell-bench-press', .95], ['chest-press-machine', 1]], incline: [['dumbbell-bench-press', .9]], fly: [['dumbbell-bench-press', .5], ['chest-press-machine', .7]], pullover: [['dumbbell-bench-press', .7]], pulldown: [null, ['lat-pulldown', 1]], row: [['dumbbell-row', .9], ['lat-pulldown', 1]], upperback: [['dumbbell-row', .7]], shrug: [['dumbbell-row', 1.2]], overhead: [['overhead-press', .95], ['chest-press-machine', .6]],
  side: [['lateral-raise', 1]], front: [['lateral-raise', 1]], reardelt: [['lateral-raise', .85], ['lat-pulldown', .45]], biceps: [['biceps-curl', .9], ['lat-pulldown', .5]], forearm: [['biceps-curl', 1]], triceps: [['biceps-curl', .75], ['lat-pulldown', .5]], squat: [['goblet-squat', 1], ['leg-press', .7]], lunge: [['goblet-squat', .45]], hinge: [['goblet-squat', .9]], glute: [['goblet-squat', 1.1]], quad: [null, ['leg-press', .37]], ham: [['goblet-squat', .5], ['leg-press', .27]], calf: [['goblet-squat', 1]], hip: [null, ['leg-press', .4]], twist: [['goblet-squat', .5]], obliques: [['goblet-squat', .8]] };
// The random pick only takes moves that can be given up on alone, with nothing over the body and little that goes wrong when tired.
const SAFE = ['chest-press-machine', 'shoulder-press-machine', 'pec-fly-machine', 'lat-pulldown', 'seated-cable-row', 'machine-row', 'assisted-pull-up', 'triceps-extension', 'triceps-press-machine', 'cable-curl', 'biceps-curl-machine', 'cable-fly', 'face-pull', 'leg-extension', 'leg-curl', 'hip-abductor-machine',
  'push-up', 'diamond-push-up', 'pull-up', 'chin-up', 'inverted-row', 'biceps-curl', 'hammer-curl', 'incline-curl', 'concentration-curl', 'spider-curl', 'cross-body-curl', 'reverse-curl', 'lateral-raise', 'seated-lateral-raise', 'front-raise', 'chest-supported-row', 'chest-supported-reverse-fly', 'triceps-kickback', 'band-pull-apart',
  'bodyweight-squat', 'glute-bridge', 'single-leg-glute-bridge', 'calf-raise', 'single-leg-calf-raise', 'seated-calf-raise', 'donkey-kick', 'side-lying-leg-raise', 'sit-up', 'crunch', 'bicycle-crunch', 'reverse-crunch', 'leg-raise', 'russian-twist', 'dead-bug', 'plank', 'side-plank', 'wall-sit', 'glute-bridge-hold', 'hollow-hold'];
const LONG = 600; // a hold being timed ends by itself after 10 minutes
const LEAST = 5; // reps with a weight before any medal, so a heavy single isn't the way to win one
const safeToFail = id => SAFE.includes(bare(id));
// What to say before going to failure on anything else.
const careFor = id => { const n = needOf(ex(id) || {}), k = moveOf(id)?.[0]; return safeToFail(id) ? '' : /barbell/.test(n) || /barbell|smith|hack/.test(id) ? 'Only with safety bars set, or someone beside you.' : /press|incline|fly|overhead|pullover|triceps/.test(k) && !ex(id)?.body ? 'The weight is above you here, so stop while you can still lower it with control.' : 'Stop as soon as your back or balance starts to go.' };

// What someone's levels go by. Without their details it takes the middle of the two tables, at a usual body weight and age.
function fitWho() { const m = all('me').main, w = Object.entries(all('weights')).sort((a, b) => a[0] < b[0] ? 1 : -1)[0]?.[1], kg = w ? inKg(w) : m ? inKg(m) : 0; return { sex: m?.sex === 'm' ? 0 : m?.sex === 'f' ? 1 : -1, kg, age: m ? new Date().getFullYear() - m.y : 35, known: !!m } }
const mix2 = (t, sex) => sex < 0 ? t[0].map((v, i) => (v + t[1][i]) / 2) : t[sex];
// The five targets for an exercise at a weight: { n: [reps or seconds], rough }. Null when nothing fits. A target past 30 reps needs a heavier weight, so it is 0,
// and need has the lightest weight that would do.
function targets(id, w, who = fitWho()) {
  const b = bare(id), up = l => l.map(v => Math.max(1, Math.round(v))).map((v, i, a) => i ? Math.max(v, a[i - 1] + 1) : v); if (!b || helps(id)) return null;
  const body = !w, like = body ? SAME[b] : null, k = like?.[0] || b;
  if (body) { const t = k === 'push-up' ? mix2(PUSH.find(q => who.age <= q[0]).slice(1), who.sex) : STD_REPS[k] && mix2(STD_REPS[k], who.sex); if (!t) return null; const n = up(t.map(v => v * (like?.[1] || 1))); return { n: holds(id) ? n.map(v => v < 60 ? by5(v) : Math.round(v / 10) * 10) : n, rough: !!like || ROUGH.includes(k) } }
  if (holds(id) || ex(id)?.body) return null;
  const need = needOf(ex(id)), mach = /machine/.test(need), bar = /barbell/.test(need) && (!/dumbbell/.test(need) || onBar({ p: here()?.id, w, u: unit() })), m = bar ? null : STD[b] ? [b, 1] : SAME_W[moveOf(id)?.[0]]?.[mach ? 1 : 0]; if (!m) return null;
  const s = who.sex, ref = s < 0 ? (STD_BW[0] + STD_BW[1]) / 2 : STD_BW[s], size = ((who.kg || ref) / ref) ** .67, kg = inKg({ w, u: unit() });
  return { n: mix2(STD[m[0]], s).map(t => { const n = Math.max(LEAST, Math.ceil(30 * (t * m[1] * size / kg - 1) - 1e-9)); return n > 30 ? 0 : n }), need: mix2(STD[m[0]], s).map(t => Math.ceil(conv(t * m[1] * size / 2, 'kg') * 2) / 2), rough: !STD[b] }}
const medalFor = (id, w, r) => { const t = targets(id, w); return t ? t.n.findLastIndex(n => n && r >= n) : -1 };
// Every failure set, newest first, and the best of them. A medal is kept with its set, so it stays if body weight or age changes.
const failSets = id => groups().flatMap(g => g.sets.filter(s => s.f && (!id || s.ex === id))).sort((a, b) => b.t - a.t);
const asSet = s => ({ id: s.ex, w: conv(s.w, s.u), r: s.r });
const highOf = l => l.reduce((a, s) => !a || beats(asSet(s), asSet(a)) ? s : a, null);
const medalOf = l => Math.max(-1, ...l.map(s => s.m ?? -1));

/* The random pick. Each exercise gets a number from its name and how many workouts there have been, and the highest wins, so it is the
   same after a reload and only moves when the picked one is swapped away. again: how many times another was asked for. */
const luck = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0 };
const failOn = () => !!all('prefs').main?.fail;
function failPick(p) {
  if (!p) return ''; if (cur() && p.fail !== undefined) return p.fail; if (!failOn() || p.nofail) return '';
  const before = failSets()[0]?.ex, pairs = pairsIn(p).flat(), l = p.list.map(q => q.ex).filter(id => safeToFail(id) && last(id)), order = l.map(id => [id, luck(id + groups().length) / 2 ** 32 + (id === before ? -1 : 0) + (pairs.includes(id) ? -.5 : 0)]).sort((a, b) => b[1] - a[1]);
  return order.length ? order[(p.again || 0) % order.length][0] : ''}
// Where the pick goes when it is swapped or left out in the middle of a workout: to what replaced it, or to another with sets to go.
const failNext = (p, list, to) => { const done = doneNow(), l = list.map(q => q.ex).filter(id => safeToFail(id) && last(id) && doneOf(done, id) < list.find(q => q.ex === id).sets); return l.includes(to) ? to : l.sort((a, b) => luck(b + cur().id) - luck(a + cur().id))[0] || '' };
// Failure sets don't steer what comes next: 20 at the limit doesn't mean 3 sets of 20. Where there is nothing else, it goes by three quarters of them.
const eased = (id, r) => holds(id) ? by5(r * .75) : Math.max(1, Math.round(r * .75));
const maxOf = l => l.some(s => !s.f) ? l.filter(s => s.f).length : 0;
const withoutMax = (id, l) => maxOf(l) ? l.filter(s => !s.f) : l.map(s => s.f ? { w: s.w, r: eased(id, s.r) } : s);
function beforeMax(p) { if (!p?.f) return p; const l = groups().flatMap(g => g.sets.filter(s => s.ex === p.ex && !s.f)).sort((a, b) => b.t - a.t); return l[0] || { ...p, r: eased(p.ex, p.r) } }
// afterSet, for a plan with failure sets in it. The set that is to go until failure is never the one dropped.
function afterMax(id, done, q) {
  const n = done.filter(s => !s.f), s = done.at(-1);
  if (s.f) return { w: q.w == null ? s.w : conv(q.w, q.u), aim: q.aim, drop: false, why: 'same' };
  const a = afterSet(id, n, q.sets - (done.length - n.length), stepsAt(id)); return a.drop && cur()?.plan?.fail === id && q.sets - done.length < 2 ? { ...a, drop: false } : a }
const medalAs = m => m >= 0 ? { m } : {};
const timing = () => holdTest() || !!S.fail?.at;
const failNow = q => !!q && cur()?.plan?.fail === q.ex && q.done === q.sets - 1;

/* ---------- pages ---------- */
const medalPic = (i, off, cls = '') => `<svg class="mdl md${i} ${off ? 'off' : ''} ${cls}" viewBox="0 0 48 60" aria-hidden="true"><path class="rb" d="M10 0H22L30 22L20 27Z"/><path class="rb2" d="M38 0H26L18 22L28 27Z"/><circle cx="24" cy="40" r="19"/><circle class="in" cx="24" cy="40" r="14.5"/><path class="st" d="M24 30.500l2.900 6.100 6.600.900-4.800 4.600 1.200 6.600-5.900-3.200-5.900 3.200 1.200-6.600-4.800-4.600 6.600-.900z"/></svg>`;
const short2 = (id, n) => holds(id) ? n >= 60 ? clock(n) : n + 's' : n;
function medalRow(id, w, now, had = -1) { const t = targets(id, w); if (!t) return ''; return `<div class="mrow5">${MEDALS.map(([m, l], i) => { const n = t.n[i], on = i <= had || n && now >= n; return `<div class="${on ? 'on' : ''}">${medalPic(i, !on)}<b${n ? '' : ' class="need"'}>${n ? short2(id, n) : t.need[i] + ' ' + unit() + '+'}</b><small>${m}</small></div>` }).join('')}</div>` }
const whoLine = (id, w) => { const t = targets(id, w), k = fitWho(); if (!t) return 'There are no fitness levels for this one, so it’s all about your own high score.'; return (t.rough ? 'These levels are our estimate' : 'Levels from Beginner to Elite') + (k.known ? `, for your ${w ? 'sex and body weight' : bare(id) === 'push-up' ? 'age and sex' : 'sex'}.` : '. Add your details in Settings to fit them to you.') + (t.n.some(n => !n) ? ' Where it shows a weight, you’d need at least that much for the medal.' : '') };
function failPage(id) {
  if (S.fail?.id !== id) { const v = base(id), had = highOf(failSets(id)), w = ex(id).body && !holds(id) && !v.w ? 0 : weights(id, v).cur; S.fail = { id, w: w || 0, r: had && conv(had.w, had.u) === w ? had.r : v.r, at: 0 } }
  const f = S.fail, hs = failSets(id), high = highOf(hs), care = careFor(id), h = holds(id), wt = !ex(id).body || f.w > 0;
  if (f.at) return `${backBar()}<div class="pad ex find"><p class="kick">${esc(nameOf(id))}</p><h1 id="flsay">${Date.now() < f.at ? 'Get ready' : 'Hold on'}</h1><p class="soft">Tap Stop when you can’t hold it any more.</p><div class="hart fart">${pic(picKey(ex(id)))}</div><p class="bign" id="flclock">0:00</p><div id="flmed">${medalRow(id, f.w, (Date.now() - f.at) / 1000)}</div></div><div class="foot"><button class="go once" data-a="failstop" id="failstop">Stop</button></div>`;
  return `${backBar()}${notice()}<div class="pad ex find failp"><p class="kick">${esc(nameOf(id))}</p><h1>Until failure</h1><p class="soft">${h ? `Hold it until you can’t keep your shape${oneSide(id) ? ', on your weaker side' : ''}.` : `Keep going until you can’t do another good one${oneSide(id) ? ', on your weaker side' : ''}.`} Then ${h ? 'enter how long' : 'enter how many you did'}.</p>${care ? `<p class="freeb" id="care"><b>Take care with this one</b>${care}</p>` : ''}
   ${wt ? weightPick(id, f.w).replaceAll('data-a="findw"', 'data-a="failw"') : ''}
   <div class="cnt big"><button class="fill" data-a="failrep" data-n="${h ? -5 : -1}" id="flm" aria-label="Fewer">−</button><label><input id="flr" inputmode="numeric" autocomplete="off" value="${f.r}" aria-label="${h ? 'Seconds' : 'Reps'} you managed"><small>${h ? 'seconds' : 'reps'}</small></label><button class="fill" data-a="failrep" data-n="${h ? 5 : 1}" id="flp" aria-label="More">+</button></div>
   ${h ? '<button class="fill wide" data-a="failtime" id="failtime">Time it for me</button>' : ''}
   ${high ? `<p class="hs1">High score <b>${esc(fmt(high))}</b></p>` : '<p class="hs1">No high score yet</p>'}
   <div id="flmed">${medalRow(id, f.w, f.r)}</div><p class="small soft">${whoLine(id, f.w)}</p></div><div class="foot"><button class="go once" data-a="failsave" id="failsave">${cur() ? 'Save it' : 'Start a workout and save it'}</button>${failNow(going()?.list.find(q => q.ex === id)) ? '<button class="quiet wide" data-a="failskip" id="failskip">Do a normal set instead</button>' : ''}</div>`}
function failedPage() { const o = S.failed, id = o.set.ex, t = targets(id, conv(o.set.w, o.set.u)), nx = t?.n.findIndex((n, i) => i > o.m && n > o.set.r) ?? -1, up = o.m > o.hadM;
  return `<div class="earn failed">${up ? medalPic(o.m, 0, 'huge') : `<div class="hart fart">${pic(picKey(ex(id)))}</div>`}<p class="tag2">${up ? MEDALS[o.m][0] + ' medal' : o.best ? 'New high score' : 'Set saved'}</p><h1>${esc(fmt(o.set))}</h1><p class="soft">${esc(nameOf(id))}, until failure</p></div>
  <div class="pad"><section class="panel in"><h2>${up ? `That’s ${MEDALS[o.m][1].toLowerCase()} level` : o.best ? 'You beat your best' : 'Not a high score this time'}</h2><p>${o.high ? o.best ? `Your high score was ${esc(fmt(o.high))}.` : `Your high score is still ${esc(fmt(o.high))}.` : 'Your first high score for this one.'} ${nx >= 0 ? `Next is ${MEDALS[nx][0]}, at ${amount(id, t.n[nx])}${o.set.w ? ' with ' + weightText(o.set.w, o.set.u) : ''}.` : ''}</p>${medalRow(id, conv(o.set.w, o.set.u), o.set.r, o.m)}</section><p class="small soft" style="margin-top:12px">It counts as a normal set in your plan, history and totals too. <button class="lnk2" data-a="failundo" id="failundo">Not right? Change it</button></p></div><div class="foot"><button class="go once" data-a="failon" id="failon">Carry on</button></div>`}
// On an exercise's page.
function failRow(id, at) { if (!at || cur() && at.id !== here().id) return ''; const l = failSets(id), h = highOf(l), m = medalOf(l); return `<button class="row fill see flrow" data-a="failgo" data-id="${esc(id)}" data-p="${esc(at.id)}" id="failrow">${medalPic(Math.max(0, m), m < 0)}<span class="tx"><b>${h ? 'High score: ' + esc(fmt(h)) : 'Go until failure'}</b><small>${m >= 0 ? MEDALS[m][0] + ' medal. ' : ''}${h ? 'Tap to try and beat it' : 'See how many you can do, and win a medal'}</small></span><span aria-hidden="true">›</span></button>` }
// On the plan's page, before starting.
function failCard(p) { if (!failOn() || !p.list.length) return ''; const id = failPick(p); return `<section class="flcard" id="flcard">${medalPic(2, !id)}<div class="tx"><b>${id ? esc(nameOf(id)) + ' until failure' : p.nofail ? 'No failure set today' : 'Nothing here to go until failure on'}</b><small>${id ? 'Picked at random, for its last set' : p.nofail ? 'Every set is a normal one' : 'It only picks exercises you’ve done before that are safe to fail on alone'}</small>${id || p.nofail ? `<div class="btns">${id && p.list.filter(q => safeToFail(q.ex) && last(q.ex)).length > 1 ? '<button class="fill" data-a="failagain" id="failagain">Pick another</button>' : ''}<button class="fill" data-a="failnot" id="failnot">${id ? 'Not today' : 'Pick one after all'}</button></div>` : ''}</div></section>` }
const failSetting = () => `<section class="set"><button class="sw" role="switch" aria-checked="${failOn()}" data-a="failset" id="failset"><span class="tx"><b>Until failure in plans</b><small>One exercise in each plan, picked at random, ends with as many as you can do</small></span><i aria-hidden="true"></i></button></section>`;
// The tab in Awards.
function scoresTab() { const l = failSets(), ids = uniq(l.map(s => s.ex)).filter(ex), by = Object.fromEntries(ids.map(id => [id, l.filter(s => s.ex === id)])), md = id => medalOf(by[id]), n = MEDALS.map((_, i) => ids.filter(id => md(id) === i).length);
  return `<section class="panel" id="scores"><h2>Your medals</h2><div class="mrow5 tot">${MEDALS.map(([m, lv], i) => `<div class="${n[i] ? 'on' : ''}">${medalPic(i, !n[i])}<b>${n[i]}</b><small>${m}</small><small>${lv}</small></div>`).join('')}</div></section>
  <section class="panel"><h2>High scores</h2>${ids.length ? ids.sort((a, b) => md(b) - md(a) || by[b][0].t - by[a][0].t).map(id => { const h = highOf(by[id]), w = conv(h.w, h.u), t = targets(id, w), i = t ? t.n.findIndex((n, i) => i > md(id) && n > h.r) : -1, j = t && i < 0 ? t.n.findIndex((n, i) => i > md(id) && !n) : -1; return `<button class="mrw" data-a="go" data-v="ex/${esc(id)}" id="hs-${esc(id)}">${medalPic(Math.max(0, md(id)), md(id) < 0)}<span class="tx"><b>${esc(nameOf(id))}</b><small>${i >= 0 ? `${MEDALS[i][0]} at ${w ? weightText(w, unit()) + ' × ' + t.n[i] : amount(id, t.n[i])}` : j >= 0 ? `${MEDALS[j][0]} needs ${t.need[j]} ${unit()} or more` : md(id) === 4 ? 'Top medal' : 'Your best so far'}</small></span><span class="mbv">${esc(fmt(h))}</span></button>` }).join('') : '<p class="soft">Do a set until failure on any exercise and it goes here. Tap ? on its picture, then Go until failure.</p>'}</section><section class="panel"><h2>What the medals mean</h2><p>Iron is about where beginners are. Silver is better than half of the people who log this exercise, Gold about 8 in 10 and Neon about 19 in 20.</p><p class="small soft" style="margin-top:8px">Push-ups go by your age, planks by a study of students. Where nobody has published levels, we estimate them from a similar exercise and say so.</p></section>`}
// Medals won in the workout just finished.
const medalsWon = l => l.length ? `<section class="panel" id="emed"><h2>${plural(l.length, 'new medal')}</h2>${l.map(b => `<div class="mrw">${medalPic(b.m)}<span class="tx"><b>${esc(nameOf(b.id))}</b><small>${MEDALS[b.m][0]}, ${MEDALS[b.m][1].toLowerCase()} level</small></span><span class="mbv">+${b.pts}</span></div>`).join('')}</section>` : '';
// Keeps the clock and the medals going while a hold is timed. It goes by the time it began, so it stays right after a reload.
let failT; function failTick() { clearInterval(failT); failT = setInterval(() => { const el = $('flclock'), f = S.fail; if (!el || !f?.at) return clearInterval(failT); const s = (Date.now() - f.at) / 1000, n = Math.floor(s), t = s < 0 ? String(Math.ceil(-s)) : clock(n), say = s < 0 ? 'Get ready' : 'Hold on'; if (s >= LONG) return FAIL_ACTS.failstop(); if ($('flsay').textContent !== say) $('flsay').textContent = say; if (el.textContent === t) return; el.textContent = t; $('flmed').innerHTML = medalRow(f.id, f.w, n) }, 200) }
// Going back gives up a hold being timed, and lets the screen turn off again.
function leftFail() { if (S.fail && route() !== 'fail/' + S.fail.id) { if (S.fail.at) awake?.release().catch(() => {}); S.fail = null } }
const mostOf = id => holds(id) ? 1800 : 500;
function failTyped(t) { const f = S.fail; t.value = t.value.replace(/\D/g, '').slice(0, 4); f.r = Math.min(mostOf(f.id), +t.value || 0); $('flmed').innerHTML = medalRow(f.id, f.w, f.r); keepDraft() }
const FAIL_ACTS = {
  failset() { setPref({ fail: failOn() ? 0 : 1 }); render() },
  failagain() { S.plan = { ...S.plan, again: (S.plan.again || 0) + 1 }; render() },
  failnot() { S.plan = { ...S.plan, nofail: !S.plan.nofail }; render() },
  failgo(b) { S.fail = null; S.pick = null; if (b.p && !cur()) setPref({ place: b.p }); go('fail/' + b.id) },
  failw(b) { S.fail.w = +b.n; render() },
  failrep(b) { const f = S.fail; f.r = Math.max(1, Math.min(mostOf(f.id), f.r + +b.n)); render() },
  failtime() { S.fail.at = Date.now() + READY * 1000; render(); scrollTo(0, 0); stayOn() },
  failstop() { const f = S.fail, n = Math.floor((Date.now() - f.at) / 1000); awake?.release().catch(() => {}); f.at = 0; if (n > 0) f.r = Math.min(LONG, n); render() },
  failsave() { const f = S.fail, id = f.id; if (!f.r) return $('flr').focus(); if (!cur()) begin(here()); const hs = failSets(id), high = highOf(hs), hadM = medalOf(hs), w = cur(), sid = uid(), m = medalFor(id, f.w, f.r), set = { p: w.p, s: w.id, ex: id, n: nameOf(id), w: f.w, r: f.r, u: unit(), t: Date.now(), f: 1, ...medalAs(m) }, d = dayId(), plan = w.plan;
    putSet(d, sid, set); setSaved(id); const n = adjust(sid, id); S.failed = { d, sid, plan, done: n?.done, set, m, hadM, high, best: !high || beats(asSet(set), asSet(high)) }; S.fail = null; swap('failed'); scrollTo(0, 0) },
  failundo() { const { d, sid, plan, set } = S.failed; if (plan) setPlan(set.s, plan); changeSet(d, sid, null); S.failed = null; S.fail = { id: set.ex, w: conv(set.w, set.u), r: set.r, at: 0 }; swap('fail/' + set.ex); scrollTo(0, 0) },
  failskip() { const w = cur(), id = S.fail.id; setPlan(w.id, { ...w.plan, fail: '' }); S.fail = null; S.part = 'plan'; S.pick = { id }; S.focus = 1; leave() },
  failon() { const id = S.failed.set.ex; if (S.failed.done && canBeBusy(here())) S.then = 'next'; S.failed = null; S.part = going()?.list.some(q => q.ex === id) ? 'plan' : null; leave() },
};
