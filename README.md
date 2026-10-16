# 🏃 Count Masters: Stickman Games

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Three.js](https://img.shields.io/badge/Three.js-v0.149-black.svg)](https://threejs.org/)
[![WebGL](https://img.shields.io/badge/Graphics-WebGL%20Instanced-red.svg)](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio-Procedural-green.svg)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![Zero Build Setup](https://img.shields.io/badge/Setup-Zero%20Build-brightgreen.svg)]()

> Lead your stickman army down 3D elevated tracks, multiply your numbers through math gates, dodge deadly mechanical traps, clash with rival squads, climb multiplier staircases, and defeat towering fortress bosses in **Count Masters: Stickman Games** — built with Three.js instanced rendering and procedural Web Audio.

---

## 🌟 Key Features

### 👥 Crowd Runner & Combat Gameplay
- **Math Multiplier Gates**: Steer left and right through `+`, `−`, `×`, and `÷` gates to grow or protect your stickman crowd.
- **High-Capacity Instanced Crowd**: Renders up to **2,500** animated stickman body-part instances alongside ground splats, 3D debris/spark bursts, and floating crowd/HP badges at smooth framerates.
- **Deadly Track Obstacles**: Avoid spinning spiked bars (`spinner`, `spinner2`), curb-mounted ground buzz saws (`saw`), `roller` hazards, swinging `hammer`s, single/dual `cleaver`s, and pressure-activated `coneTrap`s.
- **Rival Squad Clashes**: Engage enemy stickman formations in 1-for-1 crowd battles with particle explosions and paint splats.
- **Dual Endgame Stages**:
  - **20-Step Multiplier Staircase & Chest**: Build a human pyramid to climb up to `x5.0` bonus steps and pop celebratory confetti cannons.
  - **Boss Battles (Every 3rd Level)**: Charge themed fortresses guarded by 5 distinct boss tiers — **Spiked Raider**, **Nordic Berserker**, **Dark Necrolord**, **Titan Emperor**, and **Infernal Overlord** — complete with bomb attacks (`spawnKingBomb`) and boss HP bars.
- **Adaptive Layout Re-Seeding**: After repeated retries on a level, road traps and gates shift to an alternate deterministic seed.

### 🌍 10 Dynamic 3D Biomes & Weather
Progress through **10 curated track biomes** (rotating every 5 levels up to Level 50, and every 10 levels thereafter), each updating the custom sky shader, track textures, fog gradients, UI accent colors, biome banner, and roadside 3D scenery:
- **Tropical Azure Bay** *(water bridge)* · **Frosted Alpine Snowfield** *(with live 3D snowfall)* · **Primeval Mossy Bayou** · **Lush Forest Meadow** · **Twilight Crystal Cavern** · **Midnight Canyon** · **Volcanic Molten Crust** · **Ancient Golden Desert** · **Golden Autumn Valley** · **Wild Savanna Plains**

### 💰 Upgrades, Audio & Persistence
- **3 Persistent Upgrades** (doubling in cost each level):
  - **START CROWD**: Increases initial stickman count.
  - **GATE BONUS**: Adds bonus value to positive math gates.
  - **INCOME**: Boosts coin rewards by `+15%` per level.
- **Procedural Web Audio & Haptics**: Synthesized pops, gate chimes, coins, staircase steps, thuds, boss/win fanfares, and vibration feedback.
- **Settings & LocalStorage**: Saves progress (`countmasters_data`), sound/vibration toggles, and includes a two-step **Erase Game Progress** confirmation modal.

---

## ⌨️ Controls

| Input | Action |
| :--- | :--- |
| **Mouse / Touch Hold & Drag** | Steer your stickman crowd left and right (also starts from menu) |
| <kbd>A</kbd> / <kbd>D</kbd> or <kbd>←</kbd> / <kbd>→</kbd> | Keyboard steering (left / right) |
| <kbd>Space</kbd> / <kbd>Enter</kbd> | Start run / Continue / Retry / Resume from pause |
| <kbd>P</kbd> / <kbd>Esc</kbd> | Open / Close Settings pause menu (auto-pauses on tab switch) |

---

## 🛠️ Technologies Used

- **Three.js (`v0.149.0`)**: WebGL `InstancedMesh` crowd/splat/particle/confetti rendering, custom GLSL sky dome, PMREM reflections, and `PCFShadowMap` lighting.
- **HTML5 Canvas 2D**: Procedural track, water, checkerboard, gate, and badge texture generation.
- **Vanilla JavaScript, HTML5 & CSS3**: Responsive safe-area HUD, dynamic CSS theme variables, upgrade cards, and `localStorage` persistence.
- **Web Audio API**: Procedural sound synthesis and haptic feedback.

---

## 📁 Project Structure

```text
count-masters/
├── index.html        # HUD, biome banner, upgrade cards, settings & reset confirmation modals
├── style.css         # Dynamic CSS theme variables, fog overlays, responsive cards & panels
├── script.js         # Three.js engine, 10 biomes, instanced crowd, traps, bosses & game loop
├── README.md         # Project documentation
├── LICENSE           # MIT License
└── .gitignore        # Git ignore rules
```

---

## 🚀 Setup & Running Locally

**Count Masters: Stickman Games** uses CDN-hosted Three.js (`jsdelivr`) and requires no build step.

### 1. Clone the repository
```bash
git clone https://github.com/jigarsonani1012/count-masters.git
cd count-masters
```

### 2. Run locally
- **Option A**: Open `index.html` directly in any WebGL-capable browser.
- **Option B**: Serve via a local HTTP server:
  ```bash
  # Using Python
  python -m http.server 8000

  # Using Node.js
  npx serve .
  ```
- Visit `http://localhost:8000` in your browser.

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.
