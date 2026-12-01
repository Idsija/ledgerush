// Ledge Rush · Constants, the car table (SPECS), shared feel (FEEL) and camera (CAM) settings, and small helpers.
// three.js keeps colours the game's own way: the game converts them itself (srgb in js/scene.js)
THREE.ColorManagement.enabled=false;
// a see-through, two-sided surface is drawn once, as before (three would draw its back and its front apart)
Object.defineProperty(THREE.Material.prototype,'forceSinglePass',{get(){return true},set(){}});
// Touches no page or WebGL state when it loads, so the tests can load it in Node.
// GPU: the game was opened with ?gpu=1 and runs on three's WebGPU renderer (index.html loads that build). It is a
// rewrite in progress: what is not ported yet is left out there, and the normal game does not use any of it.
const GPU=typeof window!=='undefined'&&!!window.LR_GPU;
// The game's lamp strengths were tuned on a three.js whose lamps were a factor pi brighter. The WebGL build gets that
// back in its shading (js/scene.js); the node materials of the WebGPU build read a lamp's strength, so there every lamp
// answers with pi times what the game set.
if(GPU)Object.defineProperty(THREE.Light.prototype,'intensity',{get(){return this._lux*Math.PI},set(v){this._lux=v}});
const $=id=>document.getElementById(id);
// the one typeface of the game, for text drawn on a canvas (numbers on the cars, call-outs over them, the podium);
// the page itself takes it from --face in style.css
const FACE='Barlow, system-ui, sans-serif';
const COLORS=[0xe23b2e,0x2f6fe0,0xf7d21c,0x2fae4a],CSS=['#e23b2e','#2f6fe0','#f7d21c','#2fae4a'],NAMES=['Red','Blue','Yellow','Green'];
// each seat also has a shape, so players who cannot tell the colours apart can still find their car and their score
const SHAPES=['<path d="M12 3 22 20H2z"/>','<circle cx="12" cy="12" r="9"/>','<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/>','<path d="M12 1.5 22.5 12 12 22.5 1.5 12z"/>'];
const shapeIcon=(k,size)=>`<svg class="shape" viewBox="0 0 24 24" width="${size}" height="${size}" fill="${CSS[k]}" stroke="#2b2622" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true">${SHAPES[k]}</svg>`;
// Classic points, a tug of war on a bar, as the Mashed games score a battle. With four cars the bar has 12 pips and
// everyone starts on 6: the first car out loses 2, the second loses 1, the third takes 1 and the last car left takes 2.
// With two or three cars the bar has 8 and everyone starts on 4: the last car left takes a point and the first car out
// loses one. TUG[n] is the points for each place with n cars, first out first. Cars out in the same moment all get the
// points of the first of them, so a draw between the last two pays neither the winner's points. Points never go below 0, and only
// the car that wins a round can take the point that wins the match. After TUG.end seconds of racing in a match the end
// game starts: nobody loses points any more, so the match comes to an end.
const TUG={2:[-1,1],3:[-1,0,1],4:[-2,-1,1,2],start:{2:4,3:4,4:6},win:{2:8,3:8,4:12},end:300};
const tugN=()=>clamp(typeof cars==='undefined'?4:cars.length,2,4),tugWin=()=>TUG.win[tugN()]; // the bar in play; a classic match always fills up to four cars
const STEP=1/240,FLOOR=-22,WATER_Y=-23.6,DESK_Y=-25.8,SPACING=1.3;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* ================= CAR TABLE =================
   One row per car type. Tune handling here; nothing else needs to change.
   maxV       top speed (units/s)            accel      throttle acceleration
   brake      braking deceleration           turn       steering rate with grip (rad/s)
   driftTurn  steering rate while drifting   grip       how fast sideways slip is killed
   driftGrip  the same while holding drift   mass       weight in collisions (heavier shoves lighter)
   boost      drift-boost length multiplier  len / rad  collider: three circles of radius rad, at -len, 0 and +len.
   The bodies are drawn to the proportions of real cars (js/blueprints.js): about 5 long and 2 wide. */
