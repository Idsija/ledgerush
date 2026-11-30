// Ledge Rush · The current track (N, PX, PZ, PY, ... are its samples), building its road mesh and trestles,
// and the questions physics asks about it: nearest sample, road height, road under a point.
// the current track, filled in by buildTrack
let N=0,PX,PZ,PY,TX,TZ,NX,NZ,HW,RAIL,CROSS,CROSSINGS=[],BRIDGE;
// what is beside the road at each sample, on the left (lat<0) and right (lat>0) of the way the lap runs:
// 0 open (a drop), 1 a wall, 2 land (rough ground VERGE wide, then a barrier). RAIL is 1 where both sides are walls,
// SAFE where neither side is a drop. SOLID: the road is the top of a quay or bank, not a deck on stilts.
let EL,ER,SAFE,SOLID=false;
const edgeOf=(i,lat)=>lat<0?EL[i]:ER[i];
const extOf=(i,lat)=>HW[i]+(edgeOf(i,lat)===2?VERGE:0); // how far from the middle of the road there is something to drive on
const trackGroup=new THREE.Group();scene.add(trackGroup);
const TR_LEG_G=new THREE.CylinderGeometry(.62,.78,1,8);
const TR_COL_G=new THREE.CylinderGeometry(.86,.86,.32,8);
const TR_FT_G=new THREE.CylinderGeometry(1.2,1.38,1,8);
const TR_TIE_G=new THREE.CylinderGeometry(.36,.36,1,6);TR_TIE_G.rotateX(Math.PI/2);
const TR_PIN_G=new THREE.IcosahedronGeometry(.42,0);
const TR_CAP_G=new THREE.BoxGeometry(1.3,.85,1);
const DEL_POST_G=new THREE.BoxGeometry(.22,1.15,.22);
const DEL_TIP_G=new THREE.BoxGeometry(.28,.32,.28);
for(const g of[TR_LEG_G,TR_COL_G,TR_FT_G,TR_TIE_G,TR_PIN_G,TR_CAP_G,DEL_POST_G,DEL_TIP_G])SHARED_ARENA_GEOS.add(g);
function buildTrack(T){
  N=T.n;PX=T.px;PZ=T.pz;PY=T.py;TX=T.tx;TZ=T.tz;NX=T.nx;NZ=T.nz;HW=T.hw;RAIL=T.rail;
  EL=T.el?T.el.slice():Uint8Array.from(RAIL);ER=T.er?T.er.slice():Uint8Array.from(RAIL);SAFE=new Uint8Array(N);
  SOLID=!!trackMeta(T).solid;
  if(shapeGround(T))paintGround(...TH.ground); // the land makes room for this track (js/scene.js)
  const info=analyzeLoop(T,true);CROSSINGS=info.crossings;
  CROSS=new Uint8Array(N);BRIDGE=new Uint8Array(N);const yDeck=new Float32Array(N);
  for(const cx of CROSSINGS){
    if(cx.bridge){ // a railed bridge on the upper arm; the lower arm runs underneath untouched
      for(let i=0;i<N;i++)if(circDist(N,i,cx.ci)<=26){RAIL[i]=EL[i]=ER[i]=1;BRIDGE[i]=1}
      continue;
    }
    for(let i=0;i<N;i++){
      const dA=circDist(N,i,cx.ci),dB=circDist(N,i,cx.cj);
      if(dA<=18||dB<=18)CROSS[i]=1;
      if(dA<=22||dB<=22)RAIL[i]=EL[i]=ER[i]=0; // never let walls jut into the crossroads
      // Lower the second crossing arm by 6cm across the overlap so the two decks never z-fight
      if(dB<=18)yDeck[i]=-.06;
      else if(dB<=22)yDeck[i]=-.06*(1-(dB-18)/4);
    }
  }
  for(let i=0;i<N;i++){RAIL[i]=EL[i]===1&&ER[i]===1?1:0;SAFE[i]=EL[i]&&ER[i]?1:0}
  // True if world point (x,z) sits inside a non-adjacent arm of the track (used to suppress edges inside crossings)
  const insideOther=(x,z,i)=>{
    if(!CROSS[i])return false;
    for(const cx of CROSSINGS){if(cx.bridge)continue;
      const other=circDist(N,i,cx.ci)<=20?cx.cj:cx.ci;
      for(let k=-16;k<=16;k++){
        const j=((other+k)%N+N)%N,dx=x-PX[j],dz=z-PZ[j];
        const al=dx*TX[j]+dz*TZ[j],lt=dx*NX[j]+dz*NZ[j];
        if(Math.abs(al)<=SPACING*1.1&&Math.abs(lt)<HW[j]+.15)return true;
      }
    }
    return false;
  };
  disposeGroup(trackGroup);
  let pos=[],col=[],uv=[];const c=new THREE.Color();
  const tri=(a,b,d,color,dir)=>{
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    if(nx*dir[0]+ny*dir[1]+nz*dir[2]<0){const t=b;b=d;d=t}
    for(const p of[a,b,d]){pos.push(p[0],p[1],p[2]);uv.push((p[0]+p[1])/24,(p[2]-p[1])/24)}
    c.set(color).convertSRGBToLinear();for(let k=0;k<3;k++)col.push(c.r,c.g,c.b);
  };
  const quad=(a,b,d,e,color,dir)=>{tri(a,b,d,color,dir);tri(a,d,e,color,dir)};
  const pt=(i,o,y=0)=>[PX[i]+NX[i]*o,y+PY[i]+yDeck[i],PZ[i]+NZ[i]*o];
  const UP=[0,1,0],DOWN=[0,-1,0];
  if(TH.wood){woodRoad({pt,insideOther});buildEdges();buildScenery(T);return}
  if(TH.toy){toyRoad({tri,quad,pt,insideOther,UP,DOWN,swap(){const o=[pos,col,uv];pos=[];col=[];uv=[];return o}});buildEdges();buildScenery(T);return}
  const ICE=surfId==='ice',WET=surfId==='wet',DECK_A=ICE?0xb4d2e4:WET?0x252a30:0x343a41,DECK_B=ICE?0xa3c5da:WET?0x1f2429:0x2e343b,DASH=ICE?0x4f86ad:0xf0e9d8,TRIM_TOP=0xdcb47e,TRIM_SIDE=0xc79960,TRIM_BOT=0x966d3d,RAIL_SIDE=0xc89b62,RAIL_TOP=0xe4c28f,CURB_R=0xd93c2e,CURB_W=0xf6efe0;
  for(let i=0;i<N;i++){
    const j=(i+1)%N,hi=HW[i],hj=HW[j];
    if(i<3){ // crisp checkered start line
      for(let k=0;k<8;k++){const a=-1+k/4,b=-1+(k+1)/4;
        quad(pt(i,a*(hi-1.15)),pt(i,b*(hi-1.15)),pt(j,b*(hj-1.15)),pt(j,a*(hj-1.15)),(k+i)%2?0xf6f2e8:0x1e2228,UP)}
    }else quad(pt(i,-hi+1.15),pt(i,hi-1.15),pt(j,hj-1.15),pt(j,-hj+1.15),Math.floor(i/24)%2?DECK_A:DECK_B,UP);
    // Solid underside at y=-2.05 closes the deck so it casts a solid shadow
    quad(pt(i,-hi,-2.05),pt(i,hi,-2.05),pt(j,hj,-2.05),pt(j,-hj,-2.05),TRIM_BOT,DOWN);
    // Crisp warm off-white center dashes (pause cleanly inside the crossroads)
    if(i%10<5&&i>3&&!insideOther(PX[i],PZ[i],i))quad(pt(i,-.17,.03),pt(i,.17,.03),pt(j,.17,.03),pt(j,-.17,.03),DASH,UP);
    const cc=Math.floor(i/3)%2?CURB_R:CURB_W;
    for(const s of[-1,1]){
      const out=[NX[i]*s,0,NZ[i]*s];
      const p0=pt(i,s*hi,0),p1=pt(j,s*hj,0),inX=insideOther((p0[0]+p1[0])*.5,(p0[2]+p1[2])*.5,i);
      if(inX){
        quad(pt(i,s*hi),pt(i,s*(hi-1.15)),pt(j,s*(hj-1.15)),pt(j,s*hj),DECK_A,UP);
      }else if(RAIL[i]){
        quad(pt(i,s*hi),pt(i,s*(hi-1.15)),pt(j,s*(hj-1.15)),pt(j,s*hj),TRIM_TOP,UP);
      }else{
        quad(pt(i,s*hi,.01),pt(i,s*(hi-.36),.01),pt(j,s*(hj-.36),.01),pt(j,s*hj,.01),TRIM_TOP,UP);
        quad(pt(i,s*(hi-.36),.028),pt(i,s*(hi-1.15),.028),pt(j,s*(hj-1.15),.028),pt(j,s*(hj-.36),.028),cc,UP);
      }
      if(!inX){
        quad(pt(i,s*hi,0),pt(j,s*hj,0),pt(j,s*hj,-.36),pt(i,s*hi,-.36),TRIM_TOP,out);
        quad(pt(i,s*hi,-.36),pt(j,s*hj,-.36),pt(j,s*hj,-1.72),pt(i,s*hi,-1.72),TRIM_SIDE,out);
        quad(pt(i,s*hi,-1.72),pt(j,s*hj,-1.72),pt(j,s*hj,-2.05),pt(i,s*hi,-2.05),TRIM_BOT,out);
      }
      if(RAIL[i]&&!inX){ // wooden toy track rail
        const r1=hi-.42,r2=hj-.42,H=1.25;
        quad(pt(i,s*r1,0),pt(j,s*r2,0),pt(j,s*r2,H),pt(i,s*r1,H),RAIL_SIDE,[-out[0],0,-out[2]]);
        quad(pt(i,s*r1,H),pt(j,s*r2,H),pt(j,s*hj,H),pt(i,s*hi,H),RAIL_TOP,UP);
        quad(pt(i,s*hi,0),pt(j,s*hj,0),pt(j,s*hj,H),pt(i,s*hi,H),RAIL_SIDE,out);
      }
    }
  }
  // Clean crossroads corner markers + subtle painted X
  for(const cx of CROSSINGS){if(cx.bridge)continue;
    const ang=Math.atan2(TX[cx.ci],TZ[cx.ci]),ca=Math.cos(ang),sa=Math.sin(ang),y0=PY[cx.ci];
    const local=(lx,lz,y)=>[cx.x+lx*ca+lz*sa,y+y0,cx.z-lx*sa+lz*ca];
    const hw=Math.min(cx.hwA,cx.hwB);
    for(const[sx,sz]of[[-1,-1],[1,-1],[1,1],[-1,1]]){
      const mx=sx*(hw-.65),mz=sz*(hw-.65),ux=-sz*2.0,uz=sx*2.0,vx=sx*.8,vz=sz*.8;
      quad(local(mx-ux-vx,mz-uz-vz,.04),local(mx+ux-vx,mz+uz-vz,.04),local(mx+ux+vx,mz+uz+vz,.04),local(mx-ux+vx,mz-uz+vz,.04),TRIM_TOP,UP);
    }
    for(const sg of[-1,1]){
      const L=hw*.48,W=.22;
      quad(local(-L-W,-sg*L+W,.038),local(-L+W,-sg*L-W,.038),local(L+W,sg*L-W,.038),local(L-W,sg*L+W,.038),0xc8c0b2,UP);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const road=new THREE.Mesh(geo,roadMat);road.receiveShadow=true;road.castShadow=true;trackGroup.add(road);
  // Turned beechwood Start/Finish gantry with brass finials over the checkered line
  {
    const hw0=HW[0]+.65,rot0=Math.atan2(TX[0],TZ[0]),gG=new THREE.Group();
    gG.position.set(PX[0],PY[0],PZ[0]);gG.rotation.y=rot0;
    const bWood=woodMat(0xdcb47e,.35),wWood=woodMat(0x8e6438,.40);
    for(const s of[-1,1]){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.42,.48,8.6,10),bWood);
      post.position.set(s*hw0,4.1,0);post.castShadow=true;gG.add(post);
      const cap=new THREE.Mesh(new THREE.IcosahedronGeometry(.56,1),brassMat);
      cap.position.set(s*hw0,8.65,0);gG.add(cap);
      const foot=new THREE.Mesh(new THREE.CylinderGeometry(.95,1.1,.55,10),wWood);
      foot.position.set(s*hw0,.2,0);gG.add(foot);
    }
    const beam=new THREE.Mesh(new THREE.BoxGeometry(hw0*2+1.2,.95,.75),bWood);
    beam.position.set(0,8.1,0);beam.castShadow=true;gG.add(beam);
    const nSq=10,sqW=(hw0*1.7)/nSq;
    for(let k=0;k<nSq;k++){
      const sq=new THREE.Mesh(new THREE.BoxGeometry(sqW,.48,.82),lam(k%2?0xf6efe0:0x22262c));
      sq.position.set(-hw0*.85+(k+.5)*sqW,8.1,0);gG.add(sq);
    }
    trackGroup.add(gG);
  }
  // Turned beechwood dowel trestles with walnut collars & gleaming brass pins (6 instanced draw calls total)
  // a leg must not stand on a lower stretch of road (under a bridge, or below a ridge)
  const onLower=(x,z,i)=>{for(let j=0;j<N;j+=2){if(circDist(N,i,j)<30||PY[j]>PY[i]-1)continue;
    const dx=x-PX[j],dz=z-PZ[j];if(dx*dx+dz*dz<(HW[j]+2.5)**2)return true}return false};
  const bLegM=woodMat(0xdcb47e,.36),wTieM=woodMat(0x8e6438,.42),woodTr=[];
  for(let i=0;i<N;i+=18){
    if(CROSS[i]||SOLID)continue;
    const span=HW[i]*.56;
    if([-1,1].some(s=>onLower(PX[i]+NX[i]*s*span,PZ[i]+NZ[i]*s*span,i)))continue;
    const g=groundAt(PX[i],PZ[i]),gyRel=g.y-PY[i],h=Math.max(4,PY[i]-g.y-2),rot=Math.atan2(TX[i],TZ[i])+Math.PI/2;
    woodTr.push({i,span,g,gyRel,h,rot});
  }
  if(woodTr.length){
    const nW=woodTr.length,m4=new THREE.Matrix4(),p4=new THREE.Vector3(),q4=new THREE.Quaternion(),s4=new THREE.Vector3(),eu=new THREE.Euler();
    const legIM=new THREE.InstancedMesh(TR_LEG_G,bLegM,nW*2);legIM.castShadow=true;legIM.receiveShadow=true;
    const colIM=new THREE.InstancedMesh(TR_COL_G,wTieM,nW*2);
    const ftIM=new THREE.InstancedMesh(TR_FT_G,wTieM,nW*2);
    const tieIM=new THREE.InstancedMesh(TR_TIE_G,bLegM,nW);
    const pinIM=new THREE.InstancedMesh(TR_PIN_G,brassMat,nW*2);
    const capIM=new THREE.InstancedMesh(TR_CAP_G,wTieM,nW);capIM.castShadow=true;
    let k2=0;
    woodTr.forEach(({i,span,g,gyRel,h,rot},k)=>{
      q4.setFromEuler(eu.set(0,rot,0));
      const bx0=PX[i],by0=PY[i],bz0=PZ[i],nx=NX[i],nz=NZ[i],tieY=by0+gyRel+h*.52,ftH=g.water?1.8:1.1;
      for(const s of[-1,1]){
        const lx=bx0+nx*s*span,lz=bz0+nz*s*span;
        m4.compose(p4.set(lx,by0+gyRel+h/2,lz),q4,s4.set(1,h,1));legIM.setMatrixAt(k2,m4);
        m4.compose(p4.set(lx,tieY,lz),q4,s4.set(1,1,1));colIM.setMatrixAt(k2,m4);
        m4.compose(p4.set(lx,by0+gyRel+(g.water?.6:.4),lz),q4,s4.set(1,ftH,1));ftIM.setMatrixAt(k2,m4);
        m4.compose(p4.set(bx0+nx*s*(span+.65),tieY,bz0+nz*s*(span+.65)),q4,s4.set(1,1,1));pinIM.setMatrixAt(k2,m4);
        k2++;
      }
      m4.compose(p4.set(bx0,tieY,bz0),q4,s4.set(1,1,span*2+1.2));tieIM.setMatrixAt(k,m4);
      m4.compose(p4.set(bx0,by0-2.4,bz0),q4,s4.set(1,1,span*2+2.2));capIM.setMatrixAt(k,m4);
    });
    trackGroup.add(legIM,colIM,ftIM,tieIM,pinIM,capIM);
  }
  // Subtle roadside delineator posts along sharp unrailed corner drop-offs (2 instanced draw calls)
  const delPts=[];
  for(let i=6;i<N-4;i+=5){
    if(RAIL[i]||CROSS[i])continue;
    const j=(i+6)%N,cross=TX[i]*TZ[j]-TZ[i]*TX[j],ang=Math.abs(Math.atan2(cross,TX[i]*TX[j]+TZ[i]*TZ[j]));
    if(ang<.32)continue;
    const outSide=cross>0?-1:1,ox=PX[i]+NX[i]*outSide*(HW[i]-.25),oz=PZ[i]+NZ[i]*outSide*(HW[i]-.25);
    if(insideOther(ox,oz,i))continue;
    delPts.push([ox,PY[i],oz]);
  }
  if(delPts.length){
    const m4=new THREE.Matrix4(),dp=new THREE.InstancedMesh(DEL_POST_G,lam(0x282d34),delPts.length),
      dt=new THREE.InstancedMesh(DEL_TIP_G,new THREE.MeshBasicMaterial({color:srgb(0xf0483a)}),delPts.length);
    delPts.forEach(([ox,oy,oz],k)=>{
      m4.makeTranslation(ox,oy+.58,oz);dp.setMatrixAt(k,m4);
      m4.makeTranslation(ox,oy+1.02,oz);dt.setMatrixAt(k,m4);
    });
    trackGroup.add(dp,dt);
  }
  buildEdges();buildScenery(T);
}
// The playroom road: smooth dark track with red and white kerbs, glossy orange sides, blue guard rails on posts,
// a chequered gantry, and stacks of toy blocks and books under it instead of trestles.
const toyRoadMat=new THREE.MeshLambertMaterial({vertexColors:true}),
  toyGlossMat=new THREE.MeshPhongMaterial({vertexColors:true,specular:srgb(0xfff0d8),shininess:76});
