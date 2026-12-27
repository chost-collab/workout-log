'use strict';
// Badges, points, levels and challenges. Loaded after total.js. All of it is worked out from the history each time, so old workouts
// count, nothing extra is saved (apart from swapped challenges) and deleting a workout puts everything right.
// workouts: [{ t, day: '2026-12-26', p: place, mins, sets: [{ id, w, r, barbell }] }], w in kg.
const SIX = ['Chest', 'Back', 'Legs', 'Arms', 'Shoulders', 'Core'];
// Badges every exercise has. up: how much better than the first workout with it, in percent.
const EX_TRACKS = { done: [1, 5, 10, 25, 50, 100], reps: [50, 250, 1000, 2500, 5000], secs: [60, 300, 900, 1800, 3600], up: [10, 25, 50, 100], less: [10, 25, 50, 75] };
const exTracks = id => ['done', holds(id) ? 'secs' : 'reps', helps(id) ? 'less' : 'up'];
const EX_BADGES = 15;
// Mastery of an exercise goes by how many of its badges are earned: from, name.
const RANKS = [[1, 'Learner'], [5, 'Skilled'], [9, 'Expert'], [13, 'Master']];
const rankOf = n => RANKS.findLastIndex(q => n >= q[0]); // -1 before the first badge
// Mastery of equipment goes by sets done with it: id, name, picture, steps.
const KITS = [['machine', 'Machines', 'leg-press'], ['cable', 'Cables', 'seated-cable-row'], ['dumbbell', 'Dumbbells', 'biceps-curl'], ['barbell', 'Barbell', 'back-squat'], ['bench', 'Bench', 'bench-press'], ['bar', 'Pull-up and dip bars', 'pull-up'], ['kettlebell', 'Kettlebells', 'kettlebell-swing'], ['body', 'Just you', 'push-up']];
const KIT_STEPS = [10, 50, 150, 400, 1000, 2000], KIT_RANKS = ['Newcomer', 'Learner', 'Handy', 'Skilled', 'Expert', 'Master'];
// What mastering each one is called.
const TITLES = { machine: 'Machine Whisperer', cable: 'Puppet Master', dumbbell: 'Dumbbell Don', barbell: 'Bar Boss', bench: 'Bench Baron', bar: 'Gravity Dodger', kettlebell: 'Bell Ringer', body: 'Human Gym' };
const CABLES = ['lat-pulldown', 'seated-cable-row', 'triceps-extension', 'cable-curl', 'cable-fly', 'face-pull'];
// The equipment an exercise uses. Where either of two will do, it counts for the first, as the app isn't told which was used.
function kitsOf(id) {
  const b = bare(id), e = libOf(id); if (CABLES.includes(b)) return ['cable']; if (b === 'trap-bar-deadlift') return ['barbell']; if (e?.g === 0) return ['machine'];
  const l = needOf(ex(id) || { id }).split('+').map(q => q.split('|')[0]).map(q => q.startsWith('bench') ? 'bench' : q === 'dips' ? 'bar' : q).filter(q => KITS.some(k => k[0] === q));
  return l.length ? [...new Set(l)] : needOf(ex(id) || { id }) === 'machine' ? ['machine'] : ['body'];
}
// Everything else: group, key, name, steps.
const TRACKS = [
  ['totals', 'workouts', 'Workouts', [1, 5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000]],
  ['totals', 'lifted', 'Total lifted', [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000]],
  ['totals', 'one', 'Lifted in one workout', [1000, 2500, 5000, 7500, 10000, 15000]],
  ['totals', 'sets', 'Sets', [50, 100, 250, 500, 1000, 2500, 5000, 10000]],
  ['totals', 'reps', 'Reps', [500, 1000, 5000, 10000, 25000, 50000, 100000]],
  ['totals', 'hours', 'Hours trained', [1, 5, 10, 25, 50, 100, 250, 500]],
  ['totals', 'held', 'Minutes held still', [5, 15, 30, 60, 120, 240]],
  ['habits', 'weeks', 'Weeks in a row', [2, 4, 8, 12, 26, 39, 52, 78, 104, 156, 208, 260]],
  ['habits', 'months', 'Months with a workout', [1, 3, 6, 12, 24, 36, 60]],
  ['habits', 'threes', 'Weeks with 3 days trained', [1, 5, 10, 25, 50, 100]],
  ['habits', 'round', 'Weeks that covered every area', [1, 5, 10, 25, 50, 100]],
  ['habits', 'challenges', 'Challenges finished', [1, 5, 10, 25, 50, 100, 200, 300]],
  ['bests', 'bests', 'Personal bests', [1, 5, 10, 25, 50, 100, 200, 300, 500]],
  ['bests', 'improved', 'Exercises you’ve got better at', [1, 5, 10, 25, 50, 75]],
  ['bests', 'tried', 'Different exercises tried', [5, 10, 20, 30, 50, 75, 100]],
  ['bests', 'masters', 'Exercises mastered', [1, 3, 5, 10, 25, 50]],
  ...KITS.map(([k, n]) => ['kit', 'k-' + k, n, KIT_STEPS]),
  ...MUSCLE_LIST.map(([k, n]) => ['muscles', 'm-' + k, n, [10, 50, 150, 300, 600, 1000]]),
];
// One-off surprises: what they were for is only shown once found.
const SURPRISES = {
  early: ['Early bird', 'Started before 7 in the morning'], late: ['Night owl', 'Started after 9 at night'], xmas: ['Mince pie burner', 'Trained on Christmas Day'], newyear: ['Fresh start', 'Trained on New Year’s Day'],
  spooky: ['Spooky strong', 'Trained on Halloween'], leap: ['Leap of faith', 'Trained on 29 February'], unlucky: ['Lucky for some', 'Trained on Friday the 13th'], back: ['Welcome back', 'Trained again after two weeks off'],
  two: ['Home and away', 'Trained at two places in one week'], full: ['Full house', 'Worked every area in one workout'], hat: ['Hat-trick', 'Three personal bests in one workout'], tens: ['Perfect tens', 'Three sets of exactly 10 on one exercise'],
  minute: ['Rock solid', 'Held still for a whole minute'], weekend: ['Weekender', 'Trained on Saturday and Sunday'],
};
const METALS = ['Bronze', 'Silver', 'Gold', 'Neon'];
const metalOf = (i, len) => len < 2 ? 2 : Math.round(i / (len - 1) * 3);
const PTS = { workout: 25, set: 5, best: 10, ex: [10, 20, 40, 80], other: [25, 50, 100, 200], thing: 100, surprise: 50, week: 100, all: 100, month: 300, medal: [10, 20, 40, 80, 160] };
const MOST_SETS = 30, MOST_BESTS = 5; // a day's points stop here, so there's nothing to gain from overdoing it
const LEVEL_NAMES = [[1, 'Starter'], [5, 'Regular'], [10, 'Grafter'], [15, 'Strong'], [20, 'Powerhouse'], [30, 'Titan'], [40, 'Legend']];
const levelFrom = n => 300 * (n - 1) + 50 * (n - 1) * (n - 2); // points a level starts at: each takes 100 more than the last
function levelAt(points) {
  let n = 1; while (points >= levelFrom(n + 1)) n++;
  const from = levelFrom(n), to = levelFrom(n + 1);
  return { n, name: LEVEL_NAMES.findLast(q => q[0] <= n)[1], from, to, left: to - points, share: (points - from) / (to - from) };
}
const partOf = id => libOf(id)?.part || ex(id)?.part;
const total = (l, f) => l.reduce((a, x) => a + f(x), 0), different = l => new Set(l).size;
const liftedBy = d => total(d.sets, s => setKg(s, s.barbell));

