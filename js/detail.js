// Ledge Rush · Surface detail: what the road, the land and the rock are made of, close up.
// Five small pictures are worked out here when the game starts (no image files): asphalt with its stones and
// cracks, grass as thousands of short blades over lighter and darker patches, sand in wind ripples, snow in soft
// drifts with a sparkle, and rock in layers, broken by fractures. Each is 256 pixels square and repeats without a
// seam. A picture holds, per pixel: how light or dark the spot is (a tint around 1 that the painted colour of a
// surface is multiplied by, so every look keeps its own colours), how high it stands, and which way it slopes.
// detailCoat lays them on a material by where a point is in the world (so no mesh needs texture coordinates for it):
// the `top` picture on what faces up, the rock on what is steep. The slope tilts the light, so stones, blades,
// ripples and layers catch the sun and throw a little shade; the height says how much a spot shines; and the same
// picture, sampled again very large, puts broad patches over the fine pattern so the repeat does not show from high
// up (`tint` colours those patches: grass goes from fresh to dry). It needs WebGL 2; without it the surfaces stay flat.
// Numbers in DETAIL: tile is how many metres one repeat covers, bump how strong the relief is, shine and gloss how
// much a surface mirrors the sun (flat and by height), patch how strong the broad patches are.
// DETAIL.calm: how much of all that a surface actually shows, as [tone, relief] between 0 (a flat painted colour)
// and 1 (the full picture): the land and the rock are kept quiet, so the picture reads as shapes and colour; a road
// keeps more, because its surface passing under the car is what shows speed.
const DETAIL={px:256,calm:{land:[.4,.4],road:[.5,.5],rock:[.3,.3]},
  asphalt:{tile:6.5,bump:.55,shine:.012,gloss:.07,patch:.22,tint:[0,0,0]},
  grass:{tile:9,bump:1,shine:0,gloss:.02,patch:.35,tint:[.13,.02,-.12]},
  sand:{tile:15,bump:.9,shine:.01,gloss:.05,patch:.25,tint:[.06,0,-.08]},
  snow:{tile:16,bump:.6,shine:.04,gloss:.2,patch:.16,tint:[-.04,0,.06]},
  rock:{tile:12,bump:1.3,shine:.01,gloss:.08,patch:0,tint:[.1,0,-.1]},
  // what a road is made of when it is not asphalt (ROADS in js/road.js): packed earth, loose gravel, and ice
  dirt:{tile:8,bump:.8,shine:.006,gloss:.04,patch:.3,tint:[.08,.01,-.07]},
  gravel:{tile:3.4,bump:1.1,shine:.012,gloss:.07,patch:.22,tint:[.04,0,-.04]},
  ice:{tile:11,bump:.35,shine:.05,gloss:.3,patch:.2,tint:[-.05,0,.07]}};