const SPECS=[
  {id:'rally', name:'Rally', blurb:'A rally hatchback. Balanced all-rounder.',               maxV:45.4,accel:36,brake:64,turn:3.4,driftTurn:4.3,grip:14,  driftGrip:2,  mass:1,   boost:1,  len:1.3, rad:1},
  {id:'dart',  name:'Dart',  blurb:'A low coupe. Light, quick off the line and to turn. Lowest top speed.',maxV:43.6,accel:40,brake:70,turn:3.9,driftTurn:4.8,grip:14.5,driftGrip:2.6,mass:.62, boost:.9, len:1.37,rad:1.04},
  {id:'hauler',name:'Hauler',blurb:'A pickup. Heavy, slow off the line, highest top speed. Shoves everyone.',maxV:46,accel:33.5,brake:58,turn:3.1,driftTurn:3.8,grip:15,driftGrip:2.8,mass:1.9,boost:.8, len:1.66,rad:1.1},
  {id:'slider',name:'Slider',blurb:'A muscle car. Slides easily. Biggest boost out of drifts.',maxV:46,  accel:35,brake:60,turn:3.4,driftTurn:5,  grip:12.5,driftGrip:2,  mass:1.05,boost:2.1,len:1.55,rad:1.05}];
// Tuned with tools/balance.js (CPU-only races on every track, each car on its own row): each car wins about a quarter
// of rounds overall, but not on every track. Dart does best on the twisty drop-off tracks, Hauler on long sweeps,
// Slider where it can drift.
// A match of the Mashed games puts everyone in the same car, and so do classic, grand prix and practice here: the car
// you pick is a look, and every one of them drives on EVEN (the Rally's row, with a handbrake that turns the car 1.5
// times as fast, as theirs does, and one collider for all four bodies) and earns no drift boost. The Extras house rule brings each car's own
// row and the drift boost back; battle and a time trial always have them.
const EVEN={maxV:45.4,accel:36,brake:64,turn:3.4,driftTurn:5.1,grip:14,driftGrip:2,mass:1,boost:1,len:1.45,rad:1.05},
  EVENSPECS=SPECS.map(S=>Object.assign({},S,EVEN));
const ownCars=()=>EXTRA.on||battle||trial,specOf=k=>(ownCars()?SPECS:EVENSPECS)[k];
// Shared feel settings
const FEEL={
  steerRate:18,      // how fast the wheels follow your input (1/s); higher is snappier
  speedSteer:.2,     // share of steering lost at top speed
  cornerGrip:.65,    // grip multiplier when cornering hard near top speed
  driftMin:.55,      // seconds of sliding before a drift earns a boost
  driftMax:1.6,      // charge cap
  boostBase:.35,boostExtra:.5, // boost seconds = (base + extra * charge) * spec.boost
  boostSpeed:1.28,boostAccel:1.9,
  restitution:.5,bumpKick:2.75, // car against car: half the closing speed comes back, as in the Mashed games, plus a fixed shove apart
                     // of about 6% of top speed, as theirs is (it was twice that, and cars bounced off each other like toys)
  spinDamp:5,        // how fast tyres kill a spin from a hit (1/s)
  knockGrip:.25,     // grip multiplier for a moment after a hard hit, so shoves carry
  rough:.8,          // share of its top speed a car keeps on the rough ground beside the road (land and shore edges):
                     // in the Mashed games sand and dirt cost a car little speed, and it can slide onto them and come back
  roughGrip:.7,      // and of its grip there, so a slide runs on a little longer than on the road
  hill:.45,          // how much hills pull on a car (1 = full gravity along the slope)
  loadRate:6,        // how fast weight shifts between the axles (1/s)
  loadTurn:.08,      // extra turn-in with the weight on the nose (braking); half of it is lost under throttle
  loadGrip:.1,       // grip lost at the tail with the weight on the nose, so a braking car can be flicked into a slide
  tyreMu:2};         // the most sideways grip a tyre has, in g: slides bigger than that scrub off at a steady rate
