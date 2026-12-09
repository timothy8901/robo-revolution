// ============ build: bundle check, and a single-file pack for the Pixel Pigeon arcade ============
// usage:  node tools/build.mjs check      -> bundle in memory, report errors + size
//         node tools/build.mjs pack       -> dist/robo-revolution.html (one self-contained page)
// esbuild is resolved from ESBUILD_PATH, ./node_modules, or a sibling project's node_modules.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
function loadEsbuild() {
  const tries = [process.env.ESBUILD_PATH, path.join(ROOT, 'node_modules/esbuild'), '/Users/tim/Projects/hollow-arena/node_modules/esbuild'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch { /* next */ } }
  throw new Error('esbuild not found — set ESBUILD_PATH or `npm i -D esbuild`');
}
const esbuild = loadEsbuild();

const threeResolver = {
  name: 'vendored-three',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(ROOT, 'vendor/three.module.js') }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(ROOT, 'vendor/jsm', a.path.slice('three/addons/'.length)) }));
  },
};

async function bundle({ minify }) {
  const res = await esbuild.build({
    entryPoints: [path.join(ROOT, 'js/main.js')],
    bundle: true, format: 'iife', minify, write: false, target: 'es2020',
    plugins: [threeResolver], logLevel: 'warning', legalComments: 'none',
  });
  return res.outputFiles[0].text;
}

async function pack() {
  const js = await bundle({ minify: true });
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

  // assets the game fetches at runtime -> base64 map read by mechs.js
  const assets = {};
  const modelDir = path.join(ROOT, 'assets/models');
  for (const f of fs.existsSync(modelDir) ? fs.readdirSync(modelDir) : []) {
    if (f.endsWith('.glb')) assets[`assets/models/${f}`] = fs.readFileSync(path.join(modelDir, f)).toString('base64');
  }
  // images referenced from HTML -> data URIs
  html = html.replace(/src="(assets\/[^"]+\.(jpe?g|png|webp))"/g, (m, p, ext) => {
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
    return `src="data:${mime};base64,${fs.readFileSync(path.join(ROOT, p)).toString('base64')}"`;
  });

  const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
  // replacer FUNCTIONS, never strings: minified code contains `$&`/`$'` which String.replace would expand
  const styleTag = `<style>\n${css}\n</style>`;
  const scriptTags = `<script>window.__PACKED_ASSETS=${safe(JSON.stringify(assets))};</script>\n<script>${safe(js)}</script>`;
  html = html
    .replace('<html lang="en">', () => '<html lang="en" class="packed">')
    .replace(/<link rel="stylesheet" href="css\/style\.css" \/>/, () => styleTag)
    .replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, () => '')
    .replace(/<script type="module" src="js\/main\.js"><\/script>/, () => scriptTags);
  if (/<script[^>]+src="js\/main\.js"/.test(html) || html.includes('type="importmap"')) throw new Error('module script tag was not replaced');

  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  const out = path.join(ROOT, 'dist/robo-revolution.html');
  fs.writeFileSync(out, html);
  const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
  console.log(`packed ${out}\n  total ${mb(Buffer.byteLength(html))}  (js ${mb(js.length)}, assets ${Object.keys(assets).length} files ${mb(JSON.stringify(assets).length)})`);
}

const mode = process.argv[2] || 'check';
if (mode === 'pack') await pack();
else {
  const js = await bundle({ minify: false });
  console.log(`bundle ok — ${(js.length / 1024).toFixed(0)} KB unminified`);
}
