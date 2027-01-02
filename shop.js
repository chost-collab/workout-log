'use strict';
// Shopping advice for a place with an equipment list: what to buy next, why, and which exercises it opens up.
// Everything is worked out from the equipment ticked, the built-in exercises and the sets logged. No shops, prices or links.
// size: where it lives. pick: how practical it is at home (1 best). free: something that does the same job for nothing. not: what a usual one can’t be used for.
const GOODS = {
  bar: { name: 'Pull-up bar', has: ['bar'], not: ['x-inverted-row'], pick: 1, size: 'Fits a doorway', pic: 'pull-up', tip: 'Measure your door frame, and check it’s sturdy and the bar is rated well above your body weight. Can’t do a pull-up yet? Start at the top and lower yourself slowly.' },
  band: { name: 'Resistance band', has: ['band'], pick: 1, size: 'Fits in a drawer', pic: 'band-pull-apart', tip: 'A light one is plenty for this.' },
  step: { name: 'Step or box', has: ['step'], pick: 1, size: 'Small', pic: 'step-up', tip: 'Look for a non-slip top, about knee height or lower.', free: 'The bottom stair can do the same job. If yours is safe to use, tap “I’ve got this” and save your money.' },
  bench: { name: 'Adjustable bench', has: ['bench', 'bench-flat', 'bench-low', 'bench-mid', 'bench-upright'], pick: 1, size: 'Needs floor space', pic: 'dumbbell-bench-press', tip: 'Pick one that goes flat, to a slope and upright.' },
  dips: { name: 'Dip bars', has: ['dips'], pick: .6, size: 'Needs floor space', pic: 'dip', tip: 'Dips are hard on the shoulders at first, so be comfortable with push-ups before buying.' },
  kettlebell: { name: 'Kettlebell', kind: 'kettlebell', kg: 12, pick: .6, size: 'Small', pic: 'kettlebell-swing', tip: 'One is enough.' },
  barbell: { name: 'Barbell and plates', kind: 'barbell', kg: 20, pick: .35, size: 'Needs a lot of space', pic: 'deadlift', tip: 'Squats and bench presses with one need a rack or safety bars, which take even more space.' },
};
// Dumbbells as they are usually sold.
const SOLD = { kg: [1, 2, 3, 4, 5, 6, 7.5, 8, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 40, 45, 50], lb: [2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100] };
const withGood = (kit, g, w) => ({ ...kit, has: [...new Set([...kit.has, ...(g.has || [])])], w: g.kind ? { ...kit.w, [g.kind]: [...(kit.w[g.kind] || []), w] } : kit.w });
/* Dumbbells are judged by what could be lifted with them, going by the best sets of the last 8 weeks or so, or by similar exercises for ones not done.
   Reps with another weight come from the same rule of thumb as everywhere else: best = weight x (1 + reps / 30). */
const lifts = () => { const m = new Map(), now = Date.now(), recent = now - RECENT * DAY;
  // Newest workout first. Older sets, up to half a year, only count for an exercise not done since, so the advice survives a break.
  for (const g of groups()) for (const s of g.sets) { if (s.t < now - 182 * DAY || !s.w || !s.r || isBar(s)) continue; const w = conv(s.w, s.u), o = m.get(s.ex) || { e: 0, at: {}, old: s.t < recent }; if (s.t < recent && !o.old) continue; o.e = Math.max(o.e, w * (1 + Math.min(s.r, 25) / 30)); o.at[w] = Math.max(o.at[w] || 0, s.r); m.set(s.ex, o) }
  return m };
const repsWith = (e, w) => Math.round((e / w - 1) * 30);
// Two guesses: the cautious one used for a first set, and the same without the caution. Only an exercise both agree on is a reason to buy something.
function guessFor(id, done) {
  const t = tableOf(id); if (t?.k !== 'w') return {};
  const l = [...done].map(([o, { e }]) => ({ e, a: alike(id, o), t: tableOf(o) })).filter(o => o.a >= .3 && o.t?.k === 'w').sort((x, y) => y.a - x.a).slice(0, 3);
  if (!l.length) return {}; const full = sum(l.map(o => o.e / o.t.v * o.a)) / sum(l.map(o => o.a)) * t.v; return { e: full * (.75 + .15 * l[0].a), full } }
const suits = ([lo, hi], n) => n >= lo - 1 && n <= hi + 5;

