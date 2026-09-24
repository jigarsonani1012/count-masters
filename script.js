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

/* ================= AUDIO ================= */
let AC=null,master=null;
function ensureAudio(){
  if(!AC){
    try{
      AC=new (window.AudioContext||window.webkitAudioContext)();
      master=AC.createGain();master.gain.value=.45;master.connect(AC.destination);
    }catch(e){}
  }
  if(AC&&AC.state==='suspended'){
    AC.resume().catch(()=>{});
  }
}
const unlockAudio=()=>{ensureAudio();};
['pointerdown','touchstart','click','keydown'].forEach(evt=>{window.addEventListener(evt,unlockAudio,{once:true,passive:true});});
function tone(f,dur,type,vol,f2,delay){
  if(!AC||!save.sound)return;
  const t=AC.currentTime+(delay||0);const o=AC.createOscillator(),g=AC.createGain();
  o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol||.2,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.03);
}
let lastPop=0;
function sPop(){if(time-lastPop<.04)return;lastPop=time;tone(380+Math.random()*420,.07,'triangle',.09,160);}
function sGood(){tone(520,.09,'square',.07,780);tone(780,.12,'square',.07,1170,.07);}
function sBad(){tone(300,.22,'sawtooth',.08,120);}
function sCoin(){tone(1250,.07,'square',.05,1250);tone(1870,.14,'square',.05,1870,.06);}
function sStep(i){tone(330*Math.pow(1.06,i),.1,'triangle',.12);}
function sThud(){tone(110,.28,'sine',.35,40);}
function sWin(){[523,659,784,1047].forEach((f,i)=>tone(f,.25,'square',.07,f,i*.12));tone(1047,.6,'triangle',.1,1047,.5);}
function sCelebration(){
  sThud();
  tone(520,.09,'triangle',.16,880);
  tone(880,.14,'square',.09,1320,.07);
  tone(1320,.24,'triangle',.12,1760,.16);
}
function sLose(){[392,330,262,196].forEach((f,i)=>tone(f,.3,'triangle',.12,f*.97,i*.16));}
function vib(ms){
  if(!save.vib||!navigator.vibrate)return;
  if(navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;
  try{navigator.vibrate(ms);}catch(e){}
}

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

/* Vibrant Curated Track & Biome Palettes */
const TRACK_PALETTES = [
  {
    name: 'Ocean Slate',
    biome: 'Tropical Azure Bay',
    groundType: 'water', // 1. COASTAL BRIDGE OVER WATER
    even: '#627692',
    odd: '#536680',
    stroke: 'rgba(25, 38, 55, 0.55)',
    edge: 'rgba(30, 44, 62, 0.6)',
    side: '#9db3cb',
    pillar: '#b8c8d9',
    waterBase: '#265e8a',
    rippleRGB: [220, 240, 255],
    waterRoughness: 0.18,
    waterMetalness: 0.10,
    skyTop: '#3b6ea8',
    skyMid: '#8eb6e6',
    skyBot: '#98bfe6',
    fog: '#98bfe6',
    hemiSky: 0xffffff,
    hemiGround: 0x80a4cc,
    sunCol: 0xfffaee,
    cloudEmissive: 0x8899aa,
    uiAccent: '#2a72f0',
    uiAccent2: '#60a5fa',
    uiGlow: 'rgba(42, 114, 240, 0.45)',
    uiStroke: '#173a73',
    uiCardShadow: '#a0b9d6',
    weather: null,
    decos: []
  },
  {
    name: 'Teal Breeze',
    biome: 'Frosted Alpine Snowfield', // 2. SOLID SNOW & ICE!
    groundType: 'terrain',
    groundColor: '#e5eff8',
    groundRoughness: 0.75,
    even: '#43828e',
    odd: '#326f7a',
    stroke: 'rgba(18, 48, 56, 0.55)',
    edge: 'rgba(22, 58, 68, 0.6)',
    side: '#7cb7c2',
    pillar: '#a4d2db',
    skyTop: '#1b5d6e',
    skyMid: '#5299a8',
    skyBot: '#80c4d1',
    fog: '#80c4d1',
    hemiSky: 0xf0fbff,
    hemiGround: 0x5299a8,
    sunCol: 0xf0fdff,
    cloudEmissive: 0x6e9ea8,
    uiAccent: '#0891b2',
    uiAccent2: '#22d3ee',
    uiGlow: 'rgba(8, 145, 178, 0.45)',
    uiStroke: '#155e75',
    uiCardShadow: '#8bbec8',
    weather: { type: 'snow', color: 0xffffff, size: 0.38, opacity: 0.85 },
    decos: ['pine', 'ice', 'mountain', 'rock']
  },
  {
    name: 'Forest Olive',
    biome: 'Primeval Mossy Bayou', // 3. SOLID MOSSY DEEP FOREST!
    groundType: 'terrain',
    groundColor: '#2b3d22',
    groundRoughness: 0.88,
    even: '#5c7a52',
    odd: '#4a6741',
    stroke: 'rgba(24, 44, 18, 0.55)',
    edge: 'rgba(30, 52, 24, 0.6)',
    side: '#94b08b',
    pillar: '#b7ccaee',
    skyTop: '#233c1e',
    skyMid: '#567349',
    skyBot: '#88a679',
    fog: '#88a679',
    hemiSky: 0xf2fff0,
    hemiGround: 0x526e45,
    sunCol: 0xf8fff0,
    cloudEmissive: 0x708a62,
    uiAccent: '#65a30d',
    uiAccent2: '#a3e635',
    uiGlow: 'rgba(101, 163, 13, 0.45)',
    uiStroke: '#365314',
    uiCardShadow: '#9ab88f',
    weather: null,
    decos: ['tree', 'bush', 'rock']
  },
  {
    name: 'Emerald Jade',
    biome: 'Lush Forest Meadow', // 4. SOLID GRASSY MEADOW!
    groundType: 'terrain',
    groundColor: '#3a7544',
    groundRoughness: 0.85,
    even: '#488570',
    odd: '#38725e',
    stroke: 'rgba(18, 48, 38, 0.55)',
    edge: 'rgba(22, 58, 46, 0.6)',
    side: '#7ebca6',
    pillar: '#a3d4c3',
    skyTop: '#20564b',
    skyMid: '#5b9e8f',
    skyBot: '#88c2b3',
    fog: '#88c2b3',
    hemiSky: 0xf0fff4,
    hemiGround: 0x5f998a,
    sunCol: 0xfafff0,
    cloudEmissive: 0x76a394,
    uiAccent: '#059669',
    uiAccent2: '#34d399',
    uiGlow: 'rgba(16, 185, 129, 0.45)',
    uiStroke: '#064e3b',
    uiCardShadow: '#86bfae',
    weather: null,
    decos: ['tree', 'bush', 'rock']
  },
  {
    name: 'Royal Violet',
    biome: 'Twilight Crystal Cavern', // 5. SOLID OBSIDIAN & CRYSTALS!
    groundType: 'terrain',
    groundColor: '#251e36',
    groundRoughness: 0.8,
    even: '#6c5a8e',
    odd: '#58467b',
    stroke: 'rgba(36, 24, 58, 0.55)',
    edge: 'rgba(46, 32, 72, 0.6)',
    side: '#9f8fbd',
    pillar: '#bfb2d9',
    skyTop: '#2c1748',
    skyMid: '#664485',
    skyBot: '#9975b5',
    fog: '#9975b5',
    hemiSky: 0xf8f0ff,
    hemiGround: 0x6a4a8a,
    sunCol: 0xfdf2ff,
    cloudEmissive: 0x82649c,
    uiAccent: '#7c3aed',
    uiAccent2: '#a78bfa',
    uiGlow: 'rgba(124, 58, 237, 0.48)',
    uiStroke: '#4c1d95',
    uiCardShadow: '#a896c9',
    weather: null,
    decos: ['crystal', 'bigcrystal', 'rock']
  },
  {
    name: 'Cobalt Midnight',
    biome: 'Midnight Canyon', // 6. SOLID STONE CANYON!
    groundType: 'terrain',
    groundColor: '#19243b',
    groundRoughness: 0.8,
    even: '#4f669c',
    odd: '#3d5386',
    stroke: 'rgba(20, 32, 66, 0.55)',
    edge: 'rgba(25, 38, 78, 0.6)',
    side: '#899fcb',
    pillar: '#adc0e5',
    skyTop: '#132145',
    skyMid: '#3b5487',
    skyBot: '#6b86b5',
    fog: '#6b86b5',
    hemiSky: 0xf0f5ff,
    hemiGround: 0x3a5385,
    sunCol: 0xf4f8ff,
    cloudEmissive: 0x58719c,
    uiAccent: '#2563eb',
    uiAccent2: '#60a5fa',
    uiGlow: 'rgba(37, 99, 235, 0.5)',
    uiStroke: '#1e3a8a',
    uiCardShadow: '#93a7d4',
    weather: null,
    decos: ['crystal', 'rock', 'mountain']
  },
  {
    name: 'Obsidian Steel',
    biome: 'Volcanic Molten Crust', // 7. SOLID OBSIDIAN ROCK & MAGMA!
    groundType: 'terrain',
    groundColor: '#1a1819',
    groundRoughness: 0.85,
    even: '#424752',
    odd: '#343842',
    stroke: 'rgba(18, 20, 26, 0.65)',
    edge: 'rgba(22, 26, 34, 0.7)',
    side: '#747c8c',
    pillar: '#9aa2b3',
    skyTop: '#0d0f14',
    skyMid: '#1a1d24',
    skyBot: '#262a33',
    fog: '#262a33',
    hemiSky: 0xf1f5f9,
    hemiGround: 0x1f242d,
    sunCol: 0xfff7ed,
    cloudEmissive: 0x343b47,
    uiAccent: '#ea580c',
    uiAccent2: '#f97316',
    uiGlow: 'rgba(234, 88, 12, 0.22)',
    uiStroke: '#1f2937',
    uiCardShadow: '#282d38',
    weather: null,
    decos: ['rock', 'mountain']
  },
  {
    name: 'Sunset Terracotta',
    biome: 'Ancient Golden Desert', // 8. SOLID DESERT SAND!
    groundType: 'terrain',
    groundColor: '#d69956',
    groundRoughness: 0.9,
    even: '#9e5c54',
    odd: '#8a4941',
    stroke: 'rgba(60, 24, 20, 0.55)',
    edge: 'rgba(72, 30, 26, 0.6)',
    side: '#c28982',
    pillar: '#d9aaa4',
    skyTop: '#2b5a8c',
    skyMid: '#c0834c',
    skyBot: '#deb078',
    fog: '#deb078',
    hemiSky: 0xfff6ee,
    hemiGround: 0xa87442,
    sunCol: 0xfff3db,
    cloudEmissive: 0xb88e60,
    uiAccent: '#d97706',
    uiAccent2: '#fbbf24',
    uiGlow: 'rgba(217, 119, 6, 0.35)',
    uiStroke: '#78350f',
    uiCardShadow: '#cfa276',
    weather: null,
    decos: ['pyramid', 'dune', 'cactus', 'rock', 'spyramid']
  },
  {
    name: 'Golden Russet',
    biome: 'Golden Autumn Valley', // 9. SOLID AUTUMN SOIL!
    groundType: 'terrain',
    groundColor: '#965935',
    groundRoughness: 0.85,
    even: '#9e5a31',
    odd: '#884922',
    stroke: 'rgba(56, 26, 10, 0.55)',
    edge: 'rgba(66, 32, 12, 0.6)',
    side: '#c7844e',
    pillar: '#e0a36e',
    skyTop: '#4a2512',
    skyMid: '#8f4f26',
    skyBot: '#d9874c',
    fog: '#d9874c',
    hemiSky: 0xfff2e6,
    hemiGround: 0x8f4c22,
    sunCol: 0xffeed4,
    cloudEmissive: 0xba7748,
    uiAccent: '#ea580c',
    uiAccent2: '#fb923c',
    uiGlow: 'rgba(234, 88, 12, 0.48)',
    uiStroke: '#7c2d12',
    uiCardShadow: '#b87542',
    weather: null,
    decos: ['atree', 'fence', 'bush', 'rock']
  },
  {
    name: 'Desert Amber',
    biome: 'Wild Savanna Plains', // 10. SOLID SAVANNA GRASSLAND!
    groundType: 'terrain',
    groundColor: '#ba8538',
    groundRoughness: 0.88,
    even: '#957248',
    odd: '#826037',
    stroke: 'rgba(56, 36, 16, 0.55)',
    edge: 'rgba(66, 44, 20, 0.6)',
    side: '#c0a078',
    pillar: '#dbbf9c',
    skyTop: '#69411c',
    skyMid: '#b58248',
    skyBot: '#deb380',
    fog: '#deb380',
    hemiSky: 0xfff8ee,
    hemiGround: 0x9e6e38,
    sunCol: 0xfff2d4,
    cloudEmissive: 0xba9264,
    uiAccent: '#d97706',
    uiAccent2: '#fbbf24',
    uiGlow: 'rgba(217, 119, 6, 0.45)',
    uiStroke: '#78350f',
    uiCardShadow: '#cca87c',
    weather: null,
    decos: ['acacia', 'rock', 'dune']
  }
];

function getTrackPaletteIndex(levelNum){
  const l = Math.max(1, levelNum);
  const firstPhaseTotal = TRACK_PALETTES.length * 5; // First cycle: 10 biomes * 5 levels each = Levels 1 to 50
  if(l <= firstPhaseTotal){
    return Math.floor((l - 1) / 5) % TRACK_PALETTES.length;
  }
  // From Level 51 onwards: changes every 10 levels
  const afterOffset = l - 1 - firstPhaseTotal;
  return Math.floor(afterOffset / 10) % TRACK_PALETTES.length;
}

function getTrackPalette(levelNum){
  const idx = getTrackPaletteIndex(levelNum);
  return TRACK_PALETTES[idx];
}

/* ================= AMBIENT WEATHER (Snowfall only for Ice Biome) ================= */
function makeSnowTex(){
  const cv=document.createElement('canvas');cv.width=32;cv.height=32;
  const cx=cv.getContext('2d');
  const g=cx.createRadialGradient(16,16,0,16,16,16);
  g.addColorStop(0,'rgba(255,255,255,1)');
  g.addColorStop(0.35,'rgba(255,255,255,0.85)');
  g.addColorStop(0.7,'rgba(220,240,255,0.35)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  cx.fillStyle=g;
  cx.beginPath();cx.arc(16,16,16,0,Math.PI*2);cx.fill();
  return new THREE.CanvasTexture(cv);
}
class AmbientWeather {
  constructor(scene, count = 120) {
    this.n = count;
    this.pos = new Float32Array(count * 3);
    this.seed = new Float32Array(count);
    for (let i = 0; i < count; i++) this.seed[i] = Math.random() * 100;
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.tex = makeSnowTex();
    this.mat = new THREE.PointsMaterial({
      map: this.tex,
      color: 0xffffff,
      size: 0.38,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
    this.active = false;
  }
  set(cfg) {
    // Strictly ONLY appear in ice / snow biome!
    if (!cfg || cfg.type !== 'snow') {
      this.points.visible = false;
      this.active = false;
      return;
    }
    this.points.visible = true;
    this.active = true;
    this.mat.size = cfg.size || 0.38;
    this.mat.opacity = cfg.opacity || 0.85;
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * 36;
      this.pos[i * 3 + 1] = 0.5 + Math.random() * 14;
      this.pos[i * 3 + 2] = -(Math.random() * 90);
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  update(dt, cx, cz, time) {
    if (!this.active || !this.points.visible) return;
    const p = this.pos, n = this.n;
    for (let i = 0; i < n; i++) {
      const idx = i * 3, s = this.seed[i];
      const vx = Math.sin(time * 0.7 + s) * 0.5;
      const vy = -(1.6 + Math.sin(time * 0.5 + s) * 0.3);
      const vz = Math.cos(time * 0.5 + s) * 0.4;
      p[idx] += vx * dt;
      p[idx + 1] += vy * dt;
      p[idx + 2] += vz * dt;

      if (p[idx] < cx - 18) p[idx] += 36;
      else if (p[idx] > cx + 18) p[idx] -= 36;
      if (p[idx + 1] < 0.2) p[idx + 1] += 15;
      else if (p[idx + 1] > 16) p[idx + 1] -= 15;
      if (p[idx + 2] > cz + 10) p[idx + 2] -= 80;
      else if (p[idx + 2] < cz - 70) p[idx + 2] += 80;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
const ambientWeather = new AmbientWeather(scene, 120);

/* ================= THEME UI DYNAMICS (Dancing Line style) ================= */
let bbT=null;
function applyThemeUI(pal, levelNum){
  const root = document.documentElement;
  root.style.setProperty('--theme-accent', pal.uiAccent || pal.even);
  root.style.setProperty('--theme-accent2', pal.uiAccent2 || pal.side);
  root.style.setProperty('--theme-glow', pal.uiGlow || 'rgba(42,114,240,.45)');
  root.style.setProperty('--theme-stroke', pal.uiStroke || '#173a73');
  root.style.setProperty('--theme-card-shadow', pal.uiCardShadow || '#a9bdd2');
  
  const topGlow = pal.uiGlow ? pal.uiGlow.replace(/[\d.]+\)$/, '0.10)') : 'rgba(42,114,240,0.08)';
  root.style.setProperty('--theme-top-glow', topGlow);

  const fogCol = pal.fog || '#98bfe6';
  const fr = parseInt(fogCol.slice(1,3),16) || 152;
  const fg = parseInt(fogCol.slice(3,5),16) || 191;
  const fb = parseInt(fogCol.slice(5,7),16) || 230;
  const topFog = $('topFog');
  if(topFog){
    topFog.style.background = `linear-gradient(180deg, rgba(${fr},${fg},${fb},0.58) 0%, rgba(${fr},${fg},${fb},0.30) 40%, rgba(${fr},${fg},${fb},0.08) 75%, transparent 100%)`;
  }

  const sideFog = $('sideFog');
  if(sideFog){
    const sA = `rgba(${fr},${fg},${fb},0.40)`;
    const sB = `rgba(${fr},${fg},${fb},0.18)`;
    sideFog.style.background = `linear-gradient(to right, ${sA} 0%, ${sB} 10%, transparent 24%, transparent 76%, ${sB} 90%, ${sA} 100%)`;
  }

  const bb = $('biomeBanner');
  if(bb && pal.biome){
    const bName = $('biomeName');
    const bSub = $('biomeSub');
    if(bName) bName.textContent = pal.biome.toUpperCase();
    const isBoss = (levelNum % 3 === 0);
    const biomeIdx = (typeof getTrackPaletteIndex === 'function') ? getTrackPaletteIndex(levelNum) : 0;
    if(bSub) bSub.textContent = isBoss ? 'BOSS BATTLE · LEVEL ' + levelNum : 'BIOME ' + (biomeIdx + 1) + ' · LEVEL ' + levelNum;
    bb.classList.remove('show');
    void bb.offsetWidth;
    bb.classList.add('show');
    clearTimeout(bbT);
    bbT = setTimeout(()=>{if(bb)bb.classList.remove('show');}, 2000);
  }
}

/* ================= 3D ROADSIDE SCENERY (Dancing Line authentic style) ================= */
const SCENERY_CLEARANCE = {
  mountain: 22.0,
  dune: 12.0,
  pyramid: 12.0,
  spyramid: 7.0,
  bigcrystal: 3.8,
  acacia: 3.4,
  tree: 3.2,
  atree: 3.2,
  pine: 3.2,
  rock: 3.0,
  crystal: 2.4,
  ice: 2.4,
  bush: 2.2,
  cactus: 2.0,
  fence: 2.2
};
const LANDMARK_SET = new Set(['mountain', 'dune', 'pyramid', 'spyramid']);

function makeScenery(kind, x, z, y = -0.6, pal = null){
  // Strict failsafe clamping: creations NEVER cross into or near the road/curb area
  const hWidth = (typeof HALF !== 'undefined' ? HALF : 5);
  const minClear = SCENERY_CLEARANCE[kind] || 3.0;
  const minX = hWidth + minClear;
  if(Math.abs(x) < minX){
    x = (x >= 0 ? 1 : -1) * minX;
  }

  const g = new THREE.Group();
  g.position.set(x, y, z);
  const rnd = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  const r01 = Math.abs(rnd - Math.floor(rnd));
  
  if(kind === 'tree' || kind === 'atree'){
    const isAutumn = kind === 'atree';
    const trunkMat = new THREE.MeshStandardMaterial({color: '#5c3a21', roughness: .9});
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.4, 8), trunkMat);
    trunk.position.y = 0.7; g.add(trunk);
    const leafCols = isAutumn ? ['#ea580c', '#f59e0b', '#dc2626'] : ['#22c55e', '#16a34a', '#15803d'];
    const fol1 = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.8, 8), new THREE.MeshStandardMaterial({color: leafCols[0], roughness: .75}));
    fol1.position.y = 1.9; g.add(fol1);
    const fol2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.4, 8), new THREE.MeshStandardMaterial({color: leafCols[1], roughness: .75}));
    fol2.position.y = 2.7; g.add(fol2);
    const sc = 0.85 + r01 * 0.45;
    g.scale.set(sc, sc, sc);
  } else if(kind === 'pine'){
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.2, 8), new THREE.MeshStandardMaterial({color: '#422a1d', roughness: .9}));
    trunk.position.y = 0.6; g.add(trunk);
    const p1 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.6, 7), new THREE.MeshStandardMaterial({color: '#15803d', roughness: .75}));
    p1.position.y = 1.7; g.add(p1);
    const p2 = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.3, 7), new THREE.MeshStandardMaterial({color: '#166534', roughness: .75}));
    p2.position.y = 2.45; g.add(p2);
    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.85, 7), new THREE.MeshStandardMaterial({color: '#ffffff', roughness: .5}));
    snowCap.position.y = 3.1; g.add(snowCap);
    const sc = 0.9 + r01 * 0.5;
    g.scale.set(sc, sc, sc);
  } else if(kind === 'pyramid' || kind === 'spyramid'){
    const s = kind === 'pyramid' ? (4.2 + r01 * 2.4) : (2.2 + r01 * 1.2);
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.85, 4), new THREE.MeshStandardMaterial({color: '#d4a362', roughness: .85}));
    pyr.rotation.y = Math.PI / 4 + r01 * 0.5;
    pyr.position.y = s * 0.42; pyr.receiveShadow = true; g.add(pyr);
  } else if(kind === 'cactus'){
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.2, 8), new THREE.MeshStandardMaterial({color: '#16a34a', roughness: .7}));
    stem.position.y = 1.1; g.add(stem);
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.85, 8), new THREE.MeshStandardMaterial({color: '#16a34a', roughness: .7}));
    armL.position.set(-0.35, 1.3, 0); armL.rotation.z = 0.35; g.add(armL);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.85, 8), new THREE.MeshStandardMaterial({color: '#16a34a', roughness: .7}));
    armR.position.set(0.35, 1.5, 0); armR.rotation.z = -0.35; g.add(armR);
    const sc = 0.85 + r01 * 0.4; g.scale.set(sc, sc, sc);
  } else if(kind === 'crystal' || kind === 'bigcrystal' || kind === 'ice'){
    const isBig = kind === 'bigcrystal';
    let crystalCol = '#c084fc';
    let emissiveCol = '#7c3aed';
    if(kind === 'ice' || (pal && pal.name === 'Teal Breeze')){
      crystalCol = '#93c5fd';
      emissiveCol = '#3b82f6';
    } else if(pal && (pal.name === 'Obsidian Steel' || pal.biome === 'Volcanic Molten Crust')){
      crystalCol = '#f97316';
      emissiveCol = '#ea580c';
    }
    const cMat = new THREE.MeshStandardMaterial({color: crystalCol, roughness: .18, metalness: .6, emissive: emissiveCol, emissiveIntensity: .35});
    const s = isBig ? 1.6 : 1.0;
    for(let i = 0; i < (isBig ? 3 : 2); i++){
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(s * (0.6 + i * 0.3), 0), cMat);
      cr.scale.set(0.6, 2.2, 0.6);
      cr.position.set((i - 0.5) * 0.7, s * 1.1, (i % 2 - 0.5) * 0.5);
      cr.rotation.set((i * 0.3) - 0.15, r01 * 3, (i * 0.2));
      g.add(cr);
    }
  } else if(kind === 'acacia'){
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.4, 8), new THREE.MeshStandardMaterial({color: '#603813', roughness: .9}));
    trunk.position.set(0, 1.2, 0); trunk.rotation.z = (r01 - 0.5) * 0.2; g.add(trunk);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.35, 10), new THREE.MeshStandardMaterial({color: '#65a30d', roughness: .75}));
    can.position.set(trunk.rotation.z * 1.5, 2.4, 0); g.add(can);
  } else if(kind === 'dune' || kind === 'mountain'){
    const isMtn = kind === 'mountain';
    const s = isMtn ? (7 + r01 * 6) : (3.5 + r01 * 3);
    const dGeo = isMtn ? new THREE.ConeGeometry(s, s * 1.2, 6) : new THREE.SphereGeometry(s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
    let col = '#475569';
    if(isMtn){
      if(pal && pal.name === 'Teal Breeze') col = '#7298a8';
      else if(pal && pal.name === 'Obsidian Steel') col = '#22252c';
      else if(pal && pal.name === 'Cobalt Midnight') col = '#2a3b5c';
      else if(pal && pal.name === 'Sunset Terracotta') col = '#9c643b';
      else col = '#526278';
    } else {
      col = (pal && pal.groundColor) ? pal.groundColor : '#d49b55';
    }
    const dMat = new THREE.MeshStandardMaterial({color: col, roughness: .88});
    const m = new THREE.Mesh(dGeo, dMat);
    m.position.y = isMtn ? s * 0.6 : 0;
    m.scale.set(1.4, isMtn ? 1 : 0.45, 1.2);
    m.receiveShadow = true; g.add(m);
    // For snowy alpine mountains, add snowy peak cap
    if(isMtn && pal && pal.name === 'Teal Breeze'){
      const snowPeak = new THREE.Mesh(
        new THREE.ConeGeometry(s * 0.5, s * 0.6, 6),
        new THREE.MeshStandardMaterial({color: '#f0f9ff', roughness: .55})
      );
      snowPeak.position.y = s * 0.92;
      snowPeak.scale.set(1.4, 1, 1.2);
      g.add(snowPeak);
    }
  } else if(kind === 'bush'){
    const bMat = new THREE.MeshStandardMaterial({color: '#15803d', roughness: .8});
    for(let i = 0; i < 2; i++){
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + i * 0.2, 0), bMat);
      b.position.set((i - 0.5) * 0.4, 0.6, 0); g.add(b);
    }
  } else if(kind === 'fence'){
    const fMat = new THREE.MeshStandardMaterial({color: '#78350f', roughness: .9});
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.2, 0.18), fMat); postL.position.set(-0.9, 0.6, 0); g.add(postL);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.2, 0.18), fMat); postR.position.set(0.9, 0.6, 0); g.add(postR);
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.08), fMat); rail1.position.set(0, 0.45, 0); g.add(rail1);
    const rail2 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.08), fMat); rail2.position.set(0, 0.85, 0); g.add(rail2);
  } else { // rock
    const s = 0.8 + r01 * 0.9;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), new THREE.MeshStandardMaterial({color: '#64748b', roughness: .85}));
    rock.position.y = s * 0.65; rock.rotation.set(r01 * 4, r01 * 2, r01 * 3);
    rock.scale.set(1.2, 0.75, 1.1); g.add(rock);
  }
  return g;
}

