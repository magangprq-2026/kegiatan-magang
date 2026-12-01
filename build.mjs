// Membundel klien Vercel Blob (untuk unggah foto/video) menjadi satu file untuk browser.
import { build } from 'esbuild';
await build({
  entryPoints: ['src/blob-client.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  outfile: 'public/blob-client.js',
});
console.log('blob-client.js dibuat');
