import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const dist = resolve(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const common = {
  bundle: true,
  minify: true,
  target: 'chrome120',
  legalComments: 'none',
  treeShaking: true,
  sourcemap: false,
};

await Promise.all([
  build({
    ...common,
    entryPoints: [resolve(root, 'src/background/index.ts')],
    outfile: resolve(dist, 'background.js'),
    format: 'esm',
  }),
  build({
    ...common,
    entryPoints: [resolve(root, 'src/content/index.ts')],
    outfile: resolve(dist, 'content.js'),
    format: 'iife',
  }),
]);

cpSync(resolve(root, 'manifest.json'), resolve(dist, 'manifest.json'));
cpSync(resolve(root, 'icons'), resolve(dist, 'icons'), { recursive: true });

const bgSize = statSync(resolve(dist, 'background.js')).size;
const contentSize = statSync(resolve(dist, 'content.js')).size;
const totalJs = bgSize + contentSize;

console.log(`Built yami -> dist/`);
console.log(`  background.js : ${(bgSize / 1024).toFixed(2)} KB (${bgSize} B)`);
console.log(`  content.js    : ${(contentSize / 1024).toFixed(2)} KB (${contentSize} B)`);
console.log(`  total JS      : ${(totalJs / 1024).toFixed(2)} KB (${totalJs} B)`);

if (totalJs >= 50 * 1024) {
  console.error(`ERROR: Total minified JS (${totalJs} B) exceeds 50KB budget!`);
  process.exit(1);
}
