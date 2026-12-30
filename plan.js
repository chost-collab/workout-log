'use strict';
// Planned workouts: works out a list of exercises from what a place has, how long there is, and what to swap for what.
// Everything runs on the phone. Exercise ids here have no x- or u- in front.
// id: [movement, uses several joints (1) or one (0), how good a first pick (3 best, 0 never picked, only offered as a swap)]
const MOVES = {
  'chest-press-machine': ['press', 1, 3], 'bench-press': ['press', 1, 3], 'dumbbell-bench-press': ['press', 1, 3], 'dumbbell-floor-press': ['press', 1, 2], 'push-up': ['press', 1, 2], 'dip': ['press', 1, 1], 'squeeze-press': ['press', 1, 1], 'single-arm-floor-press': ['press', 1, 1], 'bridge-floor-press': ['press', 1, 1], 'decline-dumbbell-press': ['press', 1, 1], 'decline-bench-press': ['press', 1, 1],
  'incline-dumbbell-press': ['incline', 1, 3], 'incline-bench-press': ['incline', 1, 2],
  'pec-fly-machine': ['fly', 0, 3], 'cable-fly': ['fly', 0, 3], 'bench-fly': ['fly', 0, 2], 'floor-fly': ['fly', 0, 2], 'incline-fly': ['fly', 0, 1], 'standing-upward-fly': ['fly', 0, 1], 'floor-pullover': ['pullover', 0, 1], 'bench-pullover': ['pullover', 0, 1],
  'lat-pulldown': ['pulldown', 1, 3], 'assisted-pull-up': ['pulldown', 1, 2], 'pull-up': ['pulldown', 1, 1], 'chin-up': ['pulldown', 1, 1],
  'seated-cable-row': ['row', 1, 3], 'machine-row': ['row', 1, 3], 'dumbbell-row': ['row', 1, 3], 'chest-supported-row': ['row', 1, 2], 'bent-over-row': ['row', 1, 2], 'barbell-row': ['row', 1, 2], 'inverted-row': ['row', 1, 1], 'renegade-row': ['row', 1, 0],
  'wide-elbow-row': ['upperback', 1, 2], 'chest-supported-reverse-fly': ['reardelt', 0, 2], 'reverse-fly': ['reardelt', 0, 2], 'dumbbell-shrug': ['shrug', 0, 1], 'back-extension': ['lowback', 0, 2], 'dumbbell-deadlift': ['hinge', 1, 2],
  'shoulder-press-machine': ['overhead', 1, 3], 'overhead-press': ['overhead', 1, 3], 'seated-shoulder-press': ['overhead', 1, 3], 'arnold-press': ['overhead', 1, 2], 'half-kneeling-press': ['overhead', 1, 1], 'pike-push-up': ['overhead', 1, 1],
  'lateral-raise': ['side', 0, 3], 'seated-lateral-raise': ['side', 0, 2], 'upright-row': ['side', 1, 0], 'face-pull': ['reardelt', 0, 3], 'band-pull-apart': ['reardelt', 0, 2], 'incline-y-raise': ['reardelt', 0, 1], 'front-raise': ['front', 0, 1],
  'biceps-curl': ['biceps', 0, 3], 'biceps-curl-machine': ['biceps', 0, 3], 'cable-curl': ['biceps', 0, 3], 'incline-curl': ['biceps', 0, 2], 'concentration-curl': ['biceps', 0, 2], 'spider-curl': ['biceps', 0, 1], 'hammer-curl': ['forearm', 0, 3], 'cross-body-curl': ['forearm', 0, 1], 'reverse-curl': ['forearm', 0, 1],
  'triceps-extension': ['triceps', 0, 3], 'triceps-press-machine': ['triceps', 0, 3], 'overhead-triceps-extension': ['triceps', 0, 3], 'lying-triceps-extension': ['triceps', 0, 2], 'bench-triceps-extension': ['triceps', 0, 2], 'triceps-kickback': ['triceps', 0, 1], 'bench-dip': ['triceps', 1, 1], 'diamond-push-up': ['triceps', 1, 1],
  'leg-press': ['squat', 1, 3], 'goblet-squat': ['squat', 1, 3], 'back-squat': ['squat', 1, 3], 'smith-machine-squat': ['squat', 1, 2], 'hack-squat-machine': ['squat', 1, 2], 'squat-lunge-machine': ['squat', 1, 1], 'front-squat': ['squat', 1, 1], 'bodyweight-squat': ['squat', 1, 1],
  'reverse-lunge': ['lunge', 1, 2], 'bulgarian-split-squat': ['lunge', 1, 2], 'step-up': ['lunge', 1, 2], 'sled-push': ['lunge', 1, 0],
  'romanian-deadlift': ['hinge', 1, 3], 'deadlift': ['hinge', 1, 2], 'trap-bar-deadlift': ['hinge', 1, 2], 'kettlebell-swing': ['hinge', 1, 0], 'hip-thrust': ['glute', 1, 2], 'dumbbell-hip-thrust': ['glute', 1, 2], 'glute-bridge': ['glute', 1, 1],
  'leg-extension': ['quad', 0, 3], 'leg-curl': ['ham', 0, 3], 'calf-raise': ['calf', 0, 3], 'single-leg-calf-raise': ['calf', 0, 2], 'hip-abductor-machine': ['hip', 0, 1],
  'sit-up': ['crunch', 0, 3], 'leg-raise': ['legraise', 0, 3], 'russian-twist': ['twist', 0, 3], 'crunch': ['crunch', 0, 2], 'reverse-crunch': ['legraise', 0, 2], 'bench-knee-tuck': ['legraise', 0, 2], 'bicycle-crunch': ['twist', 0, 2], 'dumbbell-woodchop': ['twist', 0, 2],
  'dead-bug': ['brace', 0, 2], 'plank-shoulder-tap': ['brace', 0, 2], 'mountain-climber': ['brace', 0, 1], 'side-plank-lift': ['obliques', 0, 2], 'dumbbell-side-bend': ['obliques', 0, 2],
  'dumbbell-split-squat': ['lunge', 1, 2], 'side-lunge': ['lunge', 1, 1], 'sumo-squat': ['squat', 1, 2], 'single-leg-romanian-deadlift': ['hinge', 1, 2], 'single-leg-glute-bridge': ['glute', 1, 1], 'dumbbell-leg-curl': ['ham', 0, 2], 'seated-calf-raise': ['calf', 0, 2], 'donkey-kick': ['glute', 0, 1], 'side-lying-leg-raise': ['hip', 0, 1],
  'plank': ['brace', 0, 3], 'side-plank': ['obliques', 0, 1], 'hollow-hold': ['brace', 0, 1], 'wall-sit': ['quad', 0, 0], 'glute-bridge-hold': ['glute', 0, 0], 'superman-hold': ['lowback', 0, 0], 'dead-hang': ['grip', 0, 0], 'dumbbell-hold': ['grip', 0, 0],
  'burpee': ['whole', 1, 0], 'wall-ball': ['whole', 1, 0],
};
// Done one side at a time, so each set takes longer.
const ONE_SIDE = ['dumbbell-row', 'bulgarian-split-squat', 'reverse-lunge', 'step-up', 'single-leg-calf-raise', 'cross-body-curl', 'concentration-curl', 'renegade-row', 'half-kneeling-press', 'single-arm-floor-press', 'dumbbell-split-squat', 'side-lunge', 'single-leg-romanian-deadlift', 'single-leg-glute-bridge', 'donkey-kick', 'side-lying-leg-raise', 'side-plank-lift', 'dumbbell-side-bend', 'dumbbell-woodchop', 'side-plank'];
// What each area needs, most useful first. Each entry lists movements to try in order.
const AREAS = {
  Legs: [['squat', 'lunge'], ['hinge', 'glute', 'ham'], ['quad', 'lunge'], ['ham', 'glute'], ['calf', 'glute', 'hip'], ['glute', 'hip', 'ham'], ['lunge', 'squat'], ['hip', 'calf', 'glute']],
  Chest: [['press', 'incline'], ['incline', 'fly'], ['fly', 'press'], ['press', 'pullover'], ['pullover', 'fly'], ['press', 'incline'], ['fly', 'incline'], ['press', 'pullover']],
  Back: [['pulldown', 'row'], ['row', 'upperback'], ['upperback', 'reardelt', 'row'], ['lowback', 'hinge', 'reardelt'], ['reardelt', 'row', 'shrug'], ['pulldown', 'row'], ['row', 'upperback', 'shrug'], ['shrug', 'hinge', 'pulldown']],
  Shoulders: [['overhead'], ['side'], ['reardelt', 'front'], ['overhead', 'side', 'front'], ['side', 'front'], ['reardelt', 'front'], ['overhead', 'side'], ['front', 'side', 'reardelt']],
  Arms: [['biceps', 'forearm'], ['triceps'], ['forearm', 'biceps'], ['triceps'], ['biceps', 'triceps'], ['triceps', 'forearm'], ['forearm', 'biceps'], ['triceps', 'biceps']],
  Core: [['crunch', 'brace'], ['legraise', 'brace'], ['twist', 'obliques'], ['brace', 'crunch'], ['obliques', 'twist'], ['legraise', 'crunch'], ['twist', 'brace'], ['brace', 'crunch', 'obliques']],
};
// Movements that train much the same muscles.
const LIKE = { press: ['incline', 'fly'], incline: ['press', 'fly'], fly: ['press', 'incline', 'pullover'], pullover: ['fly'], pulldown: ['row'], row: ['pulldown', 'upperback'], upperback: ['reardelt', 'row'], reardelt: ['upperback'], shrug: ['upperback'], lowback: ['hinge'], hinge: ['glute', 'ham', 'lowback'], glute: ['hinge', 'ham'], ham: ['hinge', 'glute'], overhead: ['side', 'front'], side: ['overhead'], front: ['overhead'], biceps: ['forearm'], forearm: ['biceps', 'grip'], grip: ['forearm'], triceps: [], squat: ['lunge', 'quad'], lunge: ['squat', 'quad'], quad: ['squat', 'lunge'], calf: [], hip: ['glute'], crunch: ['legraise', 'twist', 'brace'], legraise: ['crunch', 'twist'], twist: ['crunch', 'legraise'], whole: [], brace: ['crunch', 'legraise'], obliques: ['twist'] };
const TIMES = [[0, 'Any'], [20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '60 min']];

