import { mkdir, cp, readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
await mkdir('dist', { recursive: true });
for (const name of await readdir('.')) {
  if (/\.(html|css|js|txt|ico)$/.test(name) && !['bootstrap.js'].includes(name)) await cp(name, 'dist/' + name);
}
for (const name of ['assets', 'vendor']) {
  try { await cp(name, 'dist/' + name, { recursive: true }); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

// Ana sayfanın stil dosyaları sırayla tek dosyada birleştirilir (15 ayrı istek yerine 1; çizimi bekleten istek sayısı düşer).
// Kaynak dosyalar değişmez; yalnızca dist/index.html tek dosyayı gösterir.
const minify = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
let html = await readFile('dist/index.html', 'utf8');
const links = [...html.matchAll(/[ \t]*<link rel="stylesheet" href="\/?([\w.-]+\.css)(?:\?[^"]*)?" \/>\n?/g)];
if (links.length > 1) {
  let bundle = '';
  for (const [, file] of links) bundle += `/* ${file} */\n` + minify(await readFile(file, 'utf8')) + '\n';
  const hash = createHash('sha256').update(bundle).digest('hex').slice(0, 10);
  await writeFile('dist/site.css', bundle);
  links.forEach(([tag], index) => { html = html.replace(tag, index === 0 ? `    <link rel="stylesheet" href="/site.css?v=${hash}" />\n` : ''); });
  await writeFile('dist/index.html', html);
}
console.log('Alvera public files built. Server files and credentials are excluded.');
