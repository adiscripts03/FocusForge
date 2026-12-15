import { build as esbuild } from 'esbuild';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const distDir = resolve(root, 'dist');

async function main() {
  // 1. Build popup.html and dashboard.html with Vite (also copies public/ into dist/)
  execSync('npx vite build', { cwd: root, stdio: 'inherit' });

  if (!existsSync(distDir)) {
    mkdirSync(distDir, { recursive: true });
  }

  // 3. Bundle MV3 background service worker (ESM)
  await esbuild({
    entryPoints: [resolve(root, 'src/background/serviceWorker.ts')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome120',
    minify: true,
    outfile: resolve(distDir, 'background.js'),
  });

  // 4. Bundle MV3 content script (self-contained IIFE for Shadow DOM isolation)
  await esbuild({
    entryPoints: [resolve(root, 'src/content/index.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120',
    minify: true,
    outfile: resolve(distDir, 'content.js'),
  });

  // 5. Ensure manifest.json is copied cleanly
  cpSync(resolve(root, 'public/manifest.json'), resolve(distDir, 'manifest.json'));
  console.log('✓ FocusForge extension built cleanly into dist/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
