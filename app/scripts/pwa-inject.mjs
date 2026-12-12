// Après `expo export -p web` : ajoute le manifeste PWA, l'icône iOS et la langue à chaque page,
// puis prépare GitHub Pages (.nojekyll pour le dossier _expo, 404.html pour les liens /event/<id>).
import { createHash } from 'node:crypto';
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const base = process.env.EXPO_PUBLIC_BASE_URL ?? '';
const FONTS = ['Baloo2_700Bold', 'Baloo2_600SemiBold', 'NunitoSans_400Regular', 'NunitoSans_600SemiBold', 'NunitoSans_700Bold'];
// Polices allégées (latin/français, WOFF2) : affichage immédiat avec une police système, puis remplacement.
const fontCss = FONTS.map((f) => `@font-face{font-family:'${f}';src:url('${base}/fonts/${f}.woff2') format('woff2');font-display:swap}`).join('');
const supabase = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
// Uniquement notre projet Supabase (pas n'importe quel projet *.supabase.co).
let sbHost = '*.supabase.co';
try { if (supabase) sbHost = new URL(supabase).host; } catch { /* adresse invalide : on garde le joker */ }
const perf = `<link rel="preload" href="${base}/fonts/Baloo2_700Bold.woff2" as="font" type="font/woff2" crossorigin/>`
  + `<link rel="preload" href="${base}/fonts/NunitoSans_400Regular.woff2" as="font" type="font/woff2" crossorigin/>`
  + (supabase ? `<link rel="preconnect" href="${supabase}" crossorigin/>` : '')
  + `<style>${fontCss}</style>`;
// Aperçu des liens partagés (WhatsApp, SMS, réseaux) : titre, phrase et image.
const site = (process.env.EXPO_PUBLIC_SITE_ORIGIN ?? 'https://sortiesenfamille.github.io') + base;
const ogDesc = 'Ateliers, spectacles, fêtes de quartier : les sorties en famille près de chez vous, réunies chaque semaine.';
const og = `<meta name="description" content="${ogDesc}"/>`
  + `<meta property="og:type" content="website"/><meta property="og:site_name" content="Sorties en famille"/>`
  + `<meta property="og:title" content="Une sortie en famille, ça vous tente ?"/>`
  + `<meta property="og:description" content="${ogDesc}"/>`
  + `<meta property="og:image" content="${site}/og.png"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/>`
  + `<meta property="og:locale" content="fr_FR"/><meta name="twitter:card" content="summary_large_image"/>`;
const head = og + perf + `<link rel="manifest" href="${base}/manifest.json"/><link rel="apple-touch-icon" href="${base}/icon-192.png"/><meta name="theme-color" content="#0E6E73"/><meta name="apple-mobile-web-app-capable" content="yes"/>`;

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
    `connect-src 'self' https://${sbHost} wss://${sbHost} https://api-adresse.data.gouv.fr https://accounts.google.com/gsi/`,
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

// Hors connexion : le service worker met de côté TOUS les fichiers de l'appli dès la première visite
// (sinon une page jamais ouverte, comme la fiche d'une sortie, ne s'afficherait pas sans réseau).
function list(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) list(p, out); else out.push(p);
  }
  return out;
}
const rel = (p) => base + '/' + p.slice(dist.length + 1).split('\\').join('/');
const precache = [
  ...list(join(dist, '_expo')).filter((p) => /\.(js|css)$/.test(p)),
  ...list(join(dist, 'fonts')),
  join(dist, 'icon-192.png'), join(dist, 'manifest.json'),
].map(rel).concat([base + '/', base + '/mes-sorties']);
const version = createHash('sha256').update(precache.join('\n')).digest('hex').slice(0, 12);
const swPath = join(dist, 'sw.js');
let sw = readFileSync(swPath, 'utf8');
if (!sw.includes("const CACHE = 'sef-v1';")) throw new Error('sw.js : marqueur CACHE introuvable');
sw = sw.replace("const CACHE = 'sef-v1';", `const CACHE = 'sef-${version}';\nconst PRECACHE = ${JSON.stringify(precache)};`);
writeFileSync(swPath, sw);
writeFileSync(join(dist, '.nojekyll'), '');
copyFileSync(join(dist, 'index.html'), join(dist, '404.html'));
console.log('PWA OK');
