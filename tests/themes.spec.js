// Colour themes: every one listed in themes.js is complete and readable, and picking one changes everything at once.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs'), path = require('path');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => {
  errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./');
  await page.evaluate(() => { localStorage.setItem('workoutlog.collections', JSON.stringify({ g: { name: 'Gym', items: ['x-bench-press'], at: 1, seen: 99 } })); localStorage.setItem('workoutlog.prefs', JSON.stringify({ main: { unit: 'kg', place: 'g' } })); }); await page.reload();
});
test.afterEach(() => expect(errors).toEqual([]));
const colour = (page, s, p) => page.locator(s).first().evaluate((e, p) => getComputedStyle(e)[p], p);

test('every theme has every colour, and its text can be read', async ({ page }) => {
  const T = await page.evaluate(() => THEMES), css = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8'), grey = n => css.match(new RegExp(`--${n}:(#[0-9a-f]{6})`))[1];
  const light = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const need = Object.keys(Object.values(T)[0]);
  for (const [k, t] of Object.entries(T)) {
    expect(need.filter(n => !t[n]), k).toEqual([]); const of = n => t[n] || grey(n);
    expect(contrast(t.main, t['on-main']), k + ' button text').toBeGreaterThan(4.5); expect(contrast(t.hot, of('bg')), k + ' headings').toBeGreaterThan(4.5); expect(contrast(t.bright, of('fill')), k + ' small text').toBeGreaterThan(4.5); expect(contrast(of('ink'), t.warn), k + ' warnings').toBeGreaterThan(4.5);
  }
});

test('no colour that belongs to a theme is written anywhere else', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), own = [...new Set(read('themes.js').match(/#[0-9a-f]{6}/g))].filter(c => c !== '#0f0d0c');
  for (const f of ['style.css', 'app.js', 'figures.js', 'awards.js', 'total.js', 'progress.js', 'plan.js', 'shop.js', 'find.js', 'fail.js', 'mat.js', 'like.js']) expect(own.filter(c => read(f).includes(c)), f).toEqual([]);
  const used = new Set([...(read('style.css') + read('app.js') + read('figures.js')).matchAll(/var\(--([\w-]+)\)/g)].map(m => m[1])), known = new Set([...(read('style.css') + read('app.js')).matchAll(/--([\w-]+):/g), ...read('themes.js').matchAll(/^ {4}'?([\w-]+)'?:|, (\w+): '/gm)].map(m => m[1] || m[2]));
  expect([...used].filter(n => !known.has(n))).toEqual([]);
});

test('picking a theme changes buttons and pictures at once, and it is kept', async ({ page }) => {
  await page.tap('#t-settings'); await expect(page.locator('#th-orange')).toHaveAttribute('aria-pressed', 'true'); expect(await colour(page, '#backup', 'backgroundColor')).toBe('rgb(255, 106, 19)');
  await page.tap('#th-purple'); await expect(page.locator('#th-purple')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#th-orange')).toHaveAttribute('aria-pressed', 'false'); expect(await colour(page, '#backup', 'backgroundColor')).toBe('rgb(176, 108, 255)');
  await page.tap('#th-pink'); expect(await colour(page, '#backup', 'backgroundColor')).toBe('rgb(255, 92, 173)'); expect(await colour(page, '#t-settings', 'color')).toBe('rgb(176, 108, 255)'); await page.tap('#th-purple');
  await page.reload(); await page.tap('#t-home'); await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#pt-all'); await expect(page.locator('.box .pic path').first()).toBeAttached();
  const fills = await page.locator('.box .pic *').evaluateAll(l => l.map(e => getComputedStyle(e).fill)); expect(fills).toContain('rgb(255, 134, 195)'); expect(fills).not.toContain('rgb(255, 141, 71)');
});

test('each choice in Settings is drawn in its own colours', async ({ page }) => {
  await page.tap('#t-settings'); await expect(page.locator('#th-orange .pic path').first()).toBeAttached(); const fills = k => page.locator(`#th-${k} .pic *`).evaluateAll(l => l.map(e => getComputedStyle(e).fill));
  await expect.poll(async () => (await fills('orange')).includes('rgb(255, 141, 71)')).toBe(true); expect(await fills('purple')).toContain('rgb(255, 134, 195)'); await expect(page.locator('.themes button')).toHaveCount(await page.evaluate(() => Object.keys(THEMES).length));
});

test('the theme is in a backup, an unknown one is ignored, and a factory reset goes back to the first', async ({ page }) => {
  await page.tap('#t-settings'); await page.tap('#th-purple'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]), text = fs.readFileSync(await d.path(), 'utf8');
  expect(await page.evaluate(t => readBackup(t).prefs.main.theme, text)).toBe('purple'); expect(await page.evaluate(t => readBackup(t.replace('"purple"', '"constructor"')).prefs.main.theme, text)).toBeUndefined();
  await page.evaluate(() => { setPref({ theme: 'gone' }); render(); }); await expect(page.locator('html')).toHaveAttribute('data-theme', 'orange');
  await page.evaluate(() => { setPref({ theme: 'purple' }); render(); eraseAll(); }); await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'orange');
});
