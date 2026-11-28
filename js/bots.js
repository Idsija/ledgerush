// Ledge Rush · CPU drivers.
// ================= bots =================
function botInput(c){
  if(c.falling&&c.item==='spring'&&c.fallT<=.25)return{thr:0,steer:0,hb:false,item:true};
  const S=c.spec,sp=Math.hypot(c.vx,c.vz);
  let item=false;
  if(c.item){c.botItemT-=STEP;if(c.botItemT<=0)item=botWantsItem(c)}
  if(c.rev>0){c.rev-=STEP;return{thr:-1,steer:c.revSteer,hb:false,item}}
  if(sp<2.5&&state==='race'){c.stuck+=STEP;if(c.stuck>1.2){c.stuck=0;c.rev=.9;c.revSteer=Math.random()<.5?-1:1}}else c.stuck=0;
  if(Math.random()<.002)c.lane=(Math.random()-.5)*.6;
  const a=(c.idx+10+Math.floor(sp*.5))%N,ln=c.lane*HW[a];
  const diff=wrapA(Math.atan2(PX[a]+NX[a]*ln-c.x,PZ[a]+NZ[a]*ln-c.z)-c.h);
  let bend=0;for(const o of[15,30,45]){const f=(c.idx+o)%N;bend=Math.max(bend,Math.abs(Math.atan2(TX[c.idx]*TZ[f]-TZ[c.idx]*TX[f],TX[c.idx]*TX[f]+TZ[c.idx]*TZ[f])))}
  c.bend=bend;
  let limit=Math.max(14,S.maxV-bend*c.care*S.maxV/29-(9-HW[a])*1.8);
  const k=(c.idx+14)%N,crest=PY[(k+N-8)%N]+PY[(k+8)%N]-2*PY[k]; // a crest ahead throws a fast car into the air: no steering there
  if(crest<-.35&&bend>.2)limit=Math.min(limit,30);
  return{thr:sp>limit?-.7:1,steer:clamp(-diff*3,-1,1),hb:Math.abs(diff)>.75&&sp>16,item};
}
function botWantsItem(c){
  const fx=Math.sin(c.h),fz=Math.cos(c.h);
  const near=r=>cars.some(o=>o!==c&&o.alive&&!o.falling&&Math.hypot(o.x-c.x,o.z-c.z)<r);
  const behind=cars.some(o=>o!==c&&o.alive&&!o.falling&&c.prog-o.prog>2&&c.prog-o.prog<14);
  switch(c.item){
    case'boost':return c.bend<.2&&!RAIL[c.idx]&&HW[c.idx]>6.5;
    case'shock':return near(8);
    case'ink':case'ramp':return behind||c.botItemT<-5;
    case'crates':case'mine':return behind||near(10)||c.botItemT<-4.5;
    case'plane':return cars.some(o=>o!==c&&o.alive&&!o.falling);
    case'shield':return near(6)||c.botItemT<-4;
    case'eraser':return cars.some(o=>{if(o===c||!o.alive||o.falling)return false;const dx=o.x-c.x,dz=o.z-c.z,d=Math.hypot(dx,dz);return d>3&&d<55&&(dx*fx+dz*fz)/d>.88})||c.botItemT<-4.5;
    case'swap':return battle?cars.some(o=>o!==c&&o.alive&&!o.falling)&&(c.botItemT<-2):(leader&&leader!==c&&(leader.prog-c.prog>12||c.off));
    case'spring':{
      const ahead=b=>{const dx=b.x-c.x,dz=b.z-c.z,al=dx*fx+dz*fz,lt=Math.abs(-dx*fz+dz*fx);return al>2&&al<11&&lt<3};
      return hazards.some(ahead)||crates.concat(dropCrates).some(b=>b.alive&&!b.falling&&ahead(b))||(c.botItemT<-5&&c.bend<.25);
    }
    case'phase':return planes.some(p=>p.t===c)||swaps.some(s=>s.b===c)||near(7)||c.botItemT<-5;
  }
  return true;
}

