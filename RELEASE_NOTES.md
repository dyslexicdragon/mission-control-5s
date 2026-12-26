# Mission Control 5S - v1.0.3 Release Notes

**Release:** `v1.0.3`  
**License:** MIT  
**Publisher:** Dyslexic Dragon (`https://dyslexicdragon.com`)  
**Repository:** `https://github.com/dyslexicdragon/mission-control-5s`

## What's fixed in v1.0.3

- **Port already in use:** before starting, the launcher checks whether port 3081 is already listening. If another app is using it, the launcher stops right away with a clear message instead of waiting 20 seconds and then showing an error.
- **Already running:** if Mission Control 5S is already running and you open the launcher again, it opens your browser to the running copy and exits cleanly instead of trying to start a second server.
- **Early server exit:** if the server stops before it is ready, the launcher reports the exit code and exits instead of calling Wait-Process on a process that already ended.
- **`-NoShortcut` installer switch:** pass `-NoShortcut` to install without creating or overwriting the Desktop and Start Menu shortcuts. Normal installs still create both shortcuts.
- **`-NoBrowser` launcher switch:** pass `-NoBrowser` to start Mission Control 5S without opening the browser.
- **Plain ASCII readme:** `README-PORTABLE.txt` no longer contains a non-ASCII dash, so every launcher, installer, and readme file in the Windows package is plain ASCII.

The app itself is the same clean v1.0.0 build.

---

# Mission Control 5S — v1.0.2 Release Notes

**Release:** `v1.0.2`  
**License:** MIT  
**Publisher:** Dyslexic Dragon (`https://dyslexicdragon.com`)  
**Repository:** `https://github.com/dyslexicdragon/mission-control-5s`

## What's fixed in v1.0.2

- **Reliable zip extraction:** the installer and the portable Node.js download now extract with Windows `tar.exe` first, and only use `Expand-Archive` if `tar.exe` is not present. Windows PowerShell 5.1's `Expand-Archive` could silently drop `app/node_modules/next/dist/server/next.js`.
- **Extraction check:** after unpacking, the installer confirms `app\node_modules\next\dist\server\next.js` is present and stops with an error if it is missing.
- **Portable Node.js is kept on update:** updating an existing install preserves the `node` folder, so portable Node.js does not have to be downloaded again.
- **Browser opens in the foreground:** the launcher starts the server as a child process, waits on the main window until the app responds, then opens the default browser directly.
- **1-click installer stays the same:** Download `Install-Mission-Control-5S.cmd` and double-click it — it automatically downloads the v1.0.2 portable package and sets up Desktop & Start Menu shortcuts.

The app itself is the same clean v1.0.0 build.

---

# Mission Control 5S — v1.0.1 Release Notes

**Release:** `v1.0.1`  
**License:** MIT  
**Publisher:** Dyslexic Dragon (`https://dyslexicdragon.com`)  
**Repository:** `https://github.com/dyslexicdragon/mission-control-5s`

## What's fixed in v1.0.1

- **Windows PowerShell 5.1 launcher crash fixed:** launcher and installer scripts are now 100% plain ASCII, so Windows PowerShell 5.1 no longer misreads them and closes with an error.
- **True 1-click installer:** Download `Install-Mission-Control-5S.cmd` and double-click it — it automatically downloads the v1.0.1 portable package and sets up Desktop & Start Menu shortcuts. You no longer need to download the installer script and the zip separately. Downloading all files together still works.
- **Portable Node.js prompt defaults to Yes:** if Node.js is missing, the launcher asks `Download portable Node.js v22 LTS into this folder now? [Y/n]`. Pressing Enter now downloads it.

The app itself is the same clean v1.0.0 build.

---

# Mission Control 5S — v1.0.0 Release Notes

**Release:** `v1.0.0`  
**License:** MIT  
**Publisher:** Dyslexic Dragon (`https://dyslexicdragon.com`)  
**Repository:** `https://github.com/dyslexicdragon/mission-control-5s`

## Meet Mission Control 5S

**Mission Control 5S** is a free, open-source, standalone 3D command deck for orchestrating your AI agent fleet from a single balanced, clutter-free starship interface. Built on factory 5S discipline — **Sort, Set in Order, Shine, Standardize, Sustain** — every deck has a clear purpose, zero redundant buttons, and live at-a-glance status.

## Highlights in v1.0.0

- **8 Balanced 3D Decks:** Bridge, Ready Room, Engineering, Crew & Computer Core, Tactical Ops, Environmental & Comms (Stellar Cartography), Specialty Bays (3D Fab Lab Planner), and Holodeck Showcase.
- **5S Layout Discipline:** Obscured background cards removed from front walls, deck tags consolidated onto clean side consoles, and zero in-app Settings clutter — your AI assistant configures the ship for you.
- **Intuitive Native 3D Controls:** Click-and-drag orbit, scroll/pinch zoom, and direct scene entry with no redundant camera buttons.
- **Bridge Warp Drive & Synthesized Audio:** Toggle between impulse stars and warp-speed streaks with cinematic warp-engage and drop-out audio, plus built-in Web Audio disco grooves and crisp UI click cues.
- **Live Fleet Telemetry & Sensor Chyron:** 12-second background auto-refresh when connected to a live backend, plain at-a-glance Engineering bar/line charts, Deck 6 bottom Sensor Chyron, and Fab Lab Undo.
- **Holodeck Showcase Bay:** Interactive 3D prototype bay for visual experiments.
- **100% Standalone & Local-First:** Ships with clean starter-crew demo defaults, zero proprietary runtime dependencies, and four easy ways to run (Browser Demo, Portable Windows `.zip`, Guided Installer, or MIT Source).

## Customizing With Your Grok Bot

Mission Control 5S intentionally omits an in-app Settings menu so the interface stays clean and uncluttered. See [GROK_BOT_CUSTOMIZATION_GUIDE.md](./GROK_BOT_CUSTOMIZATION_GUIDE.md) for drop-in prompts and an exact file map that lets your Grok Bot tailor decks, crew rosters, themes, audio, and live telemetry feeds to your setup.

## Try It Free

- **Live Browser Demo:** Explore all 8 decks right in your browser at `https://dyslexicdragon.com`.
- **Portable Windows Package & Guided Installer:** Download the release artifacts and verify them against `SHA256SUMS.txt` on the GitHub Releases page.
- **Build From Source (MIT):** `npm install && npm run dev` and open `http://localhost:3081`.
