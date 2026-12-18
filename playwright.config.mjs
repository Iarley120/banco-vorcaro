import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Se o Chromium esperado pelo Playwright não estiver instalado, usa um Chromium
// local compatível (ex.: cache do ms-playwright com outra revisão).
function findLocalChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const cacheDir = process.env.PLAYWRIGHT_BROWSERS_PATH || (
    process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ms-playwright')
      : process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright')
        : path.join(os.homedir(), '.cache', 'ms-playwright')
  );
  try {
    const dirs = fs.readdirSync(cacheDir)
      .filter(name => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const dir of dirs) {
      const candidates = process.platform === 'win32'
        ? [path.join(cacheDir, dir, 'chrome-win64', 'chrome.exe'), path.join(cacheDir, dir, 'chrome-win', 'chrome.exe')]
        : process.platform === 'darwin'
          ? [path.join(cacheDir, dir, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'), path.join(cacheDir, dir, 'chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium')]
          : [path.join(cacheDir, dir, 'chrome-linux64', 'chrome'), path.join(cacheDir, dir, 'chrome-linux', 'chrome')];
      const found = candidates.find(candidate => fs.existsSync(candidate));
      if (found) return found;
    }
  } catch {
    // Sem cache local: o Playwright usará o navegador padrão instalado.
  }
  return undefined;
}

// E2E mobile: sobe o Vite e valida a interface no Chromium, em viewport de celular.
// Na primeira execução, instale o navegador: npx playwright install chromium
const executablePath = findLocalChromiumExecutable();

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 390, height: 844 },
    trace: 'on-first-retry',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
});
