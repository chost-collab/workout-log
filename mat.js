'use strict';
// On the mat: workouts that need only a mat, Pilates, and stretching. Pilates and stretches are kept in their own lists, never in LIB, so
// nothing here can turn up in a normal plan, in a place's exercises or as something to add. MATS: the built-in exercises that also work on a mat.
const MATS = 'push-up diamond-push-up pike-push-up glute-bridge single-leg-glute-bridge donkey-kick side-lying-leg-raise sit-up crunch reverse-crunch bicycle-crunch leg-raise russian-twist dead-bug plank side-plank side-plank-lift plank-shoulder-tap mountain-climber hollow-hold superman-hold glute-bridge-hold'.split(' ');
// move: the movement it counts as, for the muscles it trains and what to swap it for. range: reps or seconds, when not the usual ones. sides: 2 when each side has its own turn.
const PILATES = [
  { id: 'pi-hundred', name: 'The hundred', part: 'Core', move: 'brace', works: 'your stomach', hold: 1, steps: ['Lie on your back, curl your head and shoulders up and lift your legs.', 'Pump your straight arms up and down in small, quick movements.', 'Breathe in for five pumps and out for five, and keep going until the time is up.'], avoid: 'pulling your chin down hard. Bend your knees if your lower back lifts.' },
  { id: 'pi-roll-up', name: 'Roll-up', part: 'Core', move: 'crunch', works: 'your stomach', range: [6, 12], steps: ['Lie flat with your arms over your head.', 'Bring your arms forward and peel your back up slowly until you are reaching for your toes.', 'Roll back down just as slowly.'], avoid: 'throwing your arms to get up. Bend your knees if you get stuck.' },
  { id: 'pi-leg-circle', name: 'Leg circles', part: 'Legs', move: 'hip', works: 'your hips and stomach', sides: 2, steps: ['Lie on your back with one leg straight up.', 'Draw a circle with that leg, about as wide as your shoulders.', 'Go one way for half your reps, then the other way.'], avoid: 'letting your hips rock from side to side.' },
  { id: 'pi-single-leg-stretch', name: 'Single leg stretch', part: 'Core', move: 'legraise', works: 'your stomach', sides: 2, steps: ['Curl your head and shoulders up and hold one knee in.', 'Reach the other leg out long, just off the floor.', 'Swap legs smoothly.'], avoid: 'letting your lower back lift. Keep the long leg higher if it does.' },
  { id: 'pi-double-leg-stretch', name: 'Double leg stretch', part: 'Core', move: 'legraise', works: 'your stomach', steps: ['Curl up and hold both knees in.', 'Reach your arms back and your legs out at the same time.', 'Circle your arms round and hug your knees in again.'], avoid: 'dropping your head back as your arms reach.' },
  { id: 'pi-scissors', name: 'Scissors', part: 'Core', move: 'legraise', works: 'your stomach and the back of your thighs', sides: 2, steps: ['Curl up with one leg straight up and the other low.', 'Hold the top leg and draw it gently towards you.', 'Swap legs, keeping both straight.'], avoid: 'pulling hard on your knee.' },
  { id: 'pi-bridge-kick', name: 'Shoulder bridge kick', part: 'Legs', move: 'glute', works: 'your glutes and the back of your thighs', range: [6, 12], sides: 2, steps: ['Lift your hips into a bridge.', 'Straighten one leg up to the ceiling.', 'Lower that leg level with your other knee, then lift it again.'], avoid: 'letting one hip drop.' },
  { id: 'pi-side-kick', name: 'Side kick', part: 'Legs', move: 'hip', works: 'your hips and glutes', sides: 2, steps: ['Lie on your side with your legs straight and the top one lifted a little.', 'Swing the top leg forward.', 'Sweep it back behind you without moving your body.'], avoid: 'rolling your hips as your leg swings.' },
  { id: 'pi-clam', name: 'Clam', part: 'Legs', move: 'hip', works: 'the sides of your hips', sides: 2, steps: ['Lie on your side with your knees bent and your feet together.', 'Lift your top knee as far as it goes without your hips rolling.', 'Lower it slowly.'], avoid: 'leaning back to lift higher.' },
  { id: 'pi-swimming', name: 'Swimming', part: 'Back', move: 'lowback', works: 'your lower back and glutes', hold: 1, steps: ['Lie on your front with your arms and legs long.', 'Lift one arm and the opposite leg.', 'Swap in a steady flutter, as if you were swimming.'], avoid: 'looking up. Keep your eyes on the mat.' },
  { id: 'pi-leg-pull', name: 'Leg pull', part: 'Core', move: 'brace', works: 'your stomach, shoulders and glutes', range: [6, 12], sides: 2, steps: ['Start at the top of a push-up.', 'Lift one straight leg.', 'Lower it and lift the other.'], avoid: 'letting your lower back sag.' },
  { id: 'pi-teaser', name: 'Teaser', part: 'Core', move: 'crunch', works: 'your stomach', range: [4, 10], steps: ['Lie flat with your arms over your head.', 'Lift your body and legs together into a V, reaching for your toes.', 'Roll down slowly.'], avoid: 'bouncing up. Keep your knees bent to make it easier.' },
];
// area: what a stretch is for, as on the picker. after: the parts of a workout it suits. Held for 30 seconds each side.
const STRETCHES = [
  { id: 'st-hip-flexor', name: 'Kneeling hip stretch', area: 'Hips', after: ['Legs', 'Core'], feel: 'the front of your hip', sides: 2, say: 'Kneel on one knee, tuck your hips under and ease forward.' },
  { id: 'st-hamstring', name: 'Lying hamstring stretch', area: 'Legs', after: ['Legs'], feel: 'the back of your thigh', sides: 2, say: 'Hold behind your thigh and slowly straighten your leg.' },
  { id: 'st-glute', name: 'Figure four stretch', area: 'Hips', after: ['Legs'], feel: 'your bum and outer hip', sides: 2, say: 'Rest one ankle on the other knee and draw that leg in.' },
  { id: 'st-quad', name: 'Side-lying thigh stretch', area: 'Legs', after: ['Legs'], feel: 'the front of your thigh', sides: 2, say: 'Lie on your side and draw your top heel towards your bum.' },
  { id: 'st-chest', name: 'Seated chest opener', area: 'Upper body', after: ['Chest', 'Shoulders'], feel: 'your chest and the front of your shoulders', say: 'Put your hands behind you and lift your chest.' },
  { id: 'st-knees-to-chest', name: 'Knees to chest', area: 'Back', after: ['Core', 'Back', 'Legs'], feel: 'your lower back', say: 'Hug both knees in and let your back settle.' },
  { id: 'st-lying-twist', name: 'Lying twist', area: 'Back', after: ['Core', 'Back'], feel: 'your lower back and side', sides: 2, say: 'Let both knees drop to one side and keep your shoulders down.' },
  { id: 'st-shoulder', name: 'Cross-body shoulder stretch', area: 'Upper body', after: ['Shoulders', 'Chest', 'Back'], feel: 'the back of your shoulder', sides: 2, say: 'Bring one arm across your chest and hold it there.' },
  { id: 'st-inner-thigh', name: 'Seated inner thigh stretch', area: 'Legs', after: ['Legs'], feel: 'your inner thighs', say: 'Put the soles of your feet together and let your knees drop.' },
  { id: 'st-side-reach', name: 'Seated side reach', area: 'Back', after: ['Core', 'Back'], feel: 'the side of your body', sides: 2, say: 'Reach one arm up and over to the other side.' },
  { id: 'st-calf', name: 'Standing calf stretch', area: 'Legs', after: ['Legs'], feel: 'your calf', sides: 2, say: 'Step one foot back and press that heel down.' },
  { id: 'st-upper-back', name: 'Upper back reach', area: 'Upper body', after: ['Back', 'Shoulders'], feel: 'between your shoulder blades', say: 'Clasp your hands, reach forward and round your upper back.' },
  { id: 'st-triceps', name: 'Overhead triceps stretch', area: 'Upper body', after: ['Chest', 'Shoulders'], feel: 'the back of your upper arm', sides: 2, say: 'Drop one hand behind your head and ease that elbow back.' },
  { id: 'st-neck', name: 'Neck tilt', area: 'Upper body', after: ['Shoulders', 'Back'], feel: 'the side of your neck', sides: 2, say: 'Let your ear drop towards your shoulder.' },
];
const matId = b => 'x-' + b, MATLIB = PILATES.map(e => ({ id: matId(e.id), name: e.name, g: 2, since: 1, part: e.part, body: 1, hold: e.hold || 0, range: e.range }));
for (const e of PILATES) { HOW[e.id] = e; P[e.id] = 1; MOVES[e.id] = [e.move, 0, 1]; if (e.sides) ONE_SIDE.push(e.id); } for (const s of STRETCHES) P[s.id] = 1; P['pi-hundred'] = 0.5; P['pi-leg-circle'] = 0.15;
KNOWN.push(...MATLIB);
const isPilates = id => MATLIB.some(x => x.id === id), stN = n => n + (n === 1 ? ' stretch' : ' stretches');
const MATIDS = [...MATS.map(matId), ...MATLIB.map(x => x.id)], matBoxes = () => MATIDS.map(ex);
// Whether the workout going on, or the plan being looked at, is one for the mat. Those have their own rest, and little to set up.
const matOn = () => cur() ? !!cur().plan?.mat : !!S.plan?.mat && /^(plan\/list|swap\/|stswap\/|ex\/|stretch\/)/.test(route());
const MATREST = [30, 60, 90, 0], matRest = () => all('prefs').main?.matrest ?? 30;
// Works something out with the times of a mat workout, or of a normal one.
function tuned(mat, f) { const was = [setUp, chosenRest]; setUp = mat ? 20 : 120; chosenRest = mat ? matRest() : all('prefs').main?.rest ?? 90; try { return f(); } finally { [setUp, chosenRest] = was; } }
// What a mat plan carries besides its exercises. ends: the stretches to finish with.
const matBits = p => p?.mat ? { mat: 1, ends: p.ends || [] } : {};

