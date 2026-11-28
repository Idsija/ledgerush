// Ledge Rush · Meshes for pickups and items on the road, paper particles and tyre marks.
// pickup: a folded paper gem that spins above the road
const gemG=new THREE.OctahedronGeometry(1,0);
function gemMesh(){const root=new THREE.Group(),g=new THREE.Mesh(gemG,lam(0xb04be0));g.castShadow=true;root.add(g);root.scale.setScalar(1.25);
  bx(1.5,.16,.16,WHITE,0,0,0,root);bx(.16,.16,1.5,WHITE,0,0,0,root);scene.add(root);return root}
const planeG=new THREE.ConeGeometry(.9,2.6,3);planeG.rotateX(Math.PI/2);planeG.scale(1,.25,1);
const blotG=new THREE.CircleGeometry(1,7);blotG.rotateX(-Math.PI/2);
const blotM=new THREE.MeshBasicMaterial({color:srgb(0x1b1830)});
function blotMesh(){const root=new THREE.Group();
  for(const[x,z,s]of[[0,0,2.2],[1.5,.6,1.1],[-1.2,1.1,.9],[-.6,-1.6,1],[1.2,-1.3,.7]]){const m=new THREE.Mesh(blotG,blotM);m.position.set(x,0,z);m.scale.setScalar(s);m.rotation.y=x+z;root.add(m)}
  scene.add(root);return root}
// cardboard ramp wedge: low front entry at -z rising to a 1.25-tall lip at +z, with chevron stripes & tape tabs
const rampWedgeG=(()=>{const w=1.75,l=2.1,h=1.25;
  const g=new THREE.BufferGeometry();
  const p=new Float32Array([
    -w,0,-l, -w,h,l, w,h,l,  -w,0,-l, w,h,l, w,0,-l,      // sloped deck (+Y, -Z)
    -w,0,l, w,0,l, w,h,l,    -w,0,l, w,h,l, -w,h,l,       // back wall (+Z)
    -w,0,-l, -w,0,l, -w,h,l,  w,0,-l, w,h,l, w,0,l]);     // left (-X) & right (+X) sides
  g.setAttribute('position',new THREE.BufferAttribute(p,3));g.computeVertexNormals();return g})();
const rampStripeG=new THREE.BoxGeometry(2.6,.05,.36),rampTapeG=new THREE.BoxGeometry(.7,.04,.65);
function rampMesh(){const root=new THREE.Group();
  const w=new THREE.Mesh(rampWedgeG,lam(0xd4a367));w.castShadow=true;w.receiveShadow=true;root.add(w);
  const tilt=-Math.atan2(1.25,4.2);
  for(const[z,col]of[[-.85,0xf7d21c],[.15,0xe0392d],[1.15,0xf7d21c]]){
    const s=new THREE.Mesh(rampStripeG,lam(col));s.position.set(0,(z+2.1)/4.2*1.25+.04,z);s.rotation.x=tilt;root.add(s)}
  for(const sx of[-1.2,1.2]){const t=new THREE.Mesh(rampTapeG,lam(0xeee0b0));t.position.set(sx,.02,-2.18);root.add(t)}
  scene.add(root);return root}
// craft-table mine: charcoal cardboard puck, yellow collar, blinking red pushpin cap and flat trigger ring
const mineBaseG=new THREE.CylinderGeometry(1.28,1.42,.36,8),mineRingG=new THREE.CylinderGeometry(1.02,1.12,.42,8),
  mineCapG=new THREE.CylinderGeometry(.48,.6,.32,8),mineZoneG=new THREE.RingGeometry(2.35,2.7,18);
mineZoneG.rotateX(-Math.PI/2);
const mineZoneArmM=new THREE.MeshBasicMaterial({color:srgb(0xf7f0df),transparent:true,opacity:.32,side:THREE.DoubleSide,depthWrite:false}),
  mineZoneHotM=new THREE.MeshBasicMaterial({color:srgb(0xe0392d),transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false});
function mineMesh(){const root=new THREE.Group();
  const b=new THREE.Mesh(mineBaseG,lam(0x36312d));b.position.y=.18;b.castShadow=true;root.add(b);
  const r=new THREE.Mesh(mineRingG,lam(0xf2bd29));r.position.y=.22;root.add(r);
  const cap=new THREE.Mesh(mineCapG,lam(0xe0392d));cap.position.y=.48;cap.castShadow=true;root.add(cap);
  const zone=new THREE.Mesh(mineZoneG,mineZoneArmM);zone.position.y=.04;root.add(zone);
  root.userData={cap,zone};scene.add(root);return root}
// bouncy pink/blue desk eraser with paper sleeve
function eraserMesh(){const root=new THREE.Group();
  bx(1.55,.68,1.15,0xe98290,0,.42,.52,root);bx(1.55,.68,.85,0x4c82c4,0,.42,-.46,root);bx(1.64,.74,.74,0xf7f0df,0,.42,0,root);
  scene.add(root);return root}
