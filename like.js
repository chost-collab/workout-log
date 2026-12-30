'use strict';
// Targets from similar exercises. How heavy one exercise is next to another comes from the strength tables in fail.js, so someone at
// 80% of the table on one press is taken to be near 80% on another. It is always kept on the light side, more so the less alike they are.
const RECENT = 56, RUSTY = 21; // days
const isBar = s => /barbell/.test(needOf(ex(s.ex) || {})) && (!/dumbbell/.test(needOf(ex(s.ex))) || onBar(s));
const kindOf = id => /machine/.test(needOf(ex(id) || {})) ? 1 : 0;
// The tables in fail.js give some exercises the same number as an easier or harder one, which is near enough for a medal but too heavy to start on.
// Single-leg deadlift, kickback, upright row and reverse curl against strengthlevel.com, the rest our own guesses, on the light side.
const FIT = { 'single-leg-romanian-deadlift': .8, 'renegade-row': .6, 'standing-upward-fly': .75, 'triceps-kickback': .7, 'lying-triceps-extension': .75, 'bench-triceps-extension': .75, 'upright-row': 1.5, 'incline-y-raise': .4, 'reverse-curl': .84 };
function tableOf(id) { const b = bare(id); if (!b || helps(id) || holds(id) || /^(barbell|smith)/.test(needOf(ex(id) || {})) && !/dumbbell/.test(needOf(ex(id)))) return null;
  if (ex(id)?.body) { const k = SAME[b]?.[0] || b, n = SAME[b]?.[1] || 1, t = k === 'push-up' ? PUSH[1].slice(1) : STD_REPS[k]; return t ? { v: mix2(t, fitWho().sex)[2] * n, k } : null }
  const m = STD[b] ? [b, 1] : SAME_W[moveOf(id)?.[0]]?.[kindOf(id)]; return m ? { v: mix2(STD[m[0]], fitWho().sex)[2] * m[1] * (FIT[b] || 1), k: 'w' } : null }
// How alike two exercises are, from 0 to 1.
function alike(a, b) {
  const m = moveOf(a)?.[0], n = moveOf(b)?.[0], x = trainsOf(a), y = trainsOf(b); if (!m || !n || a === b) return 0;
  const near = m === n ? 1 : (LIKE[m] || []).includes(n) ? .7 : Object.keys(x).some(k => x[k] >= 1 && y[k] >= 1) ? .5
    // Kinds of push-up, and the like, are close whichever muscle comes first.
    : ex(a)?.body && ex(b)?.body && Object.keys(x).some(k => y[k]) && tableOf(a)?.k === tableOf(b)?.k ? .5 : 0;
  return near * (kindOf(a) === kindOf(b) ? 1 : .6) }
// The sets of an exercise in one workout, with the reps left out by easing put back.
const fullSets = (id, g) => uneased(id, g.sets.filter(s => s.ex === id), own(all('workouts'), g.id)?.plan?.list.find(q => q.ex === id));
// The best set of an exercise between two times, as an estimated one-rep best, or as reps without a weight. Sets with a barbell are left out.
const maxIn = (id, from, to = Infinity) => Math.max(0, ...groups().filter(g => !g.live || to === Infinity).flatMap(g => fullSets(id, g)).filter(s => s.t >= from && s.t < to && !isBar(s) && !(ex(id)?.body && s.w)).map(s => strength({ id, w: conv(s.w, s.u), r: s.r })));
// The weight and reps for an estimated best, with about 2 reps to spare. full: the same before it was made lighter to be safe.
function fromMax(id, e, full = e) {
  const [lo, hi] = rangeFor(id); if (ex(id).body) return { w: null, aim: Math.max(1, Math.min(hi, Math.floor(e))) };
  const want = e / (1 + (lo + 4) / 30), l = ladder(id)?.filter(Boolean), inc = incOf(id), w = l?.length ? lightest(l, want) : Math.max(inc, Math.floor(want / inc + 1e-9) * inc), { up } = stepsAt(id)(w), can = Math.floor((e / w - 1) * 30) - 2;
  // This one is far too light to be work (over 30 reps, as in noEasier) and the next one up can be done for a few: fewer reps with that, as with 4 and 10 kg.
  // Whether it can be done goes by the full estimate, how many to ask for by halfway between the two.
  const few = x => Math.floor((x / up - 1) * 30) - 2; if (up !== null && (e / w - 1) * 30 > 30 && few(full) >= 5) return { w: up, aim: Math.max(4, Math.min(few((e + full) / 2), hi)) };
  // Even the lightest one here is on the heavy side: fewer reps with it.
  if (w > want * 1.15) return { w, aim: Math.max(3, Math.min(lo, can)) };
  return { w, aim: Math.max(lo, Math.min(up !== null && bigStep(w, up) ? hi + 3 : hi, can)) } }
