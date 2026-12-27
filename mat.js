'use strict';
// On the mat: exercises that need only a mat, Pilates, and stretches. These lists are kept apart from the exercises in exercises.js,
// so nothing here can turn up in a normal plan. MATS picks the built-in exercises that also work on a mat.
const MATS = 'push-up diamond-push-up pike-push-up glute-bridge single-leg-glute-bridge donkey-kick side-lying-leg-raise sit-up crunch reverse-crunch bicycle-crunch leg-raise russian-twist dead-bug plank side-plank side-plank-lift plank-shoulder-tap mountain-climber hollow-hold superman-hold glute-bridge-hold'.split(' ');
// level: 1 easy, 2 medium, 3 hard. sides: 2 when each side has its own turn.
const PILATES = [
  { id: 'pi-hundred', name: 'The hundred', part: 'Core', works: 'your stomach', hold: 60, steps: ['Lie on your back, curl your head and shoulders up and lift your legs.', 'Pump your straight arms up and down in small, quick movements.', 'Breathe in for five pumps and out for five, until you reach a hundred.'], avoid: 'pulling your chin down hard. Bend your knees if your lower back lifts.' },
  { id: 'pi-roll-up', name: 'Roll-up', part: 'Core', works: 'your stomach', reps: 8, steps: ['Lie flat with your arms over your head.', 'Bring your arms forward and peel your back up slowly until you are reaching for your toes.', 'Roll back down just as slowly.'], avoid: 'throwing your arms to get up. Bend your knees if you get stuck.' },
  { id: 'pi-leg-circle', name: 'Leg circles', part: 'Legs', works: 'your hips and stomach', reps: 8, sides: 2, steps: ['Lie on your back with one leg straight up.', 'Draw a circle with that leg, about as wide as your shoulders.', 'Do the same number the other way.'], avoid: 'letting your hips rock from side to side.' },
  { id: 'pi-single-leg-stretch', name: 'Single leg stretch', part: 'Core', works: 'your stomach', reps: 10, sides: 2, steps: ['Curl your head and shoulders up and hold one knee in.', 'Reach the other leg out long, just off the floor.', 'Swap legs smoothly.'], avoid: 'letting your lower back lift. Keep the long leg higher if it does.' },
  { id: 'pi-double-leg-stretch', name: 'Double leg stretch', part: 'Core', works: 'your stomach', reps: 8, steps: ['Curl up and hold both knees in.', 'Reach your arms back and your legs out at the same time.', 'Circle your arms round and hug your knees in again.'], avoid: 'dropping your head back as your arms reach.' },
  { id: 'pi-scissors', name: 'Scissors', part: 'Core', works: 'your stomach and the back of your thighs', reps: 10, sides: 2, steps: ['Curl up with one leg straight up and the other low.', 'Hold the top leg and draw it gently towards you.', 'Swap legs, keeping both straight.'], avoid: 'pulling hard on your knee.' },
  { id: 'pi-bridge-kick', name: 'Shoulder bridge kick', part: 'Legs', works: 'your glutes and the back of your thighs', reps: 6, sides: 2, steps: ['Lift your hips into a bridge.', 'Straighten one leg up to the ceiling.', 'Lower that leg level with your other knee, then lift it again.'], avoid: 'letting one hip drop.' },
  { id: 'pi-side-kick', name: 'Side kick', part: 'Legs', works: 'your hips and glutes', reps: 10, sides: 2, steps: ['Lie on your side with your legs straight and the top one lifted a little.', 'Swing the top leg forward.', 'Sweep it back behind you without moving your body.'], avoid: 'rolling your hips as your leg swings.' },
  { id: 'pi-clam', name: 'Clam', part: 'Legs', works: 'the sides of your hips', reps: 12, sides: 2, steps: ['Lie on your side with your knees bent and your feet together.', 'Lift your top knee as far as it goes without your hips rolling.', 'Lower it slowly.'], avoid: 'leaning back to lift higher.' },
  { id: 'pi-swimming', name: 'Swimming', part: 'Back', works: 'your lower back and glutes', hold: 30, steps: ['Lie on your front with your arms and legs long.', 'Lift one arm and the opposite leg.', 'Swap in a steady flutter, as if you were swimming.'], avoid: 'looking up. Keep your eyes on the mat.' },
  { id: 'pi-leg-pull', name: 'Leg pull', part: 'Core', works: 'your stomach, shoulders and glutes', reps: 6, sides: 2, steps: ['Start at the top of a push-up.', 'Lift one straight leg.', 'Lower it and lift the other.'], avoid: 'letting your lower back sag.' },
  { id: 'pi-teaser', name: 'Teaser', part: 'Core', works: 'your stomach', reps: 5, steps: ['Lie flat with your arms over your head.', 'Lift your body and legs together into a V, reaching for your toes.', 'Roll down slowly.'], avoid: 'bouncing up. Keep your knees bent to make it easier.' },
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
for (const e of PILATES) { HOW[e.id] = e; P[e.id] = 1; } for (const e of STRETCHES) { HOW[e.id] = e; P[e.id] = 1; } P['pi-hundred'] = 0.5; P['pi-leg-circle'] = 0.15;
const STRETCH = 30, CHANGE = 10, stOf = id => STRETCHES.find(s => s.id === id), stTime = s => (s.sides || 1) * (STRETCH + CHANGE);
const matSet = e => e.hold ? secs(e.hold) : `${e.reps} reps${e.sides ? ' each side' : ''}`, matTime = e => 4 * (e.sides || 1) * (e.hold ? e.hold / 4 : e.reps) + 45;
// Stretches that fit in the seconds given, spread over the areas asked for, in an order that saves getting up and down.
function pickStretches(secs, ok) {
  const by = {}, l = []; for (const s of STRETCHES.filter(ok)) (by[s.area] ||= []).push(s);
  for (let i = 0; i < 9; i++) for (const a of Object.values(by)) if (a[i] && l.reduce((n, s) => n + stTime(s), stTime(a[i])) <= secs + 20) l.push(a[i]);
  const pos = s => ['calf', 'hip-flexor', 'neck shoulder triceps chest upper-back side-reach inner-thigh', 'quad', 'hamstring glute knees-to-chest lying-twist'].findIndex(q => q.split(' ').includes(s.id.slice(3)));
  return l.sort((a, b) => pos(a) - pos(b)); // standing, kneeling, sitting, then lying down
}
const stMins = l => Math.max(1, Math.round(l.reduce((n, s) => n + stTime(s), 0) / 60));
const matOf = () => S.mat ||= { tab: 'work', kind: 'Mix', areas: ['Whole body'], mins: 20, end: 0, what: 'Whole body', smins: 10 };
function matPlan(m) {
  const own = MATS.map(id => LIB.find(x => x.id.slice(2) === id)).filter(Boolean).map(x => ({ id: bareId(x.id), name: x.name, part: x.part, works: HOW[bareId(x.id)].works, ...(x.hold ? { hold: 30 } : { reps: 12 }), ...(/side|single|donkey/.test(x.id) ? { sides: 2 } : {}) }));
  const part = e => m.areas[0] === 'Whole body' || m.areas.includes(e.part) || m.areas.includes('Upper body') && /Chest|Shoulders|Back/.test(e.part);
  const a = own.filter(part), b = PILATES.filter(part), pool = m.kind === 'Strength' ? a : m.kind === 'Pilates' ? b : a.flatMap((e, i) => b[i] ? [e, b[i]] : [e]), byPart = Object.fromEntries(['Legs', 'Core', 'Chest', 'Back', 'Shoulders', 'Arms'].map(p => [p, []])), q = [], n = m.mins > 20 ? 3 : 2;
  for (const e of pool) byPart[e.part]?.push(e); for (let i = 0; i < 20; i++) for (const l of Object.values(byPart)) if (l[i]) q.push(l[i]);
  const endT = m.end ? (m.mins < 20 ? 160 : m.mins < 45 ? 300 : 420) : 0, list = []; let t = 0; for (const e of q) if (t + n * matTime(e) <= m.mins * 60 - endT + 40) { list.push(e); t += n * matTime(e); }
  const parts = new Set(list.map(e => e.part)); return { list, n, st: m.end ? pickStretches(endT, s => s.after.some(p => parts.has(p))) : [], t };
}
const stN = n => n + (n === 1 ? ' stretch' : ' stretches');
const bareId = id => id.slice(2);
const chipsRow = (label, act, l, on, cls = '') => `<h2 id="h-${act}">${label}</h2><div class="opt mopt ${cls}" role="group" aria-labelledby="h-${act}">${l.map(([k, n]) => `<button data-a="${act}" data-k="${k}" id="${act}-${String(k).replace(/ /g, '-')}" aria-pressed="${on === k}">${n || k}</button>`).join('')}</div>`;
const matCard = () => `<button class="matc" data-a="go" data-v="mat" id="matgo">${pic('pi-teaser')}<span class="tx"><b>On the mat</b><small>Mat workouts, Pilates and stretching</small></span><span aria-hidden="true">›</span></button>`;
const stRow = (s, more = '') => `<div class="row"><span class="th">${pic(s.id)}</span><span class="tx"><b>${s.name}</b><span>${STRETCH} seconds${s.sides ? ' each side' : ''}</span><small>Feel it in ${s.feel}</small></span>${more}</div>`;
function matPage(r) {
  const m = matOf();
  if (r === 'mat/plan') {
    const p = matPlan(m), n = p.st.length;
    return `<div class="head2">${backBar('<button data-a="back" id="matchange">Change</button>')}<div class="top"><h1>${m.kind === 'Pilates' ? 'Pilates' : 'Mat workout'}</h1><p class="soft">About ${m.mins} min, ${plural(p.list.length, 'exercise')}${n ? ` and ${stN(n)}` : ''}</p></div></div>
    ${p.list.map(e => `<div class="prow"><div class="row"><span class="th">${pic(e.id)}</span><span class="tx"><b>${e.name}</b><span>${p.n} sets of ${matSet(e)}</span><small>${e.id.startsWith('pi-') ? '<i class="pil">Pilates</i> ' : ''}Works ${/^(your|the) /.test(e.works) ? '' : 'your '}${e.works}</small></span></div><button class="fill">Swap</button></div>`).join('')}
    <section class="mend">${matSwitch(m)}</section>${p.st.map(s => `<div class="prow">${stRow(s)}<button class="fill">Swap</button></div>`).join('')}
    <div class="foot"><button class="go">Start workout</button></div>`;
  }
  if (r === 'mat/stretch') {
    const l = stretchList(m);
    return `<div class="head2">${backBar('<button data-a="back" id="matchange">Change</button>')}<div class="top"><h1>${m.what === 'Whole body' ? 'Whole body stretch' : m.what + ' stretch'}</h1><p class="soft">About ${stMins(l)} min, ${stN(l.length)}</p></div></div>${l.map(s => `<div class="prow">${stRow(s)}<button class="fill">Swap</button></div>`).join('')}
    <p class="pad small soft" style="padding-top:16px">Go until you feel a gentle pull, never pain, and breathe normally. Stretching works best when you’re warm, so after a workout or a short walk.</p><div class="foot"><button class="go" data-a="stgo" id="stgo">Start stretching</button></div>`;
  }
  const tab = (k, n) => `<button data-a="mattab" data-k="${k}" id="mt-${k}" aria-pressed="${m.tab === k}">${n}</button>`;
  return `<div class="head2">${backBar()}<div class="top"><h1>On the mat</h1></div><div class="seg">${tab('work', 'Workout')}${tab('st', 'Stretch')}</div></div><div class="pad ex mat1">${m.tab === 'work' ?
    `${chipsRow('What kind?', 'matkind', [['Mix'], ['Strength'], ['Pilates']], m.kind, 'g3')}<p class="small soft">${{ Mix: 'Strength exercises and Pilates together.', Strength: 'Push-ups, planks, bridges and other exercises that need only a mat.', Pilates: 'Slow, controlled moves, mostly for your stomach, hips and back.' }[m.kind]}</p>
    ${chipsRow('What do you want to work?', 'matarea', [['Whole body'], ['Core'], ['Legs'], ['Upper body']], m.areas[0], 'g2')}${chipsRow('How long have you got?', 'matmins', [10, 15, 20, 30, 45].map(n => [n, n + ' min']), m.mins, 'g5')}<div class="mend in">${matSwitch(m)}</div></div><div class="foot"><button class="go" data-a="go" data-v="mat/plan" id="matmake">Make my workout</button></div>` :
    `<button class="matc sug" data-a="matwhat" data-k="Legs" id="stsug">${pic('st-hamstring')}<span class="tx"><small>Suggested today</small><b>Legs</b><small>You trained them on Friday</small></span><span aria-hidden="true">›</span></button>
    <h2>What do you want to stretch?</h2><div class="have stw">${[['Whole body', 'st-side-reach'], ['Legs', 'st-hamstring'], ['Hips', 'st-hip-flexor'], ['Back', 'st-lying-twist'], ['Upper body', 'st-shoulder']].map(([k, i]) => `<button data-a="matwhat" data-k="${k}" id="mw-${k.replace(' ', '-')}" aria-pressed="${m.what === k}">${pic(i)}${k}</button>`).join('')}</div>
    ${chipsRow('How long have you got?', 'stmins', [5, 10, 15].map(n => [n, n + ' min']), m.smins, 'g3')}</div><div class="foot"><button class="go" data-a="go" data-v="mat/stretch" id="stmake">See the stretches</button></div>`}`;
}
const matSwitch = m => `<button class="ssw" role="switch" aria-checked="${!!m.end}" data-a="matend" id="matend"><span class="tx"><b>Finish with stretches</b><small>${m.end ? 'For the muscles you worked, inside the time you picked' : 'Off unless you turn it on'}</small></span><i></i></button>`;
const stretchList = m => pickStretches(m.smins * 60, s => m.what === 'Whole body' || s.area === m.what);

// ---- The guided stretch: one after another with no need to touch the phone ----
let G = null, stT;
const pageStretch = () => $('hold');
function openStretch(l) {
  G = { l, i: 0, side: 1, on: 'ready', at: Date.now(), stop: 0 }; $('hold')?.remove(); const el = document.createElement('dialog'); el.id = 'hold'; el.className = 'stp'; el.setAttribute('aria-label', 'Stretching'); el.addEventListener('close', () => { clearInterval(stT); G = null; });
  document.body.append(el); el.innerHTML = `<div class="hs"><header><p id="stn"></p><button data-a="stx" id="stx">Finish</button></header><div class="stbar" id="stbar"></div><div class="start"><svg viewBox="0 0 100 100" aria-hidden="true" id="stfig"></svg></div><h2 id="stname"></h2><p id="stside" role="status"></p><b id="stnum"></b><div class="stln"><i id="stln"></i></div><p id="stsay" class="soft"></p><p id="stnext"></p><div class="hb three"><button class="fill" data-a="stback" id="stback">Back</button><button class="fill" data-a="stpause" id="stpause">Pause</button><button class="fill" data-a="stskip" id="stskip">Skip</button></div></div>`;
  el.showModal(); stT = setInterval(drawStretch, 33); drawStretch();
}
function stMove(by) { const g = G, s = g.l[g.i]; if (by > 0 && g.on === 'go' && g.side < (s.sides || 1)) g.side = 2; else { g.i = Math.max(0, g.i + by); g.side = 1; } g.on = 'ready'; g.at = Date.now(); if (g.i >= g.l.length) $('hold').close(); }
function drawStretch() {
  const g = G; if (!g) return; const s = g.l[g.i], t = ((g.stop || Date.now()) - g.at) / 1000, ready = g.on === 'ready', len = ready ? CHANGE : STRETCH;
  if (t >= len) { if (ready) { g.on = 'go'; g.at += len * 1000; } else { stMove(1); } return G && drawStretch(); }
  // Getting ready shows the way in, twice. While holding, the figure stays there and breathes.
  const e = q => q * q * (3 - 2 * q), p = ready ? (q => q < 0.12 ? 0 : q < 0.7 ? e((q - 0.12) / 0.58) : 1)((t % 5) / 5) : 0.975 + 0.025 * Math.cos(t * 1.5), V = Object.values(moveViews(s.id))[0];
  $('stfig').innerHTML = drawMove(s.id, p, V); $('stfig').style.transform = g.side > 1 ? 'scaleX(-1)' : '';
  const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  text('stn', `${g.i + 1} of ${g.l.length}`); text('stname', s.name); text('stside', ready ? (g.side > 1 ? 'Swap sides' : 'Get into position') : s.sides ? (g.side > 1 ? 'Second side' : 'First side') : 'Hold'); text('stnum', String(Math.ceil(len - t))); text('stsay', ready ? s.say : `Feel it in ${s.feel}.`);
  const n = g.side < (s.sides || 1) ? 'Other side' : g.l[g.i + 1]?.name; text('stnext', n ? 'Next: ' + n : 'Last one'); $('stln').style.width = t / len * 100 + '%'; $('hold').classList.toggle('rdy', ready); text('stpause', g.stop ? 'Carry on' : 'Pause');
  const b = g.l.map((_, i) => `<i class="${i < g.i ? 'd' : i === g.i ? 'n' : ''}"></i>`).join(''); if (g.bar !== b) { g.bar = b; $('stbar').innerHTML = b; }
}
const MAT_ACTS = {
  mattab(b) { matOf().tab = b.k; render(); }, matkind(b) { matOf().kind = b.k; render(); }, matarea(b) { matOf().areas = [b.k]; render(); }, matmins(b) { matOf().mins = +b.k; render(); },
  matend() { matOf().end = matOf().end ? 0 : 1; render(); }, matwhat(b) { matOf().what = b.k; render(); }, stmins(b) { matOf().smins = +b.k; render(); },
  stgo() { openStretch(stretchList(matOf())); }, stx() { $('hold').close(); render(); }, stback() { stMove(-1); drawStretch(); }, stskip() { stMove(1); if (G) drawStretch(); else render(); }, stpause() { if (G.stop) { G.at += Date.now() - G.stop; G.stop = 0; } else G.stop = Date.now(); drawStretch(); },
};
