import { useState } from 'react';
import type { BotKind } from '@/bots';
import { GAME_PLAYER_COUNT } from '@/engine';
import { BOT_KIND_LABELS, playerName } from '@/utils/labels';
import styles from '@/components/StartScreen.module.css';

/** StartScreen の引数 */
interface StartScreenProps {
  onStart: (botKinds: readonly BotKind[]) => void;
}

/**
 * 選んだ値が CPU の強さの名前かを調べる
 * @param value - 調べる値
 * @returns 強さの名前なら true
 */
function isBotKind(value: string): value is BotKind {
  return Object.hasOwn(BOT_KIND_LABELS, value);
}

/**
 * CPU 3体の強さを選んで開始する
 * @param props - 開始の処理
 * @returns 要素
 */
export default function StartScreen({ onStart }: StartScreenProps) {
  const [botKinds, setBotKinds] = useState<BotKind[]>(() =>
    Array.from({ length: GAME_PLAYER_COUNT - 1 }, (): BotKind => 'heuristic')
  );

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        onStart(botKinds);
      }}
    >
      <p>あなたと CPU 3体の4人で対局します。手番の順番はランダムに決まります。</p>
      {botKinds.map((kind, i) => (
        <label key={i} className={styles.row}>
          <span>{playerName(i + 1)} の強さ</span>
          <select
            value={kind}
            onChange={(event) => {
              const { value } = event.target;
              // 一覧に無い値は受け付けない
              if (isBotKind(value)) {
                setBotKinds(botKinds.map((current, j) => (i === j ? value : current)));
              }
            }}
          >
            {Object.entries(BOT_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button type="submit">開始</button>
    </form>
  );
}