const trackCanvasCache = new Map();
function makeTrackTex(pal){
  pal = pal || TRACK_PALETTES[0];
  const cacheKey = pal.name || (pal.even + '_' + pal.odd + '_' + pal.stroke);
  let c = trackCanvasCache.get(cacheKey);
  if(!c){
    c = document.createElement('canvas');c.width = 512;c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = pal.even;
    g.fillRect(0, 0, 512, 512);
    const bands = 4, h = 512 / bands, peak = 92;
    for(let i = -2; i <= bands + 2; i++){
      const y = i * h;
      const isEven = ((i % 2 + 2) % 2) === 0;
      // Single uniform chevron band spanning full width edge to edge without separator borders
      g.fillStyle = isEven ? pal.even : pal.odd;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(256, y - peak);
      g.lineTo(512, y);
      g.lineTo(512, y + h + 1);
      g.lineTo(256, y + h + 1 - peak);
      g.lineTo(0, y + h + 1);
      g.closePath();
      g.fill();
    }
    // Subtle outer edge trim
    g.strokeStyle = pal.edge || pal.stroke;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(0, 512);
    g.moveTo(512, 0); g.lineTo(512, 512);
    g.stroke();
    trackCanvasCache.set(cacheKey, c);
  }
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function makeChecker(){
  const c=document.createElement('canvas');c.width=320;c.height=32;const g=c.getContext('2d');
  for(let i=0;i<20;i++)for(let j=0;j<2;j++){g.fillStyle=(i+j)%2?'#222':'#fff';g.fillRect(i*16,j*16,16,16);}
  return canvasTex(c);
}
function makeStripe(a,b,n,diagonal=false){
  const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
  if(!diagonal){
    for(let i=0;i<n;i++){g.fillStyle=i%2?b:a;g.fillRect(i*256/n,0,256/n+1,64);}
  } else {
    g.fillStyle=a;g.fillRect(0,0,256,64);
    g.fillStyle=b;
    const w=256/n;
    for(let x=-64;x<256+64;x+=w*2){
      g.beginPath();
      g.moveTo(x,0);g.lineTo(x+w,0);g.lineTo(x+w-64,64);g.lineTo(x-64,64);
      g.closePath();g.fill();
    }
  }
  const tex=canvasTex(c);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return tex;
}
const eqThemeCache = new Map();
function getEquipmentTheme(pal){
  pal = pal || TRACK_PALETTES[0];
  const name = pal.name || 'Ocean Slate';
  if(eqThemeCache.has(name)) return eqThemeCache.get(name);

  let stripeA = '#ffffff', stripeB = '#e8352f';
  let frameCol = '#3a4352', frameMetal = 0.5, frameRough = 0.45;
  let accentCol = '#ea580c', accentEmiss = '#7c2d12', accentEmissInt = 0.2;
  let bladeCol = '#d9dee5', bladeEmiss = '#000000', bladeEmissInt = 0.0, bladeMetal = 0.85, bladeRough = 0.2;
  let spikeCol = '#ffd21f', spikeEmiss = '#000000', spikeMetal = 0.7;
  let shieldCol = '#2563eb', shieldTrimCol = '#ffc81e';
  let dangerCol = '#ef4444', dangerFillCol = '#dc2626';
  let bombCol = '#ea580c', bombEmiss = '#dc2626';

  if(name === 'Teal Breeze'){
    // Frosted Alpine Snowfield: Cryo Ice & Arctic Titanium
    stripeA = '#ffffff'; stripeB = '#0891b2';
    frameCol = '#cadbe8'; frameMetal = 0.75; frameRough = 0.25;
    accentCol = '#06b6d4'; accentEmiss = '#0891b2'; accentEmissInt = 0.35;
    bladeCol = '#bae6fd'; bladeEmiss = '#0284c7'; bladeEmissInt = 0.45; bladeMetal = 0.6; bladeRough = 0.15;
    spikeCol = '#e0f2fe'; spikeEmiss = '#38bdf8'; spikeMetal = 0.5;
    shieldCol = '#0284c7'; shieldTrimCol = '#e0f2fe';
    dangerCol = '#06b6d4'; dangerFillCol = '#0891b2';
    bombCol = '#38bdf8'; bombEmiss = '#0284c7';
  } else if(name === 'Sunset Terracotta'){
    // Ancient Golden Desert: Sun-Forged Bronze & Terracotta
    stripeA = '#fed7aa'; stripeB = '#c2410c';
    frameCol = '#7c4a2d'; frameMetal = 0.65; frameRough = 0.38;
    accentCol = '#ea580c'; accentEmiss = '#9a3412'; accentEmissInt = 0.25;
    bladeCol = '#f59e0b'; bladeEmiss = '#b45309'; bladeEmissInt = 0.3; bladeMetal = 0.85; bladeRough = 0.2;
    spikeCol = '#fbbf24'; spikeEmiss = '#d97706'; spikeMetal = 0.8;
    shieldCol = '#c2410c'; shieldTrimCol = '#fef08a';
    dangerCol = '#f97316'; dangerFillCol = '#ea580c';
    bombCol = '#f59e0b'; bombEmiss = '#c2410c';
  } else if(name === 'Royal Violet'){
    // Twilight Crystal Cavern: Arcane Amethyst & Obsidian
    stripeA = '#f3e8ff'; stripeB = '#7c3aed';
    frameCol = '#251b36'; frameMetal = 0.55; frameRough = 0.32;
    accentCol = '#a855f7'; accentEmiss = '#6b21a8'; accentEmissInt = 0.4;
    bladeCol = '#c084fc'; bladeEmiss = '#7e22ce'; bladeEmissInt = 0.5; bladeMetal = 0.55; bladeRough = 0.18;
    spikeCol = '#d8b4fe'; spikeEmiss = '#9333ea'; spikeMetal = 0.6;
    shieldCol = '#6b21a8'; shieldTrimCol = '#e9d5ff';
    dangerCol = '#a855f7'; dangerFillCol = '#7c3aed';
    bombCol = '#c084fc'; bombEmiss = '#7e22ce';
  } else if(name === 'Emerald Jade'){
    // Lush Forest Meadow: Emerald & Forest Gunmetal
    stripeA = '#ecfdf5'; stripeB = '#059669';
    frameCol = '#243b2f'; frameMetal = 0.65; frameRough = 0.35;
    accentCol = '#10b981'; accentEmiss = '#047857'; accentEmissInt = 0.3;
    bladeCol = '#6ee7b7'; bladeEmiss = '#059669'; bladeEmissInt = 0.35; bladeMetal = 0.75; bladeRough = 0.22;
    spikeCol = '#a7f3d0'; spikeEmiss = '#10b981'; spikeMetal = 0.65;
    shieldCol = '#047857'; shieldTrimCol = '#a7f3d0';
    dangerCol = '#10b981'; dangerFillCol = '#059669';
    bombCol = '#34d399'; bombEmiss = '#047857';
  } else if(name === 'Golden Russet' || name === 'Berry Magenta'){
    // Golden Autumn Valley: Warm Amber Maple, Russet Bronze & Toasted Copper
    stripeA = '#ffedd5'; stripeB = '#ea580c';
    frameCol = '#452614'; frameMetal = 0.65; frameRough = 0.35;
    accentCol = '#f97316'; accentEmiss = '#c2410c'; accentEmissInt = 0.3;
    bladeCol = '#fb923c'; bladeEmiss = '#ea580c'; bladeEmissInt = 0.35; bladeMetal = 0.8; bladeRough = 0.2;
    spikeCol = '#fed7aa'; spikeEmiss = '#f97316'; spikeMetal = 0.7;
    shieldCol = '#c2410c'; shieldTrimCol = '#ffedd5';
    dangerCol = '#f97316'; dangerFillCol = '#ea580c';
    bombCol = '#fb923c'; bombEmiss = '#c2410c';
  } else if(name === 'Desert Amber'){
    // Wild Savanna: Desert Sun & Brass
    stripeA = '#fef3c7'; stripeB = '#d97706';
    frameCol = '#4d3a24'; frameMetal = 0.65; frameRough = 0.35;
    accentCol = '#f59e0b'; accentEmiss = '#b45309'; accentEmissInt = 0.25;
    bladeCol = '#fbbf24'; bladeEmiss = '#d97706'; bladeEmissInt = 0.3; bladeMetal = 0.85; bladeRough = 0.2;
    spikeCol = '#fde68a'; spikeEmiss = '#f59e0b'; spikeMetal = 0.75;
    shieldCol = '#b45309'; shieldTrimCol = '#fef3c7';
    dangerCol = '#f59e0b'; dangerFillCol = '#d97706';
    bombCol = '#fbbf24'; bombEmiss = '#b45309';
  } else if(name === 'Cobalt Midnight'){
    // Midnight Canyon: Stellar Cobalt & Electric Sapphire
    stripeA = '#eff6ff'; stripeB = '#2563eb';
    frameCol = '#1c2842'; frameMetal = 0.75; frameRough = 0.28;
    accentCol = '#3b82f6'; accentEmiss = '#1d4ed8'; accentEmissInt = 0.35;
    bladeCol = '#60a5fa'; bladeEmiss = '#2563eb'; bladeEmissInt = 0.45; bladeMetal = 0.75; bladeRough = 0.18;
    spikeCol = '#93c5fd'; spikeEmiss = '#3b82f6'; spikeMetal = 0.7;
    shieldCol = '#1d4ed8'; shieldTrimCol = '#bfdbfe';
    dangerCol = '#3b82f6'; dangerFillCol = '#2563eb';
    bombCol = '#60a5fa'; bombEmiss = '#1d4ed8';
  } else if(name === 'Forest Olive'){
    // Primeval Bayou: Military Olive & Toxic Lime
    stripeA = '#f7fee7'; stripeB = '#65a30d';
    frameCol = '#2d3b25'; frameMetal = 0.6; frameRough = 0.38;
    accentCol = '#84cc16'; accentEmiss = '#4d7c0f'; accentEmissInt = 0.3;
    bladeCol = '#a3e635'; bladeEmiss = '#65a30d'; bladeEmissInt = 0.35; bladeMetal = 0.8; bladeRough = 0.22;
    spikeCol = '#d9f99d'; spikeEmiss = '#84cc16'; spikeMetal = 0.65;
    shieldCol = '#4d7c0f'; shieldTrimCol = '#ecfccb';
    dangerCol = '#84cc16'; dangerFillCol = '#65a30d';
    bombCol = '#a3e635'; bombEmiss = '#4d7c0f';
  } else if(name === 'Obsidian Steel'){
    // Volcanic Molten: Charred Basalt & Molten Magma
    stripeA = '#fef2f2'; stripeB = '#dc2626';
    frameCol = '#1c191a'; frameMetal = 0.55; frameRough = 0.32;
    accentCol = '#ef4444'; accentEmiss = '#991b1b'; accentEmissInt = 0.45;
    bladeCol = '#f87171'; bladeEmiss = '#dc2626'; bladeEmissInt = 0.6; bladeMetal = 0.7; bladeRough = 0.18;
    spikeCol = '#fb923c'; spikeEmiss = '#ea580c'; spikeMetal = 0.75;
    shieldCol = '#991b1b'; shieldTrimCol = '#fdba74';
    dangerCol = '#ef4444'; dangerFillCol = '#b91c1c';
    bombCol = '#f87171'; bombEmiss = '#b91c1c';
  } else {
    // Ocean Slate: Maritime Blue & Nautical Orange
    stripeA = '#ffffff'; stripeB = '#2563eb';
    frameCol = '#37475f'; frameMetal = 0.7; frameRough = 0.3;
    accentCol = '#2563eb'; accentEmiss = '#1e40af'; accentEmissInt = 0.25;
    bladeCol = '#93c5fd'; bladeEmiss = '#1d4ed8'; bladeEmissInt = 0.25; bladeMetal = 0.85; bladeRough = 0.18;
    spikeCol = '#ffd21f'; spikeEmiss = '#000000'; spikeMetal = 0.75;
    shieldCol = '#1e40af'; shieldTrimCol = '#ffffff';
    dangerCol = '#2563eb'; dangerFillCol = '#1e40af';
    bombCol = '#3b82f6'; bombEmiss = '#1e40af';
  }

  const stripeTex = makeStripe(stripeA, stripeB, 12, false);
  const hazardTex = makeStripe(stripeA, stripeB, 8, true);

  const theme = {
    name,
    stripeTex,
    hazardTex,
    frameMat: new THREE.MeshStandardMaterial({color: frameCol, metalness: frameMetal, roughness: frameRough}),
    accentMat: new THREE.MeshStandardMaterial({color: accentCol, emissive: accentEmiss, emissiveIntensity: accentEmissInt, roughness: 0.32}),
    stripeMat: new THREE.MeshStandardMaterial({map: stripeTex, roughness: 0.35}),
    hazardMat: new THREE.MeshStandardMaterial({map: hazardTex, roughness: 0.35}),
    bladeMat: new THREE.MeshStandardMaterial({color: bladeCol, emissive: bladeEmiss, emissiveIntensity: bladeEmissInt, metalness: bladeMetal, roughness: bladeRough}),
    spikeMat: new THREE.MeshStandardMaterial({color: spikeCol, emissive: spikeEmiss, emissiveIntensity: 0.25, metalness: spikeMetal, roughness: 0.28}),
    grooveMat: new THREE.MeshStandardMaterial({color: pal.odd || '#3a4352', roughness: 0.85}),
    shieldBodyMat: new THREE.MeshStandardMaterial({color: shieldCol, metalness: 0.65, roughness: 0.32}),
    shieldTrimMat: new THREE.MeshStandardMaterial({color: shieldTrimCol, metalness: 0.8, roughness: 0.25}),
    dangerCol,
    dangerFillCol,
    bombMat: new THREE.MeshStandardMaterial({color: bombCol, emissive: bombEmiss, emissiveIntensity: 1.1, roughness: 0.25})
  };

  eqThemeCache.set(name, theme);
  return theme;
}

const waterCanvasCache = new Map();
function makeWaterTex(pal){
  pal = pal || TRACK_PALETTES[0];
  const cacheKey = pal.name || pal.waterBase;
  let c = waterCanvasCache.get(cacheKey);
  if(!c){
    c = document.createElement('canvas');c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = pal.waterBase || '#265e8a';
    g.fillRect(0, 0, 256, 256);
    const ripR = (pal.rippleRGB && pal.rippleRGB[0] !== undefined) ? pal.rippleRGB[0] : 255;
    const ripG = (pal.rippleRGB && pal.rippleRGB[1] !== undefined) ? pal.rippleRGB[1] : 255;
    const ripB = (pal.rippleRGB && pal.rippleRGB[2] !== undefined) ? pal.rippleRGB[2] : 255;
    // Primary fluid wave arcs
    for(let i=0; i<70; i++){
      const alpha = 0.08 + Math.random() * 0.16;
      g.strokeStyle = 'rgba(' + ripR + ',' + ripG + ',' + ripB + ',' + alpha.toFixed(2) + ')';
      g.lineWidth = 2 + Math.random() * 2.2;
      const x = Math.random() * 256, y = Math.random() * 256, w = 12 + Math.random() * 28;
      g.beginPath();g.moveTo(x, y);g.quadraticCurveTo(x + w / 2, y - 4, x + w, y);g.stroke();
    }
    // Shimmer wave crests
    for(let i=0; i<35; i++){
      const alpha = 0.15 + Math.random() * 0.20;
      g.strokeStyle = 'rgba(' + ripR + ',' + ripG + ',' + ripB + ',' + alpha.toFixed(2) + ')';
      g.lineWidth = 1.2 + Math.random() * 1.6;
      const x = Math.random() * 256, y = Math.random() * 256, w = 8 + Math.random() * 20;
      g.beginPath();g.moveTo(x, y);g.quadraticCurveTo(x + w / 2, y - 3, x + w, y);g.stroke();
    }
    waterCanvasCache.set(cacheKey, c);
  }
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let trackTex,checkTex,waterTex,hazardTex,barTex;

/* ================= STICKMAN INSTANCING ================= */
const MAXI=2500;
const geoHead=new THREE.SphereGeometry(.105,12,8);
const geoTorso=new THREE.CapsuleGeometry(.082,.17,3,8);
const geoLeg=new THREE.CapsuleGeometry(.047,.2,2,6);geoLeg.translate(0,-.147,0);
const geoArm=new THREE.CapsuleGeometry(.037,.18,2,6);geoArm.translate(0,-.127,0);
[geoHead,geoTorso,geoLeg,geoArm].forEach(g=>g.userData.shared=true);
const manMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.42,metalness:0,envMapIntensity:.6});
const partMeshes=[];
[geoHead,geoTorso,geoLeg,geoLeg,geoArm,geoArm].forEach((g,idx)=>{
  const m=new THREE.InstancedMesh(g,manMat,MAXI);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.castShadow=(idx<2);m.receiveShadow=false;m.frustumCulled=false;m.setColorAt(0,new THREE.Color());m.count=0;scene.add(m);partMeshes.push(m);
});
const BLUE=new THREE.Color('#2f7dff'),RED=new THREE.Color('#ee3a32'),WHITE=new THREE.Color('#ffffff');
const _e=new THREE.Euler(0,0,0,'YXZ'),_e2=new THREE.Euler(),_q=new THREE.Quaternion(),_p=new THREE.Vector3(),_s=new THREE.Vector3(1,1,1),_one=new THREE.Vector3(1,1,1);
const _mb=new THREE.Matrix4(),_ml=new THREE.Matrix4(),_mo=new THREE.Matrix4();
let manN=0;
function part(k,x,y,z,rx,rz){
  if(rx===0&&rz===0){_q.set(0,0,0,1);}
  else{_e2.set(rx,0,rz);_q.setFromEuler(_e2);}
  _p.set(x,y,z);_ml.compose(_p,_q,_one);_mo.multiplyMatrices(_mb,_ml);partMeshes[k].setMatrixAt(manN,_mo);
}
// mode: 0 run, 1 idle, 2 cheer, 3 tumble, 4 tower-hold, 5 fight
function drawMan(x,y,z,ry,ph,mode,sc,col,tx,tz){
  if(manN>=MAXI||sc<=.01)return;
  let bob=0,leg=0,arm=0,armZ=.16;
  if(mode===0){const s=Math.sin(ph);leg=s*.95;arm=s*.95;bob=Math.abs(Math.cos(ph))*.045;}
  else if(mode===1){arm=Math.sin(ph)*.12;bob=Math.sin(ph*2)*.008;armZ=.24;}
  else if(mode===2){arm=Math.sin(ph*1.6)*.18;armZ=2.52+Math.sin(ph*2.2)*.22;leg=Math.sin(ph*1.2)*.08;}
  else if(mode===3){leg=Math.sin(ph*1.7)*1.2;arm=Math.cos(ph*1.3)*1.4;armZ=1.3;}
  else if(mode===4){armZ=1.45;leg=Math.sin(ph)*.12;}
  else if(mode===5){const s=Math.sin(ph*1.6);leg=s*.6;arm=-1.2+s*.9;armZ=.3;bob=Math.abs(s)*.05;}
  _e.set(tx||0,ry,tz||0);_q.setFromEuler(_e);_p.set(x,y+bob*sc,z);_s.set(sc,sc,sc);_mb.compose(_p,_q,_s);
  part(0,0,.74,0,0,0);part(1,0,.455,0,0,0);
  part(2,-.052,.3,0,leg,0);part(3,.052,.3,0,-leg,0);
  part(4,-.105,.585,0,-arm,-armZ);part(5,.105,.585,0,arm,armZ);
  for(let k=0;k<6;k++)partMeshes[k].setColorAt(manN,col);
  manN++;
}
function flushMen(){
  for(let i=0;i<6;i++){
    const m=partMeshes[i];
    m.count=manN;
    m.instanceMatrix.needsUpdate=true;
    if(m.instanceColor)m.instanceColor.needsUpdate=true;
  }
}

