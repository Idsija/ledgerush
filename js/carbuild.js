// Ledge Rush · Builds the cars from their blueprints (js/blueprints.js): a lofted body shell with real wheel arches,
// a glass greenhouse with painted pillars and roof, detailed wheels (tread, rim, brake disc and caliper) and the
// small parts (lamps, bumpers, grilles, wings, mirrors, cages, stripes). Every part names a material ('paint', 'glass',
// 'trim', ...) and the theme picks the actual material (carMats), so one blueprint serves every scenery and colour.
// ================= geometry helpers =================
// collects triangles per material name; build() turns each list into a non-indexed geometry with crease-aware normals
function partSink(){
  const by={};
  const tri=(m,a,b,c)=>{(by[m]||(by[m]=[])).push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2])};
  return{by,loose:{},tri,quad:(m,a,b,c,d)=>{tri(m,a,b,c);tri(m,a,c,d)}};
}
// normals smoothed across edges flatter than `ang` (radians) and kept sharp across creases, like Blender's auto smooth
function smoothGeo(arr,ang=.75,ao=null){
  const n=arr.length/9,fn=new Float32Array(n*3),fa=new Float32Array(n*3),cos=Math.cos(ang),key=new Map(),K=k=>Math.round(arr[k]*1e3)+','+Math.round(arr[k+1]*1e3)+','+Math.round(arr[k+2]*1e3);
  for(let f=0;f<n;f++){const o=f*9,ux=arr[o+3]-arr[o],uy=arr[o+4]-arr[o+1],uz=arr[o+5]-arr[o+2],vx=arr[o+6]-arr[o],vy=arr[o+7]-arr[o+1],vz=arr[o+8]-arr[o+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.hypot(x,y,z)||1;fa[f*3]=x;fa[f*3+1]=y;fa[f*3+2]=z;fn[f*3]=x/l;fn[f*3+1]=y/l;fn[f*3+2]=z/l;
    for(let v=0;v<3;v++){const k=K(o+v*3);let l2=key.get(k);if(!l2)key.set(k,l2=[]);l2.push(f)}}
  const nor=new Float32Array(arr.length);
  for(let f=0;f<n;f++)for(let v=0;v<3;v++){const o=f*9+v*3,list=key.get(K(o));let x=0,y=0,z=0;
    for(const g of list)if(fn[f*3]*fn[g*3]+fn[f*3+1]*fn[g*3+1]+fn[f*3+2]*fn[g*3+2]>cos){x+=fa[g*3];y+=fa[g*3+1];z+=fa[g*3+2]}
    const l=Math.hypot(x,y,z)||1;nor[o]=x/l;nor[o+1]=y/l;nor[o+2]=z/l}
  // vertex colours: 1 is the material's own colour; ao(x, y, z, ny) darkens the parts light hardly reaches
  const col=new Float32Array(arr.length);for(let k=0;k<arr.length;k+=3){const v=ao?ao(arr[k],arr[k+1],arr[k+2],nor[k+1]):1;col[k]=col[k+1]=col[k+2]=v}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(arr),3));
  g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*6),2));
  g.computeBoundingSphere();return g;
}
// a quad facing away from point c (so every loft comes out with its faces pointing outward, whatever the ring order)
function outQuad(S,m,a,b,c2,d,c){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,mx=(a[0]+c2[0])/2-c[0],my=(a[1]+c2[1])/2-c[1],mz=(a[2]+c2[2])/2-c[2];
  if(nx*mx+ny*my+nz*mz>=0)S.quad(m,a,b,c2,d);else S.quad(m,a,d,c2,b);
}
const centroid=r=>{let x=0,y=0,z=0;for(const p of r){x+=p[0];y+=p[1];z+=p[2]}return[x/r.length,y/r.length,z/r.length]};
// skin a list of rings (same point count). mat(i,j) names the material of the quad between ring i and i+1, points j and j+1.
// caps: fill the first/last ring as a flat fan. inside: a point the surface should face away from (default: each ring's centre)
function loft(S,rings,mat,{closed=true,caps=true,inside=null}={}){
  const n=rings.length,m=rings[0].length,cs=rings.map(centroid),M=typeof mat==='function'?mat:()=>mat;
  for(let i=0;i<n-1;i++){const c=inside||[(cs[i][0]+cs[i+1][0])/2,(cs[i][1]+cs[i+1][1])/2,(cs[i][2]+cs[i+1][2])/2];
    for(let j=0;j<(closed?m:m-1);j++){const j2=(j+1)%m;outQuad(S,M(i,j),rings[i][j],rings[i][j2],rings[i+1][j2],rings[i+1][j],c)}}
  if(caps)for(const[i,o]of[[0,1],[n-1,n-2]]){const c=cs[i],away=cs[o],mm=M(i===0?0:n-2,-1);
    for(let j=0;j<m;j++){const a=rings[i][j],b=rings[i][(j+1)%m];
      // the cap faces away from the neighbouring ring
      const ux=a[0]-c[0],uy=a[1]-c[1],uz=a[2]-c[2],vx=b[0]-c[0],vy=b[1]-c[1],vz=b[2]-c[2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      if(nx*(c[0]-away[0])+ny*(c[1]-away[1])+nz*(c[2]-away[2])>=0)S.tri(mm,c,a,b);else S.tri(mm,c,b,a)}}
}
// a rounded rectangle cross-section, w x h, corner radius r, `seg` points per corner, in the section's own (u, v) plane
function rrect(w,h,r,seg=3){
  r=Math.min(r,w/2-1e-3,h/2-1e-3);const out=[],c=[[w/2-r,h/2-r,0],[-w/2+r,h/2-r,1],[-w/2+r,-h/2+r,2],[w/2-r,-h/2+r,3]];
  for(const[cx,cy,q]of c)for(let k=0;k<=seg;k++){const a=(q+k/seg)*Math.PI/2;out.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r])}
  return out;
}
// orient: rotate [x,y,z] by Euler angles (XYZ order, like three.js) and move it
function placer(at,rot){
  const e=new THREE.Euler(...(rot||[0,0,0])),q=new THREE.Quaternion().setFromEuler(e),v=new THREE.Vector3();
  return p=>{v.set(p[0],p[1],p[2]).applyQuaternion(q);return[v.x+at[0],v.y+at[1],v.z+at[2]]};
}
// a rounded box: w (x) by h (y) by d (z), corner radius r, with an optional taper (top face scaled by tx, tz)
function rbox(S,mat,[w,h,d],at,rot,r=.05,{tx=1,tz=1,seg=2}={}){
  const P=placer(at,rot),sec=rrect(w,d,r,seg),rings=[];
  for(const[y,sx,sz]of[[-h/2,1,1],[-h/2+Math.min(r,h/3),1,1],[h/2-Math.min(r,h/3),tx,tz],[h/2,tx,tz]]){
    const inset=Math.abs(y)>=h/2-1e-6?Math.min(r,h/3)*.55:0; // round the top and bottom edges a little
    rings.push(sec.map(([u,v])=>P([(u-Math.sign(u)*Math.min(inset,Math.abs(u)))*sx,y,(v-Math.sign(v)*Math.min(inset,Math.abs(v)))*sz])))}
  loft(S,rings,mat,{inside:P([0,0,0])});
}
// a tube between two points, radius r (or r to r2), `n` sides
function tube(S,mat,a,b,r,n=8,r2){
  const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),L=d.length();
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()),v=new THREE.Vector3(),rings=[];
  for(const[t,rr]of[[0,r],[1,r2===undefined?r:r2]]){const ring=[];
    for(let k=0;k<n;k++){const an=k/n*Math.PI*2;v.set(Math.cos(an)*rr,t*L,Math.sin(an)*rr).applyQuaternion(q).add(A);ring.push([v.x,v.y,v.z])}rings.push(ring)}
  loft(S,rings,mat);
}
// a cylinder along the x axis (wheels, lamps, roundels): radius r, from x0 to x1, around (y, z)
function xcyl(S,mat,x0,x1,r,y=0,z=0,n=16,caps=true){
  const rings=[x0,x1].map(x=>{const ring=[];for(let k=0;k<n;k++){const a=k/n*Math.PI*2;ring.push([x,y+Math.cos(a)*r,z+Math.sin(a)*r])}return ring});
  loft(S,rings,mat,{caps});
}
// a ball, squashed by sc
function ball(S,mat,at,r,sc=[1,1,1],n=10){
  const rings=[];for(let i=1;i<n;i++){const t=i/n*Math.PI,ring=[];
    for(let k=0;k<n*2;k++){const a=k/(n*2)*Math.PI*2;ring.push([at[0]+Math.sin(t)*Math.cos(a)*r*sc[0],at[1]+Math.cos(t)*r*sc[1],at[2]+Math.sin(t)*Math.sin(a)*r*sc[2]])}rings.push(ring)}
  loft(S,rings,mat,{caps:false,inside:at});
  // close the poles
  const top=[at[0],at[1]+r*sc[1],at[2]],bot=[at[0],at[1]-r*sc[1],at[2]],f=rings[0],l=rings[rings.length-1];
  for(let k=0;k<f.length;k++){const k2=(k+1)%f.length;S.tri(mat,top,f[k2],f[k]);S.tri(mat,bot,l[k],l[k2])}
}
// a strip swept along a path in the y-z plane (fenders, roll hoops): section is [u (along x), v (along the path normal)]
function sweep(S,mat,path,sec,x=0){
  const rings=path.map((p,i)=>{const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],ty=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(ty,tz)||1,ny=-tz/l,nz=ty/l;
    return sec.map(([u,v])=>[x+u,p[0]+ny*v,p[1]+nz*v])});
  loft(S,rings,mat);
}
const lerpTab=(t,z)=>{if(z<=t[0][0])return t[0][1];for(let k=1;k<t.length;k++)if(z<=t[k][0]){const[a,ya]=t[k-1],[b,yb]=t[k];return ya+(yb-ya)*(z-a)/((b-a)||1)}return t[t.length-1][1]};
// ================= the body shell =================
// The body is lofted along its length from three profiles: the shoulder line (top), the plan width and the sill.
// Over each wheel the sill is lifted along a circle, which cuts a proper wheel arch, and the sides can flare out
// around the wheels. Cross-sections are rounded, narrower at the top (tumblehome), with a slight crown.
function chassisShape(B){
  const C=B.chassis,W=B.wheels,gap=C.archGap??.1;
  const top=z=>lerpTab(C.top,z),hw=z=>{let h=lerpTab(C.width,z);
    if(C.flare)for(const[x,wz,r]of W){const d=Math.abs(z-wz)/(r+.45);if(d<1)h=Math.max(h,lerpTab(C.width,wz)+C.flare*(z*wz>0?1:1)*Math.cos(d*Math.PI/2)**.6)}return h};
  const sill=z=>{let y=C.sill;if(C.arches!==false)for(const[x,wz,r]of W){const R=r+gap,d=z-wz;if(Math.abs(d)<R)y=Math.max(y,r+Math.sqrt(R*R-d*d))}
    return Math.min(y,top(z)-(C.minSkin??.16))};
  return{top,hw,sill,hwTop:z=>hw(z)*(C.tumble??.94),crown:C.crown??.05,round:C.round??.3};
}
function bodyRing(z,y0,y1,hw,o){
  const h=y1-y0,hwT=hw*o.tumble,rt=Math.max(.02,Math.min(o.round*Math.min(hwT,h*1.4),h*.62,hwT*.8)),rb=Math.max(.02,Math.min(o.rb,h*.3,hw*.4)),P=[];
  P.push([0,y0]);
  for(let k=0;k<=2;k++){const a=-Math.PI/2+k/2*Math.PI/2;P.push([hw-rb+Math.cos(a)*rb,y0+rb+Math.sin(a)*rb])}
  for(let k=0;k<=4;k++){const a=k/4*Math.PI/2;P.push([hwT-rt+Math.cos(a)*rt,y1-rt+Math.sin(a)*rt])}
  P.push([0,y1+o.crown]);
  for(let k=4;k>=0;k--){const a=k/4*Math.PI/2;P.push([-(hwT-rt+Math.cos(a)*rt),y1-rt+Math.sin(a)*rt])}
  for(let k=2;k>=0;k--){const a=-Math.PI/2+k/2*Math.PI/2;P.push([-(hw-rb+Math.cos(a)*rb),y0+rb+Math.sin(a)*rb])}
  return P.map(([x,y])=>[x,y,z]);
}
function buildChassis(S,B,sh){
  const C=B.chassis,z0=C.top[0][0],z1=C.top[C.top.length-1][0],zs=new Set();
  for(let z=z0;z<z1;z+=.08)zs.add(+z.toFixed(3));
  for(const t of[C.top,C.width])for(const[z]of t)if(z>=z0&&z<=z1)zs.add(z);zs.add(z1);
  const gap=C.archGap??.1;
  for(const[x,wz,r]of B.wheels){const R=r+gap;for(let k=-12;k<=12;k++)zs.add(+(wz+R*Math.sin(k/12*Math.PI/2)).toFixed(4))} // dense around the arches
  const list=[...zs].filter(z=>z>=z0&&z<=z1).sort((a,b)=>a-b),o={tumble:C.tumble??.94,round:sh.round,crown:sh.crown,rb:C.rb??.1};
  const rings=list.map(z=>bodyRing(z,sh.sill(z),sh.top(z),sh.hw(z),o));
  // the rings' last segment (sill to sill under the car) is dark underbody
  const m=rings[0].length;
  loft(S,rings,(i,j)=>j===m-1||j===0?'under':'paint');
}
// ================= the greenhouse =================
// Stations [z, roof height, roof half width, flag] from back to front. The first and last stations sit on the body,
// so the first span is the rear window and the last the windscreen; spans in between are roof over side glass.
// Flag 'p' paints the span's sides (a B or C pillar); 'g' makes its roof glass too (a sunroof or open buggy).
function buildCabin(S,B,sh){
  const K=B.cabin,st=K.stations,n=st.length,inset=K.inset??.92,cr=K.crown??.05,rr=K.round??.14;
  const rings=st.map(([z,yR,hR])=>{
    const yB=sh.top(z)+sh.crown*.5-.03,hB=sh.hwTop(z)*inset,y=yR==null?yB:yR,h=hR==null?hB:hR,r=Math.min(rr,Math.max(.01,(y-yB)*.45),h*.5);
    return[[-hB,yB],[-h,y-r],[-h+r*.3,y-r*.3],[-h+r,y],[0,y+cr*(y>yB+.05?1:0)],[h-r,y],[h-r*.3,y-r*.3],[h,y-r],[hB,yB]].map(([x,yy])=>[x,yy,z])});
  loft(S,rings,(i,j)=>{
    if(j<0)return'paint';
    const ends=i===0||i===n-2,flag=st[i][3]||'';
    if(ends)return j===3||j===4?'seal':(K.pillar||'paint');
    if(flag.includes('g'))return'seal';
    if(flag.includes('p'))return K.pillar||'paint';
    return j===0||j===7?'seal':'paint';
  },{closed:false,caps:false,inside:[0,sh.top((st[0][0]+st[n-1][0])/2)-.3,(st[0][0]+st[n-1][0])/2]});
  // the glass: panels a little smaller than their dark seals and standing just proud of them, so every window is framed
  const mid=[0,sh.top((st[0][0]+st[n-1][0])/2)-.3,(st[0][0]+st[n-1][0])/2];
  for(let i=0;i<n-1;i++){const flag=st[i][3]||'';
    if(i===0||i===n-2)glassPanel(S,rings,i,3.12,4.88,.1,.1,mid);
    else if(flag.includes('g'))glassPanel(S,rings,i,1.2,6.8,.08,.08,mid);
    else if(!flag.includes('p'))for(const[j0,j1]of[[.16,.86],[7.14,7.84]])glassPanel(S,rings,i,j0,j1,.07,.07,mid)}
}
// a point on the greenhouse surface at ring position t (i + fraction) and point position j (index + fraction)
function ringAt(rings,t,j){const i=Math.min(rings.length-2,Math.floor(t)),v=t-i,k=Math.min(rings[0].length-2,Math.floor(j)),u=j-k;
  const L=(a,b,f)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];
  return L(L(rings[i][k],rings[i][k+1],u),L(rings[i+1][k],rings[i+1][k+1],u),v)}