// The edge of the road, where there is no fence. A car does not drop the moment it crosses: with its middle past the
// edge it hangs there and tips, faster the further out it is, and falls once it has tipped right over (tip 1) or its
// middle is `out` past the edge. Steering back onto the road in time rights it ("Saved it!" once it tipped past `saved`).
// tip speeds up by base + over * (distance past the edge) + self * tip, per second squared. drag: speed lost per second
// with wheels in the air. assist: how much slower a car with Assist tips. back: how fast a car back on the road rights itself.
const TEETER={out:.9,base:2.5,over:10,self:4,drag:1.4,assist:.5,saved:.3,back:4,shove:3};

// How an open edge is marked and what its last strip of road does (js/road.js buildRim, js/physics.js drive).
// band: metres from the edge that count as the loose strip; drag: speed it costs a car per second there (the road
// itself costs .12). hot, deep: the colours of the glowing rim, top and lower down; glow: how far past white the
// rim line is driven, which is what the Glow look blooms; line: its width on top; drip: how far down the side it runs.
const RIM={band:2.1,drag:.45,hot:0xff5a1e,deep:0xd81a12,glow:1.9,line:.32,drip:[1.2,2.9],grit:0xcdb38a};
// What the road is made of. Every number is a share of the car's own value on a dry road: grip (how fast a sideways
// slide dies, which is also how far a shove carries), drive (pull under throttle), brake, and top speed.
// A track names its surface in META (js/track.js), and can name another for a stretch of its road (the eighth field of
// a control point); the weather can make every stretch slicker (WEATHERS in js/theme.js). The CPU drivers plan their
// corner and braking speeds from it, stretch by stretch.
// Snow and ice play as they do in the Mashed games (car_update_drivetrain and car_apply_forces in MFL-recomp): the
// car keeps its top speed, but the tyres hold so little that it is hard to point.
//   roll   share of the dry slow-down a car has when it coasts (brake when not given): ice hardly slows a rolling car
//   fall   how fast the grip gives way as a slide grows: grip x (1 - fall x sideways speed x forward speed), never
//          under `floor` of it. Theirs gives way three times as soon on ice as on a dry road, twice on snow.
//   mu     share of the most a tyre can pull sideways (FEEL.tyreMu), when it is not `grip`: on ice a car cannot turn
//          hard at speed however it steers. Theirs hold 4% of dry on ice; the slide terms above do most of the holding.
//   point  ice only: the pull under throttle is cut to cos^8 of the angle between where the nose points and where the
//          car is going (0.89 at 10 degrees, 0.61 at 20), never below `point`, so a sliding car cannot drive out of it
//   cpu    what CPU cars get instead. The Mashed games give theirs milder ice on purpose, so they stay on the road.
const SURFACES={
  dry:{name:'Dry',grip:1,  drive:1,  brake:1,  top:1},
  wet:{name:'Wet',grip:.7, drive:.92,brake:.78,top:.97},
  snow:{name:'Snow',grip:.8,drive:.95,brake:.8,top:1,roll:.6,fall:1/900,floor:.4,mu:.7,cpu:{fall:1/1800,mu:.8}},
  ice:{name:'Ice',grip:.5, drive:1,  brake:.55,top:1,roll:.08,fall:1/200,floor:.15,mu:.35,point:.5,
    cpu:{grip:.7,roll:.5,fall:1/400,floor:.3,mu:.6,point:.25}}};
const SURFKEYS=Object.keys(SURFACES); // slickest last
// House rules, picked in the lobby (the Handling, Jumps and Extras buttons) and sent to guests with the lobby message.
// Handling: Grip is the game as it was. Loose is a rally feel: a sideways slide dies at `grip` of the usual rate on any
// surface, so cars drift through every bend and a shove carries further, but a car pointing nearly the way it is
// going gets up to `help` more grip back (all of it under `from` degrees of slip, none past `to`), so it still tracks
// straight. CPU drivers plan their bends for it as they do for a wet road. Jumps: Floaty lowers gravity to `g` of
// itself while a car is in the air off a hump or a ledge (not once it is falling to the ground), so jumps hang longer
// and carry further. A time trial always runs on Grip and Normal, so its records stay comparable.
// Extras: classic, grand prix and practice play by the rules of the Mashed games. On brings back what Ledge Rush adds
// to them: each car's own handling and the drift boost (EVEN above), the Shield and the Grapple among the pickups
// (js/items.js), and the late-round squeeze of the view (CAM.close below).
const HANDLINGS={grip:{name:'Grip',grip:1,help:0,from:8,to:35},loose:{name:'Loose',grip:.45,help:.8,from:8,to:35}},
  JUMPSETS={normal:{name:'Normal',g:1},floaty:{name:'Floaty',g:.7}},
  EXTRASETS={off:{name:'Off',on:false},on:{name:'On',on:true}};
