// The built-in exercises, what equipment each needs, and the drawings.
// Built-in exercises: machines and cables, free weights, no equipment (body: starts at no added weight).
const GROUPS=['Machines and cables','Free weights','Little or no equipment'];
const LIB=['Chest press machine,Shoulder press machine,Pec fly machine,Lat pulldown,Seated cable row,Machine row,Assisted pull-up,Triceps extension,Cable curl,Cable fly,Face pull,Leg press,Leg extension,Leg curl,Hip abductor machine,Smith machine squat,Back extension','Bench press,Incline dumbbell press,Dumbbell floor press,Overhead press,Lateral raise,Barbell row,Dumbbell row,Biceps curl,Hammer curl,Back squat,Goblet squat,Front squat,Deadlift,Romanian deadlift,Hip thrust,Bulgarian split squat,Calf raise,Kettlebell swing','Push-up,Pike push-up,Diamond push-up,Bench dip,Dip,Pull-up,Chin-up,Inverted row,Bodyweight squat,Reverse lunge,Step-up,Glute bridge,Single-leg calf raise,Burpee,Sit-up,Leg raise,Russian twist,Band pull-apart']
 .flatMap((l,g)=>l.split(',').map(n=>({id:'x-'+n.toLowerCase().replace(/[^a-z]+/g,'-'),name:n,g,body:g===2||n==='Back extension'?1:0})));

// What an exercise needs: a|b either will do, a+b both. Machines never count as home equipment.
const WK={dumbbell:'Dumbbells',barbell:'Barbell',kettlebell:'Kettlebells'},GEAR={bench:'Bench',bar:'Pull-up bar',dips:'Dip bars',step:'Step or box',band:'Resistance band'};
const NEED=Object.fromEntries(Object.entries({'dumbbell':'dumbbell-floor-press lateral-raise dumbbell-row biceps-curl hammer-curl calf-raise','dumbbell+bench':'incline-dumbbell-press bulgarian-split-squat','dumbbell|barbell':'overhead-press romanian-deadlift','dumbbell|kettlebell':'goblet-squat','barbell':'barbell-row back-squat front-squat deadlift','barbell+bench':'bench-press hip-thrust','kettlebell':'kettlebell-swing','bench':'bench-dip','bar':'pull-up chin-up inverted-row','dips':'dip','step':'step-up','band':'band-pull-apart'}).flatMap(([n,l])=>l.split(' ').map(k=>['x-'+k,n])));

