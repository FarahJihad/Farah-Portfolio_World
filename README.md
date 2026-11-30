# Farah Portfolio World

Farah’s interactive portfolio follows her from her workspace through education, selected work, experience, skills, and contact. MASARI, Fixer.Co, ATC, and PIXI each have a dedicated 3D case study.

The site uses HTML, CSS, JavaScript modules, and the bundled Three.js r174 runtime. The scenes load GLB assets with Meshopt and KTX2 support. DM Sans and Pixelify Sans are served with the site. The runtime has no npm dependencies, audio, or backend.

## Local development

Install Node.js 22 or newer, then run this from the repository root.

```sh
npm ci
npm run dev
```

Open [the local preview](http://127.0.0.1:4242/). The source pages are in `index.html` and `projects/`. Scene modules and runtime assets are in `assets/`. The authoring tools are in `art/`.

## Production

```sh
npm run build
npm run preview -- --port 4243 --base /Farah-Portfolio_World/
```

The build writes `dist/` and checks the homepage, case-study routes, and local HTML asset references. Open [the production preview](http://127.0.0.1:4243/Farah-Portfolio_World/) to test the same URL structure used by GitHub Pages.

To deploy, select GitHub Actions as the Pages source in the new repository. The workflow builds and publishes `dist/` from `main`. Direct project URLs work as static directories, for example `projects/masari/`.

The same `dist/` serves at the Cloudflare Worker root. With Wrangler authenticated to the existing `farah-portfolio-world` Worker, run `npm run build` and `wrangler deploy` from this checkout. The build supplies cache headers for Cloudflare static assets.

## Credits

The [3D asset credits](assets/3d-credits.html) document the third-party assets and licenses. Font licenses are included in `assets/farah/fonts/`. Each credited asset retains its own license.