const detailTex=(()=>{
  const N=DETAIL.px,TAU=Math.PI*2,out={};
  const h2=(x,y,s)=>{let n=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,1274126177);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
  // value noise that repeats over the picture: perX by perY cells across it
  const pn=(x,y,perX,perY,s)=>{const u=x/N*perX,v=y/N*perY,i=Math.floor(u),j=Math.floor(v);let fu=u-i,fv=v-j;fu=fu*fu*(3-2*fu);fv=fv*fv*(3-2*fv);
    const w=(a,p)=>((a%p)+p)%p,a=h2(w(i,perX),w(j,perY),s),b=h2(w(i+1,perX),w(j,perY),s),c=h2(w(i,perX),w(j+1,perY),s),d=h2(w(i+1,perX),w(j+1,perY),s);return a+(b-a)*fu+(c-a)*fv+(a-b-c+d)*fu*fv};
  const fbm=(x,y,per,s,oct)=>{let v=0,a=.5,t=0;for(let k=0;k<oct;k++){v+=pn(x,y,per<<k,per<<k,s+k*7)*a;t+=a;a*=.5}return v/t};
  const sst=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
  // broken stone: cells across the picture, each a block; returns how far a pixel is from the joint between two blocks, and its block's own number
  const cells=(G,s,sx=1,sy=1)=>{const C=N/G,sites=[];for(let j=0;j<G;j++)for(let i=0;i<G;i++)sites.push([(i+.15+.7*h2(i,j,s))*C,(j+.15+.7*h2(i,j,s+1))*C,h2(i,j,s+2)]);
    if(G>5)return(x,y)=>{let d1=1e9,d2=1e9,id=0;const ci=Math.floor(x/C),cj=Math.floor(y/C); // many cells: only those near the pixel can hold its two nearest
      for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const q=sites[((cj+b)%G+G)%G*G+((ci+a)%G+G)%G];let dx=Math.abs(x-q[0]),dy=Math.abs(y-q[1]);if(dx>N/2)dx=N-dx;if(dy>N/2)dy=N-dy;const d=Math.sqrt(dx*dx*sx+dy*dy*sy);if(d<d1){d2=d1;d1=d;id=q[2]}else if(d<d2)d2=d}return[d2-d1,id]};
    return(x,y)=>{let d1=1e9,d2=1e9,id=0;for(const q of sites){let dx=Math.abs(x-q[0]),dy=Math.abs(y-q[1]);if(dx>N/2)dx=N-dx;if(dy>N/2)dy=N-dy;const d=Math.sqrt(dx*dx*sx+dy*dy*sy);if(d<d1){d2=d1;d1=d;id=q[2]}else if(d<d2)d2=d}return[d2-d1,id]}};
  // a picture: fn gives [tint, height] for every pixel; `after` may draw on top (m: tints, h: heights)
  const make=(name,fn,after)=>{const m=new Float32Array(N*N),h=new Float32Array(N*N),data=new Uint8Array(N*N*4),q=v=>Math.max(0,Math.min(255,Math.round(v*255)));
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const r=fn(x,y);m[y*N+x]=r[0];h[y*N+x]=r[1]}
    if(after)after(m,h);
    const at=(x,y)=>h[((y+N)%N)*N+(x+N)%N];
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4;
      data[i]=q(.5+(at(x+1,y)-at(x-1,y))*1.5);data[i+1]=q(.5+(at(x,y+1)-at(x,y-1))*1.5);data[i+2]=q(m[y*N+x]);data[i+3]=q(h[y*N+x])}
    out[name]=data};
  {const blocks=cells(4,7);
  make('asphalt',(x,y)=>{const f=fbm(x,y,8,1,4),st=pn(x,y,N/3,N/3,3),st2=pn(x,y,N/2,N/2,4),fine=h2(x,y,5),[e]=blocks(x+(st-.5)*6,y+(st2-.5)*6),
      ck=e<1.1&&fbm(x,y,3,9,2)>.52?1:0,stone=sst(.56,.74,st),pit=sst(.66,.8,st2);
    return[.47+(f-.5)*.16+stone*.085-pit*.07+(fine-.5)*.05-ck*.17,ck?.05:.4+stone*.45-pit*.3+(fine-.5)*.12]})}
  make('grass',(x,y)=>{const p=fbm(x,y,4,21,3),b=pn(x,y,64,64,23);return[.46+(p-.5)*.2+(b-.5)*.08,.25+(b-.5)*.2]},(m,h)=>{
    // blades: short strokes, each lighter toward its tip, most of them leaning the same way
    for(let k=0;k<5200;k++){const x0=h2(k,1,31)*N,y0=h2(k,2,31)*N,a=-Math.PI/2+(h2(k,3,31)-.5)*1.5+.25,L=4+h2(k,4,31)*7,tone=(h2(k,5,31)-.42)*.3;
      for(let t=0;t<L;t+=.5){const f=t/L,i=((Math.round(y0+Math.sin(a)*t)%N+N)%N)*N+(Math.round(x0+Math.cos(a)*t+f*f*2)%N+N)%N;
        m[i]=Math.max(m[i]*.4+.6*(.44+tone+f*.16),0);h[i]=Math.max(h[i],.35+f*.6)}}});
  make('sand',(x,y)=>{const w=fbm(x,y,4,31,2),r=Math.sin(y/N*TAU*11+(w-.5)*8),r2=Math.sin(y/N*TAU*23+(w-.5)*13+x/N*TAU),f=fbm(x,y,8,33,3),sp=h2(x,y,35);
    return[.5+.04*r+.012*r2+(f-.5)*.08+(sp-.5)*.045,.5+.36*r+.08*r2+(sp-.5)*.1]});
  make('snow',(x,y)=>{const f=fbm(x,y,4,41,3),d=fbm(x,y,6,43,3),sp=h2(x,y,45),g=pn(x,y,N/2,N/2,47);
    return[.5+(f-.5)*.09+(g-.5)*.04+(sp>.98?.1:0),.5+(d-.5)*.9+(g-.5)*.15]});
  {const blocks=cells(5,61,.55,1.6);
  make('rock',(x,y)=>{const w=fbm(x,y,4,51,3),s=Math.sin(y/N*TAU*7+(w-.5)*6),f=fbm(x,y,8,53,4),sp=h2(x,y,59),[e,id]=blocks(x+(f-.5)*14,y+(w-.5)*8),ck=sst(1.6,0,e);
    return[.5+.06*s+(f-.5)*.2+(id-.5)*.14+(sp-.5)*.03-ck*.2,(.45+.2*s+(f-.5)*.4+(id-.5)*.3)*(1-ck*.85)]})}
  // packed earth: smooth where wheels have pressed it, with pebbles standing out of it and a few dry cracks
  {const blocks=cells(3,71);
  make('dirt',(x,y)=>{const f=fbm(x,y,6,73,4),g=pn(x,y,N/3,N/3,75),g2=pn(x,y,N/5,N/5,77),sp=h2(x,y,79),peb=sst(.7,.84,g),pit=sst(.72,.86,g2),[e]=blocks(x+(g2-.5)*10,y+(g-.5)*10),ck=e<.9&&fbm(x,y,3,81,2)>.5?1:0;
    return[.49+(f-.5)*.2+peb*.09-pit*.06+(sp-.5)*.05-ck*.14,ck?.1:.38+(f-.5)*.2+peb*.5-pit*.2+(sp-.5)*.08]})}
  // gravel: stones of all sizes lying close together, each its own shade, dark in the gaps between them
  {const big=cells(18,91),small=cells(18,95);
  make('gravel',(x,y)=>{const[e,id]=big(x,y),[e2,id2]=small((x+N/2)%N,(y+N/3)%N),a=sst(0,3.2,e),b=sst(0,2.4,e2),top=Math.max(a,b*.8),tone=a>b*.8?id:id2,f=fbm(x,y,6,97,3),sp=h2(x,y,99);
    return[.42+top*.11+(tone-.5)*.14+(f-.5)*.1+(sp-.5)*.04,.12+top*.75+(sp-.5)*.08]})}
  // ice: smooth and cloudy, with thin cracks and a little frost
  {const plates=cells(4,101);
  make('ice',(x,y)=>{const f=fbm(x,y,3,103,4),w=fbm(x,y,6,105,3),sp=h2(x,y,107),[e]=plates(x+(w-.5)*26,y+(f-.5)*26),ck=sst(1.1,0,e),fr=sst(.62,.8,fbm(x,y,10,109,3));
    return[.5+(f-.5)*.13+ck*.12+fr*.07+(sp>.985?.08:0),.5+(w-.5)*.25-ck*.4+fr*.15]})}
  for(const k in out){const t=new THREE.DataTexture(out[k],N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;out[k]=t}
  return out})();