// Up to three similar exercises done in the last so many days, most alike first.
const likes = (id, days) => { const t = tableOf(id); return t ? uniq(listDayAll()).filter(o => alike(id, o) >= .3 && tableOf(o)?.k === t.k).map(o => ({ id: o, a: alike(id, o), e: maxIn(o, Date.now() - days * DAY) })).filter(o => o.e).sort((x, y) => y.a - x.a).slice(0, 3) : [] };
// Where to start an exercise never done before, or null when nothing similar has been done lately.
function borrow(id) {
  const l = likes(id, RECENT), t = tableOf(id); if (!l.length) return null;
  const at = sum(l.map(o => o.e / tableOf(o.id).v * o.a)) / sum(l.map(o => o.a)), best = at * t.v, safe = best * (.75 + .15 * l[0].a), q = fromMax(id, safe, l[0].a >= .7 ? best : safe);
  // Even the lightest one here looks too heavy for 3 reps: start as any new exercise, with the test.
  if (q.w && (best / q.w - 1) * 30 < 3) return null;
  return q.w && isBar({ ex: id, p: here()?.id, w: q.w, u: unit() }) ? null : { ...q, why: 'like', like: l.map(o => o.id) } }
// After a few weeks away: by what similar exercises have done since, or else about 3% less for each week past the third, 20% at most.
// g: the last workout with it, here if there is one, as q goes by. at: when it was last done anywhere. q: what would be suggested without the break.
// Null when the break makes no difference.
function rusty(id, g, at, q) {
  const days = Math.floor((Date.now() - at) / DAY); if (days < RUSTY || holds(id) || helps(id) || ex(id).body && q.was) return null;
  const mine = fullSets(id, g), bar = isBar(mine.at(-1)), old = Math.max(0, ...mine.filter(s => isBar(s) === bar && !(ex(id).body && s.w)).map(s => strength({ id, w: conv(s.w, s.u), r: s.r }))); if (!old) return null;
  // Building up reps past the range: the same weight, and fewer of them.
  const past = /^(climb|max)$/.test(q.why);
  const l = bar ? [] : likes(id, RUSTY).map(o => ({ ...o, was: maxIn(o.id, g.at - 14 * DAY, g.at + 7 * DAY) })).filter(o => o.was), f = l.length ? Math.max(.85, Math.min(1.1, sum(l.map(o => o.e / o.was * o.a)) / sum(l.map(o => o.a)))) : 1 - Math.min(.2, (days / 7 - 3) * .03);
  const low = Math.min(...mine.map(s => s.r)); const mean = sum(mine.map(s => s.r)) / mine.length, eased = Math.floor(ex(id).body ? mean * f : ((1 + mean / 30) * f - 1) * 30);
  if (past && (f > 1 || eased >= rangeFor(id)[0])) return f <= 1 && eased < q.aim ? { w: q.w, aim: eased, why: 'rusty', days, f: Math.round(f * 100) / 100, was: q.was, like: l.map(o => o.id) } : null;
  let n = fromMax(id, old * f); if (ex(id).body) n.w = q.w;
  // Never down to a far lighter weight: the same one for a rep or so less.
  else if (n.w < q.was && noEasier(q.was, low, n.w)) n = { w: q.was, aim: Math.max(1, Math.min(low, Math.floor((old * f / q.was - 1) * 30) - 1)) };
  const power = o => strength({ id, w: o.w || 0, r: o.aim }); if (f <= 1 ? power(n) >= power(q) : power(n) <= power(q)) return null;
  return { ...n, why: 'rusty', days, f: Math.round(f * 100) / 100, was: q.was, like: (f > 1 ? l.filter(o => o.e > o.was) : l).map(o => o.id) } }
