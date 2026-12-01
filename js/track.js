// Ledge Rush · Track recipes (CLASSIC, RIDGE), turning a recipe into a sampled loop, the random track generator
// and analyzeLoop. Pure maths on plain arrays, no meshes, so the tests can load it in Node.
// ================= track =================
// A track is a closed loop of control points [x, z, half-width, (unused), height, hump, edges].
// edges (optional) says what is beside the stretch after the point, as two letters: the side to the left of the way
// the lap runs, then the right. o: open, a drop into whatever is below right at the edge of the road (the hazard).
// w: a wall or rail. l: land, a strip of rough ground VERGE wide with a bank of rock at its far side: it slows a car
// down but does not end its round. s: shore, the same strip of rough ground with a drop at its far side.
// -: by the rule, which is also what a point without edges gets on both sides (ruleEdges below): land along the road
// and shore on the outside of a bend, wherever there is room for the strip, and a rail or a drop where there is not.
// The fourth number was a rail switch before the rule; nothing reads it any more.
// height (optional, default 0) lifts the road: the road eases smoothly from one point's height to the next.
// hump (optional) puts a short, steep crest of that height on the point; taken fast, it throws the car into the air.
// surface (optional, eighth) names what the stretch after the point is made of (SURFACES in js/core.js), when it is not
// what the track's META says: a track can be ice with a bend of packed snow, or dry with a patch of ice.
// Where the loop crosses itself the two arms either meet flat at a crossroads (heights within 2 of each other there),
// or the higher arm becomes a railed bridge and the road is reshaped so the lower arm passes underneath (shapeHeights).
// Where two stretches run close side by side, the higher one is a ridge: drop off its edge and you land on the lower one.
// Pinch points: every track has at least one stretch with an open side that narrows to about two thirds of its
// usual width (Classic's far bend, Leap's canyon, and one each on Ridge, Corkscrew, Pretzel, Switchback and Frost
// Pier's jetty and breakwater), so there is a place where the pack has to fight for the line. Where the pinch sits on
// a straight (Ridge, Corkscrew, Switchback) the recipe opens one side of it, which the rule would have given a rail.
const CLASSIC=[ // the figure-8: a climb onto a bridge over its own road, a dip through the far bend, a hump before passing under the bridge, a high sweep home
  [-68,-6,9,0,0],[-32,-2,8.5,0,3.5],[0,0,8.5,0,8],[44,0,8.5,0,7],[92,-16,8,1,3],[124,-56,8,1,-1],[104,-104,7,0,-3],[52,-114,6,0,-2],[10,-86,7,0,0],
  [0,-44,8.5,0,0,2.8],[0,0,8.5,0,0],[-4,46,8.5,0,1],[-22,92,8,1,4],[-70,112,7,0,7],[-118,90,6,0,6],[-136,42,7.5,0,3],[-116,-4,8.5,1,.5]];
// Ridge: a long high ridge that sweeps into a descending curl, passes under its own bridge and runs back
// right beside the ridge, low down. Drop off the ridge's open south edge to cut the curl short.
const RIDGE=[
  [20,150,8,0,2],[90,148,8,0,3,3],[140,135,7.5,1,6],[168,108,7.5,1,9],[170,80,7.5,1,11],[150,62,7.5,0,12],[100,60,7,0,12,0,'-o'],[50,60,7,0,12,0,'-o'],
  [20,60,7,0,12,0,'-o'],[1,52,7.5,1,11.5],[-6,34,7.5,1,10.5],[1,16,7.5,1,8],[20,8,7.5,0,6],[50,8,8,0,3.5],[78,8,7.5,1,2.5],[92,13,7,1,2.2],[97,25,7,1,2],[92,37,7,1,1.8],
  [78,42,7.5,0,1.5],[50,42,7.5,0,1.5],[20,42,7.5,0,1.5,0,'-o'],[-25,42,5.6,0,1.5,0,'-o'],[-60,46,7.5,0,1],[-85,62,7.5,1,0],[-92,95,7.5,1,-2],[-78,128,7.5,0,0],[-40,146,8,0,1.5]];