/* c: the place. Gives [{key, name, tier, why, opens: [ids], helps: [ids], tip, score, ...}], best first. tier: now, later (a weight that is still too
   heavy), skip (adds next to nothing) or low (moved to the bottom by hand, kept in c.skip). A new kind of movement counts far more than another
   version of one there already. */
let SHOP = null;
function shopFor(c) {
  if (!c?.kit) return [];
  const key = JSON.stringify([c.id, c.kit, c.items, c.items.map(nameOf), c.skip, unit(), all('me').main?.sex]), g = groups(); if (SHOP?.key === key && SHOP.g === g && SHOP.day === dayId()) return SHOP.l;
  const l = shopList(c); SHOP = { key, g, day: dayId(), l }; return l }
function shopList(c) {
  const kit = c.kit, u = unit(), can = LIB.filter(x => canDo(x, kit)), had = new Set(can.map(x => x.id)), moves = new Set(can.map(x => moveOf(x.id)?.[0])), out = [], few = p => can.filter(x => x.part === p).length < 6;
  for (const [key, g] of Object.entries(GOODS)) {
    if (g.kind ? kit.w[g.kind]?.length : kit.has.includes(key)) continue;
    const l = LIB.filter(x => !had.has(x.id) && !g.not?.includes(x.id) && canDo(x, withGood(kit, g, 1))); if (!l.length) continue;
    const fresh = l.filter(x => !moves.has(moveOf(x.id)?.[0])), score = g.pick * (Math.min(3, fresh.length) * 8 + Math.min(4, l.length) * 2 + (l.some(x => few(x.part)) ? 4 : 0));
    const works = fresh.some(x => moveOf(x.id)?.[0] === 'pulldown') ? `Nothing here lets you pull down from above.${can.some(x => moveOf(x.id)?.[0] === 'row') ? ' Rows train your back too, but they don’t do the same job.' : ''}` : fresh.length ? `It trains ${areaWord(fresh)} in a way nothing you have can.` : `You can already train ${areaWord(l)} here, so it adds variety rather than filling a gap.`;
    out.push({ key, ...g, tier: score < 4 ? 'skip' : 'now', say: `${plural(l.length, 'new exercise')}, ${g.size.replace(/^./, m => m.toLowerCase())}`, why: works, opens: l.sort((a, b) => (moveOf(b.id)?.[2] || 0) - (moveOf(a.id)?.[2] || 0)).map(x => x.id), helps: [], score });
  }
  out.push(...dumbbells(c, can, u));
  // A weight moved down takes the others for the same gap with it.
  const low = g => c.skip?.includes(g.key) || g.gap && c.skip?.some(k => { const w = /^db-/.test(k) && +k.slice(3); return w > g.gap[0] && w < g.gap[1] });
  return out.map(g => low(g) ? { ...g, tier: 'low' } : g).sort((a, b) => b.score - a.score)}
