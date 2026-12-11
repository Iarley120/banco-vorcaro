import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const distDir = fileURLToPath(new URL('../dist/', import.meta.url));
const swPath = fileURLToPath(new URL('../dist/sw.js', import.meta.url));

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map(async entry => {
    const fullPath = `${dir}${entry.name}`;
    if (entry.isDirectory()) return walk(`${fullPath}/`);
    const stats = await stat(fullPath);
    return stats.isFile() ? [fullPath] : [];
  }));
  return files.flat();
}

const allFiles = await walk(distDir);
const relativeFiles = allFiles
  .map(file => file.replace(distDir, ''))
  .filter(file => !file.startsWith('sw.js'))
  .filter(file => !file.endsWith('.map'));

const shell = ['index.html', 'manifest.webmanifest', ...relativeFiles];
const uniqueShell = [...new Set(shell)];
const current = await readFile(swPath, 'utf8');
const updated = current.replace(
  /const APP_SHELL = \[[\s\S]*?\];/,
  `const APP_SHELL = ${JSON.stringify(uniqueShell, null, 2).replace(/\n/g, '\n  ')};`
);
await writeFile(swPath, updated);
console.log(`Service worker atualizado com ${uniqueShell.length} arquivos.`);
