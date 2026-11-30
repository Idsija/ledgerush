// Ledge Rush · Records, achievements and totals, saved through STATS_STORE.
// ================= records & achievements =================
// Kept per device in the browser (localStorage 'lr2-stats'). Each device keeps the records and achievements of its own
// players; in a network game the host passes every stat event on to the device the player sits at (FX.st).
// STATS_STORE is the only code that reads or writes the saved data, so a server can take over later:
// load() returns the saved object (or null), save(d) keeps it. d.log holds the last 50 finished matches as plain
// summaries, ready to be posted to a server one by one.
const STATS_STORE={load:()=>store.get('lr2-stats',null),save:d=>store.set('lr2-stats',d)};
const BOOKS=Object.assign(Object.fromEntries(Object.keys(TRACKS).map(k=>[k,TRACKNAME[k]+' track'])),{random:'Random tracks',all:'All tracks'});
// lap: only kept per track; pace: on random tracks a lap is ranked by time per metre, so short and long tracks compare fairly
const RECS=[
  {id:'fastLap', name:'Fastest lap',               fmt:'time', low:true, lap:true},
  {id:'slowLap', name:'Slowest lap',               fmt:'time', lap:true, noPractice:true},
  {id:'topSpeed',name:'Top speed',                 fmt:'speed'},
  {id:'air',     name:'Longest jump',              fmt:'sec'},
  {id:'drift',   name:'Longest drift',             fmt:'sec'},
  {id:'life',    name:'Longest on the road',       fmt:'time', noPractice:true},
  {id:'quickOut',name:'Quickest wipeout',          fmt:'sec',  low:true},
  {id:'mDeaths', name:'Most crashes in a match',   fmt:'n',    noPractice:true},
  {id:'mKos',    name:'Most knock-offs in a match',fmt:'n',    noPractice:true}];
const calm=()=>practice||trial; // no rivals and no eliminations: the match records and survival times do not count
const RECBY=Object.fromEntries(RECS.map(r=>[r.id,r]));
const ACHS=[
  {id:'lap1',     name:'Off the line',       does:'Finish a lap.'},
  {id:'lap100',   name:'Grand tourer',      does:'Finish 100 laps.',                       goal:100, of:d=>d.tot.laps},
  {id:'sunday',   name:'Sunday driver',      does:'Take more than 90 seconds over one lap.'},
  {id:'win',      name:'Winner\'s tape',     does:'Win a classic match.'},
  {id:'sweep',    name:'Clean sweep',        does:'Win a classic match with every rival on 0.'},
  {id:'bwin',     name:'Last car rolling',   does:'Win a battle.'},
  {id:'untouch',  name:'Untouchable',        does:'Win a '+LIVES+'-crash battle without crashing once.'},
  {id:'garage',   name:'Whole garage',       does:'Win a match with every car.',           goal:SPECS.length, of:d=>SPECS.filter(s=>d.carWins[s.id]).length},
  {id:'bully',    name:'Bulldozer',          does:'Knock 3 rivals off the road in one match.'},
  {id:'ko50',     name:'Demolition crew',    does:'Knock rivals off 50 times.',             goal:50, of:d=>d.tot.kos},
  {id:'pancake',  name:'Pancake',            does:'Crash onto the cardboard terrace.'},
  {id:'splash',   name:'Splashdown',         does:'Land in the river.'},
  {id:'offscreen',name:'Out of the picture', does:'Fall too far behind the leader.'},
  {id:'quick',    name:'That was quick',     does:'Fall off within 3 seconds of the start.'},
  {id:'dummy',    name:'Crash test dummy',   does:'Crash 100 times.',                       goal:100, of:d=>d.tot.deaths},
  {id:'survive',  name:'Survivor',           does:'Stay on the road for 60 seconds in one go (classic or battle).'},
  {id:'speed',    name:'Paper rocket',       does:'Hit 195 km/h.'},
  {id:'air',      name:'Frequent flyer',     does:'Stay in the air for 1 second.'},
  {id:'drift',    name:'Drift artist',       does:'Hold one drift for 3 seconds.'},
  {id:'save',     name:'Saved by Assist',does:'Slide off the road and get bounced back by Assist.'},
  {id:'toolbox',  name:'Full toolbox',       does:'Use every kind of weapon.',               goal:Object.keys(ITEMS).length, of:d=>Object.keys(ITEMS).filter(k=>d.used[k]).length},
  {id:'trip',     name:'Road trip',          does:'Drive 50 km.',                           goal:50, of:d=>Math.floor(d.tot.dist/1000)},
  {id:'explorer', name:'Explorer',           does:'Race on 10 different random tracks.',    goal:10, of:d=>d.seeds.length},
  {id:'modes',    name:'All-rounder',        does:'Play every mode.',                       goal:MODES.length, of:d=>MODES.filter(m=>d.modes[m]).length},
  {id:'trial',    name:'Against the clock',  does:'Set a lap in time trial.'},
  {id:'ghost',    name:'Faster than yourself',does:'Beat your own ghost in time trial.'},
  {id:'tour',     name:'Stopwatch collector',does:'Set a time trial lap on every hand-made track.', goal:Object.keys(TRACKS).length, of:d=>Object.keys(TRACKS).filter(k=>d.trials[k]).length},
  {id:'cup',      name:'Cup winner',         does:'Win a Grand Prix.'},
  {id:'podium',   name:'On the podium',      does:'Finish a four-car Grand Prix in the top three.'},
  {id:'giant',    name:'Giant killer',       does:'Win a Grand Prix against hard CPU drivers.'},
  {id:'cabinet',  name:'Trophy cabinet',     does:'Win every cup.',                         goal:CUPS.length, of:d=>CUPS.filter(k=>d.cups[k.id]).length},
  {id:'couch',    name:'Couch crowd',        does:'Play a match with 4 players on this device.'},
  {id:'far',      name:'Long distance',      does:'Play a network game.'}];
