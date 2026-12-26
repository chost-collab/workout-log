'use strict';
// Total lifted, and what weighs about the same. Sets are { id, w, r }, w in kg.
// The logged weight is one dumbbell. These use two at once, so each rep lifts it twice.
const TWO_DUMBBELLS = ['seated-calf-raise', 'dumbbell-bench-press', 'incline-dumbbell-press', 'decline-dumbbell-press', 'dumbbell-floor-press', 'squeeze-press', 'bridge-floor-press', 'floor-fly', 'bench-fly', 'incline-fly', 'standing-upward-fly', 'overhead-press', 'seated-shoulder-press', 'arnold-press', 'lateral-raise', 'seated-lateral-raise', 'front-raise', 'upright-row', 'bent-over-row', 'wide-elbow-row', 'chest-supported-row', 'reverse-fly', 'chest-supported-reverse-fly', 'incline-y-raise', 'dumbbell-shrug', 'dumbbell-deadlift', 'romanian-deadlift', 'biceps-curl', 'hammer-curl', 'reverse-curl', 'incline-curl', 'spider-curl', 'triceps-kickback', 'lying-triceps-extension', 'bench-triceps-extension'];
// These can also be done with one barbell. Then the logged weight is the whole bar, so it counts once.
const OR_BARBELL = ['overhead-press', 'romanian-deadlift'];
// Reps are for each side (ONE_SIDE in plan.js), so both sides make it twice.
// Left out: on the assisted pull-up the weight helps you up, and the sled is pushed along the floor.
const NOT_LIFTED = ['assisted-pull-up', 'sled-push'];
// barbell: true when this set was done with a barbell
function setKg(s, barbell) {
  if (!s.w || holds(s.id) || NOT_LIFTED.includes(bare(s.id))) return 0;
  return s.w * s.r * (oneSide(s.id) || (TWO_DUMBBELLS.includes(bare(s.id)) && !(barbell && OR_BARBELL.includes(bare(s.id)))) ? 2 : 1);
}
// First moment of this week (Monday), month or year, in the phone's own time. null for all time.
function periodStart(span, now) {
  const d = new Date(now), y = d.getFullYear(), m = d.getMonth();
  return span === 'week' ? +new Date(y, m, d.getDate() - (d.getDay() + 6) % 7) : span === 'month' ? +new Date(y, m, 1) : span === 'year' ? +new Date(y, 0, 1) : null;
}
// workouts: [{ t, sets }]. noWeight counts reps that had no added weight, so the page can say they are left out.
function liftedIn(workouts, span, now) {
  const from = periodStart(span, now), l = workouts.filter(d => d.t <= now && (from === null || d.t >= from)).flatMap(d => d.sets);
  return { kg: l.reduce((a, s) => a + setKg(s, s.barbell), 0), noWeight: l.reduce((a, s) => a + (s.w || holds(s.id) ? 0 : s.r), 0) };
}
// Lightest first: id, one, several, kg. Sources:
// mallard (females average 1.13 kg, males 1.27, so 1.2) https://www.bto.org/understanding-birds/birdfacts/mallard
// lion (average male) https://ielc.libguides.com/sdzg/factsheets/lions/characteristics
// piano (Steinway D) https://en.wikipedia.org/wiki/Steinway_D-274
// car (Ford Fiesta 1.1) https://www.topgear.com/car-reviews/ford/fiesta/11-style-3dr/spec
// elephant (average male African savanna) https://ielc.libguides.com/sdzg/factsheets/african_elephant/characteristics
// bus (Routemaster, empty) https://en.wikipedia.org/wiki/AEC_Routemaster
// Big Ben's bell https://www.parliament.uk/about/living-heritage/building/palace/big-ben/facts-figures/great-bell
// plane (Boeing 737-800, empty) https://aerocorner.com/aircraft/b738
// whale (most adults are 72 to 135 tonnes, so 100) https://nhm.ac.uk/bluewhale/ocean/record-breaker
// space station https://www.nasa.gov/international-space-station/space-station-facts-and-figures/
// Eiffel Tower https://www.toureiffel.paris/en/the-monument/key-figures
const THINGS = [['duck', 'mallard duck', 'mallard ducks', 1.2], ['lion', 'lion', 'lions', 190], ['piano', 'grand piano', 'grand pianos', 480], ['car', 'small car', 'small cars', 1113], ['elephant', 'elephant', 'elephants', 6000], ['bus', 'double-decker', 'double-deckers', 7470], ['bell', 'Big Ben bell', 'Big Ben bells', 13700], ['plane', 'passenger plane', 'passenger planes', 41413], ['whale', 'blue whale', 'blue whales', 100000], ['station', 'space station', 'space stations', 419725], ['tower', 'Eiffel Tower', 'Eiffel Towers', 10100000]];
const MOST = 50; // more pictures than this is just a pattern, so past it each picture stands for several
const eachFor = n => { for (let k = 1; ; k *= 10) for (const m of [1, 2, 5]) if (n / (k * m) <= MOST) return k * m; };
// What to show for a total: the heaviest thing reached, others to pick from, and the next one to reach.
// Ducks are always there to pick, however many it takes.
function comparedTo(kg, picked) {
  if (!(kg > 0)) return null;
  const ok = THINGS.filter(q => kg >= q[3] && kg / q[3] <= MOST).slice(-4), opts = ok.length ? ok : [THINGS.findLast(q => kg >= q[3]) || THINGS[0]];
  if (opts[0] !== THINGS[0]) opts.unshift(THINGS[0]);
  const it = opts.find(q => q[0] === picked) || opts.at(-1), n = kg / it[3], next = THINGS.find(q => q[3] > kg) || null, each = eachFor(n);
  // Whole things, to match the pictures, and rounded down so it never claims more than was lifted
  const shown = Math.floor(n + 1e-9);
  const words = n < 0.1 ? 'A tiny bit of a ' + it[1] : n < 1 ? `${Math.floor(n * 100)}% of a ${it[1]}` : `${shown.toLocaleString()} ${shown === 1 ? it[1] : it[2]}`;
  return { it, n, each, words, opts, next: next && { it: next, left: next[3] - kg, share: kg / next[3] } };
}

