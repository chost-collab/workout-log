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
// The best set of an exercise between two times, as an estimated one-rep best, or as reps without a weight. Sets with a barbell are left out.
const maxIn = (id, from, to = Infinity) => Math.max(0, ...groups().filter(g => !g.live || to === Infinity).flatMap(g => g.sets).filter(s => s.ex === id && s.t >= from && s.t < to && !isBar(s) && !(ex(id)?.body && s.w)).map(s => strength({ id, w: conv(s.w, s.u), r: s.r })));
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
  const mine = g.sets.filter(s => s.ex === id), bar = isBar(mine.at(-1)), old = Math.max(0, ...mine.filter(s => isBar(s) === bar && !(ex(id).body && s.w)).map(s => strength({ id, w: conv(s.w, s.u), r: s.r }))); if (!old) return null;
  const l = bar ? [] : likes(id, RUSTY).map(o => ({ ...o, was: maxIn(o.id, g.at - 14 * DAY, g.at + 7 * DAY) })).filter(o => o.was), f = l.length ? Math.max(.85, Math.min(1.1, sum(l.map(o => o.e / o.was * o.a)) / sum(l.map(o => o.a)))) : 1 - Math.min(.2, (days / 7 - 3) * .03);
  const low = Math.min(...mine.map(s => s.r)); let n = fromMax(id, old * f); if (ex(id).body) n.w = q.w;
  // Never down to a far lighter weight: the same one for a rep or so less.
  else if (n.w < q.was && noEasier(q.was, low, n.w)) n = { w: q.was, aim: Math.max(1, Math.min(low, Math.floor((old * f / q.was - 1) * 30) - 1)) };
  const power = o => strength({ id, w: o.w || 0, r: o.aim }); if (f <= 1 ? power(n) >= power(q) : power(n) <= power(q)) return null;
  return { ...n, why: 'rusty', days, f: Math.round(f * 100) / 100, was: q.was, like: (f > 1 ? l.filter(o => o.e > o.was) : l).map(o => o.id) } }
const nameList = l => listOf(l.map(i => nameOf(i).toLowerCase()));