let handId=store.get('lr2-handling','grip');if(!HANDLINGS[handId])handId='grip';
let jumpId=store.get('lr2-jumps','normal');if(!JUMPSETS[jumpId])jumpId='normal';
let extraId=store.get('lr2-extras','off');if(!EXTRASETS[extraId])extraId='off';
let HAND=HANDLINGS[handId],JUMP=JUMPSETS[jumpId],EXTRA=EXTRASETS[extraId]; // the ones in force
// surfId, SURF: the surface of most of the road (the track's own or the weather's, whichever is slicker).
// SURFAT: what each road sample is made of, an index into SURFKEYS (null: all of it is SURF). surfAt(i) is the one a
// person drives on, botSurfAt(i) the one a CPU car drives on; both carry the Loose handling's grip.
let surfId='dry',SURF=SURFACES.dry,SURFAT=null,surfSig='';
const SURFLIVE={},SURFBOT={};
function surfMake(id){const B=SURFACES[id],L=Object.assign({id},B,{grip:HAND.grip===1?B.grip:Math.max(.2,B.grip*HAND.grip)});
  SURFLIVE[id]=L;SURFBOT[id]=B.cpu?Object.assign({},L,B.cpu,{grip:HAND.grip===1?B.cpu.grip??B.grip:Math.max(.2,(B.cpu.grip??B.grip)*HAND.grip)}):L}
function setSurface(id,at){surfId=SURFACES[id]?id:'dry';if(at!==undefined)SURFAT=at;for(const k of SURFKEYS)surfMake(k);SURF=SURFLIVE[surfId];
  surfSig=surfId+'/'+HAND.grip+'/'+(SURFAT?SURFAT.join(''):'')}
const surfAt=i=>SURFAT?SURFLIVE[SURFKEYS[SURFAT[i]]]:SURF,botSurfAt=i=>SURFBOT[SURFAT?SURFKEYS[SURFAT[i]]:surfId];
// put the chosen house rules in force (std: the standard ones, for a time trial)
function applyRules(std){HAND=HANDLINGS[std?'grip':handId];JUMP=JUMPSETS[std?'normal':jumpId];EXTRA=EXTRASETS[std?'off':extraId];setSurface(surfId);if(typeof botPlan!=='undefined')botPlan=null}
const airG=()=>G*JUMP.g; // gravity on a car in flight
setSurface(surfId);

function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