// Pictures on a 100 x 64 grid. [shape, details cut out of it, a part drawn on top so overlaps don't cancel]
const box = (x, y, w, h, r = 0) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const THING_PICS = {
  duck: ['M8 33C5 27 9 23 15 24C20 25 22 28 28 28C38 27 48 32 56 31C60 30 61 26 59 22C56 12 63 4 72 4C80 4 85 9 86 15C91 16 97 18 98 20C98 23 90 24 85 23C82 28 80 30 81 36C83 48 74 57 58 58C36 59 16 52 11 40C6 40 4 37 8 33Z', 'M60.500 28.500C66 32 74 33 80.500 30.500L80 33.500C73 35.500 65 35 59.500 31.500Z M24 36C34 33 46 36 54 41C48 49 34 50 24 44C30 45 38 45 44 42C38 38 31 37 24 36Z ' + disc(76, 13, 1.700)],
  lion: ['M22 27C32 23 48 25 60 25L72 40C70 44 67 45 66 46L67 58H72V61H60L58 46C50 48 42 47 37 45L34 52L37 58H41V61H29L27 51L24 46L22 53L24 58H28V61H17L14 49C16 42 14 32 22 27Z ' + disc(73, 24, 17) + 'M79 15C86 15 88 20 92 24C95 26 95 31 91 32C86 34 80 33 77 30Z', disc(83, 21, 1.6) + 'M66 14C61 20 61 29 67 35L68.5 34C64 28.500 64 21 67.500 15Z', 'M21 29C12 28 9 36 9 43C5 43 4 50 9 52C14 50 14 45 12 43C12 38 14 32 21 33Z'],
  piano: ['M12 32H88V42H12Z M16 32C14 20 26 8 42 7C56 6 60 15 70 17C80 19 86 23 86 32Z M20 42H25L24 58H21Z M76 42H81L80 58H77Z M48 42H53L52 58H49Z M6 35H16V42H6Z ' + disc(22.5, 59, 2.4) + disc(78.500, 59, 2.4) + disc(50.500, 59, 2.4), 'M22 29C22 21 30 13 42 12C52 11.500 57 19 68 21C76 22.500 80 25 81 29Z M6 37.500H16V39H6Z M20 34H84V35.500H20Z', 'M62 31L52 13L54.500 12L65 31Z'],
  car: ['M6 40C6 33 9 31 14 30L26 16C28 13.500 31 13 35 13H56C61 13 64 14 67 17L78 28C88 29 94 32 94 39V47C94 49 92 50 90 50H10C7 50 6 49 6 47Z ' + disc(26, 50, 9) + disc(75, 50, 9), 'M24 28L32 18.500H46V28Z M50 18.500H57C60 18.500 62 19.500 64 21.500L70 28H50Z ' + disc(26, 50, 4) + disc(75, 50, 4)],
  elephant: ['M10 32C10 17 23 9 38 10C48 10 54 11 60 12C66 5 80 5 86 13C90 18 90 25 91 33C92 42 90 50 95 52C98 52.500 98 48 96 47L99 45C102 53 97 58 92 57C85 55.500 85 46 84 37C82 40 79 41 75 41L72 43V61H60V46C54 48 44 48 37 46V61H25V46L23 44V61H12V42C10 39 10 36 10 32Z M78 39C82 43 88 43.500 91 40C88 47 80 46 76 41Z', disc(82, 20, 1.6) + 'M62 14C57 20 56 30 62 36C67 40 74 36 75 29L73 28.500C72 34 67 36.500 63.500 33.500C59 29 60 21 64 15Z', 'M12 24C7 28 6 35 7 42L5 45L9 46L9.500 42C9 36 10 32 13 28Z'],
  bus: [box(5, 5, 90, 48, 5) + disc(25, 53, 8) + disc(76, 53, 8), [0, 1, 2, 3, 4].map((i) => box(11 + i * 16.4, 11, 13, 10, 1.500)).join('') + [0, 1, 2, 3].map((i) => box(27.400 + i * 16.4, 30, 13, 10, 1.500)).join('') + box(9, 29, 11, 20, 1) + 'M5 25H95V26.500H5Z' + disc(25, 53, 3.500) + disc(76, 53, 3.500)],
  bell: [box(28, 3, 44, 5, 2) + box(45, 6, 10, 8) + 'M50 11C62 11 66 17 67 28C68 40 72 46 80 51V56H20V51C28 46 32 40 33 28C34 17 38 11 50 11Z ' + disc(50, 57.500, 5.500), 'M31 43H69L70 45H30Z M22 51H78V52.500H22Z M36 23H64L64.300 24.500H35.700Z'],
  plane: ['M4 12H13L24 28H78C88 28 96 32 97 36C96 40 88 42 78 42H22C12 42 8 36 8 32Z M40 38H58L36 60H28Z M44 28H56L44 14H38Z M5 33H20L12 41H6Z ' + box(43, 46, 13, 6, 3), 'M84 31.500H89L92.500 34.500H84Z ' + Array.from({ length: 11 }, (_, i) => box(28 + i * 4.800, 32, 2.400, 3, 1)).join('')],
  whale: ['M97 34C96 20 80 14 62 15C44 16 32 27 19 29C15 24 10 18 2 17C2 23 6 28 10 31C6 34 3 39 3 45C10 44 16 39 20 35C32 40 42 48 60 49C78 50 96 48 97 34Z', disc(83, 30, 1.700) + 'M96 35C86 37 78 36 72 33L71.500 34.500C78 38 86 39 96 37Z M70 41H90V42.200H70Z M72 45H86V46.200H72Z', 'M58 45L68 47C66 54 60 59 52 60C53 55 55 50 58 45Z'],
  station: [box(4, 30, 92, 4) + [6, 20, 68, 82].map((x) => box(x, 5, 11, 23, 1) + box(x, 36, 11, 23, 1)).join('') + box(43, 12, 14, 40, 5) + box(34, 38, 32, 9, 4) + box(36, 18, 28, 8, 4), [6, 20, 68, 82].map((x) => box(x + 5, 5, 1, 23) + box(x + 5, 36, 1, 23) + [11, 17, 23, 42, 48, 54].map((y) => box(x, y, 11, 1)).join('')).join('') + box(43, 28, 14, 1.500) + box(43, 35, 14, 1.500)],
  tower: ['M49 1H51L52 10L54 24L58 39L66 61H56C55 54 53 51 50 51C47 51 45 54 44 61H34L42 39L46 24L48 10Z M44 23H56V26H44Z M39 38H61V42H39Z', 'M48.500 28H51.500L53.500 36.500H46.500Z M49.500 13H50.500L51.300 21.500H48.700Z M45 44H55L56 48C52 46 48 46 44 48Z'],
};
