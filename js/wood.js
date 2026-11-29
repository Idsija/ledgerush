// Ledge Rush · The Wooden Playset theme: a wooden toy track on a model landscape board. A dark road between raised
// wooden edges on round wooden pillars, terraced hills cut like stacked plywood, cone trees, little block houses and a
// flat blue river, all on a board on a pale table. Everything here is made from simple shapes in code and is fitted
// to whatever track is loaded, hand-made or random. js/road.js, js/scene.js and js/theme.js call in here when TH.wood
// is set; the cars, crates and gems are the playroom's toy models (js/toy.js). Nothing here changes how the game plays.
const WOOD_FLOOR=FLOOR+1.1, // the top of the board, where the playroom floor is
  WOOD_STEP=3.2,           // the height of one terrace layer
  WOOD_BOARD=7,            // the board's thickness: below it is the table
  WOOD_RIVER=8.5,          // half the width of the river
  WOOD_MARGIN=44;          // board edge past the track's furthest point
const woodGroup=new THREE.Group();woodGroup.visible=false;scene.add(woodGroup);
const woodTrackGroup=new THREE.Group();woodGroup.add(woodTrackGroup);
// ---------- textures and materials ----------
const woodTex={};
// pale wood grain running along u, light enough to be tinted by the material colour
function woodGrainTex(){
  if(woodTex.grain)return woodTex.grain;
  const r=mulberry(4711),cv=document.createElement('canvas');cv.width=512;cv.height=128;const g=cv.getContext('2d');
  g.fillStyle='#f7e7cc';g.fillRect(0,0,512,128);
  for(let k=0;k<70;k++){const y=r()*128,a=.05+r()*.12,w=.6+r()*2.2,ph=r()*7,amp=1+r()*3;
    g.strokeStyle=r()<.7?`rgba(150,92,40,${a})`:`rgba(255,246,226,${a*1.4})`;g.lineWidth=w;g.beginPath();
    for(let x=-8;x<=520;x+=8){const yy=y+Math.sin(x*.012+ph)*amp+Math.sin(x*.041+ph*2)*amp*.3;x<0?g.moveTo(x,yy):g.lineTo(x,yy)}g.stroke()}
  for(let k=0;k<3;k++){const x=r()*512,y=r()*128;g.strokeStyle='rgba(140,82,36,.18)';g.lineWidth=1.2;g.beginPath();g.ellipse(x,y,9+r()*6,3+r()*2,0,0,7);g.stroke()} // a knot or two
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return woodTex.grain=t;
}
// soft speckle for the grass and the road; tinted by the material colour
function woodSpeckTex(seed,amt){
  const k='sp'+seed;if(woodTex[k])return woodTex[k];
  const r=mulberry(seed),t=canvasTex(256,(g,S)=>{g.fillStyle='#f2f2f2';g.fillRect(0,0,S,S);
    for(let n=0;n<amt;n++){const v=r()<.5?40:255;g.fillStyle=`rgba(${v},${v},${v},${.025+r()*.05})`;g.beginPath();g.arc(r()*S,r()*S,.6+r()*2.4,0,7);g.fill()}});
  t.anisotropy=8;return woodTex[k]=t;
}
function woodRiverTex(){
  if(woodTex.river)return woodTex.river;
  const r=mulberry(812),t=canvasTex(256,(g,S)=>{g.fillStyle='#ffffff';g.fillRect(0,0,S,S);
    for(let k=0;k<34;k++){g.strokeStyle=`rgba(255,255,255,${.5+r()*.5})`;g.fillStyle='rgba(205,232,250,.55)';const x=r()*S,y=r()*S,l=18+r()*44;
      g.lineWidth=2+r()*2.5;g.lineCap='round';g.strokeStyle=`rgba(190,225,248,${.6+r()*.4})`;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+4,y+l/2,x,y+l);g.stroke()}});
  t.anisotropy=4;return woodTex.river=t;
}
const woodMats={};
function woodMat(name){
  if(woodMats[name])return woodMats[name];
  const std=(o)=>new THREE.MeshStandardMaterial(Object.assign({metalness:0,envMapIntensity:.55},o));
  const grain=woodGrainTex();
  const M={
    rail:()=>std({map:grain,color:srgb(0xf7d7a6),roughness:.5}),        // birch edges of the track
    pillar:()=>std({map:grain,color:srgb(0xf3d09c),roughness:.55}),
    ply:()=>std({map:grain,color:srgb(0xf5d8a8),roughness:.7}),          // terrace and board edges
    under:()=>std({map:grain,color:srgb(0xb98a58),roughness:.8}),
    road:()=>std({map:woodSpeckTex(31,1400),vertexColors:true,roughness:.86,envMapIntensity:.25}),
    grass:()=>std({map:woodSpeckTex(57,900),vertexColors:true,roughness:.82,envMapIntensity:.3}),
    river:()=>std({map:woodRiverTex(),vertexColors:true,roughness:.18,envMapIntensity:.6}),
    table:()=>std({color:srgb(0xf3e9d8),roughness:.95,envMapIntensity:.2}),
    tree:()=>std({color:srgb(0xffffff),roughness:.62}),
    trunk:()=>std({map:grain,color:srgb(0x8a5a32),roughness:.7}),
    house:()=>std({map:grain,color:srgb(0x8a4a2e),roughness:.62}),
    roof:()=>std({map:grain,color:srgb(0x55575c),roughness:.55}),
    door:()=>std({color:srgb(0x3a2418),roughness:.6}),
    bush:()=>std({color:srgb(0xffffff),roughness:.6}),
    check:()=>std({map:checkerTex().clone(),roughness:.6})};
  return woodMats[name]=M[name]();
}
// ---------- the board's height field: terraced hills fitted to the track ----------
// h is the height above the board top, in grid cells of WF.c; the terraces are its contours every WOOD_STEP
let WF=null;
function woodField(T){
  if(WF&&WF.T===T)return WF;
  const r=mulberry(9001+(T.seed||0)*29);
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
  for(let i=0;i<T.n;i++){x0=Math.min(x0,T.px[i]-T.hw[i]);x1=Math.max(x1,T.px[i]+T.hw[i]);z0=Math.min(z0,T.pz[i]-T.hw[i]);z1=Math.max(z1,T.pz[i]+T.hw[i])}
  x0-=WOOD_MARGIN;x1+=WOOD_MARGIN;z0-=WOOD_MARGIN;z1+=WOOD_MARGIN;
  const c=2.5,nx=Math.ceil((x1-x0)/c)+1,nz=Math.ceil((z1-z0)/c)+1,h=new Float32Array(nx*nz);
  x1=x0+(nx-1)*c;z1=z0+(nz-1)*c;
  // hills: soft round blobs with a little wobble, kept off the river
  const blobs=[],area=(x1-x0)*(z1-z0),want=Math.round(clamp(area/9000,6,16));
  for(let k=0;k<400&&blobs.length<want;k++){
    const x=x0+r()*(x1-x0),z=z0+r()*(z1-z0);
    if(Math.abs(x-riverX(z))<WOOD_RIVER+18)continue;
    blobs.push({x,z,R:24+r()*34,H:9+r()*17,a:r()*6,w:.12+r()*.16});
  }
  // the lowest road over each spot: hills stay WOOD_STEP*1.2 under the deck and step down toward the road
  const S=[];for(let i=0;i<T.n;i+=2)S.push(i);
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=x0+i*c,z=z0+j*c;let v=0;
    for(const b of blobs){const dx=x-b.x,dz=z-b.z,ang=Math.atan2(dz,dx),R=b.R*(1+b.w*Math.sin(ang*3+b.a)+b.w*.6*Math.cos(ang*5-b.a)),d=Math.hypot(dx,dz)/R;
      if(d<1){const s=1-d*d;v=Math.max(v,b.H*s*(1.25-.25*s))}}
    const rd=Math.abs(x-riverX(z))-WOOD_RIVER;v*=clamp((rd-3)/14,0,1); // the river runs on the board itself
    const edge=Math.min(x-x0,x1-x,z-z0,z1-z);v*=clamp((edge-4)/10,0,1);  // and the board's edge stays flat
    if(v>0)for(const k of S){const dx=x-T.px[k],dz=z-T.pz[k],dd=dx*dx+dz*dz,lim=T.hw[k]+60;if(dd>lim*lim)continue;
      const cap=T.py[k]-WOOD_FLOOR-3.4+Math.max(0,Math.sqrt(dd)-T.hw[k]-2.5)*.75;if(cap<v)v=Math.max(0,cap)}
    h[j*nx+i]=v;
  }
  return WF={T,x0,z0,x1,z1,c,nx,nz,h};
}
function woodH(x,z){
  const F=WF;if(!F)return 0;
  const fx=(x-F.x0)/F.c,fz=(z-F.z0)/F.c;if(fx<0||fz<0||fx>F.nx-1||fz>F.nz-1)return 0;
  const i=Math.min(F.nx-2,fx|0),j=Math.min(F.nz-2,fz|0),u=fx-i,v=fz-j,h=F.h,n=F.nx;
  return(h[j*n+i]*(1-u)+h[j*n+i+1]*u)*(1-v)+(h[(j+1)*n+i]*(1-u)+h[(j+1)*n+i+1]*u)*v;
}
const woodOnBoard=(x,z)=>WF&&x>=WF.x0&&x<=WF.x1&&z>=WF.z0&&z<=WF.z1;
const woodRiverAt=(x,z)=>woodOnBoard(x,z)&&Math.abs(x-riverX(z))<WOOD_RIVER;
// the ground under a point: a terrace top, the river, or the table past the board's edge
function woodGround(x,z){
  if(!woodOnBoard(x,z))return{y:WOOD_FLOOR-WOOD_BOARD,water:false,onBoard:false};
  if(woodRiverAt(x,z))return{y:WOOD_FLOOR,water:true,onBoard:true};
  return{y:WOOD_FLOOR+Math.floor(woodH(x,z)/WOOD_STEP+1e-4)*WOOD_STEP,water:false,onBoard:true};
}
// ---------- geometry helpers ----------
// a mesh builder: triangles with their own normals, uvs and colours
function woodGeo(){const pos=[],nor=[],uv=[],col=[];const c=new THREE.Color();let cr=1,cg=1,cb=1;
  return{pos,
    color(hex){c.set(hex).convertSRGBToLinear();cr=c.r;cg=c.g;cb=c.b},
    v(p,n,t){pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2]);uv.push(t[0],t[1]);col.push(cr,cg,cb)},
    // a triangle wound to face along `face` (the first vertex's normal if not given)
    tri(a,b,d,na,nb,nd,ta,tb,td,face){const f=face||na,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      if((uy*vz-uz*vy)*f[0]+(uz*vx-ux*vz)*f[1]+(ux*vy-uy*vx)*f[2]<0){this.v(a,na,ta);this.v(d,nd,td);this.v(b,nb,tb)}else{this.v(a,na,ta);this.v(b,nb,tb);this.v(d,nd,td)}},
    quad(a,b,d,e,na,nb,nd,ne,ta,tb,td,te,face){this.tri(a,b,d,na,nb,nd,ta,tb,td,face);this.tri(a,d,e,na,nd,ne,ta,td,te,face)},
    mesh(mat,parent){if(!pos.length)return null;const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeBoundingSphere();
      const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;parent.add(m);return m}}}
