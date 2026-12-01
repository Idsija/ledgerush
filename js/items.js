// Ledge Rush · Weapons and gadgets: picking them up, using them, and everything they leave on the road or send through the air.
// ================= weapons =================
// Every item has a use and a counter. Grapple: reels you in toward the car ahead, only along the road. Rattler: a long
// machine-gun stream with a laser sight that turns red on a lock; dodge out of the beam. Seeker: locks on with its laser
// and homes in, but turns only so fast, so a late swerve makes it miss; it also blows up on the first car it touches,
// and rounds shoot it down. Mortar: three shells, each landing ring shows just before it lands. Mines (armed after a second,
// a red light) and the Oil slick trail: dropped behind, so drive round them or hop them. Scattergun: blasts out of both
// sides, so don't sit beside a car. Flamethrower, Barrel bomb and Flash: see js/arsenal.js. Shield blocks all of them.
// Knocked-out cars get an Airstrike (js/arsenal.js).
// in battle the nearest rival along the road; in classic the leader, or the nearest rival when you lead
function pickRival(c){
  const rivals=cars.filter(k=>k!==c&&k.alive&&!k.falling);if(!rivals.length)return null;
  const gap=p=>{const d=((p.idx-c.idx)%N+N)%N;return Math.min(d,N-d)};
  return battle?rivals.sort((p,q)=>(q.camping?1:0)-(p.camping?1:0)||gap(p)-gap(q))[0]:leader&&leader!==c&&leader.alive&&!leader.falling?leader:rivals.sort((p,q)=>Math.abs(p.prog-c.prog)-Math.abs(q.prog-c.prog))[0];
}
// the nearest rival in front of c, between lo and hi along its heading and inside a widening cone
function rivalAhead(c,lo,hi){
  const fx=Math.sin(c.h),fz=Math.cos(c.h);let best=null,bd=1e9;
  for(const o of cars){if(o===c||!o.alive||o.falling)continue;
    const dx=o.x-c.x,dz=o.z-c.z,al=dx*fx+dz*fz,lt=Math.abs(dx*fz-dz*fx);
    if(al>lo&&al<hi&&lt<5+al*.3&&Math.abs(o.y-c.y)<8&&al<bd){bd=al;best=o}}
  return best;
}
// what weapon last hit a car, and whose: a knock-out within KO.window seconds of it (before the car starts to fall,
// or first leaves the screen) counts as that weapon's, for the round-end call-out and for tools/kocheck.js
const KO={window:2.5};
// Weapon punch: pow scales every blast, round and Scattergun shot; up: how much of a blast's sideways push, times the
// weapon's own share (LIFT), kicks a car up; spread: each push and kick lands this much either side of its number, so
// no two hits are quite alike. edge: a car hit within edge.zone metres of a drop (no wall, no road below) is also
// pushed out toward it by edge.push times the hit.
// Two sets of numbers (WPNSET). race, for every mode but battle: a dead-on blast throws a car sideways at about a third
// of its top speed and as high as it always did, with no push toward a drop. That is half the old throw (the Mashed
// games throw a car less still), because a hit there should cost places, not end the round on the spot.
// arena, for battle, is the punch as it was: knocking a car off the road is the game there. Tuned with tools/kocheck.js.
const WPNSET={race:{pow:.65,push:0,up:1.07},arena:{pow:1.3,push:.5,up:.535}},wpnSet=()=>WPNSET[typeof battle!=='undefined'&&battle?'arena':'race'];
const WPN={get pow(){return wpnSet().pow},get up(){return wpnSet().up},edge:{zone:4.5,get push(){return wpnSet().push}},spread:.2};
// How a blast splits between throwing a car sideways and kicking it up, as in the Mashed games: a mine lifts most, then
// the barrel bomb, the Seeker and the Mortar; the Airstrike mostly shoves. With WPN.up a Seeker dead on throws a car
// about a car length and a half into the air.
const LIFT={mine:1.5,drum:1.33,missile:1.25,mortar:1,strike:.75};
function edgeShove(b,k){
  if(!WPN.edge.push||b.crate)return;const i=b.idx,lat=(b.x-PX[i])*NX[i]+(b.z-PZ[i])*NZ[i];
  if(CROSS[i]||barrierAt(i,lat)||extOf(i,lat)-Math.abs(lat)>WPN.edge.zone)return;
  const s=Math.sign(lat)||1,q=WPN.edge.push*k/Math.sqrt(b.m);b.vx+=NX[i]*s*q;b.vz+=NZ[i]*s*q;
}
function wpnHit(b,kind,owner){if(b.crate)return;b.wpnAt=roundTime;b.wpnK=kind;b.wpnBy=owner&&owner!==b?owner:null}
// the weapon that knocked c out, or null when it was driving (a fall, a shove or being left behind)
function koCause(c){
  const t0=c.fallAt!=null&&(c.falling||c.crashed)?c.fallAt:c.offAt!=null?c.offAt:roundTime;
  if(c.wpnK&&c.wpnAt<=t0+.05&&t0-c.wpnAt<KO.window)return c.wpnK;
  return c.blindAt!=null&&c.blindAt<=t0&&t0-c.blindAt<FLASH.T?'flash':null; // drove off while dazzled
}
const koBy=c=>koCause(c)==='flash'?c.blindBy:koCause(c)?c.wpnBy:null;
// an explosion at (x,y,z): every car and crate within R, on about that level and not shielded, is thrown away from it and up
function blast(x,y,z,R,pow,owner,kind){
  shake=Math.min(1,shake+.55*pow);emit('pop',x,z,R); // scenery in reach breaks too (js/scene.js)
  for(const b of cars.concat(crates))if(b.alive&&!b.falling&&!(b.shieldT>0)&&Math.abs(b.y-y)<4){
    const dx=b.x-x,dz=b.z-z,d=Math.hypot(dx,dz);if(d>=R)continue;
    const a=Math.random()*6.283,ux=d>.05?dx/d:Math.cos(a),uz=d>.05?dz/d:Math.sin(a),f=1-d/R,q=(9+14*f)*pow*WPN.pow,jit=()=>1+(Math.random()*2-1)*WPN.spread,p=q*jit()/Math.sqrt(b.m);
    b.vx+=ux*p;b.vz+=uz*p;edgeShove(b,q);
    if(b.y-b.gy<2){b.vy=Math.max(b.vy,q*(LIFT[kind]||1)*WPN.up*jit());b.y=Math.max(b.y,b.gy+.2)}
    b.w+=(Math.random()<.5?-1:1)*(4+Math.random()*3);b.knockT=Math.max(b.knockT,.55);
    bodyHit(b,x,z,12+14*f);wpnHit(b,kind||'mine',owner);
    if(owner&&b!==owner){b.hitBy=owner;b.hitAt=roundTime}
    rumble(b,.95,280);
  }
  for(const h of hazards)if(h.k===1&&!h.dead&&h.arm<=0&&Math.abs(h.y-y)<4&&Math.hypot(h.x-x,h.z-z)<R*.7)h.chain=.12; // mines nearby go off too
}
function detonateMine(h){
  if(h.dead)return;
  h.dead=true;scene.remove(h.mesh);emit('mine',h.x,h.z,MINE.R);blast(h.x,h.y,h.z,MINE.R,1,h.owner,'mine');
}
// The chances of each power-up from a pickup. race (classic and grand prix): the nine weapons of the Mashed games, each
// as likely as the next, and Ledge Rush's own Shield and Grapple, which rollPickup only lets through with Extras on.
// battle, and solo for a car alone, have their own tables.
const ROLL={
  race:  {gun:1,missile:1,mortar:1,scatter:1,flame:1,mine:1,oil:1,drum:1,flash:1,shield:1,hook:1},
  solo:  {hook:2,gun:3,mortar:2,shield:1,scatter:2}, // nothing that is left lying on the road: alone, it only catches the car that laid it
  battle:{gun:3,mine:2,scatter:3,mortar:2,missile:2,oil:2,hook:1,shield:2,flame:2,drum:2,flash:1}};
