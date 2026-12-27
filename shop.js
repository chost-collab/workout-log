'use strict';
// Shopping advice for a place with an equipment list: what to buy next, why, and which exercises it opens up.
// Everything is worked out from the equipment ticked, the built-in exercises and the sets logged. No shops, prices or links.
// size: where it lives. pick: how practical it is at home (1 best). free: something that does the same job for nothing.
const GOODS = {
  bar: { name: 'Pull-up bar', has: ['bar'], pick: 1, size: 'Fits a doorway', pic: 'pull-up', tip: 'Measure your door frame first, and check the bar is rated well above your body weight.' },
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
// The size between two weights that splits the jump best, or null when nothing is sold in between.
function between(a, b, u) { const mid = Math.sqrt(a * b), l = SOLD[u].filter(w => w > a * 1.08 && w < b / 1.08); return l.length ? l.reduce((x, y) => Math.abs(y - mid) < Math.abs(x - mid) ? y : x) : null }

/* c: the place. Gives [{key, name, why, opens: [ids], helps: [ids], size, tip, free, score}], best first.
   A new kind of movement counts far more than another version of one there already. */
function shopFor(c) {
  if (!c?.kit) return [];
  const kit = c.kit, u = unit(), can = LIB.filter(x => canDo(x, kit)), moves = new Set(can.map(x => moveOf(x.id)?.[0])), out = [], few = p => can.filter(x => x.part === p).length < 6;
  for (const [key, g] of Object.entries(GOODS)) {
    if (g.kind ? kit.w[g.kind]?.length : kit.has.includes(key)) continue;
    const had = new Set(can.map(x => x.id)), l = LIB.filter(x => !had.has(x.id) && canDo(x, withGood(kit, g, 1))); if (!l.length) continue;
    const fresh = l.filter(x => !moves.has(moveOf(x.id)?.[0])), score = g.pick * (Math.min(3, fresh.length) * 8 + Math.min(4, l.length) * 2 + (l.some(x => few(x.part)) ? 4 : 0));
    const works = fresh.some(x => moveOf(x.id)?.[0] === 'pulldown') ? 'You have nothing here that pulls down from above, which is one of the main ways to train your back. This fills that gap.' : fresh.length ? `It trains ${areaWord(fresh)} in a way nothing you have can.` : `You can already train ${areaWord(l)} here, so it adds variety rather than filling a gap.`;
    out.push({ key, ...g, w: g.kind && conv(g.kg, 'kg'), why: works, opens: l.sort((a, b) => (moveOf(b.id)?.[2] || 0) - (moveOf(a.id)?.[2] || 0)).map(x => x.id), helps: [], score });
  }
  return [...out, ...dumbbells(c, can, u)].filter(g => !c.skip?.includes(g.key)).sort((a, b) => b.score - a.score)}
const areaWord = l => { const a = uniq(l.map(x => x.part.toLowerCase())); return a.length === 1 ? 'your ' + a[0] : 'your ' + listOf(a.slice(0, 3)) };
// The jumps between the dumbbells there are, and the next one up from the heaviest.
function dumbbells(c, can, u) {
  const own = uniq(kitList(c.kit, 'dumbbell').map(x => conv(...x))).sort((a, b) => a - b), size = 'Small', out = [];
  const two = 'Get a pair for presses, curls and raises. One is enough for rows and goblet squats.';
  if (!own.length) { const w = u === 'kg' ? 7.5 : 15, l = LIB.filter(x => canDo(x, { ...c.kit, w: { ...c.kit.w, dumbbell: [w] } }) && !can.includes(x)); return l.length ? [{ key: 'db-' + w, name: `A pair of ${w} ${u} dumbbells`, kind: 'dumbbell', w, size, pic: 'biceps-curl', opens: l.map(x => x.id), helps: [], score: 40, why: 'Dumbbells open up more exercises at home than anything else.', tip: two }] : [] }
  // What is lifted now, for everything here that uses dumbbells and has been done.
  const now = can.filter(x => /dumbbell/.test(needOf(x)) && last(x.id)).map(x => { const q = planAt(x.id, c); return { id: x.id, w: q.was ?? q.w, r: last(x.id).r, hi: rangeFor(x.id)[1] } });
  own.forEach((a, i) => {
    const b = own[i + 1], w = b ? between(a, b, u) : SOLD[u].find(v => v >= a * 1.15); if (!w || b && b / a < 1.35) return;
    const on = now.filter(q => q.w === a), ready = on.filter(q => q.r >= q.hi), names = (l, k = 2) => listOf([...l.slice(0, k).map(q => nameOf(q.id).toLowerCase()), ...(l.length > k ? [plural(l.length - k, 'other')] : [])]);
    if (!on.length && (!b || a < 3)) return;
    const jump = b && Math.round((b / a - 1) * 100), who = ready.length ? ready : on;
    const why = b ? `Your dumbbells go from ${a} straight to ${b} ${u}, which is ${jump >= 100 ? 'more than double' : jump + '% more'}.${who.length ? ` You’re on ${a} ${u} for ${names(who)}, and a jump that size usually means getting stuck.` : ''}`
      : `${a} ${u} is your heaviest, and you’re already using it for ${names(who)}. ${ready.length ? 'You’re hitting every rep, so you’ve nowhere left to go but more reps.' : 'You’ll need the next one before long.'}`;
    out.push({ key: 'db-' + w, name: `A pair of ${w} ${u} dumbbells`, kind: 'dumbbell', up: !b, w, size, pic: slug(who[0]?.id) || 'biceps-curl', why, opens: [], helps: who.map(q => q.id), tip: two, score: Math.min(5, on.length) * 4 + Math.min(3, ready.length) * 5 + (b ? Math.min(6, jump / 20) : 0) });
  });
  return out}
// What a plan here would start an exercise on.
const planAt = (id, c) => { const was = here(); return was?.id === c.id ? planItem(id, 3) : { w: conv(last(id).w, last(id).u) } };

/* ---------- pages ---------- */
const buyName = g => g.name.replace(/^A pair/, 'a pair').replace(/^[B-Z]/, m => m.toLowerCase());
const shopLine = c => { const [a] = shopFor(c); return a ? 'First pick: ' + buyName(a) : 'You’re well set up' };
// The end of the set-up line on the first screen: the best thing to buy next, where there is one.
const buyNext = c => { const [a] = c.kit ? shopFor(c) : []; return a ? '. Best buy: ' + esc(buyName(a)) : ''; };
const shopRow = c => c?.kit ? `<button class="row" data-a="shop" data-id="${esc(c.id)}" id="shoprow"><span class="tx"><b>What to buy next</b><small>${esc(shopLine(c))}</small></span><span aria-hidden="true">›</span></button>` : '';
function shopPage(c) {
  const l = shopFor(c), open = S.buy === undefined ? l[0]?.key : S.buy, dbs = l.filter(g => g.kind === 'dumbbell').length;
  return `${backBar()}${notice()}<div class="pad ex"><h1>What to buy next</h1><p class="soft">For ${esc(c.name)}, going by what you own and what you’ve been lifting there. You can carry on fine without any of it.</p></div>
  <div class="buys">${l.map((g, i) => { const less = g.score < 4 && (!i || l[i - 1].score >= 4) ? '<h2 class="less">Nice to have, not needed</h2>' : '', on = open === g.key, ids = g.opens.length ? g.opens : g.helps; return `${less}<section class="buy${i ? '' : ' bestbuy'}"><button class="row" data-a="buyopen" data-k="${g.key}" id="by-${g.key.replace('.', '_')}" aria-expanded="${on}"><span class="th">${pic(g.pic)}</span><span class="tx">${i ? '' : '<span class="tag">Best first buy</span>'}<b>${esc(g.name)}</b><small>${g.opens.length ? plural(g.opens.length, 'new exercise') : g.up ? 'Your next weight up' : 'Fills a gap in your weights'}${g.kind === 'dumbbell' ? '' : ', ' + g.size.replace(/^./, m => m.toLowerCase())}</small></span><span class="chev" aria-hidden="true">›</span></button>
   ${on ? `<div class="bd"><h3>Why</h3><p>${esc(g.why)}</p><h3>${g.opens.length ? 'What it unlocks' : 'What it helps with'}</h3>${ids.length ? `<div class="unl">${ids.slice(0, 6).map(id => `<button data-a="go" data-v="ex/${esc(id)}" id="un-${esc(id)}">${pic(slug(id))}<span>${esc(ex(id)?.name || libOf(id).name)}</span></button>`).join('')}</div>${ids.length > 6 ? `<p class="soft small">And ${ids.length - 6} more.</p>` : ''}` : '<p>Lighter exercises, and coming back after a break.</p>'}
    ${g.free ? `<p class="freeb"><b>Try this first</b>${esc(g.free)}</p>` : ''}<h3>Before you buy</h3><p>${esc(g.tip)}</p><div class="btns"><button class="go" data-a="bought" data-k="${g.key}" id="bought">I’ve got this</button><button class="fill" data-a="notbuy" data-k="${g.key}" id="notbuy">Not for me</button></div></div>` : ''}</section>` }).join('')}</div>
  ${l.length ? '' : '<div class="nofav"><h2>You’re well set up</h2><p class="soft">Nothing would make much difference right now. This changes as you get stronger.</p></div>'}
  <div class="pad" style="padding-top:16px">${dbs > 1 ? '<p class="small soft" id="adjtip">Thinking of getting more than one pair? An adjustable set covers every weight here and takes up less room.</p>' : ''}${c.skip?.length ? '<button class="fill wide" style="margin-top:14px" data-a="buyall" id="buyall">Show the ones you hid</button>' : ''}</div>`}
const shopPlaces = () => { const l = places().filter(c => c.kit && shopFor(c).length); return l.length ? `<section class="panel" style="margin-top:22px"><h2>What to buy next</h2>${l.map(c => `<button class="row chg" data-a="shop" data-id="${esc(c.id)}" id="shop-${esc(c.id)}"><span class="tx"><b>For ${esc(c.name)}</b><small>${esc(shopLine(c))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</section>` : '' };
// The place the page is about, which isn't always the one a workout is going on at.
const shopAt = () => places().find(c => route() === 'shop/' + c.id) || here();
const SHOP_ACTS = {
  shop(b) { S.buy = undefined; go('shop/' + (b.id || here().id)) },
  buyopen(b) { const l = shopFor(shopAt()), now = S.buy === undefined ? l[0]?.key : S.buy; S.buy = now === b.k ? null : b.k; render() },
  notbuy(b) { const { id, ...c } = shopAt(); S.buy = undefined; put('collections', id, { ...c, skip: [...(c.skip || []), b.k] }); render(); toast('Hidden', () => put('collections', id, c)) },
  buyall() { const { id, skip, ...c } = shopAt(); put('collections', id, c); render() },
  // Adds it to the equipment, and offers the exercises it opens up the next time the place is open.
  bought(b) { const { id, ...c } = shopAt(), g = shopFor(shopAt()).find(g => g.key === b.k); if (!g) return;
    if (g.kind && g.kind !== 'dumbbell') { if (cur() && here().id !== id) return toast('Finish this workout first, then add it'); setPref({ place: id }); D = draft(here()); D.open = g.kind; return go('place/kit') } // asks which weights
    const w = g.kind && [g.w, unit()], kit = withGood(c.kit, g, w), add = g.opens.filter(i => !c.items.includes(i));
    if (g.kind) kit.w[g.kind] = kit.w[g.kind].sort((x, y) => conv(...[x].flat().concat(kit.u).slice(0, 2)) - conv(...[y].flat().concat(kit.u).slice(0, 2)));
    S.buy = undefined; put('collections', id, { ...c, kit, items: [...c.items, ...add] }); for (const i of add) if (!all('exercises')[i]) { const x = libOf(i); put('exercises', i, { name: x.name, body: x.body, kit: '', inc: 2.5 }) }
    render(); scrollTo(0, 0); toast(add.length ? `Added to ${c.name}, with ${plural(add.length, 'new exercise')}` : `Added to ${c.name}`, () => put('collections', id, c)) },
};
