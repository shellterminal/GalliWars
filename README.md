# Galli

`Galli` is a browser-based dark fantasy prototype for an isometric dungeon crawler. The project is a static HTML/CSS/JS app served by nginx, with combat, cutscenes, hero selection, and boss encounters rendered on canvas.

The public GitHub Pages target for this repository is [https://shellterminal.github.io/GalliWars/](https://shellterminal.github.io/GalliWars/).

## Current Prototype

- Three playable classes:
  - `Vanguard Soldier`: melee class with `Blade Arc` and `Cyclone Cleave`
  - `Ranger Soldier`: ranged class with `Arrow Shot` and `Storm Volley`
  - `Moon Mage`: caster class with `Static Shock` and `Skyfall Strike`
- Isometric arena combat plus side-view boss and cutscene presentation
- Keyboard and touch controls
- Runtime music, voice, and effects loaded from `assets/audio/`
- Docker and Docker Compose setup for local and Portainer deployment

## Repo Layout

- `index.html`, `style.css`, and `main.js`: app entrypoints
- `assets/game`: runtime-ready sprites, cut-ins, and enemy sheets
- `assets/audio`: music, voice, and SFX used by the demo
- `assets/rpg-pack`: retained source/reference pack files that are not part of the runtime path
- `tmp/`: local scratch exports and review renders; excluded from git

## Run In Docker Dev Mode

Use the dev compose file for live frontend edits without rebuilding on each change:

```bash
cd /mnt/e/codex/Galli
docker compose -f docker-compose.dev.yml up -d
```

Then open [http://localhost:8080](http://localhost:8080).

In dev mode, `index.html`, `style.css`, `main.js`, `assets/`, and `nginx/default.conf` are bind-mounted into the container, so a hard refresh is usually enough after edits.

If you change nginx config, restart the dev container:

```bash
docker compose -f docker-compose.dev.yml restart
```

## Run With Docker Compose

From the repository root:

```bash
docker compose up --build -d
```

The app is available on `http://localhost:8080` by default.

To change the exposed port:

```bash
APP_PORT=8095 docker compose up --build -d
```

To stop the stack:

```bash
docker compose down
```

Both production and dev containers expose the nginx health endpoint at `http://127.0.0.1/healthz`.

## Run Outside Docker

For a quick local preview:

```bash
cd /mnt/e/codex/Galli
python3 -m http.server 4173
```

Then open [http://localhost:4173](http://localhost:4173).

Sound and music begin after the first user interaction because browsers block autoplay.

## Controls

- `WASD` or arrow keys: move
- `Space`: jump
- `F` or left click: basic attack
- `E`: special
- `Esc`: restart the current run

## Portainer Notes

- Use `docker-compose.yml` as the stack file.
- Set `APP_PORT` if you want a different external port.
- Portainer can build directly from this folder or a GitHub repository because the compose file includes a local `build` section.

## Maintenance

Run `node scripts/audit-assets.mjs` to get a reusable summary of runtime-referenced assets versus retained source/reference material.

Run `node scripts/build-pages.mjs` to generate the minimal `dist/` directory used by the GitHub Pages workflow.

## GitHub Pages

This repository includes [.github/workflows/pages.yml](.github/workflows/pages.yml) for static deployment through GitHub Actions.

The workflow:

- builds a minimal `dist/` directory from `index.html`, `style.css`, `main.js`, and the runtime asset paths referenced by those files
- uploads `dist/` as the Pages artifact
- deploys the artifact to the repository's GitHub Pages site

In the repository settings, set Pages to use `GitHub Actions` as the publishing source.
