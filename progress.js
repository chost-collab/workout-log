'use strict';
// Progress: sets for each muscle, strength over time, personal bests, and why weights changed. Loaded after plan.js.
// workouts: [{ t: ms, sets: [{ id, w, r }], plan? }] in any order, with every weight in the unit being shown.
// Muscles each movement trains: 1 for the main ones, 0.5 for the ones that help.
const TRAINS = {
  press: { chest: 1, triceps: 0.5, shoulders: 0.5 }, incline: { chest: 1, shoulders: 0.5, triceps: 0.5 }, fly: { chest: 1 }, pullover: { chest: 1, back: 0.5 },
  pulldown: { back: 1, biceps: 0.5 }, row: { back: 1, biceps: 0.5 }, upperback: { back: 1, shoulders: 0.5 }, reardelt: { shoulders: 1, back: 0.5 }, shrug: { back: 1 }, lowback: { lowback: 1, glutes: 0.5 },
  overhead: { shoulders: 1, triceps: 0.5 }, side: { shoulders: 1 }, front: { shoulders: 1 }, biceps: { biceps: 1, forearms: 0.5 }, forearm: { biceps: 1, forearms: 1 }, grip: { forearms: 1 }, triceps: { triceps: 1 },
  squat: { quads: 1, glutes: 0.5 }, lunge: { quads: 1, glutes: 0.5 }, quad: { quads: 1 }, hinge: { hamstrings: 1, glutes: 1, lowback: 0.5 }, glute: { glutes: 1, hamstrings: 0.5 }, ham: { hamstrings: 1 }, calf: { calves: 1 }, hip: { glutes: 1 },
  crunch: { core: 1 }, legraise: { core: 1 }, twist: { core: 1 }, brace: { core: 1 }, obliques: { core: 1 }, whole: { quads: 0.5, shoulders: 0.5, core: 0.5 },
};
// Muscle, name, and the area to plan when it needs work.
const MUSCLE_LIST = [['chest', 'Chest', 'Chest'], ['back', 'Back', 'Back'], ['lowback', 'Lower back', 'Back'], ['shoulders', 'Shoulders', 'Shoulders'], ['biceps', 'Biceps', 'Arms'], ['triceps', 'Triceps', 'Arms'], ['forearms', 'Forearms', 'Arms'], ['core', 'Core', 'Core'], ['glutes', 'Glutes', 'Legs'], ['quads', 'Front thighs', 'Legs'], ['hamstrings', 'Back thighs', 'Legs'], ['calves', 'Calves', 'Legs']];
const DAY = 864e5;
const trainsOf = id => TRAINS[moveOf(id)?.[0]] || {};
// Sets for each muscle in the days before now. Longer spells are given per week.
function muscleSets(workouts, now, days = 7) {
  const n = Object.fromEntries(MUSCLE_LIST.map(([k]) => [k, 0]));
  for (const d of workouts) if (d.t <= now && d.t > now - days * DAY) for (const s of d.sets) for (const [m, k] of Object.entries(trainsOf(s.id))) n[m] += k;
  for (const m in n) n[m] = n[m] && Math.max(0.5, Math.round(n[m] * 7 / days * 2) / 2);
  return n;
}
const levelOf = n => n >= 10 ? 3 : n >= 4 ? 2 : n > 0 ? 1 : 0; // 4 a week is a useful minimum, about 10 is the aim for size
// Estimated best single lift (Epley). With no weight, the reps themselves. Reps past 15 say little about strength, so they stop counting there.
// Where the weight helps, less is better: it is then minus the weight, plus a little for reps.
// A hold with a weight goes by the weight, then the time.
const strength = s => holds(s.id) ? s.w ? s.w + s.r / 1e5 : s.r : helps(s.id) ? s.r / 100 - s.w : s.w ? s.w * (1 + (s.r === 1 ? 0 : Math.min(s.r, 15)) / 30) : s.r;
// Whether one set is better than another. At the same weight more reps always are, also past 15.
const beats = (s, a) => strength(s) > strength(a) || s.w === a.w && s.r > a.r;
const pickOf = (l, better) => l.reduce((a, s) => !a || better(s, a) ? s : a, null);
// One point per workout, oldest first. An exercise ever done with weight is only charted on its weighted sets.
function seriesOf(id, workouts) {
  const all = workouts.map(d => ({ t: d.t, plan: d.plan, sets: d.sets.filter(s => s.id === id) })).filter(d => d.sets.length).sort((a, b) => a.t - b.t), help = helps(id), weighted = help || all.some(d => d.sets.some(s => s.w));
  return all.map(d => ({ ...d, used: weighted && !help ? d.sets.filter(s => s.w) : d.sets })).filter(d => d.used.length).map(d => {
    const top = pickOf(d.used, (s, a) => beats(s, a) || strength(s) === strength(a) && s.w > a.w), v = strength(top);
    return { ...d, top, v, show: help ? top.w : v, weighted }; // show is what the chart draws
  });
}
function bestsOf(series) {
  if (!series.length) return null;
  const flat = series.flatMap(d => d.sets.map(s => ({ ...s, t: d.t })));
  return { lift: pickOf(series, (d, a) => beats(d.top, a.top)), heavy: pickOf(flat, (s, a) => (helps(s.id) ? s.w < a.w : s.w > a.w) || s.w === a.w && s.r > a.r), reps: pickOf(flat, (s, a) => s.r > a.r || s.r === a.r && s.w > a.w) };
}
// Stuck: the last 4 workouts or more, over 3 weeks or more, without beating the best before them.
function stuckSince(series, now) {
  if (series.length < 5) return null;
  const best = bestsOf(series).lift, after = series.filter(d => d.t > best.t);
  return after.length >= 4 && after.at(-1).t - best.t >= 21 * DAY && now - after.at(-1).t < 28 * DAY ? { t: best.t, workouts: after.length } : null;
}
// Weight changes between workouts, newest first. harder: whether the new weight is the harder one.
// why: hit or heavy (from last time), easy or tough (a set in that workout), up or down (just picked).
function changesOf(id, series) {
  const out = [], [lo, hi] = rangeFor(id);
  for (let i = 1; i < series.length; i++) {
    const a = usual(series[i - 1].used), b = usual(series[i].used); if (a === b) continue;
    const harder = helps(id) ? b < a : b > a, at = series[i - 1].used.filter(s => s.w === a), p = series[i].plan, way = harder ? 'up' : 'down';
    // A plan that suggested this weight saved the real reason.
    const said = p?.start.some(q => q.ex === id && q.w === b && q.why === way) ? (harder ? 'hit' : 'heavy') : p?.log.some(l => l.ex === id && l.to === b && l.why === way) ? (harder ? 'easy' : 'tough') : '';
    out.push({ id, t: series[i].t, from: a, to: b, harder, why: said || (harder ? at.length > 1 && at.every(s => s.r >= hi) ? 'hit' : 'up' : at.filter(s => s.r < lo).length * 2 > at.length ? 'heavy' : 'down') });
  }
  return out.reverse();
}
// New bests in one workout, against everything before it. A first go at an exercise doesn't count.
function newBests(sets, before) {
  return [...new Set(sets.map(s => s.id))].map(id => {
    const old = seriesOf(id, before), now = seriesOf(id, [{ t: Infinity, sets }])[0];
    return old.length && now && now.weighted === old[0].weighted && beats(now.top, bestsOf(old).lift.top) ? { id, set: now.top } : null;
  }).filter(Boolean);
}

