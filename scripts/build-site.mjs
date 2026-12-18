// Builds the deployable site into _site/:
//   1. copies the public files (HTML, images, JS, compiled CSS, ...)
//   2. syntax-highlights every <pre><code class="language-xxx"> block with Shiki,
//      using VS Code's Dark Modern colours, so code looks the same as in the editor.
// The source HTML stays plain text; only the copy in _site/ is highlighted.
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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

await copyPublicFiles();
let total = 0;
for await (const file of htmlFiles(out)) {
  const count = await highlight(file);
  if (count) console.log(`highlighted ${count} block(s) in ${path.relative(out, file)}`);
  total += count;
}
console.log(`_site ready (${total} code block(s) highlighted)`);
