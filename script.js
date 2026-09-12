(function(){
'use strict';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
if(!window.THREE){$('loading').textContent='Could not load 3D engine';return;}

/* ================= SAVE & BALANCED ECONOMY ================= */
const SAVE_KEY='countmasters_data';
const save={level:1,coins:0,up:{crowd:1,gate:1,income:1},sound:true,vib:true};
try{
  let raw=localStorage.getItem(SAVE_KEY);
  if(!raw){
    raw=localStorage.getItem('countmasters_save_v2');
    if(raw)localStorage.removeItem('countmasters_save_v2');
  }
  const s=JSON.parse(raw);
  if(s){
    Object.assign(save,s);
    save.up=Object.assign({crowd:1,gate:1,income:1},s.up||{});
    // Strip legacy migration flags from localStorage
    if('ecoV3' in save || 'ecoV4' in save){
      delete save.ecoV3;
      delete save.ecoV4;
    }
    persist();
  }
}catch(e){}
function persist(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));}catch(e){}}

// Upgrade Config: Upgrades double in price every level (scale: 2.0)
const UP_CONFIG={
  crowd:  {base:250, scale:2.0},  // Level 1->2: 250, 2->3: 500, 3->4: 1000 (1K), 4->5: 2000 (2K)...
  gate:   {base:140, scale:2.0},  // Level 1->2: 140, 2->3: 280, 3->4: 560, 4->5: 1120 (1.1K)...
  income: {base:90,  scale:2.0}   // Level 1->2: 90,  2->3: 180, 3->4: 360, 4->5: 720...
};
const startCount=()=>1+(save.up.crowd-1);
const gateBonus=()=>save.up.gate-1;
const incomeMult=()=>1+(save.up.income-1)*0.15;
const upCost=(l,type='crowd')=>{
  const cfg=UP_CONFIG[type]||UP_CONFIG.crowd;
  return Math.round(cfg.base*Math.pow(cfg.scale,Math.max(0,l-1)));
};
const fmtCost=c=>{
  if(c>=1000000)return(c/1000000).toFixed(1).replace(/\.0$/,'')+'M';
  if(c>=1000)return(c/1000).toFixed(c%1000===0?0:1).replace(/\.0$/,'')+'K';
  return String(c);
};


/* ================= RENDERER / SCENE ================= */
THREE.ColorManagement.legacyMode=false;
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(1.25,window.devicePixelRatio||1));
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=0.88;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();
const HORIZON=new THREE.Color('#98bfe6');
scene.background=HORIZON;
scene.fog=new THREE.Fog(HORIZON,18,85);
const camera=new THREE.PerspectiveCamera(55,1,.1,700);

function v3hex(h){const c=parseInt(h.slice(1),16);return new THREE.Vector3(((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255);}
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
  uniforms:{top:{value:v3hex('#3b6ea8')},mid:{value:v3hex('#8eb6e6')},bot:{value:v3hex('#98bfe6')}},
  vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 top,mid,bot;varying vec3 vP;void main(){float h=vP.y;float fogH=clamp(1.0-h*2.2,0.0,1.0);vec3 skyGrad=h>0.?mix(mid,top,pow(clamp(h*1.4,0.,1.),.75)):bot;vec3 c=mix(skyGrad,bot,fogH*0.55);gl_FragColor=vec4(c,1.);}'});
const sky=new THREE.Mesh(new THREE.SphereGeometry(450,32,16),skyMat);scene.add(sky);

// environment for metals
(function(){
  const pm=new THREE.PMREMGenerator(renderer);const es=new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10,24,12),new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{},
    vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 vP;void main(){float h=vP.y;vec3 c=h>0.?mix(vec3(.85,.93,1.),vec3(.35,.6,.95),h):mix(vec3(.85,.93,1.),vec3(.4,.45,.5),-h);c+=vec3(1.1)*pow(max(dot(vP,normalize(vec3(-.4,.8,.4))),0.),30.);gl_FragColor=vec4(c,1.);}'})));
  scene.environment=pm.fromScene(es,.02).texture;pm.dispose();
})();

const hemi=new THREE.HemisphereLight(0xffffff,0x80a4cc,.52);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfffaee,.72);
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-20,right:20,top:22,bottom:-22,near:1,far:70});
sun.shadow.bias=-.0004;sun.shadow.normalBias=.02;
scene.add(sun);scene.add(sun.target);

// clouds
const clouds=new THREE.Group();scene.add(clouds);
let cloudMat=null;
(function(){
  cloudMat=new THREE.MeshLambertMaterial({color:0xffffff,fog:true,emissive:0x8899aa,emissiveIntensity:.35});
  const m=cloudMat;
  const g=new THREE.SphereGeometry(1,14,10);
  for(let i=0;i<14;i++){
    const c=new THREE.Group();const n=4+Math.floor(Math.random()*4);
    for(let j=0;j<n;j++){const s=new THREE.Mesh(g,m);const r=3+Math.random()*4;s.scale.set(r*1.3,r*.75,r);s.position.set(j*4.5-n*2.2,Math.random()*2,Math.random()*3);c.add(s);}
    const side=i%2?1:-1;c.position.set(side*(60+Math.random()*90),18+Math.random()*30,-Math.random()*320+60);
    c.userData.base=c.position.z;clouds.add(c);
  }
})();

/* ================= TEXTURES ================= */
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
function canvasTex(c){const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
const FONT='"Lilita One", "Arial Black", sans-serif';


/* ================= RESIZE / LOOP ================= */
function resize(){
  const w=window.innerWidth,h=window.innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;
  const hf=62*Math.PI/180;let vf=2*Math.atan(Math.tan(hf/2)/camera.aspect)*180/Math.PI;camera.fov=clamp(vf,48,82);camera.updateProjectionMatrix();
  cachedSteerScale=11/Math.max(320,Math.min(w,h*1.15));
}
window.addEventListener('resize',resize);resize();
let last=performance.now();
let smoothDt=0.0166;
function frame(now){
  requestAnimationFrame(frame);
  const rawDt=Math.max(0.001,Math.min(0.05,(now-last)/1000));last=now;
  smoothDt=smoothDt*0.75+rawDt*0.25;
  if(!paused&&state!=='loading')update(smoothDt);
  renderer.render(scene,camera);
}
function update(dt){}
$('loading').classList.add('off');
requestAnimationFrame(frame);
})();