/* ---------- making a mat workout ---------- */
const KINDS = { Mix: 'Strength exercises and Pilates together.', Strength: 'Push-ups, planks, bridges and other exercises that need only a mat.', Pilates: 'Slow, controlled moves, mostly for your stomach, hips and back.' };
const WORK = { 'Whole body': ['Legs', 'Core', 'Chest', 'Back', 'Shoulders', 'Arms'], Core: ['Core'], Legs: ['Legs'], 'Upper body': ['Chest', 'Back', 'Shoulders', 'Arms'] };
const MATMINS = [10, 15, 20, 30, 45], ENDS = { 10: 120, 15: 160, 20: 240, 30: 300, 45: 420 };
const matOf = () => S.mat ||= { tab: 'work', kind: 'Mix', area: 'Whole body', mins: 20, end: 0, what: 'Whole body', smins: 10 };
// Pilates has a single move for the upper body, so that isn't offered with it.
const matAreas = m => Object.keys(WORK).filter(k => m.kind !== 'Pilates' || k !== 'Upper body');
// One from each part in turn. In a mix, strength and Pilates take turns too. Anything done in the last three days waits behind the others, so workouts vary.
function matQueue(m) {
  const parts = WORK[m.area], old = Date.now() - 3 * DAY, late = id => (last(id)?.t > old ? 100 : 0), of = l => l.filter(x => x && parts.includes(x.part)).map((x, i) => [x, i + late(x.id)]).sort((a, b) => a[1] - b[1]).map(q => q[0]);
  const a = m.kind === 'Pilates' ? [] : of(MATS.map(i => ex(matId(i)))), b = m.kind === 'Strength' ? [] : of(MATLIB.map(x => ex(x.id))), rows = parts.map(p => { const x = a.filter(e => e.part === p), y = b.filter(e => e.part === p), l = []; while (x.length || y.length) { if (x.length) l.push(x.shift()); if (y.length) l.push(y.shift()); } return l; }), out = [];
  if (m.kind === 'Mix') rows.forEach((l, i) => { if (i % 2 === 1 && l[1] && isPilates(l[1].id)) [l[0], l[1]] = [l[1], l[0]]; });
  while (rows.some(l => l.length)) for (const l of rows) if (l.length) out.push(l.shift().id); return out;
}
// Stretches that fit in the seconds given, spread over the areas, in an order that saves getting up and down: standing, kneeling, sitting, then lying.
const POSES = ['calf', 'hip-flexor', 'neck shoulder triceps chest upper-back side-reach inner-thigh', 'quad', 'hamstring glute knees-to-chest lying-twist'].map(q => q.split(' ')), poseOf = id => POSES.findIndex(q => q.includes(id.slice(3)));
const STRETCH = 30, CHANGE = 10, stOf = id => STRETCHES.find(s => s.id === id), stTime = id => (stOf(id).sides || 1) * (STRETCH + CHANGE), stSecs = l => l.reduce((n, id) => n + stTime(id), 0), stMins = l => Math.max(1, Math.round(stSecs(l) / 60)), okStretches = l => [...new Set(Array.isArray(l) ? l : [])].filter(stOf);
const inOrderOf = l => [...l].sort((a, b) => poseOf(a) - poseOf(b));
function pickStretches(secs, ok) {
  const by = {}, l = []; for (const s of STRETCHES.filter(ok)) (by[s.area] ||= []).push(s.id);
  for (let i = 0; i < STRETCHES.length; i++) for (const a of Object.values(by)) if (a[i] && stSecs([...l, a[i]]) <= secs + 20) l.push(a[i]);
  return inOrderOf(l);
}
const endsFor = (list, mins) => { const parts = new Set(list.map(q => ex(q.ex)?.part)); return pickStretches(ENDS[mins] || 240, s => s.after.some(p => parts.has(p) || p === 'Chest' && parts.has('Arms'))); };
function matPlan(m) {
  const room = m.mins * 60 - (m.end ? ENDS[m.mins] : 0), queue = matQueue(m);
  return tuned(1, () => {
    const fill = n => { const l = []; for (const ex of queue) if (planTime([...l, { ex, sets: n }]) <= room) l.push({ ex, sets: n }); return l; }; let n = m.mins > 20 ? 3 : 2, l = fill(n);
    while (l.length === queue.length && n < 4 && planTime(l.map(q => ({ ...q, sets: n + 1 }))) <= room) l = fill(++n);
    const list = suggest(l, room / 60), parts = list.map(q => ex(q.ex).part);
    return { p: here().id, mat: 1, from: { ...m }, title: m.kind === 'Pilates' ? 'Pilates' : 'Mat workout', areas: Object.keys(AREAS).filter(a => parts.includes(a)), limit: m.mins, bench: '', missed: [], none: [], swaps: [], pairs: [], list, ends: m.end ? endsFor(list, m.mins) : [] };
  });
}

