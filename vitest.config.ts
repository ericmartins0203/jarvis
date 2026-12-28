import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" só existe para o bundler do Next; nos testes, um módulo vazio.
      "server-only": fileURLToPath(new URL("./src/test/vazio.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts", "atividade/*.test.mjs", "scripts/*.test.mjs"],
  },
});
