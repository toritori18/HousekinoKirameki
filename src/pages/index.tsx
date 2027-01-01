import Head from 'next/head';
import { useState } from 'react';
import type { BotKind } from '@/bots';
import GameScreen from '@/components/GameScreen';
import StartScreen from '@/components/StartScreen';
import type { GameConfig } from '@/types/ui';

/** 仮題 */
const TITLE = '宝石商の工房';

/** 表示している画面 */
type Screen = { name: 'start' } | { name: 'game'; config: GameConfig };

/**
 * 新しいシードで1局の設定を作る。
 * xorshift は小さいシードだと偏るため、32ビット全体から選ぶ
 * @param botKinds - CPU の強さ
 * @returns 対局の設定
 */
function newConfig(botKinds: readonly BotKind[]): GameConfig {
  return { botKinds, seed: crypto.getRandomValues(new Uint32Array(1))[0] };
}

/**
 * 開始と対戦を切り替える（結果は対戦画面の上の窓に出す）
 * @returns 要素
 */
export default function Home() {
  const [screen, setScreen] = useState<Screen>({ name: 'start' });

  return (
    <>
      <Head>
        <title>{TITLE}</title>
      </Head>
      <main>
        <h1>{TITLE}</h1>
        {screen.name === 'start' && (
          <StartScreen
            onStart={(botKinds) => setScreen({ name: 'game', config: newConfig(botKinds) })}
          />
        )}
        {screen.name === 'game' && (
          <GameScreen
            key={screen.config.seed}
            config={screen.config}
            onRetry={() => setScreen({ name: 'game', config: newConfig(screen.config.botKinds) })}
            onBackToStart={() => setScreen({ name: 'start' })}
          />
        )}
      </main>
    </>
  );
}
