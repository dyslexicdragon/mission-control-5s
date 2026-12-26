<p align="center">
  <img src="public/brand/mc5s-og-hero-1200x630.png" alt="Mission Control 5S — 8-Deck 3D Command Console" width="100%" />
</p>

<p align="center">
  <img src="public/brand/mc5s-emblem-512.png" alt="Mission Control 5S Emblem" width="84" />
</p>

<h1 align="center">Mission Control 5S</h1>

<p align="center">
  <strong>Free, open-source, standalone 3D starship command deck for orchestrating your AI agent fleet.</strong><br/>
  Built by <a href="https://dyslexicdragon.com">Dyslexic Dragon</a> &middot; MIT License &middot; <code>v1.0.3</code>
</p>

---

## What Is Mission Control 5S?

**Mission Control 5S** brings factory **5S discipline** (*Sort, Set in Order, Shine, Standardize, Sustain*) to multi-agent AI operations. Instead of scattered browser tabs and noisy dashboards, your entire fleet lives inside an intuitive, clutter-free **8-deck 3D command console** with native orbit/zoom controls, synthesized audio, and zero in-app Settings clutter.

> **Customizing With Your Grok Bot:** Mission Control 5S intentionally has **no Settings button or gear icon**. Customization happens cleanly through your AI assistant. Read the complete [**Grok Bot Customization Guide**](./GROK_BOT_CUSTOMIZATION_GUIDE.md) for the exact file map and drop-in copy-paste prompts.

---

## The 8 Decks

| Deck | Route | Purpose |
|---|---|---|
| **Deck 1 — Bridge** | `/deck/bridge` | Unified curved panoramic viewscreen, forward-facing crew stations, Warp Drive star-streak toggle + SFX, Disco Mode, and live approval queue |
| **Deck 2 — Ready Room** | `/deck/ready-room` | Executive brief, active priorities, and calm command lounge |
| **Deck 3 — Engineering** | `/deck/engineering` | Warp core visualization, plain at-a-glance Fleet Telemetry charts (Plan Usage vs. Bonus Fuel), and 3D usage column graph |
| **Deck 4 — Crew & Computer Core** | `/deck/crew-computer` | Agent roster profiles, voice/routing roles, and computer core status |
| **Deck 5 — Tactical Ops** | `/deck/tactical` | Active task board, queue controls, and operational alerts |
| **Deck 6 — Environmental & Comms** | `/deck/env-comms` | Interactive 3D Stellar Cartography planetarium, starfield projection, air-quality spread, and bottom Sensor Chyron |
| **Deck 7 — Specialty Bays (Fab Lab)** | `/deck/specialty-bays` | Interactive 3D workshop floorplan, storage racks/bins inspector, and furniture/gear test-fit planner with Undo |
| **Deck 8 — Holodeck Showcase** | `/deck/holodeck` | Interactive 3D prototype bay for visual experiments |

---

## 4 Ways to Launch or Install

1. **Live Browser Demo (Zero Install)**  
   Try all 8 decks directly in your browser in Demo Mode at [dyslexicdragon.com](https://dyslexicdragon.com).
2. **Portable Double-Click `.zip` (Windows x64)**  
   Download `mission-control-5s-v1.0.3-portable-win64.zip` from the [latest GitHub Release](https://github.com/dyslexicdragon/mission-control-5s/releases/latest), unzip anywhere, and double-click `Start-Mission-Control-5S.bat`. Auto-opens `http://localhost:3081` and detects Node.js (or guides a clean 1-step install if missing). If Node.js is missing, press Enter to accept the portable Node.js download.
3. **1-Click Guided Installer (Windows x64)**  
   Download `Install-Mission-Control-5S.cmd` and double-click it — it automatically downloads the v1.0.3 portable package and sets up Desktop & Start Menu shortcuts. It installs cleanly into `%LOCALAPPDATA%\MissionControl5S` and includes `Uninstall-Mission-Control-5S.ps1`. Downloading the installer script and zip alongside it still works too.
4. **MIT Source (Windows, macOS, Linux)**  
   Clone the repository and run locally with Node.js 20+:
   ```bash
   git clone https://github.com/dyslexicdragon/mission-control-5s.git
   cd mission-control-5s
   npm install
   npm run dev
   ```
   Then open **`http://localhost:3081`** in your browser.

---

## Note on Unsigned Local Launchers & Windows SmartScreen

Because Mission Control 5S is a free, community-driven MIT release without a paid commercial code-signing certificate, Windows SmartScreen may show a *"Windows protected your PC"* prompt the first time you run `Start-Mission-Control-5S.bat` or `Install-Mission-Control-5S.cmd`.

- All launcher and installer scripts are **100% plain-text** — you can open and inspect every line in Notepad before running.
- Every release artifact is published with an exact SHA-256 hash in **`SHA256SUMS.txt`** so you can verify file integrity locally (`certutil -hashfile <file> SHA256`).
- To proceed in SmartScreen after verifying, click **More info -> Run anyway**, or run directly from source with `npm install && npm run dev`.

---

## Demo Mode vs. Live API Mode

- **Standalone Demo Mode (Default):** Runs out of the box with built-in starter-crew fixtures and sample telemetry — no database or external API required.
- **Live API Mode:** Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_MC5S_LIVE_API=true` (or append `?mode=live` to any deck URL) to poll your own local telemetry endpoints every 12 seconds.

---

## License

Released under the [MIT License](./LICENSE). Copyright (c) 2026 **Dyslexic Dragon**.