// The shared view in classic and grand prix follows the rule of the Mashed games, as their code has it: it aims at the
// middle between the first and the last car and zooms by the straight-line gap between those two. `zoom` runs from 0
// (the cars together) to 10 (as far apart as the view will go) and is `gap` times that gap in car lengths. Camera
// distance is (3.95 + 0.05 zoom) x (1 + zoom / 4) car lengths: about 4 when tight, 15.6 at zoom 10. The view looks down
// `pitch` degrees at zoom 1 and 5 degrees more with every step of zoom. It looks `ahead` car lengths up the road past
// the middle of the pack at zoom 0 and as far behind it at zoom 10, so a tight pack sees what is coming and a
// stretched one keeps its last car in view. zoomDist, zoomOf and frameCamera in js/round.js do the sums.
const CAM={
  fov:54,      // the lens, degrees top to bottom
  len:4.3,     // one car length in metres, the unit the rule counts in
  lens:.88,    // camera distances are scaled by this: this lens is wider than the 48.5 degrees the rule was written for
  gap:.8,      // zoom per car length between the first and the last car
  floor:1,     // the lowest zoom: how close the view sits on a pack that is together
  solo:4,      // the zoom when a car has the road to itself (time trial, practice alone)
  pitch:13,    // degrees below the horizon at zoom 1: 8 at zoom 0, 58 at zoom 10
  ahead:2.5,   // car lengths the view looks past the middle of the pack at zoom 0
  spring:[144,12], // the view follows on a spring: pull toward where it should be (per second squared) and damping (per second).
               // The lag is at its fullest on a tight pack and fades to none at zoom 10, where a late view would cost a car the round
  swap:1,      // seconds the view takes to move on when the first or the last car changes: it holds for the first half, then eases over
  warn:.7,     // a car is out at once when the gap to the leader reaches zoom 10 (10 / gap = 12.5 car lengths, straight line);
               // from this share of that distance its badge shows how far it has left
  watch:48,    // battle: the camera distance of a spectator's view of the leader
  turn:{on:true,ahead:34,behind:10,rate:1.5,pack:.5}, // the view turns so the road runs up the screen: road heading averaged from
               // `behind` to `ahead` metres around a point on the road, followed at `rate` (1/s). With several cars that point sits
               // `pack` of the way back from the leader to the middle of the pack, so the view turns with the group, after the
               // leader; a car alone gets a view that turns with it. off: north always at the top
  close:{after:18,rate:.25,min:4}, // Extras (a house rule, off unless picked in the lobby): late in a round the highest zoom comes
               // down by `rate` a second to `min`, and the distance at which a car is out comes down with it, so somebody has to drop out
  win:{dist:18,tilt:16},          // low chase shot on the round winner
  chase:{on:true,dist:26,tilt:30,ahead:7}}; // battle: each player's own view sits behind their car
// Catching up, as the Mashed games do it. Both ways are a cut in the drag that sets a car's top speed, so a car that
// has one pulls harder as it nears its top speed and then goes past it (top speed / the square root of the drag left).
// Slipstream: straight behind another car (within `cone`, the cosine of the angle off its line of travel) and nearer
// than `reach` car lengths, the drag falls by `gain` for every car length inside that; a quarter is left on the bumper.
// Left behind: while `field` or more cars are racing and the round is younger than `early` seconds, a car in the
// warning zone of the shared view (CAM.warn) has `far` of its drag. Both count for people and CPU drivers alike.
const DRAFT={reach:6,gain:.125,cone:.99,far:.5,early:30,field:3};
// The start. Gas held on the grid winds a car up, a second for a second, to a second at most; off the gas it unwinds
// as fast. At GO a car wound up for no longer than `window` gets a turbo start: a shove of `push` (m/s^2) for `len`
// times (wind-up + window) seconds, so the best start is the gas pressed exactly `window` before GO. Wound up for
// longer it bogs down: no drive for `len` times the wind-up. With four cars the two at the back of the grid are
// shoved `rear` times as hard. A time trial has neither. `gas`: how far down the pedal counts.
const TURBO={window:1/3,len:.25,push:84,rear:1.6,gas:.6};
// Steering by key, stick or touch stick builds up while it is held to one side, as in the Mashed games: it starts at
// `from` of full lock and doubles over `over` seconds; letting go or crossing to the other side starts it again.
// With the brake held it is `brake` times the starting value at once, which is full lock. So a tap is a small
// correction, a long bend tightens, and braking turns the car in. Point-the-way steering and CPU drivers steer as before.
const STEER={from:2/3,over:2,brake:1.5};
// The start of a classic or grand prix round, so it is not decided in the scrum off the line (tools/startcheck.js measures it)
const START={
  row:10,      // road samples between the rows of the grid
  stagger:1,   // 1: a staggered grid, each car half a row behind the one beside it; 0: two side by side rows
  fence:150,   // metres of road from the grid whose open edges get a temporary start fence (0: none)
  fenceT:6,    // seconds after GO before the start fence sinks away
  straight:9,  // a restart grid wants road that bends less than this many degrees from the back row to `calm` metres past the line
  calm:26,
  search:110}; // samples back from where the last winner stopped that a restart may move the grid to find such a stretch
