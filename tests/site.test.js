/**
 * Tests du site généré : pages présentes, liens internes résolus,
 * sitemap complet, aucune ressource manquante.
 *
 * Ce test s'exécute après `npm run build:pages` (il vérifie les fichiers
 * produits à la racine du dépôt).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const PAGES = [
  'index.html',
  'recherche-adresse.html',
  'recherche-etablissement.html',
  'etablissement.html',
  'favoris.html',
  'a-propos.html',
  'remerciements.html',
  'mentions-legales.html',
  'confidentialite.html',
  'contact.html',
  '404.html',
];

test('toutes les pages du site sont générées', async () => {
  for (const page of PAGES) {
    await access(join(ROOT, page)); // échoue si absent
  }
});

test('chaque page a un titre unique et une meta description', async () => {
  const titles = new Set();
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    assert.ok(title, `titre manquant dans ${page}`);
    titles.add(title);
    assert.ok(html.includes('name="description"'), `meta description manquante dans ${page}`);
    assert.ok(html.includes('lang="fr"'), `lang="fr" manquant dans ${page}`);
    assert.ok(html.includes('rel="canonical"'), `canonical manquant dans ${page}`);
  }
  assert.equal(titles.size, PAGES.length, 'les titres doivent être uniques');
});

test('tous les liens et ressources internes résolvent vers un fichier existant', async () => {
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    const refs = [...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
      if (/^(https?:|mailto:|data:|\/\/)/.test(ref)) continue; // externes
      const path = ref.split('?')[0].split('#')[0];
      if (!path) continue;
      await access(join(ROOT, path)); // échoue si le fichier n'existe pas
    }
  }
});

test('le sitemap liste toutes les pages indexables', async () => {
  const sitemap = await readFile(join(ROOT, 'sitemap.xml'), 'utf8');
  const indexed = PAGES.filter((p) => p !== '404.html');
  for (const page of indexed) {
    // l'accueil est listé par son URL canonique sans nom de fichier
    if (page === 'index.html') {
      assert.match(sitemap, /<loc>[^<]*\/<\/loc>/);
    } else {
      assert.ok(sitemap.includes(page), `${page} absent du sitemap`);
    }
  }
  assert.ok(!sitemap.includes('404.html'), 'la 404 ne doit pas être dans le sitemap');
});

test('robots.txt autorise l\'indexation et cite le sitemap', async () => {
  const robots = await readFile(join(ROOT, 'robots.txt'), 'utf8');
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Sitemap:/);
});

test('les pages adressent les exigences légales du cahier des charges', async () => {
  const mentions = await readFile(join(ROOT, 'mentions-legales.html'), 'utf8');
  assert.match(mentions, /restant à renseigner/); // pas d'identité juridique inventée
  const privacy = await readFile(join(ROOT, 'confidentialite.html'), 'utf8');
  assert.match(privacy, /localStorage|stockage local/i);
  assert.match(privacy, /CNIL/);
  const contact = await readFile(join(ROOT, 'contact.html'), 'utf8');
  assert.ok(!/<form/.test(contact), 'aucun faux formulaire d\'envoi ne doit être présent');
  const remerciements = await readFile(join(ROOT, 'remerciements.html'), 'utf8');
  assert.match(remerciements, /louxos-corporation\.netlify\.app/);
  assert.match(remerciements, /Ministère de l’Éducation nationale/);
});

test('le pied de page est présent sur chaque page avec les liens clés', async () => {
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    assert.ok(html.includes('mentions-legales.html'), `${page} : lien mentions légales manquant`);
    assert.ok(html.includes('confidentialite.html'), `${page} : lien confidentialité manquant`);
    assert.ok(html.includes('contact.html'), `${page} : lien contact manquant`);
  }
});

test('les corrections éditoriales tiennent : LouxosCorporation et remerciements', async () => {
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    assert.ok(!html.includes('LuxosCorporation'), `${page} : faute « LuxosCorporation »`);
    assert.ok(!html.includes('remediements.html'), `${page} : lien remediements.html résiduel`);
  }
  await access(join(ROOT, 'remerciements.html'));
});

test('le logo tricolore français est utilisé sur toutes les pages', async () => {
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    assert.ok(html.includes('logo-tricolore'), `${page} : logo tricolore manquant`);
  }
});

test('la version affichée est cohérente partout (package.json ↔ config.js ↔ pages)', async () => {
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'version SemVer requise');
  const config = await readFile(join(ROOT, 'assets/js/config.js'), 'utf8');
  assert.ok(config.includes(`version: '${pkg.version}'`),
    `config.js doit déclarer SITE.version = ${pkg.version}`);
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    assert.ok(html.includes(`data-app-version>${pkg.version}</span>`),
      `${page} : le fallback de version doit être ${pkg.version}`);
  }
  // le tag de la version publiée, s'il existe, doit correspondre
  await access(join(ROOT, 'docs/releases/CHANGELOG.md'));
  const changelog = await readFile(join(ROOT, 'docs/releases/CHANGELOG.md'), 'utf8');
  assert.ok(changelog.includes(`## [${pkg.version}]`),
    `changelog : entrée ${pkg.version} manquante`);
});

test('les pages avec carte chargent la feuille de style Leaflet (bug de tuiles dispersées)', async () => {
  for (const page of ['recherche-adresse.html', 'recherche-etablissement.html', 'etablissement.html']) {
    const html = await readFile(join(ROOT, page), 'utf8');
    assert.ok(html.includes('assets/vendor/leaflet/leaflet.css'),
      `${page} : leaflet.css manquant — sans lui, les tuiles sont dispersées`);
  }
  const css = await readFile(join(ROOT, 'assets/css/style.css'), 'utf8');
  assert.ok(css.includes('.leaflet-container img'),
    'garde CSS anti-rétrécissement des tuiles requise dans style.css');
});

test("l'accueil se présente comme un service indépendant, pas comme un site de l'État", async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  assert.ok(!html.includes('Service français et gratuit'),
    'formulation « Service français » ambiguë à éviter');
  assert.ok(html.includes('indépendant') && html.includes('ni un site de l’État'),
    "mention explicite d'indépendance requise sur l'accueil");
});

test("les animations d'entrée respectent prefers-reduced-motion", async () => {
  const css = await readFile(join(ROOT, 'assets/css/style.css'), 'utf8');
  assert.ok(css.includes('@keyframes rise'), 'animation rise requise dans style.css');
  assert.ok(css.includes('prefers-reduced-motion'), 'garde d\'accessibilité requise');
  const index = await readFile(join(ROOT, 'index.html'), 'utf8');
  assert.ok(index.includes('hero__title rise'), "le titre d'accueil doit s'animer à l'ouverture");
});

test('les cartes basculent automatiquement : OpenStreetMap → OSM France → Esri', async () => {
  const map = await readFile(join(ROOT, 'assets/js/map.js'), 'utf8');
  assert.ok(map.includes('tile.openstreetmap.org'), 'fond OpenStreetMap standard requis');
  assert.ok(map.includes('tile.openstreetmap.fr'), 'repli OpenStreetMap France requis');
  assert.ok(map.includes('server.arcgisonline.com'), 'repli Esri sans clé API requis');
  assert.ok(!map.includes('cartocdn.com'), 'aucun fournisseur perçu comme demandant un compte');
  assert.ok(map.includes('tileerror') && map.includes('tileload'), 'gestion des erreurs de tuiles requise');
  assert.ok(map.includes('TILE_ERROR_THRESHOLD'), 'seuil de bascule automatique requis');
});

test('les popups de carte proposent un lien vers la fiche', async () => {
  const map = await readFile(join(ROOT, 'assets/js/map.js'), 'utf8');
  assert.ok(map.includes('popup__link'), 'popupContent doit générer un lien de fiche');
  const page = await readFile(join(ROOT, 'assets/js/page-adresse.js'), 'utf8');
  assert.ok(page.includes('etablissement.html?uai='), 'les marqueurs doivent lier la fiche');
});

test('la révélation au défilement est câblée et accessible', async () => {
  const module = await readFile(join(ROOT, 'assets/js/scroll-reveal.js'), 'utf8');
  assert.ok(module.includes('IntersectionObserver'), 'IntersectionObserver requis');
  assert.ok(module.includes('prefers-reduced-motion'), 'garde prefers-reduced-motion requise');
  const app = await readFile(join(ROOT, 'assets/js/app.js'), 'utf8');
  assert.ok(app.includes('initScrollReveal'), 'app.js doit démarrer la révélation');
  const css = await readFile(join(ROOT, 'assets/css/style.css'), 'utf8');
  assert.ok(css.includes('.reveal-ready .reveal'), 'états CSS de révélation requis');
  assert.ok(css.includes('.reveal-ready .reveal.is-visible'), 'état visible requis');
});

test('aucune API payante ou à clé n\'est référencée dans le site', async () => {
  for (const page of PAGES) {
    const html = await readFile(join(ROOT, page), 'utf8');
    assert.ok(!/google\.com\/maps|maps\.googleapis\.com|api\.mapbox| HERE |here\.com|tomtom/i.test(html),
      `${page} référence un service cartographique payant`);
  }
});