function glassPanel(S,rings,i,j0,j1,m0,m1,inside,lift=.014){
  const nu=Math.max(2,Math.round((j1-j0)*2)),nv=3,grid=[];
  for(let a=0;a<=nv;a++){const t=i+m0+(1-m0-m1)*a/nv,row=[];
    for(let b=0;b<=nu;b++){const j=j0+(j1-j0)*b/nu,p=ringAt(rings,t,j),pu=ringAt(rings,t,Math.min(j+.05,rings[0].length-1.001)),pv=ringAt(rings,Math.min(t+.05,rings.length-1.001),j);
      const ux=pu[0]-p[0],uy=pu[1]-p[1],uz=pu[2]-p[2],vx=pv[0]-p[0],vy=pv[1]-p[1],vz=pv[2]-p[2];
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1,s=(nx*(p[0]-inside[0])+ny*(p[1]-inside[1])+nz*(p[2]-inside[2]))<0?-1:1;
      row.push([p[0]+nx/l*s*lift,p[1]+ny/l*s*lift,p[2]+nz/l*s*lift])}grid.push(row)}
  for(let a=0;a<nv;a++)for(let b=0;b<nu;b++)outQuad(S,'glass',grid[a][b],grid[a][b+1],grid[a+1][b+1],grid[a+1][b],inside);
}
// ================= parts =================
// the surface height of the body (on:'body') or the roof (on:'roof') at (x, z): for stripes, roundels, vents
function bodySurfY(B,sh,on,x,z){
  if(on==='roof'){const st=B.cabin.stations;let y=lerpTab(st.filter(s=>s[1]!=null).map(s=>[s[0],s[1]]),z);return y+(B.cabin.crown??.05)*(1-Math.min(1,Math.abs(x)/.6))}
  const flat=Math.max(.05,sh.hwTop(z)-sh.round*Math.min(sh.hwTop(z),.5));return sh.top(z)+sh.crown*Math.max(0,1-Math.abs(x)/flat);
}
const PARTS={
  box:(S,p)=>rbox(S,p.mat,p.size,p.at,p.rot,p.r??.05,{tx:p.tx??1,tz:p.tz??1}),
  tube:(S,p)=>tube(S,p.mat,p.a,p.b,p.r??.06,p.n??8,p.r2),
  // a run of tubes through a list of points
  bar:(S,p)=>{for(let k=0;k<p.pts.length-1;k++)tube(S,p.mat,p.pts[k],p.pts[k+1],p.r??.06,p.n??8);
    for(const q of p.pts.slice(1,-1))ball(S,p.mat,q,(p.r??.06)*1.05,[1,1,1],4)},
  ball:(S,p)=>ball(S,p.mat,p.at,p.r,p.sc,p.n??10),
  // a round thing facing along z (a headlamp, a spot light, an exhaust tip): radius r, depth d, at, facing +1/-1
  round:(S,p)=>{const f=p.face??1,[x,y,z]=p.at,d=p.d??.08,P=placer([x,y,z],[0,f>0?Math.PI/2:-Math.PI/2,0]);
    const S2=partSink();xcyl(S2,p.mat,-d,0,p.r,0,0,p.n??12);if(p.rim)xcyl(S2,p.rim,-d*.5,.012,p.r*1.15,0,0,p.n??12,false);
    for(const m in S2.by){const a=S2.by[m];for(let k=0;k<a.length;k+=9)S.tri(m,P(a.slice(k,k+3)),P(a.slice(k+3,k+6)),P(a.slice(k+6,k+9)))}},
  // a ribbon lying on the body or roof from z0 to z1, centred at x, width w
  stripe:(S,p,B,sh)=>{const n=Math.max(2,Math.ceil(Math.abs(p.z1-p.z0)/.1)),rings=[];
    for(let k=0;k<=n;k++){const z=p.z0+(p.z1-p.z0)*k/n;rings.push([-1,1].flatMap(s=>{const x=p.x+s*p.w/2;const y=bodySurfY(B,sh,p.on,x,z)+(p.lift??.012);return[[x,y-.02,z],[x,y,z]]}))}
    for(const r of rings){const t=r[2];r[2]=r[3];r[3]=t}
    loft(S,rings,p.mat,{inside:[p.x,bodySurfY(B,sh,p.on,p.x,(p.z0+p.z1)/2)-.5,(p.z0+p.z1)/2]})},
  // a flat disc lying on the body or roof (a racing roundel)
  roundel:(S,p,B,sh)=>{if(p.num){S.decals=(S.decals||[]).concat([p]);return}const y=bodySurfY(B,sh,p.on,p.x||0,p.z)+.014,n=20,ring=(r,yy)=>Array.from({length:n},(_,k)=>{const a=k/n*Math.PI*2;return[(p.x||0)+Math.cos(a)*r,yy,p.z+Math.sin(a)*r]});
    loft(S,[ring(p.r,y-.03),ring(p.r,y)],p.mat);if(p.ring)loft(S,[ring(p.r*.78,y+.002),ring(p.r*.62,y+.002)],p.ring,{caps:false,inside:[p.x||0,y-1,p.z]})},
  // a curved fender over a wheel: from angle a0 to a1 (0 = straight up, positive towards the nose)
  fender:(S,p)=>{const[x,wz,r]=p.wheel,R=r+(p.gap??.1),path=[];for(let k=0;k<=10;k++){const a=p.a0+(p.a1-p.a0)*k/10;path.push([r+Math.cos(a)*R,wz+Math.sin(a)*R])}
    sweep(S,p.mat,path,rrect(p.w,p.th??.08,.03,1).map(([u,v])=>[u,v+(p.th??.08)/2]),x+(p.dx??0))},
  // a door: shut lines at z0 and z1 on the body side, and a handle near its back edge
  door:(S,p,B,sh)=>{const sd=Math.sign(p.x||1);
    for(const z of[p.z0,p.z1]){const y0=sh.sill(z)+.1,y1=sh.top(z)-.07,x0=sh.hw(z),x1=sh.hwTop(z)-.03,
      a=[sd*(x0+.004),y0,z],b=[sd*(x1+.004),y1,z];tube(S,'seam',a,b,.014,4)}
    const z=p.z0+.12,y=sh.top(z)-.2,x=sh.hw(z)-(sh.hw(z)-sh.hwTop(z))*.75;rbox(S,'trim',[.04,.05,.2],[sd*(x+.02),y,z],null,.02)},
  // a ring of vent slats on the hood
  slats:(S,p,B,sh)=>{for(let k=0;k<p.n;k++){const z=p.z0+(p.z1-p.z0)*k/Math.max(1,p.n-1);rbox(S,p.mat,[p.w,.04,p.th??.07],[p.x||0,bodySurfY(B,sh,p.on||'body',p.x||0,z)+.01,z],null,.015)}}};