/* Challenges. Set from what was done before the week or month began, so they fit how someone really trains and don't move once set.
   They are { k: kind, n: target, id or area } and come as three lists of options; swapping one takes the next on its list. */
function weekOptions(past, start) {
  const four = past.filter(d => d.t >= start - 28 * DAY), weeks = different(four.map(d => mondayOf(d.t)));
  if (!weeks) return [[{ k: 'days', n: 2 }, { k: 'sets', n: 15 }], [{ k: 'areas', n: 3 }, { k: 'areas', n: 4 }], past.length ? [{ k: 'bests', n: 1 }, { k: 'new', n: 2 }] : [{ k: 'tried', n: 5 }, { k: 'tried', n: 8 }]];
  const per = n => n / weeks, days = Math.max(1, Math.min(5, Math.round(per(different(four.map(d => d.day)))))), sets = Math.max(10, Math.round(per(total(four, d => d.sets.length)) / 5) * 5), mins = Math.round(per(total(four, d => d.mins || 0)) / 10) * 10;
  // The areas that got least in the last two weeks, out of the ones this person trains at all.
  const count = (a, l) => total(l, d => d.sets.filter(s => partOf(s.id) === a).length), two = four.filter(d => d.t >= start - 14 * DAY);
  const areas = SIX.filter(a => count(a, past)).sort((a, b) => count(a, two) - count(b, two)).slice(0, 3).map(a => ({ k: 'area', area: a, n: Math.max(4, Math.min(10, Math.round(per(count(a, four))) + 2)) }));
  // Exercises done often lately, the one that has waited longest for a new best first.
  const six = past.filter(d => d.t >= start - 42 * DAY), often = [...new Set(six.flatMap(d => d.sets.map(s => s.id)))].filter(id => six.filter(d => d.sets.some(s => s.id === id)).length >= 3);
  const last = id => past.findLast(d => d.bests.includes(id))?.t || 0, best = often.sort((a, b) => last(a) - last(b)).slice(0, 2).map(id => ({ k: 'best', id, n: 1 }));
  return [[{ k: 'days', n: days }, { k: 'sets', n: sets }, ...(mins >= 30 ? [{ k: 'mins', n: mins }] : [])], areas.length ? areas : [{ k: 'areas', n: 3 }], [...best, { k: 'bests', n: 2 }, { k: 'new', n: 1 }]];
}
function monthOption(past, start, first) {
  const ago = n => { const d = new Date(start); return +new Date(d.getFullYear(), d.getMonth() - n, 1); }, kg = [1, 2].map(n => total(past.filter(d => d.t >= ago(n) && d.t < ago(n - 1)), liftedBy)).filter(Boolean);
  if (kg.length) {
    // A whole number of something, a little more than usual. The heaviest thing that doesn't overshoot by much.
    const n = total(kg, x => x) / kg.length * 1.05, up = q => Math.ceil(n / q[3] - 1e-9), q = THINGS.findLast(q => up(q) * q[3] <= n * 1.2) || THINGS[0];
    return { k: 'kg', n: up(q) * q[3], thing: q[0], many: up(q) };
  }
  const d = new Date(first), left = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;
  return { k: 'days', n: Math.min(left, Math.max(2, Math.round(left / 7 * 2))) };
}
// How far along a challenge is, from the workouts of its week or month.
function challengeAt(c, l) {
  const sets = l.flatMap(d => d.sets);
  return { days: () => different(l.map(d => d.day)), sets: () => sets.length, mins: () => total(l, d => d.mins || 0), area: () => sets.filter(s => partOf(s.id) === c.area).length, areas: () => different(sets.map(s => partOf(s.id)).filter(a => SIX.includes(a))),
    best: () => l.some(d => d.bests.includes(c.id)) ? 1 : 0, bests: () => total(l, d => d.bests.length), new: () => total(l, d => d.fresh.length), tried: () => different(sets.map(s => s.id)), kg: () => total(l, liftedBy) }[c.k]();
}
const pickOption = (l, week, swaps) => l[(week + swaps) % l.length];

