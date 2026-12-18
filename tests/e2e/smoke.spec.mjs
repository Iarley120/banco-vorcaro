import { test, expect } from '@playwright/test';

// Smoke test sem backend: o app deve carregar e funcionar mesmo sem Supabase configurado.

test('carrega a tela de login sem erros de execução', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error));

  await page.goto('/');
  await expect(page.locator('#screen-login')).toBeVisible();
  await expect(page.locator('#auth-heading')).toContainText('Bem-vindo ao Banco Vorcaro');
  await expect(page.locator('#login-form')).toBeVisible();
  expect(pageErrors, 'nenhuma exceção deve ocorrer no carregamento').toEqual([]);
});

test('alterna entre as abas Entrar e Criar conta', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#login-form')).toBeVisible();

  await page.locator('#tab-auth-register').click();
  await expect(page.locator('#register-form')).toBeVisible();
  await expect(page.locator('#login-form')).toBeHidden();

  await page.locator('#tab-auth-login').click();
  await expect(page.locator('#login-form')).toBeVisible();
  await expect(page.locator('#register-form')).toBeHidden();
});

test('bloqueia cadastro com senha fraca antes de chamar o servidor', async ({ page }) => {
  await page.goto('/');
  await page.locator('#tab-auth-register').click();

  await page.locator('#register-name').fill('Maria Silva');
  await page.locator('#register-email').fill('maria@example.com');
  // 8+ caracteres (passa do minlength nativo) sem maiúscula/símbolo: o app deve barrar.
  await page.locator('#register-password').fill('abcdefgh1');
  await page.locator('#register-confirm-password').fill('abcdefgh1');
  await page.locator('#btn-submit-register').click();

  await expect(page.locator('#auth-feedback-msg')).toContainText(/senha/i);
});

test('simulador de juros compostos calcula sem precisar de login', async ({ page }) => {
  await page.goto('/');

  const resultText = await page.evaluate(() => {
    window.runSimulator(new Event('submit', { cancelable: true }), 'compound');
    return document.getElementById('sim-compound-result')?.textContent || '';
  });

  await expect(resultText).toContain('R$');
  await expect(resultText).toContain('12 meses');
});
