import type { BotKind } from '@/bots';
import type { Ranking } from '@/types/game';
import { HUMAN_SEAT } from '@/types/ui';
import { BOT_KIND_LABELS, playerName } from '@/utils/labels';
import { hasSameScore } from '@/utils/ranking';
import styles from '@/components/ResultScreen.module.css';

/** ResultScreen の引数 */
interface ResultScreenProps {
  ranking: readonly Ranking[];
  botKinds: readonly BotKind[];
  onRetry: () => void;
  onBackToStart: () => void;
}

/**
 * 順位と点数
 * @param props - 順位と、次の操作
 * @returns 要素
 */
export default function ResultScreen({
  ranking,
  botKinds,
  onRetry,
  onBackToStart,
}: ResultScreenProps) {
  return (
    <section className={styles.result}>
      <h2>結果</h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">順位</th>
            <th scope="col">プレイヤー</th>
            <th scope="col">点数</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((entry) => (
            <tr key={entry.player} className={entry.rank === 1 ? styles.winner : undefined}>
              <td>{entry.rank}位</td>
              <td>
                {playerName(entry.player)}
                {entry.player !== HUMAN_SEAT &&
                  `（${BOT_KIND_LABELS[botKinds[entry.player - 1]]}）`}
              </td>
              <td>
                {entry.score}点
                {hasSameScore(ranking, entry) && `（買ったカード${entry.cardCount}枚）`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.buttons}>
        <button type="button" onClick={onRetry}>
          同じ設定でもう一度
        </button>
        <button type="button" onClick={onBackToStart}>
          開始画面へ
        </button>
      </div>
    </section>
  );
}