// Only built-in exercises have a movement. The user's own have none, so they are never picked or recommended.
const bare = id => KNOWN.some(x => x.id === id) ? id.slice(2) : '';
const moveOf = id => Object.hasOwn(MOVES, bare(id)) ? MOVES[bare(id)] : null;
const oneSide = id => ONE_SIDE.includes(bare(id));
// Seconds of rest: the length picked in the app, or by the exercise when that is 0 (count up).
let chosenRest = 0;
const restFor = id => chosenRest || (moveOf(id)?.[1] ? 120 : 90);
// Timed holds. Their sets keep seconds in r, so everything below works in seconds for them.
const holds = id => !!KNOWN.find(x => x.id === id)?.hold;
const newAim = id => holds(id) ? (['plank', 'dead-hang', 'wall-sit', 'glute-bridge-hold', 'dumbbell-hold'].includes(bare(id)) ? 30 : 20) : rangeFor(id)[0] + 2;
const rangeFor = id => KNOWN.find(x => x.id === id)?.range || (holds(id) ? [20, 60] : KNOWN.find(x => x.id === id)?.body ? [8, 15] : !moveOf(id) || moveOf(id)[1] ? [8, 12] : [10, 15]);
const repsFor = id => rangeFor(id).join(' to ') + (holds(id) ? ' sec' : '');
// On these the weight helps, so a harder set has less of it.
const HELPS = ['assisted-pull-up'], helps = id => HELPS.includes(bare(id));
// About 4 seconds a rep, on both sides where needed, plus rest.
const setTime = id => (oneSide(id) ? 80 : 40) + restFor(id);
// Adds time for each exercise to set up and do a light warm-up set, and half as much to move to the next. That is 2 minutes, or 20 seconds on the mat. list: [{ ex, sets }]
let setUp = 120;
const planTime = list => list.reduce((t, e) => t + setUp + e.sets * setTime(e.ex) - restFor(e.ex), 0) + Math.max(0, list.length - 1) * setUp / 2;
const planMins = list => Math.max(1, Math.ceil(planTime(list) / 60));
// The areas there are exercises for. have: [{ id, part }]
const areasFor = have => Object.keys(AREAS).filter(a => have.some(e => e.part === a && moveOf(e.id)?.[2]));

