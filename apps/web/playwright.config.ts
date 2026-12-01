import { defineConfig, devices } from '@playwright/test';

const PORT = 3200;

// Los e2e usan los datos de ejemplo (KOMADECK_FIXTURES=1): no necesitan Supabase.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', locale: 'es-ES' },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: {
      KOMADECK_FIXTURES: '1',
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_CONTACT_ENDPOINT: 'https://contacto.test/functions/v1/contact-submit',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
