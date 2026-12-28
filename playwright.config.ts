import { defineConfig } from "@playwright/test";

// Testes de navegador sobre a demo. Uso: npm run build && npm run e2e
export default defineConfig({
  testDir: "e2e",
  timeout: 20_000,
  workers: 2,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  outputDir: "test-results",
  use: {
    // O Chrome instalado: nada é baixado.
    channel: "chrome",
    // Sem WebGL: aqui o robô só gastaria tempo, e a tela tem de funcionar sem ele.
    launchOptions: { args: ["--disable-3d-apis"] },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    viewport: { width: 1280, height: 800 },
    screenshot: "only-on-failure",
  },
});