function toyRoad({tri,quad,pt,insideOther,UP,DOWN,swap}){
  const DECK=0x3a3d44,EDGE=0xf07c24,RAILC=0x2f6fe0,UNDER=0x2a2c31,KW=1.05,LIP=.5;
  const gloss=[];
  for(let i=0;i<N;i++){
    const j=(i+1)%N,hi=HW[i],hj=HW[j];
    if(i<3){for(let k=0;k<8;k++){const a=-1+k/4,b=-1+(k+1)/4; // chequered start line
        quad(pt(i,a*(hi-KW)),pt(i,b*(hi-KW)),pt(j,b*(hj-KW)),pt(j,a*(hj-KW)),(k+i)%2?0xf6f2e8:0x1f2126,UP)}}
    else quad(pt(i,-hi+KW),pt(i,hi-KW),pt(j,hj-KW),pt(j,-hj+KW),DECK,UP);
    quad(pt(i,-hi-LIP,-1.7),pt(i,hi+LIP,-1.7),pt(j,hj+LIP,-1.7),pt(j,-hj-LIP,-1.7),UNDER,DOWN);
  }
  for(let i=0;i<N;i++){const j=(i+1)%N,hi=HW[i],hj=HW[j];
    for(const s of[-1,1]){
      const out=[NX[i]*s,0,NZ[i]*s],p0=pt(i,s*hi,0),p1=pt(j,s*hj,0),inX=insideOther((p0[0]+p1[0])*.5,(p0[2]+p1[2])*.5,i);
      if(inX){quad(pt(i,s*hi),pt(i,s*(hi-KW)),pt(j,s*(hj-KW)),pt(j,s*hj),DECK,UP);continue}
      gloss.push(()=>{
        quad(pt(i,s*hi,.04),pt(i,s*(hi-KW),.04),pt(j,s*(hj-KW),.04),pt(j,s*hj,.04),i%2?0xd8302a:0xf6f2ea,UP);   // kerb
        quad(pt(i,s*hi,.04),pt(j,s*hj,.04),pt(j,s*(hj+LIP*.5),.32),pt(i,s*(hi+LIP*.5),.32),EDGE,[out[0],1,out[2]]); // orange lip, rounded over
        quad(pt(i,s*(hi+LIP*.5),.32),pt(j,s*(hj+LIP*.5),.32),pt(j,s*(hj+LIP),.1),pt(i,s*(hi+LIP),.1),EDGE,[out[0],1,out[2]]);
        quad(pt(i,s*(hi+LIP),.1),pt(j,s*(hj+LIP),.1),pt(j,s*(hj+LIP),-1.55),pt(i,s*(hi+LIP),-1.55),EDGE,out);           // orange side
        quad(pt(i,s*(hi+LIP),-1.55),pt(j,s*(hj+LIP),-1.55),pt(j,s*(hj+LIP*.6),-1.7),pt(i,s*(hi+LIP*.6),-1.7),EDGE,[out[0],-1,out[2]]);
        if(RAIL[i]){ // blue guard rail: a rounded band on posts
          const a=hi-.3,b=hj-.3,in_=[-out[0],0,-out[2]];
          quad(pt(i,s*a,.55),pt(j,s*b,.55),pt(j,s*b,1.35),pt(i,s*a,1.35),RAILC,in_);
          quad(pt(i,s*a,1.35),pt(j,s*b,1.35),pt(j,s*(b+.2),1.55),pt(i,s*(a+.2),1.55),RAILC,[-out[0],1,-out[2]]);
          quad(pt(i,s*(a+.2),1.55),pt(j,s*(b+.2),1.55),pt(j,s*(b+.4),1.35),pt(i,s*(a+.4),1.35),RAILC,[out[0],1,out[2]]);
          quad(pt(i,s*(a+.4),1.35),pt(j,s*(b+.4),1.35),pt(j,s*(b+.4),.55),pt(i,s*(a+.4),.55),RAILC,out);
          quad(pt(i,s*a,.55),pt(j,s*b,.55),pt(j,s*(b+.2),.4),pt(i,s*(a+.2),.4),RAILC,[-out[0],-1,-out[2]]);
          quad(pt(i,s*(a+.2),.4),pt(j,s*(b+.2),.4),pt(j,s*(b+.4),.55),pt(i,s*(a+.4),.55),RAILC,[out[0],-1,out[2]]);
        }
      });
    }}
  const mk=(arr,mat)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr[0],3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(arr[1],3));g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.receiveShadow=m.castShadow=true;trackGroup.add(m)};
  mk(swap(),toyRoadMat);
  for(const f of gloss)f();
  mk(swap(),toyGlossMat);
  // rail posts
  const posts=[];for(let i=0;i<N;i+=3)if(RAIL[i])for(const s of[-1,1])posts.push([PX[i]+NX[i]*s*(HW[i]-.1),PY[i],PZ[i]+NZ[i]*s*(HW[i]-.1)]);
  if(posts.length){const im=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.16,1.3,8).translate(0,.65,0),toyMat('rim'),posts.length),mx=new THREE.Matrix4();
    posts.forEach((p,k)=>{mx.makeTranslation(p[0],p[1],p[2]);im.setMatrixAt(k,mx)});im.castShadow=true;trackGroup.add(im)}
  toyGantry(trackGroup);
  // stacks of blocks and books under the road, where the trestles would stand
  const onLower=(x,z,i)=>{for(let j=0;j<N;j+=2){if(circDist(N,i,j)<30||PY[j]>PY[i]-1)continue;
    const dx=x-PX[j],dz=z-PZ[j];if(dx*dx+dz*dz<(HW[j]+5)**2)return true}return false};
  const r=mulberry(97+(curTrack&&curTrack.seed||0)*7),blocks=toyBatch('block','block'),books=toyBatch('book','cover'),cyls=toyBatch('cylblock','block');
  for(let i=8;i<N;i+=21){
    if(CROSS[i]||toyRiver(PX[i],PZ[i])||onLower(PX[i],PZ[i],i))continue;
    toyStack(i,blocks,books,cyls,r);
  }
  for(const b of[blocks,books,cyls])b.flush(trackGroup);
}
const roadMat=new THREE.MeshLambertMaterial({vertexColors:true,map:grain});
function nearest(x,z,start,win){
  let best=start,bd=1e18;
  for(let k=-win;k<=win;k++){const i=((start+k)%N+N)%N,dx=x-PX[i],dz=z-PZ[i],d=dx*dx+dz*dz;if(d<bd){bd=d;best=i}}
  return best;
}
function nearestAll(x,z){
  let best=0,bd=1e18;
  for(let i=0;i<N;i+=4){const dx=x-PX[i],dz=z-PZ[i],d=dx*dx+dz*dz;if(d<bd){bd=d;best=i}}
  return nearest(x,z,best,5);
}
const wrapI=i=>((Math.round(i)%N)+N)%N;
// height of the road surface at (x,z), on the stretch of road around sample i
function surfY(i,x,z){const al=(x-PX[i])*TX[i]+(z-PZ[i])*TZ[i],j=al>=0?(i+1)%N:(i-1+N)%N;return PY[i]+(PY[j]-PY[i])*Math.min(1,Math.abs(al)/SPACING)}
// rise per unit of road at sample i
const slopeAt=i=>(PY[(i+1)%N]-PY[(i-1+N)%N])/(2*SPACING);
// the road under (x,z) whose surface lies between heights lo and hi: the highest such sample, or -1
function deckAt(x,z,lo,hi){
  let best=-1,by=-1e9;
  for(let i=0;i<N;i+=3){const dx=x-PX[i],dz=z-PZ[i],r=HW[i]+4+(EL[i]===2||ER[i]===2?VERGE:0);if(dx*dx+dz*dz>r*r)continue;
    const k=nearest(x,z,i,3),lat=(x-PX[k])*NX[k]+(z-PZ[k])*NZ[k];if(Math.abs(lat)>extOf(k,lat)+.2)continue;
    const y=surfY(k,x,z);if(y>=lo&&y<=hi&&y>by){by=y;best=k}}
  return best;
}
// the height effects and items sit at: the road (or wreck) of the nearest car, else the nearest road
function baseY(x,z){
  let best=null,bd=36;
  for(const c of cars){const d=(c.x-x)**2+(c.z-z)**2;if(d<bd&&c.mesh&&c.mesh.root.visible){bd=d;best=c}}
  if(best)return best.falling||best.crashed?best.y:best.gy;
  return N?PY[nearestAll(x,z)]:0;
}


