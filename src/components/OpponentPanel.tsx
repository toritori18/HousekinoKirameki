import type { BotKind } from '@/bots';
import CardView from '@/components/CardView';
import GemToken from '@/components/GemToken';
import { TOKEN_TYPES, bonusOf, scoreOf } from '@/engine';
import { COLORS, type PlayerViewPlayer } from '@/types/game';
import { BOT_KIND_LABELS, playerName } from '@/utils/labels';
import styles from '@/components/OpponentPanel.module.css';

/** OpponentPanel の引数 */
interface OpponentPanelProps {
  seat: number;
  botKind: BotKind;
  player: PlayerViewPlayer;
  /** この相手の手番なら true */
  active: boolean;
}

/**
 * 相手1人の点数・トークン・ボーナス・予約枚数（予約は裏向き）
 * @param props - 相手の席・強さ・見える持ち物
 * @returns 要素
 */
export default function OpponentPanel({ seat, botKind, player, active }: OpponentPanelProps) {
  const bonus = bonusOf(player);

  return (
    <section
      className={active ? `${styles.panel} ${styles.active}` : styles.panel}
      aria-label={playerName(seat)}
    >
      <h2 className={styles.title}>
        {playerName(seat)}（{BOT_KIND_LABELS[botKind]}）: {scoreOf(player)}点
      </h2>
      <div className={styles.row}>
        <span className={styles.label}>トークン</span>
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
      <div className={styles.row}>
        <span className={styles.label}>予約 {player.reservedCount}枚</span>
        {Array.from({ length: player.reservedCount }, (_, i) => (
          <CardView key={i} card={null} faceDownLabel="裏" small />
        ))}
      </div>
    </section>
  );
}