/* ---------- pictures: head | body lines | far-side lines | equipment ---------- */
const st='50 34 50 60 51 75 50 90',lie='33 60 62 60 78 66 80 90',bench='L20 67 72 67,L30 67 30 90,L64 67 64 90',legs2='50 60 55 75 57 90',fr='50 34 50 60 45 75 43 90',floor='L8 95 92 95';
const P={
'chest-press-machine':['40 27','40 42 41 68 58 68 60 90;40 42 48 54 62 46','','L30 36 31 74 54 74,L42 74 42 90,L62 36 62 56,T62 46 72 46,S'],
'shoulder-press-machine':['40 29','40 43 41 69 58 69 60 90;40 43 53 36 51 16','','L30 36 31 75 54 75,L42 75 42 90,L44 16 60 16,T60 16 72 24,S'],
'pec-fly-machine':['50 24','50 40 50 66 40 70 38 90;50 40 34 42 32 24;50 40 66 42 68 24','50 66 60 70 62 90','L36 74 64 74,L50 74 50 92,L27 14 27 40,L73 14 73 40,L27 14 73 14'],
'machine-row':['34 28','34 43 35 70 52 70 54 90;34 43 38 58 54 50','','L24 75 50 75,L37 75 37 90,L46 38 46 62,L54 43 54 57,T54 50 72 50,S'],
'assisted-pull-up':['40 24','40 39 40 60 56 66 44 74;40 39 26 32 32 13','','L24 12 60 12,L36 79 62 79,L62 79 72 79,S'],
'cable-curl':['40 20','40 34 40 60 41 75 40 90;40 34 40 52 56 44','','T56 44 70 88,S'],
'cable-fly':['50 22','50 37 50 60 43 75 42 90;50 37 32 42 24 34;50 37 68 42 76 34','50 60 58 75 60 90','L10 10 10 90,L90 10 90 90,T10 14 24 34,T90 14 76 34'],
'hip-abductor-machine':['50 22','50 38 50 64 28 68 26 88;50 38 40 50 40 62;50 38 60 50 60 62','50 64 72 68 74 88','L36 74 64 74,L50 74 50 92,L19 60 19 78,L81 60 81 78'],
'smith-machine-squat':['57 28','49 41 34 64 58 66 50 90;49 41 45 55 42 43','','L42 8 42 92,L28 92 56 92,B41 39'],
'back-extension':['22 34','32 43 56 58 70 73 84 88;32 43 42 56 30 58','','L52 68 66 68,L58 68 58 92,L74 92 92 92,L46 92 70 92'],
'bench-press':['22 57',lie+';33 60 38 46 35 32','',bench+',B35 28'],
'incline-dumbbell-press':['27 36','35 47 56 68 73 66 77 90;35 47 44 35 41 21','','L26 46 52 74 66 74,L50 74 50 90,D41 18'],
'dumbbell-floor-press':['18 80','30 84 58 84 71 64 82 90;30 84 36 69 32 56','',floor+',D32 52'],
'overhead-press':['44 29','45 43 45 64 46 77 45 90;45 43 60 34 57 19','','B57 16'],
'lateral-raise':['50 19',fr+';50 35 35 38 21 34;50 35 65 38 79 34',legs2,'D18 36,D82 36'],
'triceps-extension':['42 22','42 36 41 62 43 76 41 90;42 36 40 52 56 56','','T58 56 58 12 72 12,S'],
'barbell-row':['72 34','61 43 36 55 46 72 40 90;61 43 47 50 56 63','','B57 67'],
'dumbbell-row':['75 38','63 46 36 50 39 70 34 90;63 46 47 44 51 60','63 46 71 58 72 70','L56 74 92 74,L62 74 62 90,L86 74 86 90,D51 64'],
'lat-pulldown':['44 35','44 49 43 72 60 72 61 90;44 49 56 36 52 20','','L30 18 66 18,L32 79 54 79,L43 79 43 90,T52 18 52 8 78 8 78 15,S'],
'seated-cable-row':['32 36','32 50 32 78 52 68 66 80;32 50 34 65 48 60','','L20 85 56 85,L30 85 30 92,L68 66 68 90,T50 60 72 60,S'],
'face-pull':['38 21','37 36 36 62 38 76 36 90;37 36 52 38 52 24','','T54 23 72 23,S'],
'biceps-curl':['46 20','46 34 46 60 47 75 46 90;46 34 45 51 60 44','','D63 42'],
'hammer-curl':['46 20','46 34 46 60 47 75 46 90;46 34 45 51 60 44','','V62 42'],
'back-squat':['58 28','49 41 34 64 58 66 50 90;49 41 45 55 42 43','','B41 39'],
'goblet-squat':['56 28','49 41 34 64 58 66 50 90;49 41 54 56 65 47','','V67 45'],
'front-squat':['54 27','47 41 34 64 58 66 50 90;47 41 66 48 60 39','','B60 40'],
'deadlift':['65 29','55 41 34 58 51 70 45 90;55 41 57 57 57 72','','B57 78'],
'romanian-deadlift':['71 41','58 46 32 48 41 69 39 90;58 46 57 59 57 70','','B57 73'],
'hip-thrust':['18 48','29 56 56 59 74 58 74 90;29 56 42 66 52 54','','L12 65 36 65,L18 65 18 90,L32 65 32 90,B57 47'],
'bulgarian-split-squat':['49 23','49 37 48 61 63 68 60 90;49 37 49 50 50 62','48 61 40 80 22 73','L8 79 28 79,L18 79 18 90,D50 66'],
'leg-press':['20 42','27 55 42 78 56 54 72 48;27 55 32 70 44 78','','L16 52 38 86 54 86,L64 32 82 62,L73 47 86 40,B84 38'],
'leg-curl':['14 50','26 55 52 55 68 57 70 38;26 55 28 66 22 74','','L16 64 64 64,L26 64 26 90,L58 64 58 90,O75 36'],
'leg-extension':['36 27','37 42 40 67 59 67 77 58;37 42 40 55 50 62','','L28 38 31 74 56 74,L44 74 44 90,O78 50,T56 74 74 66'],
'calf-raise':['50 13','50 27 50 53 51 67 50 82;50 27 50 41 51 54','50 82 57 84','L42 88 70 88,D51 58'],
'kettlebell-swing':['47 20','47 34 45 60 47 75 45 90;47 34 61 38 74 36','','K82 38'],
'push-up':['20 54','31 61 58 72 74 80 90 88;31 61 31 76 31 89','',floor],
'pike-push-up':['25 72','34 62 53 36 66 63 78 90;34 62 24 76 20 90','',floor],
'diamond-push-up':['18 68','29 74 58 78 74 83 90 88;29 74 44 74 34 89','',floor],
'bench-dip':['40 31','38 45 41 74 60 72 74 90;38 45 23 45 28 59','','L10 64 34 64,L16 64 16 90,L30 64 30 90'],
'dip':['51 21','48 35 46 63 54 77 38 84;48 35 34 42 44 52','','L26 55 70 55,L30 55 30 92,L66 55 66 92'],
'pull-up':['50 21','50 36 50 62 46 76 48 90;50 36 33 32 31 13;50 36 67 32 69 13','50 62 55 76 52 90','L16 11 84 11'],
'chin-up':['50 21','50 36 50 62 46 76 48 90;50 36 38 34 42 13;50 36 62 34 58 13','50 62 55 76 52 90','L22 11 78 11'],
'inverted-row':['20 49','31 55 57 69 73 78 89 88;31 55 44 53 36 40','',floor+',L36 36 36 92,L26 36 46 36'],
'bodyweight-squat':['56 28','49 41 34 64 58 66 50 90;49 41 62 45 76 42','',''],
'reverse-lunge':['49 23','49 37 48 62 65 65 64 90;49 37 43 50 54 57','48 62 44 84 24 88',''],
'step-up':['51 16','51 30 50 55 67 55 66 71;51 30 43 43 54 50','50 55 46 73 42 90','L54 77 88 77 88 91 54 91 54 77'],
'glute-bridge':['14 80','26 84 54 67 72 60 74 88;26 84 40 88 52 88','',floor],
'single-leg-calf-raise':['50 13','50 27 50 53 51 67 50 82;50 27 58 40 66 50','50 53 56 68 40 72','L42 88 70 88,L72 40 72 90'],
'burpee':['50 26','50 40 50 60 41 71 45 84;50 40 40 26 38 10;50 40 60 26 62 10','50 60 59 71 55 84','T34 94 66 94'],
'sit-up':['30 45','32 60 44 84 66 62 82 88;32 60 46 66 58 60','',floor],
'leg-raise':['14 80','26 84 54 84 62 64 70 44;26 84 40 88 50 88','',floor],
'russian-twist':['30 43','32 58 45 83 65 66 82 74;32 58 46 68 58 58','',floor+',D60 55'],
'band-pull-apart':['50 19',fr+';50 35 35 40 20 38;50 35 65 40 80 38',legs2,'T18 38 82 38']};
const pts=t=>t.split(' ').map(Number),EQ={
 L:a=>`<polyline class="q" points="${a}"/>`,T:a=>`<polyline class="q th" points="${a}"/>`,
 B:([x,y])=>`<circle cx="${x}" cy="${y}" r="13" class="q"/><circle cx="${x}" cy="${y}" r="7" class="q th"/>`,O:([x,y])=>`<circle cx="${x}" cy="${y}" r="4.5" class="q"/>`,
 D:([x,y])=>`<path class="q" d="M${x-7} ${y-5}v10M${x+7} ${y-5}v10M${x-7} ${y}h14"/>`,V:([x,y])=>`<path class="q" d="M${x-5} ${y-7}h10M${x-5} ${y+7}h10M${x} ${y-7}v14"/>`,
 K:([x,y])=>`<circle cx="${x}" cy="${y+4}" r="6" class="q"/><path class="q" d="M${x-4} ${y-1}v-5h8v5"/>`,
 S:()=>'<rect x="72" y="16" width="20" height="75" rx="2" class="q"/><path class="q" d="M78 54h8M78 63h8M78 72h8M78 81h8"/>'};
