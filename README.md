# Runestead

A cozy wizard life sim: you are the town's mage, helping the residents with rune spells.

![The town square with the mage, a villager and the well](docs/media/town.png)

This is the first scaffold: a town you can walk around as the mage. Design doc: https://claude.ai/artifact/PN9r1RSgLGPNMJTUWhc9RX

## Run it

```sh
npm install
npm run dev        # then open the address it prints
```

Walk with WASD or the arrow keys, pick a spell with 1, 2 or 3 (fireball, water sprinkle, heal) and cast it with Space. On a touch screen, drag on the left half to walk and tap the right half to cast; picking a spell by touch is not in yet. In the dev build the ` key shows what blocks walking.

| Command | What it does |
| --- | --- |
| `npm run dev` | The game with live reload |
| `npm run build` | Type-check, then build `dist/index.html`: the whole game in one file, dev tools on |
| `npm run build:prod` | The same into `dist-prod/`, dev tools off |
| `npm run typecheck` | Type-check the game and the tests |
| `npm test` | The town map, mage rules and spells, run in Node |
| `npm run tiles` | Rebuild the terrain atlases in `assets/tiles/` (needs Python with Pillow) |

## Stack

The same as [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel): TypeScript and plain Canvas 2D with no engine, built by Vite into one self-contained HTML file. Spell VS Steel's desktop (Electron) and Android (Capacitor) builds are not set up here yet.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the systems fit together and where the code lives, with diagrams. Kept current: a change to the structure updates it in the same PR.
- [docs/ASSETS.md](docs/ASSETS.md): what art is in the repo, where it came from and what is still a placeholder.