/* ================= SPLATS + PARTICLES ================= */
function makeSplatTex(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  g.fillStyle='#ffffff';
  
  const cx=128,cy=128;
  // Solid continuous bold cartoon paint splatter pool (Stack Fall style)
  g.beginPath();
  const N=18;
  for(let i=0;i<N;i++){
    const ang=i*(Math.PI*2/N);
    const r=(i%2===0)?(64+(i%4)*20):(34+(i%3)*10);
    const x=cx+Math.cos(ang)*r,y=cy+Math.sin(ang)*r;
    if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
  }
  g.closePath();
  g.fill();
  
  // Outer bold connected splash horns
  const horns=[
    {a:0.35,d:100,r:16},{a:1.25,d:96,r:14},{a:2.15,d:104,r:18},
    {a:3.10,d:98,r:15},{a:4.15,d:102,r:17},{a:5.20,d:95,r:15}
  ];
  for(const h of horns){
    g.beginPath();
    g.arc(cx+Math.cos(h.a)*h.d,cy+Math.sin(h.a)*h.d,h.r,0,Math.PI*2);
    g.fill();
    g.beginPath();
    g.arc(cx+Math.cos(h.a)*(h.d*0.75),cy+Math.sin(h.a)*(h.d*0.75),h.r*0.75,0,Math.PI*2);
    g.fill();
  }
  return canvasTex(c);
}
const splatTex=makeSplatTex();
const SPL=600;
const splatGeo=new THREE.PlaneGeometry(1.2,1.2);splatGeo.rotateX(-Math.PI/2);
const splatMat=new THREE.MeshBasicMaterial({map:splatTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const splatMesh=new THREE.InstancedMesh(splatGeo,splatMat,SPL);
splatMesh.frustumCulled=false;splatMesh.receiveShadow=false;splatMesh.setColorAt(0,WHITE);splatMesh.count=0;scene.add(splatMesh);
let splatIdx=0;
const _m4=new THREE.Matrix4();
function addSplat(x,y,z,col){
  const s=.8+Math.random()*.45;
  _e2.set(0,Math.random()*6.28,0);
  _q.setFromEuler(_e2);
  _p.set(x,y+.008+(splatIdx%40)*.0003,z);
  _s.set(s,1,s*(.85+Math.random()*.3));
  _m4.compose(_p,_q,_s);
  const i=splatIdx%SPL;
  splatMesh.setMatrixAt(i,_m4);
  splatMesh.setColorAt(i,col);
  splatIdx++;
  splatMesh.count=Math.min(SPL,splatIdx);
  splatMesh.instanceMatrix.needsUpdate=true;
  if(splatMesh.instanceColor)splatMesh.instanceColor.needsUpdate=true;
}
function clearSplats(){splatIdx=0;splatMesh.count=0;}
const PMAX=600;
const partGeo=new THREE.SphereGeometry(.07,8,6);
const pMesh=new THREE.InstancedMesh(partGeo,new THREE.MeshBasicMaterial({color:0xffffff}),PMAX);
pMesh.frustumCulled=false;pMesh.setColorAt(0,WHITE);pMesh.count=0;scene.add(pMesh);
const particles=[];
function burst(x,y,z,col,n,spd,up){
  let c = WHITE;
  if(col instanceof THREE.Color) c = col;
  else if(typeof col === 'string') c = new THREE.Color(col);
  else if(col) c = col;
  for(let i=0;i<(n||3);i++){
    if(particles.length>=PMAX)particles.shift();
    const a=Math.random()*6.28,s=(spd||3.8)*(.5+Math.random()*.6);
    particles.push({
      x,y,z,
      vx:Math.cos(a)*s,
      vy:(up||3.0)*(.6+Math.random()*.8),
      vz:Math.sin(a)*s,
      life:.25+Math.random()*.2,
      col:c,
      sc:.9+Math.random()*.5
    });
  }
}
function updateParticles(dt){
  let n=0;
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];
    p.life-=dt;
    if(p.life<=0){particles.splice(i,1);continue;}
    p.vy-=16*dt;
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
    if(p.y<p.floor||(p.y<0&&p.floor===undefined)){
      p.y=Math.max(p.y,0);p.vy*=-.2;p.vx*=.4;p.vz*=.4;
    }
  }
  for(const p of particles){
    const s=p.sc*Math.min(1,p.life*4.5);
    _p.set(p.x,p.y,p.z);
    _s.set(s,s,s);
    _m4.compose(_p,_q,_s);
    pMesh.setMatrixAt(n,_m4);
    if(p.col && typeof p.col.toArray === 'function'){
      pMesh.setColorAt(n,p.col);
    } else {
      pMesh.setColorAt(n,WHITE);
    }
    n++;
  }
  const prevPCount=pMesh.count;
  pMesh.count=n;
  if(n>0||prevPCount>0){
    pMesh.instanceMatrix.needsUpdate=true;
    if(pMesh.instanceColor)pMesh.instanceColor.needsUpdate=true;
  }
}