const areaWord = l => { const a = uniq(l.map(x => x.part.toLowerCase())); return a.length === 1 ? 'your ' + a[0] : 'your ' + listOf(a.slice(0, 3)) };
const pairOf = (w, u) => ({ key: 'db-' + w, name: `A pair of ${w} ${u} dumbbells`, kind: 'dumbbell', w, size: 'Small' });
// For each gap between the dumbbells there are, and past both ends: the weight that is right for the most exercises, or the next one up and when it will be.
function dumbbells(c, can, u) {
  const own = uniq(kitList(c.kit, 'dumbbell').map(x => conv(...x))).filter(w => w > 0).sort((a, b) => a - b), out = [];
  if (!own.length) { const w = u === 'kg' ? 7.5 : 15, l = LIB.filter(x => canDo(x, { ...c.kit, w: { ...c.kit.w, dumbbell: [w] } }) && !can.includes(x)); return l.length ? [{ ...pairOf(w, u), tier: 'now', say: plural(l.length, 'new exercise') + ', small', pic: 'biceps-curl', opens: l.map(x => x.id), helps: [], score: 40, why: 'Dumbbells open up more exercises at home than anything else.', tip: 'Get a pair for presses, curls and raises. One is enough for rows and goblet squats.' }] : [] }
  const done = lifts(), all = can.filter(x => c.items.includes(x.id) && /dumbbell/.test(needOf(x)) && !x.body && !holds(x.id)).map(x => ({ id: x.id, r: rangeFor(x.id), ...(done.get(x.id) || { guess: 1, ...guessFor(x.id, done) }) })).filter(q => q.e);
  const low = id => esc(nameOf(id)).toLowerCase(), kg = w => `${w} ${u}`;
  [0, ...own].forEach((a, i) => {
    const b = own[i] ?? Infinity, top = b === Infinity; let sold = SOLD[u].filter(w => w > a * 1.08 && (top ? w <= Math.max(a * 1.35, SOLD[u].find(v => v > a * 1.08)) : w < b / 1.08)); if (!sold.length) return;
    const worth = sold.filter(w => w >= a * 1.15); if (worth.length) sold = worth; // the same weight now as the one named under Later
    // fix: nothing here is right for it and this is. step: every rep is done with the one below, and this is the next one up that can be lifted.
    const judge = w => { const fix = all.filter(q => [q.e, q.full || q.e].every(e => suits(q.r, repsWith(e, w)) && !own.some(o => suits(q.r, repsWith(e, o))))), step = a ? all.filter(q => !q.guess && !fix.includes(q) && q.at[a] >= q.r[1] && repsWith(q.e, w) >= q.r[0] - 1 && w >= a * 1.08 && (top || repsWith(q.e, b) < q.r[0] - 1)) : [], mine = fix.filter(q => !q.guess);
      return { w, fix, step, mine, ok: mine.length || step.length || fix.length > 2, score: Math.min(20, mine.length * 3 + (fix.length - mine.length) * 1.5 + step.length * 4) } };
    // What has really been lifted decides, then the guesses, then the middle of the gap.
    const sure = j => j.mine.length + j.step.length, best = sold.map(judge).filter(j => j.ok).reduce((x, y) => !x || sure(y) > sure(x) || sure(y) === sure(x) && (y.score > x.score || y.score === x.score && Math.abs(y.w - Math.sqrt(a * b)) < Math.abs(x.w - Math.sqrt(a * b))) ? y : x, null);
    if (best) {
      const { w, fix, step, mine } = best, q = mine.sort((x, y) => (x.at[b] || 99) - (y.at[b] || 99))[0], s = step[0], n = fix.length + step.length, n1 = q && repsWith(q.e, w);
      const between = top ? `${kg(a)} is too light` : !a ? `${kg(b)} is too heavy` : `${kg(b)} is too heavy and ${kg(a)} is too light`;
      const ready = s => `You’ve done ${kg(a)} × ${s.at[a]} on ${low(s.id)}, so you’re ready for more: about ${plural(repsWith(s.e, w), 'rep')} with ${kg(w)}.`, same = fix.length > 1 ? ' It’s the same for the others here.' : '';
      const why = [q && q.at[a] >= q.r[1] ? ready(q) : q ? `${q.at[b] ? `You got ${plural(q.at[b], 'rep')} of ${low(q.id)} with ${kg(b)}${a ? `, and ${kg(a)} is too light` : ''}.` : `For ${low(q.id)}, ${between}.`} ${kg(w)} should give you about ${n1}.${same}` : fix.length ? `Going by your other lifts, ${between} for ${plural(fix.length, 'exercise')} here.` : '', s && !(q && q.at[a] >= q.r[1]) ? ready(s) : ''].filter(Boolean).join(' ');
      return out.push({ ...pairOf(w, u), gap: [a, b], tier: 'now', say: fix.length ? `Right for ${plural(n, 'exercise')}` : 'Your next weight up', why, pic: slug((q || s || fix[0]).id), opens: [], helps: [...mine, ...step, ...fix.filter(q => q.guess)].map(q => q.id), score: Math.max(4, best.score) }) }
    // Too soon: the next one up, and how many reps with the one below it would take.
    const w = a && sold.find(w => w >= a * 1.15) || sold.at(-1); if (!a || !top && b / a < 1.35) return;
    const l = all.filter(q => !q.guess && q.at[a] && suits(q.r, repsWith(q.e, a))).map(q => ({ ...q, now: q.at[a], need: Math.max(q.at[a] + 1, Math.ceil((w * (1 + q.r[0] / 30) / a - 1) * 30)) })).sort((x, y) => y.now / y.need - x.now / x.need), q = l[0]; if (!q || q.need > 25 || q.now / q.need < .5) return;
    const n = repsWith(q.e, w); out.push({ ...pairOf(w, u), gap: [a, b], tier: 'later', now: q.now, need: q.need, from: a, on: low(q.id), pic: slug(q.id), why: n > 0 ? `Today you’d get about ${plural(n, 'rep')} of ${low(q.id)} with ${kg(w)}. That’s too few to build on.` : `${kg(w)} is still too heavy for ${low(q.id)}.`, opens: [], helps: [q.id], score: q.now / q.need });
  });
  // One adjustable pair does the job of several.
  if (out.length) { const most = Math.max(...out.map(g => g.w)), to = SOLD[u].find(w => w > most && w % 5 === 0) || most; for (const g of out) g.tip = out.length > 1 ? `Get a pair. An adjustable pair that goes up to ${kg(to)} each would cover this and the other dumbbells here.` : 'Get a pair.' }
  return out}

