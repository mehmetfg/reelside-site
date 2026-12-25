// npm run build: bundles the stage and writes index.html with its styles and swatches in place.
import { readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { skins } from '../src/skins.js'
import '../src/timeline.js'   // stops the build when a movement runs backwards

await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'stage/stage.js' })
const { code } = await (await import('esbuild')).transform(await readFile('src/page.css', 'utf8'), { loader: 'css', minify: true })
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`
const shells = { red: ['Red', '#c4231c'], blue: ['Blue', '#1f4fb0'], yellow: ['Yellow', '#e8b21c'], white: ['White', '#f2f1ee'], black: ['Black', '#1c1d20'] }
const page = (await readFile('src/index.html', 'utf8'))
  .replace('/*css*/', () => code.trim())
  .replace('/*colours*/', skins.map((s) => `<button data-colour="${s.id}" aria-label="${s.name}" aria-pressed="false" style="--c:${hex(s.door)}"></button>`).join(''))
  .replace('/*shells*/', Object.entries(shells).map(([id, [name, c]]) => `<button data-shell="${id}" aria-label="${name}" aria-pressed="false" style="--c:${c}"></button>`).join(''))
await writeFile('index.html', page)
