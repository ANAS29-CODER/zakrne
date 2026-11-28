// بناء الإضافة في ملف واحد صغير. الحد الأقصى المتوقع للحزمة المضغوطة ~100KB.
import * as esbuild from 'esbuild';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
  minify: production,
  sourcemap: !production,
  sourcesContent: false,
  metafile: true,
  logLevel: 'info',
};

const SIZE_BUDGET_BYTES = 300 * 1024;

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('[watch] build started');
} else {
  const result = await esbuild.build(options);
  const bytes = Object.values(result.metafile.outputs).reduce((sum, o) => sum + o.bytes, 0);
  console.log(`[build] dist size: ${(bytes / 1024).toFixed(1)} KB`);
  if (production && bytes > SIZE_BUDGET_BYTES) {
    console.error(`[build] تجاوز حجم الحزمة الميزانية (${SIZE_BUDGET_BYTES / 1024} KB)`);
    process.exit(1);
  }
}