// What a pickup holds is settled when it appears, so you can see it and choose. The four of a row always differ.
// No Oil while a slick still lies on the road. The Shield and the Grapple are Ledge Rush's own: in classic and grand
// prix they only turn up with the Extras house rule on.
function rollPickup(p){
  const alone=cars.length<2&&cars.filter(k=>k.alive&&!k.falling).length<2,w=alone?ROLL.solo:battle?ROLL.battle:ROLL.race;
  const slick=hazards.some(h=>h.k===0&&!h.dead),plain=!battle&&!practice&&!alone&&!EXTRA.on;
  const out=k=>!ITEMS[k]||(k==='oil'&&slick)||(plain&&(k==='shield'||k==='hook'))||(p&&pickups.some(q=>q!==p&&q.row===p.row&&q.t<=0&&q.k===k));
  let tot=0;for(const k in w)if(!out(k))tot+=w[k];let r=Math.random()*tot;
  for(const k in w){if(out(k))continue;r-=w[k];if(r<=0)return k}return Object.keys(w).find(k=>!out(k))||'gun';
}
// give pickup p power-up k, with that power-up's badge
function setPickup(p,k){
  if(p.mesh&&p.k===k)return;const v=p.mesh?p.mesh.visible:true;p.k=k;
  if(p.mesh)scene.remove(p.mesh);p.mesh=pickupMesh(k);p.mesh.visible=v;p.mesh.position.set(p.x,p.y+1.6,p.z);
}
// Rattler: rounds in a pickup and seconds between two of them while the key is held; aim: how far (radians) a lock bends
// the stream toward its target; range: laser sight and lock
const GUN={rounds:50,every:.06,speed:125,life:.45,push:1.25,spin:.45,aim:.12,range:60},
  SCAT={range:18,cone:.72,pow:34,lift:13,shells:3,gap:.35,combo:2.5,mult:[1,1.4,2],aim:.8}, // Scattergun: a blast out of each side (cone: half-angle,
       // radians); lift: how high a light car flies. Three shells a pickup, one a press (gap: seconds between); the same car hit again
       // within `combo` seconds is thrown harder each time (mult)
  HOOK={reach:75,T:1.1,pull:70,drag:.35,max:1.3},                 // Grapple: how far it reaches (along the road), how long it pulls, how hard
  MIS={speed:64,turn:4.2,life:8,R:9,pow:1.3,range:120},          // Seeker missile; range: how far its laser sight locks on
  MOR={T:.7,pow:1.1,n:3,spread:2.5,walk:4,clear:3,direct:2.6,hit:1.7}, // Mortar: flight time, shells (one a press, fired when the key
       // is let go), aim scatter, metres each shell lands past the one before, and how far past the shooter's own blast reach a ring
       // must stay; a shell landing within `direct` of a car hits it with `hit` times the power
  MINE={n:2,arm:.75,r:3.4,R:7},                                  // Mines: how many (one a press), seconds before each is armed, how close
       // a car sets one off, and the radius of its blast
  OIL={n:10,step:1.3,r:2.5,life:70,hits:3};                      // Oil slick: n pools, one every `step` metres driven while the key is held;
       // a pool lies for `life` seconds or until `hits` cars have slid on it
