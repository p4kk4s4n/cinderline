# Cinderline: 80km to Salvation

A 3D first-person **Sunlit Brass & Terracotta Steampunk** survival-extraction railway game built with zero-build native ES6 modules, Three.js r170, spatial Web Audio, and **1–4 player Wi-Fi Co-op**.

Drive an ironclad steam locomotive 80,000 meters across a cinder-choked industrial frontier—stoking the boiler firebox, welding fortifications and Gatling turrets onto your flatbeds, mining valuable ore boulders, raiding houses and bandit outposts, hauling enemy bounties to 10km Garrison Trading Posts, and surviving the 80km Salvation Viaduct drawbridge siege.

---

## Key Features
- **80,000m Procedural Railway & World Streaming:** Continuous track with floating-origin recentering, derelict Victorian frontier towns, trackside lootable houses (*Homestead Cabin*, *Signalman Cottage*, *Prospector Shack*) with interactive **Supply Footlockers**, hostile **Raider Outposts** with **Raider Strongboxes**, abandoned mines, and 6 tiers of mineable ore boulders (**Coal**, **Ironstone**, **Silver**, **Gold**, **Aether-Crystal**, and **Blood-Ruby Geodes**).
- **Interactive Ironclad Locomotive:** Physical Brass Throttle Lever (`REV` to `FULL`), Air-Brake Valve, Steam Whistle, Open Firebox fuel system, live 3D canvas gauges (Velocity, Boiler Fuel, Odometer), animated pistons/wheels, and cowcatcher ramming.
- **Train Welding & 10-Slot Inventory Sack:** Carry and weld **Riveted Iron Plates**, **Barbed Wire**, **Brass/Oil Lanterns**, **Mounted Gatling Turrets**, and haulable **Juggernaut Corpses** directly onto the cab and flatbeds (`R` to weld, `RMB` to rotate).
- **1–4 Player Wi-Fi Co-op & Separate Wallets:** Host on one PC with the built-in zero-dependency Node.js server (`server.mjs`) and let up to 3 teammates on the same Wi-Fi join via browser. Each character keeps their own **separate cash wallet**, sees teammates as 3D steampunk avatars, and can revive downed partners with `[E]`.
- **6 Playable Classes (`localStorage` Progression):**
  - *Unlocked by Default:* **The Plague Doctor**, **The Deep-Shaft Miner**
  - *Unlockable:* **The Ironclad Conductor** (20,000m), **The Bounty Hunter** (\$1,500 bounties), **The Alchemist / Arsonist** (survive a Blood Eclipse Night), **The Clockwork Automaton** (complete an 80km run).
- **10km Clockwork Garrison Outposts & AI Crewmates:** Automated perimeter turrets, physical **Smelter Chute** & Trading Post, Quartermaster, Gunsmith & Weapon Upgrades, and Mercenary Barracks to hire AI **Rifleman Guards** and **Steam Engineers**.
- **PWA Install, Tablet/Mobile Touch Controls & Auto-Updates:** Built-in Service Worker (`sw.js`), `manifest.webmanifest`, Roblox-style tablet/mobile touch controls (left-half dynamic thumbstick with outer-rim auto-sprint, right-half drag camera look, bottom-right Jump + contextual Action cluster, tappable Hotbar & Sack), `version.json` polling, and **Settings & Updates** with an **Install App** button.

---

## Quick Start

### Play Online (GitHub Pages — Solo & Solo + AI Bots)
- Open the deployed GitHub Pages URL directly in any modern browser to play **Solo** or **Solo + AI Bots** (with 2 AI crewmates aboard), install as a PWA via **Settings & Updates → Install App**, and receive automatic updates.

### Local 1–4 Player Wi-Fi Co-op (`npm start`)
1. Run `start.bat` (Windows) or start the zero-dependency Node.js server:
   ```bash
   npm start
   ```
2. Open **`http://localhost:8080/`** in your browser.
3. For **2–4 Player Wi-Fi Co-op**, click **Host Wi-Fi (1–4P)** and share the displayed LAN URL (e.g. `http://192.168.x.x:8080`) with teammates on the same Wi-Fi so they can click **Join Wi-Fi**.

### Controls
| Key | Action |
| :--- | :--- |
| `WASD` / `Shift` / `Space` / `C` | Move, Sprint, Jump, Crouch |
| `LMB` / `RMB` | Attack or Fire / Aim Down Sights (or Rotate Weld 45°) |
| `E` / `Q` | Interact, Throttle Up/Down, Stoke Firebox, Chip Ore, Open Lockbox, Revive |
| `R` | Weld carried item onto Train / Unweld / Manual Reload |
| `F` / `X` / `G` | Quick-Stow to Sack / Stow Carried / Drop Carried |
| `Tab` / `1–5` / `V` / `L` | 10-Slot Sack / Hotbar / Toggle AI Crew Stance / Headlamp |
| `F9` / `Esc` | Playtest Warp & Time Controls / Pause & Settings |

---

## Project Structure
- `server.mjs` — Zero-dependency Node.js HTTP + RFC 6455 WebSocket server (1–4P Wi-Fi Co-op)
- `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `version.json` — App shell, Sunlit Brass UI, PWA & Auto-Update manifest
- `vendor/three.module.min.js` — Local self-contained Three.js r170 ES module
- `src/` — Modular ES6 game engine (`main.js`, `config.js`, `materials.js`, `audio.js`, `classes.js`, `trainPhysics.js`, `items.js`, `worldGen.js`, `playerController.js`, `combat.js`, `enemyAI.js`, `crewAI.js`, `economy.js`, `network.js`, `updater.js`, `ui.js`)
