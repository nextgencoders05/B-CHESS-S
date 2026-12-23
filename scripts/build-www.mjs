// Copies the website into www/ for the APK. The website source is never modified.
import {cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');
rmSync(out, {recursive: true, force: true});
mkdirSync(join(out, 'vendor'), {recursive: true});

// Folders shipped whole.
for (const dir of ['engine', 'icons', 'influencer', 'locations', 'pieces', 'vada']) {
  cpSync(join(root, dir), join(out, dir), {recursive: true});
}
cpSync(join(root, 'quick-match-loop.mp4'), join(out, 'quick-match-loop.mp4'));
cpSync(join(root, 'native/app.js'), join(out, 'native-app.js'));

// CDN files become local copies so the app opens without a connection.
const vendor = {
  'https://unpkg.com/@chrisoakman/chessboardjs@1.0.0/dist/chessboard-1.0.0.min.css':
    '@chrisoakman/chessboardjs/dist/chessboard-1.0.0.min.css',
  'https://code.jquery.com/jquery-3.7.1.min.js': 'jquery/dist/jquery.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js': 'chess.js/chess.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2': '@supabase/supabase-js/dist/umd/supabase.js'
};
let html = readFileSync(join(root, 'index.html'), 'utf8');
function replaceOnce(from, to) {
  if (html.split(from).length !== 2) throw new Error('index.html changed; expected exactly one: ' + from);
  html = html.replace(from, () => to);
}
for (const [url, file] of Object.entries(vendor)) {
  const local = 'vendor/' + file.split('/').pop();
  cpSync(join(root, 'node_modules', file), join(out, local));
  replaceOnce('"' + url + '"', '"' + local + '"');
}
// The browser install prompt and service worker belong to the website only.
replaceOnce('<script src="pwa.js"></script>', '');
replaceOnce('<link rel="manifest" href="manifest.webmanifest" />', '');
replaceOnce('<script src="supabase-compat.js"></script>',
  '<script src="supabase-compat.js"></script>\n  <script src="native-app.js"></script>');
// Android keeps every screen clear of the status and navigation bars.
replaceOnce(', viewport-fit=cover', '');
writeFileSync(join(out, 'index.html'), html);

// Copy every local file index.html refers to, and fail if one is missing.
for (const [, ref] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
  if (/^(https?:|data:|mailto:)/.test(ref)) {
    if (/<script[^>]*$/.test(html.slice(0, html.indexOf('src="' + ref + '"')))) throw new Error('Remote script left in APK: ' + ref);
    continue;
  }
  const file = ref.split('?')[0];
  if (existsSync(join(out, file))) continue;
  if (!existsSync(join(root, file))) throw new Error('Missing file: ' + file);
  mkdirSync(dirname(join(out, file)), {recursive: true});
  cpSync(join(root, file), join(out, file));
}
console.log('www/ is ready');