// The next step up from each exercise once it is maxed out, best first. Picked by hand: the strength tables alone sent a glute bridge to a donkey kick
// and a press to a row. One that isn't here, such as a lateral raise, has no harder version worth offering, only heavier dumbbells.
const NEXT = {
  'push-up': ['diamond-push-up', 'pike-push-up'], 'diamond-push-up': ['pike-push-up', 'dip'], 'bench-dip': ['dip', 'diamond-push-up'], 'inverted-row': ['pull-up', 'chin-up'], 'chin-up': ['pull-up'],
  'incline-dumbbell-press': ['incline-fly', 'bench-fly', 'floor-fly'], 'dumbbell-bench-press': ['bench-fly', 'incline-fly', 'floor-fly'], 'decline-dumbbell-press': ['bench-fly', 'floor-fly'], 'dumbbell-floor-press': ['floor-fly', 'bench-fly'], 'squeeze-press': ['floor-fly', 'bench-fly'], 'single-arm-floor-press': ['floor-fly', 'bench-fly'], 'bridge-floor-press': ['floor-fly', 'bench-fly'], 'floor-fly': ['bench-fly'], 'floor-pullover': ['bench-pullover'],
  'overhead-press': ['lateral-raise', 'seated-lateral-raise', 'pike-push-up'], 'arnold-press': ['lateral-raise', 'seated-lateral-raise', 'pike-push-up'], 'seated-shoulder-press': ['seated-lateral-raise', 'lateral-raise', 'pike-push-up'], 'half-kneeling-press': ['lateral-raise', 'seated-lateral-raise', 'pike-push-up'], 'upright-row': ['lateral-raise', 'seated-lateral-raise'],
  'dumbbell-row': ['renegade-row'], 'bent-over-row': ['renegade-row'], 'chest-supported-row': ['renegade-row'], 'wide-elbow-row': ['reverse-fly', 'chest-supported-reverse-fly'], 'reverse-fly': ['incline-y-raise'], 'chest-supported-reverse-fly': ['incline-y-raise'], 'band-pull-apart': ['reverse-fly'],
  'biceps-curl': ['incline-curl', 'concentration-curl', 'reverse-curl'], 'hammer-curl': ['reverse-curl'], 'cross-body-curl': ['reverse-curl'], 'overhead-triceps-extension': ['lying-triceps-extension', 'bench-triceps-extension'],
  'goblet-squat': ['bulgarian-split-squat', 'dumbbell-split-squat'], 'sumo-squat': ['bulgarian-split-squat', 'dumbbell-split-squat'], 'dumbbell-split-squat': ['bulgarian-split-squat'], 'bodyweight-squat': ['step-up', 'reverse-lunge', 'side-lunge'], 'step-up': ['reverse-lunge', 'dumbbell-split-squat'], 'reverse-lunge': ['dumbbell-split-squat', 'bulgarian-split-squat'], 'side-lunge': ['dumbbell-split-squat', 'bulgarian-split-squat'],
  'romanian-deadlift': ['single-leg-romanian-deadlift'], 'dumbbell-deadlift': ['single-leg-romanian-deadlift'], 'dumbbell-hip-thrust': ['single-leg-romanian-deadlift'], 'glute-bridge': ['single-leg-glute-bridge', 'dumbbell-hip-thrust'], 'donkey-kick': ['single-leg-glute-bridge'], 'single-leg-glute-bridge': ['dumbbell-hip-thrust'], 'calf-raise': ['single-leg-calf-raise'], 'seated-calf-raise': ['single-leg-calf-raise'],
  crunch: ['sit-up', 'reverse-crunch'], 'sit-up': ['reverse-crunch', 'leg-raise'], 'reverse-crunch': ['leg-raise'], 'dead-bug': ['leg-raise'], 'bicycle-crunch': ['side-plank-lift'], 'russian-twist': ['side-plank-lift'] };
// The first of those that is here, fits the bench, and isn't in the plan already or maxed out itself, or ''.
function harder(id, p = planOpen()) {
  const c = here(), l = c && NEXT[bare(id)]; if (!l) return ''; const have = haveAt(c, p?.mat);
  return l.map(n => have.find(e => bare(e.id) === n)).find(e => e && benchOk(e, p?.bench) && !p?.list.some(q => q.ex === e.id) && planItem(e.id, 3).why !== 'max')?.id || '' }
