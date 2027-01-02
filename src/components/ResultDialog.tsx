import type { PlayerViewPlayer, Ranking } from '@/types/game';
import { HUMAN_SEAT, type CpuKind } from '@/types/ui';
import { BOT_KIND_LABELS, playerName } from '@/utils/labels';
import { isDecidedByCardCount, pointsBreakdown, resultHeadline } from '@/utils/ranking';
import styles from '@/components/ResultDialog.module.css';

/** ResultDialog の引数 */
interface ResultDialogProps {
  ranking: readonly Ranking[];
  /** 席の番号順の持ち物（人間の席から見える状態） */
  players: readonly PlayerViewPlayer[];
  botKinds: readonly CpuKind[];
  /** 対局の記録を保存した結果の知らせ。まだ無ければ空文字 */
  logNotice: string;
  onRetry: () => void;
  onBackToStart: () => void;
  /** 窓を閉じて最後の盤面を見る */
  onClose: () => void;
}

/**
 * 対局の結果を、対戦画面の上に出す
 * @param props - 順位と持ち物と、次の操作
 * @returns 要素
 */
export default function ResultDialog({
  ranking,
  players,
  botKinds,
  logNotice,
  onRetry,
  onBackToStart,
  onClose,
}: ResultDialogProps) {
  return (
    <div className={styles.overlay}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="result-title">
        <h2 id="result-title">{resultHeadline(ranking)}</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">順位</th>
              <th scope="col">プレイヤー</th>
              <th scope="col">合計点</th>
              <th scope="col">カードの点</th>
              <th scope="col">パトロンの点</th>
              <th scope="col">買ったカード</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((entry) => {
              const { cardPoints, patronPoints } = pointsBreakdown(players[entry.player]);
              const isHuman = entry.player === HUMAN_SEAT;
              // 1位は太字と背景、人間の行は枠で見分ける（順位と名前は文字でも分かる）
              const classNames = [entry.rank === 1 && styles.winner, isHuman && styles.human]
                .filter(Boolean)
                .join(' ');
              return (
                <tr key={entry.player} className={classNames || undefined}>
                  <td>{entry.rank}位</td>
                  <td>
                    {playerName(entry.player)}
                    {!isHuman && `（${BOT_KIND_LABELS[botKinds[entry.player - 1]]}）`}
                  </td>
                  <td>{entry.score}点</td>
                  <td>{cardPoints}点</td>
                  <td>{patronPoints}点</td>
                  <td>{entry.cardCount}枚</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {isDecidedByCardCount(ranking) && (
          <p className={styles.note}>同じ点数のときは、買ったカードが少ないほうが上の順位です。</p>
        )}
        {/* 読み上げられるように、空でも要素は残す */}
        <div className={styles.note} role="status">
          {logNotice}
        </div>
        <div className={styles.buttons}>
          <button type="button" onClick={onRetry}>
            同じ設定でもう一度
          </button>
          <button type="button" onClick={onBackToStart}>
            開始画面へ
          </button>
          {/*
            窓が開いたらキーボードで操作できるようにする。「結果を見る」を Enter の長押しで開いても、
            キーリピートで次の対局が始まって最後の盤面が失われないように、閉じる側に置く
          */}
          <button type="button" autoFocus onClick={onClose}>
            盤面を見る
          </button>
        </div>
      </div>
    </div>
  );
}