const hazMesh=k=>k===1?rampMesh():k===2?mineMesh():blotMesh();
const ringG=new THREE.RingGeometry(.82,1,20);ringG.rotateX(-Math.PI/2);
const rings=[];for(let k=0;k<6;k++){const m=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:srgb(0xffffff),side:THREE.DoubleSide}));m.visible=false;scene.add(m);rings.push({m,t:0})}
function ring(x,z,max=14,color=0xffffff,y=.5){const r=rings.find(r=>r.t<=0)||rings[0];r.t=.4;r.max=max;r.m.material.color.setHex(color).convertSRGBToLinear();r.m.position.set(x,y,z);r.m.scale.setScalar(1);r.m.visible=true}

// particles: crumpled paper balls for smoke, scraps for debris
const puffG=new THREE.IcosahedronGeometry(.6,0),puffs=[];
for(let k=0;k<220;k++){const m=new THREE.Mesh(puffG,new THREE.MeshPhongMaterial({color:srgb(0xffffff),flatShading:true,shininess:0,specular:0}));m.visible=false;scene.add(m);puffs.push({m,life:0})}
let puffNext=0;
function puff(x,y,z,color,vx,vy,vz,life,size,grav){
  const p=puffs[puffNext=(puffNext+1)%puffs.length];
  p.m.material.color.setHex(color).convertSRGBToLinear();p.m.position.set(x,y,z);p.m.visible=true;
  Object.assign(p,{vx,vy,vz,life,max:life,size,grav});
}
// speed lines: thin white streaks that whip past a boosting car
const lineG=new THREE.BoxGeometry(.07,.07,1),lineM=new THREE.MeshBasicMaterial({color:srgb(0xffffff),transparent:true,opacity:.75,depthWrite:false}),lines=[];
for(let k=0;k<70;k++){const m=new THREE.Mesh(lineG,lineM);m.visible=false;m.renderOrder=2;scene.add(m);lines.push({m,life:0})}
let lineNext=0;
function speedLine(c){
  const l=lines[lineNext=(lineNext+1)%lines.length],sp=Math.hypot(c.vx,c.vz);if(sp<6)return;
  const fx=c.vx/sp,fz=c.vz/sp,side=(Math.random()<.5?-1:1)*(1.6+Math.random()*1.6),ahead=1+Math.random()*4;
  l.m.position.set(c.x+fx*ahead-fz*side,c.y+.3+Math.random()*1.8,c.z+fz*ahead+fx*side);l.m.rotation.set(0,Math.atan2(fx,fz),0);
  Object.assign(l,{vx:c.vx*.45,vz:c.vz*.45,len:2.5+sp*.09,life:.22,max:.22});l.m.visible=true;
}
function burst(x,z,color,n,speed,y=1){for(let k=0;k<n;k++)puff(x,y,z,k%3?color:0xffffff,(Math.random()-.5)*speed,5+Math.random()*speed*.5,(Math.random()-.5)*speed,.5+Math.random()*.6,.25+Math.random()*.3,30)}
function updateFx(dt){
  for(const p of puffs){if(p.life<=0)continue;p.life-=dt;
    if(p.life<=0){p.m.visible=false;continue}
    p.vy-=p.grav*dt;p.m.position.x+=p.vx*dt;p.m.position.y+=p.vy*dt;p.m.position.z+=p.vz*dt;
    const k=p.life/p.max;p.m.scale.setScalar(p.size*(p.grav?Math.min(1,k*3):Math.min(1,k*2.5)*(1.5-.5*k)));p.m.rotation.x+=dt*3;p.m.rotation.z+=dt*2;
  }
  for(const l of lines){if(l.life<=0)continue;l.life-=dt;if(l.life<=0){l.m.visible=false;continue}
    const k=l.life/l.max;l.m.position.x+=l.vx*dt;l.m.position.z+=l.vz*dt;l.m.scale.set(1,1,l.len*Math.sin(k*Math.PI))}
  for(const r of rings){if(r.t<=0)continue;r.t-=dt;if(r.t<=0){r.m.visible=false;continue}r.m.scale.setScalar(1+(1-r.t/.4)*r.max)}
}
// tire marks: a ring buffer of thin dark quads laid on the road
const SK=1100,skPos=new Float32Array(SK*18),skGeo=new THREE.BufferGeometry();
skGeo.setAttribute('position',new THREE.BufferAttribute(skPos,3));
const skid=new THREE.Mesh(skGeo,new THREE.MeshBasicMaterial({color:srgb(0x1b1d22),transparent:true,opacity:.34,depthWrite:false,side:THREE.DoubleSide}));
skid.frustumCulled=false;scene.add(skid);
let skN=0;
function skidQuad(ax,az,cx,cz,y){
  const dx=cx-ax,dz=cz-az,l=Math.hypot(dx,dz);if(l<.08||l>4)return;
  const px=-dz/l*.18,pz=dx/l*.18;
  skPos.set([ax+px,y,az+pz,ax-px,y,az-pz,cx-px,y,cz-pz,ax+px,y,az+pz,cx-px,y,cz-pz,cx+px,y,cz+pz],(skN++%SK)*18);
  skGeo.attributes.position.needsUpdate=true;
}
function clearSkids(){skPos.fill(0);skGeo.attributes.position.needsUpdate=true}

