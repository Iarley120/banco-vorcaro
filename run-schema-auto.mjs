import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, 'supabase/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');
const projectUrl = 'https://supabase.com/dashboard/project/cmhtrwapjmmsckaqlruj/sql/new';

console.log('Abrindo navegador Chromium...');
const browser = await chromium.launch({ 
  headless: false, 
  slowMo: 100,
  args: ['--start-maximized']
});
const context = await browser.newContext({ 
  viewport: null,
  ignoreHTTPSErrors: true 
});
const page = await context.newPage();

console.log('Navegando para o SQL Editor do Supabase...');
await page.goto(projectUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

console.log('\n========================================');
console.log('  FAÇA LOGIN NO SUPABASE AGORA');
console.log('  O script aguardará até 5 minutos');
console.log('========================================\n');

// Wait for user to log in - poll for SQL editor every 2 seconds
let editorFound = false;
for (let i = 0; i < 150; i++) {
  await page.waitForTimeout(2000);
  const currentUrl = page.url();
  
  // Check if we're on the SQL editor page
  if (currentUrl.includes('/sql/') && !currentUrl.includes('sign-in')) {
    // Try to find the editor
    const editor = page.locator('.monaco-editor, [data-testid="sql-editor"], textarea:not([name*="recaptcha"])').first();
    if (await editor.isVisible().catch(() => false)) {
      editorFound = true;
      console.log('Editor SQL encontrado!');
      break;
    }
  }
  
  // Show progress
  if (i % 10 === 0) {
    console.log(`Aguardando login... (${Math.floor(i/30)} min, URL atual: ${currentUrl.substring(0, 80)})`);
  }
}

if (!editorFound) {
  console.log('Editor não encontrado após 5 minutos. Verifique o navegador.');
  console.log('Browser fechará em 30 segundos...');
  await page.waitForTimeout(30000);
  await browser.close();
  process.exit(1);
}

// Give a small delay for the editor to be fully ready
await page.waitForTimeout(3000);

console.log('Colando SQL...');

// Click on the editor area
const editor = page.locator('.monaco-editor, [data-testid="sql-editor"], textarea:not([name*="recaptcha"])').first();
await editor.click();
await page.waitForTimeout(500);

// Clear any existing content
await page.keyboard.press('Control+a');
await page.waitForTimeout(300);

// Type the SQL
await page.keyboard.insertText(sql);
await page.waitForTimeout(1500);

console.log('Procurando botão Run...');

// Try multiple selectors for the Run button
const runSelectors = [
  'button:has-text("Run")',
  '[data-testid="run-button"]',
  'button[aria-label*="Run"]',
  'button:has-text("Run") >> nth=0'
];

let runClicked = false;
for (const selector of runSelectors) {
  try {
    const button = page.locator(selector).first();
    if (await button.isVisible().catch(() => false)) {
      await button.click();
      runClicked = true;
      console.log('Botão Run clicado!');
      break;
    }
  } catch (e) {
    // Try next selector
  }
}

if (!runClicked) {
  // Try keyboard shortcut
  console.log('Tentando atalho Ctrl+Enter...');
  await page.keyboard.press('Control+Enter');
}

console.log('Aguardando execução...');
await page.waitForTimeout(8000);

// Check for results
const pageContent = await page.textContent('body').catch(() => '');
if (pageContent.includes('Success') || pageContent.includes('success') || pageContent.includes('No rows')) {
  console.log('\n✅ SQL executado com SUCESSO!');
} else if (pageContent.includes('Error') || pageContent.includes('error')) {
  console.log('\n❌ Possível erro detectado. Verifique o navegador.');
} else {
  console.log('\n⚠️  Status incerto. Verifique o navegador.');
}

console.log('\nBrowser fechará em 60 segundos (tempo para você ver o resultado)...');
await page.waitForTimeout(60000);
await browser.close();
console.log('Concluído.');
