// Ledge Rush · Grand Prix: a cup of three or four tracks, raced by people and CPU cars, locally or over the network.
// ================= grand prix =================
// Every track in a cup is GP_ROUNDS knockout rounds of classic (shared screen, too far behind the leader or off the road and you are out).
// Each round, a car scores one point for every car it outlasts: with four cars the last one on the road gets 3, the
// next 2, then 1 and 0. Cars that go out in the same moment share a place. The points add up over the whole cup;
// a points table shows between tracks and a podium at the end. Ties on points go to the car with more round wins.
const GP_ROUNDS=3;
const CUPS=[
  {id:'meadow',name:'Meadow cup',tracks:['classic','corkscrew','pretzel']},
  {id:'cliff', name:'Cliff cup', tracks:['ridge','leap','switchback']},
  {id:'random',name:'Random cup',tracks:['random','random','random','random']}];
let cupId=store.get('lr2-cup','meadow');if(!CUPS.some(k=>k.id===cupId))cupId='meadow';
let cupOn=false,cup=null,cupInfo=null,podium=null,podMesh=null;
const cupDef=()=>CUPS.find(k=>k.id===cupId)||CUPS[0];
const cupTrackNames=d=>d.tracks.map(t=>TRACKNAME[t]).join(' · ');
// host: start a cup, set up a track of it
function cupBegin(){cup={def:cupDef(),race:0,round:0};cupInfo=[0,cup.def.tracks.length,0];cupTrack(0)}
function cupTrack(k){
  const id=cup.def.tracks[k]||'classic';trackId=id;
  if(id==='random')for(let tries=0;tries<20;tries++){const s=1+Math.floor(Math.random()*99999),T=randomTrack(s);if(T){trackSeed=s;setTrack(T);return}}
  trackId=TRACKS[id]?id:'classic';trackSeed=0;setTrack(sampleLoop(TRACKS[trackId]));
}
function cupCars(){for(const c of cars){c.score=0;c.racePts=0;c.rWins=0}}
// a car went out of a round with `before` cars already out: it outlasted them
function cupAward(c,before){if(c.cupOut)return;c.cupOut=true;c.racePts+=before;c.score+=before}
const cupOrder=()=>cars.slice().sort((a,b)=>b.score-a.score||b.rWins-a.rWins||b.racePts-a.racePts||a.slot-b.slot);
// a round of the cup is over (host): next round, or the points table after the last round of a track
function cupRoundDone(){
  cup.round++;cupInfo=[cup.race,cup.def.tracks.length,Math.min(cup.round,GP_ROUNDS-1)];
  if(cup.round<GP_ROUNDS){const w=roundWinner;startRound(w&&!w.falling?w.idx:(leader?leader.safe:lastBase));return}
  for(const c of cars){c.vx=c.vz=c.vy=c.vf=c.vr=c.w=c.yr=c.load=0}
  const last=cup.race>=cup.def.tracks.length-1,order=cupOrder();
  if(last){cupPodium(order);statsMatchEnd(order[0]);state='podium'}else state='cuptable';
  say('','');$('big').style.color='';renderChips();
  cupShow(cupData(order,last));netCup();
}
function cupData(order,last){
  const n=cup.def.tracks.length;
  return{name:cup.def.name,race:cup.race,of:n,last,track:TRACKNAME[trackId]||'',next:last?'':TRACKNAME[cup.def.tracks[cup.race+1]]||'',
    rows:order.map(c=>[c.slot,c.racePts,c.score,SPECS.findIndex(S=>S.id===c.spec.id)])};
}
// host: on to the next track (Enter, Start or the button)
function cupNext(){
  if(state!=='cuptable'||net.role==='guest'||!cup)return;
  cup.race++;cup.round=0;cupInfo=[cup.race,cup.def.tracks.length,0];
  cupTrack(cup.race);for(const c of cars)c.racePts=0;
  cupHide();startRound(0);netStarted();
}
// the podium blocks: [offset along the road's normal (+ is on the left seen from the front), height] for 1st, 2nd, 3rd
const PODIUM=[[0,3.2],[4.7,2.3],[-4.7,1.5]];
// the end of the cup: the top three on a cardboard podium on the start line, the rest beside it
function cupPodium(order){
  const i=wrapI(lastBase),h=Math.atan2(TX[i],TZ[i]),y=PY[i];
  podium={x:PX[i],y,z:PZ[i],h,a:0};
  const spots=PODIUM;
  order.forEach((c,k)=>{
    const [o,up]=spots[k]||[(k-2.5)*5,0],back=k<3?0:-7;
    Object.assign(c,{x:PX[i]+NX[i]*o+TX[i]*back,z:PZ[i]+NZ[i]*o+TZ[i]*back,y:y+up,gy:y+up,h,idx:i,alive:true,falling:false,crashed:false,item:null,off:false,offT:0});
    resetLook(c);c.mesh.root.visible=true;
  });
  podiumMesh();
}
const podTex=n=>canvasTex(64,(g,S)=>{g.fillStyle='#e3c592';g.fillRect(0,0,S,S);g.fillStyle='#2b2622';g.font='800 44px '+FACE;g.textAlign='center';g.textBaseline='middle';g.fillText(String(n),S/2,S/2+3)});
let podMats=null;
function podiumMesh(){
  if(podMesh){scene.remove(podMesh);podMesh=null}
  if(!podium)return;
  if(!podMats)podMats=[1,2,3].map(n=>new THREE.MeshPhongMaterial({color:srgb(0xffffff),map:podTex(n),flatShading:true,shininess:0,specular:0}));
  const g=new THREE.Group(),side=lam(0xc98f55),tops=[lam(0xf2c230),lam(0xd6d3cc),lam(0xc9813f)];
  PODIUM.forEach(([o,hgt],k)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(4.4,hgt,4.4),[side,side,tops[k],side,podMats[k],side]);
    m.position.set(-o,hgt/2,0);m.castShadow=m.receiveShadow=true;g.add(m)}); // the normal points left of the heading
  g.position.set(podium.x,podium.y,podium.z);g.rotation.y=podium.h;scene.add(g);podMesh=g;
  camT.set(podium.x,podium.y,podium.z);
}
// the camera at the podium: a slow swing round the front of it
function podiumCamera(dt){
  podium.a+=dt*.3;const a=podium.h+Math.sin(podium.a)*.75,R=21;
  // aim a little to the left of it, so the podium sits right of the standings in the bottom-left corner
  const lx=podium.x-Math.cos(a)*4.5,ly=podium.y+1.6,lz=podium.z+Math.sin(a)*4.5,k=LENS.k; // farther back with a longer lens
  camera.position.set(lx+(Math.sin(a)*R+Math.cos(a)*4.5)*k,ly+6.9*k,lz+(Math.cos(a)*R-Math.sin(a)*4.5)*k);camera.lookAt(lx,ly,lz);
  camT.set(podium.x,podium.y,podium.z);
}
// ---------- the points table (host and guests) ----------
function cupShow(d){
  const guest=net.role==='guest',box=$('cup');if(!box||!d||!Array.isArray(d.rows))return;
  const first=d.rows[0];
  box.classList.toggle('final',!!d.last);
  $('cuphead').textContent=d.last?d.name+' · final standings':d.name+' · after '+d.track+' ('+(d.race+1)+' of '+d.of+')';
  $('cupwin').textContent=d.last&&first&&NAMES[first[0]]?NAMES[first[0]]+' wins the '+d.name+'!':'';
  $('cupwin').style.color=d.last&&first?CSS[first[0]]||'':'';
  $('cuprows').innerHTML=d.rows.map((r,k)=>{const S=SPECS[r[3]]||SPECS[0],s=r[0]|0;if(!NAMES[s])return'';
    return`<tr style="--c:${CSS[s]}"><td class="pl">${k+1}</td><td><img class="car" alt="${S.name}" src="${carThumb(S.id,s)}"></td><th>${NAMES[s]}</th><td class="c-track">+${r[1]|0}</td><td><b>${r[2]|0}</b></td></tr>`}).join('');
  $('cupgo').hidden=guest;$('cupgo').textContent=d.last?'Race this cup again':'Next: '+d.next;
  $('cupnote').textContent=guest?'The host goes on to the next track.':d.last?'Enter or Start races the cup again, Esc goes back to the lobby.':'Enter or Start goes on to '+d.next+'. Esc goes back to the lobby.';
  box.hidden=false;
}
function cupHide(){const b=$('cup');if(b)b.hidden=true}
function cupClear(){cupHide();cup=null;cupInfo=null;podium=null;if(podMesh){scene.remove(podMesh);podMesh=null}}
function netCup(){if(net.role!=='host'||!cup)return;const order=cupOrder(),d=cupData(order,state==='podium');
  netAll(()=>({t:'cup',mid:net.mid,d,pod:podium?[r2(podium.x),r2(podium.y),r2(podium.z),r3(podium.h)]:null}),true)}
