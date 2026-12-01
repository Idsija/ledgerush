// Ledge Rush · Renderer, 3-point lighting, Scandinavian Wooden Playset terrain & scenery.
// ================= renderer & scene =================
// What the picture costs. LITE: a phone or tablet (a coarse pointer) gets the lighter picture. QUALITY.shadow: the
// side of the shadow map, full and lite; at two device pixels per pixel the edges are fine enough without smoothing,
// so antialiasing is on only below that.
const LITE=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches,QUALITY={shadow:[2048,1024],smoothBelow:2};
// The renderer is three's WebGPURenderer: WebGPU where the browser has it, WebGL 2 where not (?gl=1 forces that, to
// compare). It has to be started before it can draw (gpuStart, awaited in js/main.js).
const renderer=new THREE.WebGPURenderer({antialias:(window.devicePixelRatio||1)<QUALITY.smoothBelow,stencil:true,forceWebGL:/[?&]gl=1(&|$)/.test(location.search)});
const gpuInits=[renderer.init()],gpuStart=()=>Promise.all(gpuInits);
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
renderer.toneMapping=THREE.NoToneMapping; // the materials do the sRGB curve themselves (setupOutput below)
$('stage').appendChild(renderer.domElement);
const srgb=c=>new THREE.Color(c).convertSRGBToLinear();
const scene=new THREE.Scene(),SKY=0xefe0c2;
scene.background=srgb(SKY);scene.fog=new THREE.Fog(srgb(SKY),145,440);
const camera=new THREE.PerspectiveCamera(CAM.fov,1,20,1400);
const sun=new THREE.DirectionalLight(srgb(0xffe8c2),1.32);
// a computer gets a 2048 shadow map, phones and tablets 1024; its edges are softened (shadow.radius, set with the shadow box in js/render.js)
const SHADOW_PX=QUALITY.shadow[LITE?1:0];
sun.castShadow=true;sun.shadow.mapSize.set(SHADOW_PX,SHADOW_PX);
Object.assign(sun.shadow.camera,{left:-85,right:85,top:85,bottom:-85,near:1,far:290});
sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;scene.add(sun,sun.target);
// How a surface takes the light, after Bruno Simon's folio-2025 (MIT, github.com/brunosimon/folio-2025,
// Materials/MeshDefaultMaterial.js). There is no sky light, no light off the ground and no tone curve: a surface is
// its own colour times the light of the look (`light` in MOOD, js/theme.js) where the sun reaches it, and its own
// colour times the shade colour of the look (`shade`) where it does not, so a red thing in the shade is a deep
// red-violet, never grey. Between the two is a soft turn by how far the face looks away from the sun (TWO.core: from
// and to which cosine of the angle, as his) and the sun's cast shadows. Paint and glass keep a shine in the sun. Every
// other lamp (head lamps, street lamps) adds its light as before: a face is in its light or out of it, with a soft
// band between (LIGHT.band: from and to which cosine; flat: how much of that replaces the plain fade; gain evens out
// the brightness). A material can put parts of itself in the shade whatever the sun does, as folio-2025's shadowNode:
// `shadeNode`, from 0 (as lit) to 1 (all shade), so the foot of a grass blade and the ground under grass are in the
// shade (GRASS in js/scene.js), and lift its shade toward the light (`shadeFloor`, a share), so water in a shadow
// stays water-coloured. It is patched into three's own shading, for every Lambert and Phong material.
const LIGHT={flat:.8,band:[-.08,.42],gain:.8},TWO={core:[-.25,1]};
const twoLightU=THREE.TSL.uniform(new THREE.Color(1,1,1)),twoShadeU=THREE.TSL.uniform(new THREE.Color(.5,.3,1)),twoSunU=THREE.TSL.uniform(new THREE.Color(1,1,1));
// Shading is built from nodes. A spot lamp fades evenly out to its range, as the game's lamps were tuned (three's own
// falls off with the square of the distance). three's lamps are also a factor pi dimmer than in the version the game's
// numbers were tuned on; that is put back in js/core.js, on the lamps themselves.
let BandLighting=null;
{const S=THREE.TSL,band=d=>S.mix(d.clamp(),S.smoothstep(LIGHT.band[0],LIGHT.band[1],d).mul(LIGHT.gain),LIGHT.flat);
  const shine=(self,lightDirection,irr,reflectedLight)=>{const h=lightDirection.add(S.positionViewDirection).normalize(),nh=S.normalView.dot(h).clamp(),vh=S.positionViewDirection.dot(h).clamp();
    const F=S.F_Schlick({f0:S.specularColor,f90:1,dotVH:vh}),D=S.shininess.mul(.5).add(1).mul(1/Math.PI).mul(nh.pow(S.shininess));
    reflectedLight.directSpecular.addAssign(irr.mul(F.mul(.25).mul(D)).mul(self.shine))};
  const shadeOf=m=>m&&m.shadeFloor?S.mix(twoShadeU,twoLightU,m.shadeFloor):twoShadeU;
  BandLighting=class extends THREE.PhongLightingModel{
    constructor(specular,shine){super(specular);this.shine=shine||S.materialSpecularStrength} // shine: how much of the mirror light a surface shows
    indirect(i){(i.context||i).reflectedLight.indirectDiffuse.addAssign(S.diffuseColor.rgb.mul(shadeOf(i.material)))} // the shade colour, everywhere
    direct({lightDirection,lightColor,reflectedLight,lightNode},builder){
      if(lightNode&&lightNode.light===sun){ // the sun: from the shade colour up to the light colour
        const sh=builder&&builder.material&&builder.material.shadeNode,cast=lightColor.length().div(twoSunU.length()).clamp();
        let lit=S.min(S.smoothstep(TWO.core[0],TWO.core[1],S.normalView.dot(lightDirection)),cast);if(sh)lit=S.min(lit,sh.oneMinus());
        reflectedLight.directDiffuse.addAssign(S.diffuseColor.rgb.mul(twoLightU.sub(shadeOf(builder&&builder.material))).mul(lit));
        if(this.specular===true)shine(this,lightDirection,twoLightU.mul(lit).mul(Math.PI),reflectedLight);return}
      const irr=band(S.normalView.dot(lightDirection)).mul(lightColor);
      reflectedLight.directDiffuse.addAssign(irr.mul(S.BRDF_Lambert({diffuseColor:S.diffuseColor.rgb})));
      if(this.specular===true)shine(this,lightDirection,irr,reflectedLight)}}
  THREE.MeshPhongNodeMaterial.prototype.setupLightingModel=()=>new BandLighting();
  THREE.MeshLambertNodeMaterial.prototype.setupLightingModel=()=>new BandLighting(false);
  THREE.SpotLightNode.prototype.setupDirect=function(builder){
    const v=this.getLightVector(builder),dir=v.normalize(),cone=this.getSpotAttenuation(builder,dir.dot(S.lightTargetDirection(this.light)));
    return{lightColor:this.colorNode.mul(cone).mul(v.length().div(this.cutoffDistanceNode).oneMinus().clamp().pow(this.decayExponentNode)),lightDirection:dir}}}
// The end of every material: the sRGB curve, then the haze laid over that finished colour (the haze colours were
// chosen that way), where three's own WebGPU pipeline would mix the haze in first and run the curve over the whole
// picture afterwards. So the renderer's own curves are off (js/scene.js top, pvInit in js/cars.js) and each material
// does it itself. There is no tone curve: colours are drawn as they were chosen, as in folio-2025.
const rawU=THREE.TSL.uniform(0); // 1 while the picture is drawn into the small picture, whose pixel pass does the curves at the end (js/render.js)
// The haze is not one colour: it runs from hazeAU in the top left corner of the picture to hazeBU across it, as in
// folio-2025 (Fog.js there), and the sky behind everything is that same haze, so far land and sky are one wash.
const hazeAU=THREE.TSL.uniform(new THREE.Color()),hazeBU=THREE.TSL.uniform(new THREE.Color());
const hazeColor=THREE.TSL.mix(hazeAU,hazeBU,THREE.TSL.screenUV.length().smoothstep(0,1));
// Where a lit thing stands in the water it has a thin white line at the water's level, as in folio-2025: WATERLINE is
// half its width in metres, waterYU the level (placeWater). The water and the land go without (`waterline` false).
const WATERLINE=.07,waterYU=THREE.TSL.uniform(-999);
THREE.NodeMaterial.prototype.setupOutput=function(b,out){if(this.rawOut)return out; // rawOut: a full-screen pass of a look, which writes its colour as it is
  const S=THREE.TSL,f=b.scene&&b.scene.fog,haze=c=>this.fog===true&&f&&f.isFog?S.mix(c,hazeColor,S.rangeFogFactor(S.reference('near','float',f),S.reference('far','float',f))):c;
  let c=out.rgb;
  if(this.lights===true&&this.waterline!==false)c=S.mix(c,S.vec3(1),S.smoothstep(WATERLINE,WATERLINE*.5,S.positionWorld.y.sub(waterYU).abs()));
  // for the small picture: no curves, and the haze mixed in before them
  out=S.vec4(S.select(rawU.greaterThan(.5),haze(c),haze(S.sRGBTransferOETF(c))),out.a);
  return this.premultipliedAlpha===true?this.setupPremultipliedAlpha(b,out):out};
