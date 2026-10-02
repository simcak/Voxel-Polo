// Bundles the game into single HTML files that run without a server.
//   node build.mjs  →  dist/skyhoop.html   (open by double-click)
//                      dist/artifact.html  (page body only, for hosts that add their own <html>/<head>)
// The mocks (src/net/mock/) stay out: __MOCKS__ is false, so esbuild drops them as dead code.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  legalComments: 'none',
  define: { __MOCKS__: 'false' },
  write: false,
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('styles/game.css', 'utf8');
const html = readFileSync('index.html', 'utf8');

// Function replacements: the bundle may contain "$&"-style sequences.
const standalone = html
  .replace(/<!-- build:css -->[\s\S]*?<!-- \/build:css -->/, () => `<style>\n${css}</style>`)
  .replace(/<!-- build:js -->[\s\S]*?<!-- \/build:js -->/, () => `<script>\n${js}</script>`);

const head = standalone.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta[^>]*>\s*/g, '');
const body = standalone.match(/<body>([\s\S]*?)<\/body>/)[1];

mkdirSync('dist', { recursive: true });
writeFileSync('dist/skyhoop.html', standalone);
writeFileSync('dist/artifact.html', `${head.trim()}\n${body.trim()}\n`);
console.log(`dist/skyhoop.html  ${(standalone.length / 1024).toFixed(0)} KB`);
