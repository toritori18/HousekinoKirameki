import AcquiredCardsButton from '@/components/AcquiredCardsButton';
import GemToken from '@/components/GemToken';
import { MAX_TOKENS, TOKEN_TYPES, bonusOf, countTokens, scoreOf } from '@/engine';
import { COLORS, type PlayerViewPlayer } from '@/types/game';
import type { CpuKind } from '@/types/ui';
import { BOT_KIND_LABELS, playerName } from '@/utils/labels';
import styles from '@/components/OpponentPanel.module.css';

/** OpponentPanel の引数 */
interface OpponentPanelProps {
  seat: number;
  botKind: CpuKind;
  player: PlayerViewPlayer;
  /** この相手の手番なら true */
  active: boolean;
  /** 取得カードの窓を開く */
  onShowCards: (opener: HTMLButtonElement) => void;
}

/**
 * 相手1人の点数・予約枚数・トークン・ボーナスと、取得カードを見るボタン
 * @param props - 相手の席・強さ・見える持ち物
 * @returns 要素
 */
export default function OpponentPanel({
  seat,
  botKind,
  player,
  active,
  onShowCards,
}: OpponentPanelProps) {
  const bonus = bonusOf(player);

  return (
    <section
      className={active ? `${styles.panel} ${styles.active}` : styles.panel}
      aria-label={playerName(seat)}
    >
      <div className={styles.header}>
        <h2 className={styles.title}>
          {playerName(seat)}（{BOT_KIND_LABELS[botKind]}）: {scoreOf(player)}点
        </h2>
        <span className={styles.reserved}>予約 {player.reservedCount}枚</span>
        <AcquiredCardsButton
          owner={playerName(seat)}
          count={player.cards.length}
          onOpen={onShowCards}
        />
      </div>
      <div className={styles.holdings}>
        <div className={styles.row}>
          <span className={styles.label}>
            トークン {countTokens(player.tokens)}/{MAX_TOKENS}
          </span>
          {TOKEN_TYPES.map((token) => (
            <GemToken key={token} type={token} count={player.tokens[token]} small />
          ))}
        </div>
        <div className={styles.row}>
          <span className={styles.label}>ボーナス</span>
          {COLORS.map((color) => (
            <GemToken key={color} type={color} count={bonus[color]} small />
          ))}
        </div>
      </div>
    </section>
  );
}
