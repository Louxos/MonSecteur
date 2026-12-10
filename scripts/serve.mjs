#!/usr/bin/env node
/**
 * MonSecteur — serveur statique de développement.
 *
 *   node scripts/serve.mjs [port]
 *
 * Sert les fichiers du dépôt (les pages sont générées à la racine par
 * `npm run build:pages`). Aucune dépendance, aucune écriture disque.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.map': 'application/json; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    let filePath = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (filePath === '/' || filePath === '') filePath = '/index.html';

    const absolute = join(ROOT, filePath);
    if (!absolute.startsWith(ROOT)) {
      res.writeHead(403).end('Interdit');
      return;
    }

    let info = await stat(absolute).catch(() => null);
    if (info && info.isDirectory()) {
      filePath = join(filePath, 'index.html');
      info = await stat(join(ROOT, filePath)).catch(() => null);
    }
    if (!info) {
      // Page introuvable : on sert la 404 générée.
      const notFound = await readFile(join(ROOT, '404.html'), 'utf8').catch(() => '<h1>404</h1>');
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(notFound);
      return;
    }

    const body = await readFile(absolute);
    res.writeHead(200, {
      'Content-Type': MIME[extname(absolute).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch (error) {
    res.writeHead(500).end(`Erreur serveur : ${error.message}`);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`MonSecteur — serveur de développement sur http://${HOST}:${PORT}`);
});
