// Ledge Rush · Time trial: one driver alone on the track, no power-ups, a lap timer with splits, and a see-through
// ghost car that replays the best lap on this track in this car.
// ================= time trial =================
// Ghosts are kept on this device in localStorage 'lr2-ghosts', one per track and car type:
//   {t: lap ms, sp: [split ms, ...], at: when, d: [x, y, z, heading, ...] every GHOST_DT seconds, in tenths (heading in hundredths)}
// A random track keeps its ghost under its track number; only the GHOST_RANDOM most recent random tracks keep theirs.
// A trial lap is a normal lap, so it feeds the fastest-lap record of its track (random tracks: ranked by pace).
// Time trial is for one device only: it is left out of the mode choice during network play.
const GHOST_DT=.1,GHOST_RANDOM=8,SPLITS=3,GHOST_MAX=4*Math.round(240/GHOST_DT); // samples for at most a four-minute lap
const GOOD='#2fae4a',BAD='#e23b2e';
let trial=false,ghost=null,ghostCar=null;
const ghostKey=car=>(trackId==='random'?'random#'+trackSeed:trackId)+'|'+car;
function ghostsAll(){const g=store.get('lr2-ghosts',{});return g&&typeof g==='object'&&!Array.isArray(g)?g:{}}
function ghostGet(car){const g=ghostsAll()[ghostKey(car)];return g&&Array.isArray(g.d)&&g.d.length>=8&&g.t>0?g:null}
function ghostSave(car,g){
  const all=ghostsAll();all[ghostKey(car)]=g;
  // random tracks: keep the ghosts of the most recently driven few only
  const seen=[];for(const k of Object.keys(all).filter(k=>k.startsWith('random#')).sort((a,b)=>(all[b].at||0)-(all[a].at||0))){
    const s=k.slice(7,k.indexOf('|'));if(!seen.includes(s)){if(seen.length>=GHOST_RANDOM){delete all[k];continue}seen.push(s)}}
  store.set('lr2-ghosts',all);
}
const fmtLap=ms=>{const s=Math.max(0,ms)/1000,m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(2).padStart(5,'0')};
const fmtGap=ms=>(ms<0?'−':'+')+(Math.abs(ms)/1000).toFixed(2);
// the see-through car that replays the best lap; built once per trial in the car's own shape and colour
function trialSetup(){
  trialClear();
  const c=cars[0];if(!c)return;
  ghost=ghostGet(c.spec.id);
  const m=carMesh(c.spec.id,COLORS[c.slot]);ghostCar={mesh:m,slot:c.slot};
  setPhased(ghostCar,true);m.contact.visible=false;showSil(m,false);m.root.visible=false;
  c.tr={rec:[],split:0,sp:[],msgT:0,last:0,gap:null};
}
function trialClear(){
  if(ghostCar){scene.remove(ghostCar.mesh.root);disposeCar(ghostCar.mesh);ghostCar=null}
  ghost=null;
}
// back to the line, standing, with a fresh lap (after a crash, or when the player asks with the item key)
function trialReset(c,why){
  place(c,lastBase,0,0);runReset(c);
  Object.assign(c.tr,{rec:[],split:0,sp:[]});
  if(why)toast(why,'#f7f0df');
}
// once per step while the trial runs: record the lap for the ghost, call out the splits, put a crashed car back
function trialRules(){
  const c=cars[0];if(!c||!c.tr)return;const T=c.tr;
  if(T.msgT>0&&(T.msgT-=STEP)<=0){say('','');$('big').style.color=''}
  if(c.crashed){if(c.crashT>.85)trialReset(c,'Back to the line');return}
  const t=roundTime-c.lapAt;
  while(T.rec.length<GHOST_MAX&&T.rec.length<(Math.floor(t/GHOST_DT+1e-6)+1)*4)T.rec.push(Math.round(c.x*10),Math.round(c.y*10),Math.round(c.z*10),Math.round(wrapA(c.h)*100));
  const into=c.prog-(c.lapN-1)*N;
  if(T.split<SPLITS-1&&c.lapOk&&into>=N*(T.split+1)/SPLITS){
    const ms=t*1000,b=ghost&&Array.isArray(ghost.sp)?ghost.sp[T.split]:0;T.sp[T.split]=Math.round(ms);
    if(b){T.gap=ms-b;toast('Split '+(T.split+1)+'  '+fmtGap(T.gap),T.gap<0?GOOD:BAD)}
    T.split++;
  }
}
// a lap is done (called from runStats before the next lap starts); ok: it counts (no big shortcut, long enough)
function trialLap(c,ms,ok){
  const T=c.tr;if(!T)return;
  if(!ok){say('Lap not counted','A drop skipped too much of the lap');$('big').style.color=BAD}
  else{
    T.rec.push(Math.round(c.x*10),Math.round(c.y*10),Math.round(c.z*10),Math.round(wrapA(c.h)*100));
    const old=ghost?ghost.t:0,best=!old||ms<old;
    say(fmtLap(ms),old?(best?'New best lap · ':'')+fmtGap(ms-old):'Lap set. Now race your ghost.');
    $('big').style.color=best?GOOD:'';
    if(best&&T.rec.length<GHOST_MAX){ghost={t:Math.round(ms),sp:T.sp.slice(),at:Date.now(),d:T.rec};ghostSave(c.spec.id,ghost)}
    T.last=ms;T.gap=old?ms-old:null;
    if(c.mine){unlock(c,'trial');if(best&&old)unlock(c,'ghost');if(TRACKS[trackId]){SD.trials[trackId]=1;checkGoals(c);statsSave()}}
  }
  T.rec=[];T.split=0;T.sp=[];T.msgT=2.6;renderChips();
}
// every frame: move the ghost to where the best lap was at this point of the lap
function ghostSync(){
  if(!ghostCar)return;
  const c=cars[0],r=ghostCar.mesh.root,d=ghost&&ghost.d;
  const t=c&&trial&&(state==='race'||state==='countdown')?roundTime-c.lapAt:-1,f=t/GHOST_DT,k=Math.floor(f);
  if(!d||t<0||k>=d.length/4-1){r.visible=false;return}
  const a=k*4,b=a+4,u=f-k,L=(i,j)=>(d[i]+(d[j]-d[i])*u)/10;
  r.position.set(L(a,b),L(a+1,b+1),L(a+2,b+2));
  r.rotation.set(0,d[a+3]/100+wrapA(d[b+3]/100-d[a+3]/100)*u,0);
  r.visible=true;
}
// the chips in a trial: the car with the running lap time, then the best lap of this car on this track
function trialChips(){
  const c=cars[0];if(!c)return'';
  return`<div class="chip" style="--c:${CSS[c.slot]}"><div class="chip-in"><span class="num">0${c.slot+1}</span><img class="car" alt="${c.spec.name}" src="${carThumb(c.spec.id,c.slot)}">${shapeIcon(c.slot,12)}<div class="meta"><div class="head"><b>${NAMES[c.slot]}</b></div><span class="pts" id="tlap">0:00.00</span></div></div></div>`+
    `<div class="chip clock" title="Best lap in the ${c.spec.name} on this track"><span class="chip-in">${ghost?'Best '+fmtLap(ghost.t):'No lap yet'}</span></div>`+
    (c.tr&&c.tr.last?`<div class="chip clock ${c.tr.gap==null?'':c.tr.gap<0?'good':'low'}"><span class="chip-in">Last ${fmtLap(c.tr.last)}</span></div>`:'');
}
function trialHud(){
  const e=trial&&$('tlap'),c=cars[0];if(!e||!c)return;
  const s=fmtLap(state==='race'?(roundTime-c.lapAt)*1000:0);if(e.textContent!==s)e.textContent=s;
}