// Corkscrew: one endless left-hander. A long climbing sweep round the outside leads over a bridge into a tight,
// railed curl that spirals down underneath it, then a low run home. No straights: hold the line or drift.
const CORKSCREW=[
  [-35,-117,8.5,0,0],[23,-120,8.5,0,1.3],[80,-97,8.5,0,2.6],[119,-50,8.5,0,3.8],[130,9,8.5,0,5.1],[110,66,8.5,0,6.4],[64,106,8,0,7.7,0,'-o'],[6,122,5.6,0,9,0,'-o'],
  [-51,111,7,0,10.2],[-91,79,7.5,0,11.5],[-107.5,37,7.5,1,12.8],[-99,-2,7.5,1,13.9],[-73,-27,7.5,1,12.2],[-41,-32,7.5,1,10.6],[-17,-19,7.5,1,8.9],
  [-10,3.5,7.5,1,7.3],[-23,24,7.5,1,5.6],[-50,32,7.5,1,3.9],[-82,21,7.5,1,2.3],[-104,-8,7.5,1,.9],[-105,-49,8.5,0,.6],[-82,-90,8.5,0,.3]];
// Pretzel: three lobes in a row and two bridges. Up over the right-hand bridge, down round the right lobe and under it,
// through the middle, under the left-hand bridge, then climb the left lobe to cross over it. Railed on the bridges.
const PRETZEL=[
  [0,83,8,0,2],[28,60,8,1,4.2],[50,0,7.5,1,10],[78,-46,7.5,1,9],[115,-71,7.5,0,7.5],[150,-48,7.5,1,6],[160,0,7.5,1,4.5],[150,48,7.5,1,3],
  [115,71,7.5,0,2],[78,46,8,0,.5],[50,0,8,0,0],[28,-60,8,0,1.5],[0,-83,5.6,0,3],[-28,-60,8,0,1.5],[-50,0,8,0,0],[-78,46,8,0,.5],
  [-115,71,7.5,0,2],[-150,48,7.5,1,3.5],[-160,0,7.5,1,5],[-150,-48,7.5,1,6.5],[-115,-71,7.5,0,8],[-78,-46,7.5,1,9.5],[-50,0,7.5,1,10],[-28,60,8,0,5]];
// Leap: a fast climb to a high mesa that ends in a hump, right where the road ducks down into a narrow canyon bend.
// Brake and take the bend, or hit the hump flat out and fly across the canyon onto the low road on the far side.
// The jump comes down across that low road, where the rough ground and its bank of rock catch the slide. The two
// points at the hump keep the canyon side open at the road: with rough ground there a slow car would not fall in.
const LEAP=[
  [-40,115,8.5,0,0],[20,118,8.5,0,0],[80,110,8,0,1],[125,75,8,1,3],[140,20,8,1,5.5],[130,-40,8,1,8],[100,-92,8,0,10.5],[50,-116,8,0,12.5],
  [8,-116,8,0,13,3.95,'-o'],[-11,-104,7,0,12.5,0,'-o'],[-15,-80,6.5,0,10],[-15,-58,6,1,8.2],[-19.1,-48.1,5.5,1,7.4],[-29,-44,5.5,1,6.6],[-38.9,-48.1,5.5,1,5.9],
  [-43,-58,7,0,5.3],[-43,-82,9,1,4.6],[-49,-108,9,0,4.2],[-72,-122,8,0,4],[-112,-122,8,0,3.5],[-140,-95,8,1,2.5],[-148,-35,8,1,2],[-135,30,8,0,1],
  [-110,80,8,0,.5],[-80,108,8.5,0,0]];
// Switchback: climb the outside, then zigzag down a hillside in two hairpins. Just before each hairpin the next
// terrace runs right below the open edge: drop onto it to skip the hairpin, or miss it and fall to the valley.
const SWITCHBACK=[
  [-40,98,8.5,0,0],[30,100,8.5,0,0],[92,86,8,0,1.5],[128,45,8,1,4],[138,-15,8,1,8],[128,-78,8,1,12],[100,-120,8,0,14.5],[45,-130,8,1,15.5],
  [-18,-108.5,7,0,15.3,0,'o-'],[-40,-108.5,7,0,15,0,'o-'],[-66,-114,6.5,1,14.6],[-75.9,-109.9,6.5,1,13.6],[-80,-100,6.5,1,12.5],[-75.9,-90.1,6.5,1,11.5],
  [-66,-86,7,0,10.4],[-40,-91.5,7,0,9.8],[-18,-91.5,7,1,9.4],[28,-58.5,7,0,8.6,0,'-o'],[50,-58.5,7,0,8.2,0,'-o'],[76,-64,6.5,1,7.8],
  [85.9,-59.9,6.5,1,6.8],[90,-50,6.5,1,5.8],[85.9,-40.1,6.5,1,4.8],[76,-36,7,1,3.8],[50,-41.5,7,0,3.2],[28,-41.5,7,0,2.8,0,'o-'],[-25,-20,5.8,0,2.4,0,'o-'],
  [-80,5,8,0,1.6],[-108,40,8,0,.8],[-100,72,8,0,.3],[-78,94,8.5,0,0]];