// The uniforms of one coated surface: which pictures, and the numbers of the `top` one. setDetail swaps the top
// picture of a surface (the land is grass, sand or snow by the look, js/theme.js).
function detailUniforms(top,road){const R=DETAIL.rock,u={uDetTop:{value:null},uDetSide:{value:detailTex.rock},uDetP:{value:new THREE.Vector4()},uDetS:{value:new THREE.Vector4()},uDetC:{value:new THREE.Vector3()},
    uDetR:{value:new THREE.Vector3(R.tile,R.bump*DETAIL.calm.rock[1],road?1:0)},uDetRC:{value:new THREE.Vector3(...R.tint)},uDetK:{value:DETAIL.calm.rock[0]}};
  u.uDetP.calm=DETAIL.calm[road?'road':top==='rock'?'rock':'land'];setDetail(u,top);return u}
function setDetail(u,top,shineK=1){const D=DETAIL[top],calm=u.uDetP.calm;u.uDetTop.value=detailTex[top];u.uDetP.value.set(D.tile,D.bump*calm[1],D.patch,calm[0]);u.uDetC.value.set(...D.tint);
  u.uDetS.value.set(D.shine*shineK,D.gloss*shineK,DETAIL.rock.shine,DETAIL.rock.gloss);if(u.n)u.n.top.value=detailTex[top]}