// bench: the one position to keep it in, or '' for any. An entry in have with a bench list ({ id, part, bench: ['bench-flat'] }) needs one of those.
const benchOk = (e, bench) => !bench || !e.bench || e.bench.includes(bench);

// limit: minutes, or 0 for any length. Favourites and exercises done before (known) are picked more often.
function makePlan(areas, limit, all, favs = [], known = [], bench = '') {
  const have = all.filter(e => benchOk(e, bench)), benched = have.filter(e => bench && e.bench).map(e => e.id); // the bench is out, so use it
  const n = areas.length, used = new Set(), queue = [], most = limit ? (n === 1 ? (limit > 45 ? 8 : 5) : 8) : n === 1 ? 4 : 6;
  const score = id => moveOf(id)[2] * 2 + (favs.includes(id) ? 3 : 0) + (known.includes(id) ? 1 : 0) + (benched.includes(id) ? 2.5 : 0), best = l => l.sort((x, y) => score(y.id) - score(x.id))[0];
  const order = Object.keys(AREAS).filter(a => areas.includes(a));
  // After its eight places, an area takes whatever is left, so an hour is only short when there is nothing more to do.
  for (let i = 0; i < (limit ? 16 : 8); i++) for (const a of order) {
    const left = have.filter(e => e.part === a && moveOf(e.id)?.[2] && !used.has(e.id));
    let pick;
    for (const m of AREAS[a][i] || []) {
      const now = best(left.filter(e => moveOf(e.id)[0] === m));
      // The first movement wins, unless a later one uses the bench that is out and does clearly better.
      if (now && (!pick || benched.includes(now.id) && !benched.includes(pick.id) && score(now.id) - 2 > score(pick.id))) pick = now;
    }
    if (!pick && (i === 0 || i > 7)) pick = best(left);
    if (pick) { used.add(pick.id); queue.push({ ex: pick.id, area: a }); }
  }
  const fill = sets => { const l = []; for (const q of queue) if (l.length < most && (!limit || planTime([...l, { ...q, sets }]) <= limit * 60)) l.push({ ...q, sets }); return l; };
  const cover = l => new Set(l.map(e => e.area)).size;
  let list = fill(3);
  if (limit && cover(list) < n) { const two = fill(2); if (cover(two) > cover(list)) list = two; }
  // Nothing more fits, but there is time to spare: a fourth set for as many as fit, first ones first.
  if (limit) for (const e of list) if (e.sets === 3 && planTime(list) + setTime(e.ex) <= limit * 60) e.sets = 4;
  const missed = order.filter(a => !list.some(e => e.area === a));
  const rank = e => e.area === 'Core' ? 2 : moveOf(e.ex)[1] ? 0 : 1; // big moves first, stomach last
  return { list: list.sort((a, b) => rank(a) - rank(b)).map(({ ex, sets }) => ({ ex, sets })), missed, none: missed.filter(a => !areasFor(have).includes(a)) }; // none: nothing for that area with the bench where it is
}

