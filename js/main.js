// Ledge Rush · Start-up: builds the first track, shows the lobby and starts the frame loop. Also the test hook window.__game.
// With GPU the renderers have to be started first (gpuStart in js/scene.js), which takes a moment.
const boot=()=>{
rollTrack();renderSlots();requestAnimationFrame(frame);
if(!document.hasFocus())$('focus').style.display='grid';
window.__camH=()=>camD;
window.__game={get state(){return state},get cars(){return cars},get N(){return N},get pickups(){return pickups},get hazards(){return hazards},get missiles(){return missiles},get shots(){return shots},get mortars(){return mortars},blast,ITEMS,get seed(){return trackSeed},get look(){return look},LOOKS,
  join,startMatch,quickStart,useItem,giveItem,netSnapshot,netSnap,CAM,net,NETCFG,groundAt,get views(){return views},get battle(){return battle},get roundTime(){return roundTime},slowMo,timeScale,get slowT(){return slowT},set roundTime(v){roundTime=v},randomTrack,validLoop,analyzeLoop,sampleLoop,setTrack,SPECS,FEEL,KB,sim(sec){for(let k=0;k<sec/STEP;k++){update(STEP);if(k%2)aimCamera(STEP*2)}},
  // puts cars out of the round the way the game does it: left far behind the leader, once the start fence is down
  drop(...out){roundTime=Math.max(roundTime,START.fenceT+1);
    const stay=cars.filter(c=>c.alive&&!out.includes(c)).sort((a,b)=>b.prog-a.prog)[0]||leader,x=stay.x,z=stay.z; // the car that will lead once they are gone
    let j=0,far=0;for(let k=0;k<N;k+=5){const d=Math.hypot(PX[k]-x,PZ[k]-z);if(d>far){far=d;j=k}}
    out.forEach((c,n)=>place(c,j-n*6,0,-3));
    update(STEP)},get crates(){return crates},get stats(){return SD},statsDeath,sev,get leader(){return leader},get T(){return{PX,PZ,PY,TX,TZ,NX,NZ,HW,RAIL,CROSS,CROSSINGS,BRIDGE}},place,TRACKS,get track(){return curTrack},get trackMode(){return trackMode},get theme(){return themeId},setTheme,THEMES,set trackMode(v){trackMode=v;rollTrack();renderSlots()},deckAt,surfY};
};
// Should the WebGPU engine fail to start on a device, the stored choice is dropped so the next load is the classic one.
if(GPU)gpuStart().then(boot).catch(e=>{console.error(e);try{if(localStorage.getItem('lr2-gpu')==='1'){localStorage.removeItem('lr2-gpu');location.reload()}}catch(_){}});else boot();
