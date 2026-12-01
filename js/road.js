// Ledge Rush · The current track (N, PX, PZ, PY, ... are its samples), building its road mesh and trestles,
// and the questions physics asks about it: nearest sample, road height, road under a point.
// the current track, filled in by buildTrack
let N=0,PX,PZ,PY,TX,TZ,NX,NZ,HW,RAIL,CROSS,CROSSINGS=[],BRIDGE;
// what is beside the road at each sample, on the left (lat<0) and right (lat>0) of the way the lap runs:
// 0 open (a drop right at the edge of the road), 1 a wall (in a race: open land right at the road), 2 land (rough ground VERGE wide, then open land; a bank of rock in a battle arena),
// 3 shore (the same rough ground, then a drop). RAIL is 1 where both sides are walls, SAFE where neither side is a
// drop at the road. SOLID: the road is the top of a quay or bank, not a deck on stilts.
let EL,ER,SAFE,SOLID=false;
// Battle is the game of knocking each other off the road, so there the drop on the outside of a bend is right at the
// road, with no rough ground before it: a shore is built as an open edge (ARENA: the track as it stands is built that way)
let ARENA=false;
const edgeOf=(i,lat)=>lat<0?EL[i]:ER[i];
const extOf=(i,lat)=>HW[i]+(edgeOf(i,lat)>=2?VERGE:0); // how far from the middle of the road there is something to drive on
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
  const RD=ROADS[TH.road]||ROADS.asphalt,frost=!!TH.snow&&surfId==='dry'; // frost: it is snowing on a dry road, which then looks icy and grips as ever
  setDetail(roadU,surfId==='ice'||frost?'ice':surfId==='snow'?'snow':RD.top,surfId==='ice'?1.6:frost?1.2:surfId==='wet'?3.5:1); // what the road is made of, and a wet one shines more (js/detail.js)
  N=T.n;PX=T.px;PZ=T.pz;PY=T.py;TX=T.tx;TZ=T.tz;NX=T.nx;NZ=T.nz;HW=T.hw;RAIL=T.rail;
  EL=T.el?T.el.slice():Uint8Array.from(RAIL);ER=T.er?T.er.slice():Uint8Array.from(RAIL);SAFE=new Uint8Array(N);
  ARENA=typeof gameMode!=='undefined'&&gameMode==='battle';if(ARENA)for(let i=0;i<N;i++){if(EL[i]===3)EL[i]=0;if(ER[i]===3)ER[i]=0}
  SOLID=!!trackMeta(T).solid;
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
  if(shapeGround(T))paintGround(...TH.ground); // the land comes up to this track, and falls away at its open edges (js/scene.js)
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
  let pos=[],col=[],uv=[],dk=[];const c=new THREE.Color();
  const tri=(a,b,d,color,dir)=>{
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const g=color.length?color.slice():0; // three colours, one per corner, shade from one to the next
    if(nx*dir[0]+ny*dir[1]+nz*dir[2]<0){const t=b;b=d;d=t;if(g){g[1]=color[2];g[2]=color[1]}}
    for(const p of[a,b,d]){pos.push(p[0],p[1],p[2]);uv.push((p[0]+p[1])/24,(p[2]-p[1])/24)}
    for(let k=0;k<3;k++){c.set(g?g[k]:color).convertSRGBToLinear();col.push(c.r,c.g,c.b);dk.push(surf)}
  };
  let surf=0; // 1 while the faces being made are the driving surface (aDeck)
  const quad=(a,b,d,e,color,dir)=>{const g=color.length;tri(a,b,d,g?[color[0],color[1],color[2]]:color,dir);tri(a,d,e,g?[color[0],color[2],color[3]]:color,dir)},deckQuad=(...a)=>{surf=1;quad(...a);surf=0};
  const pt=(i,o,y=0)=>[PX[i]+NX[i]*o,y+PY[i]+yDeck[i],PZ[i]+NZ[i]*o];
  const UP=[0,1,0],DOWN=[0,-1,0];
  // the deck's two bands and its centre dashes, by what the road is made of at each sample (surfAt in js/core.js)
  // A road that is not asphalt (ROADS) takes its two bands from the bare earth of the look, has no dashes, and where
  // land lies beside it a worn shoulder instead of a painted curb; the curb stays where the edge is a drop.
  const earth=k=>hexMix(hexMix(TH.ground[0],RD.mix[0],RD.mix[1]),0,k),soft=!RD.paint,
    DECK={dry:RD.paint?[0x343a41,0x2e343b,0xf0e9d8]:[earth(0),earth(.07),0],wet:RD.paint?[0x252a30,0x1f2429,0xf0e9d8]:[earth(.34),earth(.4),0],
      snow:[0xe3e9ee,0xd6dee5,0x8aa1b4],ice:[0x9fc6de,0x92bbd5,0x3f78a3],frost:[0x5d94bd,0x528ab4,0]},deck=i=>frost?DECK.frost:DECK[surfAt(i).id]||DECK.dry;
  softRoad=soft;
  // corners: where the road turns hard enough for curbs (an earth road has them nowhere else)
  const bend=new Uint8Array(N);if(soft)for(let i=0;i<N;i++){const j=(i+BEND.span)%N,a=Math.abs(Math.atan2(TX[i]*TZ[j]-TZ[i]*TX[j],TX[i]*TX[j]+TZ[i]*TZ[j]));
    if(a>BEND.turn)for(let d=-BEND.lead;d<=BEND.span+BEND.lead;d++)bend[((i+d)%N+N)%N]=1}
  const SIDE=soft?[hexMix(TH.rock,TH.snow?0xe9eef2:TH.ground[0],.5),hexMix(TH.rock,0x1c1d20,.1),hexMix(TH.rock,0x1c1d20,.35)]:0;
  const worn=i=>soft&&!frost&&SURFKEYS.indexOf(surfAt(i).id)<2, // bare earth shows: not under snow or ice
    tones=i=>{const b=deck(i)[0];return[hexMix(b,TH.ground[0],RUT.edge),hexMix(b,0,RUT.dark),b,hexMix(b,TH.ground[0],RUT.crown)]};
  shoulderAt=i=>worn(i)?hexMix(deck(i)[0],TH.ground[0],RUT.fade):null;
  const TRIM_TOP=0xdcb47e,TRIM_SIDE=0xc79960,TRIM_BOT=0x966d3d,RAIL_SIDE=0xc89b62,RAIL_TOP=0xe4c28f,CURB_R=0xd93c2e,CURB_W=0xf6efe0;
  for(let i=0;i<N;i++){
    const j=(i+1)%N,hi=HW[i],hj=HW[j];
    if(i<3){ // crisp checkered start line
      for(let k=0;k<8;k++){const a=-1+k/4,b=-1+(k+1)/4;
        quad(pt(i,a*(hi-1.15)),pt(i,b*(hi-1.15)),pt(j,b*(hj-1.15)),pt(j,a*(hj-1.15)),(k+i)%2?0xf6f2e8:0x1e2228,UP)}
    }else if(worn(i)){ // an earth road, across: pale at its edges, dark in the two ruts the wheels have worn, paler again on the crown between them
      const t=tones(i),wi=hi-1.15,wj=hj-1.15;
      for(let k=0;k<RUT.at.length-1;k++){const a=RUT.at[k],b=RUT.at[k+1],ca=t[RUT.tone[k]],cb=t[RUT.tone[k+1]];
        deckQuad(pt(i,a*wi),pt(i,b*wi),pt(j,b*wj),pt(j,a*wj),[ca,cb,cb,ca],UP)}
    }else deckQuad(pt(i,-hi+1.15),pt(i,hi-1.15),pt(j,hj-1.15),pt(j,-hj+1.15),deck(i)[Math.floor(i/24)%2?0:1],UP);
    // Solid underside at y=-2.05 closes the deck so it casts a solid shadow
    quad(pt(i,-hi,-2.05),pt(i,hi,-2.05),pt(j,hj,-2.05),pt(j,-hj,-2.05),TRIM_BOT,DOWN);
    // Crisp warm off-white center dashes (pause cleanly inside the crossroads)
    if(RD.paint&&deck(i)[2]&&i%10<5&&i>3&&!insideOther(PX[i],PZ[i],i))quad(pt(i,-.17,.03),pt(i,.17,.03),pt(j,.17,.03),pt(j,-.17,.03),deck(i)[2],UP);
    const cc=Math.floor(i/3)%2?CURB_R:CURB_W;
    for(const s of[-1,1]){
      const out=[NX[i]*s,0,NZ[i]*s];
      const p0=pt(i,s*hi,0),p1=pt(j,s*hj,0),inX=insideOther((p0[0]+p1[0])*.5,(p0[2]+p1[2])*.5,i);
      if(inX){
        deckQuad(pt(i,s*hi),pt(i,s*(hi-1.15)),pt(j,s*(hj-1.15)),pt(j,s*hj),deck(i)[0],UP);
      }else if(RAIL[i]&&!soft&&ARENA){
        quad(pt(i,s*hi),pt(i,s*(hi-1.15)),pt(j,s*(hj-1.15)),pt(j,s*hj),TRIM_TOP,UP);
      }else{
        const e=s<0?EL[i]:ER[i];
        if(soft&&(e>=1||RAIL[i]||!bend[i])){ // an earth road runs out in a worn shoulder; it has curbs only in a corner with a drop beside it
          const ed=worn(i)?tones(i)[0]:deck(i)[0],sh=e>=2&&shoulderAt(i)||ed;
          deckQuad(pt(i,s*hi,.01),pt(i,s*(hi-1.15),.01),pt(j,s*(hj-1.15),.01),pt(j,s*hj,.01),[sh,ed,ed,sh],UP);
        }else{
        quad(pt(i,s*hi,.01),pt(i,s*(hi-.36),.01),pt(j,s*(hj-.36),.01),pt(j,s*hj,.01),TRIM_TOP,UP);
        quad(pt(i,s*(hi-.36),.028),pt(i,s*(hi-1.15),.028),pt(j,s*(hj-1.15),.028),pt(j,s*(hj-.36),.028),cc,UP);}
      }
      if(!inX){
        quad(pt(i,s*hi,0),pt(j,s*hj,0),pt(j,s*hj,-.36),pt(i,s*hi,-.36),SIDE?SIDE[0]:TRIM_TOP,out);
        quad(pt(i,s*hi,-.36),pt(j,s*hj,-.36),pt(j,s*hj,-1.72),pt(i,s*hi,-1.72),SIDE?SIDE[1+Math.floor(i/3)%2]:TRIM_SIDE,out);
        quad(pt(i,s*hi,-1.72),pt(j,s*hj,-1.72),pt(j,s*hj,-2.05),pt(i,s*hi,-2.05),SIDE?SIDE[2]:TRIM_BOT,out);
      }
      if(RAIL[i]&&!inX&&!soft&&ARENA){ // wooden toy track rail, in a battle arena only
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
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('aDeck',new THREE.Float32BufferAttribute(dk,1));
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
    if(CROSS[i]||!BRIDGE[i])continue; // the road lies on the ground: only a bridge stands on legs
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
// the deck carries the asphalt of js/detail.js: fine stones, a crack here and there, and a dull shine off the sun that a wet or icy road turns up (applyTheme in js/theme.js)
// What the road is made of, by the look (`road` in THEMES, js/theme.js; asphalt when it names none). paint: asphalt,
// with dashes and curbs. Otherwise top is its surface (js/detail.js) and mix the colour and share that is mixed into
// the bare earth of the look to give the road's own. Only the looks differ: grip is the weather's and the track's.
const ROADS={asphalt:{paint:true,top:'asphalt'},dirt:{top:'dirt',mix:[0x7a4f2c,.42]},gravel:{top:'gravel',mix:[0x5c5e62,.86]}};
// An earth road across its width (`at`: from one edge to the other, as shares of half its width; `tone`: which shade
// there: 0 edge, 1 rut, 2 the road's own, 3 crown). edge, crown and fade are how much of the bare ground is mixed in
// at the edges, on the crown and where the shoulder meets the land; dark is how much darker the ruts are. green is
// how far the rough ground beside it has turned to grass at its far side, from `mid` of the way out.
const RUT={at:[-1,-.74,-.5,-.26,0,.26,.5,.74,1],tone:[0,2,1,2,3,2,1,2,0],edge:.3,dark:.16,crown:.2,fade:.55,green:.7,mid:.4};
// Curbs on an earth road: where it turns more than `turn` radians within `span` samples, and `lead` samples either side.
const BEND={span:8,turn:.3,lead:5};
let softRoad=false; // the road now built is an earth road
let shoulderAt=i=>null; // the colour an earth road has where it meets the land at sample i (buildTrack sets it)
const roadU=detailUniforms('asphalt',true);
const roadMat=detailCoat(new THREE.MeshPhongMaterial({vertexColors:true,map:grain,specular:srgb(0xffffff),shininess:24}),roadU,'road');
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
  for(let i=0;i<N;i+=3){const dx=x-PX[i],dz=z-PZ[i],r=HW[i]+4+(EL[i]>=2||ER[i]>=2?VERGE:0);if(dx*dx+dz*dz>r*r)continue;
    const k=nearest(x,z,i,3),lat=(x-PX[k])*NX[k]+(z-PZ[k])*NZ[k];if(Math.abs(lat)>extOf(k,lat)+.2)continue;
    if(Math.abs((x-PX[k])*TX[k]+(z-PZ[k])*TZ[k])>SPACING*2)continue; // beside this sample, not far up or down the road from it: with rough ground the strip is wide, and a spot well past its end is not on it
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
// fence or the bank of rock beyond a land edge; 0 where the side is open or ends in a drop (a shore)
const barrierAt=(i,lat)=>{const e=edgeOf(i,lat);return ARENA?(e===2?HW[i]+VERGE:e===1||fenceAt(i)?HW[i]:0):fenceAt(i)?HW[i]:0}; // only a battle arena has walls; a race has the start fence and nothing else
// What stands beside and under the edges of the road: land (a strip of rough ground, its barrier and the bank under
// it), walls on one side only, and under every other edge the face of the cliff or the quay, down to the ground or
// the water. One mesh, in every look.
const edgeMat=detailCoat(new THREE.MeshPhongMaterial({vertexColors:true,specular:srgb(0xffffff),shininess:14}),landU,'land'); // the same ground and rock as the land (js/scene.js)
function buildEdges(){
  const pos=[],col=[],c=new THREE.Color();
  const tri=(a,b,d,color,dir)=>{
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    const g=color.length?color.slice():0; // three colours, one per corner, shade from one to the next
    if((uy*vz-uz*vy)*dir[0]+(uz*vx-ux*vz)*dir[1]+(ux*vy-uy*vx)*dir[2]<0){const t=b;b=d;d=t;if(g){g[1]=color[2];g[2]=color[1]}}
    for(const q of[a,b,d])pos.push(q[0],q[1],q[2]);
    for(let k=0;k<3;k++){c.set(g?g[k]:color).convertSRGBToLinear();col.push(c.r,c.g,c.b)}};
  const quad=(a,b,d,e,color,dir)=>{const g=color.length;tri(a,b,d,g?[color[0],color[1],color[2]]:color,dir);tri(a,d,e,g?[color[0],color[2],color[3]]:color,dir)};
  const pt=(i,o,y=0)=>[PX[i]+NX[i]*o,PY[i]+y,PZ[i]+NZ[i]*o],UP=[0,1,0];
  // on the land at that spot (a little into it, so no gap shows)
  const ramp=(i,o)=>{const q=pt(i,o);return[q[0],Math.min(landY(q[0],q[2]),q[1])-.06,q[2]]};
  // down to the ground or the water at that spot
  const foot=(i,o)=>{const q=pt(i,o);return[q[0],Math.min(groundAt(q[0],q[2]).y,q[1]-2.05)-1.5,q[2]]};
  // the rough ground beside the road is bare earth: the sand, soil or scree of the look (the dust off it has the same colour)
  const LAND=TH.snow?0xe9eef2:TH.ground[0],LAND2=TH.snow?0xdde5ea:hexMix(TH.ground[0],TH.ground[1],.22);
  const ROCK=TH.rock,ROCK2=hexMix(TH.rock,0x1c1d20,.18),ROCK_TOP=hexMix(TH.rock,0xffffff,.16),rockH=i=>1.1+1.1*Math.abs(Math.sin(i*1.31)*Math.sin(i*.47+2.1));
  const tone=q=>TH.snow?LAND:landTone(q[1]+.06); // where the rough ground meets the land it has the land's own colour there
  const BANK=TH.snow?0x8b959c:0x7a6248,QUAY=TH.snow?0x7f8990:0x858078,QUAY2=TH.snow?0x6f7980:0x74706a;
  const WALL=0xc89b62,WALL_TOP=0xe4c28f; // a wall on one side
  for(let i=0;i<N;i++){
    const j=(i+1)%N;
    for(const s of[-1,1]){
      const e=s<0?EL[i]:ER[i],hi=HW[i],hj=HW[j],out=[NX[i]*s,0,NZ[i]*s],inw=[-out[0],0,-out[2]];
      if(e>=2){
        const oi=hi+VERGE,oj=hj+VERGE;
        const sh=shoulderAt(i);
        if(sh){ // beside an earth road the rough ground runs from the colour of the road's shoulder to bare earth, and on to grass where the look has any
          const m=RUT.mid*VERGE,far=TH.dry?LAND2:hexMix(LAND,TH.ground[1],RUT.green);
          quad(pt(i,s*hi,-.04),pt(i,s*(hi+m),-.04),pt(j,s*(hj+m),-.04),pt(j,s*hj,-.04),[sh,LAND,LAND,sh],UP);
          quad(pt(i,s*(hi+m),-.04),pt(i,s*oi,-.04),pt(j,s*oj,-.04),pt(j,s*(hj+m),-.04),[LAND,far,far,LAND],UP);
        }else quad(pt(i,s*hi,-.04),pt(i,s*oi,-.04),pt(j,s*oj,-.04),pt(j,s*hj,-.04),Math.floor(i/8)%2?LAND:LAND2,UP);   // the rough ground
        if(e===2&&!ARENA){ // open land: the rough ground runs down to the land beyond it
          const far=TH.snow?LAND2:TH.dry?LAND2:hexMix(LAND,TH.ground[1],RUT.green),ri=ramp(i,s*(oi+OPEN.ramp)),rj=ramp(j,s*(oj+OPEN.ramp));
          quad(pt(i,s*oi,-.04),ri,rj,pt(j,s*oj,-.04),[far,tone(ri),tone(rj),far],UP);
        }else if(e===2){ // a ragged bank of rock at its far side
          const ri=rockH(i),rj=rockH(j),c=Math.floor(i/2)%3?ROCK:ROCK2;
          quad(pt(i,s*(oi-1.25)),pt(j,s*(oj-1.25)),pt(j,s*(oj-.75),rj),pt(i,s*(oi-.75),ri),c,inw);
          quad(pt(i,s*(oi-.75),ri),pt(j,s*(oj-.75),rj),pt(j,s*oj,rj*.8),pt(i,s*oi,ri*.8),ROCK_TOP,UP);
          quad(pt(i,s*oi,ri*.8),pt(j,s*oj,rj*.8),foot(j,s*oj),foot(i,s*oi),BANK,out);
        }else quad(pt(i,s*oi,-.04),pt(j,s*oj,-.04),foot(j,s*oj),foot(i,s*oi),Math.floor(i/6)%2?QUAY:QUAY2,out); // a shore: the face of the cliff under its far edge
      }else{
        if(!ARENA){ // a race has no walls: where one was, the land comes up to the road
          if((e===1||RAIL[i])&&!BRIDGE[i]&&!CROSS[i]){const sh=shoulderAt(i)||LAND,ri=ramp(i,s*(hi+OPEN.ramp)),rj=ramp(j,s*(hj+OPEN.ramp));
            quad(pt(i,s*hi,-.02),ri,rj,pt(j,s*hj,-.02),[sh,tone(ri),tone(rj),sh],UP)}
        }else if(softRoad&&(e===1||RAIL[i])){ // beside an earth road a wall is a ragged ridge of rock
          if(!CROSS[i]){const a=rockH(i)*.62+.25,b=rockH(j)*.62+.25,c=Math.floor(i/2)%3?ROCK:ROCK2;
            quad(pt(i,s*(hi-.6)),pt(j,s*(hj-.6)),pt(j,s*(hj-.28),b),pt(i,s*(hi-.28),a),c,inw);
            quad(pt(i,s*(hi-.28),a),pt(j,s*(hj-.28),b),pt(j,s*(hj+.3),b*.8),pt(i,s*(hi+.3),a*.8),ROCK_TOP,UP);
            quad(pt(i,s*(hi+.3),a*.8),pt(j,s*(hj+.3),b*.8),pt(j,s*hj,-.3),pt(i,s*hi,-.3),ROCK2,out)}
        }else if(e===1&&!RAIL[i]){ // a wall on this side only (walls on both sides are drawn with the road)
          const r1=hi-.42,r2=hj-.42,H=1.25;
          quad(pt(i,s*r1),pt(j,s*r2),pt(j,s*r2,H),pt(i,s*r1,H),WALL,inw);
          quad(pt(i,s*r1,H),pt(j,s*r2,H),pt(j,s*hj,H),pt(i,s*hi,H),WALL_TOP,UP);
          quad(pt(i,s*hi),pt(j,s*hj),pt(j,s*hj,H),pt(i,s*hi,H),WALL,out);
        }
        if(!BRIDGE[i])quad(pt(i,s*hi,-2.05),pt(j,s*hj,-2.05),foot(j,s*hj),foot(i,s*hi),Math.floor(i/6)%2?QUAY:QUAY2,out); // the face of the cliff or the quay under the edge, down to the ground
      }
    }
    // where land starts or stops, close the end of the strip
    for(const s of[-1,1]){const a=(s<0?EL:ER)[i]>=2,b=(s<0?EL:ER)[j]>=2;if(a===b)continue;const k=a?j:i,h=HW[k];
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
// how far from the middle of the road the drop is on that side of sample i: at the edge of the road, or beyond the
// rough ground of a shore; 0 where there is none
const dropEdge=(i,s)=>{const e=s<0?EL[i]:ER[i];return(e===0||e===3)&&!CROSS[i]&&!BRIDGE[i]?HW[i]+(e===3?VERGE:0):0};
const openEdge=(i,s)=>dropEdge(i,s)>0;
function buildRim(){
  const rp=[],rc=[],gp=[],gc=[],hot=new THREE.Color(),deep=new THREE.Color(),grit=new THREE.Color();
  hot.set(RIM.hot).convertSRGBToLinear().multiplyScalar(RIM.glow);deep.set(RIM.deep).convertSRGBToLinear();
  grit.set(TH.snow?0x8fa0ad:RIM.grit).convertSRGBToLinear();
  const pt=(i,o,y)=>[PX[i]+NX[i]*o,PY[i]+y,PZ[i]+NZ[i]*o];
  const put=(P,C,v,c,a)=>{P.push(v[0],v[1],v[2]);C.push(c.r,c.g,c.b,a)};
  const quad=(P,C,a,b,d,e)=>{for(const q of[a,b,d,a,d,e])put(P,C,q[0],q[1],q[2])};
  const lip=.05,drip=k=>RIM.drip[0]+(RIM.drip[1]-RIM.drip[0])*(.5+.5*Math.sin(k*1.7)*Math.sin(k*.37+1.3));
  for(let i=0;i<N;i++){
    const j=(i+1)%N;
    for(const s of[-1,1]){
      if(!openEdge(i,s))continue;
      const hi=dropEdge(i,s),hj=hi+HW[j]-HW[i],o=.05,endI=openEdge((i-1+N)%N,s)?1:0,endJ=openEdge(j,s)?1:0; // fades out where the open edge ends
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
