// Ledge Rush · Keyboard layouts, key binding, gamepads and the two steering styles.
// ================= input =================
const ACTIONS=['up','down','left','right','drift','item'];
const ACTLABEL={up:'Gas / up',down:'Brake / down',left:'Left',right:'Right',drift:'Drift',item:'Use item'};
const KB_DEFAULT=[
  {name:'W A S D',keys:{up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',drift:'ShiftLeft',item:'KeyE'}},
  {name:'Arrow keys',keys:{up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',drift:'ShiftRight',item:'Slash'}},
  {name:'I J K L',keys:{up:'KeyI',down:'KeyK',left:'KeyJ',right:'KeyL',drift:'KeyU',item:'KeyO'}},
  {name:'T F G H',keys:{up:'KeyT',down:'KeyG',left:'KeyF',right:'KeyH',drift:'KeyR',item:'KeyY'}},
  {name:'Numpad',keys:{up:'Numpad8',down:'Numpad5',left:'Numpad4',right:'Numpad6',drift:'Numpad0',item:'NumpadAdd'}}];
const KB=KB_DEFAULT.map(m=>({name:m.name,keys:Object.assign({},m.keys)}));
{const saved=store.get('lr2-keys',null);if(Array.isArray(saved))saved.forEach((k,i)=>{if(KB[i]&&k)for(const a of ACTIONS)if(typeof k[a]==='string')KB[i].keys[a]=k[a]})}
const KEYNAMES={ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'L-Shift',ShiftRight:'R-Shift',ControlLeft:'L-Ctrl',ControlRight:'R-Ctrl',AltLeft:'L-Alt',AltRight:'R-Alt',
  Slash:'/',Period:'.',Comma:',',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`',NumpadAdd:'Num +',NumpadSubtract:'Num -',NumpadEnter:'Num Enter',NumpadDecimal:'Num .',NumpadMultiply:'Num *',NumpadDivide:'Num /'};
const keyName=c=>KEYNAMES[c]||(c.startsWith('Key')?c.slice(3):c.startsWith('Digit')?c.slice(5):c.startsWith('Numpad')?'Num '+c.slice(6):c);
const kbKeys=(m,sep)=>{const s=['up','left','down','right'].map(a=>keyName(m.keys[a]));return s.every(k=>/^[A-Z0-9]$/.test(k))?s.join(sep):m.name};
const kbShort=m=>kbKeys(m,'');
const findBind=code=>{for(let i=0;i<KB.length;i++)for(const a of ACTIONS)if(KB[i].keys[a]===code)return{i,a};return null};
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
const NOINPUT={thr:0,steer:0,hb:false,item:false};
function readInput(c){
  if(c.bot)return botInput(c);
  if(c.net)return netInput(c);
  const s=c.src;
  if(s[0]==='k'){const m=KB[+s[2]].keys,h=a=>keys.has(m[a])?1:0,x=h('right')-h('left'),y=h('down')-h('up'),hb=!!h('drift'),item=!!h('item');
    if(c.mode==='point')return pointInput(c,x,y,1,hb,item);
    return{thr:-y,steer:x,hb,item}}
  const g=padList[+s[2]];if(!g)return NOINPUT;
  const b=i=>g.buttons[i]||{value:0,pressed:false},hb=b(1).pressed||b(5).pressed,item=b(2).pressed||b(3).pressed||b(4).pressed;
  let ax=g.axes[0]||0,ay=g.axes[1]||0;
  if(b(14).pressed)ax=-1;if(b(15).pressed)ax=1;
  if(c.mode==='point'){if(b(12).pressed)ay=-1;if(b(13).pressed)ay=1;
    const mag=Math.hypot(ax,ay);return mag<.35?{thr:-b(6).value,steer:0,hb,item}:pointInput(c,ax,ay,Math.min(1,mag*1.2),hb,item)}
  return{thr:Math.max(b(7).value,b(0).pressed?1:0,b(12).pressed?1:0)-Math.max(b(6).value,b(13).pressed?1:0),steer:Math.abs(ax)<.15?0:ax,hb,item};
}
// "point the way" steering: hold the direction on screen you want to go (screen right = +x, screen down = +z)
function pointInput(c,x,y,mag,hb,item){
  if(!x&&!y)return{thr:0,steer:0,hb,item};
  const diff=wrapA(Math.atan2(x,y)-c.h);
  return{thr:mag*(Math.abs(diff)>2.2?.4:1),steer:clamp(-diff*2.8,-1,1),hb,item};
}
function rumble(c,strength,ms){
  if(c&&c.net){netRumble(c,strength,ms);return}
  if(!c||c.bot||!c.src||c.src[0]!=='g')return;
  try{const g=padList[+c.src[2]],v=g&&g.vibrationActuator;if(v&&v.playEffect)v.playEffect('dual-rumble',{duration:ms,strongMagnitude:clamp(strength,0,1),weakMagnitude:clamp(strength*.6,0,1)})}catch(e){}
}

