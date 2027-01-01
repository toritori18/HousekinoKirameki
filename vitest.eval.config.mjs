// CPU 同士の対局でカードと CPU を評価するための Vitest の設定（npm run evaluate）。
// エイリアスは通常のテストの設定を引き継ぎ、対象のファイルだけを差し替える
import { defineConfig, mergeConfig } from 'vitest/config';
import baseConfig from './vitest.config.mjs';

export default mergeConfig(
  baseConfig,
  defineConfig(
    /** @type {import('vitest/config').ViteUserConfig} */ ({
      test: {
        include: ['tests/evaluation/**/*.eval.ts'],
      },
    })
  )
);