/* ---------- pages ---------- */
const buyName = g => g.name.replace(/^A pair/, 'a pair').replace(/^[B-Z]/, m => m.toLowerCase());
const topBuy = c => shopFor(c).find(g => g.tier === 'now');
const shopLine = c => { const a = topBuy(c); return a ? 'First pick: ' + buyName(a) : 'You’re well set up' };
// The end of the set-up line on the first screen: the best thing to buy next, where there is one.
const buyNext = c => { const a = c.kit && topBuy(c); return a ? '. Best buy: ' + esc(buyName(a)) : ''; };
const shopRow = c => c?.kit ? `<button class="row" data-a="shop" data-id="${esc(c.id)}" id="shoprow"><span class="tx"><b>What to buy next</b><small>${esc(shopLine(c))}</small></span><span aria-hidden="true">›</span></button>` : '';
function skipText(l) {
  const one = l.filter(g => g.opens.length === 1), more = l.filter(g => g.opens.length > 1), cap = s => s.replace(/^./, m => m.toUpperCase());
  return [one.length && `${cap(listOf(one.map(buyName)))}. ${one.length > 1 ? 'Each adds' : 'It adds'} one exercise, much like ones you have.`, ...more.map(g => `${cap(buyName(g))} would add ${g.opens.length}, but ${/space/.test(g.size) ? g.size.replace(/^./, m => m.toLowerCase()) : 'much like ones you have'}.`)].filter(Boolean).join(' ') }
function shopPage(c) {
  const l = shopFor(c), of = t => l.filter(g => g.tier === t), now = of('now'), later = of('later'), skip = of('skip'), low = of('low'), open = S.buy === undefined ? now[0]?.key : S.buy;
  const more = g => { const ids = g.opens.length ? g.opens : g.helps; return `<div class="bd"><h3>Why</h3><p>${g.why}</p>${g.tier === 'later' ? '' : `<h3>${g.opens.length ? 'What it unlocks' : 'What it’s right for'}</h3><div class="unl">${ids.slice(0, 6).map(id => `<button data-a="go" data-v="ex/${esc(id)}" id="un-${esc(id)}">${pic(slug(id))}<span>${esc(ex(id)?.name || libOf(id).name)}</span></button>`).join('')}</div>${ids.length > 6 ? `<p class="soft small">And ${ids.length - 6} more.</p>` : ''}`}
    ${g.free ? `<p class="freeb"><b>Try this first</b>${esc(g.free)}</p>` : ''}<h3>Before you buy</h3><p>${esc(g.tip)}</p><div class="btns"><button class="go" data-a="bought" data-k="${g.key}" id="bought">I’ve got this</button><button class="fill" data-a="notbuy" data-k="${g.key}" id="notbuy">Move to bottom</button></div></div>` };
  const card = (g, i) => { const on = open === g.key, wait = g.tier === 'later'; return `<section class="buy${i || wait ? '' : ' bestbuy'}"><button class="row" data-a="buyopen" data-k="${g.key}" id="by-${g.key.replace('.', '_')}" aria-expanded="${on}"><span class="th">${pic(g.pic)}</span><span class="tx">${i || wait ? '' : '<span class="tag">Best first buy</span>'}<b>${esc(g.name)}</b>${wait ? `<small>When you can do ${g.from} ${unit()} × ${g.need} on ${g.on}</small><span class="pg" aria-hidden="true"><i style="width:${Math.round(g.now / g.need * 100)}%"></i></span><small>You’re at ${g.now}</small>` : `<small>${esc(g.say)}</small>`}</span><span class="chev" aria-hidden="true">›</span></button>${on ? more(g) : ''}</section>` };
  return `${backBar()}${notice()}<div class="pad ex"><h1>What to buy next</h1><p class="soft">For ${esc(c.name)}, going by what you own and what you’ve been lifting.</p></div>
  ${now.length ? '' : '<div class="nofav"><h2>You’re well set up</h2><p class="soft">Nothing would make much difference right now. This changes as you get stronger.</p></div>'}
  <div class="buys">${now.map(card).join('')}${later.length ? `<h2 class="less">Later, when you’re ready</h2>${later.map(card).join('')}` : ''}${skip.length ? `<h2 class="less">Skip these for now</h2><p class="skips" id="skips">${esc(skipText(skip))}</p>` : ''}
  ${low.length ? `<h2 class="less">Moved to the bottom</h2>${low.map(g => `<section class="buy"><div class="row"><span class="th">${pic(g.pic)}</span><span class="tx"><b>${esc(g.name)}</b>${g.say ? `<small>${esc(g.say)}</small>` : ''}</span><button class="fill mvb" data-a="buyback" data-k="${g.key}" id="bk-${g.key.replace('.', '_')}" aria-label="Move ${esc(buyName(g))} back up">Move back</button></div></section>`).join('')}` : ''}</div>`}