/* ================= CELEBRATION CONFETTI & CANNONS ================= */
const CONF_MAX=800;
const confGeo=new THREE.PlaneGeometry(0.18,0.34);
confGeo.userData.shared=true;
const confMat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false});
const confettiMesh=new THREE.InstancedMesh(confGeo,confMat,CONF_MAX);
confettiMesh.setColorAt(0,new THREE.Color(1,1,1)); // Allocate instanceColor buffer!
confettiMesh.frustumCulled=false;
confettiMesh.count=0;
scene.add(confettiMesh);
const confettiList=[];
const CONF_COLS=[
  new THREE.Color('#ffd21f'), // Gold
  new THREE.Color('#ff2a55'), // Neon Coral Red
  new THREE.Color('#00d2d3'), // Cyan Turquoise
  new THREE.Color('#10ac84'), // Emerald Green
  new THREE.Color('#ff9f43'), // Tangerine Orange
  new THREE.Color('#ff38cd'), // Hot Pink
  new THREE.Color('#5f27cd'), // Electric Violet
  new THREE.Color('#2e86de'), // Royal Blue
  new THREE.Color('#ffffff'), // Sparkle White
  new THREE.Color('#feca57')  // Sunshine Yellow
];

function fireStairCelebration(stepY,stepD){
  tone(523,.10,'triangle',.15,659);
  tone(784,.14,'square',.08,1047,.05);
  shake=0.12;
  const sideX=HALF+0.25;
  const countPerSide=32; // Balanced, elegant confetti stream from each side!
  [-sideX,sideX].forEach(cx=>{
    const dir=cx<0?1:-1;
    for(let i=0;i<countPerSide;i++){
      if(confettiList.length>=CONF_MAX)confettiList.shift();
      const col=CONF_COLS[Math.floor(Math.random()*CONF_COLS.length)];
      const spd=9.5+Math.random()*4.5; // Graceful arc upward and outward
      const angle=(Math.PI*0.42)+(Math.random()-0.5)*0.32;
      const aspect=Math.random()<0.3?2.0:1.3;
      confettiList.push({
        x:cx+(Math.random()-0.5)*0.3,
        y:stepY+0.15,
        z:-stepD+(Math.random()-0.5)*1.2,
        vx:dir*(Math.cos(angle)*spd*0.5+Math.random()*1.2),
        vy:Math.sin(angle)*spd,
        vz:(Math.random()-0.5)*2.8,
        rx:Math.random()*6.28,
        ry:Math.random()*6.28,
        rz:Math.random()*6.28,
        vrx:(Math.random()-0.5)*10,
        vry:(Math.random()-0.5)*12,
        vrz:(Math.random()-0.5)*10,
        sx:0.9+Math.random()*0.4,
        sy:(0.9+Math.random()*0.4)*aspect,
        flutter:Math.random()*6.28,
        flutterSpd:5.5+Math.random()*4.5,
        floorY:Math.max(0,stepY-0.25),
        col,
        life:2.8+Math.random()*1.2
      });
    }
    // Crisp, pleasant gold and white sparkle at popper origin
    burst(cx,stepY+0.3,-stepD,new THREE.Color('#ffffff'),6,2.5,4.0);
    burst(cx,stepY+0.3,-stepD,new THREE.Color('#ffd21f'),8,3.2,4.8);
  });
}
function clearConfetti(){
  confettiList.length=0;
  confettiMesh.count=0;
}
function updateConfetti(dt){
  let n=0;
  for(let i=confettiList.length-1;i>=0;i--){
    const c=confettiList[i];
    c.life-=dt;
    if(c.life<=0){confettiList.splice(i,1);continue;}
    c.vy-=11.5*dt;
    c.vy=Math.max(c.vy,-2.6); // Smooth floating paper aerodynamics
    c.vx*=Math.pow(0.94,dt*60);
    c.vz*=Math.pow(0.94,dt*60);
    c.flutter+=dt*c.flutterSpd;
    c.x+=(c.vx+Math.sin(c.flutter)*1.5)*dt;
    c.y+=c.vy*dt;
    c.z+=(c.vz+Math.cos(c.flutter*0.8)*0.9)*dt;
    if(c.y<c.floorY){
      c.y=c.floorY;
      c.vy=0;
      c.vx*=0.4;
      c.vz*=0.4;
      c.rx=Math.PI/2;
    } else {
      c.rx+=c.vrx*dt;
      c.ry+=c.vry*dt;
      c.rz+=c.vrz*dt;
    }
  }
  for(const c of confettiList){
    _p.set(c.x,c.y,c.z);
    _e2.set(c.rx,c.ry,c.rz);
    _q.setFromEuler(_e2);
    const fade=Math.min(1,c.life*2.2);
    _s.set(c.sx*fade,c.sy*fade,fade);
    _m4.compose(_p,_q,_s);
    confettiMesh.setMatrixAt(n,_m4);
    confettiMesh.setColorAt(n,c.col);
    n++;
  }
  const prevConfCount=confettiMesh.count;
  confettiMesh.count=n;
  if(n>0||prevConfCount>0){
    confettiMesh.instanceMatrix.needsUpdate=true;
    if(confettiMesh.instanceColor)confettiMesh.instanceColor.needsUpdate=true;
  }
}

