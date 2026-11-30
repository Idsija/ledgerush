// Ledge Rush · Keyboard layouts, key binding, gamepads, touch controls and the two steering styles.
// ================= input =================
const ACTIONS=['up','down','left','right','drift','item','drop'];
const ACTLABEL={up:'Gas / up',down:'Brake / down',left:'Left',right:'Right',drift:'Drift',item:'Use item',drop:'Drop item'};
const KB_DEFAULT=[
  {name:'W A S D',keys:{up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',drift:'ShiftLeft',item:'KeyE',drop:'KeyQ'}},
  {name:'Arrow keys',keys:{up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',drift:'ShiftRight',item:'Slash',drop:'Period'}},
  {name:'I J K L',keys:{up:'KeyI',down:'KeyK',left:'KeyJ',right:'KeyL',drift:'KeyU',item:'KeyO',drop:'KeyP'}},
  {name:'T F G H',keys:{up:'KeyT',down:'KeyG',left:'KeyF',right:'KeyH',drift:'KeyR',item:'KeyY',drop:'KeyB'}},
  {name:'Numpad',keys:{up:'Numpad8',down:'Numpad5',left:'Numpad4',right:'Numpad6',drift:'Numpad0',item:'NumpadAdd',drop:'NumpadSubtract'}}];
const KB=KB_DEFAULT.map(m=>({name:m.name,keys:Object.assign({},m.keys)}));
{const saved=store.get('lr2-keys',null);if(Array.isArray(saved)){saved.forEach((k,i)=>{if(KB[i]&&k)for(const a of ACTIONS)if(typeof k[a]==='string')KB[i].keys[a]=k[a]});
  // keys saved before there was a Drop key: where somebody already uses its default for something else, it starts with no key
  for(const m of KB)if(KB.some(o=>ACTIONS.some(a=>!(o===m&&a==='drop')&&o.keys[a]===m.keys.drop)))m.keys.drop=''}}
const KEYNAMES={ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'L-Shift',ShiftRight:'R-Shift',ControlLeft:'L-Ctrl',ControlRight:'R-Ctrl',AltLeft:'L-Alt',AltRight:'R-Alt',
  Slash:'/',Period:'.',Comma:',',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`',NumpadAdd:'Num +',NumpadSubtract:'Num -',NumpadEnter:'Num Enter',NumpadDecimal:'Num .',NumpadMultiply:'Num *',NumpadDivide:'Num /'};
const keyName=c=>!c?'none':KEYNAMES[c]||(c.startsWith('Key')?c.slice(3):c.startsWith('Digit')?c.slice(5):c.startsWith('Numpad')?'Num '+c.slice(6):c);
const kbKeys=(m,sep)=>{const s=['up','left','down','right'].map(a=>keyName(m.keys[a]));return s.every(k=>/^[A-Z0-9]$/.test(k))?s.join(sep):m.name};
const kbShort=m=>kbKeys(m,'');
const findBind=code=>{if(!code)return null;for(let i=0;i<KB.length;i++)for(const a of ACTIONS)if(KB[i].keys[a]===code)return{i,a};return null};
const keys=new Set();
const KEYMAP={' ':'Space','/':'Slash','+':'NumpadAdd',arrowup:'ArrowUp',arrowdown:'ArrowDown',arrowleft:'ArrowLeft',arrowright:'ArrowRight',up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',enter:'Enter',escape:'Escape',esc:'Escape',shift:'ShiftLeft'};
const codeOf=e=>{let c=e.code||'';
  if(!c||c==='Unidentified'){const k=(e.key||'').toLowerCase();c=KEYMAP[k]||(/^[a-z]$/.test(k)?'Key'+k.toUpperCase():e.key||'')}
  if(e.key==='Shift'&&!e.code)c=e.location===2?'ShiftRight':'ShiftLeft';return c};
let waitBind=null; // {i,a} while the controls dialog waits for a key
const dlgOpen=()=>!$('dlg').hidden||!$('sdlg').hidden;
const typing=e=>e.target&&e.target.tagName==='INPUT';
function keyDown(e){
  const code=codeOf(e);if(!code)return;
  if(typing(e)){if(code==='Enter'||code==='NumpadEnter'){e.preventDefault();netJoinCode()}else if(code==='Escape')e.target.blur();return}
  if(waitBind){e.preventDefault();
    if(code!=='Escape'){const m=KB[waitBind.i].keys,old=m[waitBind.a],other=findBind(code);
      if(other)KB[other.i].keys[other.a]=old;m[waitBind.a]=code;store.set('lr2-keys',KB.map(k=>k.keys))}
    waitBind=null;renderBinds();renderSlots();return}
  if(dlgOpen()){if(code==='Escape')closeDlg();return}
  if(!e.ctrlKey&&!e.metaKey&&(findBind(code)||['Space','Enter','NumpadEnter','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Slash','Quote'].includes(code)))e.preventDefault();
  keys.add(code);
  if($('keydbg').className!=='ok'){$('keydbg').textContent='Keyboard OK';$('keydbg').className='ok'}
  $('focus').style.display='none';
  if(!e.repeat)onKey(code);
}
function keyUp(e){if(typing(e))return;const code=codeOf(e);keys.delete(code);if(code==='ShiftLeft'||code==='ShiftRight'){keys.delete('ShiftLeft');keys.delete('ShiftRight')}}
document.addEventListener('keydown',keyDown,true);
document.addEventListener('keyup',keyUp,true);
addEventListener('blur',()=>{keys.clear();$('focus').style.display='grid'});
addEventListener('focus',()=>$('focus').style.display='none');
const cv=renderer.domElement;cv.tabIndex=0;cv.style.outline='none';
document.addEventListener('pointerdown',e=>{try{window.focus();if(!e.target.closest('button,input'))cv.focus({preventScroll:true})}catch(err){}$('focus').style.display='none'},true);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!dlgOpen())b.blur()});
let padList=[];
const pollPadList=()=>{try{padList=navigator.getGamepads?[...navigator.getGamepads()]:[]}catch(e){padList=[]}};
const padPrev={};
const NOINPUT={thr:0,steer:0,hb:false,item:false,drop:false};
// classic steering builds up while it is held to one side, and the brake turns the car in (STEER in js/core.js).
// Called once a step for each car driven from this device, so the hold is counted in steps of the game clock
function heldSteer(c,x,brake){
  const sg=Math.sign(x);c.holdT=sg&&sg===c.holdS?c.holdT+STEP:0;c.holdS=sg;
  return x*STEER.from*(brake?STEER.brake:1+Math.min(1,c.holdT/STEER.over));
}
// gas and brake together are the handbrake, as in the Mashed games: the car keeps its drive and slides like on the Drift key
const pedals=(gas,brake,hb)=>gas>.5&&brake>.5?{thr:gas,hb:true}:{thr:gas-brake,hb};
function readInput(c){
  if(c.bot)return botInput(c);
  if(c.net)return netInput(c);
  const s=c.src;
  if(s[0]==='t')return touchInput(c);
  if(s[0]==='k'){const m=KB[+s[2]].keys,h=a=>keys.has(m[a])?1:0,x=h('right')-h('left'),y=h('down')-h('up'),hb=!!h('drift'),item=!!h('item'),drop=!!h('drop');
    if(c.mode==='point')return pointInput(c,x,y,1,hb,item,drop);
    return Object.assign(pedals(h('up'),h('down'),hb),{steer:heldSteer(c,x,h('down')),item,drop})}
  const g=padList[+s[2]];if(!g)return NOINPUT;
  const b=i=>g.buttons[i]||{value:0,pressed:false},hb=b(1).pressed||b(5).pressed,item=b(2).pressed||b(4).pressed,drop=b(3).pressed;
  let ax=g.axes[0]||0,ay=g.axes[1]||0;
  if(b(14).pressed)ax=-1;if(b(15).pressed)ax=1;
  if(c.mode==='point'){if(b(12).pressed)ay=-1;if(b(13).pressed)ay=1;
    const mag=Math.hypot(ax,ay);return mag<.35?{thr:-b(6).value,steer:0,hb,item,drop}:pointInput(c,ax,ay,Math.min(1,mag*1.2),hb,item,drop)}
  const gas=Math.max(b(7).value,b(0).pressed?1:0,b(12).pressed?1:0),brake=Math.max(b(6).value,b(13).pressed?1:0);
  return Object.assign(pedals(gas,brake,hb),{steer:heldSteer(c,Math.abs(ax)<.15?0:ax,brake>.5),item,drop});
}
// "point the way" steering: hold the direction on screen you want to go. The shared view turns with the road
// (camYaw), so the stick is turned the same way; a battle view for these players always faces north (yaw PI).
function pointInput(c,x,y,mag,hb,item,drop){
  if(!x&&!y)return{thr:0,steer:0,hb,item,drop};
  const yaw=battle?strikeYaw(c):camYaw,cy=Math.cos(yaw),sy=Math.sin(yaw);
  const diff=wrapA(Math.atan2(-x*cy-y*sy,x*sy-y*cy)-c.h);
  return{thr:mag*(Math.abs(diff)>2.2?.4:1),steer:clamp(-diff*2.8,-1,1),hb,item,drop};
}
function rumble(c,strength,ms){
  if(c&&c.net){netRumble(c,strength,ms);return}
  if(c&&!c.bot&&c.src&&c.src[0]==='t'){if(strength>.4)try{navigator.vibrate&&navigator.vibrate(Math.min(ms,250))}catch(e){}return}
  if(!c||c.bot||!c.src||c.src[0]!=='g')return;
  try{const g=padList[+c.src[2]],v=g&&g.vibrationActuator;if(v&&v.playEffect)v.playEffect('dual-rumble',{duration:ms,strongMagnitude:clamp(strength,0,1),weakMagnitude:clamp(strength*.6,0,1)})}catch(e){}
}


// ================= touch =================
// A phone or tablet seats one player, source 'tc0'. The left part of the screen is a floating stick (it
// appears where the thumb lands); the right part holds Drift, Item and a small Drop, plus Gas and Brake for classic steering.
// Touch players default to point-the-way steering: push the stick toward where you want to go.
// The touch layer only shows on touch devices, and only while a race is on.
const TOUCH={on:false,stick:null,x:0,y:0,btn:{gas:new Set(),brake:new Set(),drift:new Set(),item:new Set(),drop:new Set()},mode:'',quit:0};
const TSTICK=58; // px from the centre of the stick to full lock
function touchInput(c){
  const b=TOUCH.btn,hb=b.drift.size>0,item=b.item.size>0,drop=b.drop.size>0,x=TOUCH.x,y=TOUCH.y,mag=Math.hypot(x,y);
  if(TOUCH.mode!==c.mode){TOUCH.mode=c.mode;$('touch').dataset.mode=c.mode}
  if(c.mode==='point'){
    if(b.brake.size)return{thr:-1,steer:0,hb,item,drop};
    return mag<.25?{thr:0,steer:0,hb,item,drop}:pointInput(c,x,y,Math.min(1,(mag-.15)*1.4),hb,item,drop)}
  const steer=Math.abs(x)<.12?0:clamp((x-Math.sign(x)*.12)/.75,-1,1);
  return Object.assign(pedals(b.gas.size?1:0,b.brake.size?1:0,hb),{steer:heldSteer(c,steer,b.brake.size>0),item,drop});
}
function touchMode(on){
  if(on===TOUCH.on)return;TOUCH.on=on;document.body.classList.toggle('touch',on);
  if(on){$('focus').style.display='none';$('keydbg').hidden=true}
  if(typeof renderSlots==='function'&&slots)renderSlots();
}
// phones and tablets: coarse pointer or a first real touch
try{if(matchMedia('(pointer:coarse)').matches&&navigator.maxTouchPoints>0)touchMode(true)}catch(e){}
addEventListener('touchstart',()=>touchMode(true),{capture:true,passive:true});
// tap to take a seat: also goes fullscreen and asks for landscape where the browser allows it
function touchJoin(){
  if(!prefs.tc0)prefs.tc0={car:0,mode:'point'};
  join('tc0');touchFull();
}
function touchFull(){
  try{const d=document.documentElement;
    if(!document.fullscreenElement&&document.fullscreenEnabled&&d.requestFullscreen)
      d.requestFullscreen({navigationUI:'hide'}).then(()=>{try{screen.orientation.lock('landscape').catch(()=>{})}catch(e){}}).catch(()=>{})}catch(e){}
}
const tseat=()=>slots.some(s=>s.src==='tc0'&&(net.role!=='guest'||s.own));
{const el=document.createElement('div');el.id='touch';el.dataset.mode='point';
  el.innerHTML='<div class="tzone" id="tzone"><div class="tbase" id="tbase"><div class="tknob" id="tknob"></div></div></div>'+
    '<div class="tpad"><button class="tb item" data-b="item" aria-label="Use item">Item</button><button class="tb drift" data-b="drift" aria-label="Drift">Drift</button><button class="tb drop" data-b="drop" aria-label="Drop item">Drop</button>'+
    '<button class="tb brake" data-b="brake" aria-label="Brake">Brake</button><button class="tb gas" data-b="gas" aria-label="Gas">Gas</button></div>'+
    '<button class="tquit" id="tquit" aria-label="Back to the lobby">☰</button>'+
    '<div class="tmenu" id="tmenu"><button class="go" id="trematch">Rematch</button><button id="tlobby">Lobby</button></div>';
  document.body.appendChild(el);
  const zone=$('tzone'),base=$('tbase'),knob=$('tknob');
  const stickAt=(e)=>{const s=TOUCH.stick;let dx=e.clientX-s.ox,dy=e.clientY-s.oy;const d=Math.hypot(dx,dy);
    if(d>TSTICK){ // the base follows a thumb that slides past full lock, so it never has to come back to find it
      const k=(d-TSTICK)/d;s.ox+=dx*k;s.oy+=dy*k;dx=e.clientX-s.ox;dy=e.clientY-s.oy;base.style.transform=`translate(${s.ox}px,${s.oy}px)`}
    TOUCH.x=dx/TSTICK;TOUCH.y=dy/TSTICK;knob.style.transform=`translate(${dx}px,${dy}px)`};
  zone.addEventListener('pointerdown',e=>{e.preventDefault();if(TOUCH.stick)return;
    TOUCH.stick={id:e.pointerId,ox:e.clientX,oy:e.clientY};try{zone.setPointerCapture(e.pointerId)}catch(err){}
    base.style.transform=`translate(${e.clientX}px,${e.clientY}px)`;base.classList.add('on');stickAt(e)});
  zone.addEventListener('pointermove',e=>{if(TOUCH.stick&&TOUCH.stick.id===e.pointerId){e.preventDefault();stickAt(e)}});
  const stickUp=e=>{if(!TOUCH.stick||TOUCH.stick.id!==e.pointerId)return;TOUCH.stick=null;TOUCH.x=TOUCH.y=0;base.classList.remove('on');knob.style.transform=''};
  for(const ev of['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(ev,stickUp);
  for(const b of el.querySelectorAll('.tb')){const set=TOUCH.btn[b.dataset.b];
    b.addEventListener('pointerdown',e=>{e.preventDefault();set.add(e.pointerId);b.classList.add('on');try{b.setPointerCapture(e.pointerId)}catch(err){}});
    const up=e=>{set.delete(e.pointerId);if(!set.size)b.classList.remove('on')};
    for(const ev of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,up);
    b.addEventListener('contextmenu',e=>e.preventDefault())}
  // ☰ asks once ("Tap again to leave") so a stray thumb does not end the race
  $('tquit').onclick=e=>{e.preventDefault();const now=performance.now();
    if(now-TOUCH.quit<2500){TOUCH.quit=0;$('tquit').classList.remove('ask');if(net.role==='guest')netLeave('You left the network game.');else toLobby()}
    else{TOUCH.quit=now;$('tquit').classList.add('ask');setTimeout(()=>{if(performance.now()-TOUCH.quit>=2400)$('tquit').classList.remove('ask')},2500)}};
  $('trematch').onclick=()=>{if(state==='matchover'&&net.role!=='guest')startMatch(true)};
  $('tlobby').onclick=()=>{if(net.role==='guest')netLeave('You left the network game.');else toLobby()};
  el.addEventListener('contextmenu',e=>e.preventDefault());
}
// let go of everything when the page goes to the background (a call, the app switcher), so no button stays held
const touchRelease=()=>{TOUCH.stick=null;TOUCH.x=TOUCH.y=0;for(const k in TOUCH.btn)TOUCH.btn[k].clear();
  const el=$('touch');if(el)for(const b of el.querySelectorAll('.on'))b.classList.remove('on')};
document.addEventListener('visibilitychange',()=>{if(document.hidden)touchRelease()});
addEventListener('blur',touchRelease);
// which parts show: the pads only for this device's own touch seat, the rematch menu at the end of a match
setInterval(()=>{if(!TOUCH.on)return;const el=$('touch'),b=document.body;
  const play=b.classList.contains('playing');
  el.classList.toggle('drive',play&&typeof slots!=='undefined'&&tseat());
  el.classList.toggle('over',play&&state==='matchover');
  $('trematch').hidden=net.role==='guest'},150);
// no pinch zoom, double-tap zoom or pull-to-refresh on the game itself (dialogs and the lobby still scroll)
for(const ev of['gesturestart','gesturechange'])document.addEventListener(ev,e=>e.preventDefault());
document.addEventListener('touchmove',e=>{if(e.touches.length>1||!e.target.closest('#lobby,#dlg,#sdlg'))e.preventDefault()},{passive:false});
