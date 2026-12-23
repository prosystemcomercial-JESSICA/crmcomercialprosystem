import { defineConfig, devices } from '@playwright/test';

// Telas divididas (cartão #155): abre cada parte carregada sob demanda com a API simulada (nenhum dado real).
// Usa a compilação de produção (next build + next start), que é onde a divisão em partes acontece de verdade.
export default defineConfig({
  testDir: './e2e',
  testMatch: ['telas-divididas.spec.ts'],
  workers: 1,
  reporter: 'list',
  timeout: 240_000,
  use: { ...devices['Desktop Chrome'], screenshot: 'only-on-failure' },
  webServer: process.env.TELAS_BASE_URL ? undefined : {
    command: 'npx next start --hostname 127.0.0.1 --port 3102',
    url: 'http://localhost:3102',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