// The best to beat for one set, if it is a new one: the best of every other set. Null when it isn't, or on a first go at an exercise.
// sets: today's others. before: the workouts before today.
function beaten(set, sets, before) {
  const old = seriesOf(set.id, before); if (!old.length || old[0].weighted && !set.w && !helps(set.id)) return null;
  // Reps with no weight are only held against others with none.
  const like = set.w || helps(set.id) ? sets : sets.filter(s => !s.w), all = seriesOf(set.id, [...before, { t: Infinity, sets: like }]), top = bestsOf(all).lift;
  return beats(set, top.top) && (all[0].weighted || !set.w) ? { set: top.top, t: top.t } : null;
}

// Milestones, worked out from the history each time, so nothing extra is saved and deleting a workout puts them right.
const MILES = { workouts: [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000], lifted: [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000], weeks: [4, 8, 12, 26, 39, 52, 78, 104, 156, 208, 260] };
const mondayOf = t => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7, 12); };
// workouts: [{ t, lifted }]. got: every one reached as { kind, n, t }, newest first. next: for each kind { kind, n, at: how far now, from: the one before }.
function milestones(workouts, now) {
  const l = [...workouts].sort((a, b) => a.t - b.t), at = { workouts: 0, lifted: 0, weeks: 0 }, got = [], i = { workouts: 0, lifted: 0, weeks: 0 }; let week = 0;
  for (const d of l) {
    const w = mondayOf(d.t); at.workouts++; at.lifted += d.lifted; if (w !== week) at.weeks = Math.round((w - week) / DAY) === 7 ? at.weeks + 1 : 1; week = w;
    for (const k of Object.keys(MILES).reverse()) while (at[k] >= MILES[k][i[k]]) got.push({ kind: k, n: MILES[k][i[k]++], t: d.t });
  }
  if (Math.round((mondayOf(now) - week) / DAY) > 7) at.weeks = 0; // a whole week missed ends the run
  return { got: got.reverse(), next: Object.keys(MILES).filter(k => i[k] < MILES[k].length).map(k => ({ kind: k, n: MILES[k][i[k]], at: at[k], from: MILES[k][i[k] - 1] || 0 })) };
}