const shopPlaces = () => { const l = places().filter(c => c.kit && shopFor(c).length); return l.length ? `<section class="panel" style="margin-top:22px"><h2>What to buy next</h2>${l.map(c => `<button class="row chg" data-a="shop" data-id="${esc(c.id)}" id="shop-${esc(c.id)}"><span class="tx"><b>For ${esc(c.name)}</b><small>${esc(shopLine(c))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</section>` : '' };
// The place the page is about, which isn't always the one a workout is going on at.
const shopAt = () => places().find(c => route() === 'shop/' + c.id) || here();
const SHOP_ACTS = {
  shop(b) { S.buy = undefined; go('shop/' + (b.id || here().id)) },
  buyopen(b) { const l = shopFor(shopAt()), now = S.buy === undefined ? l.find(g => g.tier === 'now')?.key : S.buy; S.buy = now === b.k ? null : b.k; render() },
  // Moved down, not hidden: it stays on the page and can come back.
  notbuy(b) { const { id, ...c } = shopAt(); S.buy = undefined; put('collections', id, { ...c, skip: uniq([...(c.skip || []), b.k]) }); render(); scrollTo(0, 0); toast('Moved to the bottom', () => put('collections', id, c)) },
  buyback(b) { const { id, skip = [], ...c } = shopAt(), g = shopFor(shopAt()).find(g => g.key === b.k), left = skip.filter(k => k !== b.k && !(g?.gap && /^db-/.test(k) && +k.slice(3) > g.gap[0] && +k.slice(3) < g.gap[1])); S.buy = undefined; put('collections', id, { ...c, ...(left.length ? { skip: left } : {}) }); render(); scrollTo(0, 0); toast('Moved back up', () => put('collections', id, { ...c, skip })) },
  // Adds it to the equipment, and offers the exercises it opens up the next time the place is open.
  bought(b) { const { id, ...c } = shopAt(), g = shopFor(shopAt()).find(g => g.key === b.k); if (!g) return;
    if (g.kind && g.kind !== 'dumbbell') { if (cur() && here().id !== id) return toast('Finish this workout first, then add it'); setPref({ place: id }); D = draft(here()); D.open = g.kind; return go('place/kit') } // asks which weights
    const w = g.kind && [g.w, unit()], kit = withGood(c.kit, g, w), add = g.opens.filter(i => !c.items.includes(i));
    if (g.kind) kit.w[g.kind] = kit.w[g.kind].sort((x, y) => conv(...[x].flat().concat(kit.u).slice(0, 2)) - conv(...[y].flat().concat(kit.u).slice(0, 2)));
    S.buy = undefined; put('collections', id, { ...c, kit, items: [...c.items, ...add] }); for (const i of add) if (!all('exercises')[i]) { const x = libOf(i); put('exercises', i, { name: x.name, body: x.body, kit: '', inc: 2.5 }) }
    render(); scrollTo(0, 0); toast(add.length ? `Added to ${c.name}, with ${plural(add.length, 'new exercise')}` : `Added to ${c.name}`, () => put('collections', id, c)) },
};