// Frost Pier: a harbour lap on ice, laid out after what makes the Mashed games' icy dock tracks race the way they do
// (fast open straights where a shove is a swim, one wide bend where everyone slides, a tight walled section), with its
// own layout. North jetty: the grid, a long straight with no fences, open water both sides and a net shed that narrows
// it halfway. Snow fan: a short kink onto a wide sweep to the right, ice going in and packed snow after, sea on the
// outside and rough ground inside. Timber yard: a walled S between log stacks, then an icy ramp up to a timber bridge over
// the north jetty. Breakwater: down onto a narrower open road back south, ice. Boathouse hairpin: walled, packed snow, back
// onto the jetty. The road is ice where a point names no surface (META below).
const PIER=[
  [0,-150,7.5,0,1,0,'oo'],[0,-110,7.5,0,1,0,'oo'],[0,-70,7.5,0,1,0,'oo'],[0,-40,7.5,0,1,0,'oo'],[0,-20,5.6,0,1,0,'ow'],[0,0,7.5,0,1,0,'oo'],[0,30,7.5,0,1,0,'oo'],[0,62,7.5,0,1,0,'oo'],
  [-5,98,8.5,0,1,0,'ol'],[6,130,11,0,.9,0,'ol','snow'],[34,148,12,0,.7,0,'ol','snow'],[70,146,12,0,.5,0,'ol','snow'],[98,124,10,0,.4,0,'ol','snow'],
  [110,94,6.5,1,.5,0,'ww','snow'],[104,70,6,1,.8,0,'ww','snow'],[114,48,6,1,1.2,0,'ww','snow'],[102,24,6.5,1,2.5,0,'ww'],
  [62,18,6.5,1,7,0,'ww'],[0,20,6.5,1,10,0,'ww'],[-36,14,7,1,8,0,'ww'],[-56,-10,7.5,0,4.5,0,'oo'],
  [-58,-60,7,0,1.6,0,'oo'],[-56,-110,5.2,0,1.2,0,'oo'],[-54,-142,7.5,1,1,0,'ww','snow'],[-42,-168,7.5,1,1,0,'ww','snow'],[-20,-180,7.5,1,1,0,'ww','snow'],[-3,-172,7.5,0,1,0,'wo']];