/* A workout picked for you. Each area scores by how long its muscles have waited and how short of work they were this week. An area that
   worked hard in the last two days is left to rest. Then the best mix of areas for the time is made into a plan.
   past: every set, as { t, id, part }, oldest or newest first; part is the exercise's own area. week: days a week trained, or aimed for, 0 when there is nothing to go by.
   skip: mixes already shown, so another one can be asked for. Returns { areas, plan, why, days: since the main area, resting } or null. */
const RESTING = 44 * 36e5, BIG = { Legs: 1.5, Chest: 1.5, Back: 1.5, Shoulders: 0.5, Arms: -0.5, Core: -1 };
const PAIRS = [['Chest', 'Arms'], ['Back', 'Arms'], ['Chest', 'Shoulders'], ['Chest', 'Back'], ['Legs', 'Core'], ['Shoulders', 'Arms']];
function areaNeeds(areas, have, past, now) {
  const last = {}, week = {}, tired = {}, own = {};
  for (const s of past) if (s.t <= now) {
    if (s.part) own[s.part] = Math.max(own[s.part] || 0, s.t);
    for (const [m, k] of Object.entries(trainsOf(s.id))) {
      if (k >= 1) last[m] = Math.max(last[m] || 0, s.t);
      if (now - s.t < 7 * DAY) week[m] = (week[m] || 0) + k;
      if (now - s.t < RESTING) tired[m] = (tired[m] || 0) + k;
    }
  }
  // In days on the calendar, so a workout last night was yesterday.
  const mid = t => new Date(t).setHours(12, 0, 0, 0), days = t => Math.round((mid(now) - mid(t)) / DAY);
  return Object.fromEntries(areas.map(a => {
    const mine = MUSCLE_LIST.filter(([m, , of]) => of === a && have.some(e => e.part === a && moveOf(e.id)?.[2] && trainsOf(e.id)[m] >= 1)).map(q => q[0]), avg = f => mine.reduce((t, m) => t + f(m), 0) / (mine.length || 1);
    // When it was last trained, for the reason shown: any exercise listed under it, or any of its muscles, even ones with nothing here.
    const then = Math.max(own[a] || 0, ...MUSCLE_LIST.filter(q => q[2] === a).map(q => last[q[0]] || 0)), load = Math.max(0, ...mine.map(m => tired[m] || 0));
    return [a, { wait: then ? days(then) : null, load, rest: load >= 3, need: avg(m => last[m] ? Math.min(10, days(last[m])) : 10) + avg(m => Math.max(0, 10 - (week[m] || 0)) / 5) + BIG[a] }];
  }));
}
function recommend({ have, limit, past, now, week, skip = [], favs = [], known = [], bench = '' }) {
  const all = areasFor(have); if (!all.length) return null;
  const needs = areaNeeds(all, have, past, now), fresh = all.filter(a => !needs[a].rest), can = fresh.length ? fresh : [...all].sort((a, b) => needs[a].load - needs[b].load).slice(0, 2), long = !limit || limit >= 45;
  // With everything tired, only the two areas that did least are offered. Training once or twice a week, each workout does a bit of everything. More often than that, it is split up.
  const n = Math.min(can.length, week <= 2 ? (long ? 6 : limit >= 30 ? 3 : 2) : week <= 3 ? (long ? 3 : 2) : limit === 20 ? 1 : 2), mixes = [[]];
  for (const a of can) for (const m of [...mixes]) mixes.push([...m, a]);
  const over = m => Math.max(0, ...skip.map(s => m.filter(a => s.includes(a)).length / Math.max(m.length, s.length)));
  const score = m => m.reduce((t, a) => t + needs[a].need, 0) / m.length + PAIRS.filter(p => p.every(a => m.includes(a))).length / m.length - over(m) * 8 - Math.abs(m.length - n) * 4;
  const best = mixes.filter(m => m.length && m.length <= n && !skip.some(s => s.join() === m.join())).map(m => [m, score(m)]).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([m, s]) => { const plan = makePlan(m, limit, have, favs, known, bench); return { areas: m.filter(a => !plan.missed.includes(a)), plan, s: s - plan.missed.length * 2 - (limit ? Math.max(0, 0.75 - planMins(plan.list) / limit) * 12 : 0) }; })
    .filter(q => q.plan.list.length && !skip.some(s => s.join() === q.areas.join())).sort((a, b) => b.s - a.s)[0];
  if (!best) return null;
  const main = [...best.areas].sort((a, b) => needs[b].need - needs[a].need)[0];
  return { areas: best.areas, plan: { ...best.plan, missed: [], none: [] }, main, days: needs[main].wait, resting: all.filter(a => needs[a].rest && !best.areas.includes(a)), tired: !fresh.length };
}