// Body map: the torso and legs joined, front and back, on a 100 x 182 grid.
const lower = d => { let i = 0; return d.replace(/-?[\d.]+/g, n => i++ % 2 ? Math.round((+n + 82) * 100) / 100 : n); };
const GLUTE = 'M49 7 C42 5.5 36 8 35 15 C34.3 21 38 25.5 43 25.5 C47 25.5 49 23 49.2 20 Z', HAMS = 'M34 28 C32.8 34 33.8 42 36 48 C38 42 39.3 34 39 28 Z M41 28 C41.5 35 41 42 40 48.5 C43 47 45.4 40 46.6 28.5 Z', CALF = 'M36 53 C33.8 60 35.2 68 38.8 74 C40 67 40 59 39.4 53 Z M41 53 C41 60 41 67 42 74 C44.8 68 46 60 44.6 53 Z';
const BODY_SKIN = HEAD + both(TORSO) + ' ' + both(lower(LOWER));
const SIDES = { front: { chest: PEC, shoulders: DELT, biceps: UPPER, forearms: FORE, core: ABS + ' ' + SIDE, quads: lower(THIGH) }, back: { back: [TRAP, SHOULDERBLADE, LAT].join(' '), lowback: LOWBACK, shoulders: DELT, triceps: UPPER, forearms: FORE, glutes: lower(GLUTE), hamstrings: lower(HAMS), calves: lower(CALF) } };
// Where to tap: left, top, width, height.
const TAPS = { front: [['shoulders', 20, 28, 15, 18], ['shoulders', 65, 28, 15, 18], ['chest', 35, 32, 30, 19], ['biceps', 15, 46, 17, 17], ['biceps', 68, 46, 17, 17], ['forearms', 8, 63, 19, 24], ['forearms', 73, 63, 19, 24], ['core', 33, 51, 34, 39], ['quads', 29, 90, 42, 42]], back: [['shoulders', 18, 28, 15, 18], ['shoulders', 67, 28, 15, 18], ['back', 33, 22, 34, 50], ['triceps', 15, 46, 17, 17], ['triceps', 68, 46, 17, 17], ['forearms', 8, 63, 19, 24], ['forearms', 73, 63, 19, 24], ['lowback', 36, 72, 28, 16], ['glutes', 31, 88, 38, 21], ['hamstrings', 29, 109, 42, 23], ['calves', 29, 133, 42, 27]] };
