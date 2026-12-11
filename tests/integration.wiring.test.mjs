import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('todo handler inline do HTML está exposto no window pelo app.js', async () => {
  const html = await readFile(`${root}index.html`, 'utf8');
  const appJs = await readFile(`${root}js/app.js`, 'utf8');

  const inlineCalls = [...html.matchAll(/\bon(?:click|submit|input|change)="([a-zA-Z_$][\w$]*)\(/g)]
    .map(match => match[1]);
  const uniqueCalls = [...new Set(inlineCalls)];

  assert.ok(uniqueCalls.length > 0, 'index.html deveria ter handlers inline');

  const missing = uniqueCalls.filter(name => !new RegExp(`window\\.${name}\\s*=`).test(appJs));
  assert.deepEqual(
    missing,
    [],
    `Funções usadas no HTML mas nunca atribuídas ao window em app.js: ${missing.join(', ')}`
  );
});

test('ícones dinâmicos usados no JS existem no iconMap', async () => {
  const appJs = await readFile(`${root}js/app.js`, 'utf8');
  const iconMapMatch = appJs.match(/const iconMap = \{([\s\S]*?)\};/);
  assert.ok(iconMapMatch, 'iconMap deveria existir em app.js');

  const dynamicIcons = [...appJs.matchAll(/data-lucide[=,]\s*'([a-z0-9-]+)'/g)]
    .map(match => match[1]);
  const staticIcons = [...appJs.matchAll(/icon:\s*'([a-z0-9-]+)'/g)].map(match => match[1]);
  const allIcons = [...new Set([...dynamicIcons, ...staticIcons])];

  // Converte kebab-case para PascalCase, como o lucide faz.
  const toPascal = name => name.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
  const mapKeys = iconMapMatch[1].match(/[A-Z][A-Za-z0-9]*/g) || [];

  const missing = allIcons.filter(icon => !mapKeys.includes(toPascal(icon)));
  assert.deepEqual(
    missing,
    [],
    `Ícones usados dinamicamente mas ausentes do iconMap: ${missing.join(', ')}`
  );
});