function buildParts(S,B,sh){
  // a part marked loose:'front' or loose:'rear' goes into a sink of its own, so it can come off when that end is hit (js/cars.js)
  for(const p of B.parts){const list=p.mirror?[p,mirrorPart(p)]:[p],T=p.loose?(S.loose[p.loose]||(S.loose[p.loose]=partSink())):S;
    for(const q of list){const f=PARTS[q.t];if(f)f(T,q,B,sh)}}
}
function mirrorPart(p){const m=JSON.parse(JSON.stringify(p)),fx=a=>a&&[-a[0],a[1],a[2]];
  for(const k of['at','a','b'])if(m[k])m[k]=fx(m[k]);if(m.pts)m.pts=m.pts.map(fx);if(m.x!==undefined)m.x=-m.x;
  if(m.wheel)m.wheel=[-m.wheel[0],m.wheel[1],m.wheel[2]];if(m.t==='door')m.x=-(p.x||1);if(m.dx)m.dx=-m.dx;
  if(m.rot)m.rot=[m.rot[0],-m.rot[1],-m.rot[2]];return m}
// ================= wheels =================
// unit wheels (radius 1, width 1, axle along x), scaled per wheel; one set of geometries per rim style
const WHEEL_GEO={};
function wheelGeo(style,spokes){
  const k=style+spokes;if(WHEEL_GEO[k])return WHEEL_GEO[k];
  const S=partSink();
  // tyre: rounded sidewalls around a slightly smaller carcass, with chunky tread blocks that show the wheel turning from above
  const prof=[[-.5,.62],[-.5,.78],[-.47,.88],[-.4,.935],[.4,.935],[.47,.88],[.5,.78],[.5,.62]],n=22;
  const rings=[];for(let k=0;k<=n;k++){const a=k/n*Math.PI*2;rings.push(prof.map(([x,r])=>[x,Math.cos(a)*r,Math.sin(a)*r]))}
  for(let i=0;i<n;i++)for(let j=0;j<prof.length-1;j++)outQuad(S,'tyre',rings[i][j],rings[i][j+1],rings[i+1][j+1],rings[i+1][j],[rings[i][j][0],0,0]);
  for(let k=0;k<16;k++){const a=k/16*Math.PI*2;for(const s of[-1,1])rbox(S,'tyre',[.34,.06,.24],[s*.21,Math.cos(a)*.955,Math.sin(a)*.955],[a,0,0],.02)}
  // rim barrel, dark inside so the spokes stand out
  xcyl(S,'barrel',-.3,.3,.6,0,0,16);
  // rim lip and the face, both sides (a car's left and right wheels share it)
  for(const s of[-1,1]){
    const lip=[];for(const[x,r]of[[.36,.62],[.44,.66],[.47,.62],[.44,.56]])lip.push(x);
    const ringAt=(x,r)=>Array.from({length:18},(_,k)=>{const a=k/18*Math.PI*2;return[s*x,Math.cos(a)*r,Math.sin(a)*r]});
    loft(S,[ringAt(.32,.6),ringAt(.45,.65),ringAt(.48,.6),ringAt(.46,.54)],'rim',{caps:false,inside:[0,0,0]});
    const fx=s*.43;
    if(style==='dish'){xcyl(S,'rim',s*.36,fx,.55,0,0,18);for(let k=0;k<spokes;k++){const a=k/spokes*Math.PI*2;xcyl(S,'barrel',fx,fx+s*.012,.1,Math.cos(a)*.33,Math.sin(a)*.33,8,true)}}
    else if(style==='beadlock'){xcyl(S,'rim',s*.36,fx,.55,0,0,18);for(let k=0;k<spokes;k++){const a=k/spokes*Math.PI*2;xcyl(S,'chrome',fx,fx+s*.04,.045,Math.cos(a)*.5,Math.sin(a)*.5,6)}
      xcyl(S,'barrel',fx,fx+s*.01,.3,0,0,14)}
    else{ // spokes, Y-spokes or mesh
      for(let k=0;k<spokes;k++){const a=k/spokes*Math.PI*2;
        if(style==='mesh'){for(const d of[-.32,.32])rbox(S,'rim',[.05,.5,.06],[fx,Math.cos(a)*.32,Math.sin(a)*.32],[a+d,0,0],.015)}
        else if(style==='y'){rbox(S,'rim',[.07,.28,.12],[fx,Math.cos(a)*.24,Math.sin(a)*.24],[a,0,0],.03);for(const d of[-.22,.22])rbox(S,'rim',[.06,.26,.08],[fx,Math.cos(a+d)*.46,Math.sin(a+d)*.46],[a+d*.8,0,0],.02)}
        else rbox(S,'rim',[.07,.48,.14],[fx,Math.cos(a)*.34,Math.sin(a)*.34],[a,0,0],.035)}
      xcyl(S,'barrel',s*.1,s*.11,.6,0,0,16,true);
    }
    xcyl(S,'rim',s*.3,s*.5,.17,0,0,12); // hub
    xcyl(S,'chrome',s*.5,s*.53,.09,0,0,8);
    for(let k=0;k<5;k++){const a=k/5*Math.PI*2+.3;xcyl(S,'chrome',s*.49,s*.52,.035,Math.cos(a)*.12,Math.sin(a)*.12,6)}
  }
  const out=[];for(const m in S.by){const g=smoothGeo(S.by[m],.6);SHARED.add(g);out.push({m,g})}
  return WHEEL_GEO[k]=out;
}
// the brake disc and caliper sit on the steering pivot, so they turn with the wheel but don't spin
let brakeGeo=null;
function brakeGeos(){
  if(brakeGeo)return brakeGeo;const S=partSink();
  for(const s of[-1,1]){xcyl(S,'disc',s*.15,s*.24,.46,0,0,16);rbox(S,'caliper',[.12,.3,.16],[s*.27,.3,-.25],[.85,0,0],.04)}
  brakeGeo=[];for(const m in S.by){const g=smoothGeo(S.by[m],.6);SHARED.add(g);brakeGeo.push({m,g})}return brakeGeo;
}
// ================= materials =================
// what each material name on a car's parts is made of
// Glass mirrors the sky of the look, as the paint does (glossCoat in js/scene.js) but much more of it and face on too,
// so a windscreen seen from above is a piece of sky, pale by day and nearly black at night. GLASS: how strong, and how
// much of that face on.
const GLASS={gloss:.85,edge:.22};
function glassCoat(m){if(GPU)return glossCoatGPU(m,false,[GLASS.gloss,GLASS.edge]);glossCoat(m);const coat=m.onBeforeCompile;
  m.onBeforeCompile=sh=>{coat(sh);sh.fragmentShader=sh.fragmentShader.replace('sky*uGloss.x*(uGloss.y+(1.-uGloss.y)*fres)',`sky*${GLASS.gloss.toFixed(3)}*(${GLASS.edge.toFixed(3)}+${(1-GLASS.edge).toFixed(3)}*fres)`)};
  m.customProgramCacheKey=()=>'glass'+GLASS.gloss+GLASS.edge;return m}