/* ================= BADGES ================= */
function makeBadge(col,dark){
  const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');
  const tex=canvasTex(c);const mat=new THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true,fog:false});
  const sp=new THREE.Sprite(mat);sp.renderOrder=10;sp.scale.set(1.5,.75,1);scene.add(sp);
  const b={sp,c,g,tex,val:-1,col,dark};setBadge(b,0);return b;
}
function setBadge(b,v){
  if(b.val===v)return;b.val=v;const g=b.g;g.clearRect(0,0,256,128);
  const txt=String(v);g.font='86px '+FONT;const w=Math.max(110,g.measureText(txt).width+56);const x=(256-w)/2;
  g.fillStyle='rgba(0,0,0,.22)';rr(g,x,22,w,92,22);g.fill();
  g.fillStyle=b.col;rr(g,x,14,w,92,22);g.fill();
  g.lineWidth=6;g.strokeStyle='#fff';rr(g,x+3,17,w-6,86,20);g.stroke();
  g.textAlign='center';g.textBaseline='middle';g.lineWidth=10;g.strokeStyle=b.dark;g.strokeText(txt,128,64);g.fillStyle='#fff';g.fillText(txt,128,64);
  b.tex.needsUpdate=true;
}
function removeBadge(b){if(!b)return;scene.remove(b.sp);b.tex.dispose();b.sp.material.dispose();}