// the temporary start fence: in a classic or grand prix round, for the first START.fenceT seconds after GO (and on the grid),
// the open edges of the first START.fence metres of road from the grid hold cars like a rail
function fenceUp(){return START.fence>0&&!battle&&!practice&&!trial&&(state==='countdown'||state==='race'&&roundTime<START.fenceT)}
const fenceSpan=i=>{const d=((i-lastBase)%N+N)%N;return!CROSS[i]&&(d<START.fence/SPACING||d>N-START.row*1.5-8)};
function fenceAt(i){return fenceUp()&&fenceSpan(i)}
// where a body is held on that side of sample i: the distance from the middle of the road to the wall, the start
// fence or the barrier beyond a land edge; 0 where the side is open
const barrierAt=(i,lat)=>{const e=edgeOf(i,lat);return e===2?HW[i]+VERGE:e===1||fenceAt(i)?HW[i]:0};
// The edges of the road that are not drops: land (a strip of rough ground, its barrier and the bank under it), walls
// on one side only, and on a solid track the quay wall down to the ground or the water. One mesh, in every look.
const edgeMat=new THREE.MeshLambertMaterial({vertexColors:true});
function buildEdges(){
  const pos=[],col=[],c=new THREE.Color();
  const tri=(a,b,d,color,dir)=>{
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    if((uy*vz-uz*vy)*dir[0]+(uz*vx-ux*vz)*dir[1]+(ux*vy-uy*vx)*dir[2]<0){const t=b;b=d;d=t}
    for(const q of[a,b,d])pos.push(q[0],q[1],q[2]);
    c.set(color).convertSRGBToLinear();for(let k=0;k<3;k++)col.push(c.r,c.g,c.b)};
  const quad=(a,b,d,e,color,dir)=>{tri(a,b,d,color,dir);tri(a,d,e,color,dir)};
  const pt=(i,o,y=0)=>[PX[i]+NX[i]*o,PY[i]+y,PZ[i]+NZ[i]*o],UP=[0,1,0];
  // down to the ground or the water at that spot; in the toy looks the floor is far below, so the bank is a slab
  const foot=(i,o)=>{const q=pt(i,o);return TH.toy&&seaY===null?[q[0],q[1]-3,q[2]]:[q[0],Math.min(groundAt(q[0],q[2]).y,q[1]-2.05)-1.5,q[2]]};
  const LAND=TH.snow?0xe9eef2:TH.ground[2],LAND2=TH.snow?0xdde5ea:TH.ground[1],BANK=TH.snow?0x8b959c:0x7a6248,QUAY=TH.wood?0xd8b07b:TH.toy?0xe07a2a:TH.snow?0x7f8990:0x858078,QUAY2=TH.wood?0xc99f68:TH.toy?0xcf6c22:TH.snow?0x6f7980:0x74706a;
  const WALL=TH.wood?0xd8b07b:TH.toy?0x2f6fd0:0xc89b62,WALL_TOP=TH.wood?0xe6c796:TH.toy?0x4f8be6:0xe4c28f; // a wall on one side, in the look's own colours
  for(let i=0;i<N;i++){
    const j=(i+1)%N;
    for(const s of[-1,1]){
      const e=s<0?EL[i]:ER[i],hi=HW[i],hj=HW[j],out=[NX[i]*s,0,NZ[i]*s],inw=[-out[0],0,-out[2]];
      if(e===2){
        const oi=hi+VERGE,oj=hj+VERGE,stripe=Math.floor(i/3)%2?0xd8342c:0xf4efe4;
        quad(pt(i,s*hi,-.04),pt(i,s*oi,-.04),pt(j,s*oj,-.04),pt(j,s*hj,-.04),Math.floor(i/8)%2?LAND:LAND2,UP);   // the ground
        quad(pt(i,s*(oi-.9)),pt(j,s*(oj-.9)),pt(j,s*(oj-.9),1.3),pt(i,s*(oi-.9),1.3),stripe,inw);               // the barrier
        quad(pt(i,s*(oi-.9),1.3),pt(j,s*(oj-.9),1.3),pt(j,s*oj,1.3),pt(i,s*oi,1.3),0x2c3037,UP);
        quad(pt(i,s*oi,1.3),pt(j,s*oj,1.3),foot(j,s*oj),foot(i,s*oi),BANK,out);                                   // the bank under it
      }else{
        if(e===1&&!RAIL[i]){ // a wall on this side only (walls on both sides are drawn with the road)
          const r1=hi-.42,r2=hj-.42,H=1.25;
          quad(pt(i,s*r1),pt(j,s*r2),pt(j,s*r2,H),pt(i,s*r1,H),WALL,inw);
          quad(pt(i,s*r1,H),pt(j,s*r2,H),pt(j,s*hj,H),pt(i,s*hi,H),WALL_TOP,UP);
          quad(pt(i,s*hi),pt(j,s*hj),pt(j,s*hj,H),pt(i,s*hi,H),WALL,out);
        }
        if(SOLID)quad(pt(i,s*hi,-2.05),pt(j,s*hj,-2.05),foot(j,s*hj),foot(i,s*hi),Math.floor(i/6)%2?QUAY:QUAY2,out); // the quay wall
      }
    }
    // where land starts or stops, close the end of the strip
    for(const s of[-1,1]){const a=(s<0?EL:ER)[i]===2,b=(s<0?EL:ER)[j]===2;if(a===b)continue;const k=a?j:i,h=HW[k];
      quad(pt(k,s*h,-.04),pt(k,s*(h+VERGE),-.04),foot(k,s*(h+VERGE)),foot(k,s*h),BANK,[TX[k]*(a?1:-1),0,TZ[k]*(a?1:-1)])}
  }
  buildRim();
  if(!pos.length)return;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
  const m=new THREE.Mesh(g,edgeMat);m.receiveShadow=true;m.castShadow=true;trackGroup.add(m);
}
// The open edge, marked so a drop reads at a glance in every look (RIM in js/core.js): a hot band glows along the
// rim and runs down the side of the deck in ragged drips, fading out toward the foot, and a strip of loose grit lies
// on the road just inside it (the strip that slows a car, see drive() in js/physics.js). Not at walls, land edges,
// bridges or inside a crossroads. Colours above 1 are meant: the Glow look blooms them (js/render.js).
const rimMat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}),
  gritMat=new THREE.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const openEdge=(i,s)=>!(s<0?EL[i]:ER[i])&&!CROSS[i]&&!BRIDGE[i];
