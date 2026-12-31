// Vitest の設定。tsconfig.json の `@/`・`@tests/` エイリアスはテストでは自動で解決されないため、ここで定義する
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig(
  /** @type {import('vitest/config').ViteUserConfig} */ ({
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@tests': fileURLToPath(new URL('./tests', import.meta.url)),
      },
    },
  })
);