// What a pickup holds: rounds, shells, mines, barrels, pools, or seconds of fire. Anything else is used up in one go.
const ammoOf=k=>k==='gun'?GUN.rounds:k==='scatter'?SCAT.shells:k==='mortar'?MOR.n:k==='mine'?MINE.n:k==='drum'?DRUM.n:k==='oil'?OIL.n:k==='flame'?FLAME.T:1;
// what the tag over a car says is left: a count, the share of the fire, or nothing for an item used in one go
const ammoText=c=>{const k=c.item,n=ammoOf(k);return!k||n===1?'':k==='flame'?Math.ceil(Math.max(0,c.ammo)/n*100)+'%':'×'+Math.max(0,Math.ceil(c.ammo-1e-6))};
// use up n of what the car holds; the item leaves its hands with the last of it
function spend(c,n){
  if(!c.used){c.used=true;sev(c,'item',ITEMKEYS.indexOf(c.item))}
  c.ammo-=n;if(c.ammo<=1e-6){c.item=null;c.ammo=0;c.trig=c.cock=false;renderChips()}
}
// The item key goes down. One a press: a mine, a barrel, a Scattergun shell, the Seeker, the Grapple, the Shield, the
// Flash. While it is held (heldItems): the Rattler, the Flamethrower, the Oil slick. The Mortar fires when it comes up.
function useItem(c){
  const it=c.item,fx=Math.sin(c.h),fz=Math.cos(c.h);if(!it)return;
  if(it==='missile'){ // follows the road to its target, then closes in: the car its laser has locked on, else the usual rival
    const t=lockOn(c,'missile')||pickRival(c);if(!t)return;
    const lead=c.spec.len+c.spec.rad+.8,x=c.x+fx*lead,z=c.z+fz*lead;
    missiles.push({id:++uid,x,y:c.gy+1.4,z,pos:c.idx,lat:(x-PX[c.idx])*NX[c.idx]+(z-PZ[c.idx])*NZ[c.idx],t,owner:c,life:MIS.life,arm:.4,h:c.h,mesh:missileMesh()});
    emit('burst',c.x-fx*2,c.z-fz*2,0x9aa3ad,8,8,.8);rumble(c,.35,120);spend(c,1);
  }else if(it==='gun'){if(!c.trig){c.trig=true;c.gunT=0;c.gunSd=Math.random()<.5?-1:1;rumble(c,.3,300)}}
  else if(it==='flame'){if(!c.trig){c.trig=true;rumble(c,.4,300);emit('burst',c.x-fx*3,c.z-fz*3,0xff8a1f,8,10,.8)}}
  else if(it==='oil'){if(!c.trig){c.trig=true;c.oilD=OIL.step}} // the first pool at once, then one every OIL.step metres
  else if(it==='mortar')c.cock=true; // the shell goes when the key comes up (releaseItem)
  else if(it==='hook'){fireHook(c);spend(c,1)}
  else if(it==='scatter'){{const g=roundTime-(c.scatAt??-9);if(g>=0&&g<SCAT.gap)return}fireScatter(c);c.scatAt=roundTime;spend(c,1)}
  else if(it==='shield'){c.shieldT=5;emit('ring',c.x,c.z,4,0x58c8ff);spend(c,1)}
  else if(it==='mine'){dropMine(c);spend(c,1)}
  else if(it==='drum'){throwBarrel(c);spend(c,1)}
  else{useArsenal(c,it);spend(c,1)} // the Flash (js/arsenal.js)
}
// the item key comes up: a cocked Mortar fires its next shell, and whatever was running while the key was held stops
function releaseItem(c){
  if(c.cock&&c.item==='mortar'){fireShell(c,MOR.n-Math.round(c.ammo));spend(c,1)}
  c.cock=c.trig=false;
}
// throw away what the car holds, unused (ammo -1 tells the sound and the other devices that it was not fired)
function dropItem(c){
  if(!c.item)return;
  emit('burst',c.x,c.z,parseInt(ITEMS[c.item].col.slice(1),16),5,6,.5);c.item=null;c.ammo=-1;c.trig=c.cock=false;renderChips();
}
// one step of a car's item and drop keys (js/round.js): presses and releases are read off the change since the last step
function itemInput(c,inp){
  const dn=!!inp.item,dr=!!inp.drop;
  if(dr&&!c.dropPrev)dropItem(c);
  c.dropPrev=dr;
  if(dn&&!c.itemPrev)useItem(c);else if(!dn&&c.itemPrev)releaseItem(c);
  c.itemPrev=dn;
}
// the items that run for as long as the key is held: a round every GUN.every, fire by the second, a pool every OIL.step metres
function heldItems(dt){
  for(const c of cars){
    if(!c.trig)continue;
    if(!c.item||!c.alive||c.falling||c.crashed){c.trig=false;continue}
    if(c.item==='gun'){c.gunT-=dt;while(c.item==='gun'&&c.gunT<=0){c.gunT+=GUN.every;fireRound(c);spend(c,1)}}
    else if(c.item==='flame'){c.flameT=.12;spend(c,dt)}
    else if(c.item==='oil'){c.oilD+=Math.hypot(c.vx,c.vz)*dt;while(c.item==='oil'&&c.oilD>=OIL.step){c.oilD-=OIL.step;dropOil(c);spend(c,1)}}
  }
}
// coyote ledge save (Assist): cancel the fall and arc back toward the road it slid off
function ledgeSave(c){
  c.springT=.38;c.falling=false;c.fallT=0;c.y=Math.max(c.y,c.gy+.35);c.vy=21;
  if(c.mesh.rig){c.mesh.rig.rotation.set(0,0,0);c.mesh.contact.visible=true}
  const sup=c.idx,dx=PX[sup]-c.x,dz=PZ[sup]-c.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d;
  const inward=c.vx*ux+c.vz*uz;
  if(inward<18){c.vx+=ux*(18-inward);c.vz+=uz*(18-inward)}
  emit('hop',c.x,c.z,.3);rumble(c,.55,180);c.dead=false;sev(c,'save');
}
// Assist, for new players who turn it on: near an open edge the car is eased back toward the middle of the road
// (outward sliding is damped and a gentle push brings it in), and sliding off anyway bounces it back once every
// ASSIST.save seconds. Not when a road below would catch the car (a drop shortcut, the road under a bridge), and not in time trial.
// out: in classic and grand prix the car may fall this many times as far behind the leader before it is out (outAt in js/round.js).
const ASSIST={save:5,zone:3,push:26,out:1.2};
function assistKeep(c,dt){
  if(!c.assist||trial||c.y-c.gy>1)return;
  const i=c.idx,lat=(c.x-PX[i])*NX[i]+(c.z-PZ[i])*NZ[i];if(barrierAt(i,lat))return;
  const room=extOf(i,lat)-Math.abs(lat);if(room>ASSIST.zone)return; // to the drop: at the road, or beyond the rough ground of a shore
  const s=Math.sign(lat),k=1-Math.max(0,room)/ASSIST.zone,out=(c.vx*NX[i]+c.vz*NZ[i])*s; // out > 0: sliding toward the edge
  const dv=(out>0?out*Math.min(1,dt*8*k):0)+ASSIST.push*k*dt;
  c.vx-=NX[i]*s*dv;c.vz-=NZ[i]*s*dv;
}
function assistSave(c){
  if(!c.assist||trial||c.crashed||c.fallT<.06||c.fallT>.25||roundTime<(c.assistT||0))return false;
  if(deckAt(c.x,c.z,FLOOR+1,c.y-1.2)>=0)return false;
  c.assistT=roundTime+ASSIST.save;ledgeSave(c);return true;
}
// Scattergun: a blast out of each side of the car at once, so it can hit two rivals, one either side. Every car, crate,
// mine and missile in a cone beside you is hit; a car is thrown straight out to the side, and a light car flies up.
// Car weight counts twice: a heavy car is pushed less and barely leaves the road, a light one is launched.
function fireScatter(c){
  const fx=Math.sin(c.h),fz=Math.cos(c.h),rx=-fz,rz=fx,cos=Math.cos(SCAT.cone);
  shake=Math.min(1,shake+.3);rumble(c,.6,160);
  const hitAny=new Set();
  for(const s of[-1,1]){
    // each side's blast swings up to SCAT.aim toward the nearest rival on that side, ahead or behind
    let ux=rx*s,uz=rz*s,ba=0,bd=1e9;
    for(const o of cars){if(o===c||!o.alive||o.falling||Math.abs(o.y-c.y)>3)continue;
      const dx=o.x-c.x,dz=o.z-c.z,d=Math.hypot(dx,dz);if(d>SCAT.range+3||d<.5||dx*ux+dz*uz<=0||d>=bd)continue;
      bd=d;ba=clamp(Math.atan2(dx*uz-dz*ux,dx*ux+dz*uz),-SCAT.aim,SCAT.aim)}
    if(ba){const ca=Math.cos(ba),sa=Math.sin(ba),nx=ux*ca+uz*sa,nz=-ux*sa+uz*ca;ux=nx;uz=nz}
    const mx=c.x+ux*c.spec.rad,mz=c.z+uz*c.spec.rad;
    for(let k=0;k<5;k++){const a=Math.atan2(ux,uz)+(k/4-.5)*SCAT.cone*1.4,d=4+(k%3)*3.5;emit('sparks',mx+Math.sin(a)*d,mz+Math.cos(a)*d)}
    emit('burst',mx+ux*3,mz+uz*3,0xffb13b,14,20,1);emit('ring',mx+ux*4,mz+uz*4,6,0xffd75e);
    const inCone=(x,z,y,r=0)=>{const dx=x-mx,dz=z-mz,d=Math.hypot(dx,dz);if(d>SCAT.range+r||Math.abs(y-c.y)>3)return null;
      const al=dx*ux+dz*uz;if(d>r+1.5&&al<d*cos)return null;return{d,al}};
    for(const b of cars.concat(crates)){
      if(b===c||hitAny.has(b)||!b.alive||b.falling)continue;const q=inCone(b.x,b.z,b.y,b.cr);if(!q)continue;
      hitAny.add(b);
      if(b.shieldT>0){emit('sparks',b.x,b.z);continue}
      // hit again by the same car soon after: thrown harder each time
      const n=b.scatBy===c&&roundTime>=b.scatAt&&roundTime-b.scatAt<SCAT.combo?Math.min(SCAT.mult.length-1,(b.scatK|0)+1):0;b.scatBy=c;b.scatAt=roundTime;b.scatK=n;
      const f=1-Math.min(1,q.d/(SCAT.range+b.cr)),p=(SCAT.pow*WPN.pow*(.35+.65*f))*SCAT.mult[n]/Math.sqrt(b.m);
      b.vx+=(ux+fx*.15)*p;b.vz+=(uz+fz*.15)*p; // out to the side, and a little along with you
      b.w+=s*(2+Math.random()*2);b.knockT=Math.max(b.knockT,.5);
      if(b.y-b.gy<1){b.vy=Math.max(b.vy,SCAT.lift*(.45+.55*f)*(n?1.3:1)/Math.pow(b.m,1.2));b.y=Math.max(b.y,b.gy+.1)}
      bodyHit(b,mx,mz,14+12*f);wpnHit(b,'scatter',c);edgeShove(b,SCAT.pow*WPN.pow*(.35+.65*f)*.4*SCAT.mult[n]);if(!b.crate){b.hitBy=c;b.hitAt=roundTime;rumble(b,.9,260)}
    }
    for(const h of hazards)if(h.k===1&&!h.dead&&h.arm<=0&&inCone(h.x,h.z,h.y))h.chain=.05;
    for(const p of missiles)if(!p.dead&&p.owner!==c&&inCone(p.x,p.z,p.y-1.4))missileHit(p,p.y-1.4);
  }
}
// Grapple: hooks the nearest car ahead along the road and reels you in toward it for a moment, dragging it back a little.
// It only reaches along the road (never across a gap to another part of the track), and lets go when you get close,
// either car leaves the road, or the target shields. With nobody to hook, the line flies out and drops.
function fireHook(c){
  const fx=Math.sin(c.h),fz=Math.cos(c.h);let best=null,bg=1e9;
  for(const o of cars){if(o===c||!o.alive||o.falling||Math.abs(o.y-c.y)>5)continue;
    const g=((o.idx-c.idx)%N+N)%N,along=g*SPACING,d=Math.hypot(o.x-c.x,o.z-c.z);
    if(g>0&&along<HOOK.reach&&d>4&&d>along*.8&&(o.x-c.x)*fx+(o.z-c.z)*fz>0&&g<bg){bg=g;best=o}}
  rumble(c,.4,120);
  if(!best){emit('cable',c.x,c.z,c.x+fx*18,c.z+fz*18);emit('tink',c.x+fx*18,c.z+fz*18);return}
  if(best.shieldT>0){emit('cable',c.x,c.z,best.x,best.z);emit('sparks',best.x,best.z);return}
  c.hookT=HOOK.T;c.hook=best;wpnHit(best,'hook',c);best.hitBy=c;best.hitAt=roundTime;
}
function updateHook(c,dt){
  const t=c.hook;
  if(!t||!t.alive||t.falling||c.falling||!c.alive||t.shieldT>0||Math.abs(t.y-c.y)>5){c.hookT=0;c.hook=null;return}
  const dx=t.x-c.x,dz=t.z-c.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d;
  if(d<4.5||(c.hookT-=dt)<=0){c.hookT=0;c.hook=null;return}
  const p=HOOK.pull*dt/Math.sqrt(c.m);c.vx+=ux*p;c.vz+=uz*p;
  const v=Math.hypot(c.vx,c.vz),vm=c.spec.maxV*HOOK.max;if(v>vm){c.vx*=vm/v;c.vz*=vm/v}
  const q=HOOK.pull*HOOK.drag*dt/Math.sqrt(t.m);t.vx-=ux*q;t.vz-=uz*q;t.hitBy=c;t.hitAt=roundTime;wpnHit(t,'hook',c);
  c.hookE=(c.hookE||0)+dt;if(c.hookE>.05){c.hookE=0;emit('cable',c.x,c.z,t.x,t.z)}
}
// one Rattler round from c's nose, from alternating barrels; with a lock, the stream bends a little toward the target
function fireRound(c){
  const fx=Math.sin(c.h),fz=Math.cos(c.h),rx=-fz,rz=fx,t=lockOn(c,'gun'),
    a=c.h+(t?clamp(wrapA(Math.atan2(t.x-c.x,t.z-c.z)-c.h),-GUN.aim,GUN.aim):0)+(Math.random()-.5)*.06,side=Math.round(c.ammo)%2?.55:-.55,lead=c.spec.len+c.spec.rad+.4;
  const x=c.x+fx*lead+rx*side,z=c.z+fz*lead+rz*side,sp=Math.max(0,c.vf||0)+GUN.speed;
  shots.push({id:++uid,x,y:c.gy+.9,z,vx:Math.sin(a)*sp,vz:Math.cos(a)*sp,lx:c.x,lz:c.z,sd:c.gunSd,idx:c.idx,life:GUN.life,owner:c,mesh:shotMesh()});
  puff(x,c.gy+.9,z,0xffd75e,fx*8,1,fz*8,.12,.35,0);
}
// how close point (x,z) comes to the middle line of car c, squared
function carDist2(c,x,z){const hx=Math.sin(c.h),hz=Math.cos(c.h),dx=x-c.x,dz=z-c.z,al=clamp(dx*hx+dz*hz,-c.spec.len,c.spec.len),ex=dx-hx*al,ez=dz-hz*al;return ex*ex+ez*ez}
function missileHit(p,y){p.dead=true;emit('mine',p.x,p.z);blast(p.x,y,p.z,MIS.R,MIS.pow,p.owner,'missile')}
function updateShot(s,dt){
  s.life-=dt;
  for(let sub=0;sub<2&&!s.dead;sub++){ // two checks a step, so a round never skips through a car
    s.x+=s.vx*dt/2;s.z+=s.vz*dt/2;
    s.idx=nearest(s.x,s.z,s.idx,20);
    let sup=s.idx,lat=(s.x-PX[sup])*NX[sup]+(s.z-PZ[sup])*NZ[sup];
    if(Math.abs(lat)>HW[sup]+.2||Math.abs(surfY(sup,s.x,s.z)+.9-s.y)>2.5){ // off this road, or this is another level: look for the deck it is over
      const alt=deckAt(s.x,s.z,s.y-3.5,s.y+.5);if(alt>=0){sup=alt;lat=(s.x-PX[alt])*NX[alt]+(s.z-PZ[alt])*NZ[alt]}else sup=-1}
    if(sup>=0&&Math.abs(lat)<=HW[sup]+.2){
      const top=surfY(sup,s.x,s.z)+.9;
      if(top>s.y+1.6){s.dead=true;emit('sparks',s.x,s.z);break} // into the side of a hill
      s.y=Math.max(top,s.y-8*dt/2); // climbs with the road, flies straight off a crest
      if(edgeOf(sup,lat)===1&&Math.abs(lat)>HW[sup]-.35){s.dead=true;emit('sparks',s.x,s.z);break}
    }else s.y-=8*dt/2;
    for(const c of cars){
      if(c===s.owner||!c.alive||c.falling||Math.abs(c.y+.6-s.y)>1.5||carDist2(c,s.x,s.z)>(c.cr+.45)**2)continue;
      s.dead=true;
      if(c.shieldT>0){emit('sparks',s.x,s.z);break}
      // a round mostly knocks a car sideways, away from the side it hit, and twists it: from behind that is the dangerous push
      // which side: where the car sits off the gun's line of fire (dead ahead, the side this burst picked), so one burst pushes one way
      const sp=Math.hypot(s.vx,s.vz)||1,ux=s.vx/sp,uz=s.vz/sp,k=GUN.push*WPN.pow/Math.sqrt(c.m),px=uz,pz=-ux,
        off=(c.x-s.lx)*px+(c.z-s.lz)*pz,sd=Math.abs(off)>.5?Math.sign(off):s.sd;
      c.vx+=(ux*.35+px*sd)*k;c.vz+=(uz*.35+pz*sd)*k;c.w+=sd*GUN.spin*(.7+Math.random()*.6)+(Math.random()-.5)*.5;c.knockT=Math.max(c.knockT,.3); // shoved and twisted: hard to steer under fire
      bodyHit(c,s.x,s.z,8);wpnHit(c,'gun',s.owner);edgeShove(c,GUN.push*WPN.pow);if(s.owner){c.hitBy=s.owner;c.hitAt=roundTime}
      rumble(c,.35,60);emit('tink',s.x,s.z);break;
    }
    if(s.dead)break;
    for(const b of crates)if(b.alive&&!b.falling&&Math.abs(b.y-s.y)<1.8&&Math.hypot(b.x-s.x,b.z-s.z)<b.cr+.3){
      const sp=Math.hypot(s.vx,s.vz)||1;b.vx+=s.vx/sp*6;b.vz+=s.vz/sp*6;b.w+=(Math.random()-.5)*4;s.dead=true;emit('tink',s.x,s.z);break}
    if(s.dead)break;
    for(const h of hazards)if(h.k===1&&!h.dead&&h.arm<=0&&Math.abs(h.y+.9-s.y)<2&&Math.hypot(s.x-h.x,s.z-h.z)<2){detonateMine(h);s.dead=true;break}
    if(s.dead)break;
    for(const p of missiles)if(!p.dead&&p.owner!==s.owner&&Math.abs(p.y-s.y)<2&&Math.hypot(s.x-p.x,s.z-p.z)<2){missileHit(p,p.y-1.4);s.dead=true;break}
  }
  if(s.life<=0)s.dead=true;
  if(s.dead){scene.remove(s.mesh);return}
  s.mesh.position.set(s.x,s.y,s.z);s.mesh.rotation.y=Math.atan2(s.vx,s.vz);
}
// Pickups stand in rows of four across the road, one row every `row` metres or so, each of the four a different item, so
// every car can have one and picks which. A car with empty hands takes the one it drives through (within `take`
// metres); a car that already holds something only knocks it: it hops. A taken pickup is back after `respawn` seconds.
// open, wall: how far in from an open edge, or from a wall or a land edge, the outer two stand. call: seconds the
// item's name shows where it was taken.
const GEM={take:2.6,respawn:20,row:300,open:2.5,wall:1.4,clear:14,bump:.35,call:1};
// where pickup p floats: it bobs, turns, and hops when a car that cannot take it runs into it
function pickupPose(p,dt){
  if(p.bumpT>0)p.bumpT-=dt;
  p.mesh.rotation.y+=dt*2.2;
  p.mesh.position.set(p.x,p.y+1.6+Math.sin(roundTime*3+p.i+p.n)*.25+(p.bumpT>0?Math.sin(Math.PI*(1-p.bumpT/GEM.bump))*.9:0),p.z);
}
function updateItems(dt){
  for(const p of pickups){
    if(p.t>0){p.t-=dt;if(p.t<=0)setPickup(p,rollPickup(p));p.mesh.visible=p.t<=0;continue} // back, with a new power-up
    p.mesh.visible=true;
    for(const c of cars){if(!c.alive||c.falling||c.y-p.y>2.8||c.y-p.y<-1.5)continue;
      const d=Math.hypot(c.x-p.x,c.z-p.z);if(d>=GEM.take)continue;
      if(c.item){if(!(p.bumpT>0))emit('bump',p.n);continue}
      if(pickups.some(q=>q!==p&&q.row===p.row&&q.t<=0&&Math.hypot(c.x-q.x,c.z-q.z)<d))continue; // between two: the nearer one
      giveItem(c,p.k);sev(c,'gem');p.t=GEM.respawn;p.mesh.visible=false;emit('got',p.x,p.z,ITEMKEYS.indexOf(p.k));
      emit('burst',p.x,p.z,parseInt(ITEMS[p.k].col.slice(1),16),8,9);rumble(c,.25,90);break}
    if(p.t<=0)pickupPose(p,dt);
  }
  for(const c of cars)if(c.hookT>0)updateHook(c,dt);
  updateArsenal(dt);
  heldItems(dt);
  for(const s of shots)updateShot(s,dt);
  shots=shots.filter(s=>!s.dead);
  for(const h of hazards){h.life-=dt;h.arm-=dt;
    if(h.k===0){ // oil slick
      for(const c of cars)if(c.alive&&!c.falling&&c.y-h.y<.6&&c.y-h.y>-1&&c.slickT<=0&&!(c.shieldT>0)&&(c!==h.owner||h.arm<=0)&&Math.hypot(c.x-h.x,c.z-h.z)<h.r+.9){
        c.slickT=1.6;c.w+=(Math.random()<.5?-1:1)*(3.5+Math.random()*2);h.hits++;rumble(c,.6,300);wpnHit(c,'oil',h.owner);
        if(h.owner!==c){c.hitBy=h.owner;c.hitAt=roundTime}
        emit('splat',c.x,c.z)}
      if(h.life<=0||h.hits>=OIL.hits){scene.remove(h.mesh);h.dead=true}
    }else if(h.k===1){ // mine
      if(h.chain>0&&(h.chain-=dt)<=0){detonateMine(h);continue}
      if(h.arm<=0){
        for(const c of cars)if(c.alive&&!c.falling&&Math.abs(c.y-h.y)<1.5&&Math.hypot(c.x-h.x,c.z-h.z)<h.r+.8){
          detonateMine(h);break}
      }
      if(!h.dead&&h.life<=0){scene.remove(h.mesh);h.dead=true;emit('burst',h.x,h.z,0x36312d,5,6,.4)}
    }
  }
  hazards=hazards.filter(h=>!h.dead);
  for(const m of mortars){ // a high arc to the ring, then a big blast
    m.t+=dt;const f=Math.min(1,m.t/m.T);
    m.x=m.sx+(m.tx-m.sx)*f;m.z=m.sz+(m.tz-m.sz)*f;m.y=m.sy+(m.ty-m.sy)*f+m.H*4*f*(1-f);
    m.mesh.position.set(m.x,m.y,m.z);
    if(Math.random()<dt*30)puff(m.x,m.y,m.z,0x8f8f86,0,.4,0,.35,.3,0);
    if(f>=1){m.dead=true;scene.remove(m.mesh);scene.remove(m.mark);emit('mine',m.tx,m.tz,MORTAR_R);
      // a direct hit: the car right under the shell takes the full force and is thrown high, which usually ends it
      let direct=false;
      for(const b of cars)if(b.alive&&!b.falling&&!(b.shieldT>0)&&Math.abs(b.y-m.ty)<3&&carDist2(b,m.tx,m.tz)<MOR.direct**2){
        direct=true;b.vy=Math.max(b.vy,22);b.y=Math.max(b.y,b.gy+.2);b.knockT=Math.max(b.knockT,.8);b.w+=(Math.random()<.5?-1:1)*6}
      blast(m.tx,m.ty,m.tz,MORTAR_R,MOR.pow*(direct?MOR.hit:1),m.owner,'mortar')}
  }
  mortars=mortars.filter(m=>!m.dead);
  for(const p of missiles){
    if(p.dead)continue;
    p.life-=dt;p.arm-=dt;const t=p.t;
    if(p.life<=0||!t.alive||t.falling){p.dead=true;emit('burst',p.x,p.z,0x9aa3ad,8,8);continue}
    let ds=((t.idx-p.pos)%N+N)%N;if(ds>N/2)ds-=N;
    const dx=t.x-p.x,dz=t.z-p.z,d=Math.hypot(dx,dz)||.001,sp=Math.max(MIS.speed,Math.hypot(t.vx,t.vz)+16);
    if(p.missed){p.x+=Math.sin(p.h)*sp*dt;p.z+=Math.cos(p.h)*sp*dt}
    else if(Math.abs(ds)<14||d<18){ // closing in: turns toward the target, but only so fast, so a late swerve can make it miss
      const turn=clamp(wrapA(Math.atan2(dx,dz)-p.h),-MIS.turn*dt,MIS.turn*dt);p.h+=turn;
      p.x+=Math.sin(p.h)*sp*dt;p.z+=Math.cos(p.h)*sp*dt;p.pos=t.idx;
      if(d>3.5&&(dx*Math.sin(p.h)+dz*Math.cos(p.h))<0){p.missed=true;p.life=Math.min(p.life,.7)} // gone past: it flies on and burns out
    }else{ // follow the road until the target is close
      p.pos=((p.pos+Math.sign(ds)*sp/SPACING*dt)%N+N)%N;p.lat*=1-2*dt;
      const i=Math.floor(p.pos),j=(i+1)%N,f=p.pos-i,nx=PX[i]+(PX[j]-PX[i])*f+NX[i]*p.lat,nz=PZ[i]+(PZ[j]-PZ[i])*f+NZ[i]*p.lat;
      p.h=Math.atan2(nx-p.x,nz-p.z);p.x=nx;p.z=nz;
    }
    p.y+=(t.y+1.4-p.y)*Math.min(1,dt*4);
    p.mesh.position.set(p.x,p.y,p.z);p.mesh.rotation.y=p.h;
    if(Math.random()<dt*45)puff(p.x-Math.sin(p.h)*1.4,p.y,p.z-Math.cos(p.h)*1.4,Math.random()<.4?0xff8a1f:0xb8bcc2,0,.5,0,.35,.3,0);
    for(const o of cars)if(o.alive&&!o.falling&&(o!==p.owner||p.arm<=0)&&Math.abs(o.y+1-p.y)<2&&carDist2(o,p.x,p.z)<(o.cr+.9)**2){missileHit(p,o.y);break}
  }
  for(const p of missiles)if(p.dead)scene.remove(p.mesh);
  missiles=missiles.filter(p=>!p.dead);
}
