import { test, expect } from '@playwright/test';

test('IA mostra os três pontinhos animados antes de responder', async ({ page }) => {
  await page.goto('/');
  // O botão flutuante só aparece logado; na tela de login ele é exibido aqui
  // apenas para validar o indicador do chat sem depender de autenticação.
  await page.evaluate(() => document.getElementById('floating-ai-btn').classList.remove('hidden'));
  await page.locator('#floating-ai-btn').click();
  await expect(page.locator('#ai-chat-modal')).toBeVisible();

  await page.locator('#ai-chat-input').fill('Como funciona o Cofrinho?');
  await page.locator('#ai-chat-send-btn').click();

  const typing = page.locator('#ai-typing-indicator');
  await expect(typing).toBeVisible();
  await expect(typing).not.toContainText('Digitando');
  await expect(typing.locator('.typing-dot')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/typing-dots.png' });

  await expect(typing).toBeHidden({ timeout: 5000 });
  await expect(page.locator('#ai-chat-messages')).toContainText('Cofrinho');
});