/* ---------- pages ---------- */
const optRow = (label, act, l, on, cls) => `<h2 id="h-${act}">${label}</h2><div class="opt mopt ${cls}" role="group" aria-labelledby="h-${act}">${l.map(([k, n]) => `<button data-a="${act}" data-k="${k}" id="${act}-${String(k).replace(/ /g, '-')}" aria-pressed="${on === k}">${n || k}</button>`).join('')}</div>`;
const matCard = () => `<button class="matc" data-a="go" data-v="mat" id="matgo">${pic('pi-teaser')}<span class="tx"><b>On the mat</b><small>Mat workouts, Pilates and stretching</small></span><span aria-hidden="true">›</span></button>`;
// ends: the stretches turning it on would give. mins: the time they fit inside, or 0 when they go on top, as after a swap.
const endSwitch = (on, act, ends, mins) => swRow(act, on, 'Finish with stretches', on ? 'For the muscles you work, inside the time you picked' : `${stN(ends.length)}, taking ${stMins(ends)}${mins ? ' of your ' + mins : ''} min`);
const stRow = (id, more = '') => { const s = stOf(id); return `<div class="prow"><button class="row" data-a="go" data-v="stretch/${id}" id="s-${id}" aria-label="How to do ${s.name}"><span class="th">${pic(id)}</span><span class="tx"><b>${s.name}</b><span>${STRETCH} seconds${s.sides ? ' each side' : ''}</span><small>Feel it in ${s.feel}</small></span></button>${more}</div>`; };
const swapSt = (from, id) => `<button class="fill once" data-a="go" data-v="stswap/${from}/${id}" id="ws-${id}" aria-label="Swap ${stOf(id).name}">Swap</button>`;
const pilTag = id => isPilates(id) ? '<i class="pil">Pilates</i> ' : '';
// On the plan page, under the exercises.
const planEnds = p => p.mat ? `<section class="mend">${endSwitch(p.ends.length, 'planends', endsFor(p.list, p.limit), p.from && !p.swaps.length ? p.limit : 0)}</section>${p.ends.map(id => stRow(id, swapSt('plan', id))).join('')}` : '';
const planShort = p => p.mat && p.from && !p.swaps.length && tuned(1, () => planMins(p.list)) + (p.ends.length ? stMins(p.ends) : 0) < p.limit * .75 ? `<p class="pad small" style="padding-top:14px" id="matshort">That’s everything there is for this. Pick a mix or the whole body for a longer one.</p>` : '';
// In the workout: the stretches it finishes with, on the last exercise and after it.
const endRecord = id => Object.values(all('stretches')).find(r => r.s === id);
function endCard(g) {
  if (!g?.mat || !g.ends?.length || g.left.length > 1) return ''; const r = endRecord(cur().id), done = !g.left.length;
  return `<section class="offer" id="ends"><p>${r ? '✓ Stretches done' : 'Finish with stretches'}</p><small>${stN(r ? r.list.length : g.ends.length)}, about ${stMins(r ? r.list : g.ends)} min</small>${r ? '' : `<div><button class="${done ? 'go' : 'more'}" data-a="endstretch" id="endstretch">Start stretching</button></div>`}</section>`;
}
// The muscles worked in the newest workout, if that was in the last three days and there has been no stretching since.
const TIGHT = { Legs: 'Legs', Chest: 'Upper body', Shoulders: 'Upper body', Arms: 'Upper body', Back: 'Back', Core: 'Back' };
function stretchHint() {
  const g = groups().find(g => !g.live); if (!g || g.at < Date.now() - 3 * DAY || Object.values(all('stretches')).some(r => r.at > g.at)) return null;
  const n = {}; for (const s of g.sets) { const k = TIGHT[ex(s.ex)?.part]; if (k) n[k] = (n[k] || 0) + 1; } const what = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; if (!what) return null;
  const days = Math.round((noon(dayId()) - noon(g.d)) / DAY); return { what, when: days < 1 ? 'today' : days < 2 ? 'yesterday' : 'on ' + new Date(noon(g.d)).toLocaleDateString(undefined, { weekday: 'long' }) };
}
const stretchList = m => ({ what: m.what, mins: m.smins, ids: pickStretches(m.smins * 60, s => m.what === 'Whole body' || s.area === m.what) });
const stretchPlan = () => S.st ||= stretchList(matOf()), stTitle = w => w === 'Whole body' ? 'Whole body stretch' : w + ' stretch';
function matPage(r) {
  const m = matOf(), tab = (k, n) => `<button data-a="mattab" data-k="${k}" id="mt-${k}" aria-pressed="${m.tab === k}">${n}</button>`;
  if (r === 'mat/stretch') {
    const { what, mins, ids } = stretchPlan();
    return `<div class="head2">${backBar('<button data-a="back" id="stchange">Change</button>')}<div class="top"><h1>${stTitle(what)}</h1><p class="soft" id="stsum">About ${stMins(ids)} min, ${stN(ids.length)}</p></div></div>${notice()}${ids.map(id => stRow(id, swapSt('st', id))).join('')}
    ${stMins(ids) < mins - 1 ? `<p class="pad small" style="padding-top:14px" id="stshort">That’s every stretch there is for this. Pick the whole body for a longer one.</p>` : ''}<p class="pad small soft" style="padding-top:16px">Go until you feel a gentle pull, never pain, and breathe normally. It works best when you’re warm, so after a workout or a short walk.</p>${ids.length ? '<div class="foot"><button class="go once" data-a="stgo" id="stgo">Start stretching</button></div>' : ''}`;
  }
  const hint = stretchHint(), pics = { 'Whole body': 'st-side-reach', Legs: 'st-hamstring', Hips: 'st-hip-flexor', Back: 'st-lying-twist', 'Upper body': 'st-shoulder' };
  return `<div class="head2">${backBar()}<div class="top"><h1>On the mat</h1></div><div class="seg">${tab('work', 'Workout')}${tab('st', 'Stretch')}</div></div>${notice()}<div class="pad ex mat1">${m.tab === 'work' ?
    `${optRow('What kind?', 'matkind', Object.keys(KINDS).map(k => [k]), m.kind, 'g3')}<p class="small soft">${KINDS[m.kind]}</p>
    ${optRow('What do you want to work?', 'matarea', matAreas(m).map(k => [k]), m.area, matAreas(m).length === 3 ? 'g3' : 'g2')}${optRow('How long have you got?', 'matmins', MATMINS.map(n => [n, n + ' min']), m.mins, 'g5')}<div class="mend in">${endSwitch(m.end, 'matend', m.end ? [] : matPlan({ ...m, end: 1 }).ends, m.mins)}</div></div><div class="foot"><button class="go once" data-a="matmake" id="matmake">Make my workout</button></div>` :
    `${hint ? `<button class="matc sug once" data-a="stsug" data-k="${hint.what}" id="stsug">${pic(pics[hint.what])}<span class="tx"><small>Suggested today</small><b>${hint.what}</b><small>You trained ${hint.what === 'Legs' ? 'them' : 'it'} ${hint.when}</small></span><span aria-hidden="true">›</span></button>` : ''}
    <h2 id="h-stw">What do you want to stretch?</h2><div class="have stw" role="group" aria-labelledby="h-stw">${Object.entries(pics).map(([k, i]) => `<button data-a="matwhat" data-k="${k}" id="mw-${k.replace(' ', '-')}" aria-pressed="${m.what === k}">${pic(i)}${k}</button>`).join('')}</div>
    ${optRow('How long have you got?', 'stmins', [5, 10, 15].map(n => [n, n + ' min']), m.smins, 'g3')}</div><div class="foot"><button class="go once" data-a="stmake" id="stmake">See the stretches</button></div>`}`;
}
const stretchPage = id => { const s = stOf(id); return `${backBar()}<div class="pad ex"><h1>${s.name}</h1><p class="soft">Feel it in ${s.feel}. ${STRETCH} seconds${s.sides ? ' each side' : ''}.</p>${player(id)}<p style="margin-top:14px">${s.say}</p><p class="avoid"><b>Avoid:</b> bouncing, or going past a gentle pull.</p></div>`; };
// Which list a stretch is being swapped in: the plan's own, or the stretching session's.
const swapList = from => from === 'plan' ? S.plan?.mat && S.plan.ends : stretchPlan().ids;
function stSwapPage(from, id) {
  const l = swapList(from), open = STRETCHES.filter(s => !l.includes(s.id)), a = stOf(id).area, row = s => `<button class="row once" data-a="stswap" data-f="${from}" data-id="${id}" data-to="${s.id}" id="to-${s.id}"><span class="th">${pic(s.id)}</span><span class="tx"><b>${s.name}</b><small>Feel it in ${s.feel}</small></span></button>`;
  return `${backBar(l.length > 1 ? `<button class="once" data-a="stswap" data-f="${from}" data-id="${id}" data-to="" id="leaveout">Leave it out</button>` : '')}<div class="pad ex"><h1>Swap ${stOf(id).name}</h1><p class="soft">Feel it in ${stOf(id).feel}</p></div>${[[a === 'Upper body' ? 'Upper body' : `For your ${a.toLowerCase()}`, open.filter(s => s.area === a)], ['Other stretches', open.filter(s => s.area !== a)]].filter(q => q[1].length).map(([n, q]) => `<h2 class="pad gh">${n}</h2>${q.map(row).join('')}`).join('')}`;
}

