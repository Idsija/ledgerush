// Ledge Rush · Power-ups: picking them up, using them and updating them on the road.
// ================= power-ups =================
function pickRival(c){
  const rivals=cars.filter(k=>k!==c&&k.alive&&!k.falling);if(!rivals.length)return null;
  const gap=p=>{const d=((p.idx-c.idx)%N+N)%N;return Math.min(d,N-d)};
  return battle?rivals.sort((p,q)=>gap(p)-gap(q))[0]:leader&&leader!==c&&leader.alive&&!leader.falling?leader:rivals.sort((p,q)=>Math.abs(p.prog-c.prog)-Math.abs(q.prog-c.prog))[0];
}
function detonateMine(h){
  if(h.dead)return;
  h.dead=true;scene.remove(h.mesh);emit('mine',h.x,h.z);shake=Math.min(1,shake+.55);
  const R=11.5;
  for(const b of cars.concat(crates,dropCrates))if(b.alive&&!b.falling&&!(b.shieldT>0)&&!(b.phaseT>0)&&Math.abs(b.y-h.y)<4){
    const dx=b.x-h.x,dz=b.z-h.z,d=Math.hypot(dx,dz);
    if(d<R){
      const a=Math.random()*6.283,ux=d>.05?dx/d:Math.cos(a),uz=d>.05?dz/d:Math.sin(a),f=1-d/R;
      const p=(9+14*f)/Math.sqrt(b.m);
      b.vx+=ux*p;b.vz+=uz*p;
      if(b.y-b.gy<2){b.vy=Math.max(b.vy,10+4*f);b.y=Math.max(b.y,b.gy+.2)}
      b.w+=(Math.random()<.5?-1:1)*(4+Math.random()*3);b.knockT=Math.max(b.knockT,.55);
      if(h.owner&&b!==h.owner){b.hitBy=h.owner;b.hitAt=roundTime}
      rumble(b,.95,280);
    }
  }
}
function rollItem(c){
  const live=cars.filter(k=>k.alive&&!k.falling);
  const w=live.length<2
    ?{boost:3,spring:3,ramp:2,crates:2,eraser:2,mine:2,phase:1,shield:1,ink:1,shock:1}
    :battle
      ?{mine:3,eraser:3,shock:3,plane:2,crates:2,ramp:2,spring:2,phase:2,swap:2,boost:2,ink:2,shield:2}
      :leader===c
        ?{ink:3,mine:3,ramp:3,crates:3,shield:2,phase:2,shock:2,eraser:1,spring:1,boost:1}
        :{boost:3,plane:3,eraser:3,swap:2,spring:2,shock:2,phase:2,mine:1,ramp:1,crates:1,ink:1,shield:1};
  let tot=0;for(const k in w)tot+=w[k];let r=Math.random()*tot;
  for(const k in w){r-=w[k];if(r<=0)return k}return'boost';
}
function useItem(c){
  const it=c.item,fx=Math.sin(c.h),fz=Math.cos(c.h),rx=-fz,rz=fx;if(!it)return;
  if(it==='plane'){ // homing paper plane: chases the leader, or the nearest rival if you lead
    const t=pickRival(c);if(!t)return;
    const m=new THREE.Mesh(planeG,lam(WHITE));m.castShadow=true;scene.add(m);
    planes.push({id:++uid,x:c.x,y:c.gy+1.8,z:c.z,pos:c.idx,lat:(c.x-PX[c.idx])*NX[c.idx]+(c.z-PZ[c.idx])*NZ[c.idx],t,owner:c,life:9,mesh:m,h:c.h});
  }else if(it==='boost'){c.boostT=Math.max(c.boostT,1.3);emit('burst',c.x-fx*2,c.z-fz*2,0xff8a1f,14,14);emit('ring',c.x,c.z,4,0xff8a1f);rumble(c,.4,220)}
  else if(it==='shock'){
    emit('ring',c.x,c.z,14,0x9fe9f5);emit('ring',c.x,c.z,8,0xffffff);shake=Math.min(1,shake+.5);rumble(c,.6,200);
    for(const b of cars.concat(crates,dropCrates))if(b!==c&&b.alive&&!b.falling&&!(b.shieldT>0)&&!(b.phaseT>0)&&Math.abs(b.y-c.y)<4){
      const dx=b.x-c.x,dz=b.z-c.z,d=Math.hypot(dx,dz);
      if(d<14&&d>.01){const p=(7+15*(1-d/14))/Math.sqrt(b.m);bodyHit(b,c.x,c.z,p*1.5);b.vx+=dx/d*p;b.vz+=dz/d*p;b.w+=(Math.random()-.5)*6;b.knockT=.45;b.hitBy=c;b.hitAt=roundTime;rumble(b,.9,260)}}
  }else if(it==='ink'){const rot=Math.random()*6,m=blotMesh();m.position.set(c.x-fx*3.4,c.gy+.08,c.z-fz*3.4);m.rotation.y=rot;
    hazards.push({id:++uid,k:0,x:c.x-fx*3.4,y:c.gy,z:c.z-fz*3.4,rot,r:2.8,life:14,hits:0,arm:.6,owner:c,mesh:m})}
  else if(it==='shield'){c.shieldT=5;emit('ring',c.x,c.z,4,0x58c8ff)}
  else if(it==='ramp'){
    const x=c.x-fx*4.4,z=c.z-fz*4.4,rot=c.h,m=rampMesh();m.position.set(x,c.gy+.08,z);m.rotation.y=rot;
    hazards.push({id:++uid,k:1,x,y:c.gy,z,rot,r:2.4,life:28,hits:0,arm:.55,owner:c,mesh:m});
    emit('burst',x,z,0xd4a367,7,8,.6);rumble(c,.25,90);
  }else if(it==='crates'){
    for(const[bk,sd]of[[4,0],[5,-2.35],[5,2.35]]){
      const x=c.x-fx*bk+rx*sd,z=c.z-fz*bk+rz*sd;
      const b=newBody({id:++uid,crate:true,temp:true,m:.5,I:.6,circles:[0],cr:1.25,reach:1.25,rr:1.05,mesh:crateMesh(),owner:c,arm:.35});
      b.x=x;b.z=z;b.y=c.gy+.55;b.gy=c.gy;b.vy=5.5;b.vx=-fx*4+rx*sd*1.2;b.vz=-fz*4+rz*sd*1.2;b.h=c.h+(Math.random()-.5)*.4;b.w=(Math.random()-.5)*4;b.idx=c.idx;
      b.mesh.root.position.set(x,b.y,z);b.mesh.root.rotation.y=b.h;
      dropCrates.push(b);
    }
    while(dropCrates.length>18){const old=dropCrates.shift();scene.remove(old.mesh.root)}
    emit('burst',c.x-fx*4,c.z-fz*4,0xc4955a,10,10,.8);rumble(c,.3,110);
  }else if(it==='eraser'){
    const lead=c.spec.len+c.spec.rad+1.4,x=c.x+fx*lead,z=c.z+fz*lead,sp=Math.max(66,Math.hypot(c.vx,c.vz)+26);
    const m=eraserMesh();m.position.set(x,c.gy+.08,z);m.rotation.y=c.h;
    erasers.push({id:++uid,x,y:c.gy,z,vx:fx*sp,vz:fz*sp,spin:c.h,idx:c.idx,bounces:0,maxBounces:5,life:6,owner:c,arm:.18,mesh:m});
    emit('burst',x,z,0xe98290,7,9,.6);rumble(c,.3,100);
  }else if(it==='swap'){
    const t=pickRival(c);if(!t||swaps.some(s=>s.a===c||s.b===c||s.a===t||s.b===t))return;
    swaps.push({id:++uid,a:c,b:t,t:.75});
    emit('ring',c.x,c.z,5,0xd43cb0);emit('ring',t.x,t.z,5,0xd43cb0);rumble(c,.3,120);rumble(t,.45,160);
  }else if(it==='spring'){
    c.springT=.38;c.charge=0;
    if(c.falling){ // coyote ledge save: cancel fall and arc back toward the nearest cardboard centerline
      c.falling=false;c.fallT=0;c.y=Math.max(c.y,c.gy+.35);c.vy=21;
      if(c.mesh.rig){c.mesh.rig.rotation.set(0,0,0);c.mesh.contact.visible=true}
      const sup=c.idx,dx=PX[sup]-c.x,dz=PZ[sup]-c.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d; // back toward the road it slid off
      const inward=c.vx*ux+c.vz*uz;
      if(inward<18){c.vx+=ux*(18-inward);c.vz+=uz*(18-inward)}
      emit('hop',c.x,c.z,.3);rumble(c,.55,180);c.dead=false;sev(c,'save');
    }else{
      c.vy=20;c.y=Math.max(c.y,c.gy+.15);
      if(c.vf<22){c.vx+=fx*8;c.vz+=fz*8}
      emit('hop',c.x,c.z,Math.max(.2,c.y-c.gy));rumble(c,.4,150);
    }
  }else if(it==='phase'){
    c.phaseT=3.5;c.slickT=0;emit('ring',c.x,c.z,5,0xf7f5ec);rumble(c,.25,100);
  }else if(it==='mine'){
    const x=c.x-fx*3.6,z=c.z-fz*3.6,rot=c.h,m=mineMesh();m.position.set(x,c.gy+.08,z);m.rotation.y=rot;
    hazards.push({id:++uid,k:2,x,y:c.gy,z,rot,r:2.6,life:22,hits:0,arm:.6,owner:c,mesh:m});
    emit('burst',x,z,0xe0392d,6,8,.5);rumble(c,.25,90);
  }
  sev(c,'item',ITEMKEYS.indexOf(it));c.item=null;renderChips();
}
function updateItems(dt){
  for(const p of pickups){ // gems respawn a few seconds after being taken
    if(p.t>0){p.t-=dt;p.mesh.visible=p.t<=0;continue}
    p.mesh.visible=true;p.mesh.rotation.y+=dt*2.2;p.mesh.position.y=p.y+1.6+Math.sin(roundTime*3+p.i)*.25;
    for(const c of cars)if(c.alive&&!c.falling&&!c.item&&Math.hypot(c.x-p.x,c.z-p.z)<2.3&&c.y-p.y<2.8&&c.y-p.y>-1.5){
      giveItem(c,rollItem(c));sev(c,'gem');p.t=7;p.mesh.visible=false;emit('burst',p.x,p.z,0xb04be0,8,9);rumble(c,.25,90);break}
  }
  const allCrates=crates.concat(dropCrates);
  for(const h of hazards){h.life-=dt;h.arm-=dt;
    if(h.k===0){ // ink blot
      for(const c of cars)if(c.alive&&!c.falling&&c.y-h.y<.6&&c.y-h.y>-1&&c.slickT<=0&&!(c.shieldT>0)&&!(c.phaseT>0)&&(c!==h.owner||h.arm<=0)&&Math.hypot(c.x-h.x,c.z-h.z)<h.r+.9){
        c.slickT=1.4;c.w+=(Math.random()<.5?-1:1)*(3+Math.random()*2);h.hits++;rumble(c,.6,300);
        if(h.owner!==c){c.hitBy=h.owner;c.hitAt=roundTime}
        emit('splat',c.x,c.z)}
      if(h.life<=0||h.hits>=3){scene.remove(h.mesh);h.dead=true}
    }else if(h.k===1){ // cardboard ramp
      const rfx=Math.sin(h.rot),rfz=Math.cos(h.rot),rrx=-rfz,rrz=rfx;
      for(const b of cars.concat(allCrates)){
        if(!b.alive||b.falling||b.y-h.y>1.2||b.y-h.y<-1||b.phaseT>0||b.rampCd>0||(b===h.owner&&h.arm>0))continue;
        const dx=b.x-h.x,dz=b.z-h.z,al=dx*rfx+dz*rfz,lt=dx*rrx+dz*rrz;
        if(Math.abs(al)<2.35&&Math.abs(lt)<2.05){
          if(b.crate){if(Math.hypot(b.vx,b.vz)<8)continue;b.vy=18;b.y=Math.max(b.y,b.gy+.35);b.rampCd=.45;continue}
          const fwd=b.vx*rfx+b.vz*rfz;
          b.vy=fwd<-8?16:22;b.y=Math.max(b.y,b.gy+.35);b.rampCd=.45;b.charge=0;
          if(fwd>=-8){const sp=Math.hypot(b.vx,b.vz);if(sp<32){b.vx=rfx*32;b.vz=rfz*32}else{b.vx+=rfx*5;b.vz+=rfz*5}}
          h.hits++;
          if(h.owner&&h.owner!==b){b.hitBy=h.owner;b.hitAt=roundTime}
          emit('ring',h.x,h.z,5.5,0xf7d21c,.4);emit('burst',b.x,b.z,0xd8ad76,7,9,.5);rumble(b,.45,160);
        }
      }
      if(h.life<=0||h.hits>=8){scene.remove(h.mesh);h.dead=true}
    }else if(h.k===2){ // mine
      if(h.arm<=0){
        for(const c of cars)if(c.alive&&!c.falling&&Math.abs(c.y-h.y)<1.5&&!(c.phaseT>0)&&Math.hypot(c.x-h.x,c.z-h.z)<h.r+.8){
          detonateMine(h);break}
      }
      if(!h.dead&&h.life<=0){scene.remove(h.mesh);h.dead=true;emit('burst',h.x,h.z,0x36312d,5,6,.4)}
    }
  }
  hazards=hazards.filter(h=>!h.dead);
  for(const e of erasers){
    e.life-=dt;e.arm-=dt;e.x+=e.vx*dt;e.z+=e.vz*dt;e.spin+=dt*11;
    e.idx=nearest(e.x,e.z,e.idx,20);
    let sup=e.idx,lat=(e.x-PX[sup])*NX[sup]+(e.z-PZ[sup])*NZ[sup],hw=HW[sup];
    if(Math.abs(lat)>hw+.2){
      const alt=deckAt(e.x,e.z,e.y-1.2,e.y+1.2);
      if(alt>=0){sup=alt;lat=(e.x-PX[alt])*NX[alt]+(e.z-PZ[alt])*NZ[alt];hw=HW[alt]}
    }
    if(Math.abs(lat)<=hw+.2)e.y=surfY(sup,e.x,e.z);
    const lim=hw-.35-1.05;
    if(RAIL[sup]&&Math.abs(lat)>lim){
      const sg=Math.sign(lat),push=Math.abs(lat)-lim;
      e.x-=NX[sup]*sg*push;e.z-=NZ[sup]*sg*push;
      const vn=(e.vx*NX[sup]+e.vz*NZ[sup])*sg;
      if(vn>0){e.vx-=2*NX[sup]*sg*vn;e.vz-=2*NZ[sup]*sg*vn;e.bounces++;emit('sparks',e.x,e.z);emit('burst',e.x,e.z,0xe98290,5,8,.5)}
    }else if(Math.abs(lat)>hw+1.5){e.dead=true}
    if(!e.dead){
      for(const b of allCrates)if(b.alive&&!b.falling&&Math.abs(b.y-e.y)<1.5){
        const dx=e.x-b.x,dz=e.z-b.z,d=Math.hypot(dx,dz);
        if(d<1.25+b.cr&&d>.01){
          const ux=dx/d,uz=dz/d,vn=e.vx*ux+e.vz*uz;
          if(vn<0){e.vx-=2*ux*vn;e.vz-=2*uz*vn;e.bounces++}
          e.x=b.x+ux*(1.25+b.cr+.05);e.z=b.z+uz*(1.25+b.cr+.05);
          b.vx-=ux*18;b.vz-=uz*18;b.w+=(Math.random()-.5)*6;emit('sparks',e.x,e.z);
        }
      }
      for(const h of hazards)if(h.k===2&&!h.dead&&h.arm<=0&&Math.hypot(e.x-h.x,e.z-h.z)<2.6){detonateMine(h);e.dead=true;break}
    }
    if(!e.dead){
      for(const c of cars)if(c.alive&&!c.falling&&Math.abs(c.y-e.y)<1.5&&!(c.phaseT>0)&&(c!==e.owner||e.arm<=0)&&Math.hypot(e.x-c.x,e.z-c.z)<1.25+c.cr+.3){
        e.dead=true;emit('burst',c.x,c.z,0xe98290,12,14,1);emit('ring',c.x,c.z,6,0x4c82c4);
        if(!(c.shieldT>0)){
          const sp=Math.hypot(e.vx,e.vz)||1,k=19/Math.sqrt(c.m);
          c.vx+=e.vx/sp*k;c.vz+=e.vz/sp*k;c.vy=Math.max(c.vy,6);c.y=Math.max(c.y,c.gy+.15);
          c.w+=(Math.random()<.5?-1:1)*5.5;c.knockT=Math.max(c.knockT,.55);
          if(e.owner&&e.owner!==c){c.hitBy=e.owner;c.hitAt=roundTime}
          shake=Math.min(1,shake+.45);rumble(c,1,300);emit('snd',0,c.x,c.z,1);
        }
        break;
      }
    }
    if(e.dead||e.life<=0||e.bounces>=e.maxBounces){
      if(!e.dead)emit('burst',e.x,e.z,0xe98290,8,10,.6);
      else emit('burst',e.x,e.z,0x4c82c4,6,8,.6);
      e.dead=true;scene.remove(e.mesh);
    }else{
      e.mesh.position.set(e.x,e.y+.08,e.z);e.mesh.rotation.y=e.spin;
      if(Math.random()<dt*22)puff(e.x,e.y+.4,e.z,0xe98290,0,.6,0,.3,.25,0);
    }
  }
  erasers=erasers.filter(e=>!e.dead);
  for(const s of swaps){
    s.t-=dt;const a=s.a,b=s.b;
    if(!a.alive||a.crashed||!b.alive||b.crashed){s.dead=true;continue}
    if(s.t<=0){
      s.dead=true;
      if(b.shieldT>0||b.phaseT>0){emit('ring',b.x,b.z,6,0x58c8ff);emit('burst',a.x,a.z,0xd43cb0,8,9,1);continue}
      const ax=a.x,az=a.z,bx=b.x,bz=b.z;
      for(const k of['x','y','gy','z','vx','vz','vy','h','w','idx','rel','lap','prog','safe','falling','fallT']){const tmp=a[k];a[k]=b[k];b[k]=tmp}
      a.skL=a.skR=b.skL=b.skR=null;a.offT=b.offT=0;a.hitBy=b;b.hitBy=a;a.hitAt=b.hitAt=roundTime;
      for(const c of[a,b]){if(c.mesh.contact)c.mesh.contact.visible=!c.falling;if(!c.falling&&c.mesh.rig)c.mesh.rig.rotation.set(0,0,0)}
      for(const c of[a,b]){c.lapOk=false;c.lapN=Math.floor(c.prog/N)+1}
      if(a.falling&&!b.falling)a.fellBy=b;
      else if(b.falling&&!a.falling)b.fellBy=a;
      emit('swap',ax,az);emit('swap',bx,bz);shake=Math.min(1,shake+.4);rumble(a,.7,200);rumble(b,.7,200);
    }
  }
  swaps=swaps.filter(s=>!s.dead);
  for(const p of planes){
    p.life-=dt;const t=p.t;
    if(p.life<=0||!t.alive||t.falling){p.dead=true;scene.remove(p.mesh);emit('burst',p.x,p.z,WHITE,5,6);continue}
    let ds=((t.idx-p.pos)%N+N)%N;if(ds>N/2)ds-=N;
    const dx=t.x-p.x,dz=t.z-p.z,d=Math.hypot(dx,dz)||.001,sp=62;
    if(Math.abs(ds)<14||d<18){p.x+=dx/d*sp*dt;p.z+=dz/d*sp*dt;p.h=Math.atan2(dx,dz);p.pos=t.idx}
    else{ // follow the road until the target is close, then go straight for it
      p.pos=((p.pos+Math.sign(ds)*sp/SPACING*dt)%N+N)%N;p.lat*=1-2*dt;
      const i=Math.floor(p.pos),j=(i+1)%N,f=p.pos-i,nx=PX[i]+(PX[j]-PX[i])*f+NX[i]*p.lat,nz=PZ[i]+(PZ[j]-PZ[i])*f+NZ[i]*p.lat;
      p.h=Math.atan2(nx-p.x,nz-p.z);p.x=nx;p.z=nz;
    }
    p.y+=(t.y+1.8-p.y)*Math.min(1,dt*4);
    p.mesh.position.set(p.x,p.y,p.z);p.mesh.rotation.y=p.h;
    if(Math.random()<dt*45)puff(p.x,p.y-.2,p.z,0xffffff,0,.5,0,.35,.3,0);
    if(d<2.4){
      p.dead=true;scene.remove(p.mesh);emit('burst',t.x,t.z,WHITE,10,12);
      if(!(t.shieldT>0)&&!(t.phaseT>0)){const sg=Math.random()<.5?-1:1,k=13/Math.sqrt(t.m);
        bodyHit(t,p.x,p.z,20);t.vx+=-Math.cos(t.h)*sg*k;t.vz+=Math.sin(t.h)*sg*k;t.w+=sg*5;t.knockT=.5;t.hitBy=p.owner;t.hitAt=roundTime;shake=Math.min(1,shake+.4);rumble(t,1,300);emit('snd',0,t.x,t.z,1)}
    }
  }
  planes=planes.filter(p=>!p.dead);
}

