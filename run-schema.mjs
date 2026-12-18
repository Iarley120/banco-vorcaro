import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, 'supabase/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');
const projectUrl = 'https://supabase.com/dashboard/project/cmhtrwapjmmsckaqlruj/sql/new';

console.log('Abrindo navegador Chromium...');
const browser = await chromium.launch({ headless: false, slowMo: 200 });
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await context.newPage();

console.log('Navegando para o SQL Editor do Supabase...');
await page.goto(projectUrl, { waitUntil: 'networkidle', timeout: 60000 });

// Wait for user to log in if needed
console.log('Aguardando você fazer login no Supabase (se necessário)...');
console.log('Quando a página do SQL Editor carregar, o script continuará automaticamente.');

// Wait for the editor to be visible (means logged in and on SQL page)
await page.waitForSelector('[data-testid="sql-editor"], .monaco-editor, textarea, [role="textbox"]', { timeout: 300000 });

// Give a small delay for the editor to be ready
await page.waitForTimeout(2000);

console.log('Editor encontrado. Colando SQL...');

// Try to find the editor and paste
const editor = page.locator('[data-testid="sql-editor"], .monaco-editor, textarea, [role="textbox"]').first();
await editor.click();
await page.waitForTimeout(500);

// Clear any existing content
await page.keyboard.press('Control+a');
await page.waitForTimeout(200);

// Paste the SQL
await page.keyboard.insertText(sql);
await page.waitForTimeout(1000);

console.log('SQL colado. Procurando botão Run...');

// Click Run button
const runButton = page.locator('button:has-text("Run"), [data-testid="run-button"], button[aria-label*="Run"]').first();
await runButton.click();

console.log('SQL executado! Aguardando resultado...');
await page.waitForTimeout(5000);

// Check for errors or success
const content = await page.textContent('body');
if (content.includes('Error') || content.includes('error')) {
  console.log('Possível erro detectado. Verifique o navegador.');
} else {
  console.log('SQL executado com sucesso!');
}

console.log('Browser fechará em 30 segundos...');
await page.waitForTimeout(30000);
await browser.close();
