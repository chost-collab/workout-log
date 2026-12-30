// At the heaviest weight: reps build up to 20, then a harder exercise is offered.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const INC = 'x-incline-dumbbell-press', FLY = 'x-incline-fly';
// done: [exercise, weight, ...reps], all in one workout three days ago
const seed = async (page, done, { items = [INC, 'x-floor-fly', FLY, 'x-overhead-press', 'x-push-up', 'x-goblet-squat'], w = [4, 8, 12, 16] } = {}) => {
  await page.evaluate(([done, items, w]) => {
    const put = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), at = Date.now() - 3 * 864e5, day = {}; let n = 0;
    for (const [ex, kg, ...reps] of done) for (const r of reps) day['s' + n] = { p: 'h', s: 'w', ex, n: '', w: kg, r, u: 'kg', t: at + n++ * 1000 };
    put('collections', { h: { name: 'Home', items, kit: { u: 'kg', w: { dumbbell: w }, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 }, at: 2, seen: 99 } }); put('prefs', { main: { unit: 'kg', place: 'h', rest: 90 } }); put('workouts', { w: { p: 'h', n: 'Home', at, end: at + 18e5 } }); put('day.' + dayId(new Date(at)), day);
  }, [done, items, w]); await page.reload();
};
const next = (page, id, sets = 3, keep) => page.evaluate(([id, sets, keep]) => { const q = planItem(id, sets, keep); return [q.w, q.sets, q.aim, q.why]; }, [id, sets, keep]);
const list = (page, ...ids) => page.evaluate(ids => { go(''); S.plan = { p: 'h', areas: ['Chest'], limit: 0, bench: '', missed: [], none: [], swaps: [], pairs: [], list: ids.map(i => planItem(i, 3)), start: [] }; go('plan/list'); }, ids);

test('with nothing heavier, sets go to four and then reps build up to 20', async ({ page }) => {
  const at = async (...reps) => { await seed(page, [[INC, 16, ...reps]]); return next(page, INC); };
  expect(await at(12, 12, 12)).toEqual([16, 4, 12, 'set']); expect(await at(12, 12, 12, 12)).toEqual([16, 4, 14, 'climb']); expect(await at(14, 14, 14, 14)).toEqual([16, 4, 16, 'climb']);
  expect(await at(15, 14, 13, 13)).toEqual([16, 4, 15, 'climb']); expect(await at(19, 19, 19, 19)).toEqual([16, 4, 20, 'climb']); expect(await at(20, 20, 20, 20)).toEqual([16, 4, 20, 'max']); expect(await at(22, 21, 20)).toEqual([16, 3, 20, 'max']);
  expect((await at(12, 12, 11, 10))[3]).toBe('more'); // not at the top yet
  // No time for a fourth set: reps instead. And with a heavier weight here, that comes first as before.
  await seed(page, [[INC, 16, 12, 12, 12]]); expect(await next(page, INC, 3, true)).toEqual([16, 3, 14, 'climb']); expect(await page.evaluate(id => suggest([{ ex: id, sets: 3 }], 1)[0].why, INC)).toBe('climb');
  await seed(page, [[INC, 12, 15, 15, 15]]); expect(await next(page, INC)).toEqual([16, 3, 8, 'up']);
  // The same with no weight.
  await seed(page, [['x-push-up', 0, 15, 15, 15, 15]]); expect(await next(page, 'x-push-up')).toEqual([0, 4, 17, 'climb']);
});

test('while building up, the next set asks for what was done, past the usual range', async ({ page }) => {
  await seed(page, [[INC, 16, 14, 14, 14, 14]]); await list(page, INC, 'x-goblet-squat');
  await expect(page.locator('#p-' + INC)).toContainText('4 sets of 12 to 20, 16 kgYour heaviest weight, so build up reps: aim for 16'); await expect(page.locator('#sx-' + INC)).toHaveText('Swap');
  await tap(page, '#startplan'); await expect(page.locator('#b-' + INC + ' .aim')).toHaveText('Try 16 kg × 16');
  const say = r => page.evaluate(([id, r]) => { addSet(id, r, 16); noMoment(); render(); }, [INC, r]);
  await say(16); await expect(page.locator('#b-' + INC + ' .aim')).toHaveText('Try 16 kg × 16'); await say(15); await expect(page.locator('#b-' + INC + ' .aim')).toHaveText('Try 16 kg × 15');
  // Correcting a set works it out the same way, and so does reading it back from a backup.
  await page.evaluate(() => { const { id, d, ...o } = doneNow().at(-1); changeSet(d, id, { ...o, r: 17 }); render(); }); await expect(page.locator('#b-' + INC + ' .aim')).toHaveText('Try 16 kg × 17');
  expect(await page.evaluate(() => Object.values(readBackup(backupText()).workouts).find(w => w.plan).plan.list[0].why)).toBe('climb');
});

test('at 20 in every set the row offers to go harder, with the harder one first', async ({ page }) => {
  await seed(page, [[INC, 16, 20, 20, 20, 20]]); await list(page, INC, 'x-goblet-squat');
  await expect(page.locator('#p-' + INC)).toContainText('4 sets of 20, 16 kgYou’ve maxed this out. Incline fly is the next step'); await expect(page.locator('#sx-' + INC)).toHaveText('Go harder'); await expect(page.locator('.hard')).toHaveCount(1);
  await tap(page, '#sx-' + INC); const top = page.locator('.recs .row').first(); await expect(top).toHaveAttribute('id', 'to-' + FLY); await expect(top).toContainText('Harder'); await expect(top).toContainText(/Starts at \d+ kg\./); await expect(page.locator('#to-' + FLY)).toHaveCount(1);
  await tap(page, '#to-' + FLY); await expect(page.locator('#p-' + FLY)).toBeVisible(); await expect(page.locator('#p-' + INC)).toHaveCount(0); await expect(page.locator('.hard')).toHaveCount(0);
});

test('with nothing harder here, it says what else to do and keeps Swap', async ({ page }) => {
  await seed(page, [[INC, 16, 20, 20, 20, 20]], { items: [INC, 'x-goblet-squat'] }); await list(page, INC, 'x-goblet-squat');
  await expect(page.locator('#p-' + INC)).toContainText('Heavier dumbbells are the next step'); await expect(page.locator('#sx-' + INC)).toHaveText('Swap');
  await seed(page, [['x-push-up', 0, 20, 20, 20, 20]], { items: ['x-push-up', 'x-goblet-squat'] }); await list(page, 'x-push-up'); await expect(page.locator('#p-x-push-up')).toContainText('You’ve maxed this out, so stay at 20');
  // A kind of push-up that takes more is the next step from push-ups, and one in the plan already is not offered.
  await seed(page, [['x-push-up', 0, 20, 20, 20, 20]], { items: ['x-push-up', 'x-pike-push-up', 'x-diamond-push-up'] }); await list(page, 'x-push-up'); await expect(page.locator('#sx-x-push-up')).toHaveText('Go harder'); await tap(page, '#sx-x-push-up'); await expect(page.locator('#to-x-diamond-push-up')).toContainText(/Starts at \d+ reps/);
  await list(page, 'x-push-up', 'x-diamond-push-up', 'x-pike-push-up'); await expect(page.locator('#sx-x-push-up')).toHaveText('Swap');
});