const detailOK=()=>renderer.capabilities.isWebGL2;
// Coat a Phong material. On a road (uDetR.z) the surface goes only on the deck (the faces its mesh marks with aDeck):
// paint, curbs and wooden trim keep most of their own flat colour, and nothing on it gets the rock.
function detailCoat(m,u,key){
  if(GPU)return detailCoatGPU(m,u,key);
  if(!detailOK())return m;
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);
    const road=key==='road'; // a road says with aDeck which of its faces are the driving surface
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDetW,vDetN;'+(road?'attribute float aDeck;varying float vDeck;':'')).replace('#include <project_vertex>',`#include <project_vertex>${road?'\nvDeck=aDeck;':''}
#ifdef USE_INSTANCING
  vDetW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vDetN=mat3(modelMatrix)*(mat3(instanceMatrix)*objectNormal);
#else
  vDetW=(modelMatrix*vec4(transformed,1.)).xyz;vDetN=mat3(modelMatrix)*objectNormal;
#endif`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D uDetTop,uDetSide;uniform vec4 uDetP,uDetS;uniform vec3 uDetR,uDetC,uDetRC;uniform float uDetK;varying vec3 vDetW,vDetN;${road?'varying float vDeck;':''}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec3 dN=normalize(vDetN);float dUp=smoothstep(.55,.85,abs(dN.y)),dSteep=(1.-dUp)*(1.-uDetR.z),dWx=abs(dN.x)/(abs(dN.x)+abs(dN.z)+1e-4);
vec2 dUv=vDetW.xz/uDetP.x;
vec4 dTop=texture2D(uDetTop,dUv),dSa=texture2D(uDetSide,vDetW.xy/uDetR.x),dSb=texture2D(uDetSide,vDetW.zy/uDetR.x),dSide=mix(dSa,dSb,dWx);
vec4 dMid=texture2D(uDetTop,dUv*.19+.37);float dBroad=dMid.a-.5+(texture2D(uDetTop,dUv*.047+.11).a-.5),dH=mix(dTop.a,dSide.a,dSteep);
vec3 dCol=mix(dTop.b*2.*(1.+dBroad*uDetP.z)*(1.+(dMid.b-.5)*1.1)*(1.+uDetC*dBroad*2.),dSide.b*2.*(1.+uDetRC*(dSide.a-.5)),dSteep);
float dK=${road?'mix(.2,1.,vDeck)*dUp':'1.'};
// which way the fine surface slopes, in the world: the top picture lies along x and z, the rock stands along y
vec3 dTilt=mix(uDetP.y*vec3(dTop.r-.5,0.,dTop.g-.5),uDetR.y*vec3((dSa.r-.5)*(1.-dWx),dSide.g-.5,(dSb.r-.5)*dWx),dSteep)*2.*dK;
diffuseColor.rgb*=mix(vec3(1.),dCol,dK*mix(uDetP.w,uDetK,dSteep));`)
      .replace('#include <specularmap_fragment>',`#include <specularmap_fragment>
