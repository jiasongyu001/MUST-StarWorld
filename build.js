import { build, context } from 'esbuild';
import { cp, mkdir, copyFile } from 'node:fs/promises';

const options = {
  entryPoints: ['src/app.js', 'src/launch.js', 'src/style.css'],
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  target: ['chrome90', 'safari15'],
  minify: true,
  legalComments: 'inline',
};
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await cp('licenses', 'dist/licenses', { recursive: true });
await mkdir('dist/assets', { recursive: true });
for (const file of ['cover.webp', 'observatory.glb', 'fields.json']) {
  await copyFile('assets/' + file, 'dist/assets/' + file);
}
if (process.argv.includes('--serve')) {
  const dev = await context(options);
  await dev.rebuild();
  const { port } = await dev.serve({ servedir: 'dist', host: '127.0.0.1' });
  console.log('浏览器打开 http://127.0.0.1:' + port + '/');
} else {
  await build(options);
}