function makeBossHPBar(){
  const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
  const tex=canvasTex(c);
  const mat=new THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true,fog:false});
  const sp=new THREE.Sprite(mat);sp.renderOrder=14;sp.scale.set(3.4,.85,1);scene.add(sp);
  const b={sp,c,g,tex,val:-1};
  setBossHPBar(b,1.0);
  return b;
}
function setBossHPBar(b,ratio){
  ratio=clamp(ratio,0,1);
  if(Math.abs(b.val-ratio)<0.003&&b.val!==-1)return;
  b.val=ratio;
  const g=b.g;g.clearRect(0,0,256,64);
  const x=16,y=14,w=224,h=36,r=18;
  // White capsule border
  g.fillStyle='#ffffff';rr(g,x,y,w,h,r);g.fill();
  // Red background for missing health
  const inX=x+4,inY=y+4,inW=w-8,inH=h-8,inR=r-4;
  g.fillStyle='#e8352f';rr(g,inX,inY,inW,inH,inR);g.fill();
  // Green active health fill
  const fillW=Math.max(0,inW*ratio);
  if(fillW>0){
    g.save();
    rr(g,inX,inY,inW,inH,inR);g.clip();
    g.fillStyle='#2ecc71';g.fillRect(inX,inY,fillW,inH);
    g.fillStyle='rgba(255,255,255,.35)';g.fillRect(inX,inY,fillW,inH*.45);
    g.restore();
  }
  b.tex.needsUpdate=true;
}