const startsAt = q => q.w ? `Starts at ${weightText(q.w, q.u)}. ` : q.why === 'new' ? '' : `Starts at ${plural(q.aim, 'rep')}. `;
const nameList = l => listOf(l.map(i => nameOf(i).toLowerCase()));

/* Easing for tired muscles. When an exercise comes in short of its target, the ones not started yet that use the same muscles ask for 1 to 3
   fewer reps at the same weight. It is worked out from the sets each time, so correcting a set corrects it, and kept with an exercise once it
   is started: eased is how many fewer, and goal the reps it would have asked for. */
const FEWEST = 5; // reps an exercise is never eased below
// Exercises in the workout going on that came in short, as { id, by: reps a set }. Sets at another weight are turned into reps at the planned one.
function shortOnes(p) {
  if (!p || p.full) return []; const l = doneNow(), by = new Map();
  for (const o of p.log) { const s = l.find(s => s.id === o.s); if (s && !holds(s.ex)) by.set(s.ex, [...(by.get(s.ex) || []), { ...o, s }]) }
  return [...by].flatMap(([id, l]) => {
    // Falling short on one never done before says the target was a guess, not that anyone is tired.
    const w = l[0].w ? conv(l[0].w, l[0].u) : 0, aim = l[0].aim, sets = l.filter(o => !o.s.f); if (sets.length < 2 || helps(id) || !groups().some(g => !g.live && g.sets.some(s => s.ex === id))) return [];
    const reps = sets.map(({ s }) => { const k = conv(s.w, s.u); return k === w ? s.r : w && k ? Math.max(0, (k * (1 + s.r / 30) / w - 1) * 30) : null }).filter(r => r !== null), short = aim - sum(reps) / (reps.length || 1);
    return reps.length > 1 && short >= 1.5 ? [{ id, by: short }] : [] }) }
const sharedBy = (a, b) => { const x = trainsOf(a), y = trainsOf(b); return Math.max(0, ...Object.keys(x).map(k => Math.min(x[k], y[k] || 0))) };
// How many fewer reps to ask for on one not started yet: more the shorter those sets were, and the more it shares with them.
const easeBy = (id, aim, short) => holds(id) || helps(id) ? 0 : Math.max(0, Math.min(3, aim - FEWEST, Math.round(Math.max(0, ...short.map(o => o.id === id ? 0 : o.by * sharedBy(o.id, id))))));
// afterMax for an eased exercise: getting the reps it was eased to isn't falling short.
function afterEased(id, done, q) {
  const s = done.at(-1), [lo, hi] = rangeFor(id), high = a => (/^(climb|max)$/.test(q.why) || q.why === 'rusty' && stepsAt(id)(s.w).up === null) && a.why === 'same' && s.r > hi ? { ...a, aim: Math.min(topReps(id), s.r) } : a; // building up past the range
  if (!q.eased || s.f) return s.f ? afterMax(id, done, q) : high(afterMax(id, done, q));
  const a = afterMax(id, done.map(s => s.f || s.r >= lo ? s : { ...s, r: Math.min(lo, s.r + q.eased) }), q);
  return s.r < lo && a.w === s.w ? { ...a, aim: a.why === 'hard' ? Math.max(1, lo - q.eased) : s.r } : high(a) }
// An eased exercise's sets as they count towards next time: the reps left out on purpose don't lower the next target.
const uneased = (id, l, q) => q?.eased && q.goal ? l.map(s => s.f ? s : ({ ...s, r: Math.max(s.r, Math.min(s.r + q.eased, Math.max(rangeFor(id)[0], q.goal - ({ max: 0, climb: 2 }[q.why] ?? 1)))) })) : l;
function easeCard(pl) {
  const l = pl?.left.filter(q => q.eased && !q.done) || []; if (!l.length || pl.left[0].done) return '';
  const o = shortOnes(pl).sort((a, b) => b.by - a.by).find(o => l.some(q => sharedBy(o.id, q.ex))); if (!o) return '';
  return `<section class="offer warm" id="tired"><p>${plural(l.length, 'exercise')} eased</p><small>You were about ${plural(Math.round(o.by), 'rep')} a set under on ${esc(nameList([o.id]))}, so ${l.length === 1 ? 'one that uses' : 'the ones that use'} the same muscles ask${l.length === 1 ? 's' : ''} for fewer.</small><div><button class="more" data-a="fulltargets" id="fulltargets">Keep the full targets</button></div></section>` }