/* ---------- history ----------
   A stretching session is { at, end, what, list, t: seconds stretched, s: the workout it finished, if any }. It has no sets, so it adds nothing to totals, bests, points or rest days. */
const sessions = () => Object.entries(all('stretches')).map(([id, r]) => ({ id, ...r })).filter(r => !r.s || !group(r.s)).sort((a, b) => b.at - a.at);
const tookMin = r => Math.max(1, Math.round(r.t / 60)) + ' min', sessionDay = r => dayTitle(dayId(new Date(r.at)));
const sessionRow = r => `<button class="day" data-a="go" data-v="did/${esc(r.id)}" id="d-${esc(r.id)}" aria-label="${sessionDay(r)}, stretching, ${tookMin(r)}. Open"><span class="dh"><b>${sessionDay(r)}</b><small>Stretching, ${tookMin(r)} ›</small></span><span class="dr"><span>${stN(r.list.length)}, ${r.what.toLowerCase()}</span></span></button>`;
const endRow = id => { const r = endRecord(id); return r ? `<span class="dr"><span>Stretches</span><span>${r.list.length}, ${tookMin(r)}</span></span>` : ''; };
const endList = id => { const r = endRecord(id); return r ? `<h3 class="exn" id="endlist">Stretches</h3><p>${r.list.map(i => stOf(i).name).join(', ')}</p>` : ''; };
const sessionPage = r => `<div class="head2">${backBar(`<button data-a="stdel" data-id="${esc(r.id)}" id="stdel">Delete</button>`)}<div class="top"><h1>${sessionDay(r)}</h1><p class="soft">${stTitle(r.what)}, ${tookMin(r)}</p></div></div>${notice()}${r.list.map(id => stRow(id)).join('')}`;