/* ================= CONSTANTS ================= */
const HALF=5,SPEED=9.2,SP=.23,GA=2.39996323,MAXV=500,EMAXV=200,STEPS=20,SH=.45,SDEP=1.35;
const SX=[],SZ=[];
for(let i=0;i<800;i++){
  const r=SP*Math.sqrt(i+.35);
  const a=i*GA;
  SX.push(Math.cos(a)*r);
  SZ.push(Math.sin(a)*r);
}
const stepMult=k=>+(1+.2*(k+1)).toFixed(1);

/* ================= GAME STATE ================= */
let state='loading',paused=false,time=0,shake=0;
let level=null;
const crowd={d:0,x:0,tx:0,count:1,members:[],R:.3,badge:null,repackDelay:0,slowRegroupTime:0,needsRepack:false};
const debris=[];
let battle=null,tower=null,boss=null,runCoins=0,endTimer=0;

function rng(seed){let a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

/* ================= SHARED MATERIALS ================= */
const M={};
function initMaterials(){
  trackTex=makeTrackTex();checkTex=makeChecker();waterTex=makeWaterTex();
  hazardTex=makeStripe('#ffffff','#e8352f',8);barTex=makeStripe('#ffffff','#e8352f',12);
  M.trackSide=new THREE.MeshStandardMaterial({color:'#9db3cb',roughness:.7});
  M.curb=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.35});
  M.pillar=new THREE.MeshStandardMaterial({color:'#b8c8d9',roughness:.65});
  M.post=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.35});
  M.metal=new THREE.MeshStandardMaterial({color:'#d9dee5',roughness:.22,metalness:.95});
  M.dark=new THREE.MeshStandardMaterial({color:'#3a4352',roughness:.6,metalness:.3});
  M.redP=new THREE.MeshStandardMaterial({color:'#e8352f',roughness:.4});
  M.stripe=new THREE.MeshStandardMaterial({map:barTex,roughness:.35});
  M.hazard=new THREE.MeshStandardMaterial({map:hazardTex,roughness:.4});
  M.gold=new THREE.MeshStandardMaterial({color:'#ffc81e',roughness:.25,metalness:.85,emissive:'#7a4b00',emissiveIntensity:.25});
  M.groove=new THREE.MeshStandardMaterial({color:'#5d6878',roughness:.8});
  M.finish=new THREE.MeshStandardMaterial({map:checkTex,roughness:.6,polygonOffset:true,polygonOffsetFactor:-1});
}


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
initMaterials();
$('loading').classList.add('off');
requestAnimationFrame(frame);
})();