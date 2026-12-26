Mission Control 5S - v1.0.1 Portable Edition (Windows x64)
Publisher: Dyslexic Dragon (https://dyslexicdragon.com)
License: MIT (see LICENSE)

QUICK START
-----------
Download `Install-Mission-Control-5S.cmd` and double-click it — it automatically downloads the v1.0.1 portable package and sets up Desktop & Start Menu shortcuts.

Or run the portable zip directly:
1. Extract this entire .zip archive to any folder.
2. Double-click Start-Mission-Control-5S.bat.
   - If Node.js 20+ is already installed, Mission Control 5S starts immediately
     and opens http://localhost:3081 in your browser.
   - If Node.js is missing, the launcher offers a clean 1-step portable Node.js
     download (no admin rights required) or you can install from https://nodejs.org.
3. Press Ctrl+C in the launcher window whenever you want to stop the console.

NOTE ON WINDOWS SMARTSCREEN
---------------------------
Because this is a free, community-driven MIT release without a commercial
code-signing certificate, Windows SmartScreen may show a warning on first run.
All launcher scripts (.bat / .ps1) are plain text and inspectable in Notepad.
You can verify the download against SHA256SUMS.txt on GitHub Releases, then
click "More info -> Run anyway".

CUSTOMIZING WITH YOUR GROK BOT
------------------------------
Mission Control 5S intentionally has NO in-app Settings button or gear icon.
To customize crew rosters, decks, projects, sky coordinates, themes, audio,
or live telemetry feeds, open the bundled GROK_BOT_CUSTOMIZATION_GUIDE.md file
included right inside this folder and hand it to your Grok Bot!

Note: Because this portable zip contains a pre-built standalone production
bundle, source-level customizations require the full MIT source repository:
https://github.com/dyslexicdragon/mission-control-5s
