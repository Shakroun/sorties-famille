// Après `expo export -p web` : ajoute le manifeste PWA, l'icône iOS et la langue à chaque page,
// puis prépare GitHub Pages (.nojekyll pour le dossier _expo, 404.html pour les liens /event/<id>).
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const base = process.env.EXPO_PUBLIC_BASE_URL ?? '';
const head = `<link rel="manifest" href="${base}/manifest.json"/><link rel="apple-touch-icon" href="${base}/icon-192.png"/><meta name="theme-color" content="#0E6E73"/><meta name="apple-mobile-web-app-capable" content="yes"/>`;

function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.html')) {
      let html = readFileSync(p, 'utf8');
      if (!html.includes('rel="manifest"')) html = html.replace('</head>', `${head}</head>`);
      html = html.replace(/<html lang="[^"]*"/, '<html lang="fr"');
      writeFileSync(p, html);
    }
  }
}

walk(dist);
writeFileSync(join(dist, '.nojekyll'), '');
copyFileSync(join(dist, 'index.html'), join(dist, '404.html'));
console.log('PWA OK');