function buildRim(){
  const rp=[],rc=[],gp=[],gc=[],hot=new THREE.Color(),deep=new THREE.Color(),grit=new THREE.Color();
  hot.set(RIM.hot).convertSRGBToLinear().multiplyScalar(RIM.glow);deep.set(RIM.deep).convertSRGBToLinear();
  grit.set(TH.snow?0x8fa0ad:RIM.grit).convertSRGBToLinear();
  const pt=(i,o,y)=>[PX[i]+NX[i]*o,PY[i]+y,PZ[i]+NZ[i]*o];
  const put=(P,C,v,c,a)=>{P.push(v[0],v[1],v[2]);C.push(c.r,c.g,c.b,a)};
  const quad=(P,C,a,b,d,e)=>{for(const q of[a,b,d,a,d,e])put(P,C,q[0],q[1],q[2])};
  const lip=TH.wood?.33:.05,drip=k=>RIM.drip[0]+(RIM.drip[1]-RIM.drip[0])*(.5+.5*Math.sin(k*1.7)*Math.sin(k*.37+1.3));
  for(let i=0;i<N;i++){
    const j=(i+1)%N;
    for(const s of[-1,1]){
      if(!openEdge(i,s))continue;
      const hi=HW[i],hj=HW[j],o=.05,endI=openEdge((i-1+N)%N,s)?1:0,endJ=openEdge(j,s)?1:0; // fades out where the open edge ends
      // the line along the rim, on top
      quad(rp,rc,[pt(i,s*(hi+o),lip),hot,endI],[pt(j,s*(hj+o),lip),hot,endJ],[pt(j,s*(hj-RIM.line),lip),hot,endJ*.9],[pt(i,s*(hi-RIM.line),lip),hot,endI*.9]);
      // down the side: hot at the top, deep red in the middle, gone at the foot
      const mi=-.45,di=-drip(i),dj=-drip(j);
      quad(rp,rc,[pt(i,s*(hi+o),lip),hot,endI],[pt(j,s*(hj+o),lip),hot,endJ],[pt(j,s*(hj+o),mi),deep,.8*endJ],[pt(i,s*(hi+o),mi),deep,.8*endI]);
      quad(rp,rc,[pt(i,s*(hi+o),mi),deep,.8*endI],[pt(j,s*(hj+o),mi),deep,.8*endJ],[pt(j,s*(hj+o),dj),deep,0],[pt(i,s*(hi+o),di),deep,0]);
      // the grit on the road inside the kerb
      const k0=1.15,k1=RIM.band;
      if(k1>k0)quad(gp,gc,[pt(i,s*(hi-k0),.04),grit,.6*endI],[pt(j,s*(hj-k0),.04),grit,.6*endJ],[pt(j,s*(hj-k1),.04),grit,0],[pt(i,s*(hi-k1),.04),grit,0]);
    }
  }
  const mesh=(P,C,mat)=>{if(!P.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,4));
    g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.renderOrder=1;m.userData.rim=true;trackGroup.add(m);return m};
  mesh(rp,rc,rimMat);const gm=mesh(gp,gc,gritMat);if(gm)gm.receiveShadow=true;
}
