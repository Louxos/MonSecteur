#!/usr/bin/env node
/**
 * MonSecteur — génération des pages statiques.
 *
 * Les pages sont écrites dans src/pages/*.html et assemblées ici avec les
 * partials (en-tête, pied de page, métadonnées). Le résultat est un site
 * 100 % statique, directement publiable sur GitHub Pages.
 *
 *   node scripts/build-pages.mjs
 */

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const SITE_URL = process.env.SITE_URL || 'https://louxos.github.io/MonSecteur';

const NAV_KEYS = ['accueil', 'recherche-adresse', 'recherche-etablissement', 'favoris', 'a-propos'];

/** Extrait un bloc de métadonnées « --- » en tête de fichier. */
function parseFrontMatter(raw) {
  if (!raw.startsWith('---')) return { meta: {}, body: raw };
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return { meta: {}, body: raw };
  const block = raw.slice(3, end);
  const body = raw.slice(end + 4).replace(/^\n/, '');
  const meta = {};
  for (const line of block.split('\n')) {
    const index = line.indexOf(':');
    if (index === -1) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim().replace(/^["']|["']$/g, '');
    if (key) meta[key] = value;
  }
  return { meta, body };
}

async function readPartials() {
  const names = ['head', 'header', 'footer'];
  const partials = {};
  for (const name of names) {
    partials[name] = await readFile(join(SRC, 'partials', `${name}.html`), 'utf8');
  }
  return partials;
}

function applyPlaceholders(template, values) {
  return template.replace(/\{\{([a-zA-Z0-9_:.-]+)\}\}/g, (match, key) => {
    if (key in values) return values[key];
    return match;
  });
}

async function build() {
  const partials = await readPartials();
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  const files = (await readdir(join(SRC, 'pages'))).filter((f) => f.endsWith('.html')).sort();
  const index = [];

  for (const file of files) {
    const raw = await readFile(join(SRC, 'pages', file), 'utf8');
    const { meta, body } = parseFrontMatter(raw);
    const slug = file.replace(/\.html$/, '');
    const canonical = `${SITE_URL}/${slug === 'index' ? '' : file}`;

    let html = body.replace(/\{\{>\s*head\s*\}\}/g, partials.head);
    html = html.replace(/\{\{>\s*header\s*\}\}/g, partials.header);
    html = html.replace(/\{\{>\s*footer\s*\}\}/g, partials.footer);

    // Ouverture du document : les sources commencent au bloc <head>.
    html = `<!DOCTYPE html>\n<html lang="fr">\n<head>\n${html}`;

    // Lien de navigation actif.
    html = html.replace(/\{\{nav_current:([a-z-]+)\}\}/g, (match, key) =>
      meta.nav === key ? ' aria-current="page"' : '',
    );

    html = applyPlaceholders(html, {
      title: meta.title || 'MonSecteur',
      description: meta.description || '',
      canonical,
      origin: `${SITE_URL}/`,
      year: String(new Date().getFullYear()),
      version: pkg.version,
    });

    await writeFile(join(ROOT, file), html, 'utf8');
    index.push({ file, title: meta.title, description: meta.description, nav: meta.nav });
    console.log(`  → ${file}`);
  }

  /* ------------------------------ sitemap ------------------------------ */
  const today = new Date().toISOString().slice(0, 10);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index
  .filter((page) => page.nav !== 'noindex')
  .map(
    (page) => `  <url>
    <loc>${SITE_URL}/${page.file === 'index.html' ? '' : page.file}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.nav === 'accueil' ? 'weekly' : 'monthly'}</changefreq>
    <priority>${page.nav === 'accueil' ? '1.0' : '0.7'}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
  await writeFile(join(ROOT, 'sitemap.xml'), sitemap, 'utf8');
  console.log('  → sitemap.xml');

  /* ------------------------------- robots ------------------------------ */
  const robots = `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;
  await writeFile(join(ROOT, 'robots.txt'), robots, 'utf8');
  console.log('  → robots.txt');

  /* ----------------------------- manifest ------------------------------ */
  const manifest = {
    name: 'MonSecteur',
    short_name: 'MonSecteur',
    description: 'Votre adresse, vos établissements scolaires.',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#faf8f3',
    theme_color: '#0b2545',
    lang: 'fr',
    icons: [
      { src: 'assets/img/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: 'assets/img/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'assets/img/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
  await writeFile(join(ROOT, 'site.webmanifest'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log('  → site.webmanifest');

  console.log(`\n${files.length} page(s) générée(s).`);
}

await mkdir(join(ROOT, 'src', 'pages'), { recursive: true });
await build();
