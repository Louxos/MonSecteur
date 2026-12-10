#!/usr/bin/env node
/**
 * MonSecteur — génération des images matricielles à partir des SVG.
 *
 *   node scripts/build-images.mjs
 *
 * Nécessite sharp ( dépendance de développement ).
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IMG = join(ROOT, 'assets', 'img');

const { default: sharp } = await import('sharp');

const jobs = [
  { source: 'og-image.svg', output: 'og-image.png', width: 1200 },
  { source: 'favicon.svg', output: 'apple-touch-icon.png', width: 180 },
  { source: 'favicon.svg', output: 'icon-192.png', width: 192 },
  { source: 'favicon.svg', output: 'icon-512.png', width: 512 },
];

for (const job of jobs) {
  const svg = await readFile(join(IMG, job.source));
  const buffer = await sharp(svg, { density: 384 })
    .resize(job.width, job.width === 1200 ? 630 : job.width, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  await writeFile(join(IMG, job.output), buffer);
  console.log(`  → assets/img/${job.output}`);
}
