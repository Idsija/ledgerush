// Ledge Rush · Sound: engines, drift squeal, items, hits, landings, stings and a short music loop.
// Everything is made in the browser with WebAudio; there are no audio files.
// Most sounds come from watching the cars change from frame to frame (speed, items, falls, landings,
// the countdown), so a network guest hears the same things from the host's snapshots. A few one-off
// hits come through the shared effects (FX), which the host already passes on to guests.
// Who hears what: one screen is one listener. In classic every car is heard from the shared camera,
// panned by where it is on screen. In split-screen battle each view listens around its own car and is
// panned toward its side of the screen. This device's own players are mixed louder than CPU and remote cars.
const SOUND_MODES=['on','sfx','off'],SOUND_NAME={on:'Sound: on',sfx:'Sound: no music',off:'Sound: off'};
const AU={ctx:null,out:null,sfx:null,mus:null,noise:null,mode:store.get('lr2-sound','on'),counts:{},live:0,
  eng:[],engCars:null,prev:new Map(),st:'lobby',cd:0,beat:0,nextT:0,step:0,duck:1};
if(!SOUND_MODES.includes(AU.mode))AU.mode='on';
const midi=n=>440*Math.pow(2,(n-69)/12);

// ---------- set-up: browsers only start audio after a click or key press ----------
function audioUnlock(){
  if(AU.mode==='off')return;
  try{
    if(!AU.ctx){
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
      const ctx=AU.ctx=new AC();
      const comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(ctx.destination);
      AU.out=ctx.createGain();AU.out.connect(comp);
      AU.sfx=ctx.createGain();AU.sfx.gain.value=.9;AU.sfx.connect(AU.out);
      AU.mus=ctx.createGain();AU.mus.connect(AU.out);
      const len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
      AU.noise=buf;
      // a little room on everything but the music: a short tail made from the same noise, fading out, a touch different left and right
      {const n=ctx.sampleRate*REVERB.len|0,ir=ctx.createBuffer(2,n,ctx.sampleRate),cv=ctx.createConvolver(),send=ctx.createGain();
        for(let ch=0;ch<2;ch++){const o=ir.getChannelData(ch),off=ch*7919;for(let i=0;i<n;i++)o[i]=d[(i+off)%len]*Math.pow(1-i/n,REVERB.decay)}
        cv.buffer=ir;send.gain.value=REVERB.send;AU.sfx.connect(send);send.connect(cv);cv.connect(AU.out);AU.rev=send}
      soundMode(AU.mode);
    }
    if(AU.ctx.state==='suspended'&&!document.hidden)AU.ctx.resume();
  }catch(e){}
}
// iOS only lets sound start from the end of a tap (touchend or click), so listen for those too
for(const ev of['pointerdown','keydown','touchstart','touchend','click'])addEventListener(ev,audioUnlock,{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{const x=AU.ctx;if(!x)return;
  try{if(document.hidden)x.suspend();else if(AU.mode!=='off')x.resume()}catch(e){}});
function soundMode(m){
  AU.mode=m;store.set('lr2-sound',m);$('snd').textContent=SOUND_NAME[m];
  $('snd').setAttribute('aria-pressed',m==='off'?'true':'false');
  const x=AU.ctx;if(!x)return;
  AU.out.gain.setTargetAtTime(m==='off'?0:1.3,x.currentTime,.03);
  AU.mus.gain.setTargetAtTime(m==='on'?.55:0,x.currentTime,.05);
  try{if(m==='off')setTimeout(()=>{if(AU.mode==='off')x.suspend()},150);else x.resume()}catch(e){}
}
$('snd').onclick=e=>{soundMode(SOUND_MODES[(SOUND_MODES.indexOf(AU.mode)+1)%SOUND_MODES.length]);audioUnlock();e.currentTarget.blur()};
$('snd').textContent=SOUND_NAME[AU.mode];
const ready=()=>AU.ctx&&AU.ctx.state==='running'&&AU.mode!=='off';

// ---------- where a sound is heard from ----------
const H1={g:1,p:0},_v=new THREE.Vector3();
function hear(x,z,y){
  if(state==='lobby'||!cars.length)return H1;
  if(battle&&views.length){
    // as loud as the closest view has it, panned toward the views that hear it best
    let g=0,p=0,w=0;
    for(const v of views){
      const gg=v.over?.45:1/(1+Math.pow(Math.hypot(x-v.t.x,z-v.t.z)/42,2)),k=gg*gg*gg*gg;
      g=Math.max(g,gg);w+=k;p+=k*(views.length>1?((v.x||0)+(v.w||1)/2-.5)*1.3:0);
    }
    return{g,p:w?p/w:0};
  }
  _v.set(x,y===undefined?camT.y:y,z).project(camera);
  const e=Math.max(Math.abs(_v.x),Math.abs(_v.y)),g=_v.z>1?.3:e<1?1-.25*e:Math.max(.12,.75-(e-1)*.5);
  return{g,p:clamp(_v.x,-1,1)*.55};
}

// ---------- building blocks ----------
function sndCount(name){AU.counts[name]=(AU.counts[name]||0)+1}
// a panned gain at the given level; the voice cap keeps a pile-up from stacking dozens of sounds
function voice(h,vol,dur){
  if(AU.live>28)return null;
  const x=AU.ctx,g=x.createGain(),p=x.createStereoPanner?x.createStereoPanner():null;
  g.gain.value=0;
  if(p){p.pan.value=clamp(h.p,-1,1);g.connect(p);p.connect(AU.sfx)}else g.connect(AU.sfx);
  AU.live++;setTimeout(()=>{AU.live--;try{g.disconnect();if(p)p.disconnect()}catch(e){}},(dur+.2)*1000);
  g.lvl=vol*h.g;return g;
}
function env(g,t,a,dur,lvl){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(lvl,t+a);g.gain.exponentialRampToValueAtTime(.0005,t+dur)}
// a pitched blip: f0 to f1 over its length
function tone(h,{type='square',f0=440,f1=f0,dur=.15,vol=.2,a=.005,at=0,dest=null}={}){
  const x=AU.ctx,t=x.currentTime+at,g=dest||voice(h,vol,dur+at);if(!g)return;
  const o=x.createOscillator();o.type=type;o.frequency.setValueAtTime(f0,t);
  if(f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
  const e=x.createGain();env(e,t,a,dur,1);o.connect(e);e.connect(g);g.gain.setValueAtTime(g.lvl,t);
  o.start(t);o.stop(t+dur+.05);
}
// filtered noise: kind lowpass, highpass or bandpass, with the filter sweeping from f0 to f1
function hiss(h,{kind='lowpass',f0=1200,f1=f0,q=1,dur=.2,vol=.2,a=.004,at=0}={}){
  const x=AU.ctx,t=x.currentTime+at,g=voice(h,vol,dur+at);if(!g)return;
  const s=x.createBufferSource();s.buffer=AU.noise;
  const f=x.createBiquadFilter();f.type=kind;f.Q.value=q;f.frequency.setValueAtTime(f0,t);
  if(f1!==f0)f.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
  const e=x.createGain();env(e,t,a,dur,1);s.connect(f);f.connect(e);e.connect(g);g.gain.setValueAtTime(g.lvl,t);
  s.start(t,Math.random()*1.5);s.stop(t+dur+.05);
}

// ---------- the sound effects ----------
const SFX={
  pickup:h=>{[76,81,88].forEach((n,i)=>tone(h,{type:'triangle',f0:midi(n),dur:.12,vol:.16,at:i*.055}))},
  boost:(h,v)=>{hiss(h,{kind:'bandpass',f0:400,f1:3200,q:1.5,dur:.45+.2*v,vol:.3});tone(h,{type:'sawtooth',f0:110,f1:330,dur:.35,vol:.07})},
  hit:(h,v)=>{const k=clamp(v,0,1);hiss(h,{kind:'lowpass',f0:2600,f1:300,dur:.16,vol:.3*k+.1});tone(h,{type:'square',f0:180+Math.random()*60,f1:70,dur:.12,vol:.18*k+.05});
    tone(h,{type:'triangle',f0:1200+Math.random()*700,f1:900,dur:.09,vol:.05})},
  rat:h=>{hiss(h,{kind:'bandpass',f0:2400,f1:700,q:1.2,dur:.045,vol:.22});tone(h,{type:'square',f0:150,f1:60,dur:.035,vol:.1})}, // one Rattler round
  bonk:h=>{tone(h,{type:'sine',f0:300,f1:90,dur:.22,vol:.35});hiss(h,{f0:900,f1:200,dur:.12,vol:.18})},
  rail:(h,v)=>{hiss(h,{kind:'bandpass',f0:2200,f1:900,q:3,dur:.18,vol:clamp(v/30,.05,.22)});tone(h,{type:'square',f0:90,f1:60,dur:.08,vol:.1})},
  land:(h,v)=>{tone(h,{type:'sine',f0:120,f1:45,dur:.2,vol:clamp(v/35,.12,.5)});hiss(h,{f0:600,f1:120,dur:.12,vol:clamp(v/60,.05,.2)})},
  fall:h=>{tone(h,{type:'sine',f0:1100,f1:260,dur:.9,vol:.09,a:.05})},
  crash:h=>{hiss(h,{f0:1800,f1:120,dur:.55,vol:.5});tone(h,{type:'sine',f0:90,f1:35,dur:.45,vol:.55});tone(h,{type:'square',f0:160,f1:60,dur:.25,vol:.12,at:.04})},
  splash:h=>{hiss(h,{kind:'highpass',f0:500,f1:3000,dur:.55,vol:.4,a:.02});hiss(h,{f0:900,f1:200,dur:.35,vol:.25});
    for(let k=0;k<4;k++)tone(h,{type:'sine',f0:500+Math.random()*500,f1:1200+Math.random()*600,dur:.06,vol:.06,at:.12+k*.07})},
  out:h=>{[67,62,55].forEach((n,i)=>tone({g:h.g*.8,p:0},{type:'square',f0:midi(n),dur:.16,vol:.09,at:i*.12}))},
  mine:h=>{hiss(h,{f0:3000,f1:80,dur:.9,vol:.7,a:.002});tone(h,{type:'sine',f0:110,f1:30,dur:.7,vol:.7});tone(h,{type:'sawtooth',f0:220,f1:40,dur:.3,vol:.15})},
  splat:h=>{hiss(h,{f0:700,f1:150,dur:.25,vol:.35});tone(h,{type:'sine',f0:260,f1:80,dur:.2,vol:.25})},
  tink:(h,v)=>{tone(h,{type:'triangle',f0:2600+Math.random()*900,f1:1500,dur:.05,vol:.09*v});hiss(h,{kind:'highpass',f0:3000,dur:.04,vol:.08*v})},
  count:(h,v)=>{tone(H1,{type:'square',f0:v?midi(84):midi(72),dur:v?.5:.16,vol:v?.18:.15});if(v)tone(H1,{type:'square',f0:midi(91),dur:.5,vol:.07})},
  win:()=>{[72,76,79,84].forEach((n,i)=>{tone(H1,{type:'square',f0:midi(n),dur:i===3?.5:.14,vol:.12,at:i*.1});tone(H1,{type:'triangle',f0:midi(n-12),dur:i===3?.5:.14,vol:.14,at:i*.1})});AU.duck=.25},
  nobody:()=>{[64,63,62,61].forEach((n,i)=>tone(H1,{type:'sawtooth',f0:midi(n),f1:midi(n)*(i===3?.94:1),dur:i===3?.7:.25,vol:.08,at:i*.28}));AU.duck=.2},
  match:()=>{[[60,64,67],[65,69,72],[67,71,74],[72,76,79,84]].forEach((ch,i)=>ch.forEach(n=>{tone(H1,{type:'square',f0:midi(n),dur:i===3?1.1:.2,vol:.06,at:i*.2});tone(H1,{type:'triangle',f0:midi(n-12),dur:i===3?1.1:.2,vol:.06,at:i*.2})}));AU.duck=.15},
  // using an item: one sound for each
  use:{
    gun:h=>{tone(h,{type:'square',f0:520,f1:260,dur:.04,vol:.1});tone(h,{type:'square',f0:380,f1:200,dur:.04,vol:.1,at:.07})}, // the bolt; each round is 'rat'
    missile:h=>{hiss(h,{kind:'bandpass',f0:600,f1:2600,q:1.5,dur:.7,vol:.28,a:.02});tone(h,{type:'sawtooth',f0:90,f1:220,dur:.5,vol:.08})},
    mortar:h=>{tone(h,{type:'sine',f0:140,f1:40,dur:.3,vol:.5});hiss(h,{f0:1500,f1:200,dur:.25,vol:.28});tone(h,{type:'sine',f0:1400,f1:500,dur:1,vol:.04,at:.2})}, // one shell
    hook:h=>{hiss(h,{kind:'bandpass',f0:3000,f1:900,q:2,dur:.25,vol:.22});for(let k=0;k<5;k++)tone(h,{type:'square',f0:300+k*40,dur:.03,vol:.08,at:.1+k*.07})},
    scatter:h=>{tone(h,{type:'sine',f0:120,f1:35,dur:.35,vol:.6});hiss(h,{f0:3500,f1:300,dur:.3,vol:.5});hiss(h,{kind:'bandpass',f0:900,f1:200,q:.8,dur:.5,vol:.2,at:.04})},
    oil:h=>{for(let k=0;k<3;k++)tone(h,{type:'sine',f0:220-(k%3)*30,f1:90,dur:.14,vol:.2,at:k*.12});hiss(h,{f0:500,f1:120,dur:.45,vol:.16})}, // a stretch of the trail
    shield:h=>{[72,76,79,83].forEach((n,i)=>tone(h,{type:'sine',f0:midi(n),dur:.4,vol:.08,at:i*.04}));hiss(h,{kind:'highpass',f0:4000,dur:.4,vol:.06})},
    spring:h=>{tone(h,{type:'sine',f0:180,f1:900,dur:.3,vol:.25});tone(h,{type:'triangle',f0:360,f1:1500,dur:.25,vol:.08,at:.04})},
    mine:h=>{tone(h,{type:'sine',f0:140,f1:70,dur:.12,vol:.25});tone(h,{type:'square',f0:midi(88),dur:.05,vol:.08,at:MINE.arm})}, // a thunk, then a beep as it arms
    flame:h=>{hiss(h,{kind:'bandpass',f0:420,f1:900,q:.6,dur:.55,vol:.34,a:.08});hiss(h,{kind:'lowpass',f0:300,f1:200,dur:.55,vol:.3,a:.05});
      for(let k=0;k<3;k++)hiss(h,{kind:'highpass',f0:2500,dur:.03,vol:.1,at:.05+Math.random()*.4})}, // half a second of fire, played again while it burns
    drum:h=>{tone(h,{type:'sine',f0:180,f1:60,dur:.2,vol:.4});tone(h,{type:'triangle',f0:420,f1:300,dur:.08,vol:.12,at:.02});hiss(h,{f0:900,f1:300,dur:.15,vol:.15})}, // one barrel
    flash:h=>{tone(H1,{type:'sine',f0:900,f1:5200,dur:.28,vol:.07,a:.02});hiss(H1,{kind:'highpass',f0:2000,f1:6000,dur:.5,vol:.22,a:.005,at:.28});tone(H1,{type:'triangle',f0:midi(96),dur:.6,vol:.06,at:.28})},
    strike:h=>{tone(h,{type:'sine',f0:1900,f1:380,dur:STRIKE.T,vol:.13,a:.05});tone(h,{type:'sine',f0:1960,f1:400,dur:STRIKE.T,vol:.05,a:.05})}, // the whistle of the bomb coming down
    other:h=>{tone(h,{type:'triangle',f0:400,f1:800,dur:.15,vol:.15})}}};
// play a sound by name (an item use is 'use:<item>'): counted always, heard only once audio has started
function sfx(name,h=H1,v=1){
  sndCount(name);
  if(!ready())return;
  try{
    if(name.startsWith('use:')){const f=SFX.use[name.slice(4)];(f||SFX.use.other)(h,v);if(name==='use:boost')return}
    else SFX[name](h,v);
  }catch(e){}
}

// One-off hits the host passes on to guests: emit('snd',kind,x,z,strength). The FX effects that already
// travel the same way (sparks, rounds hitting, explosions, oil, eliminations) get their sound added here.
const SNDK=['bonk','rail'];
FX.snd=(k,x,z,v)=>{const n=SNDK[k|0];if(n)sfx(n,hear(x,z),v||1)};
for(const[name,snd]of[['sparks','hit'],['tink','tink'],['mine','mine'],['splat','splat'],['out','out']]){
  const f=FX[name];if(!f)continue;
  FX[name]=(...a)=>{f(...a);
    sfx(snd,name==='out'?H1:hear(a[0],a[1]),.7+Math.random()*.3)};
}

// ---------- engines and tyres: one running voice per car ----------
const ENG_PITCH={rally:1,dart:1.2,hauler:.75,slider:.92};
// What gives an engine a character of its own (ENGINE), and the room around every sound but the music (REVERB).
//   lump     how uneven each car's engine runs: a second, slower beat on top of the first, deeper for the big engines
//   detune   cents between the two tones of an engine, a little different for every seat, so two cars of a kind do not sound as one
//   crackle  lifting off at high revs pops in the exhaust: `pops` bangs (at the least and at the most) over `over` seconds, when a
//            car that was pulling within the last `after` seconds slows by more than `lift` m/s2 above `revs` of its top speed,
//            and not again within `every` seconds. `level` against the engine's own loudness.
const ENGINE={lump:{rally:.16,dart:.08,hauler:.3,slider:.22},detune:7,
  crackle:{pops:[3,6],over:.42,after:.5,lift:-6,revs:.55,every:1.6,level:1.5}};
const REVERB={send:.16,len:1.1,decay:2.6};
const audRnd=mulberry(4177); // chances that only shape a sound come from a stream of their own, so sound never changes a seeded round
function engineFor(c){
  const x=AU.ctx,t=x.currentTime,f=55*(ENG_PITCH[c.spec.id]||1);
  const a=x.createOscillator(),b=x.createOscillator(),lfo=x.createOscillator(),lfo2=x.createOscillator(),lg=x.createGain(),lg2=x.createGain(),am=x.createGain(),lp=x.createBiquadFilter(),g=x.createGain();
  a.type='sawtooth';b.type='square';lfo.type='sine';lfo2.type='sine';
  a.frequency.value=f;b.frequency.value=f/2;lfo.frequency.value=f/3;lfo2.frequency.value=f/4;
  b.detune.value=(c.slot-1.5)*ENGINE.detune;
  lp.type='lowpass';lp.frequency.value=500;lp.Q.value=2;
  lg.gain.value=.35;lg2.gain.value=ENGINE.lump[c.spec.id]||.15;am.gain.value=.65;g.gain.value=0;
  lfo.connect(lg);lg.connect(am.gain);lfo2.connect(lg2);lg2.connect(am.gain);a.connect(lp);b.connect(lp);lp.connect(am);am.connect(g);
  // tyre squeal: looped noise through a narrow band
  const n=x.createBufferSource(),bp=x.createBiquadFilter(),ng=x.createGain();
  n.buffer=AU.noise;n.loop=true;bp.type='bandpass';bp.frequency.value=1500+c.slot*120;bp.Q.value=9;ng.gain.value=0;
  n.connect(bp);bp.connect(ng);
  const p=x.createStereoPanner?x.createStereoPanner():null,dest=p||AU.sfx;
  g.connect(dest);ng.connect(dest);if(p)p.connect(AU.sfx);
  for(const o of[a,b,lfo,lfo2,n])o.start(t);
  return{c,f,a,b,lfo,lfo2,lp,g,ng,p,dest,vf:c.vf||0,acc:0,hot:-9,pop:-9,stop(){try{for(const o of[a,b,lfo,lfo2,n])o.stop();g.disconnect();ng.disconnect();if(p)p.disconnect()}catch(e){}}};
}
// the pops of an engine on the overrun: a few short bangs of noise from that car's place in the picture
function crackle(e,lvl){
  sndCount('crackle');
  const x=AU.ctx,t=x.currentTime,C=ENGINE.crackle,n=C.pops[0]+Math.floor(audRnd()*(C.pops[1]-C.pops[0]+1));
  for(let k=0;k<n;k++){
    const at=t+.02+audRnd()*C.over,src=x.createBufferSource(),bp=x.createBiquadFilter(),g=x.createGain(),v=lvl*(.5+audRnd()*.5);
    src.buffer=AU.noise;bp.type='bandpass';bp.frequency.value=(500+audRnd()*900)*(e.f/55);bp.Q.value=1.4;
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+.003);g.gain.exponentialRampToValueAtTime(.0001,at+.05+audRnd()*.05);
    src.connect(bp);bp.connect(g);g.connect(e.dest);src.start(at,audRnd()*1.8,.14);
  }
}
function engines(dt=0){
  if(AU.engCars!==cars){for(const e of AU.eng)e.stop();AU.eng=[];AU.engCars=cars;
    if(AU.ctx)AU.eng=cars.map(engineFor)}
  const x=AU.ctx,t=x.currentTime,run=state!=='lobby'&&state!=='cuptable'&&!(state==='matchover'&&!winnerShot());
  const mineN=cars.filter(c=>c.mine).length,C=ENGINE.crackle;
  for(const e of AU.eng){const c=e.c;
    const on=run&&c.alive&&!c.crashed&&c.mesh.root.visible,h=on?hear(c.x,c.z,c.y):H1;
    const sp=Math.hypot(c.vx,c.vz)/c.spec.maxV+(c.wind||0)*.5,air=c.y-c.gy>.3||c.falling,boost=boosted(c); // wind: revving on the grid
    const r=clamp(sp,0,1.4),fr=e.f*(1+r*2.1+(air?.35:0)+(boost?.25:0));
    e.a.frequency.setTargetAtTime(fr,t,.06);e.b.frequency.setTargetAtTime(fr/2,t,.06);e.lfo.frequency.setTargetAtTime(fr/3,t,.06);e.lfo2.frequency.setTargetAtTime(fr/4,t,.06);
    e.lp.frequency.setTargetAtTime(350+r*1500+(boost?900:0),t,.08);
    // this device's players are the ones you listen to; others sit lower in the mix
    const loud=on?(c.mine?.085/Math.sqrt(Math.max(1,mineN)):.03)*(c.falling?.5:1)*h.g:0,lvl=loud*(.55+.45*Math.min(1,r*1.5));
    e.g.gain.setTargetAtTime(lvl,t,.05);
    // lifting off: the car was pulling a moment ago and now slows, high in its revs
    if(dt>0){e.acc+=(clamp(((c.vf||0)-e.vf)/dt,-90,90)-e.acc)*Math.min(1,dt*10);e.vf=c.vf||0;e.clock=(e.clock||0)+dt;
      if(e.acc>5)e.hot=e.clock;
      if(on&&state==='race'&&!air&&e.acc<C.lift&&e.clock-e.hot<C.after&&r>C.revs&&e.clock-e.pop>C.every){e.pop=e.clock;crackle(e,loud*C.level)}}
    const slide=on&&!air&&c.overRoad!==false?clamp(((c.slip||0)-5)/12,0,1)+(c.slickT>0?.4:0):0;
    e.ng.gain.setTargetAtTime(Math.min(1,slide)*(c.mine?.07:.035)*h.g,t,.04);
    if(e.p)e.p.pan.setTargetAtTime(clamp(h.p,-1,1),t,.05);
  }
}

// ---------- watching the game: one call per drawn frame ----------
// rain: a soft hiss of looped noise while it rains, a little quieter in the lobby
function rainSound(){
  const x=AU.ctx,on=!!TH.rain;
  if(on&&!AU.rain){const n=x.createBufferSource(),lp=x.createBiquadFilter(),hp=x.createBiquadFilter(),g=x.createGain();
    n.buffer=AU.noise;n.loop=true;lp.type='lowpass';lp.frequency.value=5200;hp.type='highpass';hp.frequency.value=700;g.gain.value=0;
    n.connect(hp);hp.connect(lp);lp.connect(g);g.connect(AU.sfx);n.start();AU.rain={n,g}}
  if(AU.rain){AU.rain.g.gain.setTargetAtTime(on?(state==='lobby'?.035:.06):0,x.currentTime,.4);
    if(!on&&AU.rain.g.gain.value<.002){try{AU.rain.n.stop()}catch(e){}AU.rain.g.disconnect();AU.rain=null}}
}
function audioTick(dt){
  if(ready())rainSound();else if(AU.rain&&AU.mode==='off'){try{AU.rain.n.stop()}catch(e){}AU.rain=null}
  if(ready())engines(dt);else if(AU.eng.length&&AU.mode==='off'){for(const e of AU.eng)e.stop();AU.eng=[];AU.engCars=null}
  // the countdown, GO, and the end of a round or match
  const st=state;
  if(st==='countdown'){const n=Math.ceil(timer);if(AU.st!=='countdown'||n!==AU.cd){if(n>0&&n<=3)sfx('count',H1,0);AU.cd=n}}
  else if(st==='race'&&AU.st==='countdown')sfx('count',H1,1);
  if(st==='roundover'&&AU.st==='race'){const w=roundWinner||(cars.filter(c=>c.alive).length===1);sfx(w?'win':'nobody')}
  if((st==='matchover'||st==='podium')&&AU.st!==st&&AU.st!=='lobby')sfx('match');
  AU.st=st;
  // each car: what changed since the last frame
  for(const c of cars){let p=AU.prev.get(c);
    const air=!c.falling&&c.y-c.gy>.25;
    if(!p||p.cars!==cars){p={cars,item:c.item,ammo:c.ammo||0,fireAt:-9,boost:boosted(c),falling:c.falling,crashed:c.crashed,air,vy:0,alive:c.alive};AU.prev.set(c,p);continue}
    const h=()=>hear(c.x,c.z,c.y),racing=state==='race'||state==='roundover';
    if(racing&&c.alive){
      if(c.item&&!p.item)sfx('pickup',c.mine?{g:1,p:h().p}:h());
      else if(p.item&&state==='race'){ // a shot is ammo going down, or the item gone from the hands (ammo -1: thrown away unused)
        const am=c.ammo||0,shot=c.item?c.item===p.item&&am<p.ammo-1e-6:am>=0,now=performance.now()/1000;
        if(shot){if(p.item==='gun')sfx('rat',h());
          else if(p.item==='flame'||p.item==='oil'){if(now-p.fireAt>.45){p.fireAt=now;sfx('use:'+p.item,h())}} // a stream: one sound per stretch of it
          else sfx('use:'+p.item,h())}}
      if(boosted(c)&&!p.boost)sfx('boost',h(),c.mine?1:.6);
      if(c.falling&&!p.falling)sfx('fall',h());
      if(p.falling&&!c.falling&&!c.crashed&&!(c.springT>0))sfx('land',h(),20);
    }
    if(c.crashed&&!p.crashed&&state!=='lobby')sfx(groundAt(c.x,c.z).water?'splash':'crash',h());
    if(air)p.vy=Math.min(p.vy,c.vy);
    else{if(p.air&&p.vy<-8&&!c.falling)sfx('land',h(),-p.vy);p.vy=0}
    p.item=c.item;p.ammo=c.ammo||0;p.boost=boosted(c);p.falling=c.falling;p.crashed=c.crashed;p.air=air;p.alive=c.alive;
  }
  if(AU.prev.size>12)for(const k of AU.prev.keys())if(!cars.includes(k))AU.prev.delete(k);
  music();
}

// ---------- music: a four-bar loop, scheduled a little ahead ----------
// Am F C G. The lobby gets bass, chords and hats; a race adds the kick, snare and the lead.
const CHORDS=[[57,60,64],[53,57,60],[55,60,64],[55,59,62]],ROOTS=[45,41,48,43];
const LEAD=[[76,0,0,81,0,79,76,0,74,0,76,0,0,0,72,0],[69,0,72,0,74,0,72,69,0,0,67,0,69,0,0,0],
            [72,0,0,76,0,79,0,76,74,0,72,0,74,0,76,0],[79,0,78,0,74,0,71,0,74,0,0,76,0,74,0,0]];
const BPM=126,S16=60/BPM/4;
function music(){
  if(!ready()||AU.mode!=='on'){AU.nextT=0;return}
  const x=AU.ctx,now=x.currentTime;
  AU.duck=Math.min(1,AU.duck+.012);
  AU.mus.gain.setTargetAtTime(.55*AU.duck,now,.08);
  if(AU.nextT<now)AU.nextT=now+.05;
  const full=state==='race'||state==='roundover'||state==='countdown';
  while(AU.nextT<now+.25){
    const t=AU.nextT,s=AU.step%16,bar=Math.floor(AU.step/16)%4;
    note('triangle',midi(ROOTS[bar]+(s%4===2?12:0)),t,S16*1.6,s%2?.10:.16);
    if(s%4===2)for(const n of CHORDS[bar])note('sawtooth',midi(n),t,S16*1.2,.025,1400);
    if(s%2)drum('hat',t,full?.05:.035);
    if(full){
      if(s%4===0)drum('kick',t,.35);
      if(s===4||s===12)drum('snare',t,.16);
      const l=LEAD[bar][s];if(l&&state!=='countdown')note('square',midi(l),t,S16*1.8,.035);
    }
    AU.nextT+=S16;AU.step=(AU.step+1)%64;
  }
}
function note(type,f,t,dur,vol,cut){
  const x=AU.ctx,o=x.createOscillator(),g=x.createGain();o.type=type;o.frequency.value=f;
  let src=o;if(cut){const lp=x.createBiquadFilter();lp.type='lowpass';lp.frequency.value=cut;o.connect(lp);src=lp}
  env(g,t,.005,dur,vol);src.connect(g);g.connect(AU.mus);o.start(t);o.stop(t+dur+.05);
}
function drum(kind,t,vol){
  const x=AU.ctx,g=x.createGain();g.connect(AU.mus);
  if(kind==='kick'){const o=x.createOscillator();o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);
    env(g,t,.002,.2,vol);o.connect(g);o.start(t);o.stop(t+.25);return}
  const s=x.createBufferSource(),f=x.createBiquadFilter();s.buffer=AU.noise;
  f.type=kind==='hat'?'highpass':'bandpass';f.frequency.value=kind==='hat'?7000:1800;f.Q.value=kind==='hat'?.7:1.2;
  env(g,t,.001,kind==='hat'?.04:.14,vol);s.connect(f);f.connect(g);s.start(t,Math.random());s.stop(t+.2);
}

window.__audio={get counts(){return AU.counts},tick:audioTick,unlock:audioUnlock,get mode(){return AU.mode},setMode:soundMode,get ctx(){return AU.ctx},get voices(){return AU.eng.length},hear};