const PAPER_CAR={glass:()=>glassCoat(new THREE.MeshPhongMaterial({color:srgb(0x1c2836),shininess:110,specular:srgb(0xc4d6e8)})),
  wheel:()=>new THREE.MeshPhongMaterial({color:srgb(0xffffff),vertexColors:true,shininess:26,specular:srgb(0x3a3630)}),
  trim:()=>lam(0x2e2a27),under:()=>lam(0x26221f),tyre:()=>lam(0x26221f),barrel:()=>lam(0x3a3531),chrome:()=>new THREE.MeshPhongMaterial({color:srgb(0xd8d4cc),shininess:80,specular:srgb(0xffffff)}),
  rim:()=>woodMat(0xe3d5b8,.35),white:()=>lam(0xfbf8f0),lamp:()=>headLightM,tail:()=>tailIdleM,engine:()=>lam(0x6e6559),disc:()=>lam(0x8a847c),caliper:()=>lam(0xd8402c),
  seal:()=>lam(0x1c1a18),seam:()=>lam(0x2a2623),helmet:()=>lam(0xfbf8f0),visor:()=>lam(0x1c2630),seat:()=>lam(0x3a3531),orange:()=>lam(0xff8a1f),amber:()=>lam(0xffb23e)};
// the roundel's number: the seat's number in dark ink on white, with a dark ring
const numTex={};
function numberTex(n){
  return numTex[n]||(numTex[n]=canvasTex(128,(g,S)=>{g.fillStyle='#fbf8f0';g.fillRect(0,0,S,S);g.strokeStyle='#1c1d20';g.lineWidth=9;
    g.beginPath();g.arc(S/2,S/2,S/2-10,0,Math.PI*2);g.stroke();
    if(n){g.fillStyle='#1c1d20';g.font='italic 800 78px '+FACE;g.textAlign='center';g.textBaseline='middle';g.fillText(n,S/2+2,S/2+5)}}))}
