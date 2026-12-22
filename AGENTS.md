# Dřevorubec / Timber Trail (repo drevorubec)

Use the user's development rules. Standalone TypeScript + Vite + three.js HTML5 runner for Poki and CrazyGames, no backend, accounts or database. A lumberjack runs a treetop walkway: tap to chop logs, swipe up to jump gaps, swipe sideways to dodge woodpiles, and learn the traps (rotten planks, a falling tree, honey bait, an iron log, a hive across the path). 100 levels: 5 handmade, 95 generated and proven by the bot. Rebuilt from the Unity prototype on 22 Dec 2026 (Unity web build was 24 MB and slow to load).

## Structure

- `src/game/logic/`: pure deterministic rules at 60 Hz: levels and generator (`levels.ts`), the run (`run.ts`), the bot (`bot.ts`). No DOM, no `Date.now()`, no `Math.random()`, no storage.
- `src/game/render3d/`: three.js walkway, forest, obstacles (`world.ts`), the lumberjack (`man.ts`, model `src/models/man.glb` from `npm run models`), painted canvas textures (`textures.ts`). Reads the run, never changes it.
- `src/game/feedback/sound.ts`: synthesised Web Audio. `src/game/storage/save.ts`: versioned save.
- `src/app/main.ts`: loop, input, DOM screens and HUD. `src/ui/icons.ts`: Lucide icons. `src/styles/tokens.css`: the only source of colours, type, spacing and motion.
- `src/platform/`: local, Poki and CrazyGames adapters. SDK calls stay here. `src/platform/types.ts` is a contract.
- `src/i18n/en.json`, `cs.json`: player-facing text. English is the default.
- `tools/models.ts`, `tools/sheet/fbx-*.ts`: Quaternius FBX → `src/models/man.glb`. `tools/capture/shots.ts`: screenshots.

Generated paths (leave out of review diffs): `package-lock.json`, `dist/`, `src/models/`.

Run npm run lint, npm run typecheck, npm test and npm run build before handoff.