/* ---------- the guided stretch ----------
   One after another with no need to touch the phone. It goes by the clock, and pauses by itself when the app is out of sight.
   G: { ids, what, s, i, side, on: ready, go or done, at: when this part began, stop: when it was paused or 0, from: when it all began, did, t: seconds stretched }. */
let G = null, stT;
function keepStretch() { try { if (G && G.on !== 'done') sessionStorage.setItem(PRE + 'stretch', JSON.stringify({ ...G, bar: '' })); else sessionStorage.removeItem(PRE + 'stretch'); } catch { } }
// Carries on, paused, if Android reloaded the app in the middle. After an hour it saves what was done instead.
function findStretch() { let g = null; try { g = JSON.parse(sessionStorage.getItem(PRE + 'stretch')); } catch { } if (!isObj(g) || !okStretches(g.ids).length || g.ids.some(i => !stOf(i)) || !(g.i < g.ids.length) || Date.now() - g.at > 36e5) { G = isObj(g) && +g.from && okStretches(g.did).length ? { ...g, did: okStretches(g.did) } : null; if (G) saveStretch(+(g.stop || g.seen || g.at) || g.from); G = null; return keepStretch(); } openStretch({ ...g, stop: g.stop || Math.max(g.at, Math.min(Date.now(), g.seen || g.at)) }); }
const newStretch = (ids, what, s) => ({ ids, what, ...(s ? { s } : {}), i: 0, side: 1, on: 'ready', at: Date.now(), from: Date.now(), stop: 0, did: [], t: 0 });
function openStretch(g) {
  G = g; delete G.bar; stayOn(); keepStretch(); $('hold')?.remove(); const el = document.createElement('dialog'); el.id = 'hold'; el.className = 'stp'; el.setAttribute('aria-label', 'Stretching'); el.addEventListener('cancel', e => { e.preventDefault(); A.stx(); }); el.addEventListener('close', () => { if (G) endStretch(); }); document.body.append(el);
  el.innerHTML = `<div class="hs"><header><p id="stn"></p><button data-a="stx" id="stx">Finish</button></header><div class="stbar" id="stbar"></div><div class="stfig"><svg viewBox="0 0 100 100" aria-hidden="true" id="stfig"></svg></div><h2 id="stname"></h2><p id="stside" role="status"></p><b id="stnum"></b><div class="stln"><i id="stln"></i></div><p id="stsay" class="soft"></p><p id="stnext"></p><div class="hb three" id="stb"><button class="fill" data-a="stback" id="stback">Back</button><button class="fill" data-a="stpause" id="stpause">Pause</button><button class="fill" data-a="stskip" id="stskip">Skip</button></div></div>`;
  el.showModal(); $('stpause').focus({ preventScroll: true }); clearInterval(stT); stT = setInterval(drawStretch, 33); drawStretch();
}
function shutStretch() { clearInterval(stT); G = null; keepStretch(); awake?.release().catch(() => { }); awake = null; $('hold')?.remove(); render(); }
// Saves what was done. Returns its id, or nothing when no stretch was held.
function saveStretch(end = Date.now()) { if (!G.did.length) return; const id = uid(); put('stretches', id, { at: G.from, end, what: G.what, list: G.did, t: G.t, ...(G.s ? { s: G.s } : {}) }); return id; }
// Stopped early, or closed by Android's back button.
function endStretch() {
  if (G.on === 'done') return shutStretch(); const g = { ...G, stop: G.stop || Date.now() }, id = saveStretch(); shutStretch();
  toast(id ? `Saved ${stN(g.did.length)}` : 'Stretching stopped', () => { if (id) put('stretches', id, null); if (g.s && cur()?.id !== g.s) return; openStretch(g); }, 'Carry on');
}
const stLen = () => G.on === 'ready' ? CHANGE : STRETCH;
// On to the next part. held: the stretch was held to the end, so it counts.
function stStep(held, at = Date.now()) {
  const g = G, id = g.ids[g.i]; if (held) { g.t += STRETCH + CHANGE; if (!g.did.includes(id)) g.did = [...g.did, id]; }
  if (g.side < (stOf(id).sides || 1) && (held || g.on === 'go')) g.side = 2; else { g.i++; g.side = 1; } g.on = 'ready'; g.at = at; if (g.stop) g.stop = g.at;
  if (g.i >= g.ids.length) { if (!g.did.length) return endStretch(); g.on = 'done'; saveStretch(); } keepStretch();
}
const stEase = q => q * q * (3 - 2 * q), stIn = q => q < 0.12 ? 0 : q < 0.7 ? stEase((q - 0.12) / 0.58) : 1;
function drawStretch() {
  const g = G; if (!g) return; const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  if (!g.stop && g.on !== 'done') { const t = (Date.now() - g.at) / 1000; if (t >= stLen()) { const at = g.at + stLen() * 1000; if (g.on === 'ready') { g.on = 'go'; g.at = at; keepStretch(); } else stStep(1, at); return G && drawStretch(); } if (Math.floor(Date.now() / 1000) !== Math.floor((g.seen || 0) / 1000)) { g.seen = Date.now(); keepStretch(); } }
  const bar = g.ids.map((_, i) => `<i class="${i < g.i ? 'd' : i === g.i ? 'n' : ''}"></i>`).join(''); if (g.bar !== bar) { g.bar = bar; $('stbar').innerHTML = bar; } $('hold').classList.toggle('rdy', g.on === 'ready');
  if (g.on === 'done') { clearInterval(stT); $('hold').classList.add('fin'); $('stfig').innerHTML = drawMove('st-side-reach', 1, Object.values(moveViews('st-side-reach'))[0]); $('stfig').style.transform = ''; text('stn', ''); text('stname', 'All done'); text('stside', `${stN(g.did.length)}, ${tookMin(g)}`); for (const i of ['stnum', 'stsay', 'stnext']) text(i, ''); $('stb').innerHTML = '<button class="go" data-a="stok" id="stok">Done</button>'; $('stok').focus({ preventScroll: true }); return; }
  const s = stOf(g.ids[g.i]), t = Math.max(0, ((g.stop || Date.now()) - g.at) / 1000), ready = g.on === 'ready', len = stLen(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Getting ready shows the way in, twice. While holding, the figure stays there and breathes. The second side is the first one mirrored.
  const p = still ? 1 : ready ? stIn((t % 5) / 5) : 0.975 + 0.025 * Math.cos(t * 1.5), key = s.id + p.toFixed(3); if (g.pic !== key || !$('stfig').innerHTML) { g.pic = key; $('stfig').innerHTML = drawMove(s.id, p, Object.values(moveViews(s.id))[0]); } $('stfig').style.transform = g.side > 1 ? 'scaleX(-1)' : '';
  text('stn', `${g.i + 1} of ${g.ids.length}`); text('stname', s.name); text('stside', ready ? g.side > 1 ? 'Swap sides' : 'Get into position' : s.sides ? g.side > 1 ? 'Second side' : 'First side' : 'Hold'); text('stnum', String(Math.max(1, Math.ceil(len - t)))); text('stsay', ready ? s.say : `Feel it in ${s.feel}.`);
  const next = stOf(g.ids[g.i + 1]); text('stnext', 'Next: ' + (g.side < (s.sides || 1) ? 'other side' : next ? next.name : 'finished')); $('stln').style.width = Math.min(100, t / len * 100) + '%'; text('stpause', g.stop ? 'Carry on' : 'Pause');
}
const stPause = on => { if (!G || G.on === 'done' || !!G.stop === on) return; if (on) G.stop = Date.now(); else { G.at += Date.now() - G.stop; G.stop = 0; stayOn(); } keepStretch(); drawStretch(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) stPause(true); });

