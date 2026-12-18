import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, 'supabase/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');

console.log('Conectando ao Chrome existente na porta 9222...');

let browser;
try {
  browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 10000 });
} catch (err) {
  console.log('Erro ao conectar:', err.message);
  process.exit(1);
}

console.log('Conectado! Procurando aba do SQL Editor...');

// Find the SQL editor tab
const contexts = browser.contexts();
let page = null;

for (const context of contexts) {
  const pages = context.pages();
  for (const p of pages) {
    const url = p.url();
    if (url.includes('/sql/') || url.includes('supabase.com')) {
      page = p;
      console.log('Aba encontrada:', url);
      break;
    }
  }
  if (page) break;
}

if (!page) {
  console.log('Nenhuma aba do Supabase encontrada. Listando abas abertas:');
  for (const context of contexts) {
    for (const p of context.pages()) {
      console.log(' -', p.url().substring(0, 100));
    }
  }
  process.exit(1);
}

// Navigate to SQL editor if not already there
const currentUrl = page.url();
if (!currentUrl.includes('/sql/')) {
  console.log('Navegando para o SQL Editor...');
  await page.goto('https://supabase.com/dashboard/project/cmhtrwapjmmsckaqlruj/sql/new', { waitUntil: 'networkidle', timeout: 30000 });
}

// Wait for editor
console.log('Aguardando editor SQL...');
await page.waitForTimeout(3000);

// Try to find and interact with the editor
const editorSelectors = [
  '.monaco-editor',
  '[data-testid="sql-editor"]',
  'textarea:not([name*="recaptcha"])',
  '[role="textbox"]'
];

let editor = null;
for (const selector of editorSelectors) {
  try {
    const el = page.locator(selector).first();
    if (await el.isVisible({ timeout: 2000 }).catch(() => false)) {
      editor = el;
      console.log('Editor encontrado com seletor:', selector);
      break;
    }
  } catch (e) {
    // Try next
  }
}

if (!editor) {
  console.log('Editor nao encontrado. Tentando clicar na area central...');
  // Try clicking in the center of the page where the editor should be
  await page.mouse.click(700, 400);
  await page.waitForTimeout(1000);
}

// Clear and paste
console.log('Limpando e colando SQL...');
await page.keyboard.press('Control+a');
await page.waitForTimeout(300);
await page.keyboard.insertText(sql);
await page.waitForTimeout(1500);

console.log('Procurando botao Run...');
const runSelectors = [
  'button:has-text("Run")',
  '[data-testid="run-button"]',
  'button[aria-label*="Run"]'
];

let runClicked = false;
for (const selector of runSelectors) {
  try {
    const button = page.locator(selector).first();
    if (await button.isVisible({ timeout: 2000 }).catch(() => false)) {
      await button.click();
      runClicked = true;
      console.log('Botao Run clicado!');
      break;
    }
  } catch (e) {
    // Try next
  }
}

if (!runClicked) {
  console.log('Tentando Ctrl+Enter...');
  await page.keyboard.press('Control+Enter');
}

console.log('Aguardando execucao (10 segundos)...');
await page.waitForTimeout(10000);

// Check result
const content = await page.textContent('body').catch(() => '');
if (content.includes('Success') || content.includes('success') || content.includes('No rows') || content.includes('1891')) {
  console.log('\n✅ SQL executado com SUCESSO!');
} else if (content.includes('Error') || content.includes('error')) {
  console.log('\n❌ Erro detectado. Verifique o navegador.');
  // Extract error message
  const errorMatch = content.match(/Error:.*?(?=\n|$)/i);
  if (errorMatch) console.log('Erro:', errorMatch[0]);
} else {
  console.log('\n⚠️  Status incerto. Verifique o navegador manualmente.');
}

console.log('Conectado ao Chrome. Browser permanecera aberto.');
