// QA: pausing the rest timer.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const X = ['push-up', 'biceps-curl', 'dumbbell-row', 'goblet-squat', 'plank', 'sit-up'].map(i => 'x-' + i);
const seed = async (page, prefs = {}, name = 'Home') => {
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name, items: X, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [], mid: 1 } } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90, ...prefs } } }); await page.reload();
};
const log = async page => { await page.evaluate(() => { addSet('x-push-up', 10, 0); noMoment(); render(); }); };

const say = page => page.locator('#restsay'), num = page => page.locator('#restleft'), P = '#restpause';

test('Pause tapped just as the rest runs out says it is over, and is not left stuck', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(1000);
  await page.evaluate(() => { const r = resting(); S.rest = { t: r.s.t, add: -r.left - 0.3 }; $('restpause').click(); });
  await expect(say(page)).toHaveText('Rest over'); await expect(page.locator(P)).toBeHidden(); await page.clock.runFor(3000); await expect(num(page)).toHaveText('+0:03'); await expect(say(page)).toHaveText('Rest over');
});

test('deleting, undoing and changing the last set while paused', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(5000); await log(page); await page.clock.runFor(10000); await tap(page, P); const at = await num(page).textContent(); await page.clock.fastForward(20000);
  await page.evaluate(() => go('workout')); await page.clock.runFor(900); await page.locator('[data-a="editset"]').last().tap(); await page.clock.runFor(900); await page.locator('#vr').fill('12'); await page.evaluate(() => A.saveset()); await page.clock.runFor(900); await page.evaluate(() => { guard = null; });
  await page.locator('[data-a="editset"]').last().tap(); await page.clock.runFor(900); await page.evaluate(() => A.delset()); await page.evaluate(() => leave(1)); await page.clock.runFor(1100); await expect(say(page)).toHaveText('rest left'); // the set before it
  await tap(page, '#toast button'); await page.clock.runFor(1100); await expect(say(page)).toHaveText('paused'); await expect(num(page)).toHaveText(at); expect(await page.evaluate(() => doneNow().at(-1).r)).toBe(12);
});

test('paused for three hours it still holds the time, and five hours after the last set the workout has ended', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(10000); await tap(page, P); const at = await num(page).textContent(); await page.clock.fastForward(3 * 36e5); await page.clock.runFor(1100); await expect(num(page)).toHaveText(at);
  await tap(page, P); await expect(say(page)).toHaveText('rest left'); await tap(page, P); await page.clock.fastForward(2 * 36e5); await page.clock.runFor(1100); expect(await page.evaluate(() => !!cur())).toBe(false);
});

test('between the halves of a superset there is nothing to pause, and a pause goes on over What’s next?', async ({ page }) => {
  await seed(page); await tap(page, '#pl-h'); await page.tap('#ar-Chest'); await page.tap('#ar-Back'); await tap(page, '#makeplan'); await page.tap('#supersets'); await tap(page, '#startplan'); await page.evaluate(() => { if (route() === 'next') go(''); });
  const half = () => page.evaluate(() => { const g = going(), q = g.left[0]; addSet(q.ex, 10, q.w || 0); noMoment(); render(); return g.pairs.length; }); expect(await half()).toBeGreaterThan(0);
  await expect(num(page)).toHaveText('No rest yet'); await expect(page.locator(P)).toBeHidden(); await half(); await tap(page, P); await expect(say(page)).toHaveText('paused'); const at = await num(page).textContent();
  await page.evaluate(() => go('next')); await page.clock.runFor(1100); await expect(num(page)).toHaveText(at); await expect(page.locator(P)).toHaveText('Resume'); await half(); await expect(num(page)).toHaveText('No rest yet'); await expect(page.locator(P)).toBeHidden(); await expect(page.locator('#resting')).not.toHaveClass(/paused/);
});

test('the time and the buttons never overlap, on a narrow screen or with large text', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page);
  for (const [w, big] of [[412, 100], [340, 100], [412, 150], [340, 130]]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.addStyleTag({ content: `html{-webkit-text-size-adjust:${big}%!important}` });
    for (const paused of [false, true]) {
      if (paused) await page.evaluate(() => A.restpause()); const bad = await page.evaluate(() => { const r = document.createRange(), box = e => { r.selectNodeContents(e); return r.getBoundingClientRect(); }, words = [box($('restleft')), box($('restsay'))], b = [...document.querySelectorAll('#resting button')].filter(e => !e.hidden).map(e => e.getBoundingClientRect()); return b.some(q => q.right > innerWidth || words.some(t => t.right > q.left && t.left < q.right && t.bottom > q.top && t.top < q.bottom)) || document.documentElement.scrollWidth > innerWidth; });
      expect(bad, `${w} ${big} ${paused}`).toBe(false); if (paused) await page.evaluate(() => A.restpause());
    }
  }
});
