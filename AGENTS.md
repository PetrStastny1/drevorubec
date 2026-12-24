# Timber Trap (repo drevorubec, working names Dřevorubec, Timber Trail)

Use the user's development rules. Standalone TypeScript + Vite + three.js HTML5 runner for Poki and CrazyGames, no backend, accounts or database. A lumberjack runs a walkway high above the ground: tap to chop logs (four chop moves in turn), swipe up to jump gaps, swipe sideways to dodge woodpiles, swipe down to slide under branches, and learn the traps (rotten planks, a falling tree, honey bait, an iron log, a hive across the path, a pile that spills a log into your lane, a lure coin before a gap; from level 8 low branches, from 12 a swinging log, from 16 a branch that drops). Every level has its own look: eight places (pines, autumn, winter, gorge, swamp, night, canyon, blossom) at three times of day (`src/game/render3d/themes.ts`). Every level also has its own track (boardwalk, rope bridge, log road, stone causeway, forest railway, the top of a fallen giant trunk; `trackFor` in themes.ts). Coins over every obstacle buy upgrades and shirts in the shop; 1–3 stars per level, a daily gift (`src/game/logic/rewards.ts`), rewarded ads for a second chance and doubled coins. 100 levels: 6 handmade, 94 generated and proven by the bot. After level 100 the endless walkway (`endless()` in levels.ts): legs of 500 m, each a new place, every trap packed tight, 7 m/s up to 11 m/s by 3 km, best distance saved. Rebuilt from the Unity prototype on 22 Dec 2026 (Unity web build was 24 MB and slow to load).

## Structure

- `src/game/logic/`: pure deterministic rules at 60 Hz: levels, coins and generator (`levels.ts`), the run with gear (`run.ts`), the bot (`bot.ts`), the shop (`shop.ts`: axe, helmet, boots). No DOM, no `Date.now()`, no `Math.random()`, no storage.
- `src/game/render3d/`: three.js walkway, forest, obstacles (`world.ts`), the hero (`lumberjack.ts`: the Meshy lumberjack (rigged, 20 Mixamo-style clips, upper body chops over running legs; shirt, trousers and boots recoloured in the shader; Meshy axes and helmets hung on his bones; the Copper and Forge sets are the same models in their own finish), `hero.ts` (the earlier faceted hero; its `Man` interface is the contract), `kit.ts`: the Meshy trees, plants, rocks, woodpile and hive, painted canvas textures (`textures.ts`). Reads the run, never changes it.
- `src/game/feedback/sound.ts`: synthesised Web Audio. `src/game/storage/save.ts`: versioned save.
- `src/app/main.ts`: loop, input, DOM screens and HUD. `src/ui/icons.ts`: Lucide icons. `src/styles/tokens.css`: the only source of colours, type, spacing and motion.
- `src/platform/`: local, Poki and CrazyGames adapters. SDK calls stay here. `src/platform/types.ts` is a contract.
- `src/i18n/en.json`, `cs.json`: player-facing text. English is the default.
- `tools/models.ts`, `tools/sheet/fbx-*.ts`: the old Quaternius FBX → glb pipeline (no longer used by the game). `tools/capture/`: screenshots (`hero.ts` for the hero's moves).

Generated paths (leave out of review diffs): `package-lock.json`, `dist/`, `src/models/`, `public/models/` (Meshy exports optimised with gltf-transform: webp textures, meshopt; never edit by hand).

Run npm run lint, npm run typecheck, npm test and npm run build before handoff.