// ---------- the road ----------
// A dark road between rounded wooden edges: a low lip where the road is open, a tall wooden wall where it has a rail,
// easing from one to the other. Called by buildTrack (js/road.js) in place of the paper road; pt and insideOther come from there.
const WOOD_OUT=.75,WOOD_DECK=1.7; // the wooden edge reaches this far past the road edge; the deck's depth
function woodRoad({pt,insideOther}){
  const T=curTrack;woodField(T);
  const road=woodGeo(),rail=woodGeo(),under=woodGeo();
  // the edge at each sample: a low lip on open road, a wall where the road has a rail (its inner face where the
  // rail stops the cars), eased from one to the other over a few samples. [height, inner reach]
  const H=new Float32Array(N),IN=new Float32Array(N);
  for(let i=0;i<N;i++){let a=0,b=0;for(let k=-3;k<=3;k++){const r=RAIL[((i+k)%N+N)%N];a+=r?1.35:.3;b+=r?.38:.22}H[i]=a/7;IN[i]=b/7}
  // the edge's cross-section: [lateral offset from the road edge (in is negative), height, normal out, normal up, v]
  const prof=(h,inn)=>{const R=Math.min(.36,h*.85),p=[];
    p.push([-inn,0,-1,0]);p.push([-inn,h-R,-1,0]);
    for(let k=1;k<=4;k++){const a=Math.PI-k/4*Math.PI/2;p.push([-inn+R+Math.cos(a)*R,h-R+Math.sin(a)*R,Math.cos(a),Math.sin(a)])}
    for(let k=0;k<=4;k++){const a=Math.PI/2-k/4*Math.PI/2;p.push([WOOD_OUT-R+Math.cos(a)*R,h-R+Math.sin(a)*R,Math.cos(a),Math.sin(a)])}
    p.push([WOOD_OUT,-WOOD_DECK,1,0]);
    let v=0;p[0].push(0);for(let k=1;k<p.length;k++){v+=Math.hypot(p[k][0]-p[k-1][0],p[k][1]-p[k-1][1]);p[k].push(v/3)}return p};
  const U=SPACING/9,UP=[0,1,0]; // grain repeats along the road
  for(let i=0;i<N;i++){
    const j=(i+1)%N,hi=HW[i],hj=HW[j],u0=i*U,u1=(i+1)*U;
    // the road surface, chequered over the start line
    const steps=i<3?8:1;
    for(let k=0;k<steps;k++){const a=-1+2*k/steps,b=-1+2*(k+1)/steps;
      road.color(i<3?((k+i)%2?0xf3efe6:0x1f2126):0x3d3f45);
      const P=[pt(i,a*hi),pt(i,b*hi),pt(j,b*hj),pt(j,a*hj)];
      road.quad(...P,UP,UP,UP,UP,...P.map(p=>[p[0]/9,p[2]/9]))}
    // the underside
    {const o=WOOD_OUT,P=[pt(i,-hi-o,-WOOD_DECK),pt(i,hi+o,-WOOD_DECK),pt(j,hj+o,-WOOD_DECK),pt(j,-hj-o,-WOOD_DECK)],D=[0,-1,0];
      under.quad(...P,D,D,D,D,[u0,0],[u0,hi/4],[u1,hj/4],[u1,0])}
    for(const s of[-1,1]){
      const p0=pt(i,s*hi),p1=pt(j,s*hj);
      if(insideOther((p0[0]+p1[0])/2,(p0[2]+p1[2])/2,i))continue; // inside a flat crossroads: road right to the edge, no lip
      const A=prof(H[i],IN[i]),B=prof(H[j],IN[j]);
      const w=(k,o,y,nl,ny)=>[pt(k,s*(HW[k]+o),y),[NX[k]*s*nl,ny,NZ[k]*s*nl]];
      for(let q=0;q<A.length-1;q++){
        const[a0,na0]=w(i,A[q][0],A[q][1],A[q][2],A[q][3]),[a1,na1]=w(i,A[q+1][0],A[q+1][1],A[q+1][2],A[q+1][3]);
        const[b0,nb0]=w(j,B[q][0],B[q][1],B[q][2],B[q][3]),[b1,nb1]=w(j,B[q+1][0],B[q+1][1],B[q+1][2],B[q+1][3]);
        const face=[na0[0]+na1[0],na0[1]+na1[1],na0[2]+na1[2]];
        rail.quad(a0,b0,b1,a1,na0,nb0,nb1,na1,[u0,A[q][4]],[u1,B[q][4]],[u1,B[q+1][4]],[u0,A[q+1][4]],face);
      }
    }
  }
  road.mesh(woodMat('road'),trackGroup);rail.mesh(woodMat('rail'),trackGroup);under.mesh(woodMat('under'),trackGroup);
  woodGantry(trackGroup);
  woodPillars(T);
}
// round wooden pillars under the road, standing on whatever terrace is below
function woodPillars(T){
  const onLower=(x,z,i)=>{for(let j=0;j<N;j+=2){if(circDist(N,i,j)<30||PY[j]>PY[i]-1)continue;
    const dx=x-PX[j],dz=z-PZ[j];if(dx*dx+dz*dz<(HW[j]+4)**2)return true}return false};
  const list=[];
  for(let i=6;i<N;i+=19){
    if(CROSS[i]||onLower(PX[i],PZ[i],i))continue;
    const g=woodGround(PX[i],PZ[i]),top=PY[i]-WOOD_DECK,H=top-g.y;if(H<1.2)continue;
    list.push([PX[i],g.y,PZ[i],H,clamp(HW[i]*.2,1.35,1.8)]);
  }
  if(!list.length)return;
  const shaft=new THREE.CylinderGeometry(1,1,1,24).translate(0,.5,0),cap=new THREE.CylinderGeometry(1,1,1,24).translate(0,.5,0);
  const ims=[[shaft,woodMat('pillar')],[cap,woodMat('rail')],[cap,woodMat('rail')]].map(([g,m])=>{const im=new THREE.InstancedMesh(g,m,list.length);im.castShadow=im.receiveShadow=true;trackGroup.add(im);return im});
  const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sv=new THREE.Vector3();
  list.forEach(([x,y,z,H,R],k)=>{
    mx.compose(v.set(x,y,z),q,sv.set(R,H,R));ims[0].setMatrixAt(k,mx);
    mx.compose(v.set(x,y+H-.55,z),q,sv.set(R*1.35,.55,R*1.35));ims[1].setMatrixAt(k,mx); // a wider collar under the deck
    mx.compose(v.set(x,y,z),q,sv.set(R*1.3,.4,R*1.3));ims[2].setMatrixAt(k,mx)}); // and a foot
}
// the start gantry: two round wooden posts and a chequered banner over the line at sample 0
function woodGantry(parent){
  const hw0=HW[0]+.4,g=new THREE.Group();g.position.set(PX[0],PY[0],PZ[0]);g.rotation.y=Math.atan2(TX[0],TZ[0]);
  const postG=new THREE.CylinderGeometry(.42,.42,10,18);
  for(const s of[-1,1]){const p=new THREE.Mesh(postG,woodMat('pillar'));p.position.set(s*hw0,5,0);p.castShadow=true;g.add(p);
    const k=new THREE.Mesh(new THREE.SphereGeometry(.62,18,12),woodMat('rail'));k.position.set(s*hw0,10.1,0);k.castShadow=true;g.add(k)}
  const t=woodMat('check').map;t.needsUpdate=true;t.repeat.set(hw0*2/2.2,1);
  const ban=new THREE.Mesh(new THREE.BoxGeometry(hw0*2,1.9,.3),woodMat('check'));ban.position.y=8.6;ban.castShadow=true;g.add(ban);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,hw0*2,14).rotateZ(Math.PI/2),woodMat('rail'));beam.position.y=9.75;g.add(beam);
  parent.add(g);
}
// ---------- the board around a track ----------
const TERRACE_GREENS=[0x4f9338,0x55983b,0x5a9c3e,0x60a042,0x65a445,0x6aa848,0x6fab4b,0x74ae4e];
function buildWoodScenery(T){
  for(const o of[...woodTrackGroup.children]){woodTrackGroup.remove(o);o.traverse(m=>{if(m.geometry&&!m.geometry.userData.keep)m.geometry.dispose()})}
  const F=woodField(T),r=mulberry(733+(T.seed||0)*11),{x0,z0,x1,z1,c,nx,nz,h}=F,BW=x1-x0,BD=z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2;
  // the board: grass on top, plywood edges, and a pale table under it
  const top=woodGeo();top.color(TERRACE_GREENS[0]);
  {const P=[[x0,WOOD_FLOOR,z0],[x1,WOOD_FLOOR,z0],[x1,WOOD_FLOOR,z1],[x0,WOOD_FLOOR,z1]],U=[0,1,0];top.quad(...P,U,U,U,U,...P.map(p=>[p[0]/14,p[2]/14]))}
  const edge=woodGeo(),yb=WOOD_FLOOR-WOOD_BOARD;
  for(const[a,b,n]of[[[x0,z0],[x1,z0],[0,0,-1]],[[x1,z0],[x1,z1],[1,0,0]],[[x1,z1],[x0,z1],[0,0,1]],[[x0,z1],[x0,z0],[-1,0,0]]]){
    const L=Math.hypot(b[0]-a[0],b[1]-a[1])/10;
    edge.quad([a[0],WOOD_FLOOR,a[1]],[b[0],WOOD_FLOOR,b[1]],[b[0],yb,b[1]],[a[0],yb,a[1]],n,n,n,n,[0,0],[L,0],[L,WOOD_BOARD/10],[0,WOOD_BOARD/10])}
  const table=new THREE.Mesh(new THREE.PlaneGeometry(3000,3000).rotateX(-Math.PI/2),woodMat('table'));table.position.set(cx,yb,cz);table.receiveShadow=true;woodTrackGroup.add(table);
  // terraces: for each layer, the cells where the height field reaches it (marching squares), with plywood sides
  const K=Math.floor(Math.max(...h)/WOOD_STEP);
  const at=(i,j)=>h[j*nx+i],gx=(i,j)=>(at(Math.min(nx-1,i+1),j)-at(Math.max(0,i-1),j)),gz=(i,j)=>(at(i,Math.min(nz-1,j+1))-at(i,Math.max(0,j-1)));
  for(let L=1;L<=K;L++){
    const lv=L*WOOD_STEP,y=WOOD_FLOOR+lv,yl=y-WOOD_STEP;top.color(TERRACE_GREENS[Math.min(L,TERRACE_GREENS.length-1)]);
    for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){
      const C=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]],V=C.map(([a,b])=>at(a,b));
      if(V.every(v=>v<lv))continue;
      const covered=V.every(v=>v>=lv+WOOD_STEP);if(covered&&L<K)continue; // under the next layer
      const poly=[];
      for(let k=0;k<4;k++){const a=C[k],b=C[(k+1)%4],va=V[k],vb=V[(k+1)%4];
        if(va>=lv)poly.push({x:x0+a[0]*c,z:z0+a[1]*c,cross:false});
        if((va>=lv)!==(vb>=lv)){const t=(lv-va)/(vb-va),gxa=gx(...a),gza=gz(...a),gxb=gx(...b),gzb=gz(...b);
          poly.push({x:x0+(a[0]+(b[0]-a[0])*t)*c,z:z0+(a[1]+(b[1]-a[1])*t)*c,cross:true,nx:-(gxa+(gxb-gxa)*t),nz:-(gza+(gzb-gza)*t)})}}
      const U=[0,1,0];
      for(let k=1;k<poly.length-1;k++){const a=poly[0],b=poly[k],d=poly[k+1];
        top.tri([a.x,y,a.z],[b.x,y,b.z],[d.x,y,d.z],U,U,U,[a.x/14,a.z/14],[b.x/14,b.z/14],[d.x/14,d.z/14])}
      for(let k=0;k<poly.length;k++){const a=poly[k],b=poly[(k+1)%poly.length];if(!a.cross||!b.cross)continue;
        const na=norm2(a.nx,a.nz),nb=norm2(b.nx,b.nz),face=[(na[0]+nb[0]),0,(na[1]+nb[1])];
        const ua=(a.x+a.z)/10,ub=(b.x+b.z)/10;
        edge.quad([a.x,y,a.z],[b.x,y,b.z],[b.x,yl,b.z],[a.x,yl,a.z],[na[0],0,na[1]],[nb[0],0,nb[1]],[nb[0],0,nb[1]],[na[0],0,na[1]],[ua,y/10],[ub,y/10],[ub,yl/10],[ua,yl/10],face)}
    }
  }
  top.mesh(woodMat('grass'),woodTrackGroup);edge.mesh(woodMat('ply'),woodTrackGroup);
  // the river: a flat blue ribbon with paler edges, laid on the board
  {const g=woodGeo(),steps=Math.ceil(BD/3),cols=[0x9ad3f2,0x56aee6,0x3f9adf,0x3f9adf,0x56aee6,0x9ad3f2],offs=[-1,-.86,-.45,.45,.86,1];let prev=null;
    for(let k=0;k<=steps;k++){const z=z0+BD*k/steps,x=riverX(z),dx=(riverX(z+1)-riverX(z-1))/2,l=Math.hypot(dx,1),nxr=1/l,nzr=-dx/l;
      const row=offs.map(o=>[clamp(x+nxr*o*WOOD_RIVER,x0,x1),WOOD_FLOOR+.07,clamp(z+nzr*o*WOOD_RIVER,z0,z1)]);
      const inB=x>x0-WOOD_RIVER&&x<x1+WOOD_RIVER;
      if(prev&&inB&&prev.inB)for(let q=0;q<5;q++){const U=[0,1,0];
        g.color(cols[q]);g.v(prev.row[q],U,[(q)/5,prev.z/22]);g.color(cols[q]);g.v(row[q],U,[q/5,z/22]);g.color(cols[q+1]);g.v(row[q+1],U,[(q+1)/5,z/22]);
        g.color(cols[q]);g.v(prev.row[q],U,[q/5,prev.z/22]);g.color(cols[q+1]);g.v(row[q+1],U,[(q+1)/5,z/22]);g.color(cols[q+1]);g.v(prev.row[q+1],U,[(q+1)/5,prev.z/22])}
      prev={row,z,inB}}
    const m=g.mesh(woodMat('river'),woodTrackGroup);if(m){m.castShadow=false;woodTrackGroup.userData.river=woodMat('river').map}}
  // what stands on the board: trees in groves, little houses and round bushes, clear of the road and the river
  const near=(x,z,pad)=>{for(let i=0;i<N;i+=3){const dx=x-PX[i],dz=z-PZ[i],l=HW[i]+pad;if(dx*dx+dz*dz<l*l)return true}return false};
  const flat=(x,z,R)=>{const y=woodGround(x,z).y;for(let k=0;k<6;k++){const a=k/6*Math.PI*2,g=woodGround(x+Math.cos(a)*R,z+Math.sin(a)*R);if(g.water||!g.onBoard||Math.abs(g.y-y)>.01)return false}return true};
  const free=(x,z,R,pad)=>!woodRiverAt(x,z)&&Math.abs(x-riverX(z))>WOOD_RIVER+R&&!near(x,z,pad)&&flat(x,z,R)&&x>x0+R&&x<x1-R&&z>z0+R&&z<z1-R;
  const trees=[],houses=[],bushes=[],taken=[];
  const clear=(x,z,R)=>taken.every(([a,b,s])=>Math.hypot(x-a,z-b)>R+s);
  for(let k=0;k<400&&houses.length<Math.round(clamp(BW*BD/16000,5,10));k++){
    const x=x0+r()*BW,z=z0+r()*BD;if(!free(x,z,8,10)||!near(x,z,46)||!clear(x,z,10))continue;
    houses.push([x,woodGround(x,z).y,z,r()*Math.PI*2,1.2+r()*.35]);taken.push([x,z,9])}
  const groves=[];
  for(let k=0;k<300&&groves.length<Math.round(clamp(BW*BD/7000,10,24));k++){const x=x0+r()*BW,z=z0+r()*BD;if(near(x,z,10)||woodRiverAt(x,z))continue;groves.push([x,z])}
  for(const[gx0,gz0]of groves){let n=2+(r()*5|0);
    for(let a=0;a<30&&n>0;a++){const x=gx0+(r()-.5)*30,z=gz0+(r()-.5)*30,s=1.05+r()*.6;
      if(!free(x,z,2.6*s,4.5)||!clear(x,z,3*s))continue;trees.push([x,woodGround(x,z).y,z,s,r()]);taken.push([x,z,2.8*s]);n--}}
  for(let k=0;k<500&&bushes.length<40;k++){const x=x0+r()*BW,z=z0+r()*BD,s=.8+r()*.9;
    if(!free(x,z,1.6*s,3.5)||!clear(x,z,1.8*s))continue;const y=woodGround(x,z).y;
    for(let q=0;q<1+(r()*3|0);q++)bushes.push([x+(r()-.5)*2.6*s,y,z+(r()-.5)*2.6*s,s*(.7+r()*.5)]);taken.push([x,z,2.4*s])}
  woodTrees(trees,r);woodHouses(houses);woodBushes(bushes,r);
}
const norm2=(x,z)=>{const l=Math.hypot(x,z)||1;return[x/l,z/l]};
// cone trees: three soft tiers on a short trunk (a lathe), two shades of green
const woodTreeG=(()=>{const P=[[0,9.6],[.5,9.1],[1.55,7.2],[1.85,6.55],[1.5,6.4],[2.25,4.7],[2.6,3.9],[2.2,3.75],[2.95,2.2],[3.15,1.55],[2.6,1.3],[.6,1.25]].reverse().map(([x,y])=>new THREE.Vector2(x,y)); // bottom to top, so the faces look outward
  const g=new THREE.LatheGeometry(P,20);g.userData.keep=true;return g})();
