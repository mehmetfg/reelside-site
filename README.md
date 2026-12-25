# reelside-site

The Reelside product page (GitHub Pages, `main`). The machine on the page is the app's own 3D model.

- `src/` page, styles, `timeline.js` (every movement, by scroll position), `main.js` (the stage)
- `npm install && npm run build` writes `index.html` and `stage/stage.js`; both are committed
- Model or pictures changed in the app: `python3 tools/pack_model.py <spindle>/Spindle/Resources/Fold stage` (needs numpy) and `node tools/pack_images.mjs <spindle>`
