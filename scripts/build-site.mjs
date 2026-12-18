// Builds the deployable site into _site/:
//   1. copies the public files (HTML, images, JS, compiled CSS, ...)
//   2. syntax-highlights every <pre><code class="language-xxx"> block with Shiki,
//      using VS Code's Dark Modern colours, so code looks the same as in the editor.
// The source HTML stays plain text; only the copy in _site/ is highlighted.
//
//   node scripts/build-site.mjs           full build
//   node scripts/build-site.mjs --serve   full build, then serve _site/ at http://localhost:8080
//   node scripts/build-site.mjs --watch   full build, serve, and update + reload on every file change
//
// The server resolves URLs like GitHub Pages: /about serves about.html, so links can omit ".html".
import { createReadStream, watch } from 'node:fs';
import { createServer } from 'node:http';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeToHtml } from 'shiki';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '_site');

// Everything at the repo root is published except these.
const EXCLUDE = new Set([
  '.git', '.github', '.gitignore', '.vscode', '.claude', '.DS_Store',
  '_site', 'node_modules', 'sass', 'scripts', 'package.json', 'package-lock.json',
]);

// VS Code "Dark Modern" uses the Dark+ token colours on a #1f1f1f editor background.
const THEME = 'dark-plus';
const COLOR_REPLACEMENTS = { '#1e1e1e': '#1f1f1f' };

const CODE_BLOCK = /<pre><code class="language-([\w-]+)">([\s\S]*?)<\/code><\/pre>/g;

const decodeEntities = (text) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&');

const isPublished = (relativePath) => !EXCLUDE.has(relativePath.split(path.sep)[0]);

async function copyPublicFiles() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out);
  for (const entry of await readdir(root)) {
    if (EXCLUDE.has(entry)) continue;
    await cp(path.join(root, entry), path.join(out, entry), { recursive: true });
  }
}

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.name.endsWith('.html')) yield full;
  }
}

async function highlight(file) {
  const html = await readFile(file, 'utf8');
  const blocks = [...html.matchAll(CODE_BLOCK)];
  if (blocks.length === 0) return 0;

  let result = html;
  for (const [block, lang, escaped] of blocks) {
    const highlighted = await codeToHtml(decodeEntities(escaped), {
      lang,
      theme: THEME,
      colorReplacements: COLOR_REPLACEMENTS,
    });
    result = result.replace(block, () => highlighted);
  }
  await writeFile(file, result);
  return blocks.length;
}

async function build() {
  await copyPublicFiles();
  let total = 0;
  for await (const file of htmlFiles(out)) {
    const count = await highlight(file);
    if (count) console.log(`highlighted ${count} block(s) in ${path.relative(out, file)}`);
    total += count;
  }
  console.log(`_site ready (${total} code block(s) highlighted)`);
}

// Copy (or delete) one changed file in _site/, highlighting it if it is HTML.
async function syncFile(relativePath) {
  const source = path.join(root, relativePath);
  const target = path.join(out, relativePath);
  const info = await stat(source).catch(() => null);
  if (!info) {
    await rm(target, { recursive: true, force: true });
    console.log(`removed  ${relativePath}`);
    return;
  }
  await cp(source, target, { recursive: true });
  if (info.isFile() && relativePath.endsWith('.html')) await highlight(target);
  console.log(`updated  ${relativePath}`);
}

// ─── Local server ─────────────────────────────────────────────
const PORT = Number(process.env.PORT) || 8080;
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.mp4': 'video/mp4',
};
const reloadClients = new Set();
const RELOAD_SNIPPET = "<script>new EventSource('/__reload').onmessage = () => location.reload();</script>";

// Same lookup order as GitHub Pages: exact file, then "<path>.html", then "<path>/index.html".
// So /projects serves projects.html even though a projects/ folder exists, and /projects/ is a 404.
async function resolveRequest(pathname) {
  const target = path.join(out, path.normalize(decodeURIComponent(pathname)));
  if (!target.startsWith(out)) return null;
  const candidates = pathname.endsWith('/')
    ? [path.join(target, 'index.html')]
    : [target, `${target}.html`, path.join(target, 'index.html')];
  for (const file of candidates) {
    if ((await stat(file).catch(() => null))?.isFile()) return file;
  }
  return null;
}

function serve({ liveReload }) {
  createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');

    if (liveReload && pathname === '/__reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      reloadClients.add(res);
      req.on('close', () => reloadClients.delete(res));
      return;
    }

    const file = await resolveRequest(pathname);
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`404: ${pathname} not found`);
      return;
    }

    const type = CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.setHeader('Cache-Control', 'no-store');
    if (liveReload && type.startsWith('text/html')) {
      const html = await readFile(file, 'utf8');
      res.writeHead(200, { 'Content-Type': type });
      res.end(html.replace('</body>', `${RELOAD_SNIPPET}</body>`));
      return;
    }
    res.writeHead(200, { 'Content-Type': type });
    createReadStream(file).pipe(res);
  }).listen(PORT, () => {
    console.log(`serving _site at http://localhost:${PORT}${liveReload ? ' with live reload' : ''}`);
  });
}

const notifyReload = () => {
  for (const client of reloadClients) client.write('data: reload\n\n');
};

function watchSources() {
  const pending = new Set();
  let timer;
  watch(root, { recursive: true }, (_event, filename) => {
    if (!filename || !isPublished(filename) || path.basename(filename) === '.DS_Store') return;
    pending.add(filename);
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const files = [...pending];
      pending.clear();
      for (const file of files) {
        await syncFile(file).catch((error) => console.error(`failed   ${file}: ${error.message}`));
      }
      notifyReload();
    }, 150);
  });
  console.log('watching for changes… (Ctrl+C to stop)');
}

await build();
const watchMode = process.argv.includes('--watch');
if (watchMode) watchSources();
if (watchMode || process.argv.includes('--serve')) serve({ liveReload: watchMode });