const ACHBY=Object.fromEntries(ACHS.map(a=>[a.id,a]));
// stat events; the index is what travels over the network
const EV=['lap','pancake','splash','offscreen','ko','item','gem','air','drift','speed','life','save','dist','time','roundWin','matchEnd'];
const EVI=Object.fromEntries(EV.map((e,i)=>[e,i]));
const TOT0={matches:0,wins:0,roundWins:0,laps:0,deaths:0,pancake:0,splash:0,offscreen:0,kos:0,items:0,gems:0,saves:0,dist:0,time:0,net:0};
function freshStats(){return{v:1,id:'p-'+Math.random().toString(36).slice(2,10),since:Date.now(),tot:Object.assign({},TOT0),used:{},carWins:{},modes:{},seeds:[],books:{},ach:{},trials:{},cups:{},log:[]}}
let SD=STATS_STORE.load();
if(!SD||SD.v!==1||typeof SD.tot!=='object')SD=freshStats();
for(const k of['used','carWins','modes','books','ach','trials','cups'])if(!SD[k]||typeof SD[k]!=='object')SD[k]={};
for(const k of['seeds','log'])if(!Array.isArray(SD[k]))SD[k]=[];
SD.tot=Object.assign({},TOT0,SD.tot);
// power-ups that were reworked into weapons count as the weapon that took their place, so Full toolbox progress carries over;
// keys of items that are gone stay in the saved data but no longer count toward anything
for(const[was,now]of[['ink','oil'],['plane','missile'],['eraser','gun'],['boost','hook'],['shock','scatter']])if(SD.used[was]&&ITEMS[now])SD.used[now]=1;
let saveT=0;
const statsSave=()=>{clearTimeout(saveT);saveT=setTimeout(()=>STATS_STORE.save(SD),400)};
addEventListener('pagehide',()=>STATS_STORE.save(SD));
const bookKey=()=>TRACKMODES.includes(trackId)?trackId:'classic';
const whoOf=c=>NAMES[c.slot]+' ('+ctl(c)+')';
const fmtTime=ms=>{const s=ms/1000,m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(1).padStart(4,'0')};
const fmtRec=(r,v)=>r.fmt==='time'?fmtTime(v):r.fmt==='sec'?(v/1000).toFixed(2)+' s':r.fmt==='speed'?Math.round(v/10*3.6)+' km/h':String(v);
// unlock notices: paper slips in the corner. They wait while a classic or grand prix round is on (rounds are short, and the
// slips would cover the road and the touch buttons), then come out at the end of the round, two at a time. In battle,
// practice and time trial they show at once, one at a time. A newer slip for the same record replaces the waiting one.
const noteQ=[];
function notice(kind,title,text,css){
  const key=kind+'|'+title.split(':')[0],old=noteQ.findIndex(n=>n.key===key);
  if(old>=0)noteQ.splice(old,1);
  noteQ.push({key,kind,title,text,css});noteTick();
}
function noteTick(){
  const box=$('notes');if(!box||!noteQ.length)return;
  const hold=(state==='race'||state==='countdown')&&!battle&&!practice&&!trial;
  if(hold)return;
  const most=state==='race'||state==='countdown'?1:2;
  if([...box.children].filter(e=>!e.classList.contains('bye')).length>=most)return;
  const n=noteQ.shift(),e=document.createElement('div');e.className='ncard';e.style.setProperty('--c',n.css||'var(--ink)');
  e.innerHTML=`<small>${n.kind}</small><b></b><span></span>`;e.children[1].textContent=n.title;e.children[2].textContent=n.text;
  box.appendChild(e);setTimeout(()=>{e.classList.add('bye');setTimeout(()=>{e.remove();noteTick()},450)},n.kind==='Achievement unlocked'?4200:3200);
}
setInterval(noteTick,300);
function unlock(c,id){
  if(SD.ach[id]||!ACHBY[id])return;
  SD.ach[id]={at:Date.now(),who:c?whoOf(c):''};statsSave();
  notice('Achievement unlocked',ACHBY[id].name,ACHBY[id].does+(c?' · '+NAMES[c.slot]:''),c?CSS[c.slot]:'');
}
function checkGoals(c){for(const a of ACHS)if(a.goal&&!SD.ach[a.id]&&a.of(SD)>=a.goal)unlock(c,a.id)}
// a new value for record id: kept if it beats the track's record (and, except for laps, the all-tracks record)
function record(c,id,v){
  const R=RECBY[id];if(!R||!(v>0)||(R.noPractice&&calm()))return;
  const len=curTrack?Math.round(curTrack.len):0,books=R.lap?[bookKey()]:[bookKey(),'all'];
  let told=null;
  for(const b of books){
    const B=SD.books[b]||(SD.books[b]={}),old=B[id];
    const pace=R.lap&&b==='random',sc=pace?v/len:v,osc=old?(pace?old.v/(old.len||1):old.v):null;
    if(old&&(R.low?sc>=osc:sc<=osc))continue;
    B[id]={v:Math.round(v),who:whoOf(c),car:c.spec.id,mode:gameMode,at:Date.now(),seed:b==='random'?trackSeed:0,len};
    if(old)told=b;
  }
  if(told){statsSave();notice('New record · '+BOOKS[told],R.name+': '+fmtRec(R,v),NAMES[c.slot]+' in the '+c.spec.name,CSS[c.slot])}
  else statsSave();
}
const freshMatch=()=>({deaths:0,kos:0,laps:0,best:0});
// one stat event for car c. On the host a player on another device gets it sent over; only this device's own players count here
function sev(c,type,v){
  if(!c||c.crate||c.bot)return;
  if(net.role==='host'&&isNet(c.src)){if(net.fxq.length<80)net.fxq.push(['st',c.slot,EVI[type],Math.round(v||0)]);return}
  if(c.mine)applyEv(c,type,Math.round(v||0));
}
function applyEv(c,type,v){
  const T=SD.tot,m=c.sm||(c.sm=freshMatch());
  switch(type){
    case'lap':T.laps++;m.laps++;if(!m.best||v<m.best)m.best=v;unlock(c,'lap1');if(v>=90000)unlock(c,'sunday');record(c,'fastLap',v);record(c,'slowLap',v);break;
    case'pancake':case'splash':case'offscreen':
      T.deaths++;T[type]++;m.deaths++;unlock(c,type);if(v<=3000)unlock(c,'quick');
      record(c,'quickOut',v);record(c,'life',v);if(v>=60000&&!calm())unlock(c,'survive');break;
    case'life':record(c,'life',v);if(v>=60000&&!calm())unlock(c,'survive');break;
    case'ko':T.kos++;m.kos++;if(m.kos>=3)unlock(c,'bully');break;
    case'item':{const k=ITEMKEYS[v];T.items++;if(k)SD.used[k]=1;break}
    case'gem':T.gems++;break;
    case'air':record(c,'air',v);if(v>=1000)unlock(c,'air');break;
    case'drift':record(c,'drift',v);if(v>=3000)unlock(c,'drift');break;
    case'speed':record(c,'topSpeed',v);if(v/10*3.6>=195)unlock(c,'speed');break;
    case'save':T.saves++;unlock(c,'save');break;
    case'dist':T.dist+=v;break;
    case'time':T.time+=v;break;
    case'roundWin':T.roundWins++;break;
    case'matchEnd':{ // v: 0 played, 1 won, 2 won classic without a rival scoring, 3 won a lives battle without a crash
      // grand prix: v = place + 10 * cars + 100 * (raced hard CPU drivers) + 1000 * cup number (see cupCode)
      const gp=gameMode==='cup',place=gp?v%10:0,won=gp?place===1:v>0;
      if(won){T.wins++;SD.carWins[c.spec.id]=(SD.carWins[c.spec.id]||0)+1}
      if(gp){
        if(won){unlock(c,'cup');const k=CUPS[Math.floor(v/1000)];if(k)SD.cups[k.id]=1;if(Math.floor(v/100)%10)unlock(c,'giant')}
        if(place&&place<=3&&Math.floor(v/10)%10>=4)unlock(c,'podium');
      }else if(won){unlock(c,battle?'bwin':'win');if(v===2)unlock(c,'sweep');if(v===3)unlock(c,'untouch')}
      record(c,'mDeaths',m.deaths);record(c,'mKos',m.kos);
      SD.log.push({at:Date.now(),mode:gameMode,win:battle?battleWin:gameMode==='cup'?cupId:tugWin(),track:bookKey(),seed:trackSeed,net:net.role||'',who:whoOf(c),car:c.spec.id,
        result:won?'won':gp?'place '+place:'lost',deaths:m.deaths,kos:m.kos,laps:m.laps,bestLap:m.best});
      if(SD.log.length>50)SD.log.splice(0,SD.log.length-50);
      c.sm=freshMatch();break}
  }
  checkGoals(c);statsSave();
}
// a new match: count it once per device and reset each local player's match tally
function statsMatch(){
  const mine=cars.filter(c=>c.mine&&!c.bot);
  for(const c of cars)c.sm=freshMatch();
  if(!mine.length)return;
  SD.tot.matches++;SD.modes[gameMode]=1;
  if(trackId==='random'&&trackSeed&&!SD.seeds.includes(trackSeed)){SD.seeds.push(trackSeed);if(SD.seeds.length>500)SD.seeds.shift()}
  if(net.role)SD.tot.net++;
  if(net.role)unlock(mine[0],'far');
  if(mine.length>=4)unlock(mine[0],'couch');
  checkGoals(mine[0]);statsSave();
}
// per-car counters while racing (host only): laps, speed peaks, jumps, drifts, distance
function runReset(c){Object.assign(c,{spawnAt:roundTime,lapN:Math.floor(c.prog/N)+1,lapAt:roundTime,lapOk:true,vPk:0,airT:0,drT:0,drGap:0,dead:false})}
function runStats(c,dt){
  if(c.bot)return;
  if(c.falling||c.crashed){c.airT=0;c.drT=0;return}
  const v=Math.hypot(c.vx,c.vz);
  c.distAcc=(c.distAcc||0)+v*dt;c.timeAcc=(c.timeAcc||0)+dt;
  if(c.prog>=c.lapN*N){const ok=c.lapOk&&roundTime-c.lapAt>3;if(ok)sev(c,'lap',(roundTime-c.lapAt)*1000);if(trial)trialLap(c,(roundTime-c.lapAt)*1000,ok);c.lapN=Math.floor(c.prog/N)+1;c.lapAt=roundTime;c.lapOk=true}
  if(v>c.vPk)c.vPk=v;else if(v<c.vPk-3){if(c.vPk>(c.vSent||0)+.5){c.vSent=c.vPk;sev(c,'speed',c.vPk*10)}c.vPk=v}
  if(c.y-c.gy>.05)c.airT+=dt;else{if(c.airT>.3)sev(c,'air',c.airT*1000);c.airT=0}
  if(c.slip>5&&c.vf>12&&c.slickT<=0&&c.y-c.gy<=.15){c.drT+=dt;c.drGap=.2}
  else if(c.drT>0&&(c.drGap-=dt)<=0){if(c.drT>.5)sev(c,'drift',c.drT*1000);c.drT=0}
}
// a car's run ended (it fell, or was left behind): one crash, plus a knock-off for whoever pushed it
function statsDeath(c,kind){
  if(c.crate||c.dead||state!=='race')return;
  c.dead=true;
  sev(c,kind,((c.fallAt!=null&&c.falling?c.fallAt:roundTime)-(c.spawnAt||0))*1000);
  const by=c.fellBy;if(by&&by!==c&&!by.crate&&kind!=='offscreen')sev(by,'ko');
}
// distance and time are sent in one go at the end of a round or match
function statsFlush(){
  for(const c of cars){
    if(c.distAcc>=1)sev(c,'dist',c.distAcc);if(c.timeAcc>0)sev(c,'time',c.timeAcc*1000);c.distAcc=c.timeAcc=0;
    if(c.vPk>(c.vSent||0)+.5){c.vSent=c.vPk;sev(c,'speed',c.vPk*10)}
  }
}
function statsRoundEnd(){for(const c of cars)if(c.alive&&!c.falling&&!c.dead)sev(c,'life',(roundTime-(c.spawnAt||0))*1000);statsFlush()}
// a grand prix result as one number, so it can travel to a guest device as a stat event (decoded in applyEv)
function cupCode(c,order){
  const hard=cpuLevel==='hard'&&cars.some(k=>k.bot);
  return order.indexOf(c)+1+10*Math.min(9,cars.length)+(hard?100:0)+1000*Math.max(0,CUPS.indexOf(cup?cup.def:null));
}
function statsMatchEnd(w){
  if(battle)statsRoundEnd(); // a classic match ends with its last round, which already counted
  if(cupOn){const order=cupOrder();for(const c of cars)sev(c,'matchEnd',cupCode(c,order));return}
  for(const c of cars){let r=0;
    if(c===w)r=!battle&&cars.every(k=>k===w||!k.points)?2:battle&&battleWin==='lives'&&!c.crashes?3:1;
    sev(c,'matchEnd',r)}
}
// ---------- the records screen ----------
let recTab='ach',recBook='classic',resetArm=0;
function renderRecs(){
  const got=ACHS.filter(a=>SD.ach[a.id]).length,T=SD.tot;
  for(const b of document.querySelectorAll('#rtabs button'))b.setAttribute('aria-selected',b.dataset.t===recTab);
  $('rtabs').querySelector('[data-t=ach]').textContent=`Achievements ${got}/${ACHS.length}`;
  const date=t=>new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  let h='';
  if(recTab==='ach'){
    h='<div class="achs">'+ACHS.map(a=>{const u=SD.ach[a.id],p=a.goal&&!u?Math.min(a.goal,a.of(SD)):0;
      return`<div class="ach${u?'':' locked'}"><b>${u?'★ ':''}${a.name}</b><span>${a.does}</span>`+
        (u?`<small>${u.who?u.who+' · ':''}${date(u.at)}</small>`:a.goal?`<i style="--p:${p/a.goal*100}%"></i><small>${p} of ${a.goal}</small>`:'')+'</div>'}).join('')+'</div>';
  }else if(recTab==='rec'){
    const B=SD.books[recBook]||{},list=RECS.filter(r=>!(r.lap&&recBook==='all'));
    h=`<div class="row tabs" id="rbooks">${Object.keys(BOOKS).map(k=>`<button class="mini" data-b="${k}" aria-selected="${k===recBook}">${BOOKS[k]}</button>`).join('')}</div>`+
      `<div class="scroll"><table><thead><tr><th>Record</th><th>Best</th><th>Who</th><th>Car</th><th>Mode</th><th>When</th></tr></thead><tbody>`+
      list.map(r=>{const e=B[r.id];if(!e)return`<tr><th>${r.name}</th><td colspan="5" class="dim">Not set yet</td></tr>`;
        const car=(SPECS.find(s=>s.id===e.car)||{}).name||'';
        return`<tr><th>${r.name}</th><td><b>${fmtRec(r,e.v)}</b>${r.lap&&recBook==='random'&&e.seed?` <span class="dim">track #${e.seed}</span>`:''}</td><td>${e.who}</td><td>${car}</td><td>${MODENAME[e.mode]||''}</td><td>${date(e.at)}</td></tr>`}).join('')+
      '</tbody></table></div>'+
      `<p class="note">${recBook==='random'?'Random tracks change every match, so they share one record book. Lap records there are ranked by pace (time per metre of track), so a short track and a long one compare fairly; the track number is shown with each lap.':
        recBook==='all'?'The best of every track and mode. Lap times are kept per track only.':'Records on the hand-made '+TRACKNAME[recBook]+' track, in every mode.'} Slowest lap, longest on the road and the match records do not count practice or time trial.</p>`;
  }else{
    const hm=ms=>{const m=Math.round(ms/60000);return Math.floor(m/60)+' h '+(m%60)+' min'};
    const rows=[['Matches played',T.matches],['Matches won',T.wins],['Rounds won (classic)',T.roundWins],['Laps finished',T.laps],
      ['Crashes',`${T.deaths} <span class="dim">(${T.pancake} on the terrace, ${T.splash} in the river, ${T.offscreen} left behind)</span>`],
      ['Knock-offs',T.kos],['Power-ups used',T.items],['Gems picked up',T.gems],['Assist saves',T.saves],
      ['Distance driven',(T.dist/1000).toFixed(1)+' km'],['Time driving',hm(T.time)],['Random tracks raced',SD.seeds.length],['Network games',T.net],
      ['Wins by car',SPECS.map(s=>s.name+' '+(SD.carWins[s.id]||0)).join(' · ')]];
    h='<div class="scroll"><table><tbody>'+rows.map(r=>`<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')+'</tbody></table></div>'+
      `<p class="note">Counted for the players on this device since ${date(SD.since)}.</p>`;
  }
  $('rbody').innerHTML=h;
  $('rreset').textContent=resetArm>Date.now()?'Click again to erase everything':'Reset records';
}
$('recs').onclick=()=>{$('sdlg').hidden=false;renderRecs()};
$('rtabs').onclick=e=>{const b=e.target.closest('button[data-t]');if(b){recTab=b.dataset.t;renderRecs()}};
$('rbody').onclick=e=>{const b=e.target.closest('button[data-b]');if(b){recBook=b.dataset.b;renderRecs()}};
$('rclose').onclick=()=>closeDlg();
$('rreset').onclick=()=>{
  if(resetArm>Date.now()){resetArm=0;SD=freshStats();STATS_STORE.save(SD)}else{resetArm=Date.now()+3000;setTimeout(()=>{if($('sdlg').hidden===false)renderRecs()},3100)}
  renderRecs()};

