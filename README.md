# One Shot

[Play One Shot](https://pushyanth02.github.io/One-Shot/)

Ace has one bullet. Aim with the mouse, click to fire, press Space or right-click to freeze the world, and click again to turn. Each turn spends a Bend. A bounce is free. Steer the shot back into Ace for a Snap and a full refill. Press R for harmless Recall when you need a fresh start.

Move with WASD, switch cameras with C, restart with T, and pause with Escape. On touchscreens use the stick, drag your aim and release, then use Time Bend and Recall. Pause for a briefing on the current targets.

Clear all targets and bring the bullet home. Bronze rewards completion, silver requires meeting the shot target and gold also requires meeting the Bend target without Recall. Missions 2–4 require a turn, a Snap and a bounce respectively. From mission 7 onward, each mission number selects a reproducible puzzle. Playground has no rewards. Save data lives in this browser. Export it from Settings before changing devices or clearing site data.

## Development

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. The local app and AI Studio preview run at the root without credentials. WebGL 2 is required. The GLB is checked in. Regenerate the original modular rigs with Blender 4.3 using `blender -b -t 2 -P tools/models.py`. Three.js animates the named pivots at runtime. The illustrated menu poster was generated for this game with OpenAI ImageGen. Fonts ship locally via Fontsource.

See AGENTS.md and DESIGN.md for the pinned design workflow. Keep the environment variables below in the terminal, never in a client-side secret file.

## Verification and release

```sh
npm run lint
npm run check
npm run design
npm test
npx playwright install chromium
PAGES=1 npm run build
PAGES=1 npm start
```

In another terminal run `npm run test:browser`. The checks exercise mouse and touch controls at http://127.0.0.1:3000/One-Shot/ with Playwright. Set RECORD=1 for video, SMOKE=1 for the shorter release check, or URL to test another host. Set BROWSER to firefox or webkit after installing their Playwright binaries and libraries. Some Linux Firefox drivers require HEADED=1 under a virtual display for WebGL 2. Screenshots and recordings go in playtest/.

GitHub Pages must use GitHub Actions as its source. The workflow tests changes, builds the static out directory with the project path, then deploys main through the github-pages environment. Root-hosted builds omit PAGES. The server is only for local verification.

Run `node tests/worlds.mjs` against the local Pages export to capture all six worlds. This uses isolated browser profiles and exercises import with test gear.