function carMats(color){
  const cache={},slot=COLORS.indexOf(color);
  return name=>cache[name]||(cache[name]=name==='number'?new THREE.MeshLambertMaterial({map:numberTex(slot+1)}):name==='paint'?carPaint(color):name==='tail'?tailIdleM:(PAPER_CAR[name]||PAPER_CAR.trim)());
}
// ================= the whole car =================
// adds the car's body meshes to `body` (one per material) and returns its wheels and the gameplay-facing sizes
function buildCar(id,color,body){
  const B=CAR_BLUEPRINTS[id]||CAR_BLUEPRINTS.rally,sh=chassisShape(B),S=partSink(),M=carMats(color),brakes=[],loose=[];
  buildChassis(S,B,sh);if(B.cabin)buildCabin(S,B,sh);buildParts(S,B,sh);
  // ambient occlusion baked into vertex colours: darker low down, on faces looking at the road and up inside the arches
  const C=B.chassis,low=C.sill,ao=(x,y,z,ny)=>{let a=.62+.38*Math.min(1,Math.max(0,(y-low)/.7))**.8;if(ny<-.4)a*=.72;
    for(const[wx,wz,r]of B.wheels){const d=Math.hypot(y-r,z-wz)-(r+(C.archGap??.1));if(d<.25&&Math.abs(x)>Math.abs(wx)-.6)a*=.62+.38*Math.max(0,d)/.25}return a};
  for(const m in S.by){if(m==='decals')continue;const g=smoothGeo(S.by[m],m==='paint'?.62:.55,m==='glass'||m==='lamp'||m==='amber'?null:ao),mesh=new THREE.Mesh(g,M(m));mesh.castShadow=true;body.add(mesh);if(m==='tail')brakes.push(mesh)}
  for(const zone in S.loose)for(const m in S.loose[zone].by){const mesh=new THREE.Mesh(smoothGeo(S.loose[zone].by[m],.55,ao),M(m));mesh.castShadow=true;mesh.userData.loose=zone;body.add(mesh);loose.push(mesh)}
  for(const p of S.decals||[]){ // a numbered racing roundel: the seat number, so cars read apart from above
    const x=p.x||0,y=bodySurfY(B,sh,p.on,0,p.z),slope=(bodySurfY(B,sh,p.on,0,p.z+.1)-bodySurfY(B,sh,p.on,0,p.z-.1))/.2;
    const g=new THREE.CircleGeometry(p.r,28);g.rotateX(-Math.PI/2);g.rotateX(-Math.atan(slope));g.translate(x,y+.018,p.z);
    const ng=g.toNonIndexed();g.dispose();ng.setAttribute('color',new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count*3).fill(1),3));
    const mesh=new THREE.Mesh(ng,M('number'));body.add(mesh)}
  return{B,brakes,loose,M};
}
// one wheel: [tyre and rim that spin], plus the brake parts for its steering pivot
// A wheel is one mesh and its brake another: the tyre, barrel, rim and chrome (and the disc and caliper) are one
// geometry each, coloured by vertex, so a car's four wheels are eight draws and not twenty-four. WHEEL_TONE: the
// colour of each part; a blueprint's rim.mat picks the rim's.
const WHEEL_TONE={tyre:0x26221f,barrel:0x3a3531,chrome:0xd8d4cc,rim:0xe3d5b8,white:0xfbf8f0,disc:0x8a847c,caliper:0xd8402c},MERGED={};
function mergeParts(key,parts,tone){
  if(MERGED[key])return MERGED[key];
  const n=parts.reduce((t,p)=>t+p.g.attributes.position.count,0),P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;
  for(const p of parts){const c=srgb(WHEEL_TONE[tone(p.m)]??WHEEL_TONE.rim),k=p.g.attributes.position.count;P.set(p.g.attributes.position.array,o*3);N.set(p.g.attributes.normal.array,o*3);
    for(let i=0;i<k;i++){C[(o+i)*3]=c.r;C[(o+i)*3+1]=c.g;C[(o+i)*3+2]=c.b}o+=k}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('color',new THREE.BufferAttribute(C,3));
  g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));g.computeBoundingSphere();SHARED.add(g);return MERGED[key]=g}
function buildWheel(B,M){
  const w=new THREE.Group(),rim=B.rim||{},style=rim.style||'spoke',spokes=rim.spokes||5,rm=rim.mat||'rim';
  w.add(new THREE.Mesh(mergeParts('w'+style+spokes+rm,wheelGeo(style,spokes),m=>m==='rim'?rm:m),M('wheel')));
  const brake=new THREE.Group();brake.add(new THREE.Mesh(mergeParts('brake',brakeGeos(),m=>m),M('wheel')));
  return{w,brake};
}