// a guest gets the table (and at the end the podium spot) from the host
function netCupMsg(m){
  if(state==='lobby'||m.mid!==net.mid||!m.d||typeof m.d!=='object'||!Array.isArray(m.d.rows))return;
  const d={name:String(m.d.name||'').slice(0,30),race:m.d.race|0,of:m.d.of|0,last:!!m.d.last,track:String(m.d.track||'').slice(0,20),next:String(m.d.next||'').slice(0,20),
    rows:m.d.rows.slice(0,4).filter(r=>Array.isArray(r)&&r.length>=4&&r.every(Number.isFinite))};
  if(Array.isArray(m.pod)&&m.pod.length===4&&m.pod.every(Number.isFinite)){podium={x:m.pod[0],y:m.pod[1],z:m.pod[2],h:m.pod[3],a:0};podiumMesh()}
  cupShow(d);
}
$('cupgo').onclick=()=>{if(state==='cuptable')cupNext();else if(state==='podium')startMatch(true)};
$('cupquit').onclick=()=>{if(net.role==='guest')netLeave('You left the network game.');else toLobby()};
$('cupb').onclick=()=>{const k=CUPS.findIndex(c=>c.id===cupId);cupId=CUPS[(k+1)%CUPS.length].id;store.set('lr2-cup',cupId);renderSlots()};
