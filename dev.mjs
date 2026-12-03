// Development server: rebuilds src/ on every save and reloads the page by itself.
//   npm run dev  →  http://localhost:5173              the game (CSS and HTML changes need a manual refresh)
//                   http://localhost:5173/viewer.html  every rider, scooter and ball, to look at while you edit them
import { context } from 'esbuild';

const PORT = Number(process.env.PORT) || 5173;

const ctx = await context({
  entryPoints: { main: 'src/main.js', 'tools/viewer': 'src/tools/viewer.js' },
  bundle: true,
  format: 'esm',
  outdir: 'dev',
  sourcemap: true,
  target: 'es2020',
  banner: { js: "new EventSource('/esbuild').addEventListener('change', () => location.reload());" },
  logLevel: 'info',
});
await ctx.watch();
await ctx.serve({ servedir: '.', port: PORT });
console.log(`\n  Voxel Polo dev server → http://localhost:${PORT}\n`);
