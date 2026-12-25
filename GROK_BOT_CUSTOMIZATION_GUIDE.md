# Customizing Mission Control 5S With Your Grok Bot

Welcome aboard! **Mission Control 5S** is designed to be customized directly by **your Grok Bot** — not through a cluttered in-app Settings screen.

## Why Is There No Settings Button?

Following factory **5S discipline** (Sort, Set in Order, Shine, Standardize, Sustain), Mission Control 5S intentionally has **zero Settings buttons, gear icons, or configuration modals** inside the UI.

Instead of hunting through nested menus and checkboxes, you simply tell your Grok Bot what you want changed in plain English. Your Grok Bot edits the clean TypeScript files directly, verifies the build, and restarts your local console cleanly.

---

## Architecture & Exact File Map

Share this file map with your Grok Bot so it knows exactly where every part of the ship lives:

| Area | Primary File(s) | What It Controls |
|---|---|---|
| **Decks & Starter Crew** | `src/contracts/loop1.ts` | The 8 deck definitions, starter crew roster (`MOCK_LOOP1_DATA`), workstation node labels, and `resolveDataMode()` |
| **Bridge Crew, Approvals & Chat** | `src/contracts/loop2.ts`, `src/bridge/useLoop2Data.ts` | Bridge crew seats, approval queue cards, and crew chat drawer behavior |
| **Sensors, Air Quality & Sky** | `src/contracts/loop3.ts`, `src/planetarium/skyProjection.ts`, `src/planetarium/AirQualitySpread.tsx` | Default observer coordinates (`REFERENCE_SKY_OBSERVER`), indoor/outdoor air quality metrics, and Deck 6 planetarium |
| **Engineering Telemetry & Charts** | `src/engineering/useFleetTelemetry.ts`, `src/engineering/FleetTelemetryConsole.tsx`, `src/usage3d/useUsageGraph3D.ts` | Fleet task counts, Plan Usage vs. Local Bonus Fuel charts, and 3D usage column graph |
| **3D Rooms, Bulkheads & Warp Drive** | `src/engine/roomPresets.ts`, `src/engine/starfleetBulkhead3d.ts`, `src/engine/SharedRoomEngine.tsx`, `src/bridge/WarpDriveToggle.tsx` | Room lighting, color palettes, Bridge curved panoramic viewscreen, and Warp Drive star-streak effects |
| **3D Fab Lab / Workshop Planner** | `src/engine/fabLabData.ts`, `src/engine/fabLabBasement3d.ts`, `src/engine/fabLabPlanner.ts` | Workshop dimensions, storage racks, bins, and interactive 3D test-fit planner |
| **Holodeck Showcase Bay** | `src/holodeck/prototypes.ts`, `src/engine/holodeckShowcase3d.ts` | Interactive Deck 8 prototype scenes |
| **Synthesized Audio & Grooves** | `src/audio/AudioBus.ts`, `src/audio/deckAmbientAudio.ts`, `src/audio/discoAudio.ts` | UI click cues, Warp Drive engage/drop-out SFX, ambient deck hum, and built-in Web Audio disco grooves |
| **Shell, Navigation & Live Refresh** | `src/shell/DeckShell.tsx`, `src/shell/useLiveBackgroundRefresh.ts`, `src/shell/useLoop1Data.ts` | Deck jumper, HUD layout, and 12-second background refresh when Live API mode is enabled |
| **Branding & Metadata** | `src/app/layout.tsx`, `public/brand/`, `public/favicon.ico` | Page title, Open Graph banner, emblem, and favicon |
| **Environment & Mode Switch** | `.env.example` -> `.env.local` | `PORT=3081` and `NEXT_PUBLIC_MC5S_LIVE_API=false|true` |

---

## Drop-In Prompts for Your Grok Bot

Copy and paste any of the prompts below into your Grok Bot chat. Each prompt ends with the standing checklist instruction so your bot always tells you clearly if anything is needed on your end.

