# Cinderline: 80km to Salvation

A 3D first-person **Sunlit Brass & Terracotta Steampunk** survival-extraction railway game built with zero-build native ES6 modules, Three.js r170, spatial Web Audio, **100% offline PWA caching**, and **1–4 player Local Wi-Fi Co-op with zero internet required**.

Drive an ironclad steam locomotive 80,000 meters across a cinder-choked industrial frontier—stoking the boiler firebox, welding fortifications and Gatling turrets onto your flatbeds, mining valuable ore boulders, raiding houses and bandit outposts, hauling enemy bounties to 10km Garrison Trading Posts, and surviving the 80km Salvation Viaduct drawbridge siege.

---

## Key Features
- **80,000m Procedural Railway & World Streaming:** Continuous track with floating-origin recentering, derelict Victorian frontier towns, trackside lootable houses (*Homestead Cabin*, *Signalman Cottage*, *Prospector Shack*) with interactive **Supply Footlockers**, hostile **Raider Outposts** with **Raider Strongboxes**, abandoned mines, and 6 tiers of mineable ore boulders (**Coal**, **Ironstone**, **Silver**, **Gold**, **Aether-Crystal**, and **Blood-Ruby Geodes**).
- **Interactive Ironclad Locomotive:** Physical Brass Throttle Lever (`REV` to `FULL`), Air-Brake Valve, Steam Whistle, Open Firebox fuel system, live 3D canvas gauges (Velocity, Boiler Fuel, Odometer), animated pistons/wheels, and cowcatcher ramming.
- **Train Welding & 10-Slot Inventory Sack:** Carry and weld **Riveted Iron Plates**, **Barbed Wire**, **Brass/Oil Lanterns**, **Mounted Gatling Turrets**, and haulable **Juggernaut Corpses** directly onto the cab and flatbeds (`R` to weld, `RMB` to rotate).
- **1–4 Player Local Wi-Fi Co-op (No Internet Required) & Separate Wallets:**
  - **Zero-Server Tablet-to-Tablet Offline Wi-Fi Rooms (WebRTC + QR):** Even with **no internet** and **no local server** (e.g., installed PWA on tablets/phones on an offline Wi-Fi router or hotspot), tap **Host Room (1–4P)** and let up to 3 teammates scan your Seat QR code (with Copy/Paste fallback) and tap **Start Game Together!**
  - **Local Server Mode (`npm start` / `start.bat`):** Host opens a **4-digit Room PIN** and **1-scan QR URL** (`http://<lan-ip>:8080/?room=<PIN>`) over local Wi-Fi.
  - Each player keeps their own **separate cash wallet**, sees teammates as sculpted 3D steampunk avatars, syncs mined ores, opened containers, and train welds, and can revive downed partners with `[E]`. Optionally toggle **Fill empty seats with AI Helper Bots**.
- **6 Playable Classes (`localStorage` Progression):**
  - *Unlocked by Default:* **The Plague Doctor**, **The Deep-Shaft Miner**
  - *Unlockable:* **The Ironclad Conductor** (20,000m), **The Bounty Hunter** (\$1,500 bounties), **The Alchemist / Arsonist** (survive a Blood Eclipse Night), **The Clockwork Automaton** (complete an 80km run).
- **10km Clockwork Garrison Outposts & AI Crewmates:** Automated perimeter turrets, physical **Smelter Chute** & Trading Post, Quartermaster, Gunsmith & Weapon Upgrades, and Mercenary Barracks to hire AI **Rifleman Guards** and **Steam Engineers**.
- **PWA Install, Tablet/Mobile Touch Controls & Auto-Updates:** Built-in Service Worker (`sw.js`), `manifest.webmanifest`, Roblox-style tablet/mobile touch controls (left-half dynamic thumbstick with outer-rim auto-sprint, right-half drag camera look, bottom-right Jump + contextual Action cluster, tappable Hotbar & Sack), `version.json` polling, and **Settings & Updates** with an **Install App** button.

---

## Quick Start

### Play Online or Offline PWA (No Server / Zero Internet Co-op)
1. Open the deployed GitHub Pages URL once in any modern browser and tap **Settings → Install App** (optional) — the Service Worker caches all modules, fonts, Three.js, and offline QR libraries (`OFFLINE READY • CACHED`).
2. **Solo / AI Bots:** Pick a class, optionally tick **Helper AI Bots**, and press **Board the Cinderline**.
3. **Offline Wi-Fi Co-op (1–4P, Zero Internet Needed):**
   - Connect all tablets/phones to the **same Wi-Fi router or hotspot** (internet not required).
   - **Host:** Tap **Host Room (1–4P)** → choose **Seat 2 / Seat 3 / Seat 4** → show the **Step 1 QR Code** (or Copy Code).
   - **Friend:** Tap **Join Room** → **Scan Host QR** (or Paste Code) → show their **Step 2 Reply QR** back to Host → repeat for up to 3 friends → Host taps **Start Game Together!**

### Local Wi-Fi Server Mode (`npm start` — 4-Digit Room PIN)
1. Run `start.bat` (Windows) or start the zero-dependency Node.js server:
   ```bash
   npm start
   ```
2. Open **`http://localhost:8080/`** in your browser.
3. Click **Host Room (1–4P)** to get a **4-Digit Room PIN** and **1-scan QR code** (`http://<your-lan-ip>:8080/?room=<PIN>`) so teammates on the same Wi-Fi can click **Join Room** and enter the PIN!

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
- `server.mjs` — Zero-dependency Node.js HTTP + RFC 6455 WebSocket server (4-digit PIN 1–4P Wi-Fi Co-op)
- `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `version.json` — App shell, Sunlit Brass & Glass UI, Offline PWA & Auto-Update manifest
- `vendor/` — Local self-contained libraries (`three.module.min.js`, `qrcode.min.js`, `jsQR.min.js`)
- `src/` — Modular ES6 game engine (`main.js`, `config.js`, `materials.js`, `audio.js`, `classes.js`, `trainPhysics.js`, `items.js`, `worldGen.js`, `playerController.js`, `combat.js`, `enemyAI.js`, `crewAI.js`, `economy.js`, `network.js`, `offlineRtc.js`, `mobileControls.js`, `updater.js`, `ui.js`)
