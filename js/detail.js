// Ledge Rush · Surface detail: what the road, the land and the rock are made of, close up.
// Five small pictures are worked out here when the game starts (no image files): asphalt with its stones and
// cracks, grass in patches with a fine grain of blades, sand in wind ripples, snow in soft drifts, and rock in
// layers with cracks. Each is 256 pixels square and repeats without a seam. Its colour is a tint around 1 that the
// painted colour of a surface is multiplied by, so every look keeps its own colours; its fourth channel is a height.
// detailCoat lays them on a material by where a point is in the world (so no mesh needs texture coordinates for it):
// the `top` picture on what faces up, the rock on what is steep. The height does three things: it tilts the light a
// little (a bump, worked out from how the height changes from one screen pixel to the next), it says how much a spot
// shines, and, sampled again very large, it puts broad lighter and darker patches over the fine pattern so the
// repeat does not show from high up. It needs WebGL 2; without it the surfaces stay as they were.
// Numbers in DETAIL: tile is how many metres one repeat covers, bump how strong the relief is, shine and gloss how
// much a surface mirrors the sun (flat and by height), patch how strong the broad patches are.
const DETAIL={px:256,
  asphalt:{tile:10,bump:.05,shine:.015,gloss:.07,patch:.22},
  grass:{tile:20,bump:.6,shine:0,gloss:.02,patch:.4},
  sand:{tile:26,bump:.6,shine:.01,gloss:.05,patch:.25},
  snow:{tile:30,bump:.4,shine:.04,gloss:.2,patch:.18},
  rock:{tile:18,bump:.6,shine:.01,gloss:.08}};
const detailTex=(()=>{
  const N=DETAIL.px,TAU=Math.PI*2,out={};
  const h2=(x,y,s)=>{let n=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,1274126177);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
  // value noise that repeats over the picture: perX by perY cells across it
  const pn=(x,y,perX,perY,s)=>{const u=x/N*perX,v=y/N*perY,i=Math.floor(u),j=Math.floor(v);let fu=u-i,fv=v-j;fu=fu*fu*(3-2*fu);fv=fv*fv*(3-2*fv);
    const a=h2(i%perX,j%perY,s),b=h2((i+1)%perX,j%perY,s),c=h2(i%perX,(j+1)%perY,s),d=h2((i+1)%perX,(j+1)%perY,s);return a+(b-a)*fu+(c-a)*fv+(a-b-c+d)*fu*fv};
  const fbm=(x,y,per,s,oct)=>{let v=0,a=.5,t=0;for(let k=0;k<oct;k++){v+=pn(x,y,per<<k,per<<k,s+k*7)*a;t+=a;a*=.5}return v/t};
  const make=(name,fn)=>{const data=new Uint8Array(N*N*4);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const[r,g,b,h]=fn(x,y),i=(y*N+x)*4,q=v=>Math.max(0,Math.min(255,Math.round(v*255)));
      data[i]=q(r);data[i+1]=q(g);data[i+2]=q(b);data[i+3]=q(h)}
    out[name]=data};
  make('asphalt',(x,y)=>{const f=fbm(x,y,8,1,4),sp=pn(x,y,N/2,N/2,3),fine=pn(x,y,64,64,5),ck=Math.abs(pn(x+(fine-.5)*10,y+(f-.5)*30,3,3,9)-.5)<.007;
    let m=.5+(f-.5)*.12+(fine-.5)*.06,h=.45+(fine-.5)*.5+(f-.5)*.3;
    if(sp>.82){m+=.03;h+=.3}else if(sp<.18){m-=.025;h-=.2}
    if(ck){m-=.1;h=.1}
    return[m,m,m*1.02,h]});
  make('grass',(x,y)=>{const p=fbm(x,y,4,21,3),b=pn(x,y,96,96,23),t0=pn(x,y,40,40,25),tu=t0*t0*(3-2*t0),sp=h2(x,y,27);
    let m=.5+(p-.5)*.18+(b-.5)*.12+(tu-.5)*.2;if(sp>.985)m+=.05;else if(sp<.03)m-=.04;
    return[m*(1+(p-.5)*.22),m,m*(1-(p-.5)*.18),.5+(b-.5)*.6+(tu-.5)*.5]});
  make('sand',(x,y)=>{const w=fbm(x,y,4,31,2),r=Math.sin(y/N*TAU*9+(w-.5)*7),f=fbm(x,y,8,33,3),sp=h2(x,y,35);
    const m=.5+.035*r+(f-.5)*.08+(sp-.5)*.025;return[m*1.01,m,m*.97,.5+.4*r+(f-.5)*.2]});
  make('snow',(x,y)=>{const f=fbm(x,y,4,41,3),d=fbm(x,y,6,43,2),sp=h2(x,y,45);
    let m=.5+(f-.5)*.09;if(sp>.985)m+=.1;return[m*.985,m,m*1.02,.5+(d-.5)*.9]});
  make('rock',(x,y)=>{const w=fbm(x,y,4,51,3),s=Math.sin(y/N*TAU*6+(w-.5)*5.5),f=fbm(x,y,8,53,4),ck=Math.abs(fbm(x,y,5,57,3)-.5)<.016,sp=h2(x,y,59);
    let m=.5+.06*s+(f-.5)*.2+(sp-.5)*.02,h=.5+.25*s+(f-.5)*.5;if(ck){m-=.13;h=.1}
    return[m*1.02,m,m*.97,h]});
  for(const k in out){const t=new THREE.DataTexture(out[k],N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;out[k]=t}
  return out})();