// Swaps for one exercise: up to 3 recommended (same movement first, then ones that train the same muscles), then the rest,
// and last (move) the ones that would mean moving the bench.
function swapsFor(id, have, inPlan, favs = [], bench = '') {
  const [m, c] = moveOf(id) || ['', 0], part = have.find(e => e.id === id)?.part, open = have.filter(e => e.id !== id && !inPlan.includes(e.id));
  const score = e => {
    const k = moveOf(e.id); if (!k) return 0;
    const near = (LIKE[m] || []).indexOf(k[0]), base = k[0] === m && m !== 'whole' ? 20 : near >= 0 ? 12 - 2 * near : 0;
    return base && base + (k[1] === c ? 3 : 0) + (k[2] ? k[2] * 0.5 : -5) + (favs.includes(e.id) ? 1 : 0);
  };
  const rec = open.filter(e => benchOk(e, bench)).map(e => [e, score(e)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([e]) => e), left = open.filter(e => !rec.includes(e)), rest = left.filter(e => benchOk(e, bench));
  return { rec, same: rest.filter(e => e.part === part), other: rest.filter(e => e.part !== part), move: left.filter(e => !benchOk(e, bench)).sort((a, b) => score(b) - score(a)), part };
}

/* Adjusting weight, reps and sets. steps(w) gives the next easier and harder weights this place has, as { down, up },
   with null when there is none. w is null until an exercise has been logged. */
const gap = (a, b) => Math.abs(a - b) / a;
const bigStep = (w, up) => !w || gap(w, up) > 0.1; // a jump of more than 10% needs more reps in hand first
const farDown = (w, down) => gap(w, down) > 0.2; // going from 10 to 4.5 kg is only worth it after a really short set
// Whether there is nothing worth going down to: no lighter weight, or one so light it would take over 30 reps to be work, like 4 kg after 8 reps
// with 10 kg. Going down to no weight at all is always fine, and so is any step after a set of 1 or 2.
const noEasier = (w, r, down) => down === null || down > 0 && down < w && r > 2 && (w * (1 + r / 30) / down - 1) * 30 > 30;
const usual = sets => { const n = new Map(); for (const s of sets) n.set(s.w, (n.get(s.w) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]; };
const WHYS = ['new', 'found', 'up', 'down', 'set', 'fewer', 'more', 'same', 'hard', 'like', 'rusty', 'climb', 'max'];
// With nothing heavier to go to, reps go on up to here, and then it takes a harder exercise.
const topReps = id => Math.max(20, rangeFor(id)[1]);
// Where to start today. past: this exercise's earlier workouts, newest first: [{ sets: [{ w, r }], planned }].
// why: new, up, down, set (one more), fewer, more (same weight, more reps), climb (reps past the range, as there is no heavier weight), max (at the top of that too).
// keep: true when there is no time for another set.
function startFor(id, past, steps, sets, keep) {
  const [lo, hi] = rangeFor(id), last = past.find(p => p.sets.length); if (!last) return { w: null, aim: newAim(id), sets, why: 'new' };
  if (holds(id)) return holdStart(last, steps, sets, [lo, hi], keep);
  const w = usual(last.sets), at = last.sets.filter(s => s.w === w), low = Math.min(...at.map(s => s.r)), { up, down } = steps(w), need = up !== null && bigStep(w, up) ? hi + 3 : hi;
  const short = past.slice(0, 2).filter(p => p.planned && p.sets.length < p.planned).length === 2;
  const more = Math.min(4, Math.max(sets, last.sets.length) + 1), fewer = Math.max(2, sets - 1);
  // Too few reps, and nothing easier worth going down to, such as a first few push-ups: build up one at a time from what was done.
  if (at.filter(s => s.r < lo).length * 2 > at.length && noEasier(w, low, down)) return { w, aim: Math.min(lo, low + 1), sets, why: 'more', was: w };
  if (at.filter(s => s.r < lo).length * 2 > at.length) { const drop = down !== null && (!farDown(w, down) || low <= lo - 5); return { w: drop ? down : w, aim: drop ? lo + 2 : lo, sets, why: drop ? 'down' : 'more', was: w }; }
  if (at.length > 1 && low >= need) {
    if (up !== null) return { w: up, aim: lo, sets, why: 'up', was: w };
    if (low < topReps(id) && more > last.sets.length && !keep) return { w, aim: hi, sets: more, why: 'set', was: w };
    const top = topReps(id); return { w, aim: Math.min(top, low + 2), sets: keep ? sets : Math.min(4, Math.max(sets, last.sets.length)), why: low >= top ? 'max' : 'climb', was: w };
  }
  // One poor set among sets well past the range: stay near what was done, not back at the start of the climb.
  const mean = Math.floor(at.reduce((n, s) => n + s.r, 0) / at.length); if (up === null && at.length > 2 && mean > hi) return { w, aim: Math.min(topReps(id), mean), sets, why: 'climb', was: w };
  if (short) return { w, aim: Math.min(need, Math.max(lo, low)), sets: Math.min(sets, fewer), why: fewer < sets ? 'fewer' : 'more', was: w };
  return { w, aim: Math.max(lo, Math.min(need, low + 1)), sets, why: 'more', was: w };
}
// Holds go up 5 seconds at a time, then in weight if they use one, or by a set.
const by5 = n => Math.max(5, Math.round(n / 5) * 5);
function holdStart(last, steps, sets, [lo, hi], keep) {
  const w = usual(last.sets), at = last.sets.filter(s => s.w === w), low = Math.min(...at.map(s => s.r)), { up } = steps(w), more = keep ? sets : Math.min(4, Math.max(sets, last.sets.length) + 1);
  if (at.length > 1 && low >= hi) return up !== null ? { w: up, aim: lo, sets, why: 'up', was: w } : { w, aim: hi, sets: more, why: more > last.sets.length ? 'set' : 'more', was: w };
  return { w, aim: Math.min(hi, by5(low) + 5), sets, why: 'more', was: w };
}
// After each set. done: this exercise's sets today, newest last. Returns the next weight, reps to aim for and whether to drop a set.
function afterSet(id, done, planned, steps) {
  const [lo, hi] = rangeFor(id), { w, r } = done.at(-1), { up, down } = steps(w), left = planned - done.length;
  if (holds(id)) return { w, aim: Math.min(hi, by5(r)), drop: false, why: 'same' };
  // Nothing easier worth going down to: more of the same is right. A set is dropped only after a big fall.
  if (r < lo && noEasier(w, r, down) && (down !== null || done[0].r < lo)) return { w, aim: Math.max(1, r), drop: done.length > 1 && left > 0 && planned > 2 && r <= done[0].r - Math.max(2, Math.ceil(done[0].r * 0.3)), why: 'same' };
  if (r < lo) {
    const misses = done.slice(-2).filter(s => s.r < lo).length, drop = misses === 2 && left > 0 && planned > 2;
    let to = down !== null && (!farDown(w, down) || r <= lo - 5) ? down : w; if (down !== null && r <= lo - 4 && !bigStep(down, w)) to = steps(down).down ?? down;
    return { w: to, aim: to === w ? lo : lo + 2, drop, why: to === w ? 'hard' : 'down' };
  }
  if (up !== null && r >= hi + (bigStep(w, up) ? 5 : 2)) return { w: up, aim: lo, drop: false, why: 'up' };
  return { w, aim: Math.min(r, hi), drop: false, why: 'same' };
}
// Exercises to add to the end of a plan: up to 3 recommended, for the areas picked and with the least trained first, then the rest,
// and last (move) the ones that would mean moving the bench. sets counts what the plan already has, as { area: sets }.
function extrasFor(areas, have, inPlan, sets = {}, favs = [], known = [], bench = '') {
  const open = have.filter(e => !inPlan.includes(e.id)), used = inPlan.map(id => moveOf(id)?.[0]), rec = [];
  const score = e => { const k = moveOf(e.id); return (k[2] || 0) * 2 + (used.includes(k[0]) ? 0 : 4) + (favs.includes(e.id) ? 3 : 0) + (known.includes(e.id) ? 1 : 0) + (bench && e.bench ? 2.5 : 0); };
  const best = open.filter(e => areas.includes(e.part) && moveOf(e.id)?.[2] && benchOk(e, bench)).sort((a, b) => score(b) - score(a)), count = Object.fromEntries(areas.map(a => [a, sets[a] || 0]));
  while (rec.length < 3) {
    const left = best.filter(e => !rec.includes(e)); if (!left.length) break;
    const fresh = left.filter(e => !rec.some(r => moveOf(r.id)[0] === moveOf(e.id)[0])), from = fresh.length ? fresh : left, area = [...new Set(from.map(e => e.part))].sort((a, b) => count[a] - count[b])[0], e = from.find(e => e.part === area);
    rec.push(e); count[area] += 3;
  }
  const rest = open.filter(e => !rec.includes(e)), ok = rest.filter(e => benchOk(e, bench));
  return { rec, same: ok.filter(e => areas.includes(e.part)), other: ok.filter(e => !areas.includes(e.part)), move: rest.filter(e => !benchOk(e, bench)) };
}
// How much longer a plan takes with one more exercise, in minutes
const extraMins = (list, ex, sets) => Math.max(1, Math.round((planTime([...list, { ex, sets }]) - planTime(list)) / 60));

// What to offer next: the plan's own next exercise, then the closest match to it, then the rest in plan order.
function nextChoices([first, ...more]) {
  const [m, c] = moveOf(first) || ['', 0];
  const near = id => { const k = moveOf(id); if (!k) return 0; if (k[0] === m) return 20 + (k[1] === c ? 1 : 0); const i = (LIKE[m] || []).indexOf(k[0]); return i < 0 ? 0 : 10 - i; };
  const l = more.map(id => ({ id, near: near(id) })).sort((a, b) => b.near - a.near);
  return { first, more: l.map((q, i) => ({ id: q.id, best: !i && q.near > 0 })) };
}

// Muscle pictures for the area tiles, on a 100 x 100 grid. Only the left half is drawn; the right half is mirrored.
const TORSO = 'M50 23 L45 21 C45.3 26 44 28.5 40 30 C34 32 28 31.5 25 36 C22 40 21.5 45 20.5 50 C19 56 16 62 14 71 L11.5 85 C11 90 13 93 15 92 C17 91 17.5 88 18 85 C21 78 24 71 26 64 C27.5 58 29 53 30.5 48 C31.5 55 33 61 34 67 C34.5 73 33 79 32 85 C31.5 90 31.5 95 31.5 100 L50 100 Z';
const LOWER = 'M50 0 L34.5 0 C32.5 7 31 13 30.5 20 C29.5 31 31.5 41 34.5 50 C32.5 58 33.5 69 37 84 C37 89 34 93 32.5 97 L43 97 C44 93 43.3 88 43.5 84 C46.5 73 47 62 45.7 51 C47.7 42 49 34 49.3 25 L50 22 Z';
const PEC = 'M49 35.5 C44 33.5 38 33.5 34 36 C31 39.5 31 45.5 34 49 C39 52 46 51.5 49 47.5 Z', DELT = 'M38 32.6 C32 32.2 27.5 33.5 25.5 38 C24 41.5 23.5 44.5 23.6 47.5 C27 46 29.4 43 30.3 40 C31.6 36.6 34 34.2 38 32.6 Z', UPPER = 'M23.6 49.5 C26 48.5 28.3 46.8 29.3 45.5 C29.3 52 27.8 58 25.3 63 C23 63 21 61.3 20.8 59 C21.3 55.5 22.3 52.5 23.6 49.5 Z', FORE = 'M20 61.5 C21.4 64 23 65 24.7 65.2 C22.7 72 19.7 78 16.9 84 L13.4 83.4 C14.6 75 17 67.5 20 61.5 Z';
const ABS = 'M49 53.5 C46 53.6 44 53.4 42.6 53.2 L42 60 L49 60 Z M49 61.7 L42 61.7 L42 68.5 L49 68.5 Z M49 70.2 L42 70.2 L42.2 77 L49 77 Z M49 78.7 L42.3 78.7 C43 85 45.5 91 49 95.5 Z', SIDE = 'M35.3 52 C37.5 53 39.5 53.3 41 53.3 L40.4 82 C38 80.5 36 78 35.6 74 C36.2 66 34.6 60 35.3 52 Z';
const TRAP = 'M49 24 L46.4 25.5 C45.7 29 43 31 38.6 32.6 C43 37.5 46.6 45 49 57 Z', SHOULDERBLADE = 'M36.6 34 C40 37.3 42.4 41.3 44 46 C40.5 43.6 36.6 42 32.6 41.6 C33 38 34.3 35.6 36.6 34 Z', LAT = 'M32.4 43.4 C38.5 44 44.5 49 48.6 60 L48.6 75 C43 71.5 38 65.5 36 59.5 C34.4 54 33 48.5 32.4 43.4 Z', LOWBACK = 'M48.6 77.5 L48.6 93 L43.6 92 C42 85 41.7 78.5 42.3 72.5 C44 74.7 46 76.4 48.6 77.5 Z';
const THIGH = 'M35.6 9 C32.6 17 31.7 31 35.3 45 C38 40 39 24 37.6 9 Z M39.4 9 C41 22 40.4 34 38.2 45.5 C41 46.5 42.4 42 43 37 C44 27 43.6 17 42.2 9 Z M44 12 C45.6 22 45.4 32 43 44.5 C45.6 42.5 47.4 34 47.8 26 C47.6 21 46 16 44 12 Z', SHIN = 'M36 54 C34.6 61 35.8 70 38.6 80 C39.6 71 39.3 61 38.4 54 Z M44.4 54 C46 62 45 71 42 80 C41 71 41.3 61 42 54 Z';
const flip = (d) => { let i = 0; return d.replace(/-?[\d.]+/g, (n) => (i++ % 2 ? n : Math.round((100 - n) * 100) / 100)); };
const both = (...l) => l.map((d) => d + ' ' + flip(d)).join(' ');
const HEAD = 'M42.8 11.5 C42.8 5 46 2 50 2 C54 2 57.2 5 57.2 11.5 C57.2 18 54 23.5 50 23.5 C46 23.5 42.8 18 42.8 11.5 Z ', FRONT = [PEC, DELT, UPPER, FORE, ABS, SIDE], REAR = [TRAP, SHOULDERBLADE, LAT, LOWBACK, DELT, UPPER, FORE];
const muscle = (skin, all, hot) => ({ head: skin === TORSO ? HEAD : '', skin: both(skin), rest: both(...all.filter((m) => !hot.includes(m))), hot: both(...hot) });
const MUSCLES = { Chest: muscle(TORSO, FRONT, [PEC]), Shoulders: muscle(TORSO, FRONT, [DELT]), Arms: muscle(TORSO, FRONT, [UPPER, FORE]), Core: muscle(TORSO, FRONT, [ABS, SIDE]), Back: muscle(TORSO, REAR, [TRAP, SHOULDERBLADE, LAT, LOWBACK]), Legs: muscle(LOWER, [THIGH, SHIN], [THIGH, SHIN]) };