### 1. First-Time Personal Setup (Crew, Names & Projects)

```text
I just downloaded Mission Control 5S (MIT open-source) into <PATH_TO_YOUR_FOLDER>.
Read GROK_BOT_CUSTOMIZATION_GUIDE.md and inspect src/contracts/loop1.ts and src/contracts/loop2.ts.
Customize the starter crew roster, deck subtitles, and active project cards to match my real AI agents and projects:
- Crew: <LIST YOUR AGENTS AND ROLES>
- Projects: <LIST YOUR ACTIVE PROJECTS>
- Workstations: <LIST YOUR COMPUTERS OR NODES>
Keep the zero-Settings-button 5S layout intact, run typecheck + lint + build to verify zero errors, and leave my existing port untouched if I already have something on 3081.
Now give me a full step-by-step checklist of everything I need to do on my end to make this happen.
```

### 2. Customize Deck 6 Sky Coordinates & Local Sensors

```text
In my Mission Control 5S folder (<PATH_TO_YOUR_FOLDER>), update Deck 6 (Environmental & Comms) in src/planetarium/skyProjection.ts and src/shell/DeckShell.tsx to use my approximate region coordinates (<LAT>, <LON>, <TIMEZONE>, label "<YOUR REGION SKY>").
Keep my exact home address out of the code. If I want to connect a live air-quality or weather API later, show me the cleanest local-only endpoint setup in .env.local.
Now give me a full step-by-step checklist of everything I need to do on my end to make this happen.
```

### 3. Wire Up Live Fleet Telemetry (Live API Mode)

```text
In my Mission Control 5S folder (<PATH_TO_YOUR_FOLDER>), I want to switch from Standalone Demo Mode to Live API Mode (NEXT_PUBLIC_MC5S_LIVE_API=true).
Inspect src/shell/useLoop1Data.ts, src/bridge/useLoop2Data.ts, and src/engineering/useFleetTelemetry.ts, and create lightweight local Next.js API routes under src/app/api/ that read my own local agent status log without exposing any secrets or external credentials.
Keep the 12-second background refresh working smoothly and verify with typecheck + build.
Now give me a full step-by-step checklist of everything I need to do on my end to make this happen.
```

### 4. Customize Ship Theme, Lighting & Audio

```text
In my Mission Control 5S folder (<PATH_TO_YOUR_FOLDER>), adjust the Bridge and deck color accents in src/engine/roomPresets.ts and src/engine/starfleetBulkhead3d.ts to match my preferred palette (<DESCRIBE YOUR COLORS/MOOD>), and tune the audio volume defaults in src/audio/AudioBus.ts.
Do not add any Settings buttons or redundant camera buttons. Verify with npm run typecheck && npm run build.
Now give me a full step-by-step checklist of everything I need to do on my end to make this happen.
```

---

## Safe Rebuild & Verification Checklist (For Your Grok Bot)

Whenever your Grok Bot makes changes to the source code, have it run these exact checks before restarting your local console:

1. **Type Check:**
   ```bash
   npm run typecheck
   ```
2. **Lint Check:**
   ```bash
   npm run lint
   ```
3. **Production Build:**
   ```bash
   npm run build
   ```
4. **Restart & Smoke Test:**
   - Start with `npm run start` (or `npm run dev` while iterating).
   - Confirm HTTP `200` on `http://localhost:3081/` and all 8 deck routes:
     - `/deck/bridge`
     - `/deck/ready-room`
     - `/deck/engineering`
     - `/deck/crew-computer`
     - `/deck/tactical`
     - `/deck/env-comms`
     - `/deck/specialty-bays`
     - `/deck/holodeck`

> **Portable Zip Users:** The pre-built portable Windows `.zip` runs immediately without source edits. If you want your Grok Bot to customize the source code and rebuild, clone or download the full MIT source repository from `https://github.com/dyslexicdragon/mission-control-5s`.
