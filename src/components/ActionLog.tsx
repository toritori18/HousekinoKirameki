import type { PlayerView } from '@/types/game';
import { playerName, turnOrder } from '@/utils/labels';
import { describeLogEntry } from '@/utils/logText';
import styles from '@/components/ActionLog.module.css';

/** 表示する記録の件数。CPU 3体の行動と「戻した」記録を追えるようにする（本プロジェクトの決定。出典なし） */
const VISIBLE_ENTRIES = 6;

/** ActionLog の引数 */
interface ActionLogProps {
  view: PlayerView;
}

/**
 * 手番の順番・手番中のプレイヤー・直前の行動の記録
 * @param props - 見える状態
 * @returns 要素
 */
export default function ActionLog({ view }: ActionLogProps) {
  // 記録は末尾に足されるので、件数上の番号を key にしつつ新しい順に並べる
  const recent = view.log
    .map((entry, index) => ({ entry, index }))
    .slice(-VISIBLE_ENTRIES)
    .reverse();
  const order = turnOrder(view.firstPlayer, view.playerCount).map(playerName).join(' → ');

  return (
    <section className={styles.log} aria-label="進行">
      <p className={styles.order}>手番の順番: {order}</p>
      <p className={styles.current} aria-live="polite">
        {view.phase === 'ended' ? '対局終了' : `手番: ${playerName(view.currentPlayer)}`}
      </p>
      {view.finalRound && view.phase !== 'ended' && <p className={styles.final}>最後の周です</p>}
      <ol className={styles.entries}>
        {recent.map(({ entry, index }) => (
          <li key={index}>{describeLogEntry(entry)}</li>
        ))}
      </ol>
    </section>
  );
}