// what a hand-made track needs beyond its recipe. sea: it sits just above the sea, at that height, instead of high over
// the lake. solid: marks such a track, and goes to guests with it. Every road lies on the land now (shapeGround in
// js/scene.js) and only a bridge stands on legs, so it no longer changes how the road is drawn.
// surface: what the road is made of (SURFACES in js/core.js); dry when not given.
const META={pier:{sea:-2.7,solid:true,surface:'ice'}};
const VERGE=12; // metres of rough ground beside a land or a shore edge, between the road and the bank or the drop
// a control point's own surface: 0 when it names none, else 1 + its place in SURFKEYS
const surfOfPoint=p=>p[7]&&SURFACES[p[7]]?SURFKEYS.indexOf(p[7])+1:0;
const EDGE={o:0,w:1,l:2,s:3,'-':-1},edgesOf=p=>typeof p[6]==='string'&&/^[owls-]{2}$/.test(p[6])?[EDGE[p[6][0]],EDGE[p[6][1]]]:[-1,-1];
// The edges by rule, as the tracks of the Mashed games have them: the road is not fenced in. Beside it lies rough
// ground a car can slide onto and come back from (VERGE wide), and what ends a round lies beyond that. Along the road
// the strip ends at a bank of rock (land). On the outside of every bend tighter than `R` metres (the side a sliding car
// goes to), from `before` metres ahead of the bend to `after` metres past it, where cars still run wide, it ends at a
// drop (shore). Such stretches closer together than `join` run on as one, and one shorter than `min` is not worth
// having. The curvature is read over `span` samples either way and evened out over `smooth`.
// The strip needs room: where another stretch of road runs through it or within `clear` metres of it (for a shore:
// through the strip or the ground as far again beyond it, where the drop is), the side gets a rail in place of land
// and a drop right at the road in place of shore, and a strip shorter than `strip` metres is
// not laid. The side of a ridge that looks down on a lower stretch of road keeps its rail: a drop there is a short
// cut, which a track has by design or not at all. A bridge has rails (js/road.js).
// A recipe's own letters win over the rule (- leaves a side to it): that is how Ridge and Switchback open their drops.
const RULE={R:80,span:4,smooth:6,before:8,after:25,join:25,min:30,clear:4,strip:26};
function ruleEdges(T){
  const n=T.n,w=i=>((i%n)+n)%n,raw=new Float32Array(n),k=new Float32Array(n),S=RULE.span;
  for(let i=0;i<n;i++){const a=w(i-S),b=w(i+S);raw[i]=Math.atan2(T.tx[a]*T.tz[b]-T.tz[a]*T.tx[b],T.tx[a]*T.tx[b]+T.tz[a]*T.tz[b])/(2*S*SPACING)}
  for(let i=0;i<n;i++){let m=0;for(let d=-RULE.smooth;d<=RULE.smooth;d++)m+=raw[w(i+d)];k[i]=m/(2*RULE.smooth+1)}
  const m=v=>Math.round(v/SPACING),open=[new Uint8Array(n),new Uint8Array(n)];
  // above 0 the road turns toward its right-hand edge, so the left edge is the outside
  for(let i=0;i<n;i++){const s=k[i]>1/RULE.R?0:k[i]<-1/RULE.R?1:-1;if(s>=0)for(let d=-m(RULE.before);d<=m(RULE.after);d++)open[s][w(i+d)]=1}
  for(const o of open){
    const runs=v=>{const r=[];let i0=0;while(i0<n&&o[i0]===o[w(i0-1)])i0++;if(i0===n)return r; // all one kind: nothing to tidy
      for(let c=0,i=i0;c<n;){let len=0;while(c+len<n&&o[w(i+len)]===o[i])len++;if(o[i]===v)r.push([i,len]);i=w(i+len);c+=len}return r};
    for(const[i,len]of runs(0))if(len<m(RULE.join))for(let d=0;d<len;d++)o[w(i+d)]=1;
    for(const[i,len]of runs(1))if(len<m(RULE.min))for(let d=0;d<len;d++)o[w(i+d)]=0;
  }
  const info=analyzeLoop(T,true),ridge=[new Uint8Array(n),new Uint8Array(n)];
  for(const[u,l]of info.ledges){const s=(T.px[l]-T.px[u])*T.nx[u]+(T.pz[l]-T.pz[u])*T.nz[u]<0?0:1;for(let d=-3;d<=3;d++){open[s][w(u+d)]=0;ridge[s][w(u+d)]=1}}
  // room for the strip of rough ground: no other stretch of road in it or close to it, here and a few metres either way
  // (the samples are sorted into squares of ground first, so a spot is only held against the road near it)
  const C=18,cells=new Map(),at=(x,z)=>Math.floor(x/C)*4096+Math.floor(z/C);
  for(let j=0;j<n;j+=3){const q=at(T.px[j],T.pz[j]),l=cells.get(q);if(l)l.push(j);else cells.set(q,[j])}
  const far=(i,s,deep)=>{for(const o of deep?[.35,.7,1,1.45,1.9]:[.35,.7,1]){const d=T.hw[i]+VERGE*o,x=T.px[i]+T.nx[i]*s*d,z=T.pz[i]+T.nz[i]*s*d;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=cells.get(at(x+a*C,z+b*C));if(!l)continue;
      for(const j of l)if(circDist(n,i,j)>30&&(x-T.px[j])**2+(z-T.pz[j])**2<(T.hw[j]+RULE.clear)**2)return 0}}return 1};
  const kind=[new Int8Array(n),new Int8Array(n)];
  for(const s of[0,1]){const raw=new Uint8Array(n),room=new Uint8Array(n),K=kind[s],g=m(4);
    for(let i=0;i<n;i++)raw[i]=ridge[s][i]?0:far(i,s?1:-1,open[s][i]); // a shore needs as much room again beyond it, for the drop
    for(let i=0;i<n;i++){let ok=1;for(let d=-g;d<=g&&ok;d++)ok=raw[w(i+d)];room[i]=ok}
    for(let i=0;i<n;i++)K[i]=open[s][i]?(room[i]?3:0):(room[i]?2:1);
    // a strip too short to be worth laying: back to the rail or the drop it would have been
    let i0=0;while(i0<n&&(K[i0]>=2)===(K[w(i0-1)]>=2))i0++;
    if(i0<n)for(let c=0,i=i0;c<n;){let len=0;const on=K[i]>=2;while(c+len<n&&(K[w(i+len)]>=2)===on)len++;
      if(on&&len<m(RULE.strip))for(let d=0;d<len;d++){const q=w(i+d);K[q]=K[q]===3?0:1}i=w(i+len);c+=len}}
  for(let i=0;i<n;i++){const e=edgesOf(T.cp[T.seg[i]]);
    T.el[i]=e[0]>=0?e[0]:kind[0][i];T.er[i]=e[1]>=0?e[1]:kind[1][i];T.rail[i]=T.el[i]===1&&T.er[i]===1?1:0}
  return T;
}
// the Track button in the lobby steps through these in order, then Random
// WIDE: every recipe above was drawn for a road about seven cars wide. The game now plays on roads about nine cars wide,
// so each layout and its road widths are scaled up together (heights stay, which also makes the slopes a little gentler).
const WIDE=1.2,widen=CP=>CP.map(p=>[Math.round(p[0]*WIDE*10)/10,Math.round(p[1]*WIDE*10)/10,Math.round(p[2]*WIDE*10)/10,...p.slice(3)]);
const TRACKS={classic:widen(CLASSIC),ridge:widen(RIDGE),corkscrew:widen(CORKSCREW),pretzel:widen(PRETZEL),leap:widen(LEAP),switchback:widen(SWITCHBACK),pier:widen(PIER)},
  TRACKNAME={classic:'Classic',ridge:'Ridge',corkscrew:'Corkscrew',pretzel:'Pretzel',leap:'Leap',switchback:'Switchback',pier:'Frost Pier',random:'Random'};