// The uniforms of one coated surface: which pictures, and the numbers of the `top` one. setDetail swaps the top
// picture of a surface (the land is grass, sand or snow by the look, js/theme.js).
function detailUniforms(top,road){const u={uDetTop:{value:null},uDetSide:{value:detailTex.rock},uDetP:{value:new THREE.Vector4()},uDetS:{value:new THREE.Vector4()},uDetR:{value:new THREE.Vector3(DETAIL.rock.tile,DETAIL.rock.bump,road?1:0)}};
  setDetail(u,top);return u}
function setDetail(u,top,shineK=1){const D=DETAIL[top];u.uDetTop.value=detailTex[top];u.uDetP.value.set(D.tile,D.bump,D.patch||0,0);u.uDetS.value.set(D.shine*shineK,D.gloss*shineK,DETAIL.rock.shine,DETAIL.rock.gloss)}
const detailOK=()=>renderer.capabilities.isWebGL2;
// Coat a Phong material. On a road (uDetR.z) the asphalt goes only on the dark deck: paint, curbs and wooden trim
// keep most of their own flat colour, and nothing on it gets the rock.
function detailCoat(m,u,key){
  if(!detailOK())return m;
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDetW,vDetN;').replace('#include <project_vertex>',`#include <project_vertex>
#ifdef USE_INSTANCING
  vDetW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vDetN=mat3(modelMatrix)*(mat3(instanceMatrix)*objectNormal);
#else
  vDetW=(modelMatrix*vec4(transformed,1.)).xyz;vDetN=mat3(modelMatrix)*objectNormal;
#endif`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D uDetTop,uDetSide;uniform vec4 uDetP,uDetS;uniform vec3 uDetR;varying vec3 vDetW,vDetN;
vec3 detBump(vec3 P,vec3 N,float bx,float by,float sc){vec3 px=dFdx(P),py=dFdy(P),r1=cross(py,N),r2=cross(N,px);float det=dot(px,r1);
  return normalize(abs(det)*N-sc*sign(det)*(bx*r1+by*r2));}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec3 dN=normalize(vDetN);float dSteep=(1.-smoothstep(.55,.85,abs(dN.y)))*(1.-uDetR.z),dWx=abs(dN.x)/(abs(dN.x)+abs(dN.z)+1e-4);
vec2 dUv=vDetW.xz/uDetP.x;
vec4 dTop=texture2D(uDetTop,dUv),dSide=mix(texture2D(uDetSide,vDetW.xy/uDetR.x),texture2D(uDetSide,vDetW.zy/uDetR.x),dWx),det=mix(dTop,dSide,dSteep);
float dPatch=1.+(texture2D(uDetTop,dUv*.093+.37).a-.5)*uDetP.z*(1.-dSteep);
float dK=1.-uDetR.z*max(.8*smoothstep(.05,.2,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),1.-smoothstep(.55,.85,abs(dN.y)));
diffuseColor.rgb*=mix(vec3(1.),det.rgb*2.*dPatch,dK);`)
      .replace('#include <specularmap_fragment>',`#include <specularmap_fragment>
specularStrength=mix(uDetS.x+uDetS.y*det.a,uDetS.z+uDetS.w*det.a,dSteep)*dK;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
normal=detBump(-vViewPosition,normal,clamp(dFdx(det.a),-.3,.3),clamp(dFdy(det.a),-.3,.3),mix(uDetP.y,uDetR.y,dSteep)*dK);`)};
  m.customProgramCacheKey=()=>'detail'+key;
  return m;
}