function canvasTex(size,draw,nearest,isLinear){
  const cv=document.createElement('canvas');cv.width=cv.height=size;draw(cv.getContext('2d'),size);
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(!isLinear)t.colorSpace=THREE.SRGBColorSpace;
  if(nearest){t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapNearestFilter}
  return t;
}
const rnd=mulberry(7);
// TEX: how strongly the small hand-made pictures below are drawn on their pale ground (1: as first drawn). Low,
// so paint, land and wood read as clean colour with only a breath of texture.
const TEX={paper:.3,wood:.6,grass:.3,grain:.5};
// subtle fine lacquer/wood grain for cars, pines and cabins
const paperTex=canvasTex(128,(g,S)=>{
  g.fillStyle='#f7f5f0';g.fillRect(0,0,S,S);
  for(let y=0;y<S;y+=2){g.fillStyle=`rgba(60,40,20,${(.018+Math.abs(Math.sin(y*.12))*.025)*TEX.paper})`;g.fillRect(0,y,S,1)}
  for(let k=0;k<420;k++){const v=rnd()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${(.016+rnd()*.022)*TEX.paper})`;g.fillRect(rnd()*S|0,rnd()*S|0,2+(rnd()*4|0),1)}
});
const woodTex=canvasTex(256,(g,S)=>{
  g.fillStyle='#f5efe4';g.fillRect(0,0,S,S);
  for(let y=0;y<S;y+=2){
    const w=Math.abs(Math.sin(y*.055)+Math.sin(y*.14+1.2)*.5);
    g.fillStyle=`rgba(92,56,22,${(.05+w*.07)*TEX.wood})`;g.fillRect(0,y,S,1.5);
  }
  for(let k=0;k<360;k++){g.fillStyle=`rgba(85,50,18,${(.04+rnd()*.08)*TEX.wood})`;g.fillRect(rnd()*S,rnd()*S,10+rnd()*24,1.2)}
});
woodTex.anisotropy=4;
const mats={};
const lam=(c,o)=>{const k='L'+c+JSON.stringify(o||{});return mats[k]||(mats[k]=new THREE.MeshLambertMaterial(Object.assign({color:srgb(c),map:paperTex},o)))};
const woodMat=(c,r=.38)=>{const k='W'+c+'_'+r;return mats[k]||(mats[k]=new THREE.MeshPhongMaterial({color:srgb(c),map:woodTex,shininess:Math.round((1-r)*34),specular:srgb(0x4a3e2e)}))};
// Car paint is glossy: over the painted colour it mirrors the sky of the look it stands in. The mirror image is the
// sky's three tones (horizon, half way up, overhead; paintSky sets them with the sky itself) and below the horizon a
// darker ground, and it shows most where you look along a panel (PAINT.edge of it face on), so roofs, shoulders and
// edges catch the sky and a car always sits in its scene: pale by day, nearly black at night. PAINT.gloss is how
// strong the coat is. A clone of the material keeps the coat (every car has its own clones, js/cars.js).
// PAINT.fade: the painted colour itself runs from bright at the roof to a darker, cooler tone at the sills (from and to
// which height in the car's own metres, and the tone at the bottom); glass does not.
const PAINT={gloss:.4,edge:.02,ground:.3,fade:[.3,1.2],low:[.6,.5,.74],high:1.1},paintU={uSkyH:{value:srgb(0xdfe9f2)},uSkyM:{value:srgb(0x9cc4e8)},uSkyZ:{value:srgb(0x5b9bd8)},uGloss:{value:new THREE.Vector3(PAINT.gloss,PAINT.edge,PAINT.ground)}};
// The coat, as nodes. `glass` is [how strong, how much face on] for glass (GLASS in js/carbuild.js).
function glossCoat(m,fade,glass){const S=THREE.TSL,n=nodeMat(m),H=S.uniform(paintU.uSkyH.value),M=S.uniform(paintU.uSkyM.value),Z=S.uniform(paintU.uSkyZ.value),k=glass||[PAINT.gloss,PAINT.edge];
  n.setupLighting=function(b){let o=Object.getPrototypeOf(this).setupLighting.call(this,b);
    const nW=S.normalWorld,vW=S.cameraPosition.sub(S.positionWorld).normalize(),ry=S.reflect(vW.negate(),nW).y.toVar();
    const sky=S.select(ry.greaterThan(0),S.mix(H,S.mix(M,Z,S.smoothstep(.35,1,ry)),S.smoothstep(0,.35,ry)),H.mul(S.mix(1,PAINT.ground,ry.mul(-3).clamp())));
    const fres=nW.dot(vW).clamp().oneMinus().pow(4);
    if(fade)o=o.mul(S.mix(S.vec3(...PAINT.low),S.vec3(PAINT.high),S.smoothstep(PAINT.fade[0],PAINT.fade[1],S.varying(S.positionGeometry.y))));
    return o.add(sky.mul(k[0]).mul(fres.mul(1-k[1]).add(k[1])))};
  n.clone=function(){const c=Object.getPrototypeOf(this).clone.call(this);c.setupLighting=this.setupLighting;c.clone=this.clone;return c};
  return n}
// The world moves a little. SWAY: the crowns of the trees lean to and fro in the wind, each tree in its own time and
// more the higher up (amp x height squared: about 0.3 m at the top of a pine), a good deal more in the rain.
// SHADE: wide soft patches of shade drift over the land as clouds pass the sun (below, by the clouds).
// Both stand still with the system's reduced motion setting (worldTick in js/render.js).
const SWAY={amp:.0034,rate:1,rain:1.7},swayU={value:new THREE.Vector2(0,SWAY.amp)}; // x: the time of the wind, y: how far
// The sway is a node: the same lean, by a tree's height before it is placed, with every tree
// of a mesh in its own time by its number in the mesh.
const swayNode=THREE.TSL.Fn(b=>{const S=THREE.TSL,p=S.positionLocal;if(!b.object.isInstancedMesh)return p;
  const u=swayNode.u||(swayNode.u=S.uniform(swayU.value)),ph=S.float(S.instanceIndex).mul(2.399),y=S.positionGeometry.y,far=y.mul(y).mul(u.y);
  return p.add(S.vec3(S.sin(u.x.mul(1.1).add(ph)).mul(far),0,S.cos(u.x.mul(.83).add(ph.mul(1.3))).mul(far).mul(.7)))});
const swayMat=c=>{const k='sw'+c;if(mats[k])return mats[k];
  const n=nodeMat(woodMat(c,.36));n.positionNode=swayNode();return mats[k]=n};
// Leaves: a crown or a bush is a ball of leaf cards round a solid heart (leafBall below), lit as if it were one ball,
// and its vertex colours run from a cool shade underneath to a warm yellow where the sun lands. Each card is a small
// sheet with a few leaves on it (leafTex: what is not leaf is cut away), so the outline of a crown is leaves, not a
// smooth lump. It sways like the pines.
const leafTex=canvasTex(128,(g,S)=>{g.clearRect(0,0,S,S);g.fillStyle='#fff';g.fillRect(0,0,10,10); // the corner is solid: the heart of a crown reads it
  let a=5;const r=()=>(a=(a*1664525+1013904223)>>>0)/4294967296;
  for(let k=0;k<9;k++){const x=22+(k%3)*40+r()*8,y=24+Math.floor(k/3)*40+r()*8,l=19+r()*5,w=l*.8,t=r()*6.283;
    g.save();g.translate(x,y);g.rotate(t);g.beginPath();g.moveTo(-l,0);g.quadraticCurveTo(0,-w*1.5,l,0);g.quadraticCurveTo(0,w*1.5,-l,0);g.fill();g.restore()}});
leafTex.wrapS=leafTex.wrapT=THREE.ClampToEdgeWrapping;
// Leaves give way to the cars, as folio-2025's foliage does: where a crown stands between the view and a car, it thins
// out in a fine pattern round the car on the screen, so a car by or behind a tree is never lost and trees can stand
// close to the road. peekU holds each car as the view sees it (peekCars in js/render.js): where it is on the screen,
// how far round it the leaves thin (a share of the picture's height) and how far away it is; PEEK.soft is the share
// of that reach over which they come back. Shadows keep the whole crown.
const PEEK={n:8,reach:1.6,soft:.45,on:true},peekU=THREE.TSL.uniformArray(Array.from({length:PEEK.n},()=>new THREE.Vector4(0,0,0,-1)),'vec4');
const peekNode=THREE.TSL.Fn(()=>{const S=THREE.TSL,asp=S.screenSize.x.div(S.screenSize.y),z=S.positionView.z.negate(),keep=S.float(1).toVar();
  S.Loop(PEEK.n,({i})=>{const c=peekU.element(i),d=S.screenUV.sub(c.xy).mul(S.vec2(asp,1)).length();
    keep.assign(S.min(keep,S.select(z.lessThan(c.w),S.smoothstep(c.z.mul(1-PEEK.soft),c.z,d),S.float(1))))});
  const dither=S.fract(S.fract(S.screenCoordinate.xy.floor().dot(S.vec2(.06711056,.00583715))).mul(52.9829189));
  return S.step(dither,keep)});
const leafMat=c=>{const k='lf'+c;if(mats[k])return mats[k];
  const n=new THREE.MeshLambertNodeMaterial({color:srgb(c),vertexColors:true,map:leafTex,alphaTest:.5,side:THREE.DoubleSide});n.positionNode=swayNode();n.opacityNode=peekNode();return mats[k]=n};
// a boulder: rock all over (js/detail.js)
const rockMat=c=>{const k='rk'+c;return mats[k]||(mats[k]=detailCoat(new THREE.MeshPhongMaterial({color:srgb(c),specular:srgb(0xffffff),shininess:14}),rockU,'rock'))};
const carPaint=c=>{const k='cp'+c;return mats[k]||(mats[k]=glossCoat(new THREE.MeshPhongMaterial({color:srgb(c),map:paperTex,shininess:70,specular:srgb(0x8f8a82)}),true))};
const brassMat=new THREE.MeshPhongMaterial({color:srgb(0xe2b14a),shininess:95,specular:srgb(0xfff1c4)});
function bx(w,h,d,color,x,y,z,parent,mat){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat||lam(color));m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}

// Scandinavian Wooden Playset textures: stepped birch-ply meadow, glossy cerulean toy river, dark ash road grain
const grassTex=canvasTex(256,(g,S)=>{
  g.fillStyle='#f4f5f0';g.fillRect(0,0,S,S);
  for(let y=0;y<S;y+=3){g.fillStyle=`rgba(42,30,18,${(.02+Math.abs(Math.sin(y*.09))*.028)*TEX.grass})`;g.fillRect(0,y,S,1.5)}
  for(let k=0;k<640;k++){const v=rnd()<.5?20:255;g.fillStyle=`rgba(${v},${v},${v},${(.016+rnd()*.022)*TEX.grass})`;g.fillRect(rnd()*S|0,rnd()*S|0,2+(rnd()*4|0),1+(rnd()*2|0))}
});
grassTex.anisotropy=4;grassTex.repeat.set(20,20);
const waterTex=canvasTex(256,(g,S)=>{
  const gr=g.createLinearGradient(0,0,S,S);gr.addColorStop(0,'#2c96c2');gr.addColorStop(.5,'#42afd8');gr.addColorStop(1,'#2484ae');
  g.fillStyle=gr;g.fillRect(0,0,S,S);
  g.strokeStyle='rgba(235,252,255,.32)';g.lineWidth=2.4;
  for(let i=0;i<14;i++){
    const y=(i/14)*S;g.beginPath();
    for(let x=0;x<=S;x+=12){const yy=y+Math.sin((x/S)*Math.PI*4+i*.9)*5;if(x===0)g.moveTo(x,yy);else g.lineTo(x,yy)}
    g.stroke();
  }
});
waterTex.anisotropy=4;waterTex.repeat.set(16,16);
const grain=canvasTex(128,(g,S)=>{
  g.fillStyle='#f3f4f5';g.fillRect(0,0,S,S);
  for(let y=0;y<S;y+=2){g.fillStyle=`rgba(25,20,14,${(.018+Math.abs(Math.sin(y*.15))*.024)*TEX.grain})`;g.fillRect(0,y,S,1)}
  for(let k=0;k<720;k++){const v=rnd()<.5?25:255;g.fillStyle=`rgba(${v},${v},${v},${(.016+rnd()*.02)*TEX.grain})`;g.fillRect(rnd()*S|0,rnd()*S|0,1+(rnd()*3|0),1)}
});
grain.anisotropy=4;
// a stack of three tyres, the top two painted: what stands along an open edge of the road (setupProps in js/game.js)
// Each is one mesh, coloured by vertex (oneMesh), so twenty of them beside the road are twenty draws and not eighty.
const propM=new THREE.MeshPhongMaterial({color:srgb(0xffffff),vertexColors:true,map:woodTex,shininess:14,specular:srgb(0x3a3024)});
function oneMesh(parts){ // parts: [geometry, colour, x, y, z]
  const P=[],N=[],U=[],C=[];
  for(const[g0,col,x,y,z]of parts){const g=g0.index?g0.toNonIndexed():g0,c=srgb(col),p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;
    for(let i=0;i<p.count;i++){P.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);N.push(n.getX(i),n.getY(i),n.getZ(i));U.push(u.getX(i),u.getY(i));C.push(c.r,c.g,c.b)}
    if(g!==g0)g.dispose();g0.dispose()}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.computeBoundingSphere();return g}
const TYRE_G=oneMesh([0x2a2a2e,0xf2ede2,0xd8402f].map((col,k)=>[new THREE.CylinderGeometry(1.02,1.02,.52,12),col,0,.26+k*.52,0]).concat([[new THREE.CylinderGeometry(.52,.52,.06,10),0x1c1c1f,0,1.56,0]]));
function tyreMesh(){
  const root=new THREE.Group(),m=new THREE.Mesh(TYRE_G,propM);m.castShadow=true;root.add(m);
  scene.add(root);return{root};
}
const crateGs={};
function crateMesh(s=1,parent=scene){
  const root=new THREE.Group(),w=2*s,h=1.7*s,B=(a,b,c)=>new THREE.BoxGeometry(a,b,c);
  const g=crateGs[s]||(crateGs[s]=oneMesh([[B(w,h,w),0xdcb47e,0,h/2,0],[B(w*.3,.04,w+.04),0xf8edd0,0,h+.01,0],[B(w+.04,.04,w*.3),0xf8edd0,0,h+.02,0],[B(w*.3,h*.4,w+.04),0xf8edd0,0,h*.8,0]]));
  const m=new THREE.Mesh(g,propM);m.castShadow=true;root.add(m);
  parent.add(root);return{root};
}

// ================= Scandinavian Wooden Toy Playset: stepped birch-plywood valley, cerulean river & lathe-turned pines =================
// The shape of the land, one row per kind (a look names its kind with `terrain`; the valley when it names none).
// roll: how much the floor rolls. river: how deep the river bed is cut. r0, rs: where the rim of hills starts and how
// fast it rises. amp, a3, a5: its height and how much it varies round the compass. cap: the tallest it gets (a low
// cap gives flat-topped mesas). step: the height of one terrace. sink: how far the low land lies under the old
// valley floor: the road now lies on land of its own (shapeGround), and what is left below it is a lake with a few
// islands where there is water, so a drop reads as a drop from above. The desert is dry and keeps its floor.
const TERRAINS={
  valley:  {roll:1,  river:1,  r0:96, rs:152,amp:15,a3:5.5,a5:3,cap:34,step:2.4,sink:4.2},
  forest:  {roll:1.7,river:.8, r0:104,rs:150,amp:13,a3:5,  a5:4,cap:28,step:2.4,sink:5.4},
  mountain:{roll:1.2,river:1.1,r0:100,rs:92, amp:30,a3:12, a5:8,cap:86,step:3.2,sink:4.6},
  desert:  {roll:2,  river:.3, r0:86, rs:112,amp:17,a3:9,  a5:7,cap:19,step:3.8,sink:0}};
let TER=TERRAINS.valley;
const riverX=z=>z*.30+Math.sin(z*.011)*46;
function rawNordicY(x,z){
  const r=Math.hypot(x*.88,z*1.02);
  const undul=(Math.sin(x*.0085+.6)*Math.cos(z*.0095-.3)*2.2+Math.sin((x-z)*.013)*.9)*TER.roll;
  const d=Math.abs(x-riverX(z));
  const channel=-5.2*TER.river*Math.exp(-(d*d)/1350);
  const rim=Math.max(0,(r-TER.r0)/TER.rs);
  const ang=Math.atan2(z,x);
  const outer=Math.min(TER.cap,rim*rim*(TER.amp+TER.a3*Math.sin(ang*3+.9)+TER.a5*Math.cos(ang*5-.4)));
  return FLOOR+1.1-TER.sink+undul+channel+outer;
}
// Quantize hillsides above the valley floor into crisp stepped birch-plywood contour tiers while keeping riverbanks smooth
function stepPlyY(raw){
  if(raw<FLOOR+.55)return raw;
  const step=TER.step,rel=raw-(FLOOR+.55),idx=Math.floor(rel/step),frac=rel/step-idx;
  const edge=clamp((frac-.76)/.24,0,1),s=edge*edge*(3-2*edge);
  return FLOOR+.55+(idx+s)*step;
}
// The land never stands in the road's way: around the track it is held under the road (CLEAR_Y below it out to
// CLEAR_R past the edge, then rising CLEAR_K a metre), so tall hills open into a pass wherever a track runs through
// them. clearCap holds that ceiling on the grid of the ground mesh, worked out again for each track (shapeGround).
const GROUND_SIZE=1280,GROUND_SEG=176,CLEAR_Y=4.5,CLEAR_R=14,CLEAR_K=.85;
const clearCap=new Float32Array((GROUND_SEG+1)*(GROUND_SEG+1)).fill(1e9);
// The road lies on the ground. Beside a rail, a wall or a land edge the land comes up to the road: RAISE.under below
// the lowest point of the road nearby (RAISE.span samples either way, so no hump pokes through), level for RAISE.flat
// metres out from the edge, then easing back to the lie of the land by RAISE.reach. Beside an open edge it does not:
// there the land is a cliff, held at least CLIFF.drop below the road for CLIFF.shelf metres out, so a car that goes
// over has somewhere to fall. Where the scenery has water the foot of the cliff is under it, CLIFF.deep below the
// surface for CLIFF.pool metres out: every open edge looks down on water, which is what tells a drop from level
// ground when seen from above. The half of the road toward an open edge stands out over the drop (js/road.js draws
// the cliff face under it), from CLIFF.back metres on the safe side of the middle. A bridge is not lifted to.
// liftW holds how much of the lift each grid point gets (0 to 1) and liftS that times the height it is lifted to.
const RAISE={under:.6,flat:12,reach:80,span:6},CLIFF={drop:10,shelf:22,pool:60,deep:1.5,back:3};
const liftW=new Float32Array((GROUND_SEG+1)*(GROUND_SEG+1)),liftS=new Float32Array((GROUND_SEG+1)*(GROUND_SEG+1));
function lifted(x,z,h){
  const u=clamp((x/GROUND_SIZE+.5)*GROUND_SEG,0,GROUND_SEG-1e-6),v=clamp((z/GROUND_SIZE+.5)*GROUND_SEG,0,GROUND_SEG-1e-6);
  const i=u|0,j=v|0,fu=u-i,fv=v-j,W=GROUND_SEG+1,a=j*W+i,b=a+1,c=a+W,d=c+1,bl=(F)=>(F[a]*(1-fu)+F[b]*fu)*(1-fv)+(F[c]*(1-fu)+F[d]*fu)*fv;
  const w=bl(liftW);return w>1e-4?h+(bl(liftS)/w-h)*w:h;
}
function capAt(x,z){
  const u=clamp((x/GROUND_SIZE+.5)*GROUND_SEG,0,GROUND_SEG-1e-6),v=clamp((z/GROUND_SIZE+.5)*GROUND_SEG,0,GROUND_SEG-1e-6);
  const i=u|0,j=v|0,fu=u-i,fv=v-j,W=GROUND_SEG+1,a=clearCap[j*W+i],b=clearCap[j*W+i+1],c=clearCap[(j+1)*W+i],d=clearCap[(j+1)*W+i+1];
  if(a>1e8&&b>1e8&&c>1e8&&d>1e8)return 1e9;
  const m=Math.min(a,b,c,d)+90,q=t=>Math.min(t,m); // far cells have no ceiling: treat them as high, not endless
  return(q(a)*(1-fu)+q(b)*fu)*(1-fv)+(q(c)*(1-fu)+q(d)*fu)*fv;
}
function hillY(x,z){return lifted(x,z,stepPlyY(Math.min(rawNordicY(x,z),capAt(x,z))))}
// a track that sits just above the sea (META in js/track.js) floods the land up to seaY: only the far hills stay dry.
// A dry scenery (the desert) has no water at all unless the track brings its own sea.
let seaY=null;
const waterLevel=()=>seaY!==null?seaY:TH.dry?-999:WATER_Y;
function groundAt(x,z){
  const h=hillY(x,z),wy=waterLevel();
  return h<wy?{y:wy,water:true}:{y:h,water:false};
}
// Several meshes as one: each keeps its place and turn, and (unless `plain`) its material's colour, painted on its corners.
function bakeMeshes(list,mat,plain){const P=[],N=[],U=[],C=[],v=new THREE.Vector3(),nm=new THREE.Matrix3();
  for(const m of list){m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,c=m.material.color;nm.getNormalMatrix(m.matrix);
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrix);P.push(v.x,v.y,v.z);v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();N.push(v.x,v.y,v.z);U.push(u?u.getX(i):0,u?u.getY(i):0);if(plain)C.push(1,1,1);else C.push(c.r,c.g,c.b)}
    if(g!==m.geometry)g.dispose();m.geometry.dispose()}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));if(!plain)g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));return new THREE.Mesh(g,mat)}
// Painted Scandinavian wooden block cabin
function makeCabin(wallCol,roofCol,s=1){
  const g=new THREE.Group();
  const w=9.4*s,h=5.7*s,d=7.4*s,wMat=woodMat(wallCol,.34),rMat=woodMat(roofCol,.38);
  const walls=bx(w,h,d,wallCol,0,h/2,0,g,wMat);walls.receiveShadow=true;
  bx(w+.6*s,.6*s,d+.7*s,0x646b70,0,.3*s,0,g,woodMat(0x52585e,.48));
  const rLen=Math.hypot(d*.62,4.1*s),rAng=Math.atan2(4.1*s,d*.62);
  for(const sz of[-1,1]){
    const sl=bx(w+1.5*s,.52*s,rLen,roofCol,0,h+1.8*s,sz*d*.31,g,rMat);
    sl.rotation.x=sz*rAng;sl.receiveShadow=true;
  }
  const hw=w/2,hd=d/2,gh=3.8*s,gp=[
    -hw,h,hd, -hw,h,-hd, -hw,h+gh,0,
     hw,h,-hd, hw,h,hd,  hw,h+gh,0,
    -hw,h,hd, hw,h,hd, hw,h+gh,0, -hw,h,hd, hw,h+gh,0, -hw,h+gh,0,
     hw,h,-hd, -hw,h,-hd, -hw,h+gh,0, hw,h,-hd, -hw,h+gh,0, hw,h+gh,0];
  const gabG=new THREE.BufferGeometry();
  gabG.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));
  gabG.computeVertexNormals();
  const gab=new THREE.Mesh(gabG,wMat);gab.castShadow=true;gab.receiveShadow=true;g.add(gab);
  bx(1.1*s,2.3*s,1.1*s,0xdcb47e,2.2*s,h+2.9*s,-1.0*s,g,woodMat(0xdcb47e,.38));
  const zf=d/2+.08*s;
  bx(1.75*s,2.95*s,.22*s,0xf5ebd6,0,1.75*s,zf,g,woodMat(0xf5ebd6,.34));
  // the whole cabin is one mesh, coloured by vertex, and its two windows another (they glow at night): 3 draws with its shadow, not 18
  const body=bakeMeshes(g.children,propM);body.castShadow=body.receiveShadow=true;
  const win=bakeMeshes([-1,1].map(sx=>{const m=new THREE.Mesh(new THREE.BoxGeometry(1.35*s,1.35*s,.22*s),TH.windowM);m.position.set(sx*2.8*s,3.25*s,zf);return m}),TH.windowM,true);
  const out=new THREE.Group();out.add(body,win);return out;
}
const trunkG=new THREE.CylinderGeometry(.48,.7,2.8,7);
// Crags are soft: rounded lumps with smooth shading. ROCK.round is how finely a crag is divided (2: 320 triangles)
// and crag how far its surface swells in and out (a share of its size). A boulder or a loose stone is a cut stone:
// few, flat faces (stone: how finely it is divided, 1: 80 triangles) pushed in and out by chip.
const ROCK={round:2,crag:.2,stone:1,chip:.16};
// smooth shading for loose triangles: every corner gets the average of the faces that meet at its place
function smoothNormals(g){g.computeVertexNormals();const p=g.attributes.position,n=g.attributes.normal,sum=new Map(),key=i=>Math.round(p.getX(i)*500)+','+Math.round(p.getY(i)*500)+','+Math.round(p.getZ(i)*500);
  for(let i=0;i<p.count;i++){const k=key(i),v=sum.get(k)||[0,0,0];v[0]+=n.getX(i);v[1]+=n.getY(i);v[2]+=n.getZ(i);sum.set(k,v)}
  for(let i=0;i<p.count;i++){const v=sum.get(key(i)),l=Math.hypot(v[0],v[1],v[2])||1;n.setXYZ(i,v[0]/l,v[1]/l,v[2]/l)}return g}
const rockG=(()=>{const g=new THREE.IcosahedronGeometry(1.75,ROCK.stone),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),d=1+ROCK.chip*(Math.sin(x*1.9+1)*Math.sin(y*2.3+2)*Math.sin(z*2.1+.5)*2+Math.sin((x-y+z)*1.3)*.6);p.setXYZ(i,x*d,y*d*.9,z*d)}
  g.computeVertexNormals();return g})(); // loose triangles: every face is flat, a cut stone
// Rock that stands up out of the land (buildScenery). A crag is a rough boulder about a metre across before it is
// scaled, flat on its foot, darker low down and lighter on top; three shapes are made once. CRAGS says how they are
// set out: clusters beside the road (one big crag with smaller ones round its foot), no nearer the road than `clear`
// (the verge is driven on) and out to `reach`; `size` is how big the big one is, in metres. A peak is a small
// mountain: `far` metres or more from the road and no taller than `slope` times what it stands beyond `back`, so
// it never stands between the view and the cars. The skyline is a ring of far mountains seen through the haze.
const CRAGS={clear:15,reach:78,size:[2.2,5.6],far:58,back:22,slope:.62,ring:[700,860]};
const cragGs=[11,23,37].map(seed=>{
  const g=new THREE.IcosahedronGeometry(1,ROCK.round),p=g.attributes.position,rt=mulberry(seed),ph=[rt()*6,rt()*6,rt()*6,rt()*6],col=new Float32Array(p.count*3);
  const bump=(x,y,z)=>(Math.sin(x*2.3+ph[0])*Math.sin(y*2.9+ph[1])*Math.sin(z*2.5+ph[2])*.34+Math.sin((x+y*.7-z)*4.3+ph[3])*.13)*ROCK.crag/.34;
  for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const d=1+bump(x,y,z);x*=d*1.08;y=Math.max(-.32,y*d*.92);z*=d;p.setXYZ(i,x,y+.32,z)}
  for(let i=0;i<p.count;i++)col.fill(.7+.4*clamp(p.getY(i)/1.1,0,1),i*3,i*3+3); // darker low down, lighter on top, running smoothly
  g.setAttribute('color',new THREE.BufferAttribute(col,3));return smoothNormals(g)});
// rock with its shade painted in: white, so the colour comes from each crag (instances) or each corner (peaks)
let cragM=null;const cragMat=()=>cragM||(cragM=detailCoat(new THREE.MeshPhongMaterial({vertexColors:true,specular:srgb(0xffffff),shininess:14}),rockU,'rock'));
const skylineMat=new THREE.MeshBasicMaterial({vertexColors:true,fog:false});
// one mountain as loose triangles: a cone of `rings` by `seg` with ridges and gullies running down it. flat: how much
// of the way out from the middle the top is level (a mesa). paint(h01,x,y,z) gives the colour at a corner.
function peakTris(pos,col,cx,cy,cz,R,H,seed,flat,paint,rings=6,seg=13){
  const rt=mulberry(seed),a0=rt()*6,ph=[rt()*6,rt()*6,rt()*6],lobes=3+Math.floor(rt()*3),P=[],c=new THREE.Color();
  for(let j=0;j<=rings;j++)for(let s=0;s<seg;s++){
    const t=j/rings,a=a0+(s+(j%2)*.5)/seg*Math.PI*2,ridge=Math.sin(a*lobes+ph[0])*.5+Math.sin(a*(lobes*2+1)+ph[1])*.25;
    const rr=R*t*(1+ridge*.22*t+(rt()-.5)*.12),h=flat?Math.min(1,(1-t)/(1-flat)*(1+ridge*.2))*(t<flat?1+(rt()-.5)*.06:1):Math.pow(1-t,1.5)*(1+ridge*.35*t*(1-t)*4)+(j&&j<rings?(rt()-.5)*.07:0);
    P.push([cx+Math.cos(a)*rr,cy+Math.max(0,h)*H,cz+Math.sin(a)*rr,clamp(h,0,1)])}
  const tri=(A,B,C)=>{for(const v of[A,B,C]){pos.push(v[0],v[1],v[2]);paint(c,v[3],v[0],v[1],v[2]);col.push(c.r,c.g,c.b)}};
  for(let j=0;j<rings;j++)for(let s=0;s<seg;s++){
    const a=P[j*seg+s],b=P[j*seg+(s+1)%seg],o=j%2?1:0,d=P[(j+1)*seg+(s+o)%seg],e=P[(j+1)*seg+(s+o+seg-1)%seg];
    if(j)tri(a,b,d);tri(a,d,e)}
}
function trisMesh(pos,col,mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();return new THREE.Mesh(g,mat)}
// tufts of grass and loose stones beside the road (buildScenery): how many, how many spots are tried, how close to the
// road they start and how far out they thin away (metres), and how big a stone is (a share of a boulder)
const LITTER={tufts:2600,stones:520,tries:16000,near:1.4,reach:34,stone:[.1,.42]};
// a tuft: seven thin blades leaning out from one foot, dark at the foot and light at the tip (their own shade, so they need no shadow)
const tuftG=(()=>{const pos=[],col=[],rt=mulberry(5);
  for(let b=0;b<7;b++){const a=b/7*Math.PI*2+rt()*.6,lean=.14+rt()*.3,h=.3+rt()*.32,w=.09+rt()*.05,cx=Math.cos(a),cz=Math.sin(a),f=.06;
    const A=[cx*f-cz*w,0,cz*f+cx*w],B=[cx*f+cz*w,0,cz*f-cx*w],C=[cx*(f+lean),h,cz*(f+lean)];
    pos.push(...A,...B,...C,...A,...C,...B);col.push(.55,.55,.55,.55,.55,.55,1.2,1.2,1.2,.55,.55,.55,1.2,1.2,1.2,.55,.55,.55)} // both faces, one normal: straight up
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(pos.map((v,k)=>k%3===1?1:0),3));return g})(); // lit like the ground they stand on
const tuftM=new THREE.MeshLambertMaterial({vertexColors:true});
// Flowers stand in the grass beside the road in clusters, each cluster one colour (buildScenery); all of them are one
// mesh. FLOWERS: how many clusters and how many flowers in one, how wide a cluster is and how far from the road they
// reach (metres), a flower's size, and the colours. None in the snow, the desert or at night under rain.
const FLOWERS={clusters:300,each:[4,10],spread:1.9,near:2.2,reach:30,size:[1.7,2.6],tints:[0xfff6e6,0xffd84a,0xff8fb0,0xb48cff,0xff5a4a,0xffffff]};
// a flower: a thin dark stem and a flat head of six petals round a darker heart, tipped a little toward the view
const flowerG=(()=>{const pos=[],col=[],h=.34,r=.17,tri=(A,B,C,k)=>{pos.push(...A,...B,...C);for(let v=0;v<3;v++)col.push(k[v],k[v],k[v])};
  tri([-.02,0,0],[.02,0,0],[0,h,0],[.16,.16,.2]);tri([.02,0,0],[-.02,0,0],[0,h,0],[.16,.16,.2]);
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2,b=(k+1)/6*Math.PI*2,m=(a+b)/2;
    tri([0,h,0],[Math.cos(b)*r*.55,h+.02,Math.sin(b)*r*.55],[Math.cos(a)*r*.55,h+.02,Math.sin(a)*r*.55],[.5,.62,.62]);
    tri([Math.cos(a)*r*.55,h+.02,Math.sin(a)*r*.55],[Math.cos(b)*r*.55,h+.02,Math.sin(b)*r*.55],[Math.cos(m)*r,h+.05,Math.sin(m)*r],[1.05,1.05,1.25])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(pos.map((v,k)=>k%3===1?1:0),3));return g})();
const flowerM=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
// a round-crowned tree for the forest, and a saguaro cactus (a column with two bent arms) for the desert
// LEAF: cards in a crown and how large one is against the crown, how far the normals turn toward the ball's own
// (1: a smooth ball, 0: every part for itself), the colours underneath and on top (they multiply the look's green),
// how far a bush's green moves to `warm`, and the colours a forest's crowns turn to (`fall`, by the look's own green).
const LEAF={cards:64,card:.4,heart:.7,ball:.9,shade:[.68,.7,.9],sun:[1.34,1.3,.74],warm:[0xa8b83c,.55],fall:[0xf08a3c,0xf06a8c,0xf2c84a]};
function leafBall(R,cy,sq,n,seed){
  let a=seed;const r=()=>(a=(a*1664525+1013904223)>>>0)/4294967296,P=[],N=[],C=[],U=[],v=new THREE.Vector3(),w=new THREE.Vector3(),c=new THREE.Vector3(),ax=new THREE.Vector3(),bx=new THREE.Vector3();
  const put=(p,nn,u,t)=>{w.copy(nn).lerp(c.copy(p).normalize(),LEAF.ball).normalize();
    const k=Math.min(1,Math.max(0,(w.y*.8+w.x*.25+w.z*.2+.55)/1.4)),e=k*k*(3-2*k);
    P.push(p.x,p.y*sq+cy,p.z);N.push(w.x,w.y,w.z);U.push(u,t);for(let q=0;q<3;q++)C.push(LEAF.shade[q]+(LEAF.sun[q]-LEAF.shade[q])*e)};
  // the heart: a solid ball, so nothing shows through the crown
  {const g=new THREE.IcosahedronGeometry(R*LEAF.heart,1),p=g.attributes.position,nn=g.attributes.normal,n0=new THREE.Vector3();
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);n0.fromBufferAttribute(nn,i);put(v,n0,.03,.97)}g.dispose()}
  // the cards: spread evenly over the ball, each turned a little off it and rolled its own way
  const out=new THREE.Vector3(),pt=new THREE.Vector3();
  for(let k=0;k<n;k++){const th=k*2.39996+r()*.5,y=1-2*(k+.5)/n,rr=Math.sqrt(1-y*y),d=R*(.72+r()*.26),h=R*LEAF.card*(.8+r()*.4);
    out.set(Math.cos(th)*rr,y,Math.sin(th)*rr);c.copy(out).multiplyScalar(d);
    w.set(r()-.5,r()-.5,r()-.5).multiplyScalar(.9).add(out).normalize(); // the way the card faces
    ax.set(r()-.5,r()-.5,r()-.5).cross(w).normalize();bx.crossVectors(w,ax);
    const cen=c.clone(),q=(sx,sy)=>pt.copy(cen).addScaledVector(ax,sx*h).addScaledVector(bx,sy*h).clone(),A=q(-1,-1),B=q(1,-1),D=q(1,1),E=q(-1,1),nn=w.clone();
    for(const[p,u,t]of[[A,0,0],[B,1,0],[D,1,1],[A,0,0],[D,1,1],[E,0,1]])put(p,nn,u,t)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return g}
const roundTreeG=leafBall(2.9,6.1,1.12,LEAF.cards,7);
// A pine: three tiers, each a solid cone with needle cards hanging off it, widest at its foot (PINE: where each tier
// starts and ends and how wide it is, cards a tier, their size against the tier's width, how much they droop).
const PINE={tiers:[[2.2,5.6,2.75],[4.7,8,2.1],[7.1,10.3,1.4]],cards:24,card:.36,droop:.5};
const pineG=(()=>{
  let a=11;const r=()=>(a=(a*1664525+1013904223)>>>0)/4294967296,P=[],N=[],C=[],U=[],v=new THREE.Vector3(),w=new THREE.Vector3(),ax=new THREE.Vector3(),bx=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const put=(p,nn,u,t)=>{w.set(p.x,0,p.z).normalize().multiplyScalar(.8).setY(.6).lerp(nn,1-LEAF.ball).normalize(); // lit as one cone
    const k=Math.min(1,Math.max(0,(w.y*.8+w.x*.25+w.z*.2+.55)/1.4)),e=k*k*(3-2*k);
    P.push(p.x,p.y,p.z);N.push(w.x,w.y,w.z);U.push(u,t);for(let q=0;q<3;q++)C.push(LEAF.shade[q]+(LEAF.sun[q]-LEAF.shade[q])*e)};
  for(const[y0,y1,R]of PINE.tiers){
    {const g=new THREE.ConeGeometry(R*.8,y1-y0,9,1).toNonIndexed(),p=g.attributes.position,nn=g.attributes.normal,n0=new THREE.Vector3();g.translate(0,(y0+y1)/2,0);
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);n0.fromBufferAttribute(nn,i);put(v,n0,.03,.97)}g.dispose()}
    for(let k=0;k<PINE.cards;k++){const th=k*2.39996+r()*.4,f=Math.pow((k+.5)/PINE.cards,1.5),rad=R*(1-f)*(.86+r()*.2)+.1,h=R*PINE.card*(.8+r()*.4);
      const cen=new THREE.Vector3(Math.cos(th)*rad,y0+f*(y1-y0)+.15,Math.sin(th)*rad),out=new THREE.Vector3(Math.cos(th),0,Math.sin(th));
      w.copy(out).multiplyScalar(PINE.droop).add(up).add(v.set(r()-.5,r()-.5,r()-.5).multiplyScalar(.5)).normalize(); // the way the card faces: up and a little out
      ax.crossVectors(up,out).normalize();bx.crossVectors(w,ax).normalize();
      const nn=w.clone(),q=(sx,sy)=>cen.clone().addScaledVector(ax,sx*h).addScaledVector(bx,sy*h*1.25),A=q(-1,-1),B=q(1,-1),D=q(1,1),E=q(-1,1);
      for(const[p,u,t]of[[A,0,0],[B,1,0],[D,1,1],[A,0,0],[D,1,1],[E,0,1]])put(p,nn,u,t)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return g})();
const cactusG=(()=>{
  const parts=[];
  const col=(r,h,x,y,z,rot)=>{const g=new THREE.CylinderGeometry(r*.82,r,h,7).toNonIndexed();if(rot)g.rotateZ(rot);g.translate(x,y,z);parts.push(g);
    if(!rot){const cap=new THREE.SphereGeometry(r*.82,7,4,0,Math.PI*2,0,Math.PI/2).toNonIndexed();cap.translate(x,y+h/2,z);parts.push(cap)}};
  col(.62,6.4,0,3.2,0);col(.36,1.5,.9,3.1,0,Math.PI/2);col(.36,2.3,1.5,4.1,0);col(.34,1.3,-.85,3.9,0,Math.PI/2);col(.34,1.8,-1.35,4.7,0);
  const g=new THREE.BufferGeometry();
  for(const a of['position','normal','uv']){const n=a==='uv'?2:3,arr=new Float32Array(parts.reduce((s,p)=>s+p.attributes[a].count*n,0));let o=0;
    for(const p of parts){arr.set(p.attributes[a].array,o);o+=p.attributes[a].count*n}
    g.setAttribute(a,new THREE.BufferAttribute(arr,n))}
  for(const p of parts)p.dispose();
  return g})();
// Small things that grow and lie in a dry land (buildScenery, where the look's dress says cactus): a clump of barrel
// cactus, round and ribbed, lighter on top, some with a pink flower; and an outcrop of flat slabs of rock lying on one
// another, light on top and dark at the sides. Dry shrubs are the tufts, larger and grey-green. Each kind is one
// batch. DRY: how many of each, how far from the road they may be, the sizes of clumps and outcrops, and the colours.
const DRY={barrels:150,shrubs:420,slabs:44,reach:60,barrel:[.7,1.5],slab:[1,2.4],green:[0x5f8f4e,0xa9c46a],flower:0xf06aa0,shrub:0x8c9660};
const mergeGs=(parts,cols)=>{const g=new THREE.BufferGeometry(),n=parts.reduce((t,p)=>t+p.attributes.position.count,0),P=new Float32Array(n*3),Nn=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;
  parts.forEach((p,k)=>{P.set(p.attributes.position.array,o*3);Nn.set(p.attributes.normal.array,o*3);
    for(let i=0;i<p.attributes.position.count;i++){const c=cols[k](p.attributes.position.getY(i),p.attributes.normal.getY(i));C[(o+i)*3]=c.r;C[(o+i)*3+1]=c.g;C[(o+i)*3+2]=c.b}
    o+=p.attributes.position.count;p.dispose()});
  g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(Nn,3));g.setAttribute('color',new THREE.BufferAttribute(C,3));return g};
const barrelG=(()=>{const parts=[],cols=[],lo=srgb(DRY.green[0]),hi=srgb(DRY.green[1]),pink=srgb(DRY.flower);
  for(const[x,z,r,fl]of[[0,0,.5,1],[.62,.2,.34,0],[-.3,.55,.3,1],[-.5,-.4,.24,0]]){
    const b=new THREE.SphereGeometry(r,8,5).toNonIndexed();b.scale(1,1.08,1);b.translate(x,r*.8,z);parts.push(b);
    cols.push(y=>new THREE.Color().copy(lo).lerp(hi,clamp(y/(r*1.9),0,1)**1.5));
    if(fl){const f=new THREE.OctahedronGeometry(r*.26).toNonIndexed();f.scale(1,.6,1);f.translate(x+r*.15,r*1.9,z);parts.push(f);cols.push(()=>pink)}}
  return mergeGs(parts,cols)})();
const slabG=(()=>{const parts=[],cols=[],rs=mulberry(61);let y=0;
  for(const[r,h,x,z]of[[1.25,.5,0,0],[1,.42,.22,-.1],[.78,.4,-.12,.18],[.5,.34,.2,.1]]){
    const b=new THREE.CylinderGeometry(r*(.86+rs()*.1),r,h,6).toNonIndexed();b.scale(1+rs()*.5,1,.75+rs()*.3);b.rotateY(rs()*3);b.rotateZ((rs()-.5)*.14);b.translate(x,y+h/2,z);y+=h*.92;
    const k=.92+rs()*.16;parts.push(b);cols.push((py,ny)=>new THREE.Color().setScalar(ny>.5?1.22*k:.74*k))}
  for(const[x,z,r]of[[1.7,.5,.34],[-1.5,-.9,.28],[.6,1.5,.22]]){const b=new THREE.DodecahedronGeometry(r).toNonIndexed();b.scale(1.2,.7,1);b.translate(x,r*.4,z);parts.push(b);cols.push((py,ny)=>new THREE.Color().setScalar(ny>.4?1.15:.78))}
  const g=mergeGs(parts,cols);g.computeVertexNormals();return g})();
const dryM=new THREE.MeshLambertMaterial({vertexColors:true});
// Things on the rough ground beside the road that a car can hit (OBST, set out by buildObstacles with the scenery,
// the same on every device since it follows from the track). A soft one is a bush, or a small cactus in a dry land:
// a car goes through it, it bursts apart, and the car loses a little speed. A hard one is a boulder: it stops the
// car like a wall does, throws it back a little, and a hard hit dents the car where it struck (js/cars.js). All are
// whole again when a round starts. OBS: r is the size of each for a hit, slow the share of its speed a car keeps
// through a soft one, every the metres of road per one (on average), bounce how hard a boulder throws back, dent how
// a hit on one counts against a knock from a car; clear keeps the road by the grid free, `in` is how far from the
// road the nearest may stand. Battle arenas have none.
// tree: a car that hits a tree faster than `fell` (m/s into it) knocks it over and keeps `keep` of its speed; slower, the
// tree stops it as a boulder does. A blast fells the trees and bursts the soft things within `blast` of its reach. A tree
// takes `time` seconds to go down and lies there, out of the way, until the next round.
// prop: something built that stands on the rough ground and breaks like a soft thing, its boards flying (scatter in
// js/props.js): a stretch of fence along the road, a sign on a post, a stack of crates. One every `every` metres on
// average; a car keeps `slow` of its speed through one. PROPS gives each its size for a hit and the boards it breaks
// into: [long, high, thick, colour, how many].
const OBS={soft:{r:.95,slow:.8,every:20},hard:{r:1.3,every:55,bounce:1.25,dent:1.6},prop:{slow:.86,every:26},tree:{fell:11,keep:.5,time:.9,blast:.85},clear:45,in:2.4,bank:3.4};
const WOODS={post:0x9a6c44,rail:0xc99a62,crate:0xd2a25e,dark:0x8a5e3a,sign:0xf2c84a,arrow:0x2a2c33};
const propG=(parts)=>{const ps=[],cs=[];for(const[w,h,d,x,y,z,color]of parts){const b=new THREE.BoxGeometry(w,h,d).toNonIndexed();b.translate(x,y,z);ps.push(b);const c=srgb(color),top=c.clone().multiplyScalar(1.12);cs.push((py,ny)=>ny>.5?top:c)}return mergeGs(ps,cs)};
const PROPS=[
  {name:'fence',r:1.5,turn:0,g:propG([[.16,1.05,.16,-1.5,.52,0,WOODS.post],[.16,1.05,.16,0,.52,0,WOODS.post],[.16,1.05,.16,1.5,.52,0,WOODS.post],[3.3,.14,.07,0,.86,.1,WOODS.rail],[3.3,.14,.07,0,.48,.1,WOODS.rail]]),
    bits:[[1.05,.16,.16,WOODS.post,3],[1.6,.14,.07,WOODS.rail,4]]},
  {name:'sign',r:.6,turn:Math.PI/2,g:propG([[.13,1.7,.13,0,.85,0,WOODS.post],[1.25,.7,.08,0,1.6,.09,WOODS.sign],[.7,.14,.02,0,1.6,.14,WOODS.arrow],[.14,.4,.02,.3,1.6,.14,WOODS.arrow]]),
    bits:[[1.7,.13,.13,WOODS.post,1],[.62,.7,.08,WOODS.sign,2]]},
  {name:'crates',r:1.05,turn:.4,g:propG([[.9,.9,.9,-.5,.45,0,WOODS.crate],[.9,.9,.9,.5,.45,.12,WOODS.crate],[.8,.8,.8,.05,1.3,.05,WOODS.crate],[.94,.1,.94,-.5,.45,0,WOODS.dark],[.94,.1,.94,.5,.45,.12,WOODS.dark],[.84,.1,.84,.05,1.3,.05,WOODS.dark]]),
    bits:[[.85,.2,.06,WOODS.crate,12],[.85,.1,.06,WOODS.dark,5]]}];
const bushG=leafBall(1,.55,.72,26,3);
let OBST=[];const obstKey=(x,z)=>(Math.floor(x/24)+64)*128+Math.floor(z/24)+64,obstB=new Map(),obstM=new THREE.Matrix4(),obstZ=new THREE.Matrix4().makeScale(0,0,0);
function buildObstacles(T,nearTrack,r){
  const done=()=>{obstB.clear();for(const o of OBST){const n=Math.max(0,Math.ceil((o.r-10)/24)); // a wide thing goes in every square it reaches
    for(let dz=-n;dz<=n;dz++)for(let dx=-n;dx<=n;dx++){const b=obstKey(o.x+dx*24,o.z+dz*24);if(!obstB.has(b))obstB.set(b,[]);obstB.get(b).push(o)}}};
  if(ARENA)OBST=[];
  if(typeof EL==='undefined'||!EL||EL.length!==T.n||(typeof ARENA!=='undefined'&&ARENA))return done();
  const q=new THREE.Quaternion(),eu=new THREE.Euler(),sv=new THREE.Vector3(),pv=new THREE.Vector3();
  for(let i=OBS.clear;i<T.n-OBS.clear;i++)for(const s of[-1,1]){
    if((s<0?EL:ER)[i]<2||CROSS[i]||BRIDGE[i])continue;
    const u=r(),pH=SPACING/OBS.hard.every,pS=pH+SPACING/OBS.soft.every,kind=u<pH?'hard':u<pS?'soft':u<pS+SPACING/OBS.prop.every?'prop':'';if(!kind)continue;
    const prop=kind==='prop'?Math.floor(r()*PROPS.length):undefined;
    const off=T.hw[i]+OBS.in+r()*(VERGE-OBS.in-OBS.bank),x=T.px[i]+T.nx[i]*s*off,z=T.pz[i]+T.nz[i]*s*off;
    if(nearTrack(x,z,1.2)||OBST.some(o=>!o.scenery&&Math.hypot(o.x-x,o.z-z)<4.5))continue;
    OBST.push({x,z,y:T.py[i]-.04,r:prop===undefined?OBS[kind].r:PROPS[prop].r,hard:kind==='hard',alive:true,i,sc:.8+r()*.45,yaw:prop===undefined?r()*6.28:Math.atan2(T.nx[i],T.nz[i])+PROPS[prop].turn+(r()-.5)*.24,prop})}
  PROPS.forEach((P,n)=>{const list=OBST.filter(o=>o.prop===n);if(!list.length)return; // what is built: one mesh per kind
    const im=new THREE.InstancedMesh(P.g,dryM,list.length);
    list.forEach((o,k)=>{q.setFromEuler(eu.set(0,o.yaw,0));o.mx=new THREE.Matrix4().compose(pv.set(o.x,o.y,o.z),q,sv.set(1,1,1));o.im=im;o.k=k;im.setMatrixAt(k,o.mx)});
    im.castShadow=im.receiveShadow=true;sceneryGroup.add(im)});
  for(const hard of[false,true]){const list=OBST.filter(o=>o.hard===hard&&!o.scenery&&o.prop===undefined);if(!list.length)continue;
    const g=hard?rockG:TH.dry?cactusG:bushG,m=hard?rockMat(TH.rock):TH.dry?woodMat(TH.pine[0],.36):leafMat(hexMix(TH.pine[1],...LEAF.warm)),im=new THREE.InstancedMesh(g,m,list.length);
    list.forEach((o,k)=>{const sc=o.sc*(hard?.78:TH.dry?.3:1);q.setFromEuler(eu.set(hard?o.yaw:0,o.yaw,0));sv.set(sc,sc*(hard?.8:1),sc);
      o.mx=new THREE.Matrix4().compose(pv.set(o.x,o.y+(hard?.45*sc:0),o.z),q,sv);o.im=im;o.k=k;im.setMatrixAt(k,o.mx)});
    im.castShadow=im.receiveShadow=true;sceneryGroup.add(im)}
  done();
}
function obstReset(){for(const o of OBST)if(!o.alive){o.alive=true;if(o.im){o.im.setMatrixAt(o.k,o.mx);o.im.instanceMatrix.needsUpdate=true}}
  for(const t of TREES)if(t.fall){t.fall=0;treePose(t,0)}}
// Trees that can be knocked over (TREES, filled with the scenery): each knows its crown and its trunk in their meshes.
// fellTree starts one falling the way (dx, dz); treeTick moves the ones on their way down; treePose lays a tree at an
// angle about its foot. A felled tree is no longer in the way (its OBST entry is off).
let TREES=[];const treeM=new THREE.Matrix4(),treeR=new THREE.Matrix4(),treeAx=new THREE.Vector3();
function treePose(t,a){
  treeAx.set(t.dz,0,-t.dx);if(treeAx.lengthSq()<1e-6)treeAx.set(1,0,0);treeAx.normalize();
  treeM.makeTranslation(t.x,t.y,t.z).multiply(treeR.makeRotationAxis(treeAx,a)).multiply(treeR.makeTranslation(-t.x,-t.y,-t.z));
  for(const[im,k,m0]of t.parts){im.setMatrixAt(k,treeR.multiplyMatrices(treeM,m0));im.instanceMatrix.needsUpdate=true}}
function fellTree(k,dx,dz){const t=TREES[k];if(!t||t.fall)return false;
  const d=Math.hypot(dx,dz)||1;t.dx=dx/d;t.dz=dz/d;t.fall=1e-4;t.o.alive=false;
  if(typeof burst==='function')burst(t.x,t.z,t.hue,14,10,t.y+5*t.s);return true}
function treeTick(dt){for(const t of TREES)if(t.fall>0&&t.fall<1){t.fall=Math.min(1,t.fall+dt/OBS.tree.time);
  const e=t.fall*t.fall,bounce=t.fall>.86?Math.sin((t.fall-.86)/.14*Math.PI)*.05:0;treePose(t,(Math.PI/2-.06)*Math.min(1,e/.74)-bounce)}}
// a soft thing breaks: a bush bursts into leaves, something built into its boards, thrown along (vx, vz)
function obstBreak(o,vx=0,vz=0){o.alive=false;o.im.setMatrixAt(o.k,obstZ);o.im.instanceMatrix.needsUpdate=true;
  if(o.prop!==undefined){if(typeof scatter==='function')scatter(o.x,o.y,o.z,vx,vz,PROPS[o.prop].bits)}
  else if(typeof burst==='function')burst(o.x,o.z,TH.snow?0xf4f7fa:TH.dry?TH.pine[0]:TH.pine[1],12,9,o.y+.8)}
// A blast at (x, z) reaching R: the soft things in it burst and the trees fall away from it. The same on every device.
function obstPop(x,z,R){const reach=R*OBS.tree.blast;
  for(const o of OBST){if(!o.alive)continue;const dx=o.x-x,dz=o.z-z;if(dx*dx+dz*dz>(reach+o.r)*(reach+o.r))continue;
    if(o.tree!==undefined)fellTree(o.tree,dx,dz);
    else if(!o.hard){const d=Math.hypot(dx,dz)||1;obstBreak(o,dx/d*9,dz/d*9)}}}
// A car against the things beside the road. mode 2: the host's physics, all of it. 1: a guest's own car between the
// host's messages, pushed off a boulder so it does not sink into it. 0: only what shows (a soft thing bursts).
function obstHit(b,mode,at=b.idx){
  if(!OBST.length||b.crate||b.falling||!b.alive)return;
  for(let d=0;d<9;d++){const L=obstB.get(obstKey(b.x+(d%3-1)*24,b.z+(Math.floor(d/3)-1)*24));if(!L)continue;
    for(const o of L){if(!o.alive)continue;const dx=b.x-o.x,dz=b.z-o.z,R=o.r+(b.rr||1),d2=dx*dx+dz*dz;if(d2>=R*R||b.y-o.y>1.6)continue;
      if(!o.hard){obstBreak(o,b.vx,b.vz);
        if(mode===2){const keep=o.prop===undefined?OBS.soft.slow:OBS.prop.slow;b.vx*=keep;b.vz*=keep;if(typeof rumble==='function')rumble(b,.4,120);emit('snd',1,b.x,b.z,7)}
        continue}
      if(!mode)continue;
      const dist=Math.sqrt(d2)||.01,nx=dx/dist,nz=dz/dist,vn=-(b.vx*nx+b.vz*nz);
      if(mode===2&&o.tree!==undefined&&vn>OBS.tree.fell){ // fast enough: the tree goes over and the car ploughs on, slower and dented
        emit('tree',o.tree,-nx,-nz);b.vx*=OBS.tree.keep;b.vz*=OBS.tree.keep;
        bodyHit(b,o.x,o.z,vn*OBS.hard.dent*.6);shake=Math.min(1,shake+vn/50);rumble(b,vn/25,200);emit('snd',1,b.x,b.z,vn);continue}
      b.x=o.x+nx*R;b.z=o.z+nz*R;
      if(vn>0){b.vx+=nx*vn*OBS.hard.bounce;b.vz+=nz*vn*OBS.hard.bounce;
        if(mode===2&&vn>6){bodyHit(b,o.x,o.z,vn*OBS.hard.dent);shake=Math.min(1,shake+vn/40);rumble(b,vn/25,160);emit('snd',1,b.x,b.z,vn);emit('sparks',b.x-nx*(b.rr||1),b.z-nz*(b.rr||1))}}}}
}
const SHARED_ARENA_GEOS=new Set([pineG,trunkG,rockG,flowerG,roundTreeG,cactusG,barrelG,slabG,bushG,...cragGs]);
function disposeGroup(grp){
  for(const o of[...grp.children]){
    grp.remove(o);
    o.traverse(n=>{if(n.geometry&&!n.isInstancedMesh&&!SHARED_ARENA_GEOS.has(n.geometry))n.geometry.dispose()});
  }
}
const sceneryGroup=new THREE.Group();scene.add(sceneryGroup);
function buildScenery(T){
  disposeGroup(sceneryGroup);grassRoad(T);OBST=[];TREES=[];
  const r=mulberry(91+(T.seed||0)*31);
  const nearTrack=(x,z,pad)=>{
    for(let i=0;i<T.n;i+=3){const dx=x-T.px[i],dz=z-T.pz[i],lim=T.hw[i]+pad;if(dx*dx+dz*dz<lim*lim)return true}
    return false;
  };
  // 1. Painted Scandinavian wooden block cabins on the hillsides
  const cabinSpots=[
    [-126,-92,0xb8382c,TH.roof,.35,1.15],
    [124,86,0xd6963a,TH.roof,-.48,1.12],
    [-148,118,0x42677e,TH.roof,-.45,1.12],
    [168,-112,0xb8382c,TH.roof,.55,1.10]];
  const cabins=[],dress=Object.assign({cabins:true,groves:16,trees:64,per:3,rocks:20,rockSize:1,crags:9,peaks:6,peakH:34,skyline:16,skyH:120},TH.dress);
  // Tall things keep SIGHT metres clear of the road's edge. Crowns thin out round the cars on the screen (PEEK above),
  // so trees can stand fairly close; a cabin keeps further off, as it does not.
  // what a car on the open land runs into (OBST): a thing with im is soft and bursts, the rest stop it
  const solid=(x,y,z,r,im,k,m4)=>{const o={x,z,y,r,hard:!im,alive:true,sc:1,im,k,mx:im?m4.clone():null,scenery:true};OBST.push(o);return o};
  const SIGHT=12,nearCabin=(x,z,pad=24)=>cabins.some(([cx,cz])=>Math.hypot(x-cx,z-cz)<pad);
  // each cabin stands on its own spot if that is dry land clear of the road, else on the nearest such spot found nearby
  for(let[cx,cz,wc,rc,rot,sc]of dress.cabins?cabinSpots:[]){
    let g=groundAt(cx,cz);const ok=()=>!(g.water||g.y<WATER_Y+1.0||nearTrack(cx,cz,36)||nearCabin(cx,cz,50));
    for(let k=0,x0=cx,z0=cz;k<40&&!ok();k++){cx=x0+(r()-.5)*(60+k*6);cz=z0+(r()-.5)*(60+k*6);g=groundAt(cx,cz)}
    if(!ok())continue;
    const h=makeCabin(wc,rc,sc);
    h.position.set(cx,g.y-.2,cz);h.rotation.y=rot;sceneryGroup.add(h);
    cabins.push([cx,cz]);solid(cx,g.y,cz,4.6*sc);
  }
  const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),sv=new THREE.Vector3(),eu=new THREE.Euler();
  // 2. Lathe-turned Danish wooden pine groves
  const groves=[];
  for(let k=0;k<180+dress.groves*8&&groves.length<dress.groves;k++){
    const gx=(r()-.5)*520,gz=(r()-.5)*460,g=groundAt(gx,gz);
    if(g.water||g.y<WATER_Y+1.2||nearTrack(gx,gz,SIGHT+4)||nearCabin(gx,gz,20))continue;
    if(groves.some(([ox,oz])=>Math.hypot(gx-ox,gz-oz)<(dress.groves>30?24:40)))continue;
    groves.push([gx,gz]);
  }
  const treeCoords=[];
  for(const[gx,gz]of groves){
    let left=dress.per+Math.floor(r()*4);
    for(let a=0;a<24+dress.per*3&&left>0&&treeCoords.length<dress.trees;a++){
      const ang=r()*Math.PI*2,rad=4+r()*24,x=gx+Math.cos(ang)*rad,z=gz+Math.sin(ang)*rad,g=groundAt(x,z);
      if(g.water||g.y<WATER_Y+.9||nearTrack(x,z,SIGHT)||nearCabin(x,z,17))continue;
      if(treeCoords.some(([tx,,tz])=>Math.hypot(x-tx,z-tz)<6.2))continue;
      treeCoords.push([x,g.y,z]);left--;
    }
    if(treeCoords.length>=dress.trees)break;
  }
  const nT=treeCoords.length,c0=Math.ceil(nT/3),c1=Math.ceil((nT-c0)/2),c2=nT-c0-c1;
  // pines everywhere; a forest mixes in round-crowned trees, a desert grows cactus instead
  const crownG=dress.cactus?cactusG:pineG,crownMat=c=>dress.cactus?woodMat(c,.36):leafMat(c); // a cactus stands stiff
  // a leafy scenery has round crowns only: one in three green, the others turned (LEAF.fall)
  const crowns=dress.leafy?[
    new THREE.InstancedMesh(roundTreeG,leafMat(LEAF.fall[0]),c0),
    new THREE.InstancedMesh(roundTreeG,leafMat(LEAF.fall[1]),c1),
    new THREE.InstancedMesh(roundTreeG,leafMat(TH.pine[2]),c2)]:[
    new THREE.InstancedMesh(crownG,crownMat(TH.pine[0]),c0),
    new THREE.InstancedMesh(crownG,crownMat(TH.pine[1]),c1),
    new THREE.InstancedMesh(crownG,crownMat(TH.pine[2]),c2)];
  const trunks=new THREE.InstancedMesh(trunkG,woodMat(TH.trunk,.4),dress.cactus?0:nT);
  const ci=[0,0,0];
  treeCoords.forEach(([x,gy,z],k)=>{
    const s=.82+r()*.56,sy=s*(.96+r()*.32),ry=r()*Math.PI*2;
    q.setFromEuler(eu.set(0,ry,0));sv.set(s,sy,s);
    const parts=[];
    if(!dress.cactus){mx.compose(new THREE.Vector3(x,gy+1.2*sy,z),q,sv);trunks.setMatrixAt(k,mx);parts.push([trunks,k,mx.clone()])}
    mx.compose(new THREE.Vector3(x,gy,z),q,sv);crowns[k%3].setMatrixAt(ci[k%3]++,mx);parts.push([crowns[k%3],ci[k%3]-1,mx.clone()]);
    if(dress.cactus)solid(x,gy,z,.95*s,crowns[k%3],ci[k%3]-1,mx); // a car breaks a cactus
    else{const o=solid(x,gy,z,.6*s);o.tree=TREES.length;TREES.push({o,x,y:gy,z,s,parts,fall:0,dx:1,dz:0,hue:crowns[k%3].material.color.getHex()})} // a tree stops a slow car and is knocked over by a fast one
  });
  for(const m of[...crowns,trunks]){m.castShadow=true;m.receiveShadow=true;sceneryGroup.add(m)}
  // 3. Smooth wooden river pebbles
  const rockCoords=[];
  for(let k=0;k<150+dress.rocks*6&&rockCoords.length<dress.rocks;k++){
    const x=(r()-.5)*460,z=(r()-.5)*400,g=groundAt(x,z);
    if(g.water||nearTrack(x,z,16)||nearCabin(x,z,16))continue;
    if(rockCoords.some(([rx,,rz])=>Math.hypot(x-rx,z-rz)<(dress.rocks>30?9:14)))continue;
    rockCoords.push([x,g.y,z]);
  }
  const rockIM=new THREE.InstancedMesh(rockG,rockMat(TH.rock),rockCoords.length);
  rockIM.castShadow=rockIM.receiveShadow=true;rockIM.userData.rocks=true;
  rockCoords.forEach(([x,gy,z],k)=>{
    const S=dress.rockSize,sx=(.85+r()*1.1)*S,sy=(.5+r()*.45)*S,sz=(.85+r()*1.1)*S;
    q.setFromEuler(eu.set((r()-.5)*.3,r()*Math.PI,(r()-.5)*.3));sv.set(sx,sy,sz);
    mx.compose(new THREE.Vector3(x,gy+.3*sy,z),q,sv);rockIM.setMatrixAt(k,mx);solid(x,gy,z,1.45*Math.min(sx,sz));
  });
  sceneryGroup.add(rockIM);
  // 3b. Rock standing out of the land (CRAGS): clusters of crags beside the road, small mountains further back
  // and a skyline of far ones. Snow lies on top of all of it in the snow and high on the mountains.
  {const rc=mulberry(417+(T.seed||0)*17),wy=waterLevel(),crags=[],peaks=[],cRock=srgb(TH.rock),cTop=srgb(hexMix(TH.rock,TH.snow?0xf2f5f8:TH.ground[3],TH.snow?.9:.35)),cSnow=srgb(TH.lights?hexMix(0xf2f5f8,0x1c3350,.55):0xf4f7fa),
      cStr=(TH.strata||[TH.rock,TH.rock]).map(c=>srgb(hexMix(c,TH.rock,dress.cactus?.25:.6))),snowLine=TH.snow?.3:dress.snowcap?.62:2;
    const distTo=(x,z)=>{let m=1e9;for(let i=0;i<T.n;i+=3){const d=Math.hypot(x-T.px[i],z-T.pz[i])-T.hw[i];if(d<m)m=d}return m};
    for(let k=0;k<dress.crags*12&&crags.length<dress.crags*5;k++){
      const i=Math.floor(rc()*T.n),side=rc()<.5?-1:1,off=T.hw[i]+CRAGS.clear+rc()*rc()*CRAGS.reach,x=T.px[i]+T.nx[i]*side*off,z=T.pz[i]+T.nz[i]*side*off,S=CRAGS.size[0]+rc()*rc()*(CRAGS.size[1]-CRAGS.size[0]);
      if(nearTrack(x,z,CRAGS.clear+S)||nearCabin(x,z,14+S)||hillY(x,z)<wy+.3)continue;
      if(crags.some(c=>c[4]&&Math.hypot(x-c[0],z-c[2])<28))continue;
      crags.push([x,hillY(x,z),z,S*(dress.tall&&rc()<.45?1.5+rc():1),1,S]);
      for(let n=2+Math.floor(rc()*5),a=rc()*6;n>0;n--){a+=1+rc()*1.6;const s2=S*(.22+rc()*.4),d=S*(.75+rc()*.9)+s2*.6,x2=x+Math.cos(a)*d,z2=z+Math.sin(a)*d,y2=hillY(x2,z2);
        if(y2<wy+.2||nearTrack(x2,z2,CRAGS.clear-1))continue;crags.push([x2,y2,z2,s2*(.7+rc()*.5),0,s2])}}
    if(crags.length){const ims=cragGs.map((g,v)=>new THREE.InstancedMesh(g,cragMat(),crags.filter((_,k)=>k%3===v).length)),at=[0,0,0],col=new THREE.Color();
      crags.forEach(([x,y,z,sy,big,S],k)=>{const v=k%3;q.setFromEuler(eu.set((rc()-.5)*.35,rc()*Math.PI*2,(rc()-.5)*.35));sv.set(S*(.85+rc()*.4),sy,S*(.85+rc()*.4));
        solid(x,y,z,S*.8);mx.compose(new THREE.Vector3(x,y-S*.12,z),q,sv);ims[v].setMatrixAt(at[v],mx);ims[v].setColorAt(at[v]++,col.copy(cRock).lerp(cStr[k%2],rc()*.5).multiplyScalar(.86+rc()*.3))});
      for(const im of ims){im.castShadow=true;im.receiveShadow=true;im.userData.crags=true;sceneryGroup.add(im)}}
    // small mountains: rock low down, the colour of the high land (or snow) on top
    const paint=(c,h,x,y,z)=>{const band=Math.floor(y*.22+Math.sin(x*.05+z*.07))%2?0:1;c.copy(cStr[band]).lerp(cRock,dress.cactus?.15:.5).lerp(cTop,dress.cactus?0:clamp((h-.35)*1.4,0,.6));
      if(h>snowLine+Math.sin(x*.21+z*.17)*.06)c.copy(cSnow);c.multiplyScalar(.82+.3*h)};
    for(let k=0;k<dress.peaks*14&&peaks.length<dress.peaks;k++){
      const x=(rc()-.5)*720,z=(rc()-.5)*660,d=distTo(x,z);if(d<CRAGS.far)continue;
      const H=Math.min(dress.peakH,(d-CRAGS.back)*CRAGS.slope)*(.6+rc()*.4),R=H*(dress.cactus?.75+rc()*.4:1+rc()*.5),y=hillY(x,z);
      if(H<12||y<wy+.5||nearCabin(x,z,R+12)||peaks.some(p=>Math.hypot(x-p[0],z-p[1])<(R+p[2])*.7))continue;
      peaks.push([x,z,R,H,y]);solid(x,y,z,R*.7)}
    if(peaks.length){const pos=[],col=[];peaks.forEach(([x,z,R,H,y],k)=>peakTris(pos,col,x,y-3,z,R,H+3,900+k*7+(T.seed||0),dress.cactus?.42+rc()*.2:0,paint));
      const m=trisMesh(pos,col,cragMat());m.receiveShadow=true;m.castShadow=true;m.userData.peaks=peaks.length;sceneryGroup.add(m)}
    // the skyline: far mountains past the edge of the land, in the colour of the haze, paler the further they are
    {const pos=[],col=[],haze=srgb(TH.fog),far=srgb(hexMix(TH.fog,hexMix(TH.rock,TH.sky[2],.5),.42)),cap=srgb(hexMix(TH.fog,0xffffff,.5));
      for(let k=0,n=dress.skyline;k<n;k++){const a=(k+rc()*.7)/n*Math.PI*2,rad=CRAGS.ring[0]+rc()*(CRAGS.ring[1]-CRAGS.ring[0]),H=dress.skyH*(.45+rc()*.75),near=1-(rad-CRAGS.ring[0])/(CRAGS.ring[1]-CRAGS.ring[0]);
        peakTris(pos,col,Math.cos(a)*rad,FLOOR-8,Math.sin(a)*rad,H*(1.5+rc()),H,300+k*5,dress.cactus?.35:0,(c,h)=>{c.copy(haze).lerp(far,.45+.55*near);if(!dress.cactus&&h>.6)c.lerp(cap,.7);c.lerp(haze,(1-h)*.55)},4,9)}
      const m=trisMesh(pos,col,skylineMat);m.userData.skyline=true;sceneryGroup.add(m)}
    sceneryGroup.userData.rock={crags,peaks}}
  // 4. Tiny wooden toy sailboat resting on the glossy blue river
  for(const bz of[-62,92]){
    const bx0=riverX(bz);
    if(nearTrack(bx0,bz,18)||!groundAt(bx0,bz).water||seaY!==null)continue;
    const boat=new THREE.Group();boat.position.set(bx0,WATER_Y+.35,bz);boat.rotation.y=.65;
    bx(2.6,.9,5.2,0xdcb47e,0,0,0,boat,woodMat(0xdcb47e,.35));
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,5.2,8),brassMat);mast.position.y=2.8;boat.add(mast);
    bx(.18,3.6,2.8,0xf6efe0,0,2.5,.7,boat,woodMat(0xf6efe0,.38));
    sceneryGroup.add(boat);break;
  }
  // 5. Small things on the land beside the road: tufts of grass and loose stones, thickest close to the road where the
  // view is. A tuft is dark at its foot and light at its tips; none grow in the snow and few in the desert. LITTER has the numbers.
  {const rl=mulberry(733+(T.seed||0)*13),tufts=[],stones=[],wy=waterLevel(),want=TH.snow?0:TH.dry?LITTER.tufts*.3:LITTER.tufts;
    for(let k=0;k<LITTER.tries&&(tufts.length<want||stones.length<LITTER.stones);k++){
      const i=Math.floor(rl()*T.n),side=rl()<.5?-1:1,off=T.hw[i]+LITTER.near+rl()*rl()*LITTER.reach,x=T.px[i]+T.nx[i]*side*off,z=T.pz[i]+T.nz[i]*side*off,stone=rl()<.24;
      if(nearTrack(x,z,LITTER.near*.8))continue;
      const y=hillY(x,z);if(y<wy+.25||Math.abs(y-T.py[i])>6)continue;
      if(Math.abs(hillY(x+1.2,z)-y)+Math.abs(hillY(x,z+1.2)-y)>.35)continue; // not on a step or a cliff
      if(stone){if(stones.length<LITTER.stones)stones.push([x,y,z])}else if(tufts.length<want)tufts.push([x,y,z])}
    if(tufts.length){const im=new THREE.InstancedMesh(tuftG,tuftM,tufts.length),col=new THREE.Color(),base=srgb(TH.dry?0xb39a58:hexMix(TH.ground[1],TH.pine[1],.22));
      tufts.forEach(([x,y,z],k)=>{const sc=.7+rl()*.9;q.setFromEuler(eu.set((rl()-.5)*.2,rl()*Math.PI*2,(rl()-.5)*.2));sv.set(sc,sc*(.7+rl()*.7),sc);
        mx.compose(new THREE.Vector3(x,y-.06,z),q,sv);im.setMatrixAt(k,mx);im.setColorAt(k,col.copy(base).multiplyScalar(.8+rl()*.45))});
      im.receiveShadow=true;sceneryGroup.add(im)}
    if(stones.length){const im=new THREE.InstancedMesh(rockG,rockMat(TH.rock),stones.length);
      stones.forEach(([x,y,z],k)=>{const sc=LITTER.stone[0]+rl()*rl()*(LITTER.stone[1]-LITTER.stone[0]);q.setFromEuler(eu.set(rl()*3,rl()*6,rl()*3));sv.set(sc*(.8+rl()*.5),sc*(.5+rl()*.4),sc*(.8+rl()*.5));
        mx.compose(new THREE.Vector3(x,y+sc*.25,z),q,sv);im.setMatrixAt(k,mx)});
      im.receiveShadow=true;sceneryGroup.add(im)}} // loose stones are too small for a shadow of their own to show
  // 5b. Flowers in the grass, in clusters of one colour (FLOWERS)
  if(!TH.snow&&!TH.dry){const rf=mulberry(1543+(T.seed||0)*29),wy=waterLevel(),spots=[],col=new THREE.Color();
    for(let k=0,c=0;k<FLOWERS.clusters*8&&c<FLOWERS.clusters;k++){
      const i=Math.floor(rf()*T.n),side=rf()<.5?-1:1,off=T.hw[i]+VERGE+FLOWERS.near+rf()*rf()*FLOWERS.reach,cx=T.px[i]+T.nx[i]*side*off,cz=T.pz[i]+T.nz[i]*side*off;
      if(nearTrack(cx,cz,VERGE+FLOWERS.near*.6))continue;
      const tint=FLOWERS.tints[Math.floor(rf()*FLOWERS.tints.length)],n=FLOWERS.each[0]+Math.floor(rf()*(FLOWERS.each[1]-FLOWERS.each[0]+1));c++;
      for(let f=0;f<n;f++){const a=rf()*Math.PI*2,d=Math.sqrt(rf())*FLOWERS.spread,x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d,y=hillY(x,z);
        if(y<wy+.3||Math.abs(y-T.py[i])>6||Math.abs(hillY(x+1,z)-y)+Math.abs(hillY(x,z+1)-y)>.3||nearTrack(x,z,VERGE))continue;
        spots.push([x,y,z,tint])}}
    if(spots.length){const im=new THREE.InstancedMesh(flowerG,flowerM,spots.length);
      spots.forEach(([x,y,z,tint],k)=>{const sc=FLOWERS.size[0]+rf()*(FLOWERS.size[1]-FLOWERS.size[0]);q.setFromEuler(eu.set((rf()-.5)*.5,rf()*Math.PI*2,(rf()-.5)*.5));sv.set(sc,sc*(.8+rf()*.6),sc);
        mx.compose(new THREE.Vector3(x,y-.02,z),q,sv);im.setMatrixAt(k,mx);im.setColorAt(k,col.copy(srgb(tint)).multiplyScalar(.9+rf()*.2))});
      im.receiveShadow=true;im.userData.flowers=true;sceneryGroup.add(im)}}
  // 6. A dry land has its own small things (DRY): clumps of barrel cactus, dry shrubs and outcrops of slab rock,
  // past the rough ground beside the road and thickest near it.
  if(dress.cactus){const rd=mulberry(977+(T.seed||0)*19),spots={barrels:[],shrubs:[],slabs:[]},kinds=Object.keys(spots);
    for(let k=0;k<12000&&kinds.some(n=>spots[n].length<DRY[n]);k++){
      const i=Math.floor(rd()*T.n),side=rd()<.5?-1:1,kind=kinds[k%3],off=T.hw[i]+VERGE+(kind==='slabs'?4:1.5)+rd()*rd()*DRY.reach,x=T.px[i]+T.nx[i]*side*off,z=T.pz[i]+T.nz[i]*side*off;
      if(spots[kind].length>=DRY[kind]||nearTrack(x,z,VERGE+(kind==='slabs'?3:1)))continue;
      const y=hillY(x,z);if(y<waterLevel()+.25||Math.abs(y-T.py[i])>8)continue;
      if(Math.abs(hillY(x+1.5,z)-y)+Math.abs(hillY(x,z+1.5)-y)>.5)continue; // not on a step or a cliff
      if(kind!=='shrubs'&&spots[kind].some(p=>Math.hypot(p[0]-x,p[2]-z)<(kind==='slabs'?9:3)))continue;
      spots[kind].push([x,y,z])}
    const put=(g,m,list,size,sink,tint)=>{if(!list.length)return;const im=new THREE.InstancedMesh(g,m,list.length),col=new THREE.Color();
      list.forEach(([x,y,z],k)=>{const sc=size[0]+rd()*(size[1]-size[0]);q.setFromEuler(eu.set(0,rd()*Math.PI*2,0));sv.set(sc,sc*(.85+rd()*.3),sc);
        mx.compose(new THREE.Vector3(x,y-sink*sc,z),q,sv);im.setMatrixAt(k,mx);if(g===barrelG)solid(x,y,z,.7*sc,im,k,mx);else if(g===slabG)solid(x,y,z,1.3*sc);if(tint)im.setColorAt(k,col.copy(tint(k)).multiplyScalar(.88+rd()*.24))});
      im.castShadow=im.receiveShadow=true;sceneryGroup.add(im)};
    const str=(TH.strata||[TH.rock,TH.rock]).map(c=>srgb(hexMix(c,TH.rock,.2))),shrub=srgb(DRY.shrub),white=srgb(0xffffff);
    put(barrelG,dryM,spots.barrels,DRY.barrel,.04,()=>white);
    put(slabG,dryM,spots.slabs,DRY.slab,.08,k=>str[k%2]);
    put(tuftG,tuftM,spots.shrubs,[1.6,3],.03,()=>shrub)}
  buildObstacles(T,nearTrack,mulberry(1213+(T.seed||0)*23)); // bushes and boulders a car can hit
  themeDecor(T); // lamps, snow banks and the like for the current theme (js/theme.js)
}
// The stepped birch-plywood valley, the cerulean water plane and the gradient sky dome.
// Their colours come from the theme: paintGround and paintSky are called by applyTheme (js/theme.js).
const groundGeo=new THREE.PlaneGeometry(GROUND_SIZE,GROUND_SIZE,GROUND_SEG,GROUND_SEG);groundGeo.rotateX(-Math.PI/2);
{const pos=groundGeo.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,hillY(pos.getX(i),pos.getZ(i)));
  groundGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(pos.count*3),3));groundGeo.computeVertexNormals()}
// Shape the land for the current look's terrain and this track. True when it changed (the caller repaints it).
let groundKey='';
function shapeGround(T){
  const id=TH.terrain||'valley',key=id+'|'+waterLevel()+'|'+(typeof ARENA!=='undefined'&&ARENA?'a|':'')+(T?T.n+':'+T.px[0]+':'+T.pz[T.n>>1]+':'+T.py[T.n>>2]+':'+(T.seed||0):'');
  if(key===groundKey)return false;
  groundKey=key;TER=TERRAINS[id];clearCap.fill(1e9);liftW.fill(0);liftS.fill(0);
  if(T){const W=GROUND_SEG+1,cell=GROUND_SIZE/GROUND_SEG,reach=Math.ceil(130/cell),near=new Float32Array(W*W).fill(1e9),eff=new Float32Array(W*W).fill(1e9),who=new Int32Array(W*W).fill(-1),top=new Float32Array(W*W).fill(1e9);
    // the track as the road has it (js/road.js): its edges, and which samples are a bridge or a crossroads
    const built=typeof BRIDGE!=='undefined'&&BRIDGE&&BRIDGE.length===T.n&&PX===T.px,el=built?EL:T.el,er=built?ER:T.er,n=T.n,w=i=>((i%n)+n)%n;
    // the lowest the road gets within RAISE.span samples of each one: what the land beside and under it is lifted to
    const low=new Float32Array(n);for(let i=0;i<n;i++){let m=1e9;for(let d=-RAISE.span;d<=RAISE.span;d++)m=Math.min(m,T.py[w(i+d)]);low[i]=m-RAISE.under}
    for(let i=0;i<n;i+=2){const ci=Math.round((T.px[i]/GROUND_SIZE+.5)*GROUND_SEG),cj=Math.round((T.pz[i]/GROUND_SIZE+.5)*GROUND_SEG),br=built&&BRIDGE[i];
      for(let j=Math.max(0,cj-reach);j<=Math.min(GROUND_SEG,cj+reach);j++)for(let k=Math.max(0,ci-reach);k<=Math.min(GROUND_SEG,ci+reach);k++){
        const gx=(k/GROUND_SEG-.5)*GROUND_SIZE-T.px[i],gz=(j/GROUND_SEG-.5)*GROUND_SIZE-T.pz[i],d=Math.hypot(gx,gz);
        const cap=T.py[i]-CLEAR_Y+Math.max(0,d-T.hw[i]-CLEAR_R-cell)*CLEAR_K;if(cap<clearCap[j*W+k])clearCap[j*W+k]=cap;
        if(d<T.hw[i]+cell*1.45&&low[i]<top[j*W+k])top[j*W+k]=low[i]; // no land lifted to one stretch may come up through another (the road under a bridge, the foot of a ramp)
        // which stretch a spot belongs to: the nearest one, counting the rough ground of a shore as part of its road,
        // so the ground just past its far edge is this stretch's drop and not the land of another one beyond
        if(!br){const de=d-((gx*T.nx[i]+gz*T.nz[i]<0?el[i]:er[i])===3?VERGE:0);if(de<eff[j*W+k]){eff[j*W+k]=de;near[j*W+k]=d;who[j*W+k]=i}}}}
    // each grid point by the stretch of road nearest to it: lifted to the road, or kept low as the foot of a cliff
    const span=Math.ceil(cell*1.3/SPACING);
    for(let v=0;v<W*W;v++){const i=who[v];if(i<0)continue;
      const x=(v%W/GROUND_SEG-.5)*GROUND_SIZE,z=(Math.floor(v/W)/GROUND_SEG-.5)*GROUND_SIZE,lat=(x-T.px[i])*T.nx[i]+(z-T.pz[i])*T.nz[i],out=near[v]-T.hw[i];
      // a drop on that side here or within a grid cell or so along the road: the land is already down where an open stretch begins and ends, so the whole of it is a real drop
      // (0: none. 1: right at the road. 2: beyond the rough ground of a shore, which is land like any other up to there)
      const open=s=>{let r=0;for(let d=-span;d<=span;d++){const j=w(i+d),e=s<0?el[j]:er[j];if(built&&CROSS[j])continue;if(!e)return 1;if(e===3)r=2}return r},side=lat<0?-1:1;
      const o=open(side),past=o===2?out-VERGE+cell:out; // the land falls away under the far part of a shore's rough ground, so none of it shows beyond the edge a car falls from
      if(o===1||o===2&&past>0||Math.abs(lat)<CLIFF.back&&open(-side)===1){
        const wy=waterLevel(),wet=wy>-900,cap=(wet?Math.min(T.py[i]-CLIFF.drop,wy-CLIFF.deep):T.py[i]-CLIFF.drop)+Math.max(0,past-(wet?CLIFF.pool:CLIFF.shelf))*CLEAR_K;
        if(cap<clearCap[v])clearCap[v]=cap;continue}
      const t=clamp((out-RAISE.flat)/(RAISE.reach-RAISE.flat),0,1),wt=1-t*t*(3-2*t);liftW[v]=wt;liftS[v]=wt*Math.min(low[i],top[v])}}
  const pos=groundGeo.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,hillY(pos.getX(i),pos.getZ(i)));
  pos.needsUpdate=true;groundGeo.computeVertexNormals();groundGeo.computeBoundingSphere();
  return true;
}
// Open land. Beside a road that has land next to it a car can drive off onto the ground itself: no bank of rock and
// no rail stops it. landY is the height of the land as it is drawn (the two triangles of the grid square under the
// spot), so a car stands on what you see. landUnder says whether a car at height y beside road sample i (lat metres
// from its middle) has land to be on, and how high: not on a bridge, not over water, and not where the land lies
// more than OPEN.step below it (OPEN.fall for a car in the air), which is a drop like any other. For OPEN.ramp metres
// past the road or its rough ground the surface runs down from the road to the land. On the land a car keeps
// OPEN.slow of its top speed, and a slope steeper than OPEN.steep stops it like a wall. Battle arenas keep their walls.
const OPEN={ramp:3,step:1.1,fall:3,slow:.5,steep:.75,far:6};
function landY(x,z){
  const gx=(x/GROUND_SIZE+.5)*GROUND_SEG,gz=(z/GROUND_SIZE+.5)*GROUND_SEG,i=Math.floor(gx),j=Math.floor(gz);
  if(i<0||j<0||i>=GROUND_SEG||j>=GROUND_SEG)return -1e9;
  const p=groundGeo.attributes.position.array,W=GROUND_SEG+1,fx=gx-i,fz=gz-j,a=p[(j*W+i)*3+1],b=p[((j+1)*W+i)*3+1],c=p[((j+1)*W+i+1)*3+1],d=p[(j*W+i+1)*3+1];
  return fx+fz<=1?a+(d-a)*fx+(b-a)*fz:c+(b-c)*(1-fx)+(d-c)*(1-fz)}
function landUnder(i,lat,x,z,y,air){
  if(ARENA||BRIDGE[i]||CROSS[i])return null;
  const g=landY(x,z);if(g<waterLevel()+.05)return null;
  const over=Math.abs(lat)-extOf(i,lat),top=surfY(i,x,z)-.04,h=over<OPEN.ramp&&top-g<OPEN.step*2&&top>g?top+(g-top)*clamp(over/OPEN.ramp,0,1):g;
  return y-h>(air?OPEN.fall:OPEN.step)?null:h}
function placeWater(){water.position.y=waterYU.value=waterLevel();water.visible=water.position.y>-900}
// The land, and everything else that shows bare ground or rock, carries the surface detail of js/detail.js: landU is
// grass, sand or snow by the look (applyTheme in js/theme.js) on what faces up, and rock on what is steep.
const landU=detailUniforms('grass'),rockU=detailUniforms('rock');
const ground=new THREE.Mesh(groundGeo,detailCoat(new THREE.MeshPhongMaterial({vertexColors:true,map:grassTex,specular:srgb(0xffffff),shininess:14}),landU,'land'));
ground.receiveShadow=true;ground.material.waterline=false;scene.add(ground);
// the colour the level land has at a height (the same run paintGround gives it), as a hex number: what lies beside
// a road fades into this, so the road's rough edge ends in the colour of the land that is really there
function landTone(y){const g=TH.ground,m=(a,b,t)=>hexMix(a,b,clamp(t,0,1));
  return y<WATER_Y+1?m(g[0],g[1],(y-(WATER_Y-1.5))/2.5):y<FLOOR+6?m(g[1],g[2],(y-(WATER_Y+1))/(FLOOR+5-WATER_Y)):m(g[2],g[3],(y-(FLOOR+6))/20)}
// shore, valley floor, mid slopes and hill tops (with warm birch-plywood edge strata on vertical contour steps)
function paintGround(shore,valley,mid,hill){
  const pos=groundGeo.attributes.position,nor=groundGeo.attributes.normal,cols=groundGeo.attributes.color.array;
  const strata=TH.strata||[0xd8b07b,0xc0925c],cPly=srgb(strata[0]),cPlyD=srgb(strata[1]),cShore=srgb(shore),cValley=srgb(valley),cMid=srgb(mid),cHill=srgb(hill),cTmp=new THREE.Color();
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),ny=nor.getY(i);
    if(ny<.92&&y>FLOOR+.55){
      const stripe=Math.floor((y-FLOOR)*2.2)%2;
      cTmp.copy(stripe?cPly:cPlyD);
    }else if(y<WATER_Y+1.0)cTmp.copy(cShore).lerp(cValley,clamp((y-(WATER_Y-1.5))/2.5,0,1));
    else if(y<FLOOR+6)cTmp.copy(cValley).lerp(cMid,clamp((y-(WATER_Y+1.0))/(FLOOR+6-(WATER_Y+1.0)),0,1));
    else cTmp.copy(cMid).lerp(cHill,clamp((y-(FLOOR+6))/20,0,1));
    cols[i*3]=cTmp.r;cols[i*3+1]=cTmp.g;cols[i*3+2]=cTmp.b;
  }
  groundGeo.attributes.color.needsUpdate=true;
  // how deep the water is over every point of the land, for the water to draw its shore by (waterCoat below)
  {const wy=waterLevel(),d=depthTex.image.data;for(let i=0;i<pos.count;i++)d[i]=clamp(Math.round((SEA.above+wy-pos.getY(i))/SEA.span*255),0,255);depthTex.needsUpdate=true}
  seaU.uSeaBed.value.copy(srgb(hexMix(shore,SEA.tints[0],SEA.bed)));seaU.uSeaIce.value=TH.snow?1:0;
  // the land's height and colour for the grass field, and where it is green enough and level enough for grass to grow
  {const h=grassH.image.data,c=grassC.image.data,lin=v=>Math.round(clamp(v,0,1)*255);let green=0;
    for(let i=0;i<pos.count;i++){const v=Math.round(clamp((pos.getY(i)-GRASS.hi[0])/(GRASS.hi[1]-GRASS.hi[0]),0,1)*65535),r=cols[i*3],g=cols[i*3+1],b=cols[i*3+2],
        ok=!TH.snow&&!TH.dry&&g>=r*.95&&g>b*1.2&&nor.getY(i)>=.92; // green or olive (folio-2025's grass is olive), never sand or rock
      h[i*4]=v>>8;h[i*4+1]=v&255;h[i*4+2]=ok?255:0;h[i*4+3]=255;c[i*4]=lin(r);c[i*4+1]=lin(g);c[i*4+2]=lin(b);c[i*4+3]=255;if(ok)green++}
    grassH.needsUpdate=grassC.needsUpdate=true;grassU.uGW.value.set(green?1:0,0,waterLevel(),grassU.uGW.value.w)}
}
// The water shows how deep it is. Over the shallows it has the colour of the bed, then turns teal and, where it is
// deep, dark blue. A white line of foam lies where it meets the land, and thin rings of ripples run in to the shore
// along the lines of equal depth, broken up so they come and go. When it snows, plates of ice lie on it near the shore
// and drift loose further out. All of it is worked out per pixel from one small picture of the depth (one value per
// point of the land's grid), so nothing is see-through and it costs a phone two texture reads.
// Numbers in SEA: above and span say what depths the picture holds (from `above`
// metres over the water down to span-above under it); tints are the colours at the depths in `at`, and bed is how
// much of the first is mixed into the shore's own colour; foam is how wide the white line is, in metres of depth;
// rings: how many per metre of depth, how fast they run, how deep they still show, how much of each ring is drawn,
// and wave how far they wander from the lines of equal depth (a share of the gap between two);
// ice: how deep the solid plates reach, how large a plate is, how much of the open water carries loose ones.
const SEA={above:3,span:12,tints:[0x6fd0b4,0x23959a,0x10525e],at:[1.4,6],bed:.62,foam:.22,rings:[1.6,.3,1.5,.22],wave:.22,ice:[2.6,13,.34]};
const depthTex=new THREE.DataTexture(new Uint8Array((GROUND_SEG+1)**2),GROUND_SEG+1,GROUND_SEG+1,THREE.RedFormat);
depthTex.magFilter=depthTex.minFilter=THREE.LinearFilter;depthTex.needsUpdate=true;
const seaU={uSeaD:{value:depthTex},uSeaN:{value:detailTex.ice},uSeaT:{value:0},uSeaIce:{value:0},uSeaBed:{value:new THREE.Color()},
  uSeaA:{value:srgb(SEA.tints[1])},uSeaB:{value:srgb(SEA.tints[2])}};
function waterCoat(m){m.map=null;
  const S=THREE.TSL,n=nodeMat(m),u=k=>S.uniform(seaU[k].value).onRenderUpdate(()=>seaU[k].value),T=u('uSeaT'),ice=u('uSeaIce'),bed=u('uSeaBed'),A=u('uSeaA'),B=u('uSeaB');
  const tD=S.texture(seaU.uSeaD.value),tN=S.texture(seaU.uSeaN.value),W=S.positionWorld.xz,G=GROUND_SEG;
  const sD=tD.sample(W.div(GROUND_SIZE).add(.5).mul(G/(G+1)).add(.5/(G+1))).r.mul(SEA.span).sub(SEA.above).toVar();
  const sN=tN.sample(W.mul(.011).add(S.vec2(T.mul(.006),0))).toVar(),sM=tN.sample(W.div(SEA.ice[1])).toVar();
  const sC=S.mix(S.mix(bed,A,S.smoothstep(0,SEA.at[0],sD)),B,S.smoothstep(SEA.at[0],SEA.at[1],sD));
  const ring=S.fract(sD.mul(SEA.rings[0]).add(T.mul(SEA.rings[1])).add(S.sin(W.x.mul(.37).add(T.mul(.5))).mul(S.sin(W.y.mul(.31).sub(T.mul(.4)))).mul(SEA.wave)));
  const sW=S.max(S.smoothstep(SEA.foam*.6,SEA.foam,sD).oneMinus(),S.step(sN.b.add(.35).mul(SEA.rings[3]).oneMinus(),ring).mul(S.smoothstep(SEA.rings[2]*.3,SEA.rings[2],sD).oneMinus()).mul(S.step(SEA.foam,sD)));
  const sP=ice.mul(S.smoothstep(.36,.44,sM.a)).mul(S.max(S.smoothstep(SEA.ice[0]*.6,SEA.ice[0],sD).oneMinus(),S.step(1-SEA.ice[2],tN.sample(W.mul(.004).add(.3)).a.mul(1.25).sub(.1)))).toVar();
  n.colorNode=S.materialColor.mul(S.vec4(S.mix(S.mix(sC,S.vec3(.86,.92,.96).mul(sM.b.mul(.2).add(.9)),sP),S.vec3(1),sW.mul(sP.oneMinus())),1));
  return n}
const waterMat=waterCoat(new THREE.MeshPhongMaterial({color:srgb(0xffffff),map:waterTex,specular:srgb(0xc6ecff),shininess:70}));
const water=new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE,GROUND_SIZE,4,4),waterMat);
water.rotation.x=-Math.PI/2;water.position.y=WATER_Y;water.receiveShadow=true;waterMat.waterline=false;waterMat.shadeFloor=.5;scene.add(water);
// Grass stands on the land. A square field of single blades (one triangle each, turned to face the view) moves with
// the view: a blade that leaves the square on one side comes back in on the other, so the same blades cover whatever
// land is in sight. Each stands on the land under it, has that land's colour (in its own shade at its foot, lit at
// its tip, so the field needs no cast shadows of its own), bends in the wind of the trees, and is shorter in some patches than
// in others. None grow where the land is not green (sand, rock, snow, the desert), on the road or its rough ground,
// in the water, or at the rim of the square, where they shrink away to nothing. The graphics card does all of it from
// three small pictures: the land's height and colour (one value per point of its grid, made by paintGround) and where
// the road is (grassRoad, called when a track is built).
// Numbers in GRASS: size is the side of the square in metres and step the distance between blades (phones get the
// second, wider one); tall and wide are a blade's size, wind how far its tip sways, foot and tip how dark it is at
// either end, sun the colour its tip takes and how much of it, px the size of the road picture, clear the metres kept
// bare beside a road that has no rough ground. As in folio-2025, a blade stands in its own shade at the foot (feet:
// how much, falling off to none at the tip) and the ground under grass is in the shade as far as grass stands on it
// (floor; shadeNode in BandLighting above), so a field is violet at the root and gold at the tips.
const GRASS={size:104,step:[.42,.6],tall:.82,wide:.44,wind:.2,foot:.78,tip:1.05,sun:[0xc4d84a,.2],px:512,clear:1.2,hi:[-40,220],feet:.95,floor:.85};
const grassH=new THREE.DataTexture(new Uint8Array((GROUND_SEG+1)**2*4),GROUND_SEG+1,GROUND_SEG+1,THREE.RGBAFormat),
  grassC=new THREE.DataTexture(new Uint8Array((GROUND_SEG+1)**2*4),GROUND_SEG+1,GROUND_SEG+1,THREE.RGBAFormat),
  grassM=new THREE.DataTexture(new Uint8Array(GRASS.px**2).fill(255),GRASS.px,GRASS.px,THREE.RedFormat);
grassC.magFilter=grassC.minFilter=grassM.magFilter=grassM.minFilter=THREE.LinearFilter;
for(const t of[grassH,grassC,grassM])t.needsUpdate=true;
// A car pressing through the grass lays it flat, and it stands up again. PRESS is a small picture of how tall the
// grass may stand, px points across span metres; it repeats over the land, which never shows because the field is
// smaller than one repeat and the marks fade. r: how wide a wheel presses (metres), press: how tall the grass is left
// (a share), back: the seconds it takes to stand up, every: how often the picture is refreshed (seconds).
const PRESS={px:256,span:128,r:.8,press:.12,back:16,every:.2};
const grassT=new THREE.DataTexture(new Uint8Array(PRESS.px**2).fill(255),PRESS.px,PRESS.px,THREE.RedFormat);
grassT.magFilter=grassT.minFilter=THREE.LinearFilter;grassT.wrapS=grassT.wrapT=THREE.RepeatWrapping;grassT.needsUpdate=true;
let tracksWait=0,tracksLow=false;
function grassPress(x,z){const P=PRESS.px,d=grassT.image.data,k=P/PRESS.span,cx=x*k,cz=z*k,R=PRESS.r*k,v=Math.round(PRESS.press*255);
  for(let j=Math.floor(cz-R);j<=Math.ceil(cz+R);j++)for(let i=Math.floor(cx-R);i<=Math.ceil(cx+R);i++){const q=Math.hypot(i+.5-cx,j+.5-cz)/R;if(q>1.3)continue;
    const n=((j%P)+P)%P*P+((i%P)+P)%P,w=Math.round(v+(255-v)*clamp((q-.6)/.7,0,1));if(w<d[n])d[n]=w}
  tracksLow=true;grassT.needsUpdate=true}
function grassRise(dt){if(!tracksLow)return;tracksWait+=dt;if(tracksWait<PRESS.every)return;
  const d=grassT.image.data,up=Math.max(1,Math.round(255*tracksWait/PRESS.back));let low=false;tracksWait=0;
  for(let n=0;n<d.length;n++)if(d[n]<255){d[n]=Math.min(255,d[n]+up);low=low||d[n]<255}
  tracksLow=low;grassT.needsUpdate=true}
function grassClear(){grassT.image.data.fill(255);tracksLow=false;grassT.needsUpdate=true}
const grassU={uGH:{value:grassH},uGC:{value:grassC},uGM:{value:grassM},uGP:{value:new THREE.Vector4()},uGW:{value:new THREE.Vector4(0,0,-999,0)},uGT:{value:grassT}};
// The blades, as nodes.
function grassNodeMat(S_){const S=THREE.TSL,W=GROUND_SEG+1,P=S.uniform(grassU.uGP.value),Wd=S.uniform(grassU.uGW.value),sw=S.uniform(swayU.value);
  const tH=S.texture(grassH),tC=S.texture(grassC),tM=S.texture(grassM),tT=S.texture(grassT),blade=S.attribute('aBlade','vec3'),pos=S.positionGeometry;
  const gAt=c=>tH.sample(c.add(.5).div(W)).level(0),gY=t=>t.r.mul(255*256).add(t.g.mul(255)).div(65535).mul(GRASS.hi[1]-GRASS.hi[0]).add(GRASS.hi[0]);
  const rel=blade.xy.sub(P.xy),gp=rel.sub(rel.div(S_).floor().mul(S_)).sub(S_*.5).add(P.xy).toVar();
  const gg=gp.div(GROUND_SIZE).add(.5).mul(GROUND_SEG).toVar(),gi=gg.floor().toVar(),gf=gg.sub(gi).toVar();
  const ta=gAt(gi).toVar(),tb=gAt(gi.add(S.vec2(0,1))).toVar(),tc=gAt(gi.add(S.vec2(1,1))).toVar(),td=gAt(gi.add(S.vec2(1,0))).toVar(),ya=gY(ta),yb=gY(tb),yc=gY(tc),yd=gY(td);
  const gy=S.select(gf.x.add(gf.y).lessThanEqual(1),ya.add(yd.sub(ya).mul(gf.x)).add(yb.sub(ya).mul(gf.y)),yc.add(yb.sub(yc).mul(gf.x.oneMinus())).add(yd.sub(yc).mul(gf.y.oneMinus()))).toVar();
  const grow=S.mix(S.mix(ta.b,td.b,gf.x),S.mix(tb.b,tc.b,gf.x),gf.y),gd=gp.sub(P.xy).abs().div(S_*.5);
  const gk=S.smoothstep(.45,.8,grow).mul(S.smoothstep(.3,.75,tM.sample(gp.div(GROUND_SIZE).add(.5)).level(0).r)).mul(S.smoothstep(.8,1,S.max(gd.x,gd.y)).oneMinus()).mul(S.step(Wd.z.add(.35),gy));
  const gt=blade.z.mul(.9).add(.55).mul(GRASS.tall).mul(gk).mul(tT.sample(gp.div(PRESS.span)).level(0).r).mul(S.fract(blade.z.mul(7.3).add(gp.x.mul(.05))).mul(.5).add(.75));
  const bend=pos.y.mul(gt).toVar(),wind=bend.mul(Wd.w);
  const n=new THREE.MeshLambertNodeMaterial({side:THREE.DoubleSide});
  n.positionNode=S.vec3(gp.x.add(pos.x.mul(GRASS.wide).mul(P.z)).add(wind.mul(S.sin(sw.x.mul(1.7).add(gp.x.mul(.21)).add(gp.y.mul(.13))))),gy.add(bend).sub(.03),
    gp.y.add(pos.x.mul(GRASS.wide).mul(P.w)).add(wind.mul(S.cos(sw.x.mul(1.3).add(gp.y.mul(.19))))));
  const sun=srgb(GRASS.sun[0]);n.colorNode=S.vec4(S.varying(S.mix(tC.sample(gg.add(.5).div(W)).level(0).rgb,S.vec3(sun.r,sun.g,sun.b),pos.y.mul(pos.y).mul(GRASS.sun[1])).mul(S.mix(GRASS.foot,GRASS.tip,pos.y)).mul(blade.z.mul(.2).add(.9))),1);
  n.shadeNode=pos.y.oneMinus().mul(GRASS.feet);
  return n}
// the ground's share of the grass shade: as much as grass stands at a point (the same rules as the blades above)
function grassFloor(S_){const S=THREE.TSL,W=GROUND_SEG+1,P=S.uniform(grassU.uGP.value),Wd=S.uniform(grassU.uGW.value),tH=S.texture(grassH),tM=S.texture(grassM);
  const xz=S.positionWorld.xz,gg=xz.div(GROUND_SIZE).add(.5).mul(GROUND_SEG).toVar(),gi=gg.floor().toVar(),gf=gg.sub(gi).toVar(),at=c=>tH.sample(c.add(.5).div(W)).level(0).b;
  const grow=S.mix(S.mix(at(gi),at(gi.add(S.vec2(1,0))),gf.x),S.mix(at(gi.add(S.vec2(0,1))),at(gi.add(S.vec2(1,1))),gf.x),gf.y),gd=xz.sub(P.xy).abs().div(S_*.5);
  return S.smoothstep(.45,.8,grow).mul(S.smoothstep(.3,.75,tM.sample(xz.div(GROUND_SIZE).add(.5)).level(0).r)).mul(S.smoothstep(.8,1,S.max(gd.x,gd.y)).oneMinus())
    .mul(S.step(Wd.z.add(.35),S.positionWorld.y)).mul(Wd.y).mul(GRASS.floor)}
const grassField=(()=>{
  const phone=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches,step=GRASS.step[phone?1:0],n=Math.round(GRASS.size/step),S=n*step,rg=mulberry(77);
  const pos=new Float32Array(n*n*9),bl=new Float32Array(n*n*9),nor=new Float32Array(n*n*9);
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){const x=(i+rg())*step,z=(j+rg())*step,h=rg();
    for(const[cx,cy]of[[-.5,0],[.5,0],[0,1]]){pos[k]=cx;pos[k+1]=cy;pos[k+2]=0;bl[k]=x;bl[k+1]=z;bl[k+2]=h;nor[k+1]=1;k+=3}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('aBlade',new THREE.BufferAttribute(bl,3));
  const m=grassNodeMat(S);ground.material.shadeNode=grassFloor(S);ground.material.needsUpdate=true;
  const f=new THREE.Mesh(g,m);f.frustumCulled=false;f.receiveShadow=true;f.visible=false;scene.add(f);return f})();
// where the road and its rough ground are, for the grass to keep off (called when a track is built)
function grassRoad(T){
  const P=GRASS.px,d=grassM.image.data,el=typeof EL!=='undefined'&&EL&&EL.length===T.n?EL:T.el,er=typeof ER!=='undefined'&&ER&&ER.length===T.n?ER:T.er;d.fill(255);
  const dot=(x,z,r)=>{const cx=(x/GROUND_SIZE+.5)*P-.5,cz=(z/GROUND_SIZE+.5)*P-.5,R=r/GROUND_SIZE*P;
    for(let j=Math.max(0,Math.floor(cz-R));j<=Math.min(P-1,Math.ceil(cz+R));j++)for(let i=Math.max(0,Math.floor(cx-R));i<=Math.min(P-1,Math.ceil(cx+R));i++)if((i-cx)**2+(j-cz)**2<=R*R)d[j*P+i]=0};
  for(let i=0;i<T.n;i++)for(const s of[-1,1]){const e=el?(s<0?el[i]:er[i]):0,reach=T.hw[i]+(e>=2?VERGE*.8:GRASS.clear);
    for(let o=0;o<reach+2;o+=2.4){const q=Math.min(o,reach)*s;dot(T.px[i]+T.nx[i]*q,T.pz[i]+T.nz[i]*q,2.6)}}
  grassM.needsUpdate=true;grassClear()}
// each frame: the square follows the view (cx, cz: what the view looks at), its blades face it, and there is none in the lobby's wide view
function grassTick(cx,cz,far){
  if(!grassField)return;
  grassField.visible=grassU.uGW.value.x>0&&!far;grassU.uGW.value.y=grassField.visible?1:0;if(!grassField.visible)return;
  const e=camera.matrixWorld.elements,l=Math.hypot(e[0],e[2])||1;grassU.uGP.value.set(cx,cz,e[0]/l,e[2]/l);
  grassU.uGW.value.w=calmView?0:GRASS.wind*(TH.rain?SWAY.rain:1)}
const skyGeo=new THREE.SphereGeometry(950,16,10);
skyGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(skyGeo.attributes.position.count*3),3));
scene.add(new THREE.Mesh(skyGeo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false}))); // in the haze: the sky is the haze (above)
// horizon, a third of the way up, and straight overhead
function paintSky(hor,midC,zen){
  const sp=skyGeo.attributes.position,sc=skyGeo.attributes.color.array,cH=srgb(hor),cM=srgb(midC),cZ=srgb(zen),cSky=new THREE.Color();
  paintU.uSkyH.value.copy(cH);paintU.uSkyM.value.copy(cM);paintU.uSkyZ.value.copy(cZ); // the cars' paint mirrors this sky
  for(let i=0;i<sp.count;i++){
    const h=clamp(sp.getY(i)/950,0,1);
    if(h<.32)cSky.copy(cH).lerp(cM,h/.32);else cSky.copy(cM).lerp(cZ,(h-.32)/.68);
    sc[i*3]=cSky.r;sc[i*3+1]=cSky.g;sc[i*3+2]=cSky.b;
  }
  skyGeo.attributes.color.needsUpdate=true;
}
// Soft slow-drifting low-poly clouds high above the valley
const cloudGroup=new THREE.Group();scene.add(cloudGroup);
const cloudMat=new THREE.MeshBasicMaterial({color:srgb(0xfaf2e2),transparent:true,opacity:.72,fog:false});
{ // all the clouds are one mesh, so the sky costs one draw
  const cr=mulberry(313),P=[],mx=new THREE.Matrix4(),q=new THREE.Quaternion(),eu=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(1.8,.42,1.1),one=new THREE.Vector3(1,1,1);
  for(let k=0;k<7;k++){
    const ang=k/7*Math.PI*2+cr()*.4,rad=340+cr()*220,y=145+cr()*55;
    const G=new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(ang)*rad,y,Math.sin(ang)*rad),q.setFromEuler(eu.set(0,cr()*Math.PI,0)).clone(),one);
    for(let p=0;p<3;p++){
      const g=new THREE.IcosahedronGeometry(16+cr()*14,0);
      mx.compose(new THREE.Vector3((p-1)*18,(cr()-.5)*4,(cr()-.5)*8),q.identity(),sc).premultiply(G);
      const a=g.attributes.position;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mx);P.push(v.x,v.y,v.z)}g.dispose();
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  const m=new THREE.Mesh(g,cloudMat);m.frustumCulled=false;cloudGroup.add(m);
}
// Cloud shade (SHADE): `n` wide soft patches, `size` metres across (least and most), that darken what lies under them
// by `dark` at their middle (`snow` of that on snow, which is bright enough) and drift with the `wind` (m/s, x and z)
// inside a square `box` metres each way from the middle of the world. A patch is a flat sheet low over the valley floor,
// drawn over everything it covers on the screen, so the road, the cars and the land go dim together; seen from above,
// as the game always is, that reads as a shadow passing. None at night and none under rain clouds.
const SHADE={n:7,size:[80,160],dark:.42,snow:.6,wind:[5.5,2.4],box:460,y:FLOOR+2};
const shadeGroup=new THREE.Group();scene.add(shadeGroup);
const shadeMat=new THREE.MeshBasicMaterial({transparent:true,opacity:SHADE.dark,depthTest:false,depthWrite:false,fog:false,
  blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.ZeroFactor,blendDst:THREE.OneMinusSrcAlphaFactor, // what is there, times (1 - how thick the patch is)
  map:canvasTex(256,(g,S)=>{const r=mulberry(4421); // a ragged soft blob: a few round puffs of thickness run into each other
    for(let k=0;k<7;k++){const x=S*(.5+(r()-.5)*.36),y=S*(.5+(r()-.5)*.36),R=S*(.2+r()*.1),q=g.createRadialGradient(x,y,0,x,y,R);
      q.addColorStop(0,'rgba(255,255,255,.8)');q.addColorStop(.72,'rgba(255,255,255,.7)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,S,S)}},false,true)});
{const r=mulberry(4423),flat=new THREE.PlaneGeometry(1,1);flat.rotateX(-Math.PI/2);
  for(let k=0;k<SHADE.n;k++){const m=new THREE.Mesh(flat,shadeMat),w=SHADE.size[0]+r()*(SHADE.size[1]-SHADE.size[0]);
    m.position.set((r()*2-1)*SHADE.box,SHADE.y,(r()*2-1)*SHADE.box);m.rotation.y=r()*Math.PI;m.scale.set(w,1,w*(.6+r()*.3));m.renderOrder=40;shadeGroup.add(m)}}