const woodTrunkG=(()=>{const g=new THREE.CylinderGeometry(.42,.55,1.6,12).translate(0,.8,0);g.userData.keep=true;return g})();
function woodTrees(list,r){
  if(!list.length)return;
  const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),eu=new THREE.Euler(),v=new THREE.Vector3(),sv=new THREE.Vector3(),c=new THREE.Color();
  const crowns=new THREE.InstancedMesh(woodTreeG,woodMat('tree'),list.length),trunks=new THREE.InstancedMesh(woodTrunkG,woodMat('trunk'),list.length);
  const GREENS=[0x2f6b3a,0x3a7a40,0x2b6236,0x447f45];
  list.forEach(([x,y,z,s,t],k)=>{q.setFromEuler(eu.set(0,t*7,0));const sy=s*(.9+t*.35);
    mx.compose(v.set(x,y,z),q,sv.set(s,sy,s));crowns.setMatrixAt(k,mx);trunks.setMatrixAt(k,mx);
    crowns.setColorAt(k,c.set(GREENS[k%GREENS.length]).convertSRGBToLinear())});
  for(const m of[crowns,trunks]){m.castShadow=m.receiveShadow=true;woodTrackGroup.add(m)}
}
// block houses: dark wooden walls under a grey pitched roof with an overhang, and a door
const woodHouseG=(()=>{
  const walls=new THREE.BoxGeometry(6,3.6,4.6).translate(0,1.8,0);
  const roof=(()=>{const s=new THREE.Shape();s.moveTo(-3.05,0);s.lineTo(0,2.3);s.lineTo(3.05,0);s.lineTo(2.75,-.25);s.lineTo(0,1.9);s.lineTo(-2.75,-.25);s.closePath();
    const g=new THREE.ExtrudeGeometry(s,{depth:5.6,bevelEnabled:false});g.translate(0,3.55,-2.8);g.rotateY(Math.PI/2);return g})();
  const gable=(()=>{const s=new THREE.Shape();s.moveTo(-2.3,0);s.lineTo(0,1.8);s.lineTo(2.3,0);s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:5.96,bevelEnabled:false});
    g.translate(0,3.6,-2.98);g.rotateY(Math.PI/2);return g})();
  const door=new THREE.BoxGeometry(1.1,2,.12).translate(0,1,2.33).rotateY(Math.PI/2).translate(0,0,0);
  for(const g of[walls,roof,gable,door])g.userData.keep=true;
  return{walls,roof,gable,door};
})();
function woodHouses(list){
  if(!list.length)return;
  const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),eu=new THREE.Euler(),v=new THREE.Vector3(),sv=new THREE.Vector3();
  const H=woodHouseG,parts=[[H.walls,'house'],[H.gable,'house'],[H.roof,'roof'],[H.door,'door']].map(([g,m])=>{const im=new THREE.InstancedMesh(g,woodMat(m),list.length);im.castShadow=im.receiveShadow=true;woodTrackGroup.add(im);return im});
  list.forEach(([x,y,z,a,s],k)=>{q.setFromEuler(eu.set(0,a,0));mx.compose(v.set(x,y,z),q,sv.set(s,s,s));for(const p of parts)p.setMatrixAt(k,mx)});
}
const woodBushG=(()=>{const g=new THREE.IcosahedronGeometry(1.25,3).translate(0,.95,0);g.userData.keep=true;return g})();
function woodBushes(list,r){
  if(!list.length)return;
  const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sv=new THREE.Vector3(),c=new THREE.Color();
  const im=new THREE.InstancedMesh(woodBushG,woodMat('bush'),list.length);
  list.forEach(([x,y,z,s],k)=>{mx.compose(v.set(x,y,z),q,sv.set(s,s*.9,s));im.setMatrixAt(k,mx);im.setColorAt(k,c.set(k%3?0x5fa346:0x4e9440).convertSRGBToLinear())});
  im.castShadow=im.receiveShadow=true;woodTrackGroup.add(im);
}
// ---------- switching ----------
let woodEnv=null;
function woodApply(on){
  woodGroup.visible=on;
  if(!on)return;
  ground.visible=water.visible=cloudGroup.visible=false;
  scene.environment=toyEnvMap();
  const pg=toyPuffG;for(const p of puffs)if(p.m.geometry!==pg){p.m.geometry=pg;p.m.material.flatShading=false;p.m.material.needsUpdate=true}
}
// the river flows; called from themeTick (js/theme.js)
function woodTick(dt){const t=woodTrackGroup.userData.river;if(t)t.offset.y=(t.offset.y-dt*.06)%1}