// swaps: { '2026-12-21': [0, 1, 0] }, how many times each of a week's challenges was swapped. perKg: 1, or 2.20462 for lb.
function awards(workouts, now, swaps = {}, perKg = 1) {
  const l = [...workouts].filter(d => d.sets.length).sort((a, b) => a.t - b.t), past = [], got = [], n = Object.fromEntries(TRACKS.map(q => [q[1], 0])), at = {}, X = {}, marks = {}, points = [], ranks = [], medals = [], won = {};
  let sum = 0, wk = null, mo = null, lastWeek = 0, kg = 0, mins = 0, held = 0, last = 0;
  const done = [];
  const monday = t => { const d = new Date(mondayOf(t)); return +new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const newWeek = start => { const w = Math.round(start / DAY / 7), key = dayId(new Date(start)), o = weekOptions(past, start); return { start, key, l: [], list: o.map((q, i) => ({ ...pickOption(q, i === 1 ? 0 : w, swaps[key]?.[i] || 0), options: q.length })) }; };
  const newMonth = (start, first) => ({ start, l: [], c: monthOption(past, start, first) });
  const monthStart = t => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), 1); };
  for (const d of l) {
    const day = new Date(d.t), ms = monday(d.t); let p = 0; const add = (b, pts) => { got.push({ ...b, t: d.t, pts }); p += pts; };
    if (wk?.start !== ms) wk = newWeek(ms); if (mo?.start !== monthStart(d.t)) { mo = newMonth(monthStart(d.t), d.t); n.months++; }
    // Bests and first goes. The best is kept apart with and without a weight, as in Progress.
    d.bests = []; d.fresh = [];
    for (const id of new Set(d.sets.map(s => s.id))) {
      const x = X[id] ||= { done: 0, reps: 0, secs: 0, up: 0, less: 0, badges: 0 }, mine = d.sets.filter(s => s.id === id), help = helps(id), kind = help || mine.some(s => s.w) ? 'w' : 'o', used = kind === 'w' && !help ? mine.filter(s => s.w) : mine, top = pickOf(used, beats);
      if (!x.done) d.fresh.push(id); x.done++; const r = total(mine, s => s.r); if (holds(id)) { x.secs += r; held += r; } else { x.reps += r; n.reps += r; }
      const b = x[kind]; if (!b) x[kind] = { first: top, top }; else if (beats(top, b.top)) { b.top = top; if (!help && !strength(b.first)) b.first = top; /* a first go with no reps is nothing to measure from */ if (kind === 'w' || !x.w) d.bests.push(id); }
      const z = x.w || x.o, gain = help ? (z.first.w - z.top.w) / (z.first.w || 1) : strength(z.top) / (strength(z.first) || 1) - 1; x[help ? 'less' : 'up'] = Math.max(x[help ? 'less' : 'up'], Math.floor(gain * 100 + 1e-6));
      if (d.bests.includes(id)) x.better = 1;
      // Each level of medal pays once for each exercise, with any below it that were skipped.
      const md = Math.max(-1, ...mine.map(s => s.m ?? -1)), had = won[id] ?? -1; if (md > had) { won[id] = md; const pts = total(PTS.medal.slice(had + 1, md + 1), q => q); medals.push({ id, m: md, t: d.t, pts }); p += pts; }
      for (const s of mine) for (const [m, k] of Object.entries(trainsOf(id))) if (k >= 1) n['m-' + m]++;
      for (const k of kitsOf(id)) n['k-' + k] += mine.length;
      for (const k of exTracks(id)) { const st = EX_TRACKS[k]; at[id + k] ||= 0; while (x[k] >= st[at[id + k]]) { const i = at[id + k]++, m = metalOf(i, st.length); add({ ex: id, k, i, n: st[i], m }, PTS.ex[m]); if (rankOf(++x.badges) > rankOf(x.badges - 1)) { ranks.push({ id, rank: rankOf(x.badges), t: d.t }); if (rankOf(x.badges) === 3) n.masters++; } } }
    }
    const today = points.filter(q => q.day === d.day), room = MOST_SETS - total(today, q => q.sets), counted = Math.max(0, Math.min(room, d.sets.length));
    p += (today.length ? 0 : PTS.workout) + counted * PTS.set + Math.max(0, Math.min(MOST_BESTS - total(today, q => q.bests), d.bests.length)) * PTS.best;
    wk.l.push(d); mo.l.push(d);
    const mine = liftedBy(d), parts = new Set(d.sets.map(s => partOf(s.id))), had = kg; kg += mine; mins += d.mins || 0;
    n.workouts++; n.sets += d.sets.length; n.lifted = kg * perKg; n.one = Math.max(n.one, mine * perKg); n.hours = Math.floor(mins / 60); n.held = Math.floor(held / 60); n.bests += d.bests.length; n.tried += d.fresh.length; n.improved = Object.values(X).filter(x => x.better).length;
    if (ms !== lastWeek) { n.weeks = lastWeek && Math.round((ms - lastWeek) / DAY) === 7 ? n.weeks + 1 : 1; lastWeek = ms; }
    if (!wk.three && different(wk.l.map(q => q.day)) >= 3) { wk.three = 1; n.threes++; }
    if (!wk.round && SIX.every(a => wk.l.some(q => q.sets.some(s => partOf(s.id) === a)))) { wk.round = 1; n.round++; }
    for (const c of wk.list) if (!c.t && challengeAt(c, wk.l) >= c.n) { c.t = d.t; n.challenges++; p += PTS.week; done.push({ c, t: d.t, pts: PTS.week }); if (wk.list.every(q => q.t)) { wk.all = d.t; p += PTS.all; } }
    if (!mo.c.t && challengeAt(mo.c, mo.l) >= mo.c.n) { mo.c.t = d.t; n.challenges++; p += PTS.month; done.push({ c: mo.c, t: d.t, pts: PTS.month, month: 1 }); }
    for (const [g, k, , st] of TRACKS) { at[k] ||= 0; while (n[k] >= st[at[k]]) { const i = at[k]++, m = metalOf(i, st.length); add({ g, k, i, n: st[i], m }, PTS.other[m]); } }
    for (const q of THINGS) if (kg >= q[3] && had < q[3]) add({ g: 'things', k: q[0], m: metalOf(THINGS.indexOf(q), THINGS.length) }, PTS.thing);
    const md = (day.getMonth() + 1) + '-' + day.getDate(), h = day.getHours(), on = { early: h >= 4 && h < 7, late: h >= 21, xmas: md === '12-25', newyear: md === '1-1', spooky: md === '10-31', leap: md === '2-29', unlucky: day.getDate() === 13 && day.getDay() === 5, back: last && d.t - last > 14 * DAY,
      two: different(wk.l.map(q => q.p).filter(Boolean)) > 1, full: SIX.every(a => parts.has(a)), hat: d.bests.length >= 3, tens: d.sets.some(s => s.r === 10 && !holds(s.id) && d.sets.filter(q => q.id === s.id && q.r === 10).length >= 3), minute: d.sets.some(s => holds(s.id) && s.r >= 60), weekend: [6, 0].every(w => wk.l.some(q => new Date(q.t).getDay() === w)) };
    for (const k in on) if (on[k] && !marks[k]) { marks[k] = 1; add({ g: 'surprises', k, m: 2 }, PTS.surprise); }
    points.push({ t: d.t, day: d.day, sets: d.sets.length, bests: d.bests.length, from: sum, pts: p }); sum += p; last = d.t; past.push(d);
  }
  if (wk?.start !== monday(now)) wk = newWeek(monday(now)); if (mo?.start !== monthStart(now)) mo = newMonth(monthStart(now), now);
  if (lastWeek && Math.round((monday(now) - lastWeek) / DAY) > 7) n.weeks = 0; // a whole week missed ends the run
  for (const c of wk.list) c.at = challengeAt(c, wk.l); mo.c.at = challengeAt(mo.c, mo.l);
  return { points: sum, level: levelAt(sum), got: got.reverse(), n, at, X, kg, week: wk, month: mo, done: done.reverse(), log: points, ranks, medals };
}
// Every exercise there is, with the person's own.
const everyEx = () => [...LIB.map(x => x.id), ...MATLIB.map(x => x.id).filter(last), ...Object.keys(all('exercises')).filter(id => !libOf(id))];
const allBadges = () => everyEx().length * EX_BADGES + total(TRACKS, q => q[3].length) + THINGS.length + Object.keys(SURPRISES).length;
// The unfinished badges closest to being earned, as { ex or g, k, i, n, at }.
function nearly(a, many = 3) {
  const l = [], put = (b, st, i, at, from) => { if (i < st.length && at > 0) l.push({ ...b, i, n: st[i], at, m: metalOf(i, st.length), share: at / st[i] }); };
  for (const [g, k, , st] of TRACKS) put({ g, k }, st, a.at[k] || 0, a.n[k]);
  for (const id in a.X) if (ex(id)) for (const k of exTracks(id)) if (k !== 'up' && k !== 'less') put({ ex: id, k }, EX_TRACKS[k], a.at[id + k] || 0, a.X[id][k]);
  // One for each track and exercise, so the list isn't three of the same.
  const seen = new Set();
  return l.sort((x, y) => y.share - x.share).filter(b => { const s = [b.ex || b.g, b.ex ? 'x-' + b.k : b.k]; if (s.some(q => seen.has(q))) return false; s.forEach(q => seen.add(q)); return true; }).slice(0, many);
}