specularStrength=mix(uDetS.x+uDetS.y*dH,uDetS.z+uDetS.w*dH,dSteep)*dK;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
normal=normalize(normal-(viewMatrix*vec4(dTilt,0.)).xyz);`)};
  m.customProgramCacheKey=()=>'detail'+key;
  return m;
}

// The same coat on the WebGPU engine, written as nodes (three's shading language, TSL) instead of patched shader text.
// nodeMat turns one of three's classic materials into its node twin, which is what can carry nodes of the game's own.
const nodeMat=m=>{const n=new THREE[m.type.replace('Material','NodeMaterial')]();for(const k in m)if(k!=='uuid'&&k!=='type'&&k!=='version')n[k]=m[k];return n};
function detailCoatGPU(m,u,key){
  const S=THREE.TSL,road=key==='road',n=nodeMat(m);
  const N=u.n||(u.n={top:S.texture(u.uDetTop.value),side:S.texture(u.uDetSide.value),P:S.uniform(u.uDetP.value),Sh:S.uniform(u.uDetS.value),C:S.uniform(u.uDetC.value),R:S.uniform(u.uDetR.value),RC:S.uniform(u.uDetRC.value),K:S.uniform(u.uDetK.value)});
  const W=S.positionWorld,dN=S.normalWorldGeometry.normalize(),ax=dN.x.abs(),az=dN.z.abs();
  const dUp=S.smoothstep(.55,.85,dN.y.abs()).toVar(),dSteep=road?S.float(0):dUp.oneMinus(),dWx=ax.div(ax.add(az).add(1e-4)).toVar();
  const dUv=W.xz.div(N.P.x),dTop=N.top.sample(dUv).toVar(),dSa=N.side.sample(W.xy.div(N.R.x)).toVar(),dSb=N.side.sample(W.zy.div(N.R.x)).toVar(),dSide=S.mix(dSa,dSb,dWx).toVar();
  const dMid=N.top.sample(dUv.mul(.19).add(.37)).toVar(),dBroad=dMid.a.sub(.5).add(N.top.sample(dUv.mul(.047).add(.11)).a.sub(.5)).toVar(),dH=S.mix(dTop.a,dSide.a,dSteep);
  const one=S.vec3(1),dCol=S.mix(one.add(N.C.mul(dBroad).mul(2)).mul(dTop.b.mul(2).mul(dBroad.mul(N.P.z).add(1)).mul(dMid.b.sub(.5).mul(1.1).add(1))),
    one.add(N.RC.mul(dSide.a.sub(.5))).mul(dSide.b.mul(2)),dSteep);
  const dK=road?S.mix(.2,1,S.attribute('aDeck','float')).mul(dUp).toVar():S.float(1);
  const dTilt=S.mix(S.vec3(dTop.r.sub(.5),0,dTop.g.sub(.5)).mul(N.P.y),S.vec3(dSa.r.sub(.5).mul(dWx.oneMinus()),dSide.g.sub(.5),dSb.r.sub(.5).mul(dWx)).mul(N.R.y),dSteep).mul(2).mul(dK);
  n.colorNode=S.materialColor.mul(S.vec4(S.mix(one,dCol,dK.mul(S.mix(N.P.w,N.K,dSteep))),1));
  n.normalNode=S.normalViewGeometry.sub(S.cameraViewMatrix.mul(S.vec4(dTilt,0)).xyz).normalize();
  const shine=S.mix(N.Sh.x.add(N.Sh.y.mul(dH)),N.Sh.z.add(N.Sh.w.mul(dH)),dSteep).mul(dK);
  n.setupLightingModel=()=>new BandLighting(true,shine);
  return n;
}