const MAT_ACTS = {
  mattab(b) { matOf().tab = b.k; render(); },
  matkind(b) { const m = matOf(); m.kind = b.k; if (!matAreas(m).includes(m.area)) m.area = 'Whole body'; render(); },
  matarea(b) { matOf().area = b.k; render(); },
  matmins(b) { matOf().mins = +b.k; render(); },
  matend() { matOf().end = matOf().end ? 0 : 1; render(); },
  matmake() { S.saved = null; S.pairing = null; S.plan = matPlan(matOf()); go('plan/list'); },
  // The exercises are picked again to make room, unless some were swapped by hand.
  planends() {
    const p = S.plan, end = p.ends.length ? 0 : 1; if (p.from) matOf().end = end; if (p.from && !p.swaps.length) S.plan = { ...matPlan({ ...p.from, end }), from: { ...p.from, end } }; else S.plan = { ...p, ends: end ? endsFor(p.list, p.limit) : [] }; render();
  },
  matwhat(b) { matOf().what = b.k; render(); },
  stmins(b) { matOf().smins = +b.k; render(); },
  stmake() { S.st = stretchList(matOf()); go('mat/stretch'); },
  stsug(b) { matOf().what = b.k; A.stmake(); },
  stswap(b) {
    const from = b.f, l = swapList(from); if (leaving || !l) return; const old = [...l], now = inOrderOf(l.flatMap(i => i === b.id ? b.to ? [b.to] : [] : [i])), set = v => { if (from !== 'plan') S.st = { ...stretchPlan(), ids: v }; else if (S.plan?.mat) S.plan = { ...S.plan, ends: v }; };
    set(now); leave(1); toast(b.to ? 'Swapped to ' + stOf(b.to).name : stOf(b.id).name + ' left out', () => set(old));
  },
  stgo() { const { ids, what } = stretchPlan(); if (cur()) return toast('Finish the workout you’re doing first'); openStretch(newStretch(ids, what)); },
  endstretch() { const w = cur(); if (w?.plan?.ends?.length && !endRecord(w.id)) openStretch(newStretch(w.plan.ends, 'After a workout', w.id)); },
  stx() { endStretch(); },
  stok() { const own = !G.s; shutStretch(); if (own && route() === 'mat/stretch') leave(); },
  stback() { const g = G; if (g.on === 'done') return; if (g.on === 'ready' && g.side === 1 && g.i) g.i--; g.side = 1; g.on = 'ready'; g.at = Date.now(); if (g.stop) g.stop = g.at; keepStretch(); drawStretch(); },
  stskip() { stStep(0); if (G) drawStretch(); },
  stpause() { stPause(!G.stop); },
  stdel(b) { const r = all('stretches')[b.id]; if (leaving || !r) return; put('stretches', b.id, null); leave(1); toast('Stretching deleted', () => put('stretches', b.id, r)); },
};
