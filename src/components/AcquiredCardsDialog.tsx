import { useEffect } from 'react';
import CardView from '@/components/CardView';
import GemToken from '@/components/GemToken';
import type { Card } from '@/types/game';
import { groupCardsByColor } from '@/utils/acquired';
import { GEM_NAMES } from '@/utils/labels';
import styles from '@/components/AcquiredCardsDialog.module.css';

/** AcquiredCardsDialog の引数 */
interface AcquiredCardsDialogProps {
  /** 誰のカードか */
  owner: string;
  /** 取得カード（予約中のカードは含めない） */
  cards: readonly Card[];
  onClose: () => void;
}

/**
 * 1人の取得カードを、色ごとに分けて対戦画面の上に出す。閉じるボタンか Esc で閉じる
 * @param props - 持ち主・カード・閉じる処理
 * @returns 要素
 */
export default function AcquiredCardsDialog({ owner, cards, onClose }: AcquiredCardsDialogProps) {
  useEffect(() => {
    // 窓の中の文字をクリックするとフォーカスが外れるので、document で受け取る
    const closeOnEscape = (event: KeyboardEvent): void => {
      // Esc 以外のキーは何もしない
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div className={styles.overlay}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="acquired-title"
      >
        <h2 id="acquired-title" className={styles.title}>
          {owner}の取得カード（{cards.length}枚）
        </h2>
        {/* 枚数が多いと中だけがスクロールする。キーボードでも送れるようにフォーカスできるようにする */}
        <div className={styles.body} role="group" aria-label="色ごとのカード" tabIndex={0}>
          <div className={styles.columns}>
            {groupCardsByColor(cards).map((group) => (
              <section key={group.color} className={styles.column}>
                <h3 className={styles.heading}>
                  {/* 名前は横の文字が伝えるので、絵は読み上げない */}
                  <span aria-hidden="true">
                    <GemToken type={group.color} small />
                  </span>
                  {GEM_NAMES[group.color]} {group.cards.length}枚
                </h3>
                {group.cards.map((card) => (
                  <CardView key={card.id} card={card} />
                ))}
              </section>
            ))}
          </div>
        </div>
        <div className={styles.buttons}>
          {/* スクロールしても押せるように、中身の外に置く */}
          <button type="button" autoFocus onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
