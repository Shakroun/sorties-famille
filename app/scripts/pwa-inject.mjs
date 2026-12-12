// Après `expo export -p web` : ajoute le manifeste PWA, l'icône iOS et la langue à chaque page,
// puis prépare GitHub Pages (.nojekyll pour le dossier _expo, 404.html pour les liens /event/<id>).
import { createHash } from 'node:crypto';
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const base = process.env.EXPO_PUBLIC_BASE_URL ?? '';
const head = `<link rel="manifest" href="${base}/manifest.json"/><link rel="apple-touch-icon" href="${base}/icon-192.png"/><meta name="theme-color" content="#0E6E73"/><meta name="apple-mobile-web-app-capable" content="yes"/>`;

// Politique de sécurité du contenu : seul notre code, Google (connexion), Supabase et l'API Adresse sont autorisés.
// Les scripts en ligne générés par Expo sont autorisés un par un par leur empreinte (jamais « unsafe-inline »).
function csp(html) {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')} https://accounts.google.com/gsi/client`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    'frame-src https://accounts.google.com/gsi/',
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api-adresse.data.gouv.fr https://accounts.google.com/gsi/",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return `<meta http-equiv="Content-Security-Policy" content="${policy}"/><meta name="referrer" content="strict-origin-when-cross-origin"/>`;
}

function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.html')) {
      let html = readFileSync(p, 'utf8');
      if (!html.includes('rel="manifest"')) html = html.replace('</head>', `${head}</head>`);
      if (!html.includes('Content-Security-Policy')) html = html.replace('<head>', `<head>${csp(html)}`);
      html = html.replace(/<html lang="[^"]*"/, '<html lang="fr"');
      writeFileSync(p, html);
    }
  }
}

walk(dist);
writeFileSync(join(dist, '.nojekyll'), '');
copyFileSync(join(dist, 'index.html'), join(dist, '404.html'));
console.log('PWA OK');
