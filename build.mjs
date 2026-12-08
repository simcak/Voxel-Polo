// Bundles the game into single HTML files that run without a server.
//   node build.mjs  →  dist/voxel-polo.html   (open by double-click)
//                      dist/artifact.html  (page body only, for hosts that add their own <html>/<head>)
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  legalComments: 'none',
  write: false,
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('styles/game.css', 'utf8');
const html = readFileSync('index.html', 'utf8');
// The favicon goes in as a data URI so the single file needs nothing next to it; its comment (the pixel grid) stays out.
const icon = readFileSync('favicon.svg', 'utf8').replace(/<!--[\s\S]*?-->\n?/g, '');

// Function replacements: the bundle may contain "$&"-style sequences.
const standalone = html
  .replace(/<!-- build:css -->[\s\S]*?<!-- \/build:css -->/, () => `<style>\n${css}</style>`)
  .replace(/<!-- build:icon -->[\s\S]*?<!-- \/build:icon -->/, () => `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}" type="image/svg+xml">`)
  .replace(/<!-- build:js -->[\s\S]*?<!-- \/build:js -->/, () => `<script>\n${js}</script>`);

const head = standalone.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta[^>]*>\s*/g, '');
const body = standalone.match(/<body>([\s\S]*?)<\/body>/)[1];

mkdirSync('dist', { recursive: true });
writeFileSync('dist/voxel-polo.html', standalone);
writeFileSync('dist/artifact.html', `${head.trim()}\n${body.trim()}\n`);
console.log(`dist/voxel-polo.html  ${(standalone.length / 1024).toFixed(0)} KB`);
