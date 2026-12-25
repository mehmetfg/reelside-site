// Shrinks the app's own pictures for the web stage: node tools/pack_images.mjs <spindle repo>
import { copyFile } from 'node:fs/promises'
import sharp from 'sharp'
const app = process.argv[2], art = `${app}/Spindle/Art.xcassets`, shots = `${app}/docs/store/shots/duo/en-US`, out = 'stage'
const save = (from, to, width, quality) => sharp(from).resize({ width, withoutEnlargement: true }).webp({ quality }).toFile(`${out}/${to}.webp`)
await Promise.all([
  ...['body', 'door', 'deck'].map((n) => save(`${app}/Spindle/Resources/Fold/ao-${n}.png`, `ao-${n}`, 1024, 80)),
  save(`${art}/desk.imageset/desk.jpg`, 'wood', 1024, 78),
  ...['red', 'blue', 'yellow', 'white', 'clear', 'black', 'chrome', 'metal'].map((t) => save(`${art}/tape-${t}.imageset/tape-${t}.png`, `tape-${t}`, 800, 80)),
  // the two inner pages of the open iPhone Duo, cut from the store pictures
  sharp(`${shots}/2.png`).extract({ left: 372, top: 510, width: 1054, height: 1480 }).resize(720).webp({ quality: 82 }).toFile(`${out}/page-rack.webp`),
  sharp(`${shots}/3.png`).extract({ left: 264, top: 584, width: 1480, height: 1052 }).resize(1024).webp({ quality: 82 }).toFile(`${out}/page-covers.webp`),
])
const fonts = 'node_modules/@fontsource'
await Promise.all([
  copyFile(`${fonts}-variable/fraunces/files/fraunces-latin-full-normal.woff2`, `${out}/fraunces.woff2`),
  copyFile(`${fonts}-variable/public-sans/files/public-sans-latin-wght-normal.woff2`, `${out}/public-sans.woff2`),
  copyFile(`${fonts}/caveat/files/caveat-latin-700-normal.woff2`, `${out}/caveat.woff2`),
  copyFile(`${fonts}/caveat/files/caveat-latin-ext-700-normal.woff2`, `${out}/caveat-ext.woff2`),
])