const CLEAR=8,LEDGE=4.5; // height between the two decks of a bridge, and the least drop from a ridge to the road beside it
const circDist=(n,a,b)=>{const d=Math.abs(a-b);return Math.min(d,n-d)};
function sampleLoop(CP){
  const M=CP.length,curve=new THREE.CatmullRomCurve3(CP.map(p=>new THREE.Vector3(p[0],0,p[1])),true,'centripetal');
  curve.arcLengthDivisions=M*60;
  const len=curve.getLength(),n=Math.round(len/SPACING),F=()=>new Float32Array(n);
  const T={n,len,px:F(),pz:F(),py:F(),tx:F(),tz:F(),nx:F(),nz:F(),hw:F(),rail:new Uint8Array(n),el:new Uint8Array(n),er:new Uint8Array(n),seg:new Uint16Array(n),sf:new Uint8Array(n)};
  const cy=k=>+CP[((k%M)+M)%M][4]||0,hump=[];
  for(let i=0;i<n;i++){
    const t=curve.getUtoTmapping(i/n),p=curve.getPoint(t),g=curve.getTangent(t),l=Math.hypot(g.x,g.z)||1;
    T.px[i]=p.x;T.pz[i]=p.z;T.tx[i]=g.x/l;T.tz[i]=g.z/l;T.nx[i]=-T.tz[i];T.nz[i]=T.tx[i];
    const s=t*M,a=Math.floor(s)%M,b=(a+1)%M,f=s-Math.floor(s),e=f*f*(3-2*f);
    T.hw[i]=CP[a][2]*(1-e)+CP[b][2]*e;T.seg[i]=a;T.sf[i]=surfOfPoint(CP[a]);
    const y0=cy(a-1),y1=cy(a),y2=cy(b),y3=cy(a+2); // Catmull-Rom through the point heights
    T.py[i]=.5*(2*y1+(y2-y0)*f+(2*y0-5*y1+4*y2-y3)*f*f+(3*y1-y0-3*y2+y3)*f*f*f);
    if(+CP[a][5]&&(i===0||T.seg[i-1]!==a))hump.push([i,+CP[a][5]]);
  }
  for(const[c,H]of hump)for(let k=-HUMP;k<=HUMP;k++){const i=((c+k)%n+n)%n;T.py[i]+=H*.5*(1+Math.cos(Math.PI*k/HUMP))}
  T.cp=CP;T.shift=0;T.seed=0; // the recipe: enough for another device to rebuild the same loop
  shapeHeights(T);
  return ruleEdges(T);
}
const HUMP=14; // half-length of a hump crest, in samples
// Where the loop crosses itself: arms that meet nearly level are evened out into a flat crossroads; otherwise the
// higher arm is lifted and the lower one sunk until the bridge clears the road underneath by CLEAR.
function shapeHeights(T){
  const n=T.n,ease=d=>d<=26?1:d>=86?0:.5+.5*Math.cos(Math.PI*(d-26)/60);
  for(const[ci,cj]of crossPairs(T)){
    const a=T.py[ci],b=T.py[cj],up=a>=b?ci:cj,lo=a>=b?cj:ci,dy=Math.abs(a-b),add=new Float32Array(n);
    if(dy<2){const m=(a+b)/2;
      for(let i=0;i<n;i++){const da=circDist(n,i,ci),db=circDist(n,i,cj);add[i]=da<db?ease(da)*(m-a):ease(db)*(m-b)}}
    else{const need=CLEAR+.4-dy;if(need<=0)continue;
      for(let i=0;i<n;i++){const du=circDist(n,i,up),dl=circDist(n,i,lo);add[i]=du<dl?ease(du)*need*.6:-ease(dl)*need*.4}}
    for(let i=0;i<n;i++)T.py[i]+=add[i];
  }
}
// the places where the loop crosses itself, by the line alone: [sample on one arm, sample on the other]
function crossPairs(T){
  const n=T.n,gap=Math.ceil(46/SPACING),out=[];let pairs=[];
  for(let i=0;i<n;i+=2)for(let j=i+gap;j<n;j+=2){
    if(n-(j-i)<gap)break;
    const dx=T.px[i]-T.px[j],dz=T.pz[i]-T.pz[j];
    if(dx*dx+dz*dz<9)pairs.push([i,j,dx*dx+dz*dz]);
  }
  while(pairs.length){
    let best=pairs[0];for(const p of pairs)if(p[2]<best[2])best=p;
    out.push([best[0],best[1]]);
    pairs=pairs.filter(([i,j])=>!(circDist(n,i,best[0])<40&&circDist(n,j,best[1])<40));
  }
  return out;
}
const turnOf=(T,i,j)=>Math.abs(Math.atan2(T.tx[i]*T.tz[j]-T.tz[i]*T.tx[j],T.tx[i]*T.tx[j]+T.tz[i]*T.tz[j]));
// Inspects bends, slopes and the places where the loop comes close to itself. Allowed: one flat crossroads,
// bridges (arms at least CLEAR apart in height, crossing at a clear angle) and ridges (stretches side by side,
// not overlapping, at least LEDGE apart in height). Anything else is too close.
// crossings: [{ci, cj, x, z, hwA, hwB, bridge}]; on a bridge ci is the upper arm. ledges: [[upper, lower], ...]
function analyzeLoop(T,allowCross=true){
  const n=T.n,gap=Math.ceil(46/SPACING),py=T.py||new Float32Array(n),bad=why=>({ok:false,crossings:[],ledges:[],why});
  for(let i=0;i<n;i++){const a=turnOf(T,i,(i+4)%n);if(a>1e-4&&4*SPACING/a<T.hw[i]+3.5)return bad('bend '+i)}
  for(let i=0;i<n;i++)if(Math.abs(py[(i+1)%n]-py[i])>.4*SPACING)return bad('steep '+i); // too steep to drive
  let pairs=[];const ledges=[];
  for(let i=0;i<n;i+=2)for(let j=i+gap;j<n;j+=2){
    if(n-(j-i)<gap)break;
    const dx=T.px[i]-T.px[j],dz=T.pz[i]-T.pz[j],d2=dx*dx+dz*dz,m=T.hw[i]+T.hw[j]+7;
    if(d2>=m*m)continue;
    const dy=Math.abs(py[i]-py[j]),apart=T.hw[i]+T.hw[j]+.5;
    if(dy>=LEDGE&&d2>=apart*apart){if(dy<CLEAR+6)ledges.push(py[i]>py[j]?[i,j]:[j,i]);continue} // side by side, one above the other
    pairs.push([i,j,d2,dy,d2<(Math.max(T.hw[i],T.hw[j])+1)**2]);
  }
  const crossings=[];
  while(pairs.length){
    let best=pairs[0];for(const p of pairs)if(p[2]<best[2])best=p;
    const[ci,cj,bd2,dy]=best,bridge=dy>=CLEAR-.05;
    if(bd2>9||circDist(n,ci,cj)<110)return bad('close '+ci+'/'+cj+' d='+Math.sqrt(bd2).toFixed(1)+' dy='+dy.toFixed(1));
    const dot=Math.abs(T.tx[ci]*T.tx[cj]+T.tz[ci]*T.tz[cj]);
    if(dot>(bridge?.7:.58))return bad('graze '+ci+'/'+cj); // must cross sharply, never graze
    if(!bridge&&(!allowCross||crossings.some(c=>!c.bridge)))return bad('second crossroads '+ci+'/'+cj+' dy='+dy.toFixed(1)); // one flat crossroads at most
    const near=([i,j])=>(circDist(n,i,ci)<=32&&circDist(n,j,cj)<=32)||(circDist(n,i,cj)<=32&&circDist(n,j,ci)<=32);
    if(bridge&&pairs.some(p=>near(p)&&p[4]&&p[3]<CLEAR-1.5))return bad('low bridge '+ci+'/'+cj); // the bridge must clear the whole width of the road below
    const up=!bridge||py[ci]>=py[cj]?ci:cj,lo=up===ci?cj:ci;
    crossings.push({ci:up,cj:lo,x:(T.px[ci]+T.px[cj])/2,z:(T.pz[ci]+T.pz[cj])/2,hwA:T.hw[up],hwB:T.hw[lo],bridge});
    pairs=pairs.filter(p=>!near(p));
  }
  return{ok:true,crossings,ledges};
}
const validLoop=(T,allowCross=true)=>analyzeLoop(T,allowCross).ok;
function shiftLoop(T,s){
  const rot=a=>{const b=new a.constructor(a.length);for(let i=0;i<a.length;i++)b[i]=a[(i+s)%a.length];return b};
  for(const k of['px','pz','py','tx','tz','nx','nz','hw','rail','el','er','seg','sf'])T[k]=rot(T[k]);return T;
}
// what a track needs beyond its recipe: a hand-made track's row in META, or what the generator gave a random one
const trackMeta=T=>T&&T.meta||(typeof trackId!=='undefined'&&trackId!=='random'&&META[trackId])||{};
// Procedural track: generates crossy figure-8 loops (lemniscate + harmonic variation) with rolling hills,
// usually a bridge where it crosses itself (sometimes a flat crossroads), often a hump to jump,
// and picks a straight starting stretch well clear of the crossing.
// About LOW_SHARE of the seeds give a low track instead: flat, at sea level on a solid quay (T.meta), with a level
// crossroads and land beside some of its bends and straights. The edges of both kinds follow the rule (ruleEdges).
const LOW_SHARE=.3;
function randomTrack(seed){
  for(let att=0;att<450;att++){
    const r=mulberry(seed*7919+att*104729+1),dir=r()<.5?1:-1,rot=r()*6.283,cr=Math.cos(rot),sr=Math.sin(rot);
    const rx=126+(r()-.5)*32,rz=102+(r()-.5)*28,asym=.8+r()*.4,K=14+Math.floor(r()*4);
    const p2=r()*6.283,a2=.05+r()*.12,cp=[];
    for(let k=0;k<K;k++){
      const th=(k/K)*6.283*dir,s=Math.sin(th),c=Math.cos(th),lobe=s>=0?asym:(2-asym),w=1+a2*Math.sin(2*th+p2);
      const lx=s*rx*lobe*w+(Math.abs(s)>.35?(r()-.5)*22:0),lz=s*c*rz*1.95*lobe*w+(Math.abs(s)>.35?(r()-.5)*18:0);
      const x=lx*cr-lz*sr,z=lx*sr+lz*cr;
      cp.push([x*WIDE,z*WIDE,WIDE*(Math.hypot(x,z)<36?8.2:(r()<.22?5.3+r()*1.3:6.8+r()*2.2)),0]);
    }
    let T=sampleLoop(cp);
    if(T.len<680*WIDE||T.len>1280*WIDE)continue;
    // heights come from their own random stream, so a seed keeps the same layout it had before tracks had hills
    const hr=mulberry(seed*104723+att*7+3),amp=hr()<.2?1.2+hr()*1.5:2.5+hr()*3.5,ph=hr()*6.283,b2=hr()*2.5,ph2=hr()*6.283;
    cp.forEach((p,k)=>{const th=k/K*6.283;p[4]=Math.round((amp*(.4+Math.sin(th+ph))+b2*Math.sin(2*th+ph2))*10)/10});
    const cross=crossPairs(T)[0];
    if(cross){
      const sa=T.seg[cross[0]],sb=T.seg[cross[1]],set=(k,v)=>cp[(k+K)%K][4]=v;
      if(hr()<.78){const top=Math.max(cp[sa][4],cp[sb][4])+5+hr()*4;set(sa-1,(cp[(sa-1+K)%K][4]+top)/2);set(sa,top);set(sa+1,top);set(sa+2,(cp[(sa+2)%K][4]+top)/2)} // bridge
      else{const m=(cp[sa][4]+cp[sb][4])/2;for(const k of[sa,sa+1,sb,sb+1])set(k,m)} // flat crossroads
    }
    const bend=new Float32Array(K);
    for(let i=0;i<T.n;i++)bend[T.seg[i]]+=turnOf(T,i,(i+1)%T.n);
    if(hr()<.65){ // a hump on the straightest stretch away from the crossing
      let hk=-1,hb=1e9;for(let k=0;k<K;k++){const far=!cross||[cross[0],cross[1]].every(c=>Math.min((k-T.seg[c]+K)%K,(T.seg[c]-k+K)%K)>1);
        if(far&&bend[k]+bend[(k+K-1)%K]<hb){hb=bend[k]+bend[(k+K-1)%K];hk=k}}
      if(hk>=0&&hb<1.3)cp[hk][5]=Math.round((2.2+hr()*1.2)*10)/10;
    }
    // edges and the low kind come from a third stream, so a seed keeps its layout and (when high) its hills
    const er=mulberry(seed*31337+att*13+5),low=er()<LOW_SHARE;
    if(low)cp.forEach(p=>{p[4]=0;p[5]=0});
    T=sampleLoop(cp);
    const info=analyzeLoop(T,true);if(!info.ok||!info.crossings.length)continue;
    // which way each stretch bends: above 0 it turns toward its right-hand edge (er), so the left (el) is the outside
    const turn=new Float32Array(K);
    for(let i=0;i<T.n;i++){const j=(i+1)%T.n;turn[T.seg[i]]+=T.tx[i]*T.tz[j]-T.tz[i]*T.tx[j]}
    // land needs room: no other stretch of road may run through the strip of ground beside this one
    const roomy=(k,s)=>{for(let i=0;i<T.n;i+=3){if(T.seg[i]!==k)continue;
      for(const o of[.5,1]){const x=T.px[i]+T.nx[i]*s*(T.hw[i]+VERGE*o),z=T.pz[i]+T.nz[i]*s*(T.hw[i]+VERGE*o);
        for(let j=0;j<T.n;j+=3)if(circDist(T.n,i,j)>30&&(x-T.px[j])**2+(z-T.pz[j])**2<(T.hw[j]+4)**2)return false}}return true};
    // The rule (ruleEdges) gives every track a rail everywhere but on the outside of its bends. A low track has land
    // in place of the drop on about half of its tight bends, and along a straight now and then, where there is room
    const edge=cp.map((p,k)=>{
      const u=er(),v=er(),out=turn[k]>0?0:1,e=[-1,-1]; // out: 0 when the left edge is the outside of the bend. -1: by the rule
      if(low){if(bend[k]>.95&&u<.5)e[out]=2;else if(bend[k]<.3&&u<.3)e[v<.5?0:1]=2}
      for(const s of[0,1])if(e[s]===2&&!roomy(k,s?1:-1))e[s]=-1;
      return e});
    cp.forEach((p,k)=>{const e=edge[k];p[3]=0;p[5]=p[5]||0;p[6]='-owl'[e[0]+1]+'-owl'[e[1]+1]});
    ruleEdges(T);
    if(low)T.meta={sea:-2.7,solid:true};
    let best=0,bv=1e9;const w=i=>((i%T.n)+T.n)%T.n; // start on a level straight stretch clear of the crossings
    for(let i=0;i<T.n;i+=5){
      if(info.crossings.some(cx=>circDist(T.n,i,cx.ci)<36||circDist(T.n,i,cx.cj)<36))continue;
      let v=Math.max(0,7.5-T.hw[i])*.2;for(let k=-14;k<34;k+=4)v+=turnOf(T,w(i+k),w(i+k+4))+Math.abs(T.py[w(i+k+4)]-T.py[w(i+k)])*.15;if(v<bv){bv=v;best=i}
    }
    T.seed=seed;T.shift=best;return shiftLoop(T,best);
  }
  return null;
}
