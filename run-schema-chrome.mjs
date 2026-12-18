import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, 'supabase/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');
const sqlUrl = 'https://supabase.com/dashboard/project/cmhtrwapjmmsckaqlruj/sql/new';

const log = (m) => console.log(`[${new Date().toLocaleTimeString('pt-BR')}] ${m}`);

log('Conectando ao Chrome na porta 9222...');

let browser = null;
for (let i = 0; i < 10; i++) {
  try {
    browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 5000 });
    break;
  } catch (err) {
    log(`Tentativa ${i + 1} falhou: ${err.message.split('\n')[0]}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
if (!browser) {
  log('ERRO: nao foi possivel conectar ao Chrome.');
  process.exit(1);
}
log('Conectado ao Chrome!');

// Procura (ou abre) a aba do SQL Editor
let page = null;
for (const context of browser.contexts()) {
  for (const p of context.pages()) {
    if (p.url().includes('supabase.com')) { page = p; break; }
  }
  if (page) break;
}
if (!page) {
  const context = browser.contexts()[0];
  page = await context.newPage();
}
log(`Aba: ${page.url().substring(0, 90)}`);

if (!page.url().includes('/sql/')) {
  log('Navegando para o SQL Editor...');
  await page.goto(sqlUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
}

const editorVisible = async () =>
  (await page.locator('.monaco-editor').first().isVisible().catch(() => false)) ||
  (await page.locator('textarea[aria-label], .view-lines').first().isVisible().catch(() => false));

// Aguarda o usuario logar (ate 10 min)
let ready = false;
for (let i = 0; i < 200; i++) {
  const url = page.url();
  const loggedOut = url.includes('sign-in') || url.includes('login');
  if (!loggedOut && (await editorVisible())) { ready = true; break; }
  if (i % 15 === 0) {
    log(`Aguardando login... (${Math.floor(i / 6) / 10} min) URL: ${url.substring(0, 90)}`);
  }
  // Se logou mas caiu em outra pagina, volta pro SQL Editor
  if (!loggedOut && !url.includes('/sql/')) {
    log('Login detectado, voltando ao SQL Editor...');
    await page.goto(sqlUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  }
  await page.waitForTimeout(3000);
}
if (!ready) {
  log('ERRO: editor SQL nao ficou disponivel em 10 minutos.');
  process.exit(1);
}
log('Editor SQL pronto! Fechando possiveis dialogs...');
await page.keyboard.press('Escape');
await page.waitForTimeout(1500);

// Cola o SQL no editor
log('Colando o schema...');
try {
  await page.locator('.monaco-editor').first().click({ timeout: 10000 });
} catch {
  await page.mouse.click(700, 400);
}
await page.waitForTimeout(800);
await page.keyboard.press('Control+a');
await page.waitForTimeout(300);
await page.keyboard.insertText(sql);
await page.waitForTimeout(2500);
log(`SQL colado (${(sql.length / 1024).toFixed(0)} KB).`);

// Clica em Run
log('Executando (Run)...');
let clicked = false;
for (const sel of [
  'button:has-text("Run")',
  '[data-testid="run-button"]',
  'button[aria-label*="un"]',
]) {
  try {
    const btn = page.locator(sel).first();
    if (await btn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await btn.click();
      clicked = true;
      log(`Botao clicado: ${sel}`);
      break;
    }
  } catch { /* proximo seletor */ }
}
if (!clicked) {
  log('Botao Run nao encontrado; tentando Ctrl+Enter...');
  await page.keyboard.press('Control+Enter');
}

// Aguarda o resultado (ate 90s)
let result = 'INDETERMINADO';
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(3000);
  const body = await page.textContent('body').catch(() => '');
  if (/Success\.?\s*No rows/i.test(body) || /Success/i.test(body)) { result = 'SUCESSO'; break; }
  const errMatch = body.match(/(Error[^"]{0,300})/i);
  if (errMatch && /error/i.test(body) && !/0 errors/i.test(body)) {
    result = `ERRO: ${errMatch[1].substring(0, 280)}`;
    break;
  }
  if (i % 10 === 0) log(`Aguardando execucao... (${i * 3}s)`);
}

log('========================================');
if (result === 'SUCESSO') {
  log('✅ SCHEMA APLICADO COM SUCESSO NO SUPABASE!');
} else {
  log(`⚠️ Resultado: ${result}`);
  log('Verifique a janela do Chrome.');
}
log('O Chrome permanecera aberto.');
log('========================================');
process.exit(result === 'SUCESSO' ? 0 : 2);
