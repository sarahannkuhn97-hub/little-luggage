import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = process.argv[2] ? resolve(process.argv[2]) : join(root, 'dist', 'site');
const webFiles = [
  'manifest.webmanifest', 'install.js', 'push.js', 'service-worker.js',
  'icons/boy-and-suitcase-oat-192.png', 'icons/boy-and-suitcase-oat-512.png', 'icons/boy-and-suitcase-oat-maskable-512.png',
];
const appFiles = ['index.html', 'style.css', 'loading.js', 'suitcase-friends.jpg', 'cloud.js', 'guides.js', 'tasks.js', 'trip-options.js', 'meals.js', 'meal-editor.js', 'meal-pdf.js', 'pdf-lib.min.js', 'pdf-lib-LICENSE.md', 'packing.js', 'quick-add.js', 'suitcase.webp','todo-bear.png','bags.png','concept.png','coast.png','groceries.png'];
appFiles.push(...(await readdir(join(root, 'app'))).filter(file=>/^meal-[a-z-]+\.(png|jpg)$/.test(file)).sort());
const files = new Map(await Promise.all(
  [...appFiles.map(file => ['app', file]), ...webFiles.map(file => ['web', file])]
    .map(async ([folder, file]) => [file, await readFile(join(root, folder, file))]),
));

const hash = createHash('sha256').update(await readFile(fileURLToPath(import.meta.url)));
for (const [file, data] of files) {
  hash.update(file).update('\0').update(String(data.length)).update('\0').update(data);
}
const version = hash.digest('hex').slice(0, 16);
const shell = `shell.${version}.html`;
const cacheFiles = [shell];

async function emit(path, contents) {
  const target = join(output, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

let html = files.get('index.html').toString('utf8')
  .replace('<script defer src="cloud.js">', '<script defer src="install.js"></script>\n  <script defer src="push.js"></script>\n  <script defer src="cloud.js">')
  .replace('</head>', `  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" type="image/png" href="icons/boy-and-suitcase-oat-192.png">
  <link rel="apple-touch-icon" href="icons/boy-and-suitcase-oat-192.png">
</head>`)
  .replace('</body>', `  <aside id="app-update" class="app-update" hidden aria-label="App update">
    <span role="status"></span>
    <button type="button" class="button primary">Reload app</button>
  </aside>
</body>`);

for (const [file, data] of files) {
  if (file === 'index.html' || file === 'service-worker.js') continue;
  const extension = extname(file);
  const versioned = extension === '.css' || extension === '.js' || file === 'suitcase-friends.jpg';
  const path = versioned ? `assets/${file.slice(0, -extension.length)}.${version}${extension}` : file;
  if (versioned) html = html.replaceAll(`="${file}"`, `="${path}"`);
  cacheFiles.push(path);
  await emit('app/' + path, file === 'style.css' ? data.toString().replace(/url\((bags|concept|coast)\.png\)/g, 'url(../$1.png)') : data);
}
await emit('app/index.html', html);
await emit('app/' + shell, html);
await emit('app/sw.js', `const APP_VERSION = ${JSON.stringify(version)};
const APP_SHELL = ${JSON.stringify(shell)};
const APP_FILES = ${JSON.stringify(cacheFiles)};
${files.get('service-worker.js')}`);
await emit('app/version.json', JSON.stringify({ version, revision: process.env.GITHUB_SHA ?? null }) + '\n');
await emit('.nojekyll', '');
await emit('index.html', '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=app/"><title>Little Luggage</title><a href="app/">Open Little Luggage</a>');
console.log(`Built Little Luggage ${version} in ${output}`);
