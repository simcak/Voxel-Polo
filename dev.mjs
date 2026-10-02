// Development server: rebuilds src/ on every save and reloads the page by itself.
//   npm run dev  →  http://localhost:5173   (CSS and HTML changes need a manual refresh)
import { context } from 'esbuild';

const PORT = Number(process.env.PORT) || 5173;

const ctx = await context({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  outdir: 'dev',
  sourcemap: true,
  target: 'es2020',
  define: { __MOCKS__: 'true' },  // the development build carries the mocks (CONFIG.server.mocks switches them)
  banner: { js: "new EventSource('/esbuild').addEventListener('change', () => location.reload());" },
  logLevel: 'info',
});
await ctx.watch();
await ctx.serve({ servedir: '.', port: PORT });
console.log(`\n  SKYHOOP dev server → http://localhost:${PORT}\n`);